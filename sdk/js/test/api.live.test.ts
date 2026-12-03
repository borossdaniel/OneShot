// Live tests against https://api.qurren.com (or QURREN_BASE_URL). Run: npm run test:live
// The free tests always run. Paid tests (5 billed calls; usage is free) run only when QURREN_API_KEY is set.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Qurren, QurrenError } from "../src/index.ts";

const hasKey = Boolean(process.env.QURREN_API_KEY);
const paid = { skip: hasKey ? false : "QURREN_API_KEY not set" };

test("GET /v1 (free, no key)", async () => {
  const info = await new Qurren({ apiKey: "" }).info();
  assert.equal(info.name, "Qurren API");
  assert.equal(typeof info.freeCalls, "number");
  const ids = info.endpoints.map((e) => e.id);
  for (const id of ["facts", "packages", "check"]) assert.ok(ids.includes(id), `endpoint ${id} listed`);
  for (const e of info.endpoints) assert.equal(typeof e.pricePerCallEur, "number");
});

test("paid endpoint without a key: 401 missing_key (free)", async () => {
  const e = await new Qurren({ apiKey: "", maxRetries: 0 }).facts().catch((x) => x);
  assert.ok(e instanceof QurrenError);
  assert.equal(e.status, 401);
  assert.equal(e.code, "missing_key");
});

test("malformed key: 401 invalid_key (free)", async () => {
  const q = new Qurren({ apiKey: "not-a-key", maxRetries: 0 });
  await assert.rejects(q.facts(), { status: 401, code: "invalid_key" });
  // /v1/usage answers missing_key (not invalid_key) for a key that isn't in the qk_ format (API as of 3 Dec 2026).
  await assert.rejects(q.usage(), { status: 401 });
});

test("facts(runtimes)", paid, async () => {
  const f = await new Qurren().facts("runtimes");
  assert.equal(f.topic, "runtimes");
  assert.equal(typeof f.runtimes?.node?.ltsMajor, "number");
});

test("package(@supabase/supabase-js) and pypi", paid, async () => {
  const q = new Qurren();
  const p = await q.package("@supabase/supabase-js");
  assert.equal(p.package, "@supabase/supabase-js");
  assert.equal(p.exists, true);
  const py = await q.package("pydantic", { ecosystem: "pypi" });
  assert.equal(py.ecosystem, "pypi");
});

test("check() with files and with a manifest", paid, async () => {
  const q = new Qurren();
  const a = await q.check({ "package.json": '{"dependencies":{"zod":"^3.0.0"}}' });
  assert.equal(a.summary.filesChecked, 1);
  const b = await q.check({ manifest: { dependencies: { zod: "^3.0.0" } } });
  assert.equal(typeof b.ok, "boolean");
});

test("usage()", paid, async () => {
  const u = await new Qurren().usage();
  assert.match(u.month, /^\d{4}-\d{2}$/);
});
