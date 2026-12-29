'use client';

import { useEffect, useState } from 'react';
import MarketPanel from '@/components/MarketPanel';
import AppHeader from '@/components/AppHeader';
import AppIcon from '@/components/ui/AppIcon';
import Footer from '@/components/Footer';
import { articleLink } from '@/lib/articleEvidence';
import './demo.css';

type Report = {
  ticker: string; model: string; date: string; sentiment: string; confidence: number;
  version: string; supplied: number; summary: string; news: string[]; bull: string[]; bear: string[];
  sources: { title: string; url: string | null }[];
};
type Snapshot = { reports: Report[]; prompts: Record<string, string>; fictional?: boolean };
const date = (value: string) => new Date(value).toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

function Briefing({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const end = text.indexOf('. ', 300);
  if (end < 0 || end > text.length - 90) return <p>{text}</p>;
  return <p>
    {expanded ? text : text.slice(0, end + 1)}{' '}
    <button className="text-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Show less' : 'Read full summary'}
    </button>
  </p>;
}

function Findings({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return <section className="desk-findings">
    <h3>{title}</h3>
    <ul>{items.map((text, i) => <li key={i}>{text}</li>)}</ul>
  </section>;
}

function Sources({ report }: { report: Report }) {
  if (!report.sources.length) return null;
  return <details className="desk-sources">
    <summary>Cited headlines ({report.sources.length})</summary>
    <p>Article numbers in the analysis refer to the original input set of {report.supplied} articles.</p>
    {report.sources.map(({ title, url }, i) => {
      const link = articleLink(url);
      return link ? <a key={i} href={link.href} target="_blank" rel="noreferrer">{title} ↗</a> :
        <span key={i}>{title}</span>;
    })}
  </details>;
}

function Research({ report, prompts }: { report: Report; prompts: Snapshot['prompts'] }) {
  return <article className="surface desk-report">
    <div className="desk-line">
      <h2>{report.ticker} research</h2>
      <span className="desk-label">{report.sentiment}</span>
    </div>
    <p className="desk-meta">{date(report.date)} · {report.model} · Prompt v{report.version}</p>
    <details className="desk-prompt" open>
      <summary>Inside the prompt</summary>
      <p>Excerpts from the v{report.version} research template</p>
      <blockquote>{prompts[report.version]}</blockquote>
      {report.version === '3.0' && prompts.review && <>
        <h3>Evidence review prompt</h3>
        <blockquote>{prompts.review}</blockquote>
      </>}
    </details>
    <h3>Generated report</h3>
    <p>{report.summary}</p>
    <p className="desk-meta">Model confidence {report.confidence}/100 · {report.supplied} articles supplied · {report.sources.length} cited</p>
    <Findings title="News summary" items={report.news} />
    <div className="desk-cases">
      <Findings title="Bull case" items={report.bull} />
      <Findings title="Bear case" items={report.bear} />
    </div>
    <Sources report={report} />
  </article>;
}

export default function ResearchDemo() {
  const [data, setData] = useState<Snapshot>();
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState('/');
  const [ticker, setTicker] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/demo', { credentials: 'omit', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const snapshot: Snapshot = await response.json();
        if (!snapshot.reports.length) throw new Error();
        setData(snapshot);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  const reports = data?.reports ?? [];
  const current = reports.find(r => r.ticker === ticker) ?? reports[0];
  const overview = page === '/';
  const research = page === '/analysis/reports';
  const filtered = reports.filter(r => r.ticker.includes(query.trim().toUpperCase()));
  const stories = reports.filter(r => r.news.length && (!ticker || r.ticker === ticker));
  const stats = [
    { label: 'Watchlist tickers', value: reports.length, icon: 'dashboard' },
    { label: 'News highlights', value: reports.reduce((n, r) => n + r.news.length, 0), icon: 'news' },
    { label: 'Citations', value: reports.reduce((n, r) => n + r.sources.length, 0), icon: 'reports' },
  ] as const;

  function navigate(path: string, selected = '') {
    setTicker(selected);
    setPage(path);
    setQuery('');
    window.scrollTo(0, 0);
  }

  return <>
    <AppHeader demo={{ active: page, select: path => navigate(path, path === '/news' ? '' : ticker) }} />
    <main className="workspace-main workspace-page desk" id="main-content">
      {!data || !current ? <p role="status">{failed ? 'The snapshot is unavailable. Please reload or exit the demo.' : 'Loading the research desk…'}</p> : <>
        <section className="page-heading overview-heading">
          <div>
            <p className="eyebrow"><span className="accent-line" />Read-only demo · {data.fictional ? 'Fictional examples' : 'Saved research'}</p>
            <h1>{overview ? 'Inside my research desk.' : research ? 'From prompt to report.' : 'Market news.'}</h1>
            <p>{overview ? 'Pick a ticker to explore the news, prompts and analysis behind my watchlist.' :
              research ? 'See what the model was asked to do and how it weighed the evidence.' :
              'Read the AI summaries and expand the cited headlines to check the sources.'}</p>
          </div>
          {!overview && <label>Filter by ticker
            <select value={research ? current.ticker : ticker} onChange={e => setTicker(e.target.value)}>
              {!research && <option value="">All tickers</option>}
              {reports.map(r => <option key={r.ticker}>{r.ticker}</option>)}
            </select>
          </label>}
        </section>
        <MarketPanel archive symbol={data.fictional || (!overview && !research && !ticker) ? undefined : current.ticker} />
        {overview ? <>
          <div className="surface overview-summary">{stats.map(stat =>
            <div key={stat.label} className="overview-stat">
              <div><p className="overview-stat-label">{stat.label}</p><p className="overview-stat-value">{stat.value}</p></div>
              <span className="stat-icon"><AppIcon name={stat.icon} /></span>
            </div>)}
          </div>
          <div className="desk-grid">
            <section className="surface desk-list">
              <h2>Watchlist</h2>
              <input type="search" placeholder="Find a ticker" aria-label="Find a ticker" value={query} onChange={e => setQuery(e.target.value)} />
              <div className="desk-scroll">
                {filtered.length === 0 && <p>No matching tickers.</p>}
                {filtered.map(r => <button className="desk-line" key={r.ticker} aria-pressed={current === r}
                  onClick={() => setTicker(r.ticker)}>
                  <strong>{r.ticker}</strong><span>{r.sentiment}</span><AppIcon name="arrow" width={15} />
                </button>)}
              </div>
            </section>
            <article className="surface desk-report" key={current.ticker}>
              <div className="desk-line">
                <h2>{current.ticker} briefing</h2>
                <button className="button-secondary" onClick={() => navigate('/analysis/reports', current.ticker)}>View prompt &amp; report <AppIcon name="arrow" width={16} /></button>
              </div>
              <p className="desk-meta">{date(current.date)} · {current.model} · Prompt v{current.version}</p>
              <h3>AI summary</h3>
              <Briefing text={current.summary} />
              <Findings title="News highlights" items={current.news.slice(0, 2)} />
              <button className="text-link" onClick={() => navigate('/news', current.ticker)}>Explore {current.ticker} news <AppIcon name="arrow" width={15} /></button>
              <Sources report={current} />
            </article>
          </div>
        </> : research ? <Research key={current.ticker} report={current} prompts={data.prompts} /> :
          <div className="desk-news">{!stories.length && <p>No news highlights for this ticker.</p>}
            {stories.map(r => <article key={r.ticker} className="surface desk-report">
              <div className="desk-line"><h2>{r.ticker}</h2><button className="text-link" onClick={() => navigate('/analysis/reports', r.ticker)}>View report ↗</button></div>
              <p className="desk-meta">{date(r.date)} · {r.supplied} articles supplied</p>
              <Findings title="AI news summary" items={r.news} />
              <Sources report={r} />
            </article>)}
          </div>}
        <p className="desk-meta">Archived AI output can contain errors. Confidence reflects the model’s own assessment. No live data or trades.</p>
      </>}
    </main>
    <Footer />
  </>;
}
