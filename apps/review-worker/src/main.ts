import 'reflect-metadata'
import { Injectable, Module, OnApplicationShutdown } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { Kafka, type EachMessagePayload } from 'kafkajs'
import { collectDefaultMetrics, Counter, register } from 'prom-client'
import { reviewTopic, uuidPattern, type ReviewLease, type ReviewOutcome } from '../../../packages/contracts/src/review'
import { Reviewer, ReviewError } from './reviewer'

const retries = new Counter({ name: 'synapse_review_ai_retries_total', help: 'Retried requests to the AI provider' })

@Injectable()
class ReviewConsumer implements OnApplicationShutdown {
  private readonly kafka = new Kafka({
    clientId: 'synapse-review-worker',
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    requestTimeout: 5000
  })
  private readonly consumer = this.kafka.consumer({ groupId: 'synapse-review-v1', sessionTimeout: 60000 })
  private readonly secret = process.env.WORKER_SECRET
  private readonly origin = process.env.INTERNAL_API_URL ?? 'http://localhost:8081'
  private stopping = false

  constructor(private readonly reviewer: Reviewer) {
    if (!this.secret || Buffer.byteLength(this.secret) < 32) throw new Error('WORKER_SECRET must be at least 32 bytes')
  }

  async start() {
    this.consumer.on(this.consumer.events.CRASH, ({ payload }) => {
      if (!this.stopping && !payload.restart) process.exit(1)
    })
    await this.consumer.connect()
    await this.consumer.subscribe({ topic: reviewTopic, fromBeginning: true })
    await this.consumer.run({ eachMessage: item => this.handle(item) })
  }

  private async internal<T>(reviewId: string, path: string, method: string, body?: object): Promise<T> {
    const response = await fetch(new URL(`/internal/reviews/${reviewId}/${path}`, this.origin), {
      method,
      headers: { authorization: 'Bearer ' + this.secret, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(7000)
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error('Internal API status ' + response.status)
    }
    return response.json() as Promise<T>
  }

  private async reviewLease(id: string, lease: ReviewLease, heartbeat: EachMessagePayload['heartbeat']): Promise<ReviewOutcome> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const attemptId = randomUUID()
      let review
      try {
        review = await this.reviewer.review(lease)
      } catch (error) {
        if (!(error instanceof ReviewError)) throw error
        if (error.usage) {
          await this.internal(id, 'usage/' + attemptId, 'PUT', { ...error.usage, token: lease.token })
        }
        if (!error.retryable || attempt === 2) break
        retries.inc()
        await delay(1000 * (attempt + 1))
        await heartbeat()
        continue
      }
      await this.internal(id, 'usage/' + attemptId, 'PUT', { ...review.usage, token: lease.token })
      return { status: 'completed', feedback: review.feedback }
    }
    return { status: 'failed' }
  }

  private async handle({ message, heartbeat }: EachMessagePayload) {
    let id: unknown
    try {
      id = JSON.parse(message.value?.toString() ?? '').reviewId
    } catch {
      console.warn('Invalid review message')
      return
    }
    if (typeof id !== 'string' || !uuidPattern.test(id)) return
    try {
      while (!this.stopping) {
        const claim = await this.internal<
          { state: 'done' | 'busy' } | { state: 'claimed'; lease: ReviewLease }
        >(id, 'claim', 'POST')
        if (claim.state === 'done') return
        if (claim.state !== 'claimed') {
          await delay(2500)
          await heartbeat()
          continue
        }
        const outcome = await this.reviewLease(id, claim.lease, heartbeat)
        const result = await this.internal<{ accepted: boolean }>(
          id, 'result', 'PUT', { ...outcome, token: claim.lease.token }
        )
        if (result.accepted) return
        await heartbeat()
      }
      throw new Error('Worker shutting down before acknowledging review')
    } catch (error) {
      console.error('Review task will be redelivered:', id, (error as Error).message)
      throw error
    }
  }

  async onApplicationShutdown() {
    this.stopping = true
    await this.consumer.disconnect()
  }
}

@Module({ providers: [Reviewer, ReviewConsumer] })
class WorkerModule {}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule)
  app.enableShutdownHooks()
  collectDefaultMetrics()
  await app.get(ReviewConsumer).start()
  const metrics = createServer(async (req, res) => {
    if (req.method !== 'GET' || req.url !== '/metrics') return res.writeHead(404).end()
    try {
      res.setHeader('Content-Type', register.contentType)
      res.end(await register.metrics())
    } catch {
      res.writeHead(500).end()
    }
  }).listen(Number(process.env.METRICS_PORT || 9091), '0.0.0.0')
  const closeMetrics = () => metrics.close()
  process.once('SIGTERM', closeMetrics)
  process.once('SIGINT', closeMetrics)
}

bootstrap().catch(error => {
  console.error('Worker startup failed:', error.message)
  process.exit(1)
})
