"""Produce an offline, reviewable demo from the local research database."""
import ast
import asyncio
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

import asyncpg
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "frontend/app/api/demo/snapshot.json"

# Keep the export independent of authentication, ingestion and paid provider code.
QUERY = """
SELECT w.ticker, r.created_at, r.model_used, r.prompt_version, r.articles_count,
       r.overall_sentiment, r.confidence_score,
       r.report_data->>'executive_summary' AS summary,
       r.report_data->'news_summary' AS news,
       r.report_data->'bull_case' AS bull,
       r.report_data->'bear_case' AS bear,
       r.report_data->'articles_used' AS citations
FROM watchlist w
JOIN LATERAL (
    SELECT * FROM analysis_reports
    WHERE ticker = w.ticker AND prompt_version IN ('2.0','3.0')
    ORDER BY created_at DESC, id DESC LIMIT 1
) r ON TRUE
ORDER BY w.position, w.ticker LIMIT 100
"""


def prompt_excerpts():
    source = (ROOT / "backend/services/ollama_service.py").read_text(encoding="utf-8-sig")
    prompts = {}
    for node in ast.parse(source).body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
            if name in {"PROMPT_V2_SYSTEM_PROMPT", "SYSTEM_PROMPT", "GROUNDING_REVIEW_SYSTEM_PROMPT"}:
                prompts[name] = ast.literal_eval(node.value)
    main = prompts["SYSTEM_PROMPT"]
    return {
        "2.0": prompts["PROMPT_V2_SYSTEM_PROMPT"].split("\n\n")[0],
        "3.0": main.split("\n\n")[0] + "\n\n" + main.split("ANALYSIS METHODOLOGY\n")[1].split("\n\n")[0],
        "review": prompts["GROUNDING_REVIEW_SYSTEM_PROMPT"].split("\n\n")[0],
    }


def strings(value):
    return [s for s in json.loads(value or "[]") or [] if isinstance(s, str) and s.strip()]


def public_report(row):
    sources = []
    for item in json.loads(row["citations"] or "[]") or []:
        if not isinstance(item, dict) or not isinstance(item.get("title"), str):
            continue
        url = item.get("url") or ""
        # Only permit opaque public news identifiers, never arbitrary query parameters.
        link = url if re.fullmatch(r"https://finnhub\.io/api/news\?id=[a-fA-F0-9]{32,128}", url) else None
        sources.append({"title": item["title"], "url": link})
    return {
        "ticker": row["ticker"], "date": row["created_at"].isoformat() + "Z",
        "model": row["model_used"], "version": row["prompt_version"],
        "supplied": row["articles_count"], "sentiment": row["overall_sentiment"],
        "confidence": row["confidence_score"], "summary": row["summary"] or "",
        "news": strings(row["news"]), "bull": strings(row["bull"]),
        "bear": strings(row["bear"]), "sources": sources,
    }


async def main():
    url = (dotenv_values(ROOT / ".env").get("DATABASE_URL") or "").replace("postgresql+asyncpg:", "postgresql:")
    if urlsplit(url).hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("Export requires the local Stocks database.")
    connection = await asyncpg.connect(url, timeout=5, command_timeout=20)
    try:
        async with connection.transaction(readonly=True):
            reports = [public_report(row) for row in await connection.fetch(QUERY)]
    finally:
        await connection.close()
    if not reports:
        raise SystemExit("No saved watchlist reports. The previous snapshot is unchanged.")
    snapshot = {"prompts": prompt_excerpts(), "reports": reports}
    content = json.dumps(snapshot, indent=2, ensure_ascii=False)
    if re.search(r"(?i)sk-[a-z0-9_-]{20,}|bearer [a-z0-9._-]{16,}|[\w.+-]+@[\w.-]+\.\w+", content):
        raise SystemExit("Possible private text found. Review the source before exporting.")
    TARGET.write_text(content + "\n", encoding="utf-8")
    print(f"Review {len(reports)} reports and {sum(len(r['sources']) for r in reports)} citations before publishing.")


if __name__ == "__main__":
    asyncio.run(main())
