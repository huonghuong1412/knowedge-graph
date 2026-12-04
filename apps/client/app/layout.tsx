import type { Metadata } from 'next'
import './styles.css'

export const metadata: Metadata = {
  title: 'Synapse · Đồ thị kiến thức',
  description: 'Ghi lại và kết nối kiến thức trong một đồ thị riêng.'
}

const initialTheme = `(() => {
  let preference;
  try { preference = localStorage.getItem('synapse-theme'); } catch {}
  document.documentElement.dataset.theme =
    preference === 'light' || preference === 'dark' ? preference :
    matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
})();`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi" spellCheck={false} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: initialTheme }} /></head>
    <body>{children}</body>
  </html>
}
