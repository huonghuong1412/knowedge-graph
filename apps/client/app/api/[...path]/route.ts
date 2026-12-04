import { backend, backendSession, publicOrigin } from '../../../lib/api-server'

type Context = { params: Promise<{ path: string[] }> }
const routes: Record<string, RegExp> = {
  GET: /^(?:me|graph(?:\/(?:overview|branch|search|note\/[0-9a-f-]+))?|usage|openapi\.json|reviews\/(?:provider|[0-9a-f-]+))$/,
  POST: /^(?:logout|notes|links|reviews|graph\/suggest-parent)$/,
  PUT: /^notes\/[0-9a-f-]+(?:\/parent)?$/,
  DELETE: /^(?:notes|links)\/[0-9a-f-]+$/
}

async function readBody(req: Request): Promise<string | Response | undefined> {
  const maximumBytes = 131072
  const tooLarge = () => Response.json({ error: 'Nội dung quá dài.' }, { status: 413 })
  if (Number(req.headers.get('content-length') ?? 0) > maximumBytes) return tooLarge()
  const reader = req.body?.getReader()
  if (!reader) return undefined

  const decoder = new TextDecoder()
  let size = 0
  let body = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maximumBytes) {
      await reader.cancel()
      return tooLarge()
    }
    body += decoder.decode(value, { stream: true })
  }
  return body + decoder.decode()
}

async function forward(req: Request, context: Context) {
  const { path } = await context.params
  const route = path.join('/')
  if (!routes[req.method]?.test(route)) return Response.json({ error: 'Không tìm thấy tài nguyên.' }, { status: 404 })
  if (req.method !== 'GET' && req.headers.get('origin') !== publicOrigin()) {
    return Response.json({ error: 'Yêu cầu không đến từ địa chỉ ứng dụng.' }, { status: 403 })
  }
  const cookie = await backendSession(req)
  if (!cookie && route === 'me') return Response.json(null, { headers: { 'cache-control': 'no-store' } })
  if (!cookie && route !== 'openapi.json') {
    return Response.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 })
  }
  const withBody = req.method === 'POST' || req.method === 'PUT'
  const body = withBody ? await readBody(req) : undefined
  if (body instanceof Response) return body
  try {
    const query = ['usage', 'graph/branch', 'graph/search'].includes(route) ? new URL(req.url).search : ''
    const response = await backend('/api/' + path.map(encodeURIComponent).join('/') + query, req, {
      method: req.method, body,
      headers: withBody ? { 'content-type': 'application/json' } : undefined
    }, cookie)
    return new Response(response.status === 204 ? null : response.body, {
      status: response.status,
      headers: { 'content-type': response.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' }
    })
  } catch {
    return Response.json({ error: 'Dịch vụ đang bận. Vui lòng thử lại.' }, { status: 503 })
  }
}

export const GET = forward
export const POST = forward
export const PUT = forward
export const DELETE = forward
