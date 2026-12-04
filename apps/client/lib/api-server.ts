import { getToken } from 'next-auth/jwt'

export const publicOrigin = () => new URL(process.env.AUTH_URL ?? 'http://localhost:8080').origin
export const secureCookies = () => publicOrigin().startsWith('https:')

export async function backendSession(req: Request) {
  const token = await getToken({ req, secret: process.env.AUTH_SECRET, secureCookie: secureCookies() })
  return typeof token?.apiCookie === 'string' ? token.apiCookie : undefined
}

export async function backend(
  path: string,
  request: Request | undefined,
  init: RequestInit = {},
  cookie?: string
) {
  const headers = new Headers(init.headers)
  headers.set('origin', publicOrigin())
  headers.set('x-forwarded-proto', new URL(publicOrigin()).protocol.slice(0, -1))
  const ip = request?.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
  if (ip) headers.set('x-forwarded-for', ip)
  if (cookie) headers.set('cookie', cookie)
  return fetch(new URL(path, process.env.INTERNAL_API_URL ?? 'http://localhost:8081'), {
    ...init, headers, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(12000)
  })
}
