import { createGraph } from './graph.js'
import { signIn, signOut } from 'next-auth/react'

export async function mountWorkspace() {

const $ = id => document.getElementById(id)
const sampleNotes = [
  ['web', 'Ứng dụng web', 'Giao diện và API cùng phục vụ người dùng.', 360, 230],
  ['docker', 'Docker', 'Đóng gói ứng dụng và phụ thuộc thành một image.', 116, 145],
  ['k8s', 'Kubernetes', 'Chạy và cập nhật các container trên một cụm.', 345, 55],
  ['grafana', 'Grafana', 'Hiển thị số liệu vận hành trên dashboard.', 665, 140],
  ['prometheus', 'Prometheus', 'Thu thập và truy vấn số liệu theo thời gian.', 650, 340],
  ['db', 'PostgreSQL', 'Lưu tài khoản, ghi chú và liên kết.', 194, 399],
  ['notes', 'Ghi chú', 'Mỗi ghi chú là một nút trong đồ thị.', 462, 446]
].map(([id, title, body, x, y]) => ({ id, title, body, position: { x, y } }))
const sampleLinks = [
  ['docker', 'web', 'đóng gói'],
  ['k8s', 'docker', 'chạy image'],
  ['k8s', 'web', 'triển khai'],
  ['web', 'db', 'lưu dữ liệu tại'],
  ['db', 'notes', 'lưu trữ'],
  ['web', 'notes', 'hiển thị'],
  ['prometheus', 'web', 'thu thập chỉ số'],
  ['grafana', 'prometheus', 'đọc chỉ số từ']
].map(([source, target, label], index) => ({ id: 'demo-' + index, source, target, label }))

let notes = []
let links = []
let graph
let account
let demo = false
let registering = false
let selectedId
let focusId
let editingId
let linkSourceId
let pending = false
let reviewed
let editorVersion = 0

async function api(path, method = 'GET', body) {
  const response = await fetch('/api' + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  if (response.status === 204) return null
  const data = await response.json()
  if (!response.ok) {
    const error = new Error(data.message ?? data.error ?? 'Có lỗi xảy ra. Vui lòng thử lại.')
    error.status = response.status
    if (response.status === 401 && account) showAuth()
    throw error
  }
  return data
}

function message(error, element = $('status')) {
  element.textContent = error?.message ?? ''
  element.hidden = !error
}

function setAuthMode(value) {
  registering = value
  const label = value ? 'Tạo tài khoản' : 'Đăng nhập'
  $('auth-title').textContent = label
  $('auth-submit').textContent = label
  $('auth-switch').textContent = value ? 'Đã có tài khoản? Đăng nhập' : 'Tạo tài khoản'
  $('auth-form').elements.password.autocomplete = value ? 'new-password' : 'current-password'
  $('password-help').hidden = !value
}

function showAuth() {
  account = null
  demo = false
  notes = []
  links = []
  selectedId = null
  focusId = null
  graph?.draw(notes, links)
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
  $('account-email').textContent = ''
  $('note-title').textContent = ''
  $('note-category').textContent = ''
  $('note-body').textContent = ''
  $('note-source').removeAttribute('href')
  $('related').replaceChildren()
  $('search').value = ''
  $('search-results').replaceChildren()
  for (const form of document.querySelectorAll('form')) form.reset()
  $('link-form').elements.target.replaceChildren()
  $('link-source').textContent = ''
  $('workspace').hidden = true
  $('account').hidden = true
  $('auth').hidden = false
  $('sample-button').hidden = false
  setAuthMode(false)
  message(null)
}

function summary() {
  $('graph-summary').textContent = `${notes.length} ghi chú · ${links.length} liên kết`
  $('empty').hidden = notes.length > 0
}

function showWorkspace(options) {
  demo = options.demo
  notes = options.notes
  links = options.links
  selectedId = null
  focusId = null
  $('auth').hidden = true
  $('workspace').hidden = false
  $('workspace-title').textContent = demo ? 'Đồ thị mẫu' : 'Đồ thị kiến thức'
  $('sample-button').hidden = true
  $('close-sample').hidden = !demo
  $('new-note').hidden = demo
  $('account').hidden = demo
  $('account-email').textContent = account?.email ?? ''
  $('search').value = ''
  $('search-results').hidden = true
  message(null)
  graph ??= createGraph($('graph'), selectNote)
  render()
}

async function loadWorkspace(user) {
  account = user
  const data = await api('/graph')
  showWorkspace({ ...data, demo: false })
}

function render() {
  graph.draw(notes, links)
  summary()
  fillDetail()
  if (focusId) graph.fit()
  if (!$('search-results').hidden) search()
}

function selectNote(id) {
  selectedId = id
  if (!id && focusId) {
    focusId = null
    graph.mark(null, null)
    graph.fit()
  }
  fillDetail()
}

function fillDetail() {
  const note = notes.find(item => item.id === selectedId)
  $('detail').hidden = !note
  graph.mark(selectedId, focusId)
  if (!note) return
  $('note-title').textContent = note.title
  $('note-category').hidden = !note.category
  $('note-category').textContent = note.category ?? ''
  $('note-body').textContent = note.body || 'Chưa có nội dung.'
  $('note-source').hidden = !note.sourceUrl
  if (note.sourceUrl) $('note-source').href = note.sourceUrl
  else $('note-source').removeAttribute('href')
  $('focus').textContent = focusId ? 'Bỏ tập trung' : 'Nút lân cận'
  $('new-link').disabled = notes.length < 2
  for (const id of ['edit', 'new-link', 'delete-note']) $(id).hidden = demo

  const related = document.createDocumentFragment()
  for (const link of links.filter(item => item.source === note.id || item.target === note.id)) {
    const outgoing = link.source === note.id
    const otherId = outgoing ? link.target : link.source
    const other = notes.find(item => item.id === otherId)
    if (!other) continue
    const row = document.createElement('div')
    row.className = 'related-link'
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = `${outgoing ? '→' : '←'} ${link.label} · ${other.title}`
    button.onclick = () => locate(otherId)
    row.append(button)
    if (!demo) {
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'quiet danger'
      remove.textContent = '×'
      remove.setAttribute('aria-label', 'Xóa liên kết với ' + other.title)
      remove.onclick = () => mutate(remove, async () => {
        await api('/links/' + link.id, 'DELETE')
        links = links.filter(item => item.id !== link.id)
        render()
      })
      row.append(remove)
    }
    related.append(row)
  }
  $('related').replaceChildren(related)
}

function locate(id) {
  const reset = Boolean(focusId)
  focusId = null
  selectNote(id)
  if (reset) graph.fit()
  graph.mark(id, null, true)
}

function search() {
  const value = normalize($('search').value.trim())
  const results = $('search-results')
  results.replaceChildren()
  results.hidden = !value
  if (!value) return
  const matches = notes.filter(note => normalize(note.title).includes(value)).slice(0, 12)
  for (const note of matches) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = note.title
    button.onclick = () => {
      results.hidden = true
      locate(note.id)
      $('close-detail').focus()
    }
    results.append(button)
  }
  if (!matches.length) results.textContent = 'Không tìm thấy ghi chú.'
}

function normalize(value) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
}

function openNote(id = null) {
  editingId = id
  const note = notes.find(item => item.id === id)
  const form = $('note-form')
  form.reset()
  for (const key of ['title', 'body', 'sourceUrl']) form.elements[key].value = note?.[key] ?? ''
  clearReview()
  $('note-dialog-title').textContent = note ? 'Sửa ghi chú' : 'Ghi chú mới'
  message(null, form.querySelector('.form-error'))
  $('note-dialog').showModal()
}

function clearReview() {
  reviewed = null
  editorVersion++
  $('save-note').disabled = true
  $('review-feedback').hidden = true
  $('review-feedback').replaceChildren()
}

function reviewNotice(text, suggestions = [], category) {
  const region = $('review-feedback')
  const summary = document.createElement('p')
  summary.textContent = text
  region.replaceChildren(summary)
  if (category) {
    const topic = document.createElement('p')
    topic.textContent = 'Chủ đề: ' + category
    region.prepend(topic)
  }
  if (suggestions.length) {
    const list = document.createElement('ul')
    for (const suggestion of suggestions) {
      const item = document.createElement('li')
      item.textContent = suggestion
      list.append(item)
    }
    region.append(list)
  }
  region.hidden = false
}

function editorDraft() {
  const note = notes.find(item => item.id === editingId)
  return { ...Object.fromEntries(new FormData($('note-form'))),
    noteId: note?.id ?? null, revision: note?.revision ?? null }
}

async function mutate(button, action, errorTarget) {
  if (pending) return
  pending = true
  button.disabled = true
  $('logout').disabled = true
  message(null, errorTarget)
  try {
    await action()
  } catch (error) {
    message(error, errorTarget)
  } finally {
    pending = false
    button.disabled = button.id === 'save-note' && !reviewed
    $('logout').disabled = false
  }
}

$('auth-switch').onclick = () => { setAuthMode(!registering); message(null) }
$('auth-form').onsubmit = event => {
  event.preventDefault()
  const data = Object.fromEntries(new FormData(event.currentTarget))
  mutate($('auth-submit'), async () => {
    const result = await signIn('credentials', { ...data, intent: registering ? 'register' : 'login', redirect: false })
    if (!result?.ok || result.error) {
      const messages = {
        account_conflict: 'Email này đã được đăng ký.',
        rate_limited: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.'
      }
      throw new Error(messages[result?.code] ?? 'Không thể xác thực. Kiểm tra email và mật khẩu rồi thử lại.')
    }
    $('auth-form').reset()
    const user = await api('/me')
    if (!user) throw new Error('Phiên đăng nhập chưa sẵn sàng. Vui lòng thử lại.')
    await loadWorkspace(user)
  })
}
$('logout').onclick = event => mutate(event.currentTarget, async () => {
  try {
    await api('/logout', 'POST')
  } catch (error) {
    if (error.status !== 401) throw error
  }
  await signOut({ redirect: false })
  showAuth()
})
$('google-sign-in').onclick = () => void signIn('google', { redirectTo: '/' }).catch(message)
$('google-link').onclick = () => void signIn('google', { redirectTo: '/?auth=google-linked' }).catch(message)
$('sample-button').onclick = () => showWorkspace({ demo: true, notes: sampleNotes, links: sampleLinks })
$('close-sample').onclick = showAuth
$('new-note').onclick = $('first-note').onclick = () => openNote()
$('close-detail').onclick = () => selectNote(null)
$('edit').onclick = () => openNote(selectedId)
$('fit').onclick = () => { focusId = null; fillDetail(); graph.fit() }
$('zoom-in').onclick = () => graph.zoom(1.25)
$('zoom-out').onclick = () => graph.zoom(0.8)
$('focus').onclick = () => { focusId = focusId ? null : selectedId; fillDetail(); graph.fit() }
$('search').oninput = search
$('search').onfocus = search
$('search').onkeydown = event => {
  if (event.key === 'Escape') $('search-results').hidden = true
  if (event.key === 'Enter' && !$('search-results').hidden) $('search-results').querySelector('button')?.click()
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.search')) $('search-results').hidden = true
})

$('note-form').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const id = editingId
  const data = editorDraft()
  if (!reviewed || reviewed.draft !== JSON.stringify(data)) return
  mutate($('save-note'), async () => {
    const { automaticLink, ...note } = await api(id ? '/notes/' + id : '/notes', id ? 'PUT' : 'POST', { ...data, reviewId: reviewed.id })
    notes = [note, ...notes.filter(item => item.id !== note.id)]
    if (automaticLink) links = [...links, automaticLink]
    selectedId = note.id
    focusId = null
    $('note-dialog').close()
    render()
  }, form.querySelector('.form-error'))
}
$('note-form').oninput = clearReview
$('note-dialog').addEventListener('close', clearReview)
$('request-review').onclick = async event => {
  const button = event.currentTarget
  const form = $('note-form')
  if (!form.reportValidity()) return
  const payload = editorDraft()
  clearReview()
  const version = editorVersion
  const sameEditor = () => version === editorVersion && $('note-dialog').open
  button.disabled = true
  const errorBox = form.querySelector('.form-error')
  message(null, errorBox)
  reviewNotice('Đang chờ AI review…')
  try {
    const { id } = await api('/reviews', 'POST', payload)
    const deadline = Date.now() + 120000
    while (sameEditor() && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 1500))
      if (!sameEditor()) return
      const result = await api('/reviews/' + id)
      if (!sameEditor()) return
      if (result.status === 'completed') {
        reviewNotice(result.feedback.summary, result.feedback.suggestions, editingId ? undefined : result.feedback.category)
        reviewed = { id, draft: JSON.stringify(payload) }
        $('save-note').disabled = false
        return
      }
      if (result.status === 'failed') throw new Error('AI chưa review được ghi chú. Hãy thử lại.')
    }
    if (sameEditor()) throw new Error('AI review lâu hơn dự kiến. Bạn có thể thử lại.')
  } catch (error) {
    if (sameEditor()) {
      $('review-feedback').hidden = true
      message(error, errorBox)
    }
  } finally {
    button.disabled = false
  }
}

$('delete-note').onclick = event => {
  const id = selectedId
  if (!window.confirm('Xóa ghi chú và các liên kết của ghi chú này?')) return
  mutate(event.currentTarget, async () => {
    await api('/notes/' + id, 'DELETE')
    notes = notes.filter(note => note.id !== id)
    links = links.filter(link => link.source !== id && link.target !== id)
    if (selectedId === id) selectedId = null
    if (focusId === id) focusId = null
    render()
  })
}

$('new-link').onclick = () => {
  linkSourceId = selectedId
  const form = $('link-form')
  form.reset()
  $('link-source').textContent = 'Từ ' + notes.find(note => note.id === linkSourceId).title
  const options = notes.filter(note => note.id !== linkSourceId).map(note => new Option(note.title, note.id))
  form.elements.target.replaceChildren(...options)
  message(null, form.querySelector('.form-error'))
  $('link-dialog').showModal()
}
$('link-form').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const data = { ...Object.fromEntries(new FormData(form)), source: linkSourceId }
  mutate(form.querySelector('.primary'), async () => {
    links = [...links, await api('/links', 'POST', data)]
    $('link-dialog').close()
    render()
  }, form.querySelector('.form-error'))
}
for (const button of document.querySelectorAll('[data-close]')) {
  button.onclick = () => button.closest('dialog').close()
}

try {
  const [user, providers] = await Promise.all([api('/me'), api('/auth/providers')])
  $('google-link').hidden = !providers.google
  $('google-sign-in').hidden = !providers.google
  if (user) await loadWorkspace(user)
  else showAuth()
  const url = new URL(window.location.href)
  const authResult = url.searchParams.get('auth')
  const authMessages = {
    'google-linked': 'Đã liên kết Google với tài khoản.',
    'google-conflict': 'Email hoặc tài khoản Google đã được sử dụng. Đăng nhập bằng phương thức hiện có rồi chọn Liên kết Google.',
    'google-failed': 'Chưa thể hoàn tất đăng nhập Google. Vui lòng thử lại.'
  }
  if (Object.hasOwn(authMessages, authResult)) {
    message({ message: authMessages[authResult] })
    url.searchParams.delete('auth')
    window.history.replaceState(null, '', url)
  } else if (url.searchParams.has('error')) {
    message({ message: authMessages['google-failed'] })
    url.searchParams.delete('error')
    window.history.replaceState(null, '', url)
  }
} catch (error) {
  showAuth()
  message(error)
}
}
