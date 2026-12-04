import { BadRequestException, Body, ConflictException, Controller, Get, Headers, HttpCode, Injectable, NotFoundException, Param, Post, Put, UnauthorizedException } from '@nestjs/common'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { Counter, Histogram } from 'prom-client'
import { Owner } from '../identity'
import { fingerprint, noteContent, noteRevision, resourceId, sourceFingerprint } from '../knowledge/note'
import { Database, RateLimits, sharedSecret } from '../platform'
import { isReviewFeedback, reviewProvider, type ReviewOutcome } from '../../../../packages/contracts/src/review'
import { isUsageAttempt } from '../../../../packages/contracts/src/usage'
import { UsageService } from '../usage/usage'
import { formatReviewResponse } from './response'

const duration = new Histogram({
  name: 'synapse_review_duration_seconds', help: 'Time from acceptance to a terminal review status',
  labelNames: ['status'],
  buckets: [1, 2, 5, 10, 20, 30, 60, 120, 300]
})

const outcomes = new Counter({
  name: 'synapse_review_outcomes_total', help: 'Completed and failed reviews', labelNames: ['status']
})

@Injectable()
export class ReviewService {
  readonly provider = reviewProvider(process.env.REVIEW_PROVIDER, process.env.NODE_ENV)

  constructor(private readonly database: Database) {}

  async request(owner: string, input: unknown) {
    const content = noteContent(input)
    const fields = input as { noteId?: unknown; revision?: unknown; provider?: unknown }
    if ((fields.provider ?? 'openai') !== this.provider.id) {
      throw new ConflictException('Nhà cung cấp AI đã thay đổi. Xem lại thông báo trước khi gửi review.')
    }
    const note = fields.noteId == null ? null : resourceId(fields.noteId)
    const revision = note ? noteRevision(fields.revision) : null
    const id = randomUUID()
    await this.database.transaction(async client => {
      if (note) {
        const { rows: [current] } = await client.query(
          'SELECT revision FROM notes WHERE owner_id=$1 AND id=$2', [owner, note]
        )
        if (!current) throw new NotFoundException('Không tìm thấy ghi chú.')
        if (current.revision !== revision) throw new ConflictException('Ghi chú đã thay đổi. Hãy mở lại trước khi sửa.')
      }
      await client.query(`
        INSERT INTO review_requests (id,owner_id,note_id,note_revision,fingerprint,title,body,provider,source_fingerprint,status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending')
      `, [id, owner, note, revision, fingerprint(content), content.title, content.body, this.provider.id,
        sourceFingerprint(content.sourceUrl)])
      await client.query('INSERT INTO review_outbox (review_id) VALUES ($1)', [id])
    })
    return { id, status: 'pending' }
  }

  async status(owner: string, id: string) {
    const { rows: [review] } = await this.database.pool.query(
      `SELECT id,status,
        CASE WHEN source_fingerprint IS NULL THEN feedback - 'revisedNote' ELSE feedback END AS feedback
        FROM review_requests WHERE id=$1 AND owner_id=$2`, [id, owner]
    )
    if (!review) throw new NotFoundException('Không tìm thấy yêu cầu review.')
    const responseBody = review.status === 'completed' && isReviewFeedback(review.feedback)
      ? formatReviewResponse(review.feedback) : undefined
    return { ...review, responseBody }
  }

  async claim(id: string) {
    const { rows: [lease] } = await this.database.pool.query(`
      UPDATE review_requests
      SET status='processing',lease_token=$2,lease_until=now()+interval '90 seconds'
      WHERE id=$1 AND (status='pending' OR (status='processing' AND lease_until<=now()))
      RETURNING lease_token AS token,title,body,provider
    `, [id, randomUUID()])
    if (lease) return { state: 'claimed', lease }
    const { rows: [review] } = await this.database.pool.query(
      'SELECT status FROM review_requests WHERE id=$1', [id]
    )
    return { state: review && ['pending', 'processing'].includes(review.status) ? 'busy' : 'done' }
  }

  async complete(id: string, token: string, outcome: ReviewOutcome) {
    const { rows: [review] } = await this.database.pool.query(`
      UPDATE review_requests
      SET status=$3,feedback=$4,title=NULL,body=NULL,lease_token=NULL,lease_until=NULL,completed_at=now()
      WHERE id=$1 AND lease_token=$2 AND status='processing' AND lease_until>now()
      RETURNING EXTRACT(EPOCH FROM completed_at-created_at)::float8 AS elapsed
    `, [id, token, outcome.status, outcome.status === 'completed' ? outcome.feedback : null])
    if (review) {
      duration.observe({ status: outcome.status }, review.elapsed)
      outcomes.inc({ status: outcome.status })
      return { accepted: true }
    }
    const { rows: [current] } = await this.database.pool.query(
      'SELECT status FROM review_requests WHERE id=$1', [id]
    )
    return { accepted: !current || ['completed', 'failed'].includes(current.status) }
  }
}

@Controller('api/reviews')
export class ReviewController {
  constructor(private readonly reviews: ReviewService, private readonly limits: RateLimits) {}

  @Post()
  @HttpCode(202)
  async request(@Owner() owner: string, @Body() input: unknown) {
    await this.limits.take('review', owner, 15, 900)
    return this.reviews.request(owner, input)
  }

  @Get('provider')
  provider(@Owner() _owner: string) { return this.reviews.provider }

  @Get(':id')
  status(@Owner() owner: string, @Param('id') id: string) {
    return this.reviews.status(owner, resourceId(id))
  }
}

@Controller('internal/reviews')
export class InternalReviewController {
  private readonly bearer = Buffer.from('Bearer ' + sharedSecret('WORKER_SECRET'))

  constructor(private readonly reviews: ReviewService, private readonly usage: UsageService) {}

  private authorize(header?: string) {
    const provided = Buffer.from(header ?? '')
    if (provided.length !== this.bearer.length || !timingSafeEqual(provided, this.bearer)) {
      throw new UnauthorizedException()
    }
  }

  @Post(':id/claim')
  @HttpCode(200)
  claim(@Headers('authorization') header: string, @Param('id') id: string) {
    this.authorize(header)
    return this.reviews.claim(resourceId(id))
  }

  @Put(':id/usage/:attemptId')
  recordUsage(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('attemptId') attemptId: string, @Body() input: unknown) {
    this.authorize(header)
    if (!isUsageAttempt(input)) throw new BadRequestException('Usage không hợp lệ.')
    const { token } = input as typeof input & { token?: unknown }
    return this.usage.record(resourceId(id), resourceId(attemptId), resourceId(token), input)
  }

  @Put(':id/result')
  complete(@Headers('authorization') header: string, @Param('id') id: string, @Body() input: unknown) {
    this.authorize(header)
    const data = input as { token?: unknown; status?: unknown; feedback?: unknown } | undefined
    const token = resourceId(data?.token)
    if (data?.status === 'failed') return this.reviews.complete(resourceId(id), token, { status: 'failed' })
    if (data?.status === 'completed' && isReviewFeedback(data.feedback)) {
      return this.reviews.complete(resourceId(id), token, { status: 'completed', feedback: data.feedback })
    }
    throw new BadRequestException('Kết quả review không hợp lệ.')
  }
}
