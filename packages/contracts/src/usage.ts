export const tokenFields = ['inputTokens', 'outputTokens', 'totalTokens', 'cachedInputTokens', 'reasoningTokens'] as const
type TokenField = typeof tokenFields[number]

export type UsageAttempt = Record<TokenField, number | null> & {
  model: string
  outcome: 'completed' | 'failed'
  durationMs: number
}

export function usageNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

export function isUsageAttempt(value: unknown): value is UsageAttempt {
  if (!value || typeof value !== 'object') return false
  const attempt = value as Partial<UsageAttempt>
  const duration = usageNumber(attempt.durationMs)
  return typeof attempt.model === 'string' && attempt.model.trim().length > 0 &&
    attempt.model.length <= 200 && !attempt.model.includes('\0') &&
    (attempt.outcome === 'completed' || attempt.outcome === 'failed') &&
    duration !== null && duration <= 2147483647 &&
    tokenFields.every(key => attempt[key] === null || usageNumber(attempt[key]) !== null)
}
