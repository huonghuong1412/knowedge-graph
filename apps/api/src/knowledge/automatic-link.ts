import type { NoteContent } from './note'

interface Candidate {
  id: string
  title: string
  category: string | null
}

const stopWords = new Set([
  'anh', 'ban', 'cac', 'cai', 'cho', 'chi', 'co', 'cua', 'da', 'dang', 'day', 'de', 'den',
  'duoc', 'gi', 'hai', 'khi', 'khong', 'la', 'lai', 'lam', 'mot', 'nay', 'nhieu', 'nhung',
  'noi', 'qua', 'sau', 'tai', 'the', 'theo', 'thi', 'toi', 'tren', 'trong', 'tu', 'va', 've', 'voi'
])

function words(value: string) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd').match(/[\p{L}\p{N}]{2,}/gu)?.filter(word => !stopWords.has(word)) ?? []
}

// Candidates arrive newest first. Keep the newest candidate when scores tie.
export function chooseTarget(note: NoteContent, category: string | null, candidates: Candidate[]) {
  const title = new Set(words(note.title))
  const body = new Set(words(note.body.slice(0, 4000)))
  const group = category?.toLocaleLowerCase('vi')
  let best: Candidate | undefined
  let bestScore = -1
  for (const candidate of candidates) {
    let score = group && candidate.category?.toLocaleLowerCase('vi') === group ? 2 : 0
    for (const word of new Set(words(candidate.title))) {
      if (title.has(word)) score += 4
      else if (body.has(word)) score += 1
    }
    if (score > bestScore) {
      best = candidate
      bestScore = score
    }
  }
  return best
}
