import { useState, type FormEvent } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { minimumLength, passwordError, safeAuthError, type LinkStatus } from '../lib/account'
import { supabase } from '../lib/supabase'
import { ThemePaletteSelector } from './layout/ThemePaletteSelector'
import { Turnstile } from './Turnstile'

const actions = {
  signin: 'Sign in',
  signup: 'Create account',
  forgot: 'Send reset link',
  resend: 'Resend confirmation email',
  recovery: 'Update password',
  verified: 'Open organizer',
  updated: 'Open organizer',
}
type Mode = keyof typeof actions
const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
const terms = import.meta.env.VITE_TERMS_URL
const privacy = import.meta.env.VITE_PRIVACY_URL
const linkStyle = 'text-sm font-medium underline underline-offset-4 hover:opacity-80'
const inputStyle = 'mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-base focus:outline-2 focus:outline-[var(--primary)]'

function PasswordField({ label, current, value, onChange }: {
  label: string
  current?: boolean
  value: string
  onChange: (value: string) => void
}) {
  const [visible, setVisible] = useState(false)
  const id = label.toLowerCase().replaceAll(' ', '-')
  return <div>
    <label className="text-sm font-medium" htmlFor={id}>{label}</label>
    <div className="relative">
      <input id={id} type={visible ? 'text' : 'password'} required
        autoComplete={current ? 'current-password' : 'new-password'}
        value={value} onChange={event => onChange(event.target.value)}
        className={inputStyle + ' pr-12'} />
      <button type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        className="absolute inset-y-0 right-0 px-3" onClick={() => setVisible(!visible)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="M3 3L21 21" />}
        </svg>
      </button>
    </div>
  </div>
}

export default function Login({ link, onContinue }: { link: LinkStatus; onContinue: () => void }) {
  const { user, signIn, signUp } = useAuth()
  const { theme, setTheme } = useTheme()
  const [mode, setMode] = useState<Mode>(link === 'recovery' && user ? 'recovery'
    : link === 'signup' && user ? 'verified' : 'signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(link === 'expired'
    ? 'This link has expired. Request a new link below.'
    : link === 'invalid' ? 'This link is invalid or has already been used.' : null)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [token, setToken] = useState<string>()
  const [challenge, setChallenge] = useState(0)
  const done = mode === 'verified' || mode === 'updated'
  const needsEmail = !done && mode !== 'recovery'
  const newPassword = mode === 'signup' || mode === 'recovery'
  const captcha = needsEmail && siteKey

  function clearFeedback() {
    setError(null)
    setNotice('')
  }

  function switchMode(next: Mode) {
    clearFeedback()
    setMode(next)
    setPassword('')
    setConfirmation('')
    setToken(undefined)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (loading || (captcha && !token)) return
    if (done) {
      onContinue()
      return
    }
    clearFeedback()
    if (newPassword) {
      const issue = passwordError(password, confirmation)
      if (issue) {
        setError(issue)
        return
      }
    }
    setLoading(true)
    try {
      const address = email.trim()
      if (mode === 'signup' || mode === 'signin') {
        const result = await (mode === 'signup' ? signUp : signIn)(address, password, token)
        if (result.error) setError(result.error)
        else if (result.session) onContinue()
        else {
          switchMode('resend')
          setNotice('Check your inbox for a confirmation link. If it hasn’t arrived, check your spam folder or request another email.')
        }
      } else if (mode === 'recovery') {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        switchMode('updated')
      } else {
        const redirectTo = window.location.origin + '/'
        const { error } = mode === 'forgot'
          ? await supabase.auth.resetPasswordForEmail(address, { redirectTo, captchaToken: token })
          : await supabase.auth.resend({ type: 'signup', email: address,
              options: { emailRedirectTo: redirectTo, captchaToken: token } })
        if (error) throw error
        setNotice(mode === 'forgot'
          ? 'If an account exists, check your inbox for a password reset link.'
          : 'If your email still needs confirmation, check your inbox for a new link.')
      }
    } catch (err) {
      setError(safeAuthError(err))
    } finally {
      setLoading(false)
      setToken(undefined)
      setChallenge(value => value + 1)
    }
  }

  return (
    <section className="w-full max-w-md py-4">
      <div className="mb-6 flex flex-wrap items-center justify-center gap-3 sm:justify-between">
        <a href="https://yapvibes.com/" className="flex items-center gap-2 font-semibold">
          <img src="/organizer.svg" width="32" height="32" alt="" />YapVibes
        </a>
        <ThemePaletteSelector theme={theme} onChange={setTheme} />
      </div>
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-lg sm:p-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--text-muted)]">Organizer</p>
        <h1 className="mb-5 text-2xl font-semibold tracking-tight">
          {mode === 'verified' ? 'Email confirmed' : mode === 'updated' ? 'Password updated'
            : mode === 'forgot' ? 'Reset your password' : mode === 'recovery' ? 'Choose a new password'
            : actions[mode]}
        </h1>
        {mode === 'recovery' && <p className="mb-4 break-words text-sm">Changing the password for {user?.email}</p>}
        <form onSubmit={handleSubmit} onChange={clearFeedback}>
          <fieldset disabled={loading} className="space-y-4">
            {needsEmail && <div>
              <label className="text-sm font-medium" htmlFor="email">Email address</label>
              <input id="email" autoComplete="email" type="email" value={email}
                onChange={event => setEmail(event.target.value)} required className={inputStyle} />
            </div>}
            {(mode === 'signin' || newPassword) && <PasswordField key={mode}
              label={mode === 'recovery' ? 'New password' : 'Password'} current={!newPassword}
              value={password} onChange={setPassword} />}
            {newPassword && <>
              <p className="text-sm text-[var(--text-muted)]">Use at least {minimumLength} characters.</p>
              <PasswordField label="Confirm password" value={confirmation} onChange={setConfirmation} />
            </>}
            {mode === 'signin' && <button type="button" className={linkStyle}
              onClick={() => switchMode('forgot')}>Forgot password?</button>}
            {captcha && <Turnstile key={mode + challenge} siteKey={siteKey} onToken={setToken} />}
            {mode === 'signin' && import.meta.env.VITE_PASSKEYS_ENABLED === 'true' &&
              <button type="button" className={linkStyle} disabled={loading || Boolean(captcha && !token)}
                onClick={async () => {
                  clearFeedback()
                  setLoading(true)
                  try {
                    const { error } = await supabase.auth.signInWithPasskey({ options: { captchaToken: token } })
                    if (error) throw error
                    onContinue()
                  } catch {
                    setError('Passkey sign-in failed. Try again or use your password.')
                  } finally {
                    setLoading(false)
                    setToken(undefined)
                    setChallenge(value => value + 1)
                  }
                }}>Sign in with a passkey</button>}
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
            {notice && <p role="status" className="text-sm text-green-800 dark:text-green-300">{notice}</p>}
            <button type="submit" disabled={loading || Boolean(captcha && !token)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-3 py-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 dark:bg-emerald-200 dark:text-emerald-950 dark:hover:bg-emerald-100">
              {loading && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
              {loading ? 'Please wait…' : actions[mode]}
            </button>
          </fieldset>
        </form>
        {!done && <div className="mt-5 flex flex-col items-center gap-3">
          {mode === 'recovery' ? <button disabled={loading} className={linkStyle} onClick={async () => {
            setLoading(true)
            try {
              const { error } = await supabase.auth.signOut({ scope: 'local' })
              if (error) throw error
              onContinue()
            } catch (err) {
              setError(safeAuthError(err))
            } finally {
              setLoading(false)
            }
          }}>Cancel and sign out</button> : <>
            <button disabled={loading} className={linkStyle}
              onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}>
              {mode === 'signin' ? 'Create an account' : 'Back to sign in'}
            </button>
            {(mode === 'signin' || mode === 'signup') && <button disabled={loading}
              className={linkStyle} onClick={() => switchMode('resend')}>Resend confirmation email</button>}
            {user && <button disabled={loading} className={linkStyle} onClick={onContinue}>Return to organizer</button>}
          </>}
        </div>}
      </div>
      <nav className="mt-6 flex flex-wrap justify-center gap-4 text-sm">
        <a href="https://yapvibes.com/" className={linkStyle}>Back to YapVibes</a>
        {terms && <a href={terms} className={linkStyle}>Terms of Service</a>}
        {privacy && <a href={privacy} className={linkStyle}>Privacy Policy</a>}
      </nav>
    </section>
  )
}
