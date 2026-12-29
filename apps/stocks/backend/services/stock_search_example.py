"""Bounded, optional lookup of the global market-cap leader for search hints."""

import asyncio
import logging
import time
from datetime import datetime, timezone
from html.parser import HTMLParser

import httpx

from backend.lib.tickers import normalize_ticker

SOURCE_URL = "https://companiesmarketcap.com/"
CACHE_SECONDS = 900
RETRY_SECONDS = 60
MAX_BYTES = 1_048_576
logger = logging.getLogger(__name__)
_lock = asyncio.Lock()
_cached: dict | None = None
_expires_at = 0.0


class _LeaderParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rank = None
        self.fields = {}
        self.depth = 0
        self.capture = None
        self.result = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "tr":
            self.rank, self.fields = None, {}
        if tag == "td" and "rank-td" in classes:
            self.rank = attrs.get("data-sort")
        if tag == "div":
            self.depth += 1
            for field in ("company-name", "company-code"):
                if field in classes:
                    self.capture = (field, self.depth)
                    self.fields[field] = ""

    def handle_data(self, data):
        if self.capture:
            self.fields[self.capture[0]] += data

    def handle_endtag(self, tag):
        if tag == "div":
            if self.capture and self.capture[1] == self.depth:
                self.capture = None
            self.depth -= 1
        if tag == "tr" and self.rank == "1" and self.result is None:
            self.result = dict(self.fields)


def parse_leader(html: str) -> dict:
    parser = _LeaderParser()
    parser.feed(html)
    fields = parser.result or {}
    symbol = normalize_ticker(fields.get("company-code", ""))
    company_name = fields.get("company-name", "").strip()
    if not company_name or len(company_name) > 100 or any(ord(c) < 32 for c in company_name):
        raise ValueError("Ranking did not contain a valid company name")
    return {"symbol": symbol, "company_name": company_name}


async def get_stock_search_example() -> dict | None:
    global _cached, _expires_at
    async with _lock:
        if time.monotonic() < _expires_at:
            return dict(_cached) if _cached else None
        try:
            async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
                async with client.stream("GET", SOURCE_URL) as response:
                    response.raise_for_status()
                    body = bytearray()
                    async for chunk in response.aiter_bytes():
                        body.extend(chunk)
                        if len(body) > MAX_BYTES:
                            raise ValueError("Ranking response exceeded size limit")
            leader = parse_leader(body.decode("utf-8"))
            _cached = {
                **leader,
                "source_url": SOURCE_URL,
                "checked_at": datetime.now(timezone.utc).isoformat(),
            }
            _expires_at = time.monotonic() + CACHE_SECONDS
        except (httpx.HTTPError, ValueError, UnicodeError):
            # A cosmetic hint must never block search or show an expired leader.
            logger.warning("Global market-cap search example is unavailable")
            _cached = None
            _expires_at = time.monotonic() + RETRY_SECONDS
        return dict(_cached) if _cached else None
