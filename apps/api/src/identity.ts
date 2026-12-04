import {
  BadRequestException, Body, ConflictException, Controller, createParamDecorator, ExecutionContext,
  Get, HttpCode, Injectable, Post, Req, Res, UnauthorizedException
} from '@nestjs/common'
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Request, Response } from 'express'
import { config, Database, RateLimits } from './platform'

export interface Account {
  id: string
  email: string
}

declare module 'express-session' {
  interface SessionData {
    account?: Account
  }
}

export async function startSession(req: Request, account: Account) {
  await promisify(req.session.regenerate.bind(req.session))()
  req.session.account = account
  await promisify(req.session.save.bind(req.session))()
  return account
}

const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, scryptOptions, (error, key) => error ? reject(error) : resolve(key))
  })
}
export const origin = new URL(config('APP_ORIGIN', 'http://localhost:8080')).origin
export const secure = origin.startsWith('https:')
export const cookieName = secure ? '__Host-knowledge.sid' : 'knowledge.sid'
export const cookieOptions = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' }

export const Owner = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const account = context.switchToHttp().getRequest<Request>().session.account
  if (!account) throw new UnauthorizedException('Vui lòng đăng nhập.')
  return account.id
})

function credentials(input: unknown) {
  const data = input as { email?: unknown; password?: unknown } | undefined
  const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : ''
  const password = data?.password
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new BadRequestException('Nhập email hợp lệ và mật khẩu từ 12 đến 128 ký tự.')
  }
  return { email, password }
}

@Injectable()
export class IdentityService {
  constructor(private readonly database: Database) {}

  async register(input: unknown): Promise<Account> {
    const { email, password } = credentials(input)
    const salt = randomBytes(16).toString('hex')
    const hash = await deriveKey(password, salt)
    const { rows: [account] } = await this.database.pool.query<Account>(`
      INSERT INTO accounts (id,email,password_hash) VALUES ($1,$2,$3)
      ON CONFLICT (email) DO NOTHING RETURNING id,email
    `, [randomUUID(), email, salt + ':' + hash.toString('hex')])
    if (!account) throw new ConflictException('Email này đã được đăng ký.')
    return account
  }

  async authenticate(input: unknown): Promise<Account> {
    const { email, password } = credentials(input)
    const { rows: [account] } = await this.database.pool.query<Account & { password_hash: string | null }>(
      'SELECT id,email,password_hash FROM accounts WHERE email=$1', [email]
    )
    const [salt, stored] = account?.password_hash ? account.password_hash.split(':') : ['0'.repeat(32), '0'.repeat(128)]
    const hash = await deriveKey(password, salt)
    if (!timingSafeEqual(hash, Buffer.from(stored, 'hex')) || !account?.password_hash) {
      throw new UnauthorizedException('Email hoặc mật khẩu chưa đúng.')
    }
    return { id: account.id, email: account.email }
  }
}

@Controller('api')
export class IdentityController {
  constructor(private readonly identity: IdentityService, private readonly rate: RateLimits) {}

  @Post('register')
  async register(@Req() req: Request, @Body() data: unknown) {
    await this.rate.take('auth', req.ip ?? 'unknown', 20, 900)
    return startSession(req, await this.identity.register(data))
  }

  @Post('login')
  @HttpCode(200)
  async login(@Req() req: Request, @Body() data: unknown) {
    await this.rate.take('auth', req.ip ?? 'unknown', 20, 900)
    return startSession(req, await this.identity.authenticate(data))
  }

  @Get('me')
  me(@Req() req: Request, @Res() res: Response) {
    res.json(req.session.account ?? null)
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Owner() _owner: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await promisify(req.session.destroy.bind(req.session))()
    res.clearCookie(cookieName, cookieOptions)
  }
}
