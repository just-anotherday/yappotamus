'use client';

import { useState, type Ref } from 'react';
import { stocks } from '@/lib/marketSymbols';
import MarketWidget from './MarketWidget';
import './market-panel.css';

const exchanges = ['NASDAQ', 'NYSE', 'AMEX'];

function MarketExplorer({ symbol }: { symbol: string }) {
  const known = stocks.find(stock => stock.symbol === symbol);
  const [exchange, setExchange] = useState(known?.exchange ?? '');
  const [input, setInput] = useState(symbol);
  const [ticker, setTicker] = useState(known ? known.exchange + ':' + symbol : '');
  const [news, setNews] = useState(false);
  const valid = /^[A-Z]{1,6}(?:\.[A-Z])?$/.test(input) && exchanges.includes(exchange);

  return <>
    <div className="market-controls">
      <form onSubmit={event => {
        event.preventDefault();
        if (valid) setTicker(exchange + ':' + input);
      }}>
        <input aria-label="TradingView ticker" placeholder="Ticker" value={input} maxLength={8}
          onChange={event => {
            const next = event.target.value.trim().toUpperCase();
            setInput(next);
            setExchange(stocks.find(stock => stock.symbol === next)?.exchange ?? '');
          }} />
        <select aria-label="TradingView exchange" value={exchange} onChange={e => setExchange(e.target.value)}>
          <option value="">Exchange</option>
          {exchanges.map(name => <option key={name}>{name}</option>)}
        </select>
        <button disabled={!valid}>Show</button>
      </form>
      {ticker && <div>
        <button aria-pressed={!news} onClick={() => setNews(false)}>Price chart</button>
        <button aria-pressed={news} onClick={() => setNews(true)}>Company news</button>
      </div>}
    </div>
    {ticker ? <MarketWidget ticker={ticker} news={news} /> : <p>Select the listing exchange and choose Show.</p>}
  </>;
}

export default function MarketPanel({ symbol = 'SPY', archive = false, panelRef }: { symbol?: string; archive?: boolean; panelRef?: Ref<HTMLDetailsElement> }) {
  const [open, setOpen] = useState(false);
  return <details ref={panelRef} className="market-panel" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>TradingView · Charts &amp; news</summary>
    {open && <>
      <p>{archive && 'Current market data is separate from the saved demo. '}Prices may be delayed. TradingView receives the selected ticker and site origin.</p>
      <MarketExplorer key={symbol} symbol={symbol.toUpperCase()} />
    </>}
  </details>;
}
