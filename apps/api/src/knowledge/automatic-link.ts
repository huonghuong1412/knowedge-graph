import type { NoteContent } from './note'

interface Candidate {
  id: string
  title: string
  sibling: boolean
}

const stopWords = new Set([
  'anh', 'ban', 'cac', 'cai', 'cho', 'chi', 'co', 'cua', 'da', 'dang', 'day', 'de', 'den',
  'duoc', 'gi', 'hai', 'khi', 'khong', 'la', 'lai', 'lam', 'mot', 'nay', 'nhieu', 'nhung',
  'noi', 'qua', 'sau', 'tai', 'the', 'theo', 'thi', 'toi', 'tren', 'trong', 'tu', 'va', 've', 'voi'
])

export function normalize(value: string) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
}

function words(value: string) {
  return normalize(value).match(/[\p{L}\p{N}]{2,}/gu)?.filter(word => !stopWords.has(word)) ?? []
}

export function chooseTargets(note: NoteContent, candidates: Candidate[]) {
  const title = new Set(words(note.title))
  const bodyText = note.body.slice(0, 4000)
  const body = new Set(words(bodyText))
  const bodyPhrase = ' ' + normalize(bodyText).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
  const ranked = candidates.map(candidate => {
    const phrase = normalize(candidate.title).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    const keywords = new Set(words(candidate.title))
    const explicit = phrase.length >= 3 && keywords.size > 0 && bodyPhrase.includes(' ' + phrase + ' ')
    let score = explicit ? (keywords.size > 1 ? 8 : 4) : 0
    for (const word of keywords) {
      if (title.has(word)) score += 4
      else if (body.has(word)) score += 1
    }
    return { ...candidate, score }
  }).sort((a, b) => b.score - a.score)
  return [
    ...ranked.filter(candidate => candidate.sibling && candidate.score >= 4).slice(0, 2),
    ...ranked.filter(candidate => !candidate.sibling && candidate.score >= 8).slice(0, 1)
  ]
}
