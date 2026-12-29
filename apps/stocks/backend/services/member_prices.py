"""Licensed member history only. No owner credentials or private feed fallback."""
import asyncio
from datetime import datetime, timedelta, timezone
import math
import os
from time import monotonic

import httpx
from fastapi import HTTPException

# Bound the cache and provider calls to the member catalog.
SYMBOLS = frozenset("AAPL MSFT NVDA AMZN GOOG GOOGL TSLA AMD META NFLX INTC MU AVGO COST QCOM CSCO ADBE AMAT PLTR IBM JPM V DIS KO WMT SPY QQQ IWM VOO".split())
_cache = {}
_locks = {symbol: asyncio.Lock() for symbol in SYMBOLS}


def normalize_candles(payload, today):
    if not isinstance(payload, dict) or payload.get("s") != "ok":
        raise ValueError("No candles")
    timestamps, closes = payload.get("t"), payload.get("c")
    if not isinstance(timestamps, list) or not isinstance(closes, list) or len(timestamps) != len(closes):
        raise ValueError("Invalid candle data")
    prices = {}
    for stamp, close in zip(timestamps, closes):
        if type(stamp) is not int or type(close) not in (int, float) or not math.isfinite(close) or not 0 < close < 1000000:
            raise ValueError("Invalid candle")
        day = datetime.fromtimestamp(stamp, timezone.utc).date()
        # Exclude the current UTC day because the exchange may still be open.
        if today - timedelta(days=35) <= day < today:
            prices[day] = close
    if len(prices) < 7:
        raise ValueError("Incomplete history")
    return [{"date": day.isoformat(), "close": prices[day]} for day in sorted(prices)[-7:]]


async def history(symbol: str):
    key = os.getenv("MEMBER_FINNHUB_API_KEY", "").strip()
    if not key or os.getenv("MEMBER_FINNHUB_ENABLED", "").lower() != "true":
        raise HTTPException(404, "Licensed analysis data is disabled")
    if symbol not in SYMBOLS:
        raise HTTPException(422, "Unsupported symbol")
    async with _locks[symbol]:
        expires, cached = _cache.get(symbol, (0, None))
        if expires <= monotonic():
            now = datetime.now(timezone.utc)
            try:
                async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
                    response = await client.get(
                        "https://finnhub.io/api/v1/stock/candle",
                        headers={"X-Finnhub-Token": key},
                        params={"symbol": symbol, "resolution": "D",
                                "from": int((now - timedelta(days=35)).timestamp()), "to": int(now.timestamp())},
                    )
                    response.raise_for_status()
                    cached = normalize_candles(response.json(), now.date())
            except (httpx.HTTPError, ValueError, OverflowError, OSError):
                cached = None
            _cache[symbol] = (monotonic() + (3600 if cached else 60), cached)
        if not cached:
            raise HTTPException(503, "Finnhub history is unavailable. Try again later.")
        return {"symbol": symbol, "prices": cached, "source": "Finnhub"}
