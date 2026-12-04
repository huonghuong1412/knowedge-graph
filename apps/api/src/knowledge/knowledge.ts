import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, NotFoundException, Param, Post, Put } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { PoolClient, QueryResult } from 'pg'
import { Owner } from '../identity'
import { Database } from '../platform'
import { fingerprint, noteContent, noteRevision, resourceId, sourceFingerprint, textField } from './note'
import { chooseTargets } from './automatic-link'
import { linkFields, noteFields, topicCategory } from './topics'
import { formatReviewResponse } from '../review/response'
import { isReviewFeedback } from '../../../../packages/contracts/src/review'

type SaveNoteInput = {
  reviewId?: unknown
  revision?: unknown
  acceptAiResponse?: unknown
  acceptAiRevision?: unknown
  parentId?: unknown
  category?: unknown
}

function found(result: QueryResult) {
  if (!result.rowCount) throw new NotFoundException('Không tìm thấy tài nguyên.')
  return result.rows[0]
}

@Injectable()
export class KnowledgeService {
  constructor(private readonly database: Database) {}

  async graph(owner: string) {
    const { rows: [graph] } = await this.database.pool.query(`
      SELECT COALESCE((SELECT json_agg(note) FROM (
        SELECT ${noteFields} FROM notes WHERE owner_id=$1 ORDER BY updated_at DESC,id
      ) AS note),'[]'::json) AS notes,
      COALESCE((SELECT json_agg(link) FROM (
        SELECT ${linkFields} FROM links WHERE owner_id=$1 ORDER BY id
      ) AS link),'[]'::json) AS links
    `, [owner])
    return graph
  }

  async save(owner: string, id: string | null, data: unknown) {
    const note = noteContent(data)
    const input = data as SaveNoteInput
    const review = input.reviewId == null ? null : resourceId(input.reviewId)
    if (!review && (input.acceptAiResponse === true || input.acceptAiRevision === true)) {
      throw new BadRequestException('Chọn kết quả AI cần lưu.')
    }
    const revision = id ? noteRevision(input.revision) : null
    return this.database.transaction(async client => {
      const reviewedCategory = review ? await this.consumeReview(client, { review, owner, id, revision, note, input }) : null

      if (!id) {
        // Serialize creates within this account so simultaneous notes cannot both become isolated roots.
        await client.query('SELECT id FROM accounts WHERE id=$1 FOR NO KEY UPDATE', [owner])
        const parent = input.parentId == null ? null : resourceId(input.parentId)
        const category: string | null = input.category === undefined || parent
          ? reviewedCategory : topicCategory(input.category)
        if (parent) {
          found(await client.query('SELECT id FROM notes WHERE owner_id=$1 AND id=$2 FOR KEY SHARE', [owner, parent]))
        }
        const { rows: candidates } = await client.query<{ id: string; title: string; sibling: boolean }>(`
          WITH candidate_ids AS (
            (SELECT id FROM notes WHERE owner_id=$1 ORDER BY created_at DESC,id LIMIT 100)
            UNION
            (SELECT id FROM notes WHERE owner_id=$1 AND parent_note_id IS NOT DISTINCT FROM $3::uuid
              AND ($3::uuid IS NOT NULL OR lower(category) IS NOT DISTINCT FROM lower($2::text))
             ORDER BY created_at DESC,id LIMIT 100)
          )
          SELECT n.id,n.title,
            (n.parent_note_id IS NOT DISTINCT FROM $3::uuid AND
              ($3::uuid IS NOT NULL OR lower(n.category) IS NOT DISTINCT FROM lower($2::text))) AS sibling
          FROM notes n JOIN candidate_ids c ON c.id=n.id
          WHERE n.owner_id=$1 AND n.id IS DISTINCT FROM $3::uuid
          ORDER BY n.created_at DESC,n.id FOR KEY SHARE OF n
        `, [owner, category, parent])
        const targets = chooseTargets(note, candidates)
        const created = found(await client.query(`
          INSERT INTO notes (owner_id,id,title,body,source_url,category,parent_note_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${noteFields}
        `, [owner, randomUUID(), note.title, note.body, note.sourceUrl, category, parent]))
        if (review) await client.query('UPDATE review_requests SET saved_note_id=$2 WHERE id=$1', [review, created.id])
        const edges = targets.length ? (await client.query(`
          INSERT INTO links (owner_id,id,source_id,target_id,label)
          SELECT $1,data.id,$2,data.target,'liên quan đến'
          FROM unnest($3::uuid[],$4::uuid[]) AS data(id,target)
          RETURNING ${linkFields}
        `, [owner, created.id, targets.map(() => randomUUID()), targets.map(target => target.id)])).rows : []
        const byTarget = new Map(edges.map(edge => [edge.target, edge]))
        const automaticLinks = targets.map(target => byTarget.get(target.id))
        return { ...created, automaticLink: automaticLinks[0] ?? null, automaticLinks }
      }

      const updated = await client.query(`
        UPDATE notes SET title=$4,body=$5,source_url=$6,updated_at=now(),revision=revision+1
        WHERE owner_id=$1 AND id=$2 AND revision=$3 RETURNING ${noteFields}
      `, [owner, id, revision, note.title, note.body, note.sourceUrl])
      if (!updated.rowCount) throw new ConflictException('Ghi chú đã thay đổi. Hãy mở lại trước khi sửa.')
      return updated.rows[0]
    })
  }

  private async consumeReview(client: PoolClient, { review, owner, id, revision, note, input }: {
    review: string
    owner: string
    id: string | null
    revision: number | null
    note: ReturnType<typeof noteContent>
    input: SaveNoteInput
  }) {
    const { rows: [result] } = await client.query(`
      UPDATE review_requests SET used_at=now()
      WHERE id=$1 AND owner_id=$2 AND note_id IS NOT DISTINCT FROM $3::uuid
        AND note_revision IS NOT DISTINCT FROM $4::integer AND status='completed' AND used_at IS NULL
      RETURNING feedback,fingerprint,source_fingerprint
    `, [review, owner, id, revision])
    if (!result || !isReviewFeedback(result.feedback)) {
      throw new ConflictException('Kết quả review không còn dùng được.')
    }
    const { feedback } = result
    const sourceMatches = result.source_fingerprint === sourceFingerprint(note.sourceUrl)
    let matches: boolean
    if (input.acceptAiResponse === true) {
      matches = sourceMatches && note.body === formatReviewResponse(feedback)
    } else if (input.acceptAiRevision === true) {
      matches = sourceMatches && feedback.revisedNote?.title === note.title && feedback.revisedNote?.body === note.body
    } else {
      matches = result.fingerprint === fingerprint(note)
    }
    if (!matches) throw new ConflictException('Nội dung không khớp kết quả review đã chọn.')
    return feedback.category?.trim() ?? null
  }

  async deleteNote(owner: string, id: string) {
    found(await this.database.pool.query('DELETE FROM notes WHERE owner_id=$1 AND id=$2 RETURNING id', [owner, id]))
  }

  async link(owner: string, input: unknown) {
    const data = input as { source?: unknown; target?: unknown; label?: unknown } | undefined
    const source = resourceId(data?.source)
    const target = resourceId(data?.target)
    const label = textField(data?.label, 80, true)
    if (source === target) throw new BadRequestException('Chọn hai ghi chú khác nhau.')
    try {
      return found(await this.database.pool.query(`
        INSERT INTO links (owner_id,id,source_id,target_id,label)
        VALUES ($1,$2,$3,$4,$5) RETURNING ${linkFields}
      `, [owner, randomUUID(), source, target, label]))
    } catch (error) {
      const { code } = error as { code?: string }
      if (code === '23503') throw new NotFoundException('Không tìm thấy ghi chú.')
      if (code === '23505') throw new ConflictException('Liên kết này đã tồn tại.')
      throw error
    }
  }

  async deleteLink(owner: string, id: string) {
    found(await this.database.pool.query('DELETE FROM links WHERE owner_id=$1 AND id=$2 RETURNING id', [owner, id]))
  }
}

@Controller('api')
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  @Get('graph')
  graph(@Owner() owner: string) { return this.knowledge.graph(owner) }

  @Post('notes')
  create(@Owner() owner: string, @Body() body: unknown) { return this.knowledge.save(owner, null, body) }

  @Put('notes/:id')
  update(@Owner() owner: string, @Param('id') id: string, @Body() body: unknown) {
    return this.knowledge.save(owner, resourceId(id), body)
  }

  @Delete('notes/:id')
  @HttpCode(204)
  delete(@Owner() owner: string, @Param('id') id: string) {
    return this.knowledge.deleteNote(owner, resourceId(id))
  }

  @Post('links')
  link(@Owner() owner: string, @Body() body: unknown) { return this.knowledge.link(owner, body) }

  @Delete('links/:id')
  @HttpCode(204)
  deleteLink(@Owner() owner: string, @Param('id') id: string) {
    return this.knowledge.deleteLink(owner, resourceId(id))
  }
}
