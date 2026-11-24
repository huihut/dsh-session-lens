/** Shared request-parameter parsing for HTTP routes and the model tool. */

import { ROLES } from './config.js'

export function intParam(value, fallback, min, max) {
  const n = Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function normalizeArchived(value) {
  return value === 'exclude' || value === 'only' ? value : 'all'
}

export function parseRoles(value) {
  if (Array.isArray(value)) return value.filter((role) => typeof role === 'string' && ROLES.includes(role))
  if (typeof value === 'string' && value.trim() !== '') {
    return value.split(',').map((part) => part.trim()).filter((role) => ROLES.includes(role))
  }
  return []
}
