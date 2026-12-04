import type { ReviewFeedback } from '../../../../packages/contracts/src/review'

export function formatReviewResponse(feedback: ReviewFeedback) {
  const sections = ['Tóm tắt\n' + feedback.summary]
  if (feedback.suggestions.length) {
    sections.push('Góp ý\n' + feedback.suggestions.map(item => '• ' + item).join('\n'))
  }
  if (feedback.relatedTopics?.length) {
    sections.push('Kiến thức liên quan\n' + feedback.relatedTopics
      .map(topic => '• ' + topic.title + '\n' + topic.explanation).join('\n\n'))
  }
  return sections.join('\n\n').replaceAll('\0', '').replace(/\r\n?/g, '\n').trim()
}
