// Unit tests with a mocked fetch: no network. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { Qurren, QurrenError, packagePath, parseRetryAfter } from "../src/index.ts";

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> } | Error;
type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

const KEY = "qk_test_" + "a".repeat(32);

function mock(...replies: Reply[]) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const fetchMock = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: String(init.method),
      headers: init.headers as Record<string, string>,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    const r = replies.shift();
    if (!r) throw new Error("no more mocked replies");
    if (r instanceof Error) throw r;
    const body = typeof r.body === "string" ? r.body : JSON.stringify(r.body ?? {});
    return new Response(body, { status: r.status ?? 200, headers: { "content-type": "application/json", ...r.headers } });
  }) as typeof fetch;
  const client = new Qurren({
    apiKey: KEY,
    baseUrl: "https://api.example.test/",
    fetch: fetchMock,
    sleep: async (ms) => void sleeps.push(ms),
  });
  return { client, calls, sleeps };
}

const err = (code: string, message = code) => ({ error: { code, message, docs: "/docs" } });

test("info() calls GET /v1 and returns the body", async () => {
  const info = { name: "Qurren API", docs: "/docs", auth: "Authorization: Bearer qk_…", freeCalls: 100, endpoints: [] };
  const { client, calls } = mock({ body: info });
  assert.deepEqual(await client.info(), info);
  assert.equal(calls[0].url, "https://api.example.test/v1");
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].headers.authorization, `Bearer ${KEY}`);
});

test("no key: no Authorization header", async () => {
  const calls: Call[] = [];
  const client = new Qurren({
    apiKey: "",
    baseUrl: "https://api.example.test",
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, method: String(init.method), headers: init.headers as Record<string, string>, body: undefined });
      return new Response("{}", { status: 200 });
    }) as typeof fetch,
  });
  await client.info();
  assert.equal(calls[0].headers.authorization, undefined);
});

test("facts() sends the topic, or none", async () => {
  const { client, calls } = mock({ body: { topic: "models" } }, { body: { topic: "all" } });
  await client.facts("models");
  await client.facts();
  assert.equal(calls[0].url, "https://api.example.test/v1/facts?topic=models");
  assert.equal(calls[1].url, "https://api.example.test/v1/facts");
});

test("facts() reads usage headers into lastCall", async () => {
  const { client } = mock({
    body: { topic: "all" },
    headers: { "x-qurren-billed": "0", "x-qurren-free-calls-left": "97", "x-ratelimit-limit": "600", "x-ratelimit-remaining": "599" },
  });
  await client.facts();
  assert.deepEqual(client.lastCall, { status: 200, billed: false, freeCallsLeft: 97, rateLimit: 600, rateLimitRemaining: 599 });
});

test("package(): scoped npm names keep their slash and @", async () => {
  const { client, calls } = mock({ body: { package: "@supabase/supabase-js" } }, { body: {} }, { body: {} });
  await client.package("@supabase/supabase-js");
  await client.package("pydantic", { ecosystem: "pypi" });
  await client.package("pypi:requests");
  assert.equal(calls[0].url, "https://api.example.test/v1/packages/@supabase/supabase-js");
  assert.equal(calls[1].url, "https://api.example.test/v1/packages/pydantic?ecosystem=pypi");
  assert.equal(calls[2].url, "https://api.example.test/v1/packages/pypi%3Arequests");
});

test("packagePath() encodes each segment", () => {
  assert.equal(packagePath("zod"), "zod");
  assert.equal(packagePath(" @types/node "), "@types/node");
  assert.equal(packagePath("a b?c"), "a%20b%3Fc");
  assert.throws(() => mock().client.package(""), TypeError);
});

test("check(): files as an object", async () => {
  const { client, calls } = mock({ body: { ok: true } });
  const files = { "package.json": '{"dependencies":{"zod":"^3.0.0"}}', "src/a.ts": "x" };
  await client.check(files);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].url, "https://api.example.test/v1/check");
  assert.equal(calls[0].headers["content-type"], "application/json");
  assert.deepEqual(calls[0].body, { files });
});

test("check(): files as an array", async () => {
  const { client, calls } = mock({ body: { ok: true } });
  const files = [{ path: "requirements.txt", content: "openai==1.0.0\n" }];
  await client.check(files);
  assert.deepEqual(calls[0].body, { files });
});

test("check(): manifest, files wrapper, and a file literally named 'manifest'", async () => {
  const { client, calls } = mock({ body: {} }, { body: {} }, { body: {} });
  const manifest = { dependencies: { openai: "^4.0.0" } };
  await client.check({ manifest });
  await client.check({ files: { "a.txt": "x" }, manifest });
  await client.check({ manifest: "a file whose path is manifest" });
  assert.deepEqual(calls[0].body, { manifest });
  assert.deepEqual(calls[1].body, { files: { "a.txt": "x" }, manifest });
  assert.deepEqual(calls[2].body, { files: { manifest: "a file whose path is manifest" } });
});

test("usage() calls GET /v1/usage", async () => {
  const { client, calls } = mock({ body: { month: "2026-12", monthlyCap: null } });
  const u = await client.usage();
  assert.equal(u.month, "2026-12");
  assert.equal(calls[0].url, "https://api.example.test/v1/usage");
});

test("400 validation error: thrown at once, not retried", async () => {
  const { client, calls } = mock({ status: 400, body: err("bad_topic", "topic must be one of: all, models") });
  // @ts-expect-error a wrong topic on purpose
  const e = await client.facts("nope").catch((x) => x);
  assert.ok(e instanceof QurrenError);
  assert.equal(e.status, 400);
  assert.equal(e.code, "bad_topic");
  assert.equal(e.message, "topic must be one of: all, models");
  assert.equal(e.docs, "/docs");
  assert.equal(e.retryAfter, null);
  assert.equal(calls.length, 1);
});

test("401 missing or invalid key", async () => {
  const { client, calls } = mock({ status: 401, body: err("missing_key") }, { status: 401, body: err("invalid_key") });
  await assert.rejects(client.usage(), { name: "QurrenError", status: 401, code: "missing_key" });
  await assert.rejects(client.facts(), { status: 401, code: "invalid_key" });
  assert.equal(calls.length, 2);
});

test("402 need_card: not retried", async () => {
  const { client, calls } = mock({ status: 402, body: err("need_card"), headers: { "x-qurren-free-calls-left": "0" } });
  await assert.rejects(client.check({ "package.json": "{}" }), { status: 402, code: "need_card" });
  assert.equal(calls.length, 1);
  assert.equal(client.lastCall?.freeCallsLeft, 0);
});

test("429 with Retry-After: waits that long, then succeeds", async () => {
  const { client, calls, sleeps } = mock(
    { status: 429, body: err("rate_limited"), headers: { "retry-after": "3" } },
    { body: { topic: "all" } },
  );
  const r = await client.facts();
  assert.equal(r.topic, "all");
  assert.equal(calls.length, 2);
  assert.deepEqual(sleeps, [3000]);
});

test("429 three times: two retries, then the error with retryAfter", async () => {
  const r429 = { status: 429, body: err("rate_limited"), headers: { "retry-after": "1" } };
  const { client, calls, sleeps } = mock(r429, r429, r429);
  const e = await client.facts().catch((x) => x);
  assert.ok(e instanceof QurrenError);
  assert.equal(e.code, "rate_limited");
  assert.equal(e.retryAfter, 1);
  assert.equal(calls.length, 3);
  assert.deepEqual(sleeps, [1000, 1000]);
});

test("Retry-After over 60 s is not waited out", async () => {
  const { client, calls, sleeps } = mock({ status: 429, body: err("rate_limited"), headers: { "retry-after": "120" } });
  await assert.rejects(client.facts(), { status: 429, retryAfter: 120 });
  assert.equal(calls.length, 1);
  assert.deepEqual(sleeps, []);
});

test("5xx: backoff and retry, then success", async () => {
  const { client, calls, sleeps } = mock({ status: 502, body: err("upstream_failed") }, { status: 503, body: err("unavailable"), headers: { "retry-after": "5" } }, { body: { ok: true } });
  const r = await client.check([{ path: "package.json", content: "{}" }]);
  assert.equal(r.ok, true);
  assert.equal(calls.length, 3);
  assert.equal(sleeps.length, 2);
  assert.ok(sleeps[0] >= 500 && sleeps[0] < 750, `first backoff ${sleeps[0]}`);
  assert.equal(sleeps[1], 5000);
  assert.deepEqual(calls[2].body, calls[0].body);
});

test("5xx every time: gives up after 2 retries", async () => {
  const r = { status: 500, body: "<html>oops</html>" };
  const { client, calls } = mock(r, r, r);
  const e = await client.info().catch((x) => x);
  assert.equal(e.status, 500);
  assert.equal(e.code, "http_500");
  assert.match(e.message, /oops/);
  assert.equal(calls.length, 3);
});

test("maxRetries: 0 turns retries off", async () => {
  const calls: string[] = [];
  const client = new Qurren({
    apiKey: KEY,
    maxRetries: 0,
    fetch: (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify(err("unavailable")), { status: 503 });
    }) as typeof fetch,
  });
  await assert.rejects(client.info(), { status: 503, code: "unavailable" });
  assert.equal(calls.length, 1);
});

test("network error: status 0, not retried", async () => {
  const { client, calls } = mock(new TypeError("fetch failed"));
  await assert.rejects(client.info(), { status: 0, code: "network_error" });
  assert.equal(calls.length, 1);
});

test("timeout: status 0, code timeout", async () => {
  const client = new Qurren({
    timeoutMs: 20,
    fetch: ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as typeof fetch,
  });
  await assert.rejects(client.info(), { status: 0, code: "timeout" });
});

test("parseRetryAfter: seconds and HTTP dates", () => {
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter("7"), 7);
  assert.equal(parseRetryAfter("garbage"), null);
  const now = Date.parse("2026-12-03T12:00:00Z");
  assert.equal(parseRetryAfter("Thu, 03 Dec 2026 12:00:10 GMT", now), 10);
});

test("base URL from options, trailing slash dropped", () => {
  assert.equal(new Qurren({ baseUrl: "http://localhost:3000///", fetch: globalThis.fetch }).baseUrl, "http://localhost:3000");
});
