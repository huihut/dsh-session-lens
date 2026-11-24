/**
 * dsh-session-lens — host half.
 *
 * Wires the search engine into DSH:
 *  1. exact HTTP routes for the sidebar panel;
 *  2. `session_lens_search` for agents.
 *
 * Read-only: never writes session logs or DSH configuration. The only write is
 * the plugin's own SQLite index under `$DSH_HOME/cache/dsh-session-lens/`.
 */

import { registerRoutes } from './routes.js'
import { sessionLensTool } from './tool.js'

export const name = 'session-lens'
export const inject = ['webServer', 'tools']

export function apply(ctx) {
  ctx.effect(() => ctx.tools.register(sessionLensTool()), 'session-lens: model tool')
  registerRoutes(ctx)
  ctx.logger.info('session-lens: 检索路由已挂载于 /session-lens/api/{health,status,sessions,search,rebuild}')
}
