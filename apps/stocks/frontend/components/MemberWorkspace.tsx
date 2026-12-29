'use client';

import './sample-market.css';
import { useEffect, useRef, useState } from 'react';
import { workspaceRequest } from '@/lib/memberRequest';
import AppHeader from './AppHeader';
import AppIcon from './ui/AppIcon';
import DeskOverview from './DeskOverview';
import Footer from './Footer';
import MarketPanel from './MarketPanel';
import SampleAnalysis from './SampleAnalysis';
import MarketWidget from './MarketWidget';

import { stocks } from '@/lib/marketSymbols';

type Portfolio = { version: number; watchlist: string[]; notes: Record<string, string> };

export default function MemberWorkspace({ userId }: { userId: string }) {
  const [portfolio, setPortfolio] = useState<Portfolio>({
    version: 0, watchlist: ['AAPL', 'MSFT', 'NVDA'], notes: {},
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(stocks[0]);
  const [query, setQuery] = useState('');
  const { symbol, name, exchange } = selected;

  useEffect(() => {
    let active = true;
    workspaceRequest(userId).then(result => {
      if (!active) return;
      setPortfolio(result);
      setSelected(stocks.find(stock => stock.symbol === result.watchlist[0]) ?? stocks[0]);
      setLoading(false);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [userId]);

  function update(changes: Partial<Portfolio>) {
    setPortfolio({ ...portfolio, ...changes });
    setDirty(true);
  }

  async function save() {
    if (saving) return;
    if (Object.keys(portfolio.notes).length > 20) {
      setError('You can keep notes on 20 tickers. Clear one note before saving another.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const { version } = await workspaceRequest(userId, portfolio);
      setPortfolio({ ...portfolio, version });
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  const [page, setPage] = useState('/');
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState(false);
  const [lookup, setLookup] = useState('');
  const panel = useRef<HTMLDetailsElement>(null);
  const overview = page === '/';
  const research = page === '/analysis/reports';
  const news = page === '/news';
  const noteCount = Object.values(portfolio.notes).filter(note => note.trim()).length;
  const full = portfolio.watchlist.length >= 20;
  const tracked = portfolio.watchlist.flatMap(ticker => stocks.filter(stock => stock.symbol === ticker));
  const rows = all ? [...stocks] : tracked;
  if (sort) rows.sort((a, b) => a.symbol.localeCompare(b.symbol));

  function navigate(path: string, stock = selected) {
    setLookup('');
    setQuery('');
    setSelected(stock);
    setPage(path);
    if (panel.current) panel.current.open = false;
    window.scrollTo(0, 0);
  }

  function chart(stock: typeof selected) {
    if (stock.symbol !== lookup) { setLookup(''); setQuery(''); }
    setSelected(stock);
    if (panel.current) {
      panel.current.open = true;
      panel.current.scrollIntoView({ block: 'start' });
    }
  }

  function toggle(ticker: string) {
    const list = portfolio.watchlist;
    if (list.includes(ticker)) update({ watchlist: list.filter(t => t !== ticker) });
    else if (!full) update({ watchlist: [...list, ticker] });
  }

  function followButton(ticker: string) {
    const included = portfolio.watchlist.includes(ticker);
    const label = included ? 'Remove' : full ? 'Watchlist full' : 'Add';
    return <button className="text-link" aria-label={label + ' ' + ticker}
      disabled={saving || (!included && full)} onClick={() => toggle(ticker)}>{label}</button>;
  }

  const saveControls = <div className="desk-save">
    <span role="status">{dirty ? 'Unsaved changes' : 'Up to date'}</span>
    <button className="button-secondary" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save workspace'}</button>
  </div>;

  return <>
    <AppHeader member={{ active: page, select: navigate }} />
    <main id="main-content" tabIndex={-1} className="workspace-main min-h-0 flex-1">
      <div className="market-container"><MarketPanel panelRef={panel} symbol={symbol} /></div>
      <div className="workspace-page member-desk">
        {error && <p role="alert">{error}</p>}
        {loading ? <p role="status">{error ? 'Reload to retry.' : 'Loading your watchlist…'}</p> : <>
          {overview ? <DeskOverview count={portfolio.watchlist.length} loading={loading}
            action={<button className="button-secondary" onClick={() => navigate('/analysis/reports')}>Explore your research <AppIcon name="arrow" width={15} height={15} /></button>}
            caption="Track up to 20 companies and funds. Your notes stay available when you remove a ticker.">
            <div className="overview-stat"><div><p className="overview-stat-label">Research notes</p><p className="overview-stat-value">{noteCount}</p></div><span className="stat-icon"><AppIcon name="reports" /></span></div>
            <div className="overview-stat"><div><p className="overview-stat-label">Open slots</p><p className="overview-stat-value">{20 - portfolio.watchlist.length}</p></div><span className="stat-icon"><AppIcon name="chart" /></span></div>
          </DeskOverview> : <section className="page-heading overview-heading">
            <div><p className="eyebrow"><span className="accent-line" />{research ? 'Research' : 'Market news'}</p>
              <h1>{research ? 'Your research.' : 'Market news.'}</h1>
              <p>{research ? 'Keep private notes and review price movements with OpenRouter.' : 'Read company headlines from TradingView.'}</p>
            </div>
            <select aria-label="Choose a stock" value={symbol} onChange={e => setSelected(stocks.find(s => s.symbol === e.target.value) ?? selected)}>
              {stocks.map(s => <option value={s.symbol} key={s.symbol}>{s.symbol} · {s.name}</option>)}
            </select>
          </section>}

          {overview && <>
            <form className="ticker-search" onSubmit={event => {
              event.preventDefault();
              const value = query.trim().toLowerCase();
              const match = stocks.find(s => s.symbol.toLowerCase() === value) ??
                stocks.find(s => s.name.toLowerCase().includes(value));
              setLookup(match?.symbol ?? '');
              if (match) setSelected(match);
              else setLookup('missing');
            }}>
              <div><AppIcon name="search" width={17} height={17} />
                <input list="member-symbols" aria-label="Look up a ticker" value={query} placeholder="Ticker symbol or company"
                  onChange={e => { setQuery(e.target.value); setLookup(''); }} />
                <datalist id="member-symbols">{stocks.map(s => <option key={s.symbol} value={s.symbol}>{s.name}</option>)}</datalist>
              </div>
              <button className="button-primary" disabled={!query.trim()}>Look up</button>
              <span className="ticker-search-hint">Search {stocks.length} stocks and ETFs by ticker or company name.</span>
            </form>
            {lookup === 'missing' ? <p role="alert">No match. Choose a ticker from All stocks.</p> : lookup && <div className="surface member-match">
              <strong>{symbol} · {name}</strong>
              <button className="text-link" onClick={() => chart(selected)}>Chart</button>
              <button className="text-link" onClick={() => navigate('/analysis/reports')}>Research</button>
              {followButton(symbol)}
            </div>}
            <section className="watchlist-section">
              <div className="watchlist-section-header">
                <div><h2>{all ? 'All stocks' : 'Your watchlist'}</h2><p>Choose a ticker to view its chart, research or news.</p></div>
                {saveControls}
              </div>
              <div className="watchlist-toolbar member-tools">
                <button aria-pressed={!all} onClick={() => setAll(false)}>Watchlist ({tracked.length})</button>
                <button aria-pressed={all} onClick={() => setAll(true)}>All stocks</button>
                <select aria-label="Sort watchlist" value={sort ? 'symbol' : 'default'} onChange={e => setSort(e.target.value === 'symbol')}>
                  <option value="default">Default order</option><option value="symbol">Ticker A–Z</option>
                </select>
              </div>
              <div className="watchlist-table-shell member-table">
                <table aria-label={all ? 'All stocks' : 'Your watchlist'}>
                  <thead><tr><th>Ticker</th><th>Exchange</th><th>Research notes</th><th>Explore</th><th>Watchlist</th></tr></thead>
                  <tbody>{rows.map(stock => <tr key={stock.symbol}>
                    <td><button onClick={() => chart(stock)}><strong>{stock.symbol}</strong><span>{stock.name}</span></button></td>
                    <td>{stock.exchange}</td>
                    <td><button className="member-excerpt" onClick={() => navigate('/analysis/reports',stock)}>{portfolio.notes[stock.symbol]?.trim() || 'Add note'}</button></td>
                    <td><div className="member-links">
                      <button className="text-link" onClick={() => chart(stock)}>Chart</button>
                      <button className="text-link" onClick={() => navigate('/analysis/reports',stock)}>Research</button>
                      <button className="text-link" onClick={() => navigate('/news',stock)}>News</button>
                    </div></td>
                    <td>{followButton(stock.symbol)}</td>
                  </tr>)}</tbody>
                </table>
                {!rows.length && <p className="member-empty">Your watchlist is empty. <button className="text-link" onClick={() => setAll(true)}>Browse all stocks</button></p>}
              </div>
            </section>
          </>}

          <section hidden={news} className="surface news-section member-notes">
            <div className="news-section-header">
              <div><h2>{name} · {symbol}</h2><p>Private research notes</p></div>
              {overview ? <button className="text-link" onClick={() => navigate('/analysis/reports')}>All research ↗</button> : followButton(symbol)}
            </div>
            <textarea aria-label={'Research notes for ' + symbol} maxLength={2000} rows={3} disabled={saving}
              placeholder="What did you notice?" value={portfolio.notes[symbol] ?? ''}
              onChange={event => {
                const notes = { ...portfolio.notes };
                if (event.target.value) notes[symbol] = event.target.value;
                else delete notes[symbol];
                update({ notes });
              }} />
            {saveControls}
            <SampleAnalysis userId={userId} dirty={dirty || saving} symbol={symbol} loadHistory={() => workspaceRequest(userId, undefined, 'history/' + symbol)} />
            {process.env.NEXT_PUBLIC_RESEARCH_DEMO === 'true' && <a href="/demo" target="_blank" rel="noreferrer">Research archive ↗</a>}
          </section>
          {!research && <section className="surface news-section member-news">
            <div className="news-section-header">
              <div><h2>{news ? name + ' · ' + symbol : 'Latest market news'}</h2><p>{symbol} headlines from TradingView</p></div>
              <button className="text-link" onClick={() => navigate(news ? '/analysis/reports' : '/news')}>{news ? 'Research ' + symbol : 'Market news'} <AppIcon name="arrow" width={15} height={15} /></button>
            </div>
            <MarketWidget ticker={exchange + ':' + symbol} news />
          </section>}
        </>}
      </div>
    </main>
    <Footer />
  </>;
}
