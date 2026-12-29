from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi import HTTPException

from backend.services import member_prices as prices


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    monkeypatch.setenv("FINNHUB_API_KEY", "owner-only")
    monkeypatch.setenv("MEMBER_FINNHUB_ENABLED", "true")
    monkeypatch.setenv("MEMBER_FINNHUB_API_KEY", "licensed-test")
    monkeypatch.setattr(prices, "_cache", {})


def candles():
    now = datetime.now(timezone.utc)
    return {"s": "ok", "t": [int((now - timedelta(days=i)).timestamp()) for i in range(9)],
            "c": [100.25 + i for i in range(9)]}


@pytest.mark.parametrize("name,value,expected", [
    ("MEMBER_FINNHUB_ENABLED", "false", 404), ("MEMBER_FINNHUB_API_KEY", "", 404),
    ("symbol", "UNKNOWN", 422),
])
async def test_no_owner_fallback_or_unbounded_requests(monkeypatch, name, value, expected):
    monkeypatch.setenv(name, value)
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as get:
        with pytest.raises(HTTPException) as err:
            await prices.history(value if name == "symbol" else "AAPL")
        assert err.value.status_code == expected
        get.assert_not_awaited()


async def test_licensed_prices_are_cached_and_chronological():
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as get:
        get.return_value = httpx.Response(200, json=candles(), request=httpx.Request("GET", "https://finnhub.io"))
        result = await prices.history("AAPL")
        assert result == await prices.history("AAPL")
        get.assert_awaited_once()
        assert get.call_args.kwargs["headers"] == {"X-Finnhub-Token": "licensed-test"}
        assert "token" not in get.call_args.kwargs["params"]
        assert [row["close"] for row in result["prices"]] == [107.25, 106.25, 105.25, 104.25, 103.25, 102.25, 101.25]


async def test_provider_error_is_sanitized_and_backed_off():
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as get:
        get.side_effect = httpx.ConnectError("licensed-test")
        for _ in range(2):
            with pytest.raises(HTTPException) as err:
                await prices.history("MSFT")
            assert err.value.status_code == 503
            assert "licensed-test" not in err.value.detail
        get.assert_awaited_once()


@pytest.mark.parametrize("bad", [None, -1, float("nan"), True, "missing"])
def test_no_partial_or_malformed_prices(bad):
    data = candles()
    data["c"][3] = bad
    with pytest.raises(ValueError):
        prices.normalize_candles(data, datetime.now(timezone.utc).date())
