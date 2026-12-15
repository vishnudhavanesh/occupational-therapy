/**
 * Shared formatting and safe URL utilities for RehabCare UI components.
 */

function parseDateValue(dateInput) {
  if (!dateInput) return null
  if (dateInput instanceof Date) {
    return Number.isNaN(dateInput.getTime()) ? null : dateInput
  }
  if (typeof dateInput !== 'string') return null

  const trimmed = dateInput.trim()
  if (!trimmed) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map(Number)
    const localDate = new Date(year, month - 1, day)
    if (
      Number.isNaN(localDate.getTime()) ||
      localDate.getFullYear() !== year ||
      localDate.getMonth() !== month - 1 ||
      localDate.getDate() !== day
    ) {
      return null
    }
    return localDate
  }

  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function formatDate(dateStr, fallback = 'Date unavailable') {
  const date = parseDateValue(dateStr)
  if (!date) return fallback
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function formatDateTime(
  dateStr,
  fallback = 'Date unavailable',
  { includeWeekday = false, includeYear = true } = {}
) {
  const date = parseDateValue(dateStr)
  if (!date) return fallback

  const options = {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }
  if (includeWeekday) options.weekday = 'short'
  if (includeYear) options.year = 'numeric'

  return new Intl.DateTimeFormat(undefined, options).format(date)
}

export function formatDifficulty(value, fallback = 'Beginner') {
  if (!value || typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

export function isSafeHttpUrl(url) {
  if (!url || typeof url !== 'string') return false
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}
