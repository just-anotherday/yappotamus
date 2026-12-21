const endpoint = "https://api.github.com/repos/just-anotherday/yappotamus/actions/workflows/stocks-news-ingest.yml/dispatches";
const eastern = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", weekday: "short", hour: "2-digit", hourCycle: "h23",
});

export function triggerKind(time) {
  const minute = new Date(time).getUTCMinutes();
  if (minute === 7) return "hourly";
  if (![22, 37, 52].includes(minute)) return null;
  const { weekday, hour } = Object.fromEntries(
    eastern.formatToParts(time).map(({ type, value }) => [type, value])
  );
  return !["Sat", "Sun"].includes(weekday) && +hour >= 4 && +hour < 20 ? "quarter_hour" : null;
}

export async function dispatch(time, env, request = fetch) {
  const trigger = triggerKind(time);
  if (!trigger) return;
  if (!env.GITHUB_DISPATCH_TOKEN) throw new Error("Missing GITHUB_DISPATCH_TOKEN");
  // A lost response may already have queued a run. Never blindly replay dispatches.
  const response = await request(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: "Bearer " + env.GITHUB_DISPATCH_TOKEN,
      Accept: "application/vnd.github+json",
      "User-Agent": "yapvibes-news-scheduler",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: "main", inputs: { trigger } }),
  });
  if (!response.ok) {
    const hint = [401, 403].includes(response.status) ? "Check token expiry and Actions write access."
      : "Check workflow availability, branch and dispatch inputs.";
    throw new Error("GitHub dispatch failed for " + trigger + " (HTTP " + response.status + "). " + hint);
  }
  console.log({ event: "dispatch_accepted", trigger, scheduled: new Date(time).toISOString() });
}

export default {
  async scheduled(event, env) {
    await dispatch(event.scheduledTime, env);
  },
};
