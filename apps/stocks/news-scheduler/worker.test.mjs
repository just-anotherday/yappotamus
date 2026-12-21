import test from "node:test";
import assert from "node:assert/strict";
import { dispatch, triggerKind } from "./worker.mjs";

test("New York trading hours include 04:00 and exclude 20:00 across DST", () => {
  for (const [day, offset] of [["2026-07-06", 4], ["2026-12-21", 5]]) {
    const start = Date.parse(day + "T00:00Z") + offset * 3600000;
    let counts = { hourly: 0, quarter_hour: 0 };
    for (let m = 0; m < 1440; m++) {
      const kind = triggerKind(start + m * 60000);
      if (kind) counts[kind]++;
    }
    assert.deepEqual(counts, { hourly: 24, quarter_hour: 48 });
    assert.equal(triggerKind(start + 232 * 60000), null);
    assert.equal(triggerKind(start + 262 * 60000), "quarter_hour");
    assert.equal(triggerKind(start + 1192 * 60000), "quarter_hour");
    assert.equal(triggerKind(start + 1222 * 60000), null);
  }
  assert.equal(triggerKind(Date.parse("2026-12-19T00:52Z")), "quarter_hour");
  assert.equal(triggerKind(Date.parse("2026-12-19T17:22Z")), null);
});

test("only dispatch eligible slots on main, with no forced runs", async () => {
  let calls = 0;
  const request = async (url, options) => {
    calls++;
    assert.ok(url.endsWith("/stocks-news-ingest.yml/dispatches"));
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "Bearer test");
    assert.deepEqual(JSON.parse(options.body), {ref: "main", inputs: {trigger: "hourly"}});
    return new Response(null, {status: 204});
  };
  for (const minute of ["07","22","37","52"]) {
    await dispatch(Date.parse("2026-12-20T17:" + minute + "Z"), {GITHUB_DISPATCH_TOKEN:"test"}, request);
  }
  assert.equal(calls, 1);
});

test("fail visibly without leaking API response or repeating uncertain dispatch", async () => {
  let calls = 0;
  const time = Date.parse("2026-12-20T17:07Z");
  await assert.rejects(dispatch(time, {}), /Missing/);
  await assert.rejects(dispatch(time, {GITHUB_DISPATCH_TOKEN:"test"}, async () => {
    calls++;
    return new Response("private response", {status:403});
  }), /HTTP 403.*Actions write access\.$/);
  assert.equal(calls, 1);
});
