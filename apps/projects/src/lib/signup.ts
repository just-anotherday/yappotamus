import type { SupabaseClient } from '@supabase/supabase-js'

export async function signUpWithEmail(
  auth: Pick<SupabaseClient['auth'], 'signUp'>,
  email: string,
  password: string,
  origin: string,
  captchaToken?: string,
) {
  const { data, error } = await auth.signUp({
    email,
    password,
    options: { emailRedirectTo: new URL('/', origin).href, captchaToken },
  })

  // With confirmations enabled, Supabase can mask a duplicate as a user
  // without identities. A missing session alone is normal for a new user.
  const duplicate = error?.code === 'user_already_exists'
    || error?.code === 'email_exists'
    || /already registered/i.test(error?.message ?? '')
    || (!error && !data.session && data.user?.identities?.length === 0)

  // Keep confirmation-only responses identical, including masked duplicates.
  if (duplicate || (!error && !data.session)) {
    return { data: { user: null, session: null }, error: null }
  }
  return { data, error }
}
