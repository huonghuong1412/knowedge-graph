'use client'

import { useEffect, useRef } from 'react'
import { mountWorkspace } from '../lib/workspace'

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
    <button id="sample-button" className="quiet" type="button" hidden>Mở đồ thị mẫu</button>
    <div id="account" className="account" hidden>
      <span id="account-email"></span>
      <button id="google-link" className="quiet" type="button" hidden>Liên kết Google</button>
      <button id="logout" className="quiet" type="button">Đăng xuất</button>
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
      <div className="board">
        <div id="graph" aria-label="Đồ thị các ghi chú" role="region"></div>
        <div className="graph-tools">
          <div className="search">
            <label className="sr-only" htmlFor="search">Tìm ghi chú</label>
            <input id="search" type="search" placeholder="Tìm ghi chú…" autoComplete="off" />
            <div id="search-results" className="search-results" hidden></div>
          </div>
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
        <aside id="detail" className="detail" aria-labelledby="note-title" hidden>
          <button id="close-detail" className="close quiet" type="button" aria-label="Đóng ghi chú">×</button>
          <h2 id="note-title"></h2>
          <p id="note-category" className="note-category" hidden></p>
          <p id="note-body"></p>
          <a id="note-source" target="_blank" rel="noopener noreferrer" hidden>Mở nguồn</a>
          <div className="detail-actions">
            <button id="focus" type="button">Nút lân cận</button>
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
      <h2 id="note-dialog-title"></h2><p className="review-notice">Khi yêu cầu AI review, tiêu đề và nội dung ghi chú sẽ được gửi đến OpenAI.</p>
      <label>Tiêu đề<input name="title" maxLength={120} required /></label>
      <label>Nội dung<textarea name="body" rows={7} maxLength={20000}></textarea></label>
      <label>Đường dẫn nguồn<input name="sourceUrl" type="url" maxLength={2048} placeholder="https://" /></label><section id="review-feedback" className="review-feedback" role="status" hidden></section>
      <p className="form-error" role="alert" hidden></p>
      <div className="dialog-actions">
        <button data-close="" type="button">Hủy</button>
        <button id="request-review" type="button">AI review</button><button id="save-note" className="primary" disabled>Lưu ghi chú</button>
      </div>
    </form>
  </dialog>

  <dialog id="link-dialog" aria-labelledby="link-dialog-title">
    <form id="link-form">
      <h2 id="link-dialog-title">Tạo liên kết</h2>
      <p id="link-source"></p>
      <label>Ghi chú đích<select name="target" required></select></label>
      <label>Mối liên hệ<input name="label" maxLength={80} placeholder="Ví dụ: là nền tảng cho" required /></label>
      <p className="form-error" role="alert" hidden></p>
      <div className="dialog-actions">
        <button data-close="" type="button">Hủy</button>
        <button className="primary">Nối ghi chú</button>
      </div>
    </form>
  </dialog>
    </>
  )
}
