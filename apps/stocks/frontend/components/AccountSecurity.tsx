'use client';

import { passkeyLabel, readPasskeyStatus } from '../../../../packages/shared/src/passkeyStatus';
import { useEffect, useState } from 'react';
import { getSupabaseAuth } from '@/lib/supabaseAuth';
import { enrollAuthenticator } from '@/lib/authenticator';

type Authenticator = { id: string; friendly_name?: string; qr?: string };

export default function AccountSecurity({ required, email, onClose }: {
  email?: string;
  required: boolean;
  onClose: () => void;
}) {
  const [factor, setFactor] = useState<Authenticator>();
  const [verified, setVerified] = useState<Authenticator[] | null>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const auth = getSupabaseAuth().auth;

  useEffect(() => {
    let active = true;
    void auth.mfa.listFactors().then(({ data, error }) => {
      if (error) throw error;
      if (!active) return;
      setVerified(data.totp);
      if (required) setFactor(data.totp[0]);
    }).catch(() => {
      if (active) setVerified(null);
    });
    return () => { active = false; };
  }, [auth, required]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      const reason = error && typeof error === 'object' && 'code' in error ? error.code : null;
      if (reason === 'too_many_enrolled_mfa_factors') setMessage('Your account has reached its authenticator limit.');
      else if (reason === 'mfa_verification_failed') setMessage('Check the selected authenticator and enter a fresh six-digit code.');
      else if (reason === 'insufficient_aal') setMessage('Verify your existing authenticator before adding another.');
      else setMessage('Unable to complete the security check. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!factor) return;
    const { error } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setCode('');
    if (error) throw error;
    // Revalidate the elevated session through the backend before mounting the workspace.
    window.location.reload();
  }

  return <main className="mx-auto my-16 max-w-md space-y-5 rounded-xl border p-6">
    <h1 className="text-xl font-semibold">{required ? 'Verify your sign-in' : 'Account security'}</h1>
    {!required && email && <p className="break-all text-sm">Signed in as <strong>{email}</strong></p>}
    <fieldset disabled={busy} className="space-y-4">
      {!factor && <>
        <p role="status" className="font-semibold">
          {verified === undefined ? 'Checking authenticator status…' :
            verified === null ? 'Unable to check authenticator status.' :
            verified.length > 1 ? verified.length + ' authenticators enabled' :
            verified.length ? 'Authenticator enabled' : 'No verified authenticator'}
        </p>
        {(verified === null || (required && verified?.length === 0)) &&
          <button type="button" className="underline" onClick={() => window.location.reload()}>Retry authenticator check</button>}
        {!required && verified && <>
          {verified.length > 0 && <button type="button" className="underline"
            onClick={() => setFactor(verified[0])}>Verify existing authenticator</button>}
          <p>Use a six-digit code from an authenticator app. Adding a new authenticator may sign you out on other devices.</p>
          <button type="button" className="login-submit" onClick={() => run(async () => {
            setFactor(await enrollAuthenticator(auth.mfa, required));
          })}>
            {verified.length ? 'Add another authenticator' : 'Set up authenticator'}
          </button>
        </>}
        {!required && process.env.NEXT_PUBLIC_PASSKEYS_ENABLED === 'true' &&
          <PasskeySettings run={run} />}
      </>}
      {factor && <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!busy) void run(verify);
      }}>
        {!factor.qr && <>
          <p>Open your authenticator app and find YapVibes Stocks. Enter the six-digit code that changes periodically.</p>
          <details className="text-sm">
            <summary className="cursor-pointer underline">Only seeing a passkey?</summary>
            <p>A passkey uses your device’s unlock prompt. It does not generate a code. Look for the Stocks entry on the device where you scanned the setup QR code. If you’re still signed in elsewhere, keep that session open and go to Security to add another authenticator.</p>
          </details>
        </>}
        {!factor.qr && verified && verified.length > 1 && <label>Authenticator
          <select className="block w-full rounded border p-2 bg-[var(--card-bg)]" value={factor.id}
            onChange={event => {
              setFactor(verified.find(item => item.id === event.target.value));
              setCode('');
              setMessage('');
            }}>
            {verified.map((item, index) => <option key={item.id} value={item.id}>
              {item.friendly_name || 'Authenticator ' + (index + 1)}
            </option>)}
          </select>
        </label>}
        {factor.qr && <>
          <p>Scan this private QR code for {factor.friendly_name}. Enter the code from the new entry to finish setup.</p>
          {/* Render the local data URI directly. Never send the enrollment secret to an image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={factor.qr} width={220} height={220} alt="Authenticator setup QR code" />
        </>}
        <label>Six-digit authenticator code
          <input className="block w-full rounded border p-2" required inputMode="numeric"
            autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
            value={code} onChange={event => setCode(event.target.value)} />
        </label>
        <button className="login-submit" type="submit">Verify</button>
      </form>}
      {message && <p role="status">{message}</p>}
      <button className="block underline" onClick={() => run(async () => {
        if (factor?.qr) await auth.mfa.unenroll({ factorId: factor.id });
        onClose();
      })}>{required ? 'Sign out' : 'Back to workspace'}</button>
    </fieldset>
  </main>;
}

function PasskeySettings({ run }: { run: (action: () => Promise<void>) => Promise<void> }) {
  const auth = getSupabaseAuth().auth
  const [count, setCount] = useState<number | null>()
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    void readPasskeyStatus(auth).then(value => {
      if (active) setCount(value)
    })
    return () => { active = false }
  }, [auth])

  async function update() {
    setNotice('')
    if (count === null) {
      setCount(await readPasskeyStatus(auth))
      return
    }
    try {
      const { error } = await auth.registerPasskey()
      if (error) throw error
    } catch {
      // A failed response can still follow a successful save. Check before suggesting another attempt.
      const current = await readPasskeyStatus(auth)
      setCount(current)
      if (current === null) setNotice('Check your connection and retry the status check before adding another passkey.')
      else if (count !== undefined && current <= count) setNotice('No new passkey confirmed for this account. Check your connection and try again. You can choose another device or password manager.')
      return
    }
    setCount(await readPasskeyStatus(auth))
  }

  return <section className="space-y-2 border-t pt-4">
    <p role="status" className="font-semibold">{passkeyLabel(count)}</p>
    <p className="text-sm">A passkey lets you sign in using your device’s fingerprint, face recognition or PIN. Your six-digit authenticator stays enabled separately.</p>
    {notice && <p role="alert" className="text-sm">{notice}</p>}
    <button type="button" className="underline" disabled={count === undefined}
      onClick={() => run(update)}>
      {count === null ? 'Retry status check' : count ? 'Add another passkey' : 'Add a passkey'}
    </button>
  </section>
}
