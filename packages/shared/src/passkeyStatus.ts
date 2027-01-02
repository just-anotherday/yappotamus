import type { SupabaseClient } from '@supabase/supabase-js'

export async function readPasskeyStatus(auth: SupabaseClient['auth']) {
  try {
    const { data, error } = await auth.passkey.list()
    if (error || !Array.isArray(data)) return null
    return data.length
  } catch {
    return null
  }
}

export function passkeyLabel(count: number | null | undefined) {
  if (count === undefined) return 'Checking passkeys…'
  if (count === null) return 'Passkey status unavailable'
  if (count === 0) return 'No passkeys registered'
  return count === 1 ? '1 passkey registered' : count + ' passkeys registered'
}
