import { Body, ConflictException, Controller, Headers, HttpCode, Injectable, Post, Req, UnauthorizedException } from '@nestjs/common'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import type { Request } from 'express'
import { OAuth2Client } from 'google-auth-library'
import { type Account, startSession } from './identity'
import { Database, RateLimits, sharedSecret } from './platform'

@Injectable()
export class GoogleIdentity {
  private readonly clientId = process.env.GOOGLE_CLIENT_ID
  private readonly google = new OAuth2Client()

  constructor(private readonly database: Database) {}

  async authenticate(idToken: unknown, owner?: string): Promise<Account> {
    if (!this.clientId || typeof idToken !== 'string' || idToken.length > 10000) {
      throw new UnauthorizedException()
    }
    const claims = await this.google.verifyIdToken({ idToken, audience: this.clientId })
      .then(ticket => ticket.getPayload())
      .catch(() => { throw new UnauthorizedException() })
    const email = claims?.email?.toLowerCase()
    if (!claims?.sub || !claims.email_verified || !email) throw new UnauthorizedException()
    const subject = claims.sub
    return this.database.transaction(async db => {
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['google:' + subject])
      const { rows: [existing] } = await db.query<Account>(`
        SELECT a.id,a.email FROM google_identities g JOIN accounts a ON a.id=g.account_id WHERE g.subject=$1
      `, [subject])
      if (existing) {
        if (owner && existing.id !== owner) throw new ConflictException()
        return existing
      }
      if (owner) {
        const { rows: [account] } = await db.query<Account>('SELECT id,email FROM accounts WHERE id=$1', [owner])
        if (!account || account.email !== email) throw new ConflictException()
        const linked = await db.query(`
          INSERT INTO google_identities (subject,account_id) VALUES ($1,$2)
          ON CONFLICT DO NOTHING RETURNING subject
        `, [subject, owner])
        if (!linked.rowCount) throw new ConflictException()
        return account
      }
      const { rows: [account] } = await db.query<Account>(`
        INSERT INTO accounts (id,email) VALUES ($1,$2)
        ON CONFLICT (email) DO NOTHING RETURNING id,email
      `, [randomUUID(), email])
      if (!account) throw new ConflictException()
      await db.query('INSERT INTO google_identities (subject,account_id) VALUES ($1,$2)', [subject, account.id])
      return account
    })
  }
}

@Controller('internal/identity')
export class GoogleController {
  private readonly expected = Buffer.from('Bearer ' + sharedSecret('IDENTITY_BRIDGE_SECRET'))

  constructor(private readonly google: GoogleIdentity, private readonly rate: RateLimits) {}

  @Post('google')
  @HttpCode(200)
  async login(@Headers('authorization') bearer: string | undefined, @Req() req: Request,
    @Body() input: { idToken?: unknown; link?: unknown }) {
    const supplied = Buffer.from(bearer ?? '')
    if (supplied.length !== this.expected.length || !timingSafeEqual(supplied, this.expected)) {
      throw new UnauthorizedException()
    }
    await this.rate.take('google', req.ip ?? 'unknown', 20, 900)
    const owner = input?.link ? req.session.account?.id : undefined
    if (input?.link && !owner) throw new UnauthorizedException()
    const account = await this.google.authenticate(input?.idToken, owner)
    return startSession(req, account)
  }
}
