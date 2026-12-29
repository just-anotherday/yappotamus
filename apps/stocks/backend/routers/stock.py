import asyncio
import logging
from typing import Any, Dict

from fastapi import APIRouter, HTTPException

from backend.lib.tickers import normalize_ticker
from backend.lib.market_data_normalization import normalize_market_data_payload
from backend.models.stock import StockResponse
from backend.services.hybrid_data_service import get_hybrid_stock_price as get_stock_price
from backend.services.stock_search_example import get_stock_search_example

router = APIRouter(prefix="/api/stock", tags=["stock"])
logger = logging.getLogger(__name__)

# Hybrid API timeout (Finnhub primary + yfinance fallback)
HYBRID_TIMEOUT = 30  # seconds


async def _get_stock_price_safe(ticker: str) -> Dict[str, Any]:
    """Fetch ticker data via hybrid service (Finnhub → yfinance fallback) with a timeout."""
    try:
        return await asyncio.wait_for(
            get_stock_price(ticker),
            timeout=HYBRID_TIMEOUT,
        )
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=504,
            detail=f"Ticker data fetch timed out after {HYBRID_TIMEOUT}s for {ticker}",
        )


@router.get("/search-example")
async def stock_search_example():
    """Return the latest global market-cap leader, or no example if unavailable."""
    return await get_stock_search_example()


@router.get("/{ticker}", response_model=StockResponse)
async def get_stock(ticker: str):
    """Fetch full stock data for a single ticker via hybrid service (Finnhub primary, yfinance fallback)."""
    try:
        ticker = normalize_ticker(ticker)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    try:
        info = await _get_stock_price_safe(ticker)

        if not info or info.get("symbol") != ticker:
            raise HTTPException(status_code=404, detail=f"Ticker {ticker} not found. Enter a ticker symbol rather than a company name.")

        info = normalize_market_data_payload(ticker, info, default_source="fh")
        current_price = info["current_price"]
        if info["data_status"] == "unavailable" or current_price is None or current_price <= 0:
            # Providers do not reliably distinguish an unknown symbol from an
            # outage. Do not turn an unavailable shell into a stock card.
            raise HTTPException(
                status_code=503,
                detail=f"No quote is available for {ticker}. Check the ticker symbol, or try again later.",
            )

        return StockResponse(
            ticker=ticker,
            symbol=info.get("symbol", ticker),
            company_name=info.get("company_name", "N/A"),
            current_price=current_price,
            previous_close=info["previous_close"],
            change=info["change"],
            change_percent=round(info["change_percent"], 2) if info["change_percent"] is not None else None,
            market_cap=info["market_cap"],
            fifty_two_week_high=info["fifty_two_week_high"],
            fifty_two_week_low=info["fifty_two_week_low"],
            volume=info["volume"],
            pe_ratio=info.get("forward_pe"),
            currency="USD",
            data_source=info["data_source"],
            yf_enriched_fields=info["yf_enriched_fields"],
            security_type=info["security_type"],
        )

    except HTTPException:
        raise
    except Exception:
        logger.exception("Stock lookup failed for %s", ticker)
        raise HTTPException(status_code=500, detail="Stock data could not be loaded. Please try again later.") from None
