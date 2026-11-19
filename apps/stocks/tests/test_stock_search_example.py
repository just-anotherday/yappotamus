"""Global ranking examples refresh independently of the user's watchlist."""

import asyncio
from unittest.mock import AsyncMock

import httpx
import pytest

from backend.services import stock_search_example as service
from backend.routers import stock


def ranking(symbol="NVDA", name="NVIDIA"):
    return (
        '<table><tbody><tr><td class="rank-td" data-sort="1">1</td>'
        f'<td><div class="company-name">{name}</div>'
        f'<div class="company-code"><span class="rank d-none"></span>{symbol}</div></td></tr>'
        '<tr><td class="rank-td" data-sort="2">2</td><td>'
        '<div class="company-name">Apple</div><div class="company-code">AAPL</div>'
        '</td></tr></tbody></table>'
    )


@pytest.fixture
def source(monkeypatch):
    monkeypatch.setattr(service, "_cached", None)
    monkeypatch.setattr(service, "_expires_at", 0)
    monkeypatch.setattr(service, "_lock", asyncio.Lock())
    real_client = httpx.AsyncClient
    responses = [httpx.Response(200, text=ranking())]
    requests = []

    def handle(request):
        requests.append(request)
        return responses.pop(0)

    transport = httpx.MockTransport(handle)
    monkeypatch.setattr(service.httpx, "AsyncClient", lambda **kwargs: real_client(transport=transport, **kwargs))
    return responses, requests


def test_parser_uses_global_rank_one_not_second_company():
    assert service.parse_leader(ranking()) == {"symbol": "NVDA", "company_name": "NVIDIA"}


@pytest.mark.parametrize("html", ["", "<html>blocked</html>", ranking("<script>"), ranking("AAPL;id"), ranking(name="")])
def test_invalid_ranking_has_no_example(html):
    with pytest.raises(ValueError):
        service.parse_leader(html)


async def test_concurrent_requests_share_cached_ranking(source, monkeypatch):
    _, requests = source
    results = await asyncio.gather(*(service.get_stock_search_example() for _ in range(5)))
    assert len(requests) == 1
    assert all(result["symbol"] == "NVDA" for result in results)
    assert results[0]["source_url"] == service.SOURCE_URL
    assert results[0]["checked_at"]
    results[0]["symbol"] = "MUTATED"
    assert (await service.get_stock_search_example())["symbol"] == "NVDA"


async def test_expired_leader_is_replaced_when_ranking_changes(source, monkeypatch):
    responses, requests = source
    assert (await service.get_stock_search_example())["symbol"] == "NVDA"
    monkeypatch.setattr(service, "_expires_at", 0)
    responses.append(httpx.Response(200, text=ranking("MSFT", "Microsoft")))
    assert (await service.get_stock_search_example())["symbol"] == "MSFT"
    assert len(requests) == 2


@pytest.mark.parametrize("response", [httpx.Response(503), httpx.Response(200, text="blocked"), httpx.Response(200, text="x" * (service.MAX_BYTES + 1)), httpx.Response(302, headers={"location": "http://localhost/private"})])
async def test_failed_source_hides_expired_example_and_backs_off(source, monkeypatch, response):
    responses, requests = source
    await service.get_stock_search_example()
    monkeypatch.setattr(service, "_expires_at", 0)
    responses.append(response)
    assert await service.get_stock_search_example() is None
    assert await service.get_stock_search_example() is None
    assert len(requests) == 2


async def test_example_route_does_not_call_quote_provider(monkeypatch):
    from fastapi import FastAPI

    example = {"symbol": "NVDA", "company_name": "NVIDIA"}
    monkeypatch.setattr(stock, "get_stock_search_example", AsyncMock(return_value=example))
    quote = AsyncMock()
    monkeypatch.setattr(stock, "get_stock_price", quote)
    app = FastAPI()
    app.include_router(stock.router)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/stock/search-example")
    assert response.status_code == 200
    assert response.json() == example
    quote.assert_not_awaited()
