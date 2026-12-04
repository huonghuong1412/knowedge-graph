'use client'

import { useEffect, useRef } from 'react'
import { mountWorkspace } from '../lib/workspace'
import { ThemeToggle } from './theme-toggle'

export default function Workspace() {
  const started = useRef(false)
  useEffect(() => {
    if (!started.current) {
      started.current = true
      void mountWorkspace()
    }
  }, [])

  return (
    <>
      <header className="topbar">
    <div className="brand"><span className="brand-mark" aria-hidden="true"></span> Synapse</div>
    <div className="topbar-controls">
      <button id="sample-button" className="quiet" type="button" hidden>Mở đồ thị mẫu</button>
      <div id="account" className="account" hidden>
        <span id="account-email"></span>
        <a className="button" href="/usage">LLM usage</a>
        <button id="google-link" className="quiet" type="button" hidden>Liên kết Google</button>
        <button id="logout" className="quiet" type="button">Đăng xuất</button>
      </div>
      <ThemeToggle />
    </div>
  </header>

  <main>
    <section id="auth" className="auth-card" hidden>
      <h1 id="auth-title">Đăng nhập</h1>
      <form id="auth-form">
        <label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
        <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" minLength={12} maxLength={128} required /></label>
        <small id="password-help" hidden>Ít nhất 12 ký tự.</small>
        <button id="auth-submit" className="primary">Đăng nhập</button>
      </form>
      <button id="auth-switch" className="quiet" type="button">Tạo tài khoản</button>
      <button id="google-sign-in" className="quiet social" type="button" hidden>Tiếp tục với Google</button>
    </section>

    <section id="workspace" className="workspace" hidden>
      <div className="workspace-heading">
        <div>
          <h1 id="workspace-title">Đồ thị kiến thức</h1>
          <p id="graph-summary"></p>
        </div>
        <div className="heading-actions">
          <button id="close-sample" className="quiet" type="button" hidden>Quay về đăng nhập</button>
          <button id="new-note" className="primary" type="button">＋ Ghi chú mới</button>
        </div>
      </div>
      <div className="topic-toolbar">
        <nav id="topic-breadcrumb" className="topic-breadcrumb" aria-label="Đường dẫn topic" hidden></nav>
        <div className="search">
          <label className="sr-only" htmlFor="search">Tìm ghi chú</label>
          <input id="search" type="search" maxLength={120} placeholder="Tìm trong kho kiến thức…" autoComplete="off" />
          <div id="search-results" className="search-results" hidden></div>
        </div>
        <div id="topic-views" className="topic-views" aria-label="Cách xem" hidden>
          <button id="read-topic" type="button" hidden>Đọc ghi chú cha</button>
          <button id="view-list" type="button" aria-pressed="false">Danh sách</button>
          <button id="view-graph" type="button" aria-pressed="true">Đồ thị</button>
        </div>
      </div>
      <div className="workspace-content">
      <div id="graph-board" className="board">
        <div id="graph" aria-label="Đồ thị các ghi chú" role="region" tabIndex={-1}></div>
        <div className="graph-tools">
          <button id="fit" type="button">Hiện toàn bộ</button>
        </div>
        <div className="zoom">
          <button id="zoom-in" type="button" aria-label="Phóng to">+</button>
          <button id="zoom-out" type="button" aria-label="Thu nhỏ">−</button>
        </div>
        <div id="empty" className="empty" hidden>
          <div className="empty-neuron" aria-hidden="true"><i></i><i></i><i></i></div>
          <h2>Bắt đầu từ một ghi chú</h2>
          <p>Thêm kiến thức bạn vừa đọc, rồi nối nó với các ghi chú liên quan.</p>
          <button id="first-note" className="primary" type="button">Tạo ghi chú đầu tiên</button>
        </div>
      </div>
        <section id="topic-list" className="topic-list" aria-label="Danh sách ghi chú" tabIndex={-1} hidden></section>
        <aside id="detail" className="detail" aria-labelledby="note-title" hidden>
          <button id="back-note" className="quiet" type="button">Quay lại</button>
          <button id="close-detail" className="close quiet" type="button" aria-label="Đóng ghi chú">×</button>
          <h2 id="note-title" tabIndex={-1}></h2>
          <p id="note-category" className="note-category" hidden></p>
          <p id="note-body"></p>
          <a id="note-source" target="_blank" rel="noopener noreferrer" hidden>Mở nguồn</a>
          <div className="detail-actions">
            <button id="open-topic" type="button" hidden>Mở đồ thị con</button>
            <button id="move-topic" type="button" hidden>Chuyển topic</button>
            <button id="focus" type="button">Nút lân cận</button>
            <a id="note-usage" className="button" hidden>LLM usage</a>
            <button id="edit" type="button">Sửa</button>
            <button id="new-link" className="primary" type="button">＋ Liên kết</button>
            <button id="delete-note" className="danger" type="button">Xóa ghi chú</button>
          </div>
          <div id="related" className="related"></div>
        </aside>
      </div>
    </section>
    <p id="status" className="status" role="status" hidden></p>
  </main>

  <dialog id="note-dialog" aria-labelledby="note-dialog-title">
    <form id="note-form">
      <h2 id="note-dialog-title"></h2><p id="review-provider-notice" className="review-notice"></p>
      <p id="note-placement" className="review-notice" hidden></p>
      <label>Tiêu đề<input name="title" maxLength={120} spellCheck={false} autoCorrect="off" required /></label>
      <label>Nội dung<textarea name="body" rows={12} maxLength={20000} spellCheck={false} autoCorrect="off"></textarea></label>
      <label>Đường dẫn nguồn<input name="sourceUrl" type="url" maxLength={2048} placeholder="https://" /></label><section id="review-feedback" className="review-feedback" role="status" hidden></section>
      <p className="form-error" role="alert" hidden></p>
      <div className="dialog-actions">
        <button data-close="" type="button">Hủy</button>
        <button id="request-review" type="button">AI review</button><button id="save-note" className="primary">Lưu ghi chú</button>
      </div>
    </form>
  </dialog>

  <dialog id="link-dialog" aria-labelledby="link-dialog-title">
    <form id="link-form">
      <h2 id="link-dialog-title">Tạo liên kết</h2>
      <p id="link-source"></p>
      <label>Tìm ghi chú đích<input name="query" type="search" maxLength={120} /></label>
      <label>Ghi chú đích<select name="target" required></select></label>
      <label>Mối liên hệ<input name="label" maxLength={80} placeholder="Ví dụ: là nền tảng cho" required /></label>
      <p className="form-error" role="alert" hidden></p>
      <div className="dialog-actions">
        <button data-close="" type="button">Hủy</button>
        <button className="primary">Nối ghi chú</button>
      </div>
    </form>
  </dialog>
  <dialog id="move-dialog" aria-labelledby="move-dialog-title">
    <form id="move-form">
      <h2 id="move-dialog-title">Chuyển ghi chú</h2>
      <label>Tìm topic đích<input name="query" type="search" maxLength={120} /></label>
      <label>Topic đích<select name="target"></select></label>
      <p className="form-error" role="alert" hidden></p>
      <div className="dialog-actions">
        <button data-close="" type="button">Hủy</button>
        <button className="primary">Chuyển</button>
      </div>
    </form>
  </dialog>
    </>
  )
}
