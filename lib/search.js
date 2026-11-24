/**
 * Public facade for dsh-session-lens' search engine.
 *
 * Keep this module thin: implementation lives in focused modules so the
 * indexer can be tested in isolation and the query layer can evolve without
 * creating a 800-line monolith.
 *
 * @module dsh-session-lens/search
 */

export * from './config.js'
export * from './session-parser.js'
export * from './indexer.js'
export * from './query.js'
