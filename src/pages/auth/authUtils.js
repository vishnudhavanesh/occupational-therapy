const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_ALLOWED_REGEX = /^[+\d()\s.-]{7,20}$/

export function isValidEmail(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed || trimmed.length > 254 || trimmed.includes('..')) {
    return false
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return false
  }
  const [, domain = ''] = trimmed.split('@')
  if (
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.startsWith('-') ||
    domain.endsWith('-')
  ) {
    return false
  }
  return true
}

export function isValidPhone(value) {
  const trimmed = String(value ?? '').trim()
  if (!PHONE_ALLOWED_REGEX.test(trimmed)) {
    return false
  }
  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15
}

export function validatePassword(
  password,
  { minLength = 8, maxLength = 72, requiredMessage = 'Password is required.' } = {}
) {
  if (!password) {
    return requiredMessage
  }
  if (!password.trim()) {
    return 'Password cannot consist only of spaces.'
  }
  if (password.length < minLength) {
    return `Password must be at least ${minLength} characters.`
  }
  if (password.length > maxLength) {
    return `Password must be ${maxLength} characters or fewer.`
  }
  return ''
}

export function formatAuthError(err, fallbackMessage = 'Authentication request failed. Please try again.') {
  const message = err?.message || ''
  if (/invalid login credentials/i.test(message)) {
    return 'Invalid email or password. Please check your credentials and try again.'
  }
  if (/email not confirmed/i.test(message)) {
    return 'Your email address is not confirmed yet. Please check your inbox for the verification link.'
  }
  if (/user already registered|already been registered|already exists/i.test(message)) {
    return 'An account with this email may already exist. Try signing in or resetting your password.'
  }
  if (/same_password|new password should be different/i.test(message)) {
    return 'Your new password must be different from your current password.'
  }
  if (/weak_password|password should be at least/i.test(message)) {
    return 'Please choose a stronger password of at least 8 characters.'
  }
  if (
    /too many requests|rate limit|over_email_send_rate_limit|for security purposes, you can only request this after/i.test(
      message
    )
  ) {
    return 'Too many requests in a short period. Please wait a moment and try again.'
  }
  if (/invalid email|unable to validate email/i.test(message)) {
    return 'Please enter a valid email address.'
  }
  return message || fallbackMessage
}

export function validateExperienceYears(rawValue) {
  const trimmed = String(rawValue ?? '').trim()
  if (!trimmed) {
    return 'Years of experience is required.'
  }
  if (!/^\d+$/.test(trimmed)) {
    return 'Enter a whole number between 0 and 70.'
  }
  const years = Number(trimmed)
  if (!Number.isInteger(years) || years < 0 || years > 70) {
    return 'Enter a whole number between 0 and 70.'
  }
  return ''
}

export function validateDateOfBirth(rawValue) {
  const trimmed = String(rawValue ?? '').trim()
  if (!trimmed) {
    return 'Date of birth is required.'
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return 'Enter a valid past date of birth.'
  }

  const [year, month, day] = trimmed.split('-').map(Number)
  const parsed = new Date(year, month - 1, day)
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return 'Enter a valid past date of birth.'
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (year < 1900 || parsed >= today) {
    return 'Enter a valid past date of birth.'
  }
  return ''
}

export function parseAuthUrlFeedback(location) {
  const rawHash = location?.hash?.startsWith('#')
    ? location.hash.slice(1)
    : location?.hash || ''
  const hashParams = new URLSearchParams(rawHash)
  const searchParams = new URLSearchParams(location?.search || '')

  const rawErrorDesc =
    hashParams.get('error_description') || searchParams.get('error_description') || ''
  const errorCode =
    hashParams.get('error_code') ||
    searchParams.get('error_code') ||
    hashParams.get('error') ||
    searchParams.get('error') ||
    ''
  const type = hashParams.get('type') || searchParams.get('type') || ''

  const decodedDescription = rawErrorDesc ? rawErrorDesc.replace(/\+/g, ' ').trim() : ''
  let errorMessage = decodedDescription

  if (!errorMessage && errorCode) {
    if (errorCode === 'otp_expired') {
      errorMessage = 'Your verification or recovery link has expired. Please request a new one.'
    } else if (errorCode === 'access_denied') {
      errorMessage = 'Access was denied or the link is no longer valid. Please try again.'
    } else {
      errorMessage = errorCode.replace(/_/g, ' ')
    }
  }

  return {
    errorMessage,
    errorCode,
    type,
  }
}
