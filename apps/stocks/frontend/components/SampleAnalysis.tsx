'use client';

import { useEffect, useRef, useState } from 'react';
import { workspaceRequest } from '@/lib/memberRequest';

import { redirectToProvider } from '@/lib/aiRedirect';

type Props = {
  userId: string;
  dirty: boolean;
  symbol: string;
  loadHistory: () => Promise<{ symbol: string; prices: { close: number; date: string }[] }>;
};

export default function SampleAnalysis(props: Props) {
  const { userId, dirty } = props;
  const panel = useRef<HTMLDetailsElement>(null);
  const [linked, setLinked] = useState(false);
  const [pending, setPending] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    let active = true;
    async function check() {
      const callback = sessionStorage.getItem('stocks-ai-result');
      sessionStorage.removeItem('stocks-ai-result');
      if (callback) {
        setOpened(true);
        panel.current?.scrollIntoView({ block: 'start' });
      }
      try {
        const result = callback ? JSON.parse(callback) : null;
        if (result && (!result.code || result.userId !== userId)) throw new Error();
        const status = result
          ? await workspaceRequest(userId, { code: result.code, state: result.state }, 'ai/finish', 'POST')
          : await workspaceRequest(userId, undefined, 'ai');
        if (active) {
          setEnabled(status.enabled !== false);
          setLinked(status.connected);
        }
      } catch {
        if (active) setError('Unable to confirm your connection. Reload or try connecting again.');
      } finally {
        if (active) setPending(false);
      }
    }
    const timer = window.setTimeout(check, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [userId]);

  async function toggleConnection() {
    setPending(true);
    setError('');
    try {
      if (linked) {
        await workspaceRequest(userId, undefined, 'ai', 'DELETE');
        setLinked(false);
      } else {
        const { state, url } = await workspaceRequest(userId, undefined, 'ai/start', 'POST');
        if (new URL(url).origin !== 'https://openrouter.ai') throw new Error();
        sessionStorage.setItem('stocks-ai-start', JSON.stringify({ state, userId }));
        redirectToProvider(url);
      }
    } catch {
      setError('Connection change failed. Reload to check your status.');
    } finally {
      setPending(false);
    }
  }

  if (!enabled) return null;
  return <details ref={panel} open={opened} onToggle={event => setOpened(event.currentTarget.open)}>
    <summary>AI price analysis · {linked ? 'Connected' : 'OpenRouter'}</summary>
    <p>GPT-4.1 mini uses your OpenRouter credits. Each analysis shares only the ticker and seven closing prices with OpenRouter and its model provider.</p>
    {!linked && <>
      <ol>
        <li>Save your workspace, then choose <strong>Connect OpenRouter</strong>.</li>
        <li>Sign in or create an account on OpenRouter. You can use a different email from ChatGPT. Billing is separate.</li>
        <li>Review the suggested $5 spending limit, adjust it if needed and approve access. YapVibes stores the connection key encrypted on the server.</li>
        <li>When you return, look for <strong>Connected</strong>. Check your ticker before running an analysis.</li>
      </ol>
      <p>No download or manual API key is needed.</p>
    </>}
    {linked && <p>Check your <a href="https://openrouter.ai/credits" target="_blank" rel="noreferrer">OpenRouter credits ↗</a>, enter seven daily closes for {props.symbol} from oldest to newest, then choose <strong>Use credits to analyze {props.symbol}</strong>. Allow 30 seconds between requests.</p>}
    {dirty && !linked && <p>Save your workspace before connecting.</p>}
    <button disabled={pending || (!linked && dirty)} onClick={toggleConnection}>
      {pending ? 'Checking…' : linked ? 'Disconnect' : 'Connect OpenRouter'}
    </button>
    <p>Disconnect removes the saved key from YapVibes. You can also revoke it in <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">OpenRouter settings ↗</a>.</p>
    {error && <p role="alert">{error}</p>}
    {linked && <Prices key={props.symbol} {...props} />}
  </details>;
}

function Prices({ symbol, loadHistory, userId }: Props) {
  const [raw, setRaw] = useState('');
  const [source, setSource] = useState('');
  const closes = raw.trim().split(/[,\s]+/).map(Number);
  const valid = closes.length === 7 && closes.every(n => Number.isFinite(n) && n > 0 && n < 1000000);

  async function importPrices() {
    setPending(true);
    setError('');
    setAnswer('');
    try {
      const result = await loadHistory();
      if (result.symbol !== symbol || result.prices.length !== 7) throw new Error();
      setRaw(result.prices.map(row => row.close).join(', '));
      setSource('Finnhub · ' + result.prices[0].date + ' to ' + result.prices[6].date);
    } catch {
      setError('Finnhub history unavailable. Enter your own closing prices instead.');
    } finally {
      setPending(false);
    }
  }

  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function analyze() {
    setPending(true);
    setError('');
    setAnswer('');
    try {
      const result = await workspaceRequest(userId, { symbol, closes }, 'ai/analyze', 'POST');
      setAnswer(result.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis unavailable. Check your OpenRouter credits.');
    } finally {
      setPending(false);
    }
  }

  return <>
    {process.env.NEXT_PUBLIC_MEMBER_FINNHUB_ENABLED === 'true' &&
      <button disabled={pending} onClick={importPrices}>Load seven closes from Finnhub</button>}
    <label htmlFor="closing-prices">Seven daily closing prices, oldest first</label>
    <input id="closing-prices" disabled={pending} placeholder="Comma-separated USD prices from your own data"
      value={raw} onChange={event => { setRaw(event.target.value); setSource(''); setAnswer(''); setError(''); }} />
    {source && <p>{source}</p>}
    {raw && !valid && <p>Enter exactly seven positive prices.</p>}
    <button className="sample-primary" disabled={pending || !valid} onClick={analyze}>
      {pending ? 'Working…' : 'Use credits to analyze ' + symbol}
    </button>
    {error && <p role="alert">{error}</p>}
    {answer && <p role="status">{answer}</p>}
  </>;
}
