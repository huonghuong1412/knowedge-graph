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
  const provider = await user('/reviews/provider')
  assert.equal(provider.status, 200)
  const started = await user('/reviews', 'POST', { ...note, provider: provider.data.id })
  assert.equal(started.status, 202)
  for (let i = 0; i < 60; i++) {
    const result = await user('/reviews/' + started.data.id)
    assert.equal(result.status, 200)
    if (result.data.status === 'completed') {
      const topics = result.data.feedback.relatedTopics
      assert.ok(Array.isArray(topics) && topics.length <= 4)
      if (provider.data.id === 'stub') assert.ok(topics.length > 0)
      for (const topic of topics) {
        assert.ok(topic.title.trim())
        assert.ok(topic.explanation.trim())
      }
      return started.data.id
    }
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
  assert.equal((await alice('/usage')).status, 401)
  assert.equal((await alice('/reviews/provider')).status, 401)
  assert.equal((await alice('/register', 'POST', { email, password })).status, 201)
  assert.equal((await bob('/register', 'POST', { email: `b-${randomUUID()}@example.test`, password })).status, 201)

  const note = { title: 'Chỉ mục', body: 'Ghi chú thử nghiệm' }
  const provider = await alice('/reviews/provider')
  assert.deepEqual(Object.keys(provider.data).sort(), ['id', 'label'])
  const differentProvider = provider.data.id === 'openai' ? 'deepseek' : 'openai'
  assert.equal((await alice('/reviews', 'POST', { ...note, provider: differentProvider })).status, 409)
  const unreviewed = await alice('/notes', 'POST', { title: 'Ảnh thiên văn', body: 'Ghi chú tự viết' })
  assert.equal(unreviewed.status, 201)
  assert.equal(unreviewed.data.category, null)
  const manualEdit = await alice('/notes/' + unreviewed.data.id, 'PUT', {
    title: 'Ảnh thiên văn', body: 'Nội dung mới', revision: unreviewed.data.revision
  })
  assert.equal(manualEdit.status, 200)
  assert.equal(manualEdit.data.body, 'Nội dung mới')
  assert.equal((await alice('/notes/' + unreviewed.data.id, 'DELETE')).status, 204)
  const reviewId = await finishedReview(alice, note)
  const pendingReport = await alice('/usage?days=7')
  assert.equal(pendingReport.status, 200)
  const unlinked = pendingReport.data.recent.find(row => row.reviewId === reviewId)
  assert.ok(unlinked)
  assert.equal(unlinked.noteId, null)
  assert.equal(unlinked.provider, provider.data.id)
  if (provider.data.id === 'stub') assert.equal(unlinked.totalTokens, null)
  assert.equal((await bob('/reviews/' + reviewId)).status, 404)
  assert.equal((await bob('/notes', 'POST', { ...note, reviewId })).status, 409)
  assert.equal((await alice('/notes', 'POST', { ...note, title: 'Đã đổi', reviewId })).status, 409)
  const first = await alice('/notes', 'POST', { ...note, reviewId })
  assert.equal(first.status, 201)
  assert.equal(first.data.category, 'Kiến thức tổng hợp')
  assert.equal(first.data.automaticLink, null)
  const linkedReport = await alice('/usage?note=' + first.data.id)
  assert.equal(linkedReport.status, 200)
  assert.equal(linkedReport.data.noteTitle, note.title)
  assert.equal(linkedReport.data.recent.find(row => row.reviewId === reviewId).noteId, first.data.id)
  const otherOwnerReport = await bob('/usage?note=' + first.data.id)
  assert.equal(otherOwnerReport.status, 200)
  assert.equal(otherOwnerReport.data.noteTitle, null)
  assert.deepEqual(otherOwnerReport.data.recent, [])
  assert.equal((await alice('/notes', 'POST', { ...note, reviewId })).status, 409)

  const second = await bob('/notes', 'POST', { ...note, reviewId: await finishedReview(bob, note) })
  assert.equal(second.status, 201)
  assert.equal(second.data.automaticLink, null)
  assert.deepEqual((await bob('/graph')).data.notes.map(row => row.id), [second.data.id])
  assert.equal((await bob('/notes/' + first.data.id, 'DELETE')).status, 404)
  assert.equal((await bob('/links', 'POST', { source: second.data.id, target: first.data.id, label: 'liên quan đến' })).status, 404)

  const edited = { ...note, body: 'Nội dung mới', revision: first.data.revision, noteId: first.data.id }
  const [editId, staleId] = [await finishedReview(alice, edited), await finishedReview(alice, edited)]
  const editReport = await alice('/usage?note=' + first.data.id)
  assert.ok(editReport.data.recent.some(row => row.reviewId === editId))
  assert.equal((await alice('/notes/' + first.data.id, 'PUT', { ...edited, reviewId: editId })).status, 200)
  assert.equal((await alice('/notes/' + first.data.id, 'PUT', { ...edited, reviewId: staleId })).status, 409)
  const relatedNote = { title: 'PostgreSQL', body: 'Cơ sở dữ liệu thử nghiệm', sourceUrl: 'https://example.test/postgres' }
  const relatedReviewId = await finishedReview(alice, relatedNote)
  const { data: { responseBody, feedback } } = await alice('/reviews/' + relatedReviewId)
  assert.ok(responseBody.includes(feedback.summary))
  for (const topic of feedback.relatedTopics) assert.ok(responseBody.includes(topic.title))
  const saveRelated = { ...relatedNote, body: responseBody, reviewId: relatedReviewId, acceptAiResponse: true }
  assert.equal((await alice('/notes', 'POST', { ...saveRelated, acceptAiResponse: false })).status, 409)
  assert.equal((await alice('/notes', 'POST', { ...saveRelated, body: saveRelated.body + ' Đã sửa thêm.' })).status, 409)
  assert.equal((await alice('/notes', 'POST', { ...saveRelated, sourceUrl: 'https://example.test/changed' })).status, 409)
  const related = await alice('/notes', 'POST', saveRelated)
  assert.equal(related.status, 201)
  assert.equal(related.data.title, saveRelated.title)
  assert.equal(related.data.body, saveRelated.body)
  assert.equal(related.data.sourceUrl, relatedNote.sourceUrl)
  assert.equal(related.data.automaticLink, null, 'an unrelated new note does not link to the most recent note')
  const closerNote = { title: 'Chỉ mục B-tree', body: 'Cơ chế tra cứu theo cây' }
  const closer = await alice('/notes', 'POST', { ...closerNote, reviewId: await finishedReview(alice, closerNote) })
  assert.equal(closer.status, 201)
  assert.equal(closer.data.automaticLink.target, first.data.id, 'a title match wins over a newer node')
  assert.equal((await alice('/notes/' + closer.data.id + '/parent', 'PUT', { parentId: related.data.id })).status, 200)
  const childNote = { title: 'Chỉ mục B-tree nâng cao', body: 'Tìm hiểu thêm về Chỉ mục B-tree' }
  const childReview = await finishedReview(alice, childNote)
  assert.equal((await alice('/notes', 'POST', { ...childNote, reviewId: childReview, parentId: second.data.id })).status, 404)
  const child = await alice('/notes', 'POST', { ...childNote, reviewId: childReview, parentId: related.data.id })
  assert.equal(child.status, 201)
  assert.equal(child.data.parentId, related.data.id)
  assert.equal(child.data.automaticLinks[0].target, closer.data.id)
  const branch = await alice('/graph/branch?parent=' + related.data.id)
  assert.equal(branch.status, 200)
  assert.deepEqual(new Set(branch.data.notes.map(row => row.id)), new Set([closer.data.id, child.data.id]))
  assert.ok(branch.data.links.some(link => link.source === child.data.id && link.target === closer.data.id))
  const detail = await alice('/graph/note/' + closer.data.id)
  assert.deepEqual(detail.data.trail.map(row => row.id), [related.data.id, closer.data.id])
  assert.ok(detail.data.related.some(link => link.otherId === first.data.id))
  assert.equal((await alice('/graph/search?q=chi%20muc')).data[0].id, first.data.id)
  assert.equal((await bob('/graph/branch?parent=' + related.data.id)).status, 404)
  assert.equal((await alice('/notes/' + related.data.id + '/parent', 'PUT', { parentId: child.data.id })).status, 409)
  const edge = await alice('/links', 'POST', { source: first.data.id, target: related.data.id, label: 'liên quan đến' })
  assert.equal(edge.status, 201)
  assert.equal((await bob('/links/' + edge.data.id, 'DELETE')).status, 404)
  assert.equal((await alice('/notes/' + related.data.id, 'DELETE')).status, 204)
  const detached = await alice('/graph/note/' + child.data.id)
  assert.equal(detached.data.note.parentId, null)
  assert.equal((await alice('/notes/' + closer.data.id, 'DELETE')).status, 204)
  assert.equal((await alice('/notes/' + child.data.id, 'DELETE')).status, 204)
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
  assert.equal((await browser('/usage?days=7')).status, 200)
  assert.equal((await browser('/logout', 'POST')).status, 204)
  assert.equal((await browser('/graph')).status, 401)
})
