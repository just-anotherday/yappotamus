// ==============================================================================
// COMPONENT: StockCard - Stock detail card + metrics grid
// ==============================================================================

import { formatCurrency, formatLargeNumber } from '@/lib/formatters';
import type { StockData } from '@/types/stock';

interface StockCardProps {
  data: StockData;
  onAddToWatchlist: (ticker: string) => void;
  isInWatchlist: boolean;
  isWatchlistFull: boolean;
}

export default function StockCard({ data, onAddToWatchlist, isInWatchlist, isWatchlistFull }: StockCardProps) {
  const changeColor = data.change == null ? 'text-muted' : data.change > 0 ? 'text-positive' : data.change < 0 ? 'text-negative' : 'text-muted';
  return (
    <div className="max-w-7xl mx-auto px-4 w-full mt-8">
       <div className="bg-card dark:bg-slate-800 rounded-xl shadow-sm border border-divider dark:border-slate-700 p-6 mb-4">
         <div className="flex items-center justify-between">
           <div>
             <h2 className="text-3xl font-bold text-primary dark:text-white">{data.ticker}</h2>
             <p className="text-muted dark:text-slate-400 text-lg">{data.company_name}</p>
           </div>
           <div className="text-right">
             <p className="text-3xl font-bold text-primary dark:text-white">
               {formatCurrency(data.current_price)}
             </p>
            <p
              className={`text-lg font-medium ${changeColor}`}
            >
              {data.change == null ? 'N/A' : `${data.change > 0 ? '+' : ''}${data.change}`} ({data.change_percent == null ? 'N/A' : `${data.change_percent}%`})
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => onAddToWatchlist(data.ticker)}
                disabled={isWatchlistFull || isInWatchlist}
                className="mt-2 px-4 py-2 bg-positive-solid text-white text-sm font-medium rounded-lg hover:bg-positive-solid disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isInWatchlist ? 'In Watchlist' : isWatchlistFull ? 'Watchlist Full' : 'Add to Watchlist'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <div className="bg-card dark:bg-slate-800 rounded-xl shadow-sm border border-divider dark:border-slate-700 p-5">
          <p className="text-muted dark:text-slate-400 text-sm">Previous Close</p>
          <p className="text-xl font-semibold mt-1 text-primary dark:text-white">{formatCurrency(data.previous_close)}</p>
        </div>
        <div className="bg-card dark:bg-slate-800 rounded-xl shadow-sm border border-divider dark:border-slate-700 p-5">
          <p className="text-muted dark:text-slate-400 text-sm">Volume</p>
          <p className="text-xl font-semibold mt-1 text-primary dark:text-white">{data.volume?.toLocaleString() ?? 'N/A'}</p>
        </div>
        <div className="bg-card dark:bg-slate-800 rounded-xl shadow-sm border border-divider dark:border-slate-700 p-5">
          <p className="text-muted dark:text-slate-400 text-sm">Market Cap</p>
          <p className="text-xl font-semibold mt-1 text-primary dark:text-white">{formatLargeNumber(data.market_cap)}</p>
        </div>
        <div className="bg-card dark:bg-slate-800 rounded-xl shadow-sm border border-divider dark:border-slate-700 p-5">
          <p className="text-muted dark:text-slate-400 text-sm">52 Week High</p>
          <p className="text-xl font-semibold mt-1 text-primary dark:text-white">{formatCurrency(data.fifty_two_week_high)}</p>
        </div>
        <div className="bg-card dark:bg-slate-800 rounded-xl shadow-sm border border-divider dark:border-slate-700 p-5">
          <p className="text-muted dark:text-slate-400 text-sm">52 Week Low</p>
          <p className="text-xl font-semibold mt-1 text-primary dark:text-white">{formatCurrency(data.fifty_two_week_low)}</p>
        </div>
        <div className="bg-card dark:bg-slate-800 rounded-xl shadow-sm border border-divider dark:border-slate-700 p-5">
          <p className="text-muted dark:text-slate-400 text-sm">P/E Ratio</p>
          <p className="text-xl font-semibold mt-1 text-primary dark:text-white">{data.pe_ratio?.toFixed(2) || 'N/A'}</p>
        </div>
      </div>
    </div>
  );
}
