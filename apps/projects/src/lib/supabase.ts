import { createClient } from '@supabase/supabase-js'
import { readAuthLink } from './account'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Capture the implicit callback before Supabase consumes the URL fragment.
let callbackHash = window.location.hash
export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export const initialLink = (async () => {
  if (!readAuthLink(callbackHash)) return null
  try {
    const { data } = await supabase.auth.getSession()
    const status = readAuthLink(callbackHash, data.session?.access_token)
    return { status, userId: data.session?.user.id }
  } catch {
    return { status: 'invalid' as const, userId: undefined }
  } finally {
    if (window.location.hash === callbackHash) {
      history.replaceState(history.state, '', location.pathname + location.search)
    }
    callbackHash = ''
  }
})()
