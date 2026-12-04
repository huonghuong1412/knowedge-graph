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
const noteTrail = []
let editingId
let editingRevision
let linkSourceId
let pending = false
let reviewed
let reviewProvider
let editorVersion = 0
let scope
let view = 'graph'
let detailRecord
let placement
let navigationVersion = 0
let selectionVersion = 0
let searchVersion = 0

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
  navigationVersion++
  selectionVersion++
  scope = null
  detailRecord = null
  account = null
  reviewProvider = null
  demo = false
  notes = []
  links = []
  selectedId = null
  noteTrail.length = 0
  focusId = null
  graph?.draw(notes, links)
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
  $('account-email').textContent = ''
  $('note-title').textContent = ''
  $('note-category').textContent = ''
  $('note-body').textContent = ''
  $('note-source').removeAttribute('href')
  $('note-usage').removeAttribute('href')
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
  $('graph-summary').textContent = !demo && !scope
    ? `${notes.length} nhóm chủ đề` : `${notes.length} ghi chú · ${links.length} liên kết trong nhánh`
  $('empty').hidden = notes.length > 0
}

function showWorkspace(options) {
  demo = options.demo
  notes = options.notes
  links = options.links
  selectedId = null
  noteTrail.length = 0
  focusId = null
  scope = null
  view = 'graph'
  detailRecord = null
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
  graph ??= createGraph($('graph'), selectGraphNode)
  render()
}

async function loadWorkspace(user) {
  account = user
  const data = await api('/graph/overview')
  showWorkspace({ notes: categoryNodes(data.categories), links: [], demo: false })
  const nodeId = new URL(window.location.href).searchParams.get('node')
  if (nodeId) await locate(nodeId).catch(message)
}

function categoryNodes(categories) {
  return categories.map(({ category, count }, index) => ({
    id: 'category-' + index, title: `${category ?? 'Chưa phân loại'} · ${count}`, category, count, virtual: true
  }))
}

function run(action) {
  void action.catch(message)
}

function selectGraphNode(id) {
  const node = notes.find(item => item.id === id)
  if (node?.virtual) run(openScope({ category: node.category }))
  else selectNote(id)
}

async function openScope(destination, { keepTrail = false, keepView = false } = {}) {
  const version = ++navigationVersion
  const query = new URLSearchParams()
  if (destination?.parent) query.set('parent', destination.parent)
  else if (destination) query.set('category', destination.category ?? '')
  const data = await api(destination ? '/graph/branch?' + query : '/graph/overview')
  if (version !== navigationVersion || !account || demo) return false
  selectionVersion++
  scope = destination ? { parent: destination.parent, category: data.category, trail: data.trail } : null
  notes = destination ? data.notes : categoryNodes(data.categories)
  links = destination ? data.links : []
  if (!keepView) view = 'graph'
  if (!keepTrail) noteTrail.length = 0
  selectedId = null
  focusId = null
  detailRecord = null
  $('search-results').hidden = true
  $('workspace-title').textContent = scope?.trail.at(-1)?.title ?? scope?.category ??
    (scope ? 'Chưa phân loại' : 'Đồ thị kiến thức')
  render()
  return true
}

function scopeDestination() {
  if (!scope) return null
  return scope.parent ? { parent: scope.parent } : { category: scope.category }
}

async function refreshScope(id = selectedId) {
  if (demo) return
  if (await openScope(scopeDestination(), { keepTrail: true, keepView: true }) && id && notes.some(note => note.id === id)) {
    selectNote(id, false, false)
  }
}

function actionButton(label, action) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.onclick = action
  return button
}

function renderTopicBreadcrumb() {
  const breadcrumb = $('topic-breadcrumb')
  breadcrumb.hidden = demo
  breadcrumb.replaceChildren()
  if (demo) return

  const step = (label, destination, current = false) => {
    const button = actionButton(label, () => run(openScope(destination)))
    if (current) {
      button.setAttribute('aria-current', 'page')
      button.disabled = true
    }
    breadcrumb.append(button)
  }
  if (scope) {
    const parent = scope.trail.at(-2)
    const previous = parent ? { parent: parent.id } : scope.parent ? { category: scope.category } : null
    step('Quay lại', previous)
  }
  step('Tổng quan', null, !scope)
  if (scope) {
    step(scope.category ?? 'Chưa phân loại', { category: scope.category }, !scope.parent)
    scope.trail.forEach(node => step(node.title, { parent: node.id }, node.id === scope.parent))
  }
}

function renderTopicControls() {
  renderTopicBreadcrumb()
  $('topic-views').hidden = demo
  $('new-note').textContent = scope?.parent ? '＋ Ghi chú con' : '＋ Ghi chú mới'
  $('read-topic').hidden = !scope?.parent
  $('view-list').setAttribute('aria-pressed', String(view === 'list'))
  $('view-graph').setAttribute('aria-pressed', String(view === 'graph'))
  $('graph-board').hidden = view === 'list'
  const list = $('topic-list')
  list.hidden = view !== 'list'
  if (list.hidden) return
  list.replaceChildren()
  if (!notes.length) {
    list.append(actionButton('Tạo ghi chú đầu tiên', () => openNote()))
    return
  }
  for (const note of notes) {
    const row = document.createElement('div')
    row.className = 'topic-row'
    if (note.virtual) {
      row.append(actionButton(note.title, () => run(openScope({ category: note.category }))))
    } else {
      const name = actionButton(note.title, () => selectNote(note.id))
      name.className = 'topic-name'
      const open = actionButton(`Mở topic · ${note.childCount ?? 0}`, () => run(openScope({ parent: note.id })))
      row.append(name, open)
    }
    list.append(row)
  }
}

function render() {
  renderTopicControls()
  if (view === 'graph') graph.draw(notes, links)
  summary()
  fillDetail()
  if (focusId) graph.fit()
  if (!$('search-results').hidden) search()
}

function selectNote(id, remember = true, revealDetail = true) {
  const previous = selectedId
  const version = ++selectionVersion
  if (id && remember && previous && previous !== id) noteTrail.push(previous)
  selectedId = id
  if (detailRecord?.note.id !== id) detailRecord = null
  if (!id) {
    noteTrail.length = 0
    focusId = null
    fillDetail()
    if (previous && view === 'graph') graph.fit()
    return
  }
  fillDetail()
  if (view === 'graph') graph.mark(id, focusId, true)
  $('detail').scrollTop = 0
  if (revealDetail) {
    $('note-title').focus({ preventScroll: true })
    if (window.matchMedia('(max-width: 840px)').matches) reveal($('detail'))
  }
  if (!demo) run(api('/graph/note/' + id).then(record => {
    if (version !== selectionVersion || selectedId !== id) return
    detailRecord = record
    fillDetail()
  }))
}

function reveal(element) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  element.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'instant' : 'smooth' })
}

function closeNote() {
  selectNote(null)
  const surface = view === 'list' ? $('topic-list') : $('graph')
  surface.focus({ preventScroll: true })
  reveal(surface)
}

function activeNote() {
  return detailRecord?.note.id === selectedId ? detailRecord.note : notes.find(item => item.id === selectedId)
}

function fillDetail() {
  const note = activeNote()
  $('detail').hidden = !note
  graph.mark(selectedId, focusId)
  if (!note) return
  $('back-note').setAttribute('aria-label', noteTrail.length ? 'Quay lại ghi chú trước' : 'Quay lại đồ thị')
  $('note-title').textContent = note.title
  $('note-category').hidden = !note.category
  $('note-category').textContent = note.category ?? ''
  $('note-body').textContent = note.body === undefined ? 'Đang tải ghi chú…' : (note.body || 'Chưa có nội dung.')
  $('note-usage').hidden = demo
  if (!demo) $('note-usage').href = '/usage?note=' + encodeURIComponent(note.id)
  $('note-source').hidden = !note.sourceUrl
  if (note.sourceUrl) $('note-source').href = note.sourceUrl
  else $('note-source').removeAttribute('href')
  $('focus').textContent = focusId ? 'Bỏ tập trung' : 'Nút lân cận'
  $('new-link').disabled = demo && notes.length < 2
  $('edit').disabled = note.body === undefined
  $('focus').hidden = view === 'list'
  for (const id of ['edit', 'new-link', 'delete-note', 'open-topic', 'move-topic']) $(id).hidden = demo
  renderRelatedLinks(note)
}

function renderRelatedLinks(note) {
  const related = document.createDocumentFragment()
  const noteLinks = demo ? links : detailRecord?.related ?? []
  for (const link of noteLinks.filter(item => item.source === note.id || item.target === note.id)) {
    const outgoing = link.source === note.id
    const otherId = link.otherId ?? (outgoing ? link.target : link.source)
    const other = link.otherTitle ? { title: link.otherTitle } : notes.find(item => item.id === otherId)
    if (!other) continue
    const row = document.createElement('div')
    row.className = 'related-link'
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = `${outgoing ? '→' : '←'} ${link.label} · ${other.title}`
    button.onclick = () => run(locate(otherId))
    row.append(button)
    if (!demo) {
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'quiet danger'
      remove.textContent = '×'
      remove.setAttribute('aria-label', 'Xóa liên kết với ' + other.title)
      remove.onclick = () => mutate(remove, async () => {
        await api('/links/' + link.id, 'DELETE')
        await refreshScope()
      })
      row.append(remove)
    }
    related.append(row)
  }
  $('related').replaceChildren(related)
}

async function locate(id, remember = true) {
  focusId = null
  if (notes.some(note => note.id === id)) {
    selectNote(id, remember)
    return
  }
  const selection = selectionVersion
  const previous = selectedId
  const { trail } = await api('/graph/note/' + encodeURIComponent(id))
  if (selection !== selectionVersion) return
  const parent = trail.at(-2)
  if (await openScope(parent ? { parent: parent.id } : { category: trail[0].category }, { keepTrail: true })) {
    if (remember && previous) noteTrail.push(previous)
    selectNote(id, false)
  }
}

async function search() {
  const raw = $('search').value.trim()
  const value = normalize(raw)
  const version = ++searchVersion
  const results = $('search-results')
  results.replaceChildren()
  results.hidden = !value
  if (!value) return
  let matches
  try {
    matches = demo ? notes.filter(note => normalize(note.title).includes(value)).slice(0, 12)
      : await api('/graph/search?q=' + encodeURIComponent(raw))
  } catch (error) {
    if (version === searchVersion) results.textContent = error.message
    return
  }
  if (version !== searchVersion || results.hidden) return
  for (const note of matches) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = note.parentTitle ? note.title + ' · ' + note.parentTitle : note.title
    button.onclick = () => {
      results.hidden = true
      run(locate(note.id))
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
  const note = id ? activeNote() : null
  editingRevision = note?.revision ?? null
  placement = id ? null : { parentId: scope?.parent ?? null, category: scope && !scope.parent ? scope.category : undefined }
  $('note-placement').hidden = !!id
  $('note-placement').textContent = !id && scope ? 'Vị trí · ' + $('workspace-title').textContent : ''
  const form = $('note-form')
  form.reset()
  for (const key of ['title', 'body', 'sourceUrl']) form.elements[key].value = note?.[key] ?? ''
  clearReview()
  $('note-dialog-title').textContent = note ? 'Sửa ghi chú' : 'Ghi chú mới'
  message(null, form.querySelector('.form-error'))
  $('note-dialog').showModal()
  void refreshReviewProvider()
}

async function refreshReviewProvider() {
  reviewProvider = null
  const notice = $('review-provider-notice')
  notice.textContent = 'Đang tải thông tin nhà cung cấp AI…'
  try {
    const provider = await api('/reviews/provider')
    if (!$('note-dialog').open) return
    reviewProvider = provider.id
    notice.textContent = provider.id === 'stub'
      ? 'AI review đang dùng dữ liệu mô phỏng.'
      : `Khi yêu cầu AI review, tiêu đề và nội dung ghi chú sẽ được gửi đến ${provider.label}.`
  } catch {
    notice.textContent = 'Chưa xác định được nhà cung cấp AI. Hãy thử lại.'
  }
}

function clearReview() {
  reviewed = null
  editorVersion++
  $('review-feedback').hidden = true
  $('review-feedback').replaceChildren()
}

function reviewNotice(text, { suggestions = [], category, relatedTopics = [], responseBody } = {}) {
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
  if (relatedTopics.length) {
    const heading = document.createElement('h3')
    heading.textContent = 'Kiến thức liên quan'
    const list = document.createElement('ul')
    list.className = 'review-topics'
    for (const { title, explanation } of relatedTopics) {
      const item = document.createElement('li')
      const name = document.createElement('strong')
      name.textContent = title
      const detail = document.createElement('p')
      detail.textContent = explanation
      item.append(name, detail)
      list.append(item)
    }
    region.append(heading, list)
  }
  if (responseBody) {
    const actions = document.createElement('div')
    actions.className = 'review-response-actions'
    const accept = actionButton('Dùng phản hồi AI làm nội dung', () => {
      if (pending || !reviewed || reviewed.draft !== JSON.stringify(editorDraft())) return
      $('note-form').elements.body.value = responseBody
      reviewed = { ...reviewed, draft: JSON.stringify(editorDraft()), acceptAiResponse: true }
      const status = document.createElement('p')
      status.setAttribute('role', 'status')
      status.textContent = 'Đã áp dụng phản hồi AI. Chọn Lưu ghi chú để hoàn tất.'
      accept.replaceWith(status)
      $('save-note').focus()
    })
    actions.append(accept)
    region.append(actions)
  }
  region.hidden = false
}

function editorDraft() {
  return { ...Object.fromEntries(new FormData($('note-form'))),
    noteId: editingId, revision: editingRevision }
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
    button.disabled = false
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
$('close-detail').onclick = closeNote
$('back-note').onclick = () => run(backToNote())
async function backToNote() {
  while (noteTrail.length) {
    const previous = noteTrail.pop()
    try {
      await locate(previous, false)
      return
    } catch (error) {
      if (error.status !== 404) throw error
    }
  }
  closeNote()
}
$('view-list').onclick = () => { view = 'list'; render() }
$('view-graph').onclick = () => { view = 'graph'; render() }
$('read-topic').onclick = () => { if (scope?.parent) run(locate(scope.parent)) }
$('open-topic').onclick = () => { if (selectedId) run(openScope({ parent: selectedId })) }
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
  const selectedReview = reviewed?.draft === JSON.stringify(data)
    ? { reviewId: reviewed.id, acceptAiResponse: reviewed.acceptAiResponse === true } : {}
  mutate($('save-note'), async () => {
    const note = await api(id ? '/notes/' + id : '/notes', id ? 'PUT' : 'POST', {
      ...data, ...(placement ?? {}), ...selectedReview
    })
    $('note-dialog').close()
    if (id) {
      await refreshScope(id)
      return
    }
    const destination = note.parentId ? { parent: note.parentId } : { category: note.category }
    if (await openScope(destination, { keepView: !!scope && scope.parent === (note.parentId ?? undefined) })) {
      selectNote(note.id)
    }
  }, form.querySelector('.form-error'))
}
$('note-form').oninput = clearReview
$('note-dialog').addEventListener('close', clearReview)

function showCompletedReview(id, payload, result, sameEditor) {
  const feedback = result.feedback
  reviewed = { id, draft: JSON.stringify(payload) }
  reviewNotice(feedback.summary, { ...feedback, responseBody: result.responseBody,
    category: editingId ? undefined : feedback.category })
  if (editingId || scope) return

  void api('/graph/suggest-parent', 'POST', payload).then(({ parent }) => {
    if (!sameEditor() || !parent || placement?.parentId) return
    const destination = $('note-placement')
    destination.replaceChildren(actionButton('Đặt trong ' + parent.title, () => {
      placement = { parentId: parent.id }
      destination.textContent = 'Vị trí · ' + parent.title
    }))
  }).catch(() => {})
}

async function waitForReview(id, payload, sameEditor) {
  const deadline = Date.now() + 120000
  while (sameEditor() && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 1500))
    if (!sameEditor()) return
    const result = await api('/reviews/' + id)
    if (!sameEditor()) return
    if (result.status === 'completed') {
      showCompletedReview(id, payload, result, sameEditor)
      return
    }
    if (result.status === 'failed') throw new Error('AI chưa review được ghi chú. Hãy thử lại.')
  }
  if (sameEditor()) throw new Error('AI review lâu hơn dự kiến. Bạn có thể thử lại.')
}

$('request-review').onclick = async event => {
  const button = event.currentTarget
  const form = $('note-form')
  if (!form.reportValidity()) return
  if (!reviewProvider) {
    await refreshReviewProvider()
    return
  }
  const provider = reviewProvider
  const payload = editorDraft()
  clearReview()
  const version = editorVersion
  const sameEditor = () => version === editorVersion && $('note-dialog').open
  button.disabled = true
  const errorBox = form.querySelector('.form-error')
  message(null, errorBox)
  reviewNotice('Đang chờ AI review…')
  try {
    const { id } = await api('/reviews', 'POST', { ...payload, provider })
    await waitForReview(id, payload, sameEditor)
  } catch (error) {
    if (sameEditor()) {
      if (error.status === 409) await refreshReviewProvider()
      if (!sameEditor()) return
      $('review-feedback').hidden = true
      message(error, errorBox)
    }
  } finally {
    button.disabled = false
  }
}

$('delete-note').onclick = event => {
  const id = selectedId
  const confirmation = activeNote()?.childCount
    ? 'Xóa ghi chú này? Các ghi chú con sẽ được đưa về cấp category.'
    : 'Xóa ghi chú và các liên kết của ghi chú này?'
  if (!window.confirm(confirmation)) return
  mutate(event.currentTarget, async () => {
    await api('/notes/' + id, 'DELETE')
    if (selectedId === id) selectedId = null
    if (focusId === id) focusId = null
    await refreshScope(null)
  })
}

function configureNotePicker(form, excluded, firstLabel) {
  let version = 0
  const target = form.elements.target
  const searchInput = form.elements.query
  const show = candidates => {
    const options = candidates.filter(note => !note.virtual && note.id !== excluded)
      .map(note => new Option(note.parentTitle ? note.title + ' · ' + note.parentTitle : note.title, note.id))
    target.replaceChildren(new Option(firstLabel, ''), ...options)
  }
  show(notes)
  const searchPicker = async event => {
    const query = event.currentTarget.value.trim()
    const current = ++version
    if (!query) { show(notes); return }
    try {
      const matches = await api('/graph/search?q=' + encodeURIComponent(query))
      if (searchInput.oninput === searchPicker && current === version && form.closest('dialog').open) show(matches)
    } catch (error) {
      if (searchInput.oninput === searchPicker && current === version) message(error, form.querySelector('.form-error'))
    }
  }
  searchInput.oninput = searchPicker
}

$('new-link').onclick = () => {
  linkSourceId = selectedId
  const form = $('link-form')
  form.reset()
  $('link-source').textContent = 'Từ ' + notes.find(note => note.id === linkSourceId).title
  configureNotePicker(form, linkSourceId, 'Chọn ghi chú đích')
  message(null, form.querySelector('.form-error'))
  $('link-dialog').showModal()
}
$('link-form').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const data = { ...Object.fromEntries(new FormData(form)), source: linkSourceId }
  mutate(form.querySelector('.primary'), async () => {
    await api('/links', 'POST', data)
    $('link-dialog').close()
    await refreshScope()
  }, form.querySelector('.form-error'))
}
$('move-topic').onclick = () => {
  const form = $('move-form')
  form.reset()
  form.dataset.noteId = selectedId
  configureNotePicker(form, selectedId, 'Đưa về cấp category')
  message(null, form.querySelector('.form-error'))
  $('move-dialog').showModal()
}
$('move-form').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const id = form.dataset.noteId
  const parentId = form.elements.target.value || null
  mutate(form.querySelector('.primary'), async () => {
    await api('/notes/' + id + '/parent', 'PUT', { parentId })
    $('move-dialog').close()
    await refreshScope(null)
    await locate(id, false)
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
