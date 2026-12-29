'use client';

import { useTheme } from '@/hooks/useTheme';

// Isolate third-party code from the workspace, including auth and private notes.
export default function MarketWidget({ ticker, news }: { ticker: string; news: boolean }) {
  const { theme } = useTheme();
  if (!/^(NASDAQ|NYSE|AMEX):[A-Z]{1,6}(?:\.[A-Z])?$/.test(ticker)) return null;
  const type = news ? 'timeline' : 'symbol-overview';
  const common = { width: '100%', height: '100%', locale: 'en', colorTheme: theme, isTransparent: false };
  const options = news
    ? { ...common, feedMode: 'symbol', symbol: ticker, displayMode: 'regular' }
    : { ...common, symbols: [[ticker + '|1D']], chartType: 'area', dateRanges: ['1d|1', '1m|30', '3m|60', '12m|1D', '60m|1W', 'all|1M'] };
  const href = 'https://www.tradingview.com/symbols/' + ticker.replace(':', '-') + (news ? '/news/' : '/');
  const query = news ? 'symbol=' + encodeURIComponent(ticker) : 'locale=en';
  const config = { ...options, utm_source: 'stocks.yapvibes.com', utm_medium: 'widget', utm_campaign: type };
  const src = 'https://s.tradingview.com/embed-widget/' + type + '/?' + query + '#' + encodeURIComponent(JSON.stringify(config));
  return <div className="member-widget">
    <iframe loading="lazy" key={ticker + type + theme} title={ticker + (news ? ' news' : ' price chart')}
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="origin"
      src={src} width="100%" height={news ? 480 : 365} />
    <a href={href} target="_blank" rel="noopener noreferrer">{ticker} {news ? 'news' : 'chart'} on TradingView ↗</a>
  </div>;
}
