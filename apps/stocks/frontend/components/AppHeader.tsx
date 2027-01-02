'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState } from 'react';
import ThemeToggle from '@/components/ThemeToggle';
import AppIcon from '@/components/ui/AppIcon';
import BrandMark from '@/components/ui/BrandMark';
import { useSessionControls } from '@/components/SessionControls';
import { AnalysisStatusProvider, useAnalysisStatus } from '@/hooks/useAnalysisStatus';

const navigation = [
  { href: '/', label: 'Overview', icon: 'dashboard' },
  { href: '/analysis/reports', label: 'Research', icon: 'reports' },
  { href: '/news', label: 'Market news', icon: 'news' },
  { href: '/daily-updates', label: 'Daily updates', icon: 'activity' },
  { href: '/activity', label: 'Activity', icon: 'activity' },
] as const;

export type DemoNavigation = {
  active: string;
  select: (href: string) => void;
};

type HeaderProps = { demo?: DemoNavigation; member?: DemoNavigation };

function HeaderContent({ demo, member }: HeaderProps) {
  const local = demo ?? member;
  const pathname = usePathname();
  const session = useSessionControls();
  const { isAnalyzing, analyzingTicker } = useAnalysisStatus();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  return <header className="workspace-header">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <div className="workspace-header-top">
      <Link href={demo ? "/demo" : "/"} onClick={event => { if (local) { event.preventDefault(); local.select("/"); setMenuOpen(false); } }} className="workspace-brand" aria-label="YapVibes overview">
        <BrandMark size={48} />
        <span>yapvibes<span className="brand-period">.</span><small>MARKET COMPANION</small></span>
      </Link>
      <div className="workspace-account">
        <button ref={menuButton} type="button" className="workspace-menu-toggle" aria-label="Main navigation" aria-controls="workspace-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={menuOpen ? 'M6 6l12 12M6 18L18 6' : 'M4 6h16M4 12h16M4 18h16'} /></svg>
          <span>Menu</span>
        </button>
        <span className="workspace-private"><AppIcon name="lock" width={13} height={13} /> {demo ? 'Read-only demo' : 'Personal workspace'}</span>
        <span className="account-divider" />
        <ThemeToggle />
        {demo && <Link href="/" className="workspace-signout">Exit demo</Link>}
        {session?.security && <button type="button" className="workspace-signout" onClick={session.security}>Security</button>}
        {session && <button className="workspace-signout" type="button" onClick={session.signOut} disabled={session.busy} aria-label="Sign out of your workspace"><AppIcon name="logout" width={17} height={17} /><span>{session.busy ? 'Signing out…' : 'Sign out'}</span></button>}
      </div>
    </div>
    <nav id="workspace-navigation" aria-label="Main navigation" className={`workspace-nav${menuOpen ? ' is-open' : ''}`} onKeyDown={event => {
      if (event.key === 'Escape') { setMenuOpen(false); menuButton.current?.focus(); }
    }}>
      {(local ? navigation.slice(0, 3) : navigation).map(item => {
        if (local) {
          const selected = item.href === local.active;
          return <button key={item.href} onClick={() => { local.select(item.href); setMenuOpen(false); }}
            aria-current={selected ? 'page' : undefined} className={`workspace-nav-link${selected ? ' is-active' : ''}`}>
            <AppIcon name={item.icon} width={17} height={17} />{item.label}
          </button>;
        }
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        const researchActive = item.icon === 'reports' && pathname.startsWith('/intelligence');
        return <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} aria-current={active || researchActive ? 'page' : undefined} className={`workspace-nav-link${active || researchActive ? ' is-active' : ''}`}><AppIcon name={item.icon} width={17} height={17} />{item.label}</Link>;
      })}
      <span className="workspace-nav-note">{demo ? 'Archived research · No live prices' : 'Your space to see the bigger picture'}</span>
    </nav>
    {isAnalyzing && <div role="status" className="analysis-progress"><span className="button-spinner" />Preparing your analysis for {analyzingTicker}…</div>}
  </header>;
}

export default function AppHeader(props: HeaderProps) {
  return <AnalysisStatusProvider><HeaderContent {...props} /></AnalysisStatusProvider>;
}
