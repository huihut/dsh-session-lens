/**
 * Reading DSH session logs.
 *
 * A DSH session log is an append-only `session.v<N>.jsonl.zstd` file made of
 * multiple zstd frames. Node's `zstdDecompressSync` decodes only the first
 * frame, so the parser walks the zstd magic bytes and decodes each frame.
 *
 * The parser is intentionally tolerant: malformed frames, unknown event
 * types, and missing fields are skipped instead of failing the whole index.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'
import {
  LOG_RE,
  MAX_TEXT_PER_EVENT,
  ZSTD_MAGIC,
  dshHome,
} from './config.js'

/** Decompress a buffer made of one or more appended zstd frames. */
function decompressFrames(buf) {
  const magics = []
  for (let i = 0; i + 3 < buf.length; i += 1) {
    if (buf[i] === ZSTD_MAGIC[0] && buf[i + 1] === ZSTD_MAGIC[1] && buf[i + 2] === ZSTD_MAGIC[2] && buf[i + 3] === ZSTD_MAGIC[3]) magics.push(i)
  }
  if (magics.length === 0) {
    try {
      return zstdDecompressSync(buf)
    } catch {
      return buf
    }
  }
  const out = []
  let pos = 0
  let idx = 0
  while (pos < buf.length) {
    while (idx < magics.length && magics[idx] < pos) idx += 1
    let ok = false
    for (let k = idx; k < magics.length && !ok; k += 1) {
      const end = k + 1 < magics.length ? magics[k + 1] : buf.length
      if (end <= pos) continue
      try {
        out.push(zstdDecompressSync(buf.subarray(pos, end)))
        ok = true
        pos = end
      } catch {
        /* corrupt frame: keep trying later boundaries */
      }
    }
    if (!ok) {
      try {
        out.push(zstdDecompressSync(buf.subarray(pos)))
      } catch {
        /* discard trailing partial frame */
      }
      break
    }
  }
  return Buffer.concat(out)
}

export const collapse = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

/** DSH-injected runtime context is not a user message; skip it. */
function isInjectedText(text) {
  const value = text.trimStart()
  return (
    value.startsWith('Current runtime context.') ||
    value.startsWith('<system-reminder>') ||
    value.startsWith('Time sampled while preparing') ||
    value.startsWith('System reminder:') ||
    value.startsWith('[bili]')
  )
}

/** Extract human-readable text segments from one event, with their roles. */
function segments(event) {
  const data = event.data ?? {}
  const out = []
  const pushParts = (parts, textRole, reasoningRole) => {
    const list = typeof parts === 'string' ? [parts] : (parts ?? [])
    for (const part of list) {
      if (typeof part === 'string') {
        out.push({ role: textRole, text: part })
        continue
      }
      if (part === null || typeof part !== 'object') continue
      if (part.type === 'reasoning') {
        if (typeof part.text === 'string') out.push({ role: reasoningRole, text: part.text })
      } else if (part.type === 'tool-call' || part.type === 'tool_use') {
        out.push({ role: '工具调用', text: '[' + (part.name ?? '?') + '] ' + String(part.input ?? part.arguments ?? '') })
      } else if (typeof part.text === 'string') {
        out.push({ role: textRole, text: part.text })
      }
    }
  }
  switch (event.type) {
    case 'user/message':
      pushParts(data.content ?? data.message?.content, '用户', '用户')
      break
    case 'assistant/message':
      pushParts(data.message?.content ?? data.content, '助手', '思考')
      break
    case 'tool/call':
      out.push({ role: '工具调用', text: '[' + (data.name ?? '?') + '] ' + String(data.arguments ?? '') })
      break
    case 'tool/result':
      pushParts(data.content ?? data.message?.content, '工具结果', '工具结果')
      break
    default:
      return []
  }
  return out
    .map((segment) => ({ role: segment.role, text: collapse(segment.text) }))
    .filter((segment) => segment.text !== '' && !isInjectedText(segment.text))
    .map((segment) => ({
      role: segment.role,
      text: segment.text.length > MAX_TEXT_PER_EVENT ? segment.text.slice(0, MAX_TEXT_PER_EVENT) : segment.text,
    }))
}

/**
 * Parse one DSH session log.
 * @param {string} file Absolute path to a session log.
 * @returns {{header: object|null, events: Array<{seq:number|null, role:string, type:string, time:number|null, turn:number, step:number, text:string}>, title: string|null}}
 */
export function parseSession(file) {
  const buffer = readFileSync(file)
  const raw = /\.zstd$/.test(file) ? decompressFrames(buffer) : buffer
  const lines = raw.toString('utf8').split('\n').filter((line) => line.trim() !== '')
  const events = []
  let header = null
  let title = null
  let turn = 0
  let step = 0
  for (const line of lines) {
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    if (event.type === 'session') {
      header = event
      continue
    }
    if (event.type === 'turn/start') {
      const declared = event.data !== null && typeof event.data === 'object' && Number.isSafeInteger(event.data.turn) ? event.data.turn : null
      turn = declared !== null ? declared : turn + 1
      step = 0
    }
    if (event.type === 'step/start') step += 1
    if (event.type === 'session/title' && event.data !== null && typeof event.data === 'object' && typeof event.data.title === 'string') {
      title = event.data.title
    }
    const seen = new Set()
    for (const segment of segments(event)) {
      const key = segment.role + '\u0000' + segment.text
      if (seen.has(key)) continue
      seen.add(key)
      events.push({
        seq: Number.isSafeInteger(event.seq) ? event.seq : null,
        role: segment.role,
        type: event.type,
        time: Number.isFinite(Number(event.time)) ? Number(event.time) : null,
        turn,
        step,
        text: segment.text,
      })
    }
  }
  if (title !== null && title.trim() !== '') {
    events.push({ seq: 0, role: '标题', type: 'session/title', time: null, turn: 0, step: 0, text: collapse(title) })
  }
  return { header, events, title }
}

/**
 * Collect every session log file, choosing the newest log version per session.
 * @param {string} root DSH home.
 * @returns {Array<{sessionId:string, workspaceDir:string, file:string, mtimeMs:number, size:number, version:number}>}
 */
export function listSessionFiles(root = dshHome()) {
  const out = []
  const dir = join(root, 'sessions')
  if (!existsSync(dir)) return out
  for (const workspace of readdirSync(dir, { withFileTypes: true })) {
    if (!workspace.isDirectory()) continue
    const workspacePath = join(dir, workspace.name)
    let entries
    try {
      entries = readdirSync(workspacePath, { withFileTypes: true })
    } catch {
      continue
    }
    for (const session of entries) {
      if (!session.isDirectory()) continue
      const sessionPath = join(workspacePath, session.name)
      let names
      try {
        names = readdirSync(sessionPath)
      } catch {
        continue
      }
      let best = null
      for (const name of names) {
        const match = LOG_RE.exec(name)
        if (match === null) continue
        const file = join(sessionPath, name)
        let stats
        try {
          stats = statSync(file)
        } catch {
          continue
        }
        const version = Number.parseInt(match[1], 10)
        if (best === null || stats.mtimeMs > best.mtimeMs || (stats.mtimeMs === best.mtimeMs && version > best.version)) {
          best = { file, mtimeMs: stats.mtimeMs, size: stats.size, version }
        }
      }
      if (best !== null) out.push({ sessionId: session.name, workspaceDir: workspace.name, ...best })
    }
  }
  return out
}

/** Read archived session ids from DSH's workspace registry. */
export function readArchivedSessionIds(root = dshHome()) {
  try {
    const file = join(root, 'storages', 'workspace.json')
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    const list = parsed?.global?.archivedSessionIds ?? parsed?.archivedSessionIds ?? []
    return Array.isArray(list) ? list.filter((value) => typeof value === 'string') : []
  } catch {
    return []
  }
}
