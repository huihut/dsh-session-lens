/** HTTP API mounted by the DSH host plugin. */

import { dshHome } from './config.js'
import { indexStatus, rebuildIndex } from './indexer.js'
import { intParam, normalizeArchived, parseRoles } from './params.js'
import { listSessions, searchSessions } from './query.js'

const ROUTE_PATH = '/session-lens/api/'
const MAX_LIMIT = 500
const MAX_QUERY_LENGTH = 512

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function handle(ctx, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    json(res, 405, { ok: false, error: '只支持 GET' })
    return
  }
  let url
  try {
    url = new URL(req.url ?? '/', 'http://localhost')
  } catch {
    json(res, 400, { ok: false, error: '请求地址无效' })
    return
  }
  const action = url.pathname.slice(ROUTE_PATH.length).replace(/\/+$/, '')
  try {
    if (action === 'health') {
      json(res, 200, { ok: true, name: 'dsh-session-lens', dshHome: dshHome(), index: indexStatus() })
      return
    }
    if (action === 'status') {
      json(res, 200, { ok: true, ...indexStatus() })
      return
    }
    if (action === 'sessions') {
      json(res, 200, { ok: true, sessions: await listSessions() })
      return
    }
    if (action === 'rebuild') {
      json(res, 200, { ok: true, ...(await rebuildIndex()) })
      return
    }
    if (action === 'search') {
      const raw = url.searchParams.get('q') ?? ''
      if (raw.trim() === '') {
        json(res, 400, { ok: false, error: '缺少查询词 q' })
        return
      }
      if (raw.length > MAX_QUERY_LENGTH) {
        json(res, 400, { ok: false, error: `查询词过长（上限 ${MAX_QUERY_LENGTH} 字符）` })
        return
      }
      const result = await searchSessions({
        query: raw,
        roles: parseRoles(url.searchParams.get('roles') ?? ''),
        archived: normalizeArchived(url.searchParams.get('archived')),
        sessionId: url.searchParams.get('session') ?? undefined,
        context: intParam(url.searchParams.get('context'), 100, 0, 2000),
        limit: intParam(url.searchParams.get('limit'), 200, 1, MAX_LIMIT),
        fuzzy: url.searchParams.get('fuzzy') === '1' || url.searchParams.get('fuzzy') === 'true',
      })
      json(res, 200, { ok: true, ...result })
      return
    }
    json(res, 404, { ok: false, error: `未知路径: ${action}` })
  } catch (error) {
    ctx.logger.warn('session-lens: %s 失败 %o', action, error)
    json(res, 500, { ok: false, error: String(error?.message ?? error) })
  }
}

export function registerRoutes(ctx) {
  const exactPaths = ['health', 'status', 'sessions', 'search', 'rebuild'].map((path) => ROUTE_PATH + path)
  ctx.effect(
    () => {
      const disposers = exactPaths.map((path) => ctx.webServer.register({ kind: 'exact', path, handler: (req, res) => handle(ctx, req, res) }))
      return () => disposers.forEach((dispose) => dispose())
    },
    'session-lens: api routes',
  )
}
