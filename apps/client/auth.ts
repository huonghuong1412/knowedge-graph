import NextAuth, { CredentialsSignin, type User } from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import Google from 'next-auth/providers/google'
import { backend, backendSession, secureCookies } from './lib/api-server'

class AccountConflict extends CredentialsSignin { code = 'account_conflict' }
class TooManyAttempts extends CredentialsSignin { code = 'rate_limited' }

type VerifiedAccount = User & { id: string; email: string; apiCookie: string }

async function accountFrom(response: Response): Promise<VerifiedAccount | null> {
  if (!response.ok) return null
  const apiCookie = response.headers.get('set-cookie')?.split(';')[0]
  if (!apiCookie) return null
  return { ...await response.json(), apiCookie }
}

export const { handlers } = NextAuth(request => {
  let googleAccount: VerifiedAccount | null = null
  const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET)
  return {
    secret: process.env.AUTH_SECRET,
    trustHost: true,
    useSecureCookies: secureCookies(),
    session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60 },
    pages: { signIn: '/', error: '/' },
    providers: [
      Credentials({
        credentials: { email: {}, password: {}, intent: {} },
        async authorize(credentials, req) {
          const url = credentials.intent === 'register' ? '/api/register' : '/api/login'
          const response = await backend(url, req, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: credentials.email, password: credentials.password })
          })
          if (response.status === 409) throw new AccountConflict()
          if (response.status === 429) throw new TooManyAttempts()
          return accountFrom(response)
        }
      }),
      ...(googleEnabled ? [Google({ checks: ['pkce', 'state', 'nonce'] })] : [])
    ],
    callbacks: {
      async signIn({ account }) {
        if (account?.provider !== 'google') return true
        if (!account.id_token) return false
        const cookie = request && await backendSession(request)
        const response = await backend('/internal/identity/google', request, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer ' + process.env.IDENTITY_BRIDGE_SECRET
          },
          body: JSON.stringify({ idToken: account.id_token, link: Boolean(cookie) })
        }, cookie || undefined)
        if (response.status === 409) return '/?auth=google-conflict'
        googleAccount = await accountFrom(response)
        return Boolean(googleAccount)
      },
      async jwt({ token, user, account }) {
        const verified = account?.provider === 'google' ? googleAccount : user as VerifiedAccount | undefined
        if (account && !verified?.apiCookie) return null
        if (verified?.apiCookie) {
          token.sub = verified.id
          token.email = verified.email
          token.apiCookie = verified.apiCookie
        }
        return token
      }
    }
  }
})
