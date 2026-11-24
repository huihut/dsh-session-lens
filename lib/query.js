/**
 * Search and ranking for dsh-session-lens.
 *
 * Query strategy:
 *  1. exact FTS5 trigram phrase for >=3 characters;
 *  2. space-separated terms are combined with AND;
 *  3. 1–2 character CJK terms fall back to `instr()`;
 *  4. when enabled, fuzzy mode uses windowed subsequence matching.
 */

import { CJK_RE, DEFAULT_ROLES, MAX_CANDIDATE_IDS, MAX_QUERY_LENGTH, MAX_RESULTS, ROLES, dshHome } from './config.js'
import { doEnsureIndex, openDb, serialized } from './indexer.js'
import { collapse, readArchivedSessionIds } from './session-parser.js'

function splitTerms(query) {
  return String(query).trim().split(/\s+/).filter((t) => t !== '')
}

function ftsPhrase(term) {
  return '"' + String(term).replace(/"/g, '""') + '"'
}

function termIds(db, term) {
  const text = term.toLowerCase()
  if (text === '') return new Set()
  if (text.length >= 3) {
    try {
      const rows = db.prepare('SELECT rowid AS id FROM messages_fts WHERE messages_fts MATCH ?').all(ftsPhrase(text))
      if (rows.length > 0) return new Set(rows.map((r) => Number(r.id)))
    } catch {
      /* 含特殊字符时走 instr */
    }
  }
  if (text.length === 2 && CJK_RE.test(text)) {
    const rows = db.prepare('SELECT message_id AS id FROM message_grams WHERE gram = ?').all(text)
    if (rows.length > 0) return new Set(rows.map((r) => Number(r.id)))
  }
  const rows = db.prepare('SELECT id FROM messages WHERE instr(lower_text, ?) > 0').all(text)
  return new Set(rows.map((r) => Number(r.id)))
}

function intersect(sets) {
  if (sets.length === 0) return new Set()
  let out = sets[0]
  for (let i = 1; i < sets.length; i += 1) {
    const next = new Set()
    for (const id of out) if (sets[i].has(id)) next.add(id)
    out = next
    if (out.size === 0) break
  }
  return out
}

function queryIds(db, query) {
  const terms = splitTerms(query)
  if (terms.length === 0) return new Set()
  // 先按完整短语；短语无命中再按空格拆成关键词 AND。
  if (terms.length > 1) {
    const whole = termIds(db, query)
    if (whole.size > 0) return whole
  }
  return intersect(terms.map((t) => termIds(db, t)))
}

function countOccurrences(haystack, needle) {
  if (needle === '') return 0
  let count = 0
  let from = 0
  while (true) {
    const at = haystack.indexOf(needle, from)
    if (at < 0) break
    count += 1
    from = at + Math.max(1, needle.length)
  }
  return count
}

function isSubsequence(needle, haystack) {
  let pos = 0
  for (const ch of needle) {
    if (ch === ' ') continue
    pos = haystack.indexOf(ch, pos)
    if (pos < 0) return false
    pos += 1
  }
  return true
}

function windowedSubsequence(needle, haystack, maxSpan) {
  if (needle === '') return true
  const first = needle[0]
  let from = 0
  while (from < haystack.length) {
    const start = haystack.indexOf(first, from)
    if (start < 0) return false
    let pos = start
    let ok = true
    for (const ch of needle) {
      const at = haystack.indexOf(ch, pos)
      if (at < 0 || at - start > maxSpan) { ok = false; break }
      pos = at + 1
    }
    if (ok) return true
    from = start + 1
  }
  return false
}

function levenshtein(a, b) {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i]
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

function fuzzyTermMatch(term, text) {
  const needle = term.toLowerCase()
  const hay = text.toLowerCase()
  if (hay.includes(needle)) return true
  const maxDistance = [...needle].length <= 4 ? 1 : 2
  if (CJK_RE.test(needle)) {
    // 中文模糊：整词按窗口内子序列匹配；再允许漏掉一个字，避免整篇稀疏字符误命中。
    const span = Math.max(8, needle.length * 4)
    if (windowedSubsequence(needle, hay, span)) return true
    const chars = [...needle]
    if (chars.length >= 3) {
      for (let i = 0; i < chars.length; i += 1) {
        const variant = chars.slice(0, i).join('') + chars.slice(i + 1).join('')
        if (windowedSubsequence(variant, hay, Math.max(8, variant.length * 4))) return true
      }
    }
    return false
  }
  const words = hay.split(/[^a-z0-9]+/).filter((w) => w.length >= 2)
  return words.some((w) => Math.abs(w.length - needle.length) <= maxDistance && levenshtein(needle, w) <= maxDistance)
}
function snippet(text, at, len, radius) {
  const s = Math.max(0, at - radius)
  const e = Math.min(text.length, at + len + radius)
  return (s > 0 ? '…' : '') + text.slice(s, e).replace(/\n/g, ' ⏎ ') + (e < text.length ? '…' : '')
}

function normalizeLimit(value, fallback = 100) {
  const n = Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(MAX_RESULTS, Math.max(1, n))
}

function normalizeRoles(roles) {
  if (!Array.isArray(roles) || roles.length === 0) return [...DEFAULT_ROLES]
  const wanted = roles.filter((r) => ROLES.includes(r))
  return wanted.length > 0 ? wanted : [...DEFAULT_ROLES]
}

function normalizeArchived(mode) {
  return mode === 'exclude' || mode === 'only' ? mode : 'all'
}

function fetchRows(db, ids, { roles, archivedMode, archivedIds, sessionId }) {
  if (ids.size === 0) return []
  const idList = [...ids].slice(0, MAX_CANDIDATE_IDS)
  const sql = `
    SELECT m.id, m.session_id, m.seq, m.role, m.type, m.time, m.turn, m.step, m.text, m.lower_text,
           s.title, s.cwd, s.created_at
    FROM messages m JOIN sessions s ON s.session_id = m.session_id
    WHERE m.id IN (SELECT value FROM json_each(?))
      AND m.role IN (SELECT value FROM json_each(?))
      AND (
        ? = 'all'
        OR (? = 'exclude' AND m.session_id NOT IN (SELECT value FROM json_each(?)))
        OR (? = 'only' AND m.session_id IN (SELECT value FROM json_each(?)))
      )
      ${sessionId === null ? '' : 'AND instr(m.session_id, ?) > 0'}
  `
  const params = [
    JSON.stringify(idList),
    JSON.stringify(roles),
    archivedMode,
    archivedMode,
    JSON.stringify(archivedIds),
    archivedMode,
    JSON.stringify(archivedIds),
  ]
  if (sessionId !== null) params.push(sessionId)
  return db.prepare(sql).all(...params)
}

function rankRows(rows, query, terms, context, limit) {
  const needle = query.toLowerCase()
  const hits = rows.map((row) => {
    const hay = row.lower_text
    let occurrences = countOccurrences(hay, needle)
    if (occurrences === 0) {
      for (const term of terms) occurrences += countOccurrences(hay, term.toLowerCase())
    }
    const matchedTerm = hay.includes(needle) ? query : (terms.find((t) => hay.includes(t.toLowerCase())) ?? query)
    let at = hay.indexOf(matchedTerm.toLowerCase())
    if (at < 0) at = 0
    const roleBoost = row.role === '用户' ? 16 : row.role === '助手' ? 12 : row.role === '标题' ? 4 : 0
    const score = occurrences * 100 + roleBoost - Math.min(30, row.text.length / 400)
    return {
      sessionId: row.session_id,
      sessionTitle: row.title ?? '(无标题)',
      cwd: row.cwd ?? null,
      sessionCreatedAt: row.created_at ?? null,
      seq: row.seq ?? 0,
      role: row.role,
      type: row.type,
      turn: row.turn ?? 0,
      step: row.step ?? 0,
      time: row.time ?? null,
      snippet: snippet(row.text, at, matchedTerm.length, context),
      matchedTerm,
      score,
    }
  })
  hits.sort((a, b) => b.score - a.score || (b.time ?? 0) - (a.time ?? 0))
  return hits
}

async function doSearch(options = {}) {
  const root = options.root ?? dshHome()
  const t0 = Date.now()
  const index = await doEnsureIndex(root, { maxAgeMs: 15000 })
  const query = collapse(options.query ?? '')
  if (query === '') {
    return {
      query: '',
      effectiveQuery: '',
      total: 0,
      truncated: false,
      sessions: 0,
      results: [],
      fuzzyUsed: false,
      fallback: null,
      stats: { ...index, totalMs: Date.now() - t0 },
    }
  }
  if (query.length > MAX_QUERY_LENGTH) throw new Error('查询词过长（上限 ' + MAX_QUERY_LENGTH + ' 字符）')
  const db = openDb(root)
  const roles = normalizeRoles(options.roles)
  const archivedMode = normalizeArchived(options.archived)
  const archivedIds = readArchivedSessionIds(root)
  const sessionId = typeof options.sessionId === 'string' && options.sessionId !== '' ? options.sessionId : null
  const context = Math.max(0, Math.min(2000, Number.isFinite(Number(options.context)) ? Number(options.context) : 100))
  const limit = normalizeLimit(options.limit)
  const fuzzy = options.fuzzy === true

  let terms = splitTerms(query)
  let ids = queryIds(db, query)
  let effectiveQuery = query
  let fallback = null
  let fuzzyUsed = false
  let rows = fetchRows(db, ids, { roles, archivedMode, archivedIds, sessionId })
  let allHits = rankRows(rows, query, terms, context, limit)
  let total = allHits.length
  let hits = allHits.slice(0, limit)

  // 整串没命中：按标点/Markdown 边界切段重试（与 quecai 的 querySegments 同思路）
  if (hits.length === 0) {
    const segments = querySegments(query)
    for (const seg of segments) {
      ids = queryIds(db, seg)
      rows = fetchRows(db, ids, { roles, archivedMode, archivedIds, sessionId })
      allHits = rankRows(rows, seg, splitTerms(seg), context, limit)
      total = allHits.length
      hits = allHits.slice(0, limit)
      if (hits.length > 0) {
        effectiveQuery = seg
        fallback = { original: query, used: seg }
        terms = splitTerms(seg)
        break
      }
    }
  }

  // 用户勾选模糊匹配时：逐词做子序列/编辑距离匹配。
  if (hits.length === 0 && fuzzy) {
    const fuzzyIds = []
    for (const term of terms) {
      // 模糊模式永远用首字符缩小候选，再由 fuzzyTermMatch 精筛；
      // 不能先取完整词的 FTS 结果，否则错别字查询会被少量工具消息提前截断。
      fuzzyIds.push(termIds(db, term.slice(0, 1)))
    }
    ids = intersect(fuzzyIds)
    rows = fetchRows(db, ids, { roles, archivedMode, archivedIds, sessionId })
    rows = rows.filter((row) => splitTerms(query).every((term) => fuzzyTermMatch(term, row.lower_text)))
    if (rows.length > 0) {
      allHits = rankRows(rows, query, terms, context, limit)
      total = allHits.length
      hits = allHits.slice(0, limit)
      fuzzyUsed = true
    }
  }

  return {
    query,
    effectiveQuery,
    total,
    truncated: total > limit,
    sessions: new Set(hits.map((h) => h.sessionId)).size,
    results: hits,
    fuzzyUsed,
    fallback,
    stats: { ...index, totalMs: Date.now() - t0, searchMs: Date.now() - t0 - index.indexMs },
  }
}

/** 全量搜索。 */
export function searchSessions(options = {}) {
  return serialized(() => doSearch(options))
}

/** 列出索引中的全部会话。 */
export function listSessions(root = dshHome()) {
  return serialized(async () => {
    await doEnsureIndex(root)
    const db = openDb(root)
    const archived = new Set(readArchivedSessionIds(root))
    return db.prepare(`
      SELECT s.session_id, s.title, s.cwd, s.created_at, s.workspace_dir, COUNT(m.id) AS messages
      FROM sessions s LEFT JOIN messages m ON m.session_id = s.session_id
      GROUP BY s.session_id
      ORDER BY s.created_at DESC
    `).all().map((row) => ({
      id: row.session_id,
      title: row.title ?? '(无标题)',
      cwd: row.cwd ?? null,
      createdAt: row.created_at ?? null,
      workspace: row.workspace_dir ?? null,
      messages: Number(row.messages),
      archived: archived.has(row.session_id),
    }))
  })
}

/** 把查询切成可重试的片段（标点、Markdown 标记、空白为边界）。 */
export function querySegments(query) {
  const boundary = /[\s，。；：！？、,.;:!?…·"'“”‘’（）()\[\]【】*_~`>#|]+/
  const seen = new Set()
  const out = []
  for (const raw of String(query).split(boundary)) {
    const seg = raw.trim()
    if (seg.length < 2 || seen.has(seg)) continue
    seen.add(seg)
    out.push(seg)
  }
  out.sort((a, b) => b.length - a.length)
  return out.slice(0, 6)
}
