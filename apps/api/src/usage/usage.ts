import { BadRequestException, ConflictException, Controller, Get, Injectable, Query } from '@nestjs/common'
import { Owner } from '../identity'
import { resourceId } from '../knowledge/note'
import { Database } from '../platform'
import type { UsageAttempt } from '../../../../packages/contracts/src/usage'

const totals = `
  count(*)::integer AS attempts,
  count(total_tokens)::integer AS "measuredAttempts",
  count(*) FILTER (WHERE outcome='failed')::integer AS failures,
  sum(input_tokens)::float8 AS "inputTokens",
  sum(output_tokens)::float8 AS "outputTokens",
  sum(total_tokens)::float8 AS "totalTokens"
`

@Injectable()
export class UsageService {
  constructor(private readonly database: Database) {}

  async record(reviewId: string, attemptId: string, token: string, attempt: UsageAttempt) {
    const { rows: [result] } = await this.database.pool.query<{ recorded: boolean }>(`
      WITH inserted AS (
        INSERT INTO llm_usage (id,review_id,model,outcome,duration_ms,input_tokens,output_tokens,
          total_tokens,cached_input_tokens,reasoning_tokens)
        SELECT $2, id, $4, $5, $6, $7, $8, $9, $10, $11 FROM review_requests
        WHERE id=$1 AND lease_token=$3 AND status='processing' AND lease_until>now()
        ON CONFLICT (id) DO NOTHING RETURNING id
      )
      SELECT EXISTS(SELECT 1 FROM inserted)
        OR EXISTS(SELECT 1 FROM llm_usage WHERE id=$2 AND review_id=$1) AS recorded
    `, [reviewId, attemptId, token, attempt.model, attempt.outcome, attempt.durationMs, attempt.inputTokens,
      attempt.outputTokens, attempt.totalTokens, attempt.cachedInputTokens, attempt.reasoningTokens])
    if (!result.recorded) throw new ConflictException('Review lease is no longer active.')
    return result
  }

  async report(owner: string, days: number, note: string | null, page: number) {
    const { rows: [report] } = await this.database.pool.query(`
      WITH filtered AS (
        SELECT u.*, r.provider, coalesce(r.saved_note_id,r.note_id) AS note_id, n.title
        FROM review_requests r JOIN llm_usage u ON u.review_id=r.id
        LEFT JOIN notes n ON n.owner_id=r.owner_id AND n.id=coalesce(r.saved_note_id,r.note_id)
        WHERE r.owner_id=$1 AND u.recorded_at >= now() - ($2::integer * interval '1 day')
          AND ($3::uuid IS NULL OR coalesce(r.saved_note_id,r.note_id)=$3)
      ), summary AS (
        SELECT ${totals} FROM filtered
      ), models AS (
        SELECT provider,model,${totals} FROM filtered GROUP BY provider,model
      ), recent AS (
        SELECT id,review_id AS "reviewId",provider,model,outcome,duration_ms AS "durationMs",
          input_tokens::float8 AS "inputTokens",output_tokens::float8 AS "outputTokens",
          total_tokens::float8 AS "totalTokens",cached_input_tokens::float8 AS "cachedInputTokens",
          reasoning_tokens::float8 AS "reasoningTokens",recorded_at AS "recordedAt",
          note_id AS "noteId",title AS "noteTitle"
        FROM filtered ORDER BY recorded_at DESC,id DESC LIMIT 51 OFFSET $4
      )
      SELECT (SELECT row_to_json(summary) FROM summary) AS summary,
        coalesce((SELECT json_agg(models ORDER BY "totalTokens" DESC NULLS LAST,provider,model) FROM models),'[]'::json) AS models,
        coalesce((SELECT json_agg(recent ORDER BY "recordedAt" DESC,id DESC) FROM recent),'[]'::json) AS recent,
        (SELECT title FROM notes WHERE owner_id=$1 AND id=$3) AS "noteTitle"
    `, [owner, days, note, (page - 1) * 50])
    return { ...report, recent: report.recent.slice(0, 50), hasMore: report.recent.length > 50 }
  }
}

@Controller('api/usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get()
  report(@Owner() owner: string, @Query('days') days = '30', @Query('note') note?: string,
    @Query('page') page = '1') {
    if (!['7', '30', '90'].includes(days) || typeof page !== 'string' || !/^[1-9]\d{0,4}$/.test(page)) {
      throw new BadRequestException('Khoảng thời gian hoặc số trang không hợp lệ.')
    }
    return this.usage.report(owner, Number(days), note === undefined ? null : resourceId(note), Number(page))
  }
}
