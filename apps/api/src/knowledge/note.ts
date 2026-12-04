import { createHash } from 'node:crypto'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { uuidPattern } from '../../../../packages/contracts/src/review'

export function resourceId(value: unknown) {
  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    throw new NotFoundException('Không tìm thấy tài nguyên.')
  }
  return value.toLowerCase()
}

export function textField(value: unknown, max: number, required = false) {
  if (value === undefined && !required) return ''
  if (typeof value !== 'string' || value.length > max || value.includes('\0') ||
      (required && !value.trim())) {
    throw new BadRequestException('Kiểm tra lại nội dung và độ dài các trường.')
  }
  return value.trim()
}

export function noteContent(input: unknown) {
  const data = input as { title?: unknown; body?: unknown; sourceUrl?: unknown } | undefined
  const title = textField(data?.title, 120, true)
  const body = textField(data?.body, 20000)
  const sourceUrl = textField(data?.sourceUrl, 2048)
  if (sourceUrl && !['https:', 'http:'].includes(URL.parse(sourceUrl)?.protocol ?? '')) {
    throw new BadRequestException('Đường dẫn nguồn cần dùng HTTP hoặc HTTPS.')
  }
  return { title, body, sourceUrl }
}

export type NoteContent = ReturnType<typeof noteContent>

export function fingerprint(note: NoteContent) {
  return createHash('sha256').update(JSON.stringify([note.title, note.body, note.sourceUrl])).digest('hex')
}

export function sourceFingerprint(sourceUrl: string) {
  return createHash('sha256').update(sourceUrl).digest('hex')
}

export function noteRevision(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
    throw new BadRequestException('Phiên bản ghi chú không hợp lệ.')
  }
  return value
}
