export const reviewTopic = 'review.requested.v1'
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export interface ReviewRequested {
  reviewId: string
}

export interface ReviewFeedback {
  summary: string
  suggestions: string[]
  category?: string
}

export type ReviewOutcome =
  | { status: 'completed'; feedback: ReviewFeedback }
  | { status: 'failed' }

export interface ReviewLease {
  token: string
  title: string
  body: string
}

export function isReviewFeedback(value: unknown): value is ReviewFeedback {
  if (!value || typeof value !== 'object') return false
  const { summary, suggestions, category } = value as Partial<ReviewFeedback>
  return typeof summary === 'string' && summary.length > 0 && summary.length <= 2000 &&
    (category === undefined || (typeof category === 'string' && category.trim().length > 0 &&
      category.length <= 80 && !/[\u0000-\u001f]/.test(category))) &&
    Array.isArray(suggestions) && suggestions.length <= 10 &&
    suggestions.every(item => typeof item === 'string' && item.length > 0 && item.length <= 1200)
}
