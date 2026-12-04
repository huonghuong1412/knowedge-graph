import { randomUUID, randomBytes, scrypt } from 'node:crypto'
import { Database } from './platform'

const nodes = [
  ['Docker', 'Đóng gói ứng dụng cùng thư viện vào một image.'],
  ['Kubernetes', 'Triển khai và quản lý các container trong một cụm.'],
  ['Prometheus', 'Thu thập số liệu vận hành của ứng dụng theo thời gian.'],
  ['Grafana', 'Hiển thị số liệu Prometheus trên dashboard.']
]

export async function seed(database: Database) {
  if (process.env.SEED_DEMO !== 'true') return
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production')
  const email = process.env.SEED_EMAIL?.trim().toLowerCase()
  const password = process.env.SEED_PASSWORD
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !password || password.length < 12 || password.length > 128) {
    throw new Error('SEED_EMAIL and SEED_PASSWORD (12–128 characters) are required for demo seeding')
  }
  const salt = randomBytes(16).toString('hex')
  const hash = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key))
  })
  await database.transaction(async client => {
    const owner = randomUUID()
    const account = await client.query(`
      INSERT INTO accounts (id,email,password_hash) VALUES ($1,$2,$3)
      ON CONFLICT (email) DO NOTHING RETURNING id
    `, [owner, email, salt + ':' + hash.toString('hex')])
    if (!account.rowCount) return
    const ids = nodes.map(() => randomUUID())
    for (const [index, [title, body]] of nodes.entries()) {
      await client.query('INSERT INTO notes (owner_id,id,title,body) VALUES ($1,$2,$3,$4)', [owner, ids[index], title, body])
    }
    await client.query(`
      INSERT INTO links (owner_id,id,source_id,target_id,label)
      VALUES ($1,$2,$3,$4,'chạy image'),($1,$5,$6,$7,'thu thập chỉ số từ'),($1,$8,$9,$6,'đọc chỉ số từ')
    `, [owner, randomUUID(), ids[1], ids[0], randomUUID(), ids[2], ids[1], randomUUID(), ids[3]])
  })
}
