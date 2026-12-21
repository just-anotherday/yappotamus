"""Delivery tests with no live GitHub or Resend calls."""
import importlib.util
import io
import json
from pathlib import Path
from unittest.mock import Mock

import pytest

spec = importlib.util.spec_from_file_location(
    "news_report", Path(__file__).resolve().parents[3] / ".github/scripts/news_report.py"
)
news = importlib.util.module_from_spec(spec)
spec.loader.exec_module(news)


@pytest.fixture
def inbox(monkeypatch, tmp_path):
    for key, value in {
        "RUNNER_TEMP": str(tmp_path), "GITHUB_RUN_ID": "82", "GITHUB_RUN_ATTEMPT": "1",
        "GITHUB_REPOSITORY": "example/app", "NEWS_ALERT_FROM": "news@example.org",
        "NEWS_ALERT_TO": "me@example.org", "RESEND_API_KEY": "secret",
    }.items():
        monkeypatch.setenv(key, value)
    send = Mock(return_value=io.BytesIO(b'{"id":"msg"}'))
    monkeypatch.setattr(news.urllib.request, "urlopen", send)
    return send


@pytest.mark.parametrize("failed,retried,previous,expected", [
    (True, False, False, "Failed"), (False, True, False, "Recovered"),
    (False, False, True, "Recovered"), (False, False, False, None),
])
def test_mail_only_for_failure_or_recovery(inbox, tmp_path, monkeypatch, failed, retried, previous, expected):
    monkeypatch.setattr(news, "previous_failure", lambda: previous)
    data = {"status": "partial" if failed else "completed", "articles_inserted": 5,
            "debug": "never include", "provider_failure_details": {"BAD\nBODY": {}}}
    result = news.report("ingestion", "424" if failed else "200", 2 if retried else 1, int(failed), data, retried)
    (tmp_path / "news-result.json").write_text(json.dumps(result))
    news.notify()
    if not expected:
        inbox.assert_not_called()
        return
    inbox.assert_called_once()
    request = inbox.call_args.args[0]
    assert request.full_url == "https://api.resend.com/emails"
    assert request.get_header("Idempotency-key") == "news-82-1"
    message = json.loads(request.data)
    assert expected in message["subject"]
    assert "Articles saved: 5" in message["text"]
    assert "actions/runs/82" in message["text"]
    assert not any(value in message["text"] for value in ("never include", "BAD", "secret"))


def test_cadence_noop_does_not_resolve_incident(inbox, tmp_path):
    data = news.report("ingestion", "200", 1, 0, {"status": "skipped_cadence"})
    (tmp_path / "news-result.json").write_text(json.dumps(data))
    news.notify()
    inbox.assert_not_called()


def test_previous_failure_ignores_skips(inbox, monkeypatch):
    results = [
        {"workflow_runs": [{"id": 81, "conclusion": "skipped"}, {"id": 80, "conclusion": "success"},
                           {"id": 79, "conclusion": "failure"}]},
        {"jobs": [{"steps": [{"name": "Checkpoint advanced", "conclusion": "skipped"}]}]},
    ]
    monkeypatch.setattr(news.subprocess, "check_output", lambda *a, **kw: json.dumps(results.pop(0)))
    assert news.previous_failure()
