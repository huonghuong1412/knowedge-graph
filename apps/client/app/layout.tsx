import type { Metadata } from 'next'
import './styles.css'

export const metadata: Metadata = {
  title: 'Synapse · Đồ thị kiến thức',
  description: 'Ghi lại và kết nối kiến thức trong một đồ thị riêng.'
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>
}
