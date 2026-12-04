'use client'

import { useEffect, useState } from 'react'
import { ThemeToggle } from '../theme-toggle'

type Totals = {
  attempts: number
  measuredAttempts: number
  failures: number
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
}
type Attempt = {
  id: string
  provider: string
  model: string
  outcome: 'completed' | 'failed'
  durationMs: number
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
  cachedInputTokens: number | null
  reasoningTokens: number | null
  recordedAt: string
  noteId: string | null
  noteTitle: string | null
}
type Report = {
  summary: Totals
  models: Array<Totals & { provider: string; model: string }>
  recent: Attempt[]
  noteTitle: string | null
  hasMore: boolean
}

const numbers = new Intl.NumberFormat('vi-VN')
const dates = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
const providerNames: Record<string, string> = { openai: 'OpenAI', deepseek: 'DeepSeek', stub: 'Mô phỏng' }
const count = (value: number | null) => value === null ? '—' : numbers.format(value)

export default function UsagePage() {
  const [note, setNote] = useState<string | null | undefined>(undefined)
  const [days, setDays] = useState('30')
  const [page, setPage] = useState(1)
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')

  useEffect(() => { setNote(new URL(window.location.href).searchParams.get('note')) }, [])

  useEffect(() => {
    if (note === undefined) return
    const controller = new AbortController()
    const query = new URLSearchParams({ days, page: String(page) })
    if (note) query.set('note', note)
    setError('')
    setReport(null)
    fetch('/api/usage?' + query.toString(), { signal: controller.signal })
      .then(async response => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.message ?? data.error ?? 'Không thể tải báo cáo.')
        if (!controller.signal.aborted) setReport(data)
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error.message)
      })
    return () => controller.abort()
  }, [note, days, page])

  return <>
    <header className="topbar">
      <a href="/" className="brand"><span className="brand-mark" aria-hidden="true" />Synapse</a>
      <div className="topbar-controls"><a className="button" href={note ? '/?node=' + encodeURIComponent(note) : '/'}>Quay lại đồ thị</a><ThemeToggle /></div>
    </header>
    <main className="workspace usage">
      <div className="workspace-heading">
        <div>
          <h1>Mức sử dụng LLM</h1>
          {note && <p>{report?.noteTitle ?? 'Đang lọc theo ghi chú'} · <a href="/usage">Xem toàn bộ</a></p>}
        </div>
        <label>Khoảng thời gian<select value={days} onChange={event => { setDays(event.target.value); setPage(1) }}>
          <option value="7">7 ngày</option><option value="30">30 ngày</option><option value="90">90 ngày</option>
        </select></label>
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      {!report && !error && <p role="status">Đang tải báo cáo…</p>}
      {report && <>
        <dl className="usage-totals">
          {[
            ['Lượt gọi', count(report.summary.attempts)],
            ['Lượt có số token', count(report.summary.measuredAttempts)],
            ['Token đầu vào', count(report.summary.inputTokens)],
            ['Token đầu ra', count(report.summary.outputTokens)],
            ['Tổng token', count(report.summary.totalTokens)],
            ['Lượt thất bại', count(report.summary.failures)]
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <section className="usage-section">
          <h2>Theo nhà cung cấp và model</h2>
          {!report.models.length ? <p>Chưa có lượt sử dụng trong khoảng thời gian này.</p> : <div className="usage-table">
            <table>
              <thead><tr><th>Nhà cung cấp</th><th>Model</th><th>Lượt gọi</th><th>Tổng token</th></tr></thead>
              <tbody>{report.models.map(row => <tr key={row.provider + ':' + row.model}>
                <td>{providerNames[row.provider] ?? row.provider}</td><td>{row.model}</td>
                <td>{count(row.attempts)}</td><td>{count(row.totalTokens)}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </section>
        {report.recent.length > 0 && <section className="usage-section">
          <h2>Lịch sử lượt gọi</h2>
          <div className="usage-table">
            <table>
              <thead><tr><th>Thời gian</th><th>Ghi chú</th><th>Provider và model</th><th>Đầu vào</th><th>Đầu ra</th><th>Tổng</th><th>Cache</th><th>Suy luận</th><th>Thời lượng</th><th>Kết quả</th></tr></thead>
              <tbody>{report.recent.map(row => <tr key={row.id}>
                <td>{dates.format(new Date(row.recordedAt))}</td>
                <td>{row.noteId && row.noteTitle ? <a href={'/?node=' + encodeURIComponent(row.noteId)}>{row.noteTitle}</a>
                  : row.noteId ? 'Ghi chú đã xóa' : 'Chưa gắn ghi chú'}</td>
                <td>{providerNames[row.provider] ?? row.provider} · {row.model}</td>
                <td>{count(row.inputTokens)}</td><td>{count(row.outputTokens)}</td><td>{count(row.totalTokens)}</td>
                <td>{count(row.cachedInputTokens)}</td><td>{count(row.reasoningTokens)}</td>
                <td>{count(row.durationMs)} ms</td><td>{row.outcome === 'completed' ? 'Hoàn tất' : 'Thất bại'}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>}
        {(page > 1 || report.hasMore) && <nav className="usage-pages" aria-label="Trang lịch sử sử dụng">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</button>
          <span>Trang {count(page)}</span>
          <button type="button" disabled={!report.hasMore} onClick={() => setPage(page + 1)}>Trang sau</button>
        </nav>}
      </>}
    </main>
  </>
}
