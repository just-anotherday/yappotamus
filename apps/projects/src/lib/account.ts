export type LinkStatus = 'signup' | 'recovery' | 'invalid' | 'expired' | null

// Only accept a callback if the SDK established the session from this link.
// A failed link can leave a previous session in storage.
export function readAuthLink(hash: string, sessionToken?: string): LinkStatus {
  const params = new URLSearchParams(hash.slice(1))
  if (params.get('error_code') === 'otp_expired') return 'expired'
  if (params.has('error') || params.has('error_code')) return 'invalid'
  const type = params.get('type')
  if (type !== 'signup' && type !== 'recovery') return null
  return sessionToken && params.get('access_token') === sessionToken ? type : 'invalid'
}

export const minimumLength = 8

export function passwordError(password: string, confirmation: string) {
  if (password.length < minimumLength) return `Use at least ${minimumLength} characters.`
  if (password !== confirmation) return 'Passwords do not match.'
  return null
}

export function safeAuthError(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : ''
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit'
    || message.includes('rate limit') || message.includes('only request this after')) {
    return 'Too many attempts. Please wait a few minutes before trying again.'
  }
  if (code === 'captcha_failed') return 'Security check failed. Please try again.'
  if (code === 'same_password') return 'Choose a password different from your current one.'
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return 'The email or password is incorrect.'
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return 'Confirm your email address before signing in.'
  }
  if (message.includes('network') || message.includes('fetch')) {
    return 'Authentication is temporarily unavailable. Check your connection.'
  }
  if (code === 'weak_password' || message.includes('password')) {
    return 'Choose a stronger password with a mix of letters, numbers and symbols.'
  }
  if (code === 'email_address_invalid' || message.includes('invalid email')) {
    return 'Enter a valid email address.'
  }
  return 'The authentication request could not be completed. Please try again.'
}
