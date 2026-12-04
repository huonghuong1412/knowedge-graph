import { BeforeApplicationShutdown, Injectable } from '@nestjs/common'
import { Kafka, type Producer } from 'kafkajs'
import { Gauge } from 'prom-client'
import { reviewTopic, type ReviewRequested } from '../../../../packages/contracts/src/review'
import { config, Database } from '../platform'

const waiting = new Gauge({
  name: 'synapse_reviews_waiting', help: 'Reviews waiting or in progress', labelNames: ['status']
})

@Injectable()
export class ReviewOutbox implements BeforeApplicationShutdown {
  private readonly producer: Producer
  private running?: Promise<void>
  private timer?: NodeJS.Timeout
  private connected = false

  constructor(private readonly database: Database) {
    const kafka = new Kafka({
      clientId: 'synapse-api',
      brokers: config('KAFKA_BROKERS', 'localhost:9092').split(','),
      requestTimeout: 5000, retry: { retries: 2 }
    })
    this.producer = kafka.producer()
  }

  start() {
    this.timer = setInterval(() => {
      if (!this.running) {
        this.running = this.flush().catch(error => console.error('Review outbox:', error.name))
          .finally(() => { this.running = undefined })
      }
    }, 2000)
  }

  private async flush() {
    const { rows } = await this.database.pool.query(`
      SELECT status,count(*)::integer AS total
      FROM review_requests WHERE status IN ('pending','processing') GROUP BY status
    `)
    for (const status of ['pending', 'processing']) {
      waiting.set({ status }, rows.find(row => row.status === status)?.total ?? 0)
    }
    await this.database.transaction(async client => {
      const batch = await client.query<{ review_id: string }>(`
        SELECT review_id FROM review_outbox ORDER BY created_at LIMIT 25 FOR UPDATE SKIP LOCKED
      `)
      if (!batch.rowCount) return
      if (!this.connected) {
        await this.producer.connect()
        this.connected = true
      }
      await this.producer.send({
        topic: reviewTopic, acks: -1,
        messages: batch.rows.map(({ review_id: reviewId }) => {
          const event: ReviewRequested = { reviewId }
          return { key: reviewId, value: JSON.stringify(event) }
        })
      })
      await client.query('DELETE FROM review_outbox WHERE review_id=ANY($1::uuid[])', [
        batch.rows.map(row => row.review_id)
      ])
    })
  }

  async beforeApplicationShutdown() {
    clearInterval(this.timer)
    await this.running
    if (this.connected) await this.producer.disconnect()
  }
}
