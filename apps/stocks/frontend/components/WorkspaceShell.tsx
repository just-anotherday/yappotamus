'use client';

import MarketPanel from './MarketPanel';
import { useParams, usePathname } from 'next/navigation';
import { WatchlistConfigProvider } from "@/lib/WatchlistConfigContext";
import AppHeader from "@/components/AppHeader";
import Footer from "@/components/Footer";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import AuthGate from "@/components/AuthGate";
import { NewsSyncProvider } from "@/components/NewsSync";
import { ArticleReadingProvider } from "@/components/ArticleReading";

export default function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const params = useParams();
  // Public research has no private providers, account session, or live connections.
  if (pathname === '/demo') return children;
  return (
    <AuthGate>
      <ArticleReadingProvider>
        <NewsSyncProvider>
          <WatchlistConfigProvider>
            <AppHeader />
            <ErrorBoundary>
              <main id="main-content" tabIndex={-1} className="workspace-main min-h-0 flex-1">
                <div className="market-container">
                  <MarketPanel symbol={typeof params.ticker === 'string' ? params.ticker : undefined} />
                </div>
                {children}
              </main>
            </ErrorBoundary>
            <Footer />
          </WatchlistConfigProvider>
        </NewsSyncProvider>
      </ArticleReadingProvider>
    </AuthGate>
  );
}
