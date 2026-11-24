/**
 * Shared constants and path helpers for dsh-session-lens.
 *
 * The plugin follows DSH's process-level `DSH_HOME` convention. Nothing in
 * this file writes to the user's home except `indexFile()`, which is used by
 * the indexer to cache its own SQLite database.
 */

import { homedir } from 'node:os'
import { join } from 'node:path'

export const ROLES = ['用户', '助手', '思考', '工具调用', '工具结果', '标题']
export const DEFAULT_ROLES = ['用户', '助手', '标题']

export const LOG_RE = /^session\.v(\d+)\.jsonl(\.zstd)?$/
export const SCHEMA_VERSION = 2
export const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd]
export const MAX_QUERY_LENGTH = 512
export const MAX_RESULTS = 500
export const MAX_CANDIDATE_IDS = 20000
export const MAX_TEXT_PER_EVENT = 50000
export const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/
export const ANONYMOUS_TITLE = '(无标题)'

/** Resolve the DSH home directory (process policy, not a config row). */
export function dshHome() {
  const env = process.env.DSH_HOME
  return env !== undefined && env.trim() !== '' ? env : join(homedir(), '.dsh')
}

/** Path to the plugin-owned SQLite index. */
export function indexFile(root = dshHome()) {
  return join(root, 'cache', 'dsh-session-lens', 'index.sqlite3')
}

/** Directory that owns the index file. */
export function indexDir(root = dshHome()) {
  return join(root, 'cache', 'dsh-session-lens')
}
