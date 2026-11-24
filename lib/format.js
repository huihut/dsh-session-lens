/** Human-readable formatting for model-tool output. */

export function formatHit(hit) {
  const where = hit.turn > 0 ? `第${hit.turn}轮${hit.step > 0 ? `/${hit.step}步` : ''}` : '轮次外'
  const when = typeof hit.time === 'number' ? new Date(hit.time).toISOString().slice(0, 19) + 'Z' : '-'
  return `[${hit.sessionTitle}] ${where} · ${hit.role} · ${when}\n  session: ${hit.sessionId} · seq #${hit.seq}\n  ${hit.snippet}`
}
