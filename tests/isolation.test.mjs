import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'

const origin = process.env.TEST_ORIGIN
const apiUrl = process.env.TEST_API_URL ?? origin
const password = 'an isolated testing password'

function client(base) {
  const cookies = new Map()
  return async (path, method = 'GET', body, form = false) => {
    const headers = {
      origin,
      cookie: [...cookies].map(([name, value]) => name + '=' + value).join('; ')
    }
    if (body !== undefined) headers['content-type'] = form ? 'application/x-www-form-urlencoded' : 'application/json'
    const response = await fetch(new URL('/api' + path, base), {
      method, headers, redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      body: body === undefined ? undefined : form ? new URLSearchParams(body) : JSON.stringify(body)
    })
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';')
      const at = pair.indexOf('=')
      const name = pair.slice(0, at)
      const value = pair.slice(at + 1)
      if (value) cookies.set(name, value)
      else cookies.delete(name)
    }
    const content = await response.text()
    return { status: response.status, data: content && response.headers.get('content-type')?.includes('json') ? JSON.parse(content) : content }
  }
}

async function finishedReview(user, note) {
  const started = await user('/reviews', 'POST', note)
  assert.equal(started.status, 202)
  for (let i = 0; i < 60; i++) {
    const result = await user('/reviews/' + started.data.id)
    assert.equal(result.status, 200)
    if (result.data.status === 'completed') return started.data.id
    assert.notEqual(result.data.status, 'failed', 'AI stub should complete the review')
    await delay(1000)
  }
  assert.fail('The review did not finish in 60 seconds')
}

test('isolates accounts and binds a completed review to the exact note revision', { skip: !origin }, async () => {
  const alice = client(apiUrl)
  const bob = client(apiUrl)
  const email = `a-${randomUUID()}@example.test`
  assert.equal((await alice('/graph')).status, 401)
  assert.equal((await alice('/register', 'POST', { email, password })).status, 201)
  assert.equal((await bob('/register', 'POST', { email: `b-${randomUUID()}@example.test`, password })).status, 201)

  const note = { title: 'Chỉ mục', body: 'Ghi chú thử nghiệm' }
  assert.equal((await alice('/notes', 'POST', note)).status, 400)
  const reviewId = await finishedReview(alice, note)
  assert.equal((await bob('/reviews/' + reviewId)).status, 404)
  assert.equal((await bob('/notes', 'POST', { ...note, reviewId })).status, 409)
  assert.equal((await alice('/notes', 'POST', { ...note, title: 'Đã đổi', reviewId })).status, 409)
  const first = await alice('/notes', 'POST', { ...note, reviewId })
  assert.equal(first.status, 201)
  assert.equal(first.data.category, 'Kiến thức tổng hợp')
  assert.equal(first.data.automaticLink, null)
  assert.equal((await alice('/notes', 'POST', { ...note, reviewId })).status, 409)

  const second = await bob('/notes', 'POST', { ...note, reviewId: await finishedReview(bob, note) })
  assert.equal(second.status, 201)
  assert.equal(second.data.automaticLink, null)
  assert.deepEqual((await bob('/graph')).data.notes.map(row => row.id), [second.data.id])
  assert.equal((await bob('/notes/' + first.data.id, 'DELETE')).status, 404)
  assert.equal((await bob('/links', 'POST', { source: second.data.id, target: first.data.id, label: 'liên quan đến' })).status, 404)

  const edited = { ...note, body: 'Nội dung mới', revision: first.data.revision, noteId: first.data.id }
  const [editId, staleId] = [await finishedReview(alice, edited), await finishedReview(alice, edited)]
  assert.equal((await alice('/notes/' + first.data.id, 'PUT', { ...edited, reviewId: editId })).status, 200)
  assert.equal((await alice('/notes/' + first.data.id, 'PUT', { ...edited, reviewId: staleId })).status, 409)
  const relatedNote = { title: 'PostgreSQL', body: 'Cơ sở dữ liệu thử nghiệm' }
  const related = await alice('/notes', 'POST', { ...relatedNote, reviewId: await finishedReview(alice, relatedNote) })
  assert.equal(related.status, 201)
  assert.equal(related.data.automaticLink.source, related.data.id)
  assert.equal(related.data.automaticLink.target, first.data.id)
  const closerNote = { title: 'Chỉ mục B-tree', body: 'Cơ chế tra cứu theo cây' }
  const closer = await alice('/notes', 'POST', { ...closerNote, reviewId: await finishedReview(alice, closerNote) })
  assert.equal(closer.status, 201)
  assert.equal(closer.data.automaticLink.target, first.data.id, 'a title match wins over a newer node')
  assert.equal((await alice('/notes/' + closer.data.id, 'DELETE')).status, 204)
  const edge = await alice('/links', 'POST', { source: first.data.id, target: related.data.id, label: 'liên quan đến' })
  assert.equal(edge.status, 201)
  assert.equal((await bob('/links/' + edge.data.id, 'DELETE')).status, 404)
  assert.equal((await alice('/notes/' + related.data.id, 'DELETE')).status, 204)
  assert.deepEqual((await alice('/graph')).data.links, [])
  assert.equal((await alice('/logout', 'POST')).status, 204)
  assert.equal((await alice('/graph')).status, 401)
  assert.equal((await alice('/login', 'POST', { email, password })).status, 200)
  assert.equal((await alice('/graph')).data.notes[0].body, edited.body)
})

test('Auth.js signs in the seeded user and proxies the private graph', {
  skip: !origin || !process.env.TEST_SEED_EMAIL
}, async () => {
  const browser = client(origin)
  const csrf = await browser('/auth/csrf')
  assert.equal(csrf.status, 200)
  assert.equal(typeof csrf.data.csrfToken, 'string')
  await browser('/auth/callback/credentials', 'POST', {
    csrfToken: csrf.data.csrfToken,
    email: process.env.TEST_SEED_EMAIL,
    password: process.env.TEST_SEED_PASSWORD,
    intent: 'login',
    callbackUrl: origin
  }, true)
  const user = await browser('/me')
  assert.equal(user.status, 200)
  assert.equal(user.data.email, process.env.TEST_SEED_EMAIL)
  const graph = await browser('/graph')
  assert.equal(graph.status, 200)
  assert.ok(graph.data.notes.some(note => note.title === 'Kubernetes'))
  assert.ok(graph.data.links.length > 0)
  assert.equal((await browser('/logout', 'POST')).status, 204)
  assert.equal((await browser('/graph')).status, 401)
})
