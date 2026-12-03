import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'

const origin = process.env.TEST_ORIGIN

test('each account sees and modifies only its own graph', { skip: !origin }, async () => {
  function client() {
    let cookie = ''
    return async (path, method = 'GET', body) => {
      const response = await fetch(new URL('/api' + path, origin), {
        method,
        headers: { origin, cookie, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      })
      cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie
      return { status: response.status, data: response.status === 204 ? null : await response.json() }
    }
  }

  const alice = client()
  const bob = client()
  const password = 'a long testing password'
  const email = `a-${randomUUID()}@example.test`
  assert.equal((await alice('/graph')).status, 401)
  assert.equal((await alice('/register', 'POST', { email, password })).status, 201)
  assert.equal((await bob('/register', 'POST', { email: `b-${randomUUID()}@example.test`, password })).status, 201)

  const note = { title: 'Chỉ mục', body: '' }
  const first = await alice('/notes', 'POST', note)
  const second = await bob('/notes', 'POST', note)
  assert.equal(first.status, 201)
  assert.equal(second.status, 201)
  assert.deepEqual((await bob('/graph')).data.notes.map(row => row.id), [second.data.id])
  assert.equal((await bob('/notes/' + first.data.id, 'PUT', note)).status, 404)
  assert.equal((await bob('/notes/' + first.data.id, 'DELETE')).status, 404)
  assert.equal((await bob('/links', 'POST', {
    source: second.data.id, target: first.data.id, label: 'liên quan đến'
  })).status, 404)

  const third = await alice('/notes', 'POST', { title: 'PostgreSQL' })
  const link = await alice('/links', 'POST', {
    source: first.data.id, target: third.data.id, label: 'liên quan đến'
  })
  assert.equal(link.status, 201)
  assert.equal((await bob('/links/' + link.data.id, 'DELETE')).status, 404)
  assert.equal((await alice('/notes/' + third.data.id, 'DELETE')).status, 204)
  assert.deepEqual((await alice('/graph')).data.links, [])
  assert.equal((await alice('/logout', 'POST')).status, 204)
  assert.equal((await alice('/graph')).status, 401)
  assert.equal((await alice('/login', 'POST', { email, password })).status, 200)
  assert.equal((await alice('/graph')).data.notes[0].id, first.data.id)
})
