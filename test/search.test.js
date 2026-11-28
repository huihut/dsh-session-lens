import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, before, after } from 'node:test'
import { zstdCompressSync } from 'node:zlib'

const root = mkdtempSync(join(tmpdir(), 'dsh-session-lens-test-'))
process.env.DSH_HOME = root

const { ensureIndex, indexStatus, listSessions, rebuildIndex, searchSessions } = await import('../lib/search.js')

function writeSession(workspace, id, events, title) {
  const dir = join(root, 'sessions', workspace, 'session-' + id)
  mkdirSync(dir, { recursive: true })
  const lines = [
    JSON.stringify({ type: 'session', version: 4, id, createdAt: '2026-01-01T00:00:00.000Z', cwd: '/tmp/' + workspace }),
    ...events.map((e, i) => JSON.stringify({ seq: i + 1, time: 1767225600000 + i * 1000, ...e })),
  ]
  if (title) lines.push(JSON.stringify({ seq: events.length + 1, type: 'session/title', data: { title } }))
  writeFileSync(join(dir, 'session.v4.jsonl.zstd'), zstdCompressSync(Buffer.from(lines.join('\n'), 'utf8')))
}

before(() => {
  mkdirSync(join(root, 'storages'), { recursive: true })
  writeSession('ws-a', 's1', [
    { type: 'user/message', data: { content: '我们讨论会话搜索插件的设计' } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: '先想清楚索引结构' }, { type: 'text', text: '中文全文检索应该支持归档会话' }] } } },
    { type: 'tool/call', data: { name: 'bash', arguments: '{"command":"ls"}' } },
  ], 'DSH会话全文搜索插件调研')
  writeSession('ws-b', 's2', [
    { type: 'user/message', data: { content: '企业微信登录不上，帮我看看' } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '先检查网络和扫码登录状态' }] } } },
  ], '企业微信 · 企业微信会话')
  writeFileSync(join(root, 'storages', 'workspace.json'), JSON.stringify({ global: { archivedSessionIds: ['session-s2'] } }))
})

after(() => rmSync(root, { recursive: true, force: true }))

test('builds an incremental index', async () => {
  const built = await ensureIndex()
  assert.equal(built.indexedSessions, 2)
  assert.ok(built.indexedMessages >= 5)
  const status = indexStatus()
  assert.equal(status.ok, true)
  assert.equal(status.sessions, 2)
})

test('searches Chinese substrings across workspaces', async () => {
  const result = await searchSessions({ query: '会话搜索', limit: 20 })
  assert.equal(result.total, 1)
  assert.equal(result.results[0].sessionId, 'session-s1')
  assert.equal(result.results[0].role, '用户')
})

test('searches assistant replies and titles', async () => {
  const assistant = await searchSessions({ query: '全文检索', limit: 20, roles: ['助手'] })
  assert.equal(assistant.total, 1)
  assert.equal(assistant.results[0].role, '助手')
  const title = await searchSessions({ query: '插件调研', limit: 20, roles: ['标题'] })
  assert.equal(title.total, 1)
  assert.equal(title.results[0].role, '标题')
  const defaults = await searchSessions({ query: '插件调研', limit: 20 })
  assert.equal(defaults.total, 0)
})

test('filters by archive scope', async () => {
  const all = await searchSessions({ query: '企业微信', limit: 20, roles: ['用户', '助手'], archived: 'all' })
  assert.equal(all.total, 1)
  const excluded = await searchSessions({ query: '企业微信', limit: 20, roles: ['用户', '助手'], archived: 'exclude' })
  assert.equal(excluded.total, 0)
  const only = await searchSessions({ query: '企业微信', limit: 20, roles: ['用户', '助手'], archived: 'only' })
  assert.equal(only.total, 1)
})

test('fuzzy matching handles a one-character typo', async () => {
  const result = await searchSessions({ query: '会化搜索', limit: 20, fuzzy: true })
  assert.equal(result.fuzzyUsed, true)
  assert.ok(result.total >= 1)
  assert.equal(result.results[0].sessionId, 'session-s1')
})

test('role filter excludes other roles', async () => {
  const assistantOnly = await searchSessions({ query: '会话', limit: 20, roles: ['助手'] })
  assert.ok(assistantOnly.results.every((r) => r.role === '助手'))
  const userOnly = await searchSessions({ query: '会话', limit: 20, roles: ['用户'] })
  assert.ok(userOnly.results.every((r) => r.role === '用户'))
})

test('lists sessions with archived flag and rebuilds', async () => {
  const sessions = await listSessions()
  assert.equal(sessions.length, 2)
  assert.equal(sessions.find((s) => s.id === 'session-s2').archived, true)
  assert.equal(sessions.find((s) => s.id === 'session-s1').archived, false)
  const rebuilt = await rebuildIndex()
  assert.equal(rebuilt.indexedSessions, 2)
})
