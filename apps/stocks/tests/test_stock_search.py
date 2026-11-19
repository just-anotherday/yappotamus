"""Stock lookup contracts for missing provider data and hostile input."""

from unittest.mock import AsyncMock
from urllib.parse import quote

import httpx
import pytest
from fastapi import Depends, FastAPI

from backend.auth import verify_app_access_token
from backend.lib.error_fallback import create_error_fallback
from backend.routers import stock


@pytest.fixture
async def lookup(monkeypatch):
    provider = AsyncMock()
    monkeypatch.setattr(stock, "get_stock_price", provider)
    app = FastAPI()
    app.include_router(stock.router)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        yield client, provider


async def test_partial_quote_preserves_missing_measurements(lookup):
    client, provider = lookup
    provider.return_value = {
        "symbol": "AAPL", "company_name": "Apple Inc.", "current_price": 100,
        "volume": None, "previous_close": None, "change": None,
        "change_percent": None, "market_cap": None,
        "fifty_two_week_high": None, "fifty_two_week_low": None,
        "data_source": "yf", "security_type": "STOCK",
        "yf_enriched_fields": ["company_name"],
    }
    response = await client.get("/api/stock/%20aapl%20")
    assert response.status_code == 200
    body = response.json()
    assert body["ticker"] == "AAPL"
    assert body["current_price"] == 100
    for field in ("volume", "previous_close", "change", "change_percent", "market_cap",
                  "fifty_two_week_high", "fifty_two_week_low"):
        assert body[field] is None
    assert body["data_source"] == "yf"
    assert body["security_type"] == "STOCK"
    assert body["yf_enriched_fields"] == ["company_name"]
    provider.assert_awaited_once_with("AAPL")


async def test_complete_quote_keeps_zero_and_rounds_percent(lookup):
    client, provider = lookup
    provider.return_value = {
        "symbol": "AAPL", "current_price": 100, "previous_close": 100,
        "volume": 0, "change": 0, "change_percent": 1.2345,
    }
    response = await client.get("/api/stock/aapl")
    assert response.status_code == 200
    assert response.json()["volume"] == 0
    assert response.json()["change"] == 0
    assert response.json()["change_percent"] == 1.23


@pytest.mark.parametrize("ticker", ["apple", "appl", "aapl"])
async def test_unavailable_shell_has_actionable_error(lookup, ticker):
    client, provider = lookup
    provider.return_value = create_error_fallback(ticker)
    response = await client.get(f"/api/stock/{ticker}")
    assert response.status_code == 503
    assert "Check the ticker symbol" in response.json()["detail"]
    assert "NoneType" not in response.text


@pytest.mark.parametrize("price", [None, 0, -1, float("nan"), float("inf"), True, "bad"])
async def test_invalid_price_never_becomes_a_stock_card(lookup, price):
    client, provider = lookup
    provider.return_value = {"symbol": "AAPL", "current_price": price}
    assert (await client.get("/api/stock/AAPL")).status_code == 503


@pytest.mark.parametrize("payload", [None, {}, {"symbol": "MSFT", "current_price": 100}])
async def test_missing_or_mismatched_symbol(lookup, payload):
    client, provider = lookup
    provider.return_value = payload
    assert (await client.get("/api/stock/AAPL")).status_code == 404


@pytest.mark.parametrize("ticker", ["AAPL;id", "AAPL' OR 1=1", "<script>", "$(whoami)", "A" * 11])
async def test_hostile_input_is_rejected_before_provider_call(lookup, ticker):
    client, provider = lookup
    response = await client.get(f"/api/stock/{quote(ticker, safe='')}")
    assert response.status_code == 400
    provider.assert_not_awaited()


async def test_provider_exception_is_not_exposed(lookup):
    client, provider = lookup
    provider.side_effect = RuntimeError("private upstream URL and credential")
    response = await client.get("/api/stock/AAPL")
    assert response.status_code == 500
    assert "private upstream" not in response.text


async def test_provider_timeout_returns_gateway_timeout(lookup):
    client, provider = lookup
    provider.side_effect = TimeoutError()
    assert (await client.get("/api/stock/AAPL")).status_code == 504


async def test_stock_lookup_requires_auth_when_mounted_as_in_production(monkeypatch):
    monkeypatch.setenv("AUTH_PROVIDER", "token")
    monkeypatch.setenv("APP_ACCESS_TOKEN", "lookup-test-token")
    monkeypatch.setenv("APP_ACCESS_TOKENS", "")
    provider = AsyncMock(return_value={"symbol": "AAPL", "current_price": 100})
    monkeypatch.setattr(stock, "get_stock_price", provider)
    app = FastAPI()
    app.include_router(stock.router, dependencies=[Depends(verify_app_access_token)])
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.get("/api/stock/AAPL")).status_code == 401
        provider.assert_not_awaited()
        assert (await client.get("/api/stock/AAPL", headers={"Authorization": "Bearer lookup-test-token"})).status_code == 200
