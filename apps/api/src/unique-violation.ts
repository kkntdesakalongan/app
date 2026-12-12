import { isZodError, validationError, zodErrorIssues } from '@southneuhof/sprindle'
import { sprindleOnError } from '@southneuhof/sprindle/hono'
import type { Context } from 'hono'

export function isUniqueViolation(error: unknown): boolean {
  return findUniqueViolation(error) !== undefined
}

function findUniqueViolation(error: unknown): { constraint?: string } | undefined {
  for (let current: unknown = error; current instanceof Error; current = (current as { cause?: unknown }).cause) {
    if ((current as { code?: unknown }).code === '23505') return current as { constraint?: string }
  }
  return undefined
}

function uniqueMessage(violation: { constraint?: string }): string {
  const constraint = violation.constraint ?? ''
  const stripped = constraint.replace(/_(?:unique|key)$/, '')
  const column = stripped.split('_').pop()
  return column ? `${column.replace(/_/g, ' ')} must be unique.` : 'The value already exists.'
}

export async function onError(error: Error, c: Context) {
  const violation = findUniqueViolation(error)
  if (violation) return sprindleOnError(validationError(uniqueMessage(violation)), c)
  return sprindleOnError(isZodError(error) ? validationError(zodErrorIssues(error)) : error, c)
}
