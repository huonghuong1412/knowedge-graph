import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import pgSession from 'connect-pg-simple'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import session from 'express-session'
import helmet from 'helmet'
import pg from 'pg'
import { collectDefaultMetrics, Histogram, register } from 'prom-client'

const env = process.env
const origin = new URL(env.APP_ORIGIN ?? 'http://localhost:8080').origin
const secure = origin.startsWith('https:')
const secret = env.SESSION_SECRET
if (!secret || Buffer.byteLength(secret) < 32) {
  throw new Error('SESSION_SECRET phải có ít nhất 32 byte')
}
if (env.NODE_ENV === 'production' && !secure) {
  throw new Error('Production yêu cầu APP_ORIGIN dùng HTTPS')
}

const pool = new pg.Pool({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 5000 })
pool.on('error', error => console.error('PostgreSQL:', error.code ?? error.name))
await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))

const app = express()
const api = express.Router()
const require = createRequire(import.meta.url)
const deriveKey = promisify(scrypt)
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const cookieName = secure ? '__Host-knowledge.sid' : 'knowledge.sid'
const cookie = { httpOnly: true, secure, sameSite: 'lax', path: '/' }
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const noteFields = 'id, title, body, source_url AS "sourceUrl", updated_at AS "updatedAt"'
const linkFields = 'id, source_id AS source, target_id AS target, label'

if (env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(helmet({
  contentSecurityPolicy: { directives: { upgradeInsecureRequests: secure ? [] : null } },
  strictTransportSecurity: secure ? {} : false
}))
app.get('/healthz', (_, res) => res.sendStatus(200))
app.get('/readyz', async (_, res) => {
  await pool.query('SELECT 1')
  res.sendStatus(200)
})

collectDefaultMetrics()
const duration = new Histogram({
  name: 'knowledge_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'status']
})
app.use((req, res, next) => {
  const timer = duration.startTimer()
  res.on('finish', () => timer({ method: req.method, status: String(res.statusCode) }))
  next()
})
app.get('/assets/cytoscape.min.js', (_, res) => {
  res.sendFile(join(dirname(require.resolve('cytoscape')), 'cytoscape.min.js'))
})
app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))))
app.use('/api', api)

api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (['GET', 'HEAD'].includes(req.method) || req.get('origin') === origin) return next()
  return res.status(403).json({ error: 'Yêu cầu không đến từ địa chỉ ứng dụng.' })
})
api.use(express.json({ limit: '128kb' }))
api.use(session({
  name: cookieName,
  secret,
  store: new (pgSession(session))({ pool, tableName: 'user_sessions' }),
  saveUninitialized: false,
  resave: false,
  cookie: { ...cookie, maxAge: 7 * 24 * 60 * 60 * 1000 }
}))

function invalid(message, status = 400) {
  return Object.assign(new Error(message), { status, visible: true })
}

function credentials(input) {
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  const password = input?.password
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw invalid('Nhập email hợp lệ và mật khẩu từ 12 đến 128 ký tự.')
  }
  return { email, password }
}

async function signIn(req, account) {
  await promisify(req.session.regenerate.bind(req.session))()
  req.session.account = { id: account.id, email: account.email }
  await promisify(req.session.save.bind(req.session))()
  return req.session.account
}

function textField(value, max, required = false) {
  if (value === undefined && !required) return ''
  if (typeof value !== 'string' || value.length > max || value.includes('\0') ||
      (required && !value.trim())) {
    throw invalid('Kiểm tra lại nội dung và độ dài các trường.')
  }
  return value.trim()
}

function noteInput(input) {
  const title = textField(input?.title, 120, true)
  const body = textField(input?.body, 20000)
  const sourceUrl = textField(input?.sourceUrl, 2048)
  if (sourceUrl && !['https:', 'http:'].includes(URL.parse(sourceUrl)?.protocol)) {
    throw invalid('Đường dẫn nguồn cần dùng HTTP hoặc HTTPS.')
  }
  return [title, body, sourceUrl]
}

function id(value) {
  if (typeof value !== 'string' || !uuid.test(value)) throw invalid('Không tìm thấy tài nguyên.', 404)
  return value.toLowerCase()
}

function found(result) {
  if (!result.rowCount) throw invalid('Không tìm thấy tài nguyên.', 404)
  return result.rows[0]
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' }
})
api.post('/register', authLimiter, async (req, res) => {
  const { email, password } = credentials(req.body)
  const salt = randomBytes(16).toString('hex')
  const hash = await deriveKey(password, salt, 64, scryptOptions)
  const result = await pool.query(
    'INSERT INTO accounts (id, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, email',
    [randomUUID(), email, salt + ':' + hash.toString('hex')]
  )
  if (!result.rowCount) throw invalid('Email này đã được đăng ký.', 409)
  res.status(201).json(await signIn(req, result.rows[0]))
})
api.post('/login', authLimiter, async (req, res) => {
  const { email, password } = credentials(req.body)
  const { rows: [account] } = await pool.query(
    'SELECT id, email, password_hash FROM accounts WHERE email = $1', [email]
  )
  const [salt, stored] = account ? account.password_hash.split(':') : ['0'.repeat(32), '0'.repeat(128)]
  const hash = await deriveKey(password, salt, 64, scryptOptions)
  if (!timingSafeEqual(hash, Buffer.from(stored, 'hex')) || !account) {
    throw invalid('Email hoặc mật khẩu chưa đúng.', 401)
  }
  res.json(await signIn(req, account))
})
api.get('/me', (req, res) => res.json(req.session.account ?? null))
api.use((req, res, next) => {
  if (!req.session.account) return next(invalid('Vui lòng đăng nhập.', 401))
  req.owner = req.session.account.id
  return next()
})
api.post('/logout', async (req, res) => {
  await promisify(req.session.destroy.bind(req.session))()
  res.clearCookie(cookieName, cookie).sendStatus(204)
})
api.get('/graph', async (req, res) => {
  const { rows: [graph] } = await pool.query(`
    SELECT COALESCE((SELECT json_agg(note) FROM (
      SELECT ${noteFields} FROM notes WHERE owner_id = $1 ORDER BY updated_at DESC, id
    ) AS note), '[]'::json) AS notes,
    COALESCE((SELECT json_agg(link) FROM (
      SELECT ${linkFields} FROM links WHERE owner_id = $1 ORDER BY id
    ) AS link), '[]'::json) AS links
  `, [req.owner])
  res.json(graph)
})
api.post('/notes', async (req, res) => {
  const result = await pool.query(`
    INSERT INTO notes (owner_id, id, title, body, source_url)
    VALUES ($1, $2, $3, $4, $5) RETURNING ${noteFields}
  `, [req.owner, randomUUID(), ...noteInput(req.body)])
  res.status(201).json(found(result))
})
api.put('/notes/:id', async (req, res) => {
  const result = await pool.query(`
    UPDATE notes SET title = $3, body = $4, source_url = $5, updated_at = now()
    WHERE owner_id = $1 AND id = $2 RETURNING ${noteFields}
  `, [req.owner, id(req.params.id), ...noteInput(req.body)])
  res.json(found(result))
})
api.delete('/notes/:id', async (req, res) => {
  found(await pool.query(
    'DELETE FROM notes WHERE owner_id = $1 AND id = $2 RETURNING id', [req.owner, id(req.params.id)]
  ))
  res.sendStatus(204)
})
api.post('/links', async (req, res) => {
  const source = id(req.body?.source)
  const target = id(req.body?.target)
  const label = textField(req.body?.label, 80, true)
  if (source === target) throw invalid('Chọn hai ghi chú khác nhau.')
  try {
    const result = await pool.query(`
      INSERT INTO links (owner_id, id, source_id, target_id, label)
      VALUES ($1, $2, $3, $4, $5) RETURNING ${linkFields}
    `, [req.owner, randomUUID(), source, target, label])
    res.status(201).json(found(result))
  } catch (error) {
    if (error.code === '23503') throw invalid('Không tìm thấy ghi chú.', 404)
    if (error.code === '23505') throw invalid('Liên kết này đã tồn tại.', 409)
    throw error
  }
})
api.delete('/links/:id', async (req, res) => {
  found(await pool.query(
    'DELETE FROM links WHERE owner_id = $1 AND id = $2 RETURNING id', [req.owner, id(req.params.id)]
  ))
  res.sendStatus(204)
})
api.use((_, res) => res.status(404).json({ error: 'Không tìm thấy tài nguyên.' }))
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error.visible) return res.status(error.status).json({ error: error.message })
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Nội dung quá dài.' })
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dữ liệu không hợp lệ.' })
  console.error('HTTP:', req.method, error.code ?? error.name)
  return res.status(500).json({ error: 'Có lỗi xảy ra. Vui lòng thử lại.' })
})

const web = app.listen(Number(env.PORT ?? 8080), '0.0.0.0')
const metrics = createServer(async (req, res) => {
  if (req.method !== 'GET' || req.url !== '/metrics') return res.writeHead(404).end()
  try {
    res.setHeader('Content-Type', register.contentType)
    res.end(await register.metrics())
  } catch {
    res.writeHead(500).end()
  }
}).listen(Number(env.METRICS_PORT ?? 9091), '0.0.0.0')

process.once('SIGTERM', () => {
  metrics.close()
  web.close(() => pool.end().finally(() => process.exit(0)))
})
