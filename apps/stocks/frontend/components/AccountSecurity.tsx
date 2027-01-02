'use client';

import { passkeyLabel, readPasskeyStatus } from '../../../../packages/shared/src/passkeyStatus';
import { useEffect, useState } from 'react';
import { getSupabaseAuth } from '@/lib/supabaseAuth';

export default function AccountSecurity({ required, email, onClose }: {
  email?: string;
  required: boolean;
  onClose: () => void;
}) {
  const [factor, setFactor] = useState<{ id: string; qr?: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const auth = getSupabaseAuth().auth;
  const [status, setStatus] = useState('Checking authenticator status…');

  useEffect(() => {
    let active = true;
    void auth.mfa.listFactors().then(({ data, error }) => {
      if (error) throw error;
      if (active && required && data.totp.length) setFactor({ id: data.totp[0].id });
      if (active) setStatus(data.totp.length ? 'Authenticator enabled' : 'No verified authenticator');
    }).catch(() => {
      if (active) setStatus('Unable to check authenticator status.');
    });
    return () => { active = false; };
  }, [auth, required]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch {
      setMessage('Unable to complete the security check. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    const { data, error } = await auth.mfa.listFactors();
    if (error) throw error;
    if (data.totp.length) {
      setFactor({ id: data.totp[0].id });
      return;
    }
    if (required || data.all.some(f => f.status === 'verified')) {
      setMessage('No verified authenticator app found. Contact the workspace owner for help.');
      return;
    }
    const enrollment = await auth.mfa.enroll({ factorType: 'totp', issuer: 'YapVibes Stocks' });
    if (enrollment.error) throw enrollment.error;
    setFactor({ id: enrollment.data.id, qr: enrollment.data.totp.qr_code });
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
        <p role="status" className="font-semibold">{status}</p>
        <p>Use an authenticator app to protect your workspace. Keep a secure backup of your authenticator.</p>
        <button className="login-submit" onClick={() => run(start)}>
          {required ? 'Use authenticator' : 'Set up or verify authenticator'}
        </button>
        {!required && process.env.NEXT_PUBLIC_PASSKEYS_ENABLED === 'true' &&
          <PasskeySettings run={run} />}
      </>}
      {factor && <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!busy) void run(verify);
      }}>
        {factor.qr && <>
          <p>Scan this code in your authenticator app. Keep it private.</p>
          {/* Render the local data URI directly. Never send the enrollment secret to an image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={factor.qr} width={220} height={220} alt="Authenticator setup QR code" />
        </>}
        <label>Six-digit code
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
    {notice && <p role="alert" className="text-sm">{notice}</p>}
    <button type="button" className="underline" disabled={count === undefined}
      onClick={() => run(update)}>
      {count === null ? 'Retry status check' : count ? 'Add another passkey' : 'Add a passkey'}
    </button>
  </section>
}
