import type { ReactNode } from 'react';
import AppIcon from './ui/AppIcon';

export default function DeskOverview({ count, loading, action, children, caption }: {
  count: number;
  loading: boolean;
  action: ReactNode;
  children: ReactNode;
  caption: string;
}) {
  return <>
    <section aria-labelledby="watchlist-briefing" className="page-heading overview-heading">
        <div>
          <p className="eyebrow"><span className="accent-line" /> The overview</p>
          <h1 id="watchlist-briefing">Your research desk.</h1>
          <p>Follow your companies. Find the stories. See the bigger picture.</p>
        </div>
        {action}
    </section>

    <div className="surface overview-summary" aria-live="polite" aria-busy={loading}>
      <div className="overview-stat"><div><p className="overview-stat-label">Companies tracked</p><p className="overview-stat-value">{loading ? '—' : count}</p></div><span className="stat-icon"><AppIcon name="dashboard" /></span></div>
      {children}
    </div>
    <p className="overview-caption">{caption}</p>
  </>;
}
