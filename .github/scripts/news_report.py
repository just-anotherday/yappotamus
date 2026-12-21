"""Format only allowlisted job metrics. Never send raw responses or credentials."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import urllib.request


def report(phase, http, attempt, code, payload, recovered=False):
    data = payload if isinstance(payload, dict) else {}
    data = data.get("error", data.get("detail", data))
    data = data if isinstance(data, dict) else {}
    failure = code != 0
    title = {
        "configuration": "Missing API URL or internal job token",
        "wake": "API failed to wake",
        "readiness": "Database readiness check failed",
        "ingestion": "Ingestion failed",
    }[phase]
    advice = "Check Render service events and application logs."
    if phase == "configuration":
        advice = "Check the two Stocks repository secrets."
    elif phase == "wake" and http == "429":
        title = "API wake rate limited"
    elif phase == "readiness":
        if data.get("database") != "unreachable":
            title = "API readiness check failed"
        advice = "Check database connectivity and the readiness endpoint."
    elif phase == "ingestion":
        title = {
            "401": "Ingestion authentication failed",
            "403": "Ingestion access denied",
            "409": "Another ingestion holds the lease",
            "424": "News provider partially failed",
            "000": "Ingestion response lost",
        }.get(http, title)
        if http == "424":
            title = {"provider_timeout": "Finnhub timed out",
                     "provider_rate_limited": "Finnhub rate limited"}.get(str(data.get("error_code")), title)
            advice = "Check Finnhub availability and quota. The checkpoint stays unchanged."
        elif http in ("401", "403"):
            advice = "Check that the GitHub and Render job tokens match."
        else:
            advice = "Check the ingestion lease and backend logs before replaying."
    if not failure:
        title = "Ingestion completed" if data.get("status") == "completed" else "Skipped by cadence guard"
        advice = "No action required."
    lines = [f"Phase: {phase} | HTTP {http} | Attempts: {attempt}"]
    if recovered or (phase == "ingestion" and attempt == 2):
        lines.append("All ticker requests timed out on the first attempt. Retried after 120 seconds.")
    if phase != "ingestion":
        lines.append("No ingestion POST sent.")
    else:
        for key, label in (
            ("symbols_successful", "Tickers successful"), ("tickers", "Tickers configured"),
            ("symbols_attempted", "Tickers attempted"), ("symbols_failed", "Failed or skipped"),
            ("tickers_skipped_provider_timeout", "Skipped after timeouts"),
            ("provider_timeouts", "Timeouts"), ("provider_retries", "Provider retries"),
            ("articles_inserted", "Articles saved"), ("lookback_minutes", "Lookback in minutes"),
        ):
            if type(data.get(key)) is int:
                lines.append(f"{label}: {data[key]}")
        failures = data.get("provider_failure_details")
        if isinstance(failures, dict):
            for symbol, item in list(failures.items())[:30]:
                outcome = item.get("outcome") if isinstance(item, dict) else None
                if re.fullmatch(r"[A-Z0-9.-]{1,15}", symbol):
                    safe = outcome if outcome in ("timeout", "rate_limited", "failure") else "failed"
                    lines.append(f"{symbol}: {safe}")
        if failure and type(data.get("articles_inserted")) is not int:
            lines.append("Articles saved: unknown. The server may still be processing.")
    lines.append(advice)
    return {"title": title, "body": "\n".join(lines), "failed": failure,
            "completed": not failure and data.get("status") == "completed", "retried": recovered}


def record(args):
    phase, status, attempt, code, path = args
    try:
        payload = json.loads(Path(path).read_bytes())
    except (OSError, ValueError):
        payload = {}
    result = report(phase, status, int(attempt), int(code), payload, phase == "ingestion" and attempt == "2")
    Path(os.environ["RUNNER_TEMP"], "news-result.json").write_text(json.dumps(result))
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
        print("## " + result["title"] + "\n\n```\n" + result["body"] + "\n```", file=out)
    if result["completed"]:
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            print("completed=true", file=out)
    if result["failed"]:
        print("::error title=Stocks news::" + result["title"] + " (HTTP " + status + ")")


def previous_failure():
    repo = os.environ["GITHUB_REPOSITORY"]
    def api(path):
        return json.loads(subprocess.check_output(["gh", "api", f"repos/{repo}/actions/{path}"], timeout=20))
    if int(os.environ["GITHUB_RUN_ATTEMPT"]) > 1:
        run_id = os.environ["GITHUB_RUN_ID"]
        last_attempt = int(os.environ["GITHUB_RUN_ATTEMPT"]) - 1
        if api(f"runs/{run_id}/attempts/{last_attempt}")["conclusion"] == "failure":
            return True
    # Ignore cancelled runs, inactive scheduler slots and cadence no-ops.
    runs = api("workflows/stocks-news-ingest.yml/runs?branch=main&status=completed&per_page=30")
    for run in runs["workflow_runs"]:
        if str(run["id"]) == os.environ["GITHUB_RUN_ID"]:
            continue
        if run["conclusion"] == "failure":
            return True
        if run["conclusion"] == "success":
            jobs = api(f"runs/{run['id']}/jobs")["jobs"]
            if any(step["name"] == "Checkpoint advanced" and step["conclusion"] == "success"
                   for job in jobs for step in (job.get("steps") or [])):
                return False
            if not any(step["name"] == "Checkpoint advanced" for job in jobs for step in (job.get("steps") or [])):
                return False
    return False


def notify():
    env = os.environ
    path = Path(env["RUNNER_TEMP"], "news-result.json")
    result = json.loads(path.read_text()) if path.exists() else {
        "failed": True, "title": "Job stopped before reporting", "body": "Check runner and setup logs."}
    if not result["failed"] and not result["completed"]:
        return
    if not all(env.get(k) for k in ("RESEND_API_KEY", "NEWS_ALERT_FROM", "NEWS_ALERT_TO")):
        print("::warning::Direct news email is not configured. Check Resend and alert secrets.")
        return
    if not (result["failed"] or result["retried"] or previous_failure()):
        return
    state = "Failed" if result["failed"] else "Recovered"
    run = env["GITHUB_RUN_ID"]
    link = f"https://github.com/{env['GITHUB_REPOSITORY']}/actions/runs/{run}"
    message = {"from": env["NEWS_ALERT_FROM"], "to": [env["NEWS_ALERT_TO"]],
               "subject": f"[Stocks news] {state} - {result['title']}",
               "text": result["body"] + "\n\n" + link}
    request = urllib.request.Request("https://api.resend.com/emails", data=json.dumps(message).encode(),
        headers={"Authorization": "Bearer " + env["RESEND_API_KEY"], "Content-Type": "application/json",
                 "User-Agent": "YapVibes-News", "Idempotency-Key": f"news-{run}-{env['GITHUB_RUN_ATTEMPT']}"})
    with urllib.request.urlopen(request, timeout=15) as response:
        if not json.load(response).get("id"):
            raise RuntimeError("Email delivery was not acknowledged")


if __name__ == "__main__":
    if sys.argv[1] == "record":
        record(sys.argv[2:])
    else:
        notify()
