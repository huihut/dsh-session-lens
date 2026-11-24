import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply } from '../lib/index.js'

test('registers the sidebar API routes and the model tool', () => {
  const routes = []
  const tools = []
  const effects = []
  const ctx = {
    logger: { info() {}, warn() {} },
    effect(fn, label) {
      effects.push(label)
      const cleanup = fn()
      if (typeof cleanup === 'function') effects.push('cleanup:' + label)
    },
    webServer: {
      register(row) {
        routes.push(row.path)
        return () => {}
      },
    },
    tools: {
      register(tool) {
        tools.push(tool.name)
        return () => {}
      },
    },
  }

  apply(ctx)

  assert.deepEqual(routes, [
    '/session-lens/api/health',
    '/session-lens/api/status',
    '/session-lens/api/sessions',
    '/session-lens/api/search',
    '/session-lens/api/rebuild',
  ])
  assert.deepEqual(tools, ['session_lens_search'])
  assert.ok(effects.includes('session-lens: api routes'))
  assert.ok(effects.includes('session-lens: model tool'))
})
