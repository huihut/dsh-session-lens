/** `session_lens_search`: the model-facing tool definition. */

import { DEFAULT_ROLES, ROLES } from './config.js'
import { formatHit } from './format.js'
import { intParam, normalizeArchived, parseRoles } from './params.js'
import { searchSessions } from './query.js'

const MAX_QUERY_LENGTH = 512
const TOOL_DEFAULT_LIMIT = 20
const TOOL_MAX_LIMIT = 100
const TOOL_MAX_CHARS = 24000
const TOOL_ARG_KEYS = new Set(['query', 'roles', 'archived', 'session', 'limit', 'context', 'fuzzy'])

export function sessionLensTool() {
  return {
    name: 'session_lens_search',
    description:
      'Full-text search across every past DSH session, including archived and non-archived sessions in all workspaces. ' +
      'Searches user messages and assistant replies by default; supports Chinese substrings and optional fuzzy matching. ' +
      'Use when the user asks to find a past conversation or an exact sentence. Read-only.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', description: '要搜索的文字；支持中文整句和空格分词。' },
        roles: {
          type: 'array',
          items: { type: 'string', enum: ROLES },
          description: `搜索角色，默认 ${DEFAULT_ROLES.join('、')}。可选：${ROLES.join('、')}。`,
        },
        archived: { type: 'string', enum: ['all', 'exclude', 'only'], description: '归档范围：all 全部（默认）、exclude 排除归档、only 仅归档。' },
        session: { type: 'string', description: '限定会话 id 的一段，可省略。' },
        limit: { type: 'number', description: `最多返回几条，默认 ${TOOL_DEFAULT_LIMIT}，上限 ${TOOL_MAX_LIMIT}。` },
        context: { type: 'number', description: '片段两侧各保留多少字符，默认 100。' },
        fuzzy: { type: 'boolean', description: '整串无结果时是否做模糊匹配（子序列/容错），默认 false。' },
      },
      required: ['query'],
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    async execute(rawArgs) {
      const args = rawArgs !== null && typeof rawArgs === 'object' ? rawArgs : {}
      const unknown = Object.keys(args).filter((key) => !TOOL_ARG_KEYS.has(key))
      if (unknown.length > 0) throw new Error(`session_lens_search: 未知参数 ${unknown.join(', ')}`)
      if (typeof args.query !== 'string') throw new Error('session_lens_search: query 必须是字符串')
      const query = args.query.trim()
      if (query === '') throw new Error('session_lens_search: query 不能为空')
      if (query.length > MAX_QUERY_LENGTH) throw new Error(`session_lens_search: query 超过 ${MAX_QUERY_LENGTH} 字符`)
      if (args.roles !== undefined && !Array.isArray(args.roles)) throw new Error('session_lens_search: roles 必须是字符串数组')

      const result = await searchSessions({
        query,
        roles: parseRoles(args.roles),
        archived: normalizeArchived(args.archived),
        sessionId: typeof args.session === 'string' ? args.session : undefined,
        context: intParam(args.context, 100, 0, 2000),
        limit: intParam(args.limit, TOOL_DEFAULT_LIMIT, 1, TOOL_MAX_LIMIT),
        fuzzy: args.fuzzy === true,
      })
      if (result.total === 0) return `没有找到：${query}${result.fuzzyUsed ? '' : '\n提示：可尝试更短的词或开启 fuzzy。'}`

      const head =
        `「${query}」命中 ${result.total} 处，分布在 ${result.sessions} 个会话（索引 ${result.stats.indexedSessions} 个会话 / ${result.stats.indexedMessages} 条消息，${result.stats.totalMs}ms）` +
        (result.fuzzyUsed ? '\n【已使用模糊匹配】' : '') +
        (result.fallback ? `\n【原串无匹配，已放宽为「${result.fallback.used}」】` : '')
      const blocks = []
      let used = head.length
      for (const hit of result.results) {
        const block = formatHit(hit)
        if (used + block.length > TOOL_MAX_CHARS) break
        blocks.push(block)
        used += block.length + 2
      }
      const more = result.total - blocks.length
      return head + '\n\n' + blocks.join('\n\n') + (more > 0 ? `\n\n【已列出 ${blocks.length} 条，还有 ${more} 处未显示】` : '')
    },
  }
}
