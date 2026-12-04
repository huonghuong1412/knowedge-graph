import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { createServer } from 'node:http'
import { json, type NextFunction, type Request, type Response } from 'express'
import session from 'express-session'
import pgSession from 'connect-pg-simple'
import helmet from 'helmet'
import { collectDefaultMetrics, Histogram, register } from 'prom-client'
import { cookieName, cookieOptions, IdentityController, IdentityService, origin, secure } from './identity'
import { KnowledgeController, KnowledgeService } from './knowledge/knowledge'
import { TopicController, TopicService } from './knowledge/topics'
import { config, Database, RateLimits, sharedSecret } from './platform'
import { ReviewOutbox } from './review/outbox'
import { InternalReviewController, ReviewController, ReviewService } from './review/reviews'
import { seed } from './seed'
import { GoogleController, GoogleIdentity } from './google'
import { UsageController, UsageService } from './usage/usage'

@Module({
  controllers: [IdentityController, GoogleController, KnowledgeController, TopicController, ReviewController, InternalReviewController, UsageController],
  providers: [Database, RateLimits, IdentityService, GoogleIdentity, KnowledgeService, TopicService, ReviewService, ReviewOutbox, UsageService]
})
class AppModule {}

async function bootstrap() {
  const secret = sharedSecret('SESSION_SECRET')
  if (process.env.NODE_ENV === 'production' && !secure) throw new Error('Production APP_ORIGIN must use HTTPS')
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false })
  app.enableShutdownHooks()

  const db = app.get(Database)
  await db.migrate()
  await seed(db)
  app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false)
  app.use(helmet({ strictTransportSecurity: secure ? {} : false }))
  const express = app.getHttpAdapter().getInstance()
  express.disable('x-powered-by')
  express.get('/healthz', (_req: Request, res: Response) => res.sendStatus(200))
  express.get('/readyz', async (_req: Request, res: Response) => {
    try {
      await db.pool.query('SELECT 1')
      res.sendStatus(200)
    } catch {
      res.sendStatus(503)
    }
  })

  collectDefaultMetrics()
  const duration = new Histogram({
    name: 'knowledge_http_request_duration_seconds',
    help: 'Public HTTP API request duration',
    labelNames: ['method', 'status']
  })
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const stop = duration.startTimer()
    res.on('finish', () => stop({ method: req.method, status: String(res.statusCode) }))
    res.set('Cache-Control', 'no-store')
    if (['GET', 'HEAD'].includes(req.method) || req.get('origin') === origin) return next()
    res.status(403).json({ error: 'Yêu cầu không đến từ địa chỉ ứng dụng.' })
  })
  app.use(json({ limit: '128kb' }))
  app.use(['/api', '/internal/identity'], session({
    name: cookieName, secret,
    store: new (pgSession(session))({ pool: db.pool, tableName: 'user_sessions' }),
    saveUninitialized: false, resave: false,
    cookie: { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 }
  }))
  const document = new DocumentBuilder().setTitle('Synapse REST API').setVersion('1').build()
  SwaggerModule.setup('api/docs', app, () => {
    const spec = SwaggerModule.createDocument(app, document)
    for (const path of Object.keys(spec.paths)) {
      if (path.startsWith('/internal/')) delete spec.paths[path]
    }
    return spec
  }, { ui: false, jsonDocumentUrl: 'api/openapi.json' })

  await app.listen(Number(config('PORT', '8081')), '0.0.0.0')
  app.get(ReviewOutbox).start()
  const metrics = createServer(async (req, res) => {
    if (req.method !== 'GET' || req.url !== '/metrics') return res.writeHead(404).end()
    try {
      res.setHeader('Content-Type', register.contentType)
      res.end(await register.metrics())
    } catch {
      res.writeHead(500).end()
    }
  }).listen(Number(config('METRICS_PORT', '9091')), '0.0.0.0')
  const closeMetrics = () => metrics.close()
  process.once('SIGTERM', closeMetrics)
  process.once('SIGINT', closeMetrics)
}

bootstrap().catch(error => {
  console.error('API startup failed:', error.message)
  process.exit(1)
})
