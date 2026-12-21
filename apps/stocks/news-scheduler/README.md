# Stocks news scheduling and alerts

Cloudflare Cron chooses the time. GitHub Actions owns Render wake-up, readiness,
ingestion, delayed recovery and email. This keeps the API job token in Actions.
There is no public Worker endpoint. The Worker uses the scheduled timestamp in
New York time, including daylight saving changes. It dispatches on minute 07
every hour and adds 22, 37 and 52 from 04:00 through 19:59 on weekdays.

## Activation

1. Merge the workflow, reporter and Worker changes to main together. Leave
   `NEWS_SCHEDULER` unset until the checks below pass. The repository continues
   to use its native cron while you prepare Cloudflare.
2. In [Actions secrets](https://github.com/just-anotherday/yappotamus/settings/secrets/actions),
   keep `STOCKS_API_URL` and `STOCKS_INTERNAL_JOB_TOKEN`. Add the following
   repository secrets. Values in Supabase do not transfer to GitHub.
   - `RESEND_API_KEY` — a sending-only [Resend key](https://resend.com/api-keys)
     scoped to the verified sender domain.
   - `NEWS_ALERT_FROM` — a sender on that domain.
   - `NEWS_ALERT_TO` — the approved Outlook recipient.
3. Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new)
   for just-anotherday/yappotamus only. Select Actions read and write for
   [workflow dispatch](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event).
   Set an expiration and plan rotation. Store it only in the Worker secret
   prompt. Never commit credentials or put them in command arguments.
4. From this directory, run the following commands. Verify the Cloudflare
   account before deploying. Finish the browser authorization when prompted.

   ```sh
   wrangler login
   wrangler whoami
   node --test worker.test.mjs
   wrangler deploy --dry-run
   wrangler deploy
   wrangler secret put GITHUB_DISPATCH_TOKEN
   wrangler tail
   ```

5. Look for `dispatch_accepted` on an eligible slot and verify the matching
   [Actions run](https://github.com/just-anotherday/yappotamus/actions/workflows/stocks-news-ingest.yml).
   It should skip the ingest job before handoff. Wait for any existing ingestion
   to finish. Set [Actions variable](https://github.com/just-anotherday/yappotamus/settings/variables/actions)
   `NEWS_SCHEDULER` to `cloudflare`. The next Worker dispatch should run the
   job and native schedule events should skip it. Verify the completed summary
   and checkpoint before considering the migration successful.
6. To roll back, remove the variable. Confirm the next native job runs, then
   remove the Worker cron trigger. Manual recovery uses Run workflow on main
   with the default manual input and bypasses cadence in either mode.

## Notifications

For a failed collection, expect a subject such as
`[Stocks news] Failed - Finnhub timed out`. The plain-text message includes
the phase, HTTP status, attempts, available ticker and article counts, next
check and run link. Recovery sends one message after a successful delayed retry
or the next completed collection following failure. The check looks back up
to 30 completed runs and ignores cadence skips. Routine successes stay quiet.
GitHub's own subscription emails remain separate.

Check the email step for missing secrets or Resend delivery errors. Missing
secrets produce a warning so collection can continue during setup. A rejected
send fails the notification step. The run summary is independent of email.
No Actions email can be sent if dispatch itself fails, a runner never starts,
checkout fails or the job is forcibly terminated. Monitor Worker errors and
token expiration in Cloudflare. A dispatch acceptance alone does not confirm
ingestion. See the [operating notes](../DEPLOYMENT.md#scheduled-article-collection).
