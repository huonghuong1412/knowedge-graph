import { BadRequestException, Body, ConflictException, Controller, Get, Injectable, NotFoundException, Param, Post, Put, Query } from '@nestjs/common'
import { Owner } from '../identity'
import { Database } from '../platform'
import { chooseTargets, normalize } from './automatic-link'
import { noteContent, resourceId, textField } from './note'

export const noteFields = 'id,title,body,category,parent_note_id AS "parentId",source_url AS "sourceUrl",updated_at AS "updatedAt",revision'
export const linkFields = 'id,source_id AS source,target_id AS target,label'

// Map common Vietnamese characters for case-insensitive, accent-insensitive title search.
const accented = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ'
const plain = normalize(accented)

export function topicCategory(value: unknown) {
  return value == null || value === '' ? null : textField(value, 80, true)
}

@Injectable()
export class TopicService {
  constructor(private readonly database: Database) {}

  async overview(owner: string) {
    const { rows } = await this.database.pool.query(`
      SELECT min(category) AS category,count(*)::integer AS count FROM notes
      WHERE owner_id=$1 AND parent_note_id IS NULL GROUP BY lower(category) ORDER BY category NULLS LAST
    `, [owner])
    return { categories: rows }
  }

  private async trail(owner: string, id: string) {
    const { rows } = await this.database.pool.query<{ id: string; title: string; category: string | null }>(`
      WITH RECURSIVE path AS (
        SELECT id,title,category,parent_note_id,0 AS depth FROM notes WHERE owner_id=$1 AND id=$2
        UNION ALL
        SELECT n.id,n.title,n.category,n.parent_note_id,p.depth+1
        FROM notes n JOIN path p ON n.id=p.parent_note_id WHERE n.owner_id=$1
      )
      SELECT id,title,category FROM path ORDER BY depth DESC
    `, [owner, id])
    if (!rows.length) throw new NotFoundException('Không tìm thấy ghi chú.')
    return rows
  }

  async branch(owner: string, parent: string | null, category: string | null) {
    const trail = parent ? await this.trail(owner, parent) : []
    const { rows: [graph] } = await this.database.pool.query(`
      WITH members AS (
        SELECT id,title,n.category,n.parent_note_id AS "parentId",
          (SELECT count(*)::integer FROM notes c WHERE c.owner_id=n.owner_id AND c.parent_note_id=n.id) AS "childCount"
        FROM notes n WHERE n.owner_id=$1 AND n.parent_note_id IS NOT DISTINCT FROM $2::uuid
          AND ($2::uuid IS NOT NULL OR lower(n.category) IS NOT DISTINCT FROM lower($3::text))
      )
      SELECT coalesce((SELECT json_agg(m ORDER BY title,id) FROM members m),'[]'::json) AS notes,
        coalesce((SELECT json_agg(edge ORDER BY id) FROM (
          SELECT ${linkFields} FROM links WHERE owner_id=$1
            AND source_id IN (SELECT id FROM members) AND target_id IN (SELECT id FROM members)
        ) edge),'[]'::json) AS links
    `, [owner, parent, category])
    return { ...graph, trail, category: trail.length ? trail[0].category : category }
  }

  async detail(owner: string, id: string) {
    const trail = await this.trail(owner, id)
    const { rows: [note] } = await this.database.pool.query(`
      SELECT ${noteFields}, (SELECT count(*)::integer FROM notes c
        WHERE c.owner_id=$1 AND c.parent_note_id=$2) AS "childCount"
      FROM notes WHERE owner_id=$1 AND id=$2
    `, [owner, id])
    if (!note) throw new NotFoundException('Không tìm thấy ghi chú.')
    const { rows: related } = await this.database.pool.query(`
      SELECT l.id,l.source_id AS source,l.target_id AS target,l.label,n.id AS "otherId",n.title AS "otherTitle"
      FROM links l JOIN notes n ON n.owner_id=l.owner_id
        AND n.id=CASE WHEN l.source_id=$2 THEN l.target_id ELSE l.source_id END
      WHERE l.owner_id=$1 AND (l.source_id=$2 OR l.target_id=$2) ORDER BY n.title,l.id
    `, [owner, id])
    return { note, related, trail }
  }

  async search(owner: string, input: unknown) {
    const query = normalize(textField(input, 120))
    if (!query) return []
    const { rows } = await this.database.pool.query(`
      SELECT n.id,n.title,p.title AS "parentTitle",n.category
      FROM notes n LEFT JOIN notes p ON p.owner_id=n.owner_id AND p.id=n.parent_note_id
      WHERE n.owner_id=$1 AND strpos(translate(lower(n.title),$3,$4),$2)>0
      ORDER BY (translate(lower(n.title),$3,$4)=$2) DESC,n.title,n.id LIMIT 20
    `, [owner, query, accented, plain])
    return rows
  }

  async suggest(owner: string, input: unknown) {
    const note = noteContent(input)
    const { rows } = await this.database.pool.query<{ id: string; title: string; sibling: boolean }>(`
      SELECT id,title,true AS sibling FROM notes
      WHERE owner_id=$1 AND parent_note_id IS NULL ORDER BY created_at DESC,id LIMIT 100
    `, [owner])
    const [best] = chooseTargets({ ...note, body: '' }, rows)
    return { parent: best ? { id: best.id, title: best.title } : null }
  }

  async move(owner: string, id: string, input: unknown) {
    const data = input as { parentId?: unknown; category?: unknown } | undefined
    if (!data || typeof data !== 'object' || !('parentId' in data)) throw new BadRequestException('Chọn topic đích.')
    const parent = data.parentId === null ? null : resourceId(data.parentId)
    await this.database.transaction(async client => {
      await client.query('SELECT id FROM accounts WHERE id=$1 FOR NO KEY UPDATE', [owner])
      if (parent) {
        const { rows } = await client.query<{ id: string }>(`
          WITH RECURSIVE ancestors AS (
            SELECT id,parent_note_id FROM notes WHERE owner_id=$1 AND id=$2
            UNION ALL
            SELECT n.id,n.parent_note_id FROM notes n JOIN ancestors a ON n.id=a.parent_note_id WHERE n.owner_id=$1
          ) SELECT id FROM ancestors
        `, [owner, parent])
        if (!rows.length) throw new NotFoundException('Không tìm thấy topic đích.')
        if (rows.some(row => row.id === id)) throw new ConflictException('Không thể chuyển vào chính ghi chú này hoặc topic con của nó.')
        const locked = await client.query('SELECT id FROM notes WHERE owner_id=$1 AND id=$2 FOR KEY SHARE', [owner, parent])
        if (!locked.rowCount) throw new NotFoundException('Không tìm thấy topic đích.')
      }
      const category = topicCategory(data.category)
      const updated = await client.query(`
        UPDATE notes SET parent_note_id=$3, category=CASE WHEN $4 THEN $5 ELSE category END
        WHERE owner_id=$1 AND id=$2
      `, [owner, id, parent, data.category !== undefined && !parent, category])
      if (!updated.rowCount) throw new NotFoundException('Không tìm thấy ghi chú.')
    })
    return { id }
  }
}

@Controller('api')
export class TopicController {
  constructor(private readonly topics: TopicService) {}

  @Get('graph/overview')
  overview(@Owner() owner: string) { return this.topics.overview(owner) }

  @Get('graph/branch')
  branch(@Owner() owner: string, @Query('parent') parent?: string, @Query('category') category?: string) {
    return this.topics.branch(owner, parent === undefined ? null : resourceId(parent), topicCategory(category))
  }

  @Get('graph/search')
  search(@Owner() owner: string, @Query('q') query?: string) { return this.topics.search(owner, query) }

  @Get('graph/note/:id')
  detail(@Owner() owner: string, @Param('id') id: string) { return this.topics.detail(owner, resourceId(id)) }

  @Post('graph/suggest-parent')
  suggest(@Owner() owner: string, @Body() body: unknown) { return this.topics.suggest(owner, body) }

  @Put('notes/:id/parent')
  move(@Owner() owner: string, @Param('id') id: string, @Body() body: unknown) {
    return this.topics.move(owner, resourceId(id), body)
  }
}
