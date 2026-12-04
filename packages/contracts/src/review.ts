export const reviewTopic = 'review.requested.v1'
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const providerLabels = { openai: 'OpenAI', deepseek: 'DeepSeek', stub: 'Mô phỏng' } as const
export type ReviewProvider = keyof typeof providerLabels

export function reviewProvider(value?: string, environment?: string) {
  const id = value?.trim().toLowerCase() || 'openai'
  if (id === 'openai' || id === 'deepseek' || (id === 'stub' && environment !== 'production')) {
    return { id, label: providerLabels[id] }
  }
  throw new Error('Invalid REVIEW_PROVIDER. Use openai or deepseek (stub is local only).')
}

export interface ReviewRequested {
  reviewId: string
}

export interface ReviewFeedback {
  summary: string
  suggestions: string[]
  category?: string
  relatedTopics?: RelatedTopic[]
  revisedNote?: RevisedNote
}

export interface RevisedNote {
  title: string
  body: string
}

interface RelatedTopic {
  title: string
  explanation: string
}

export type ReviewOutcome =
  | { status: 'completed'; feedback: ReviewFeedback }
  | { status: 'failed' }

export interface ReviewLease {
  token: string
  title: string
  body: string
  provider?: ReviewProvider
}

export function isReviewFeedback(value: unknown): value is ReviewFeedback {
  if (!value || typeof value !== 'object') return false
  const { summary, suggestions, category, relatedTopics, revisedNote } = value as Partial<ReviewFeedback>
  return typeof summary === 'string' && summary.length > 0 && summary.length <= 2000 &&
    (category === undefined || (typeof category === 'string' && category.trim().length > 0 &&
      category.length <= 80 && !/[\u0000-\u001f]/.test(category))) &&
    Array.isArray(suggestions) && suggestions.length <= 10 &&
    suggestions.every(item => typeof item === 'string' && item.length > 0 && item.length <= 1200) &&
    (relatedTopics === undefined || (Array.isArray(relatedTopics) && relatedTopics.length <= 4 &&
      relatedTopics.every(isRelatedTopic))) &&
    (revisedNote === undefined || isRevisedNote(revisedNote))
}

export function isRevisedNote(value: unknown): value is RevisedNote {
  if (!value || typeof value !== 'object') return false
  const { title, body } = value as Partial<RevisedNote>
  return typeof title === 'string' && title.trim().length > 0 && title.length <= 120 && !title.includes('\0') &&
    typeof body === 'string' && body.length <= 20000 && !body.includes('\0')
}

function isRelatedTopic(value: unknown): value is RelatedTopic {
  if (!value || typeof value !== 'object') return false
  const { title, explanation } = value as Partial<RelatedTopic>
  return typeof title === 'string' && title.trim().length > 0 && title.length <= 120 &&
    typeof explanation === 'string' && explanation.trim().length > 0 && explanation.length <= 500
}
