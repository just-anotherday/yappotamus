"""Behavioral checks for the production news-ingestion workflow shell step."""

from __future__ import annotations

import json
import os
from collections import Counter
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit

import pytest


REPOSITORY_ROOT = Path(__file__).resolve().parents[3]
WORKFLOW_PATH = REPOSITORY_ROOT / ".github" / "workflows" / "stocks-news-ingest.yml"
TEST_TOKEN = "workflow-test-secret"


def _workflow_script() -> str:
    lines = WORKFLOW_PATH.read_text(encoding="utf-8").splitlines()
    run_index = lines.index("        run: |")
    body: list[str] = []
    for line in lines[run_index + 1 :]:
        if line.startswith("          "):
            body.append(line[10:])
        elif not line:
            body.append("")
        else:
            break
    return "\n".join(body)


def _bash_executable() -> str:
    if os.name == "nt":
        git_bash = Path(r"C:\Program Files\Git\bin\bash.exe")
        if git_bash.exists():
            return str(git_bash)
    discovered = shutil.which("bash")
    if discovered:
        return discovered
    pytest.skip("bash is required to exercise the GitHub Actions run block")


class _Scenario:
    def __init__(self, responses: dict[str, list[tuple[int, object]]]):
        self.responses = {path: list(items) for path, items in responses.items()}
        self.calls: Counter[tuple[str, str]] = Counter()
        self.authorization_headers: list[str | None] = []
        self.post_target: str | None = None
        self.render_routing: str | None = None
        self.retry_after: str | None = None

    def respond(self, method: str, raw_path: str) -> tuple[int, bytes]:
        path = urlsplit(raw_path).path
        self.calls[(method, path)] += 1
        configured = self.responses.get(path, [])
        status, payload = configured.pop(0) if configured else (500, {"error": "unexpected call"})
        body = payload if isinstance(payload, str) else json.dumps(payload)
        return status, body.encode("utf-8")


@contextmanager
def _serve(scenario: _Scenario):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, _format, *_args):
            return

        def _respond(self, method: str):
            if method == "POST":
                scenario.authorization_headers.append(self.headers.get("Authorization"))
                scenario.post_target = self.path
            status, body = scenario.respond(method, self.path)
            self.send_response(status)
            if status == 503 and scenario.render_routing:
                self.send_header("x-render-routing", scenario.render_routing)
            if status == 429 and scenario.retry_after:
                self.send_header("Retry-After", scenario.retry_after)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            self._respond("GET")

        def do_POST(self):
            self._respond("POST")

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        thread.join(timeout=5)
        server.server_close()


def _run_workflow(
    scenario: _Scenario, *, simulate_time: bool = False, schedule: str = "", health_delay: int = 180,
    kind: str = ""
) -> subprocess.CompletedProcess[str]:
    with _serve(scenario) as api_url, TemporaryDirectory() as directory:
        environment = os.environ.copy()
        environment.update(
            {
                "STOCKS_API_URL": api_url,
                "STOCKS_INTERNAL_JOB_TOKEN": TEST_TOKEN,
                "FORCE_NEWS_INGEST": "true" if kind == "manual" else "false",
                "NEWS_TRIGGER_KIND": kind,
                "RUNNER_TEMP": directory,
                "GITHUB_STEP_SUMMARY": str(Path(directory) / "summary"),
                "GITHUB_OUTPUT": str(Path(directory) / "outputs"),
                "NEWS_TRIGGER_SCHEDULE": schedule,
                "NEWS_INGEST_HEALTH_RETRY_DELAY_SECONDS": "0",
                "NO_PROXY": "127.0.0.1,localhost",
                "no_proxy": "127.0.0.1,localhost",
            }
        )
        script = _workflow_script()
        if simulate_time:
            environment["NEWS_INGEST_HEALTH_RETRY_DELAY_SECONDS"] = str(health_delay)
            script = 'unset SECONDS; SECONDS=0\nsleep() { echo "sleep=$1"; SECONDS=$((SECONDS + $1)); }\n' + script
        # Run a file like Actions does. Git Bash can truncate long -c arguments.
        step = Path(directory) / "step.sh"
        step.write_bytes(script.encode("utf-8"))
        result = subprocess.run(
            [_bash_executable(), "-e", "-o", "pipefail", step.as_posix()],
            cwd=REPOSITORY_ROOT,
            env=environment,
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        summary = Path(directory) / "summary"
        assert summary.exists(), result.stderr
        scenario.summary = summary.read_text(encoding="utf-8")
        return result


def test_workflow_wakes_then_checks_readiness_before_one_ingestion_post():
    scenario = _Scenario(
        {
            "/health/live": [
                (502, "<html>Render is starting</html>"),
                (200, {"status": "healthy"}),
            ],
            "/health/ready": [
                (503, {"status": "not_ready", "database": "unreachable"}),
                (200, {"status": "ready", "database": "reachable"}),
            ],
            "/internal/jobs/news-ingest": [(200, {"status": "completed"})],
        }
    )

    result = _run_workflow(scenario)

    assert result.returncode == 0, result.stdout + result.stderr
    assert scenario.calls[("GET", "/health/live")] == 2
    assert scenario.calls[("GET", "/health/ready")] == 2
    assert scenario.calls[("POST", "/internal/jobs/news-ingest")] == 1
    assert scenario.authorization_headers == [f"Bearer {TEST_TOKEN}"]
    assert "phase=wake attempt=1" in result.stdout
    assert "phase=readiness outcome=application_database_not_ready" in result.stdout
    assert "phase=ingestion attempt=1/2 curl_exit=0 http_status=200" in result.stdout
    assert TEST_TOKEN not in result.stdout + result.stderr


@pytest.mark.parametrize("status", [401, 403, 409, 424, 429, 500, 503])
def test_workflow_preserves_ingestion_http_failure_without_post_replay(status):
    error = {"status": "partial"}
    if status == 424:
        error["provider_failure_details"] = {
            "SPY": {"outcome": "timeout", "exception_type": "ReadTimeout"},
            "BRK.B": {"outcome": "rate_limited", "status_code": 429},
        }
    scenario = _Scenario(
        {
            "/health/live": [(200, {"status": "healthy"})],
            "/health/ready": [(200, {"status": "ready", "database": "reachable"})],
            "/internal/jobs/news-ingest": [
                (status, {"error": error, "status_code": status}),
                (200, {"status": "completed"}),
            ],
        }
    )

    result = _run_workflow(scenario)

    assert result.returncode == 22, result.stdout + result.stderr
    assert scenario.calls[("POST", "/internal/jobs/news-ingest")] == 1
    assert f"phase=ingestion attempt=1/2 curl_exit=22 http_status={status}" in result.stdout
    assert f'"status_code": {status}' in result.stdout
    assert TEST_TOKEN not in result.stdout + result.stderr
    annotation = "::error title=Stocks news ingestion partially failed::"
    if status == 424:
        assert f"{annotation}Failed to fetch news for BRK.B (rate_limited), SPY (timeout)." in result.stdout
    else:
        assert annotation not in result.stdout


def test_workflow_bounds_database_readiness_checks_and_never_posts_when_unready():
    scenario = _Scenario(
        {
            "/health/live": [(200, {"status": "healthy"})],
            "/health/ready": [
                (503, {"status": "not_ready", "database": "unreachable"}),
                (503, {"status": "not_ready", "database": "unreachable"}),
                (503, {"status": "not_ready", "database": "unreachable"}),
            ],
            "/internal/jobs/news-ingest": [(200, {"status": "completed"})],
        }
    )

    result = _run_workflow(scenario)

    assert result.returncode != 0
    assert scenario.calls[("GET", "/health/ready")] == 3
    assert scenario.calls[("POST", "/internal/jobs/news-ingest")] == 0
    assert "phase=readiness outcome=failed attempts=3" in result.stdout


def test_workflow_reports_expected_cadence_noop_as_success():
    scenario = _Scenario(
        {
            "/health/live": [(200, {"status": "healthy"})],
            "/health/ready": [(200, {"status": "ready", "database": "reachable"})],
            "/internal/jobs/news-ingest": [(200, {"status": "skipped_cadence"})],
        }
    )

    result = _run_workflow(scenario)

    assert result.returncode == 0, result.stdout + result.stderr
    assert "phase=ingestion outcome=skipped_cadence" in result.stdout
    assert scenario.calls[("POST", "/internal/jobs/news-ingest")] == 1


def test_workflow_rejects_unexpected_success_body():
    scenario = _Scenario(
        {
            "/health/live": [(200, {"status": "healthy"})],
            "/health/ready": [(200, {"status": "ready", "database": "reachable"})],
            "/internal/jobs/news-ingest": [(200, {"status": "unknown"})],
        }
    )

    result = _run_workflow(scenario)

    assert result.returncode != 0
    assert "phase=ingestion outcome=unexpected_response_body http_status=200" in result.stdout
    assert scenario.calls[("POST", "/internal/jobs/news-ingest")] == 1


def test_workflow_bounds_large_gateway_response_body():
    large_gateway_body = "R" * 20_000
    scenario = _Scenario(
        {
            "/health/live": [
                (502, large_gateway_body),
                (200, {"status": "healthy"}),
            ],
            "/health/ready": [(200, {"status": "ready", "database": "reachable"})],
            "/internal/jobs/news-ingest": [(200, {"status": "completed"})],
        }
    )

    result = _run_workflow(scenario)

    assert result.returncode == 0, result.stdout + result.stderr
    assert "response_body_bytes=20000" in result.stdout
    assert "response body truncated (20000 bytes total)" in result.stdout
    assert result.stdout.count("R") < 9_000


def test_rate_limited_wake_backs_off_without_logging_challenge():
    scenario = _Scenario({
        "/health/live": [(429, "challenge-token")] * 2 + [(200, {"status": "healthy"})],
        "/health/ready": [(200, {"status": "ready"})],
        "/internal/jobs/news-ingest": [(200, {"status": "completed"})],
    })
    scenario.retry_after = "45"
    result = _run_workflow(scenario, simulate_time=True)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "backoff_seconds=45" in result.stdout
    assert "backoff_seconds=90" in result.stdout
    assert "challenge-token" not in result.stdout
    assert scenario.calls[("POST", "/internal/jobs/news-ingest")] == 1


@pytest.mark.parametrize("retry_after,attempts", [(None, 4), ("600", 1)])
def test_persistent_rate_limit_stops_before_post(retry_after, attempts):
    scenario = _Scenario({"/health/live": [(429, "Too Many Requests")] * 5})
    scenario.retry_after = retry_after
    result = _run_workflow(scenario, simulate_time=True)
    assert result.returncode != 0
    assert "::error title=Stocks API rate limited" in result.stdout
    assert scenario.calls == {("GET", "/health/live"): attempts}


def test_render_wake_can_recover_after_normal_deadline():
    scenario = _Scenario({
        "/health/live": [(503, ""), (200, {"status": "healthy"})],
        "/health/ready": [(200, {"status": "ready"})],
        "/internal/jobs/news-ingest": [(200, {"status": "completed"})],
    })
    scenario.render_routing = "hibernate-wake-error"
    result = _run_workflow(scenario, simulate_time=True)
    assert result.returncode == 0, result.stdout + result.stderr
    assert scenario.calls[("POST", "/internal/jobs/news-ingest")] == 1


@pytest.mark.parametrize("routing,limit,attempts", [(None, 300, 2), ("hibernate-wake-error", 300, 2)])
def test_wake_outage_stays_bounded_and_never_posts(routing, limit, attempts):
    scenario = _Scenario({"/health/live": [(503, "")] * 3})
    scenario.render_routing = routing
    result = _run_workflow(scenario, simulate_time=True)
    assert result.returncode != 0
    assert f"phase=wake outcome=timeout hard_limit_seconds={limit}" in result.stdout
    assert scenario.calls == {("GET", "/health/live"): attempts}
    assert "::error title=Stocks API unavailable" in result.stdout


def test_empty_503_slows_probes_even_without_render_header():
    scenario = _Scenario({
        "/health/live": [(503, "")] * 10,
    })
    result = _run_workflow(scenario, simulate_time=True, health_delay=10)
    assert result.returncode != 0
    assert result.stdout.count("sleep=30") == 10
    assert scenario.calls == {("GET", "/health/live"): 10}


def test_workflow_uses_only_get_preflights_and_has_no_post_retry_flags():
    script = _workflow_script()

    assert 'while [ "$readiness_attempt" -le 3 ]' in script
    assert script.count("--request POST") == 1
    assert "--request HEAD" not in script
    assert "--retry " not in script
    assert "--retry-all-errors" not in script


def _timeout_summary():
    return {
        "status": "partial", "error_code": "provider_timeout",
        "symbols_attempted": 3, "symbols_successful": 0,
        "provider_requests": 9, "provider_timeouts": 9, "provider_successes": 0,
        "provider_failures": 0, "provider_rate_limits": 0,
        "articles_inserted": 0, "articles_returned": 0,
        "provider_failure_details": {
            ticker: {"outcome": "timeout"} for ticker in ("SPY", "QQQ", "IWM")
        },
    }


def _ingestion_scenario(*responses):
    return _Scenario({
        "/health/live": [(200, {"status": "healthy"})],
        "/health/ready": [(200, {"status": "ready"})],
        "/internal/jobs/news-ingest": list(responses),
    })


@pytest.mark.parametrize("status", ["completed", "skipped_cadence", "partial"])
def test_timeout_recovery_requires_completed_second_attempt(status):
    failure = (424, {"error": _timeout_summary()})
    scenario = _ingestion_scenario(
        failure, failure if status == "partial" else (200, {"status": status})
    )
    result = _run_workflow(scenario, simulate_time=True)
    assert (result.returncode == 0) == (status == "completed"), result.stdout + result.stderr
    assert "Retried after 120 seconds" in scenario.summary
    if status == "partial":
        assert "Finnhub timed out" in scenario.summary
        assert "Articles saved: 0" in scenario.summary
        assert "SPY: timeout" in scenario.summary
    assert result.stdout.count("sleep=120") == 1
    assert result.stdout.count("::warning title=Finnhub timeout") == 1
    assert ("::notice title=Finnhub recovered" in result.stdout) == (status == "completed")
    assert ("::error title=Stocks news ingestion partially failed" in result.stdout) == (status == "partial")
    assert scenario.authorization_headers == [f"Bearer {TEST_TOKEN}"] * 2
    assert TEST_TOKEN not in result.stdout + result.stderr


@pytest.mark.parametrize("change", [
    {"articles_inserted": 1}, {"symbols_successful": 1}, {"provider_rate_limits": 1},
    {"provider_timeouts": 8}, {"symbols_attempted": 4}, {"provider_failure_details": {}},
])
def test_never_replay_incomplete_or_mixed_timeout_summary(change):
    scenario = _ingestion_scenario((424, {"error": {**_timeout_summary(), **change}}))
    result = _run_workflow(scenario, simulate_time=True)
    assert result.returncode == 22
    assert len(scenario.authorization_headers) == 1


@pytest.mark.parametrize("index,kind", [(0, "hourly"), (1, "quarter_hour"), (2, "quarter_hour")])
def test_offset_schedule_preserves_trigger_kind_and_reports_gap(index, kind):
    schedules = [line.split('"')[1] for line in WORKFLOW_PATH.read_text().splitlines() if "- cron:" in line]
    assert schedules == ["7 * * * *", "22,37,52 8-23 * * 1-5", "22,37,52 0 * * 2-6"]
    scenario = _ingestion_scenario((200, {
        "status": "completed", "lookback_minutes": 247, "recovery_mode": "recovery",
    }))
    result = _run_workflow(scenario, schedule=schedules[index])
    assert result.returncode == 0, result.stdout + result.stderr
    assert scenario.post_target == f"/internal/jobs/news-ingest?trigger_kind={kind}"
    assert "::warning title=News ingestion gap" in result.stdout

@pytest.mark.parametrize("kind,query", [
    ("manual", "force=true"), ("hourly", "trigger_kind=hourly"), ("quarter_hour", "trigger_kind=quarter_hour"),
])
def test_dispatch_respects_cadence(kind, query):
    scenario = _ingestion_scenario((200, {"status": "completed", "articles_inserted": 12}))
    result = _run_workflow(scenario, kind=kind)
    assert result.returncode == 0, result.stderr
    assert scenario.post_target == "/internal/jobs/news-ingest?" + query
    assert "Articles saved: 12" in scenario.summary
