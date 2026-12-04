import { Injectable, OnApplicationShutdown, ServiceUnavailableException, HttpException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Pool, PoolClient } from 'pg'
import Redis from 'ioredis'

export function config(name: string, fallback?: string) {
  const value = process.env[name] || fallback
  if (!value) throw new Error(`Missing configuration: ${name}`)
  return value
}

export function sharedSecret(name: string) {
  const value = config(name)
  if (Buffer.byteLength(value) < 32) throw new Error(`${name} must be at least 32 bytes`)
  return value
}

@Injectable()
export class Database implements OnApplicationShutdown {
  readonly pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 })

  constructor() {
    this.pool.on('error', error => console.error('PostgreSQL pool:', error.name))
  }

  async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await work(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async migrate() {
    const directory = config('MIGRATIONS_DIR', join(process.cwd(), 'migrations'))
    const migrations = (await readdir(directory)).filter(name => /^\d+_.*\.sql$/.test(name)).sort()
    if (!migrations.length) throw new Error('No database migrations found')
    await this.transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock(812468013)')
      await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)')
      for (const name of migrations) {
        const applied = await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name])
        if (applied.rowCount) continue
        await client.query(await readFile(join(directory, name), 'utf8'))
        await client.query('INSERT INTO schema_migrations VALUES ($1)', [name])
      }
    })
  }

  async onApplicationShutdown() {
    await this.pool.end()
  }
}

@Injectable()
export class RateLimits implements OnApplicationShutdown {
  private readonly redis = new Redis(config('REDIS_URL', 'redis://localhost:6379'), {
    connectTimeout: 3000, enableOfflineQueue: false, maxRetriesPerRequest: 0
  })

  constructor() {
    this.redis.on('error', error => console.error('Redis:', error.name))
  }

  async take(category: string, identity: string, limit: number, seconds: number) {
    const key = `synapse:rate:${category}:${createHash('sha256').update(identity).digest('hex')}`
    let count: number
    try {
      count = Number(await this.redis.eval(
        "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n",
        1, key, seconds
      ))
    } catch {
      throw new ServiceUnavailableException('Tạm thời chưa thể tiếp nhận yêu cầu. Vui lòng thử lại.')
    }
    if (count > limit) throw new HttpException('Quá nhiều yêu cầu. Vui lòng thử lại sau.', 429)
  }

  onApplicationShutdown() {
    this.redis.disconnect()
  }
}
