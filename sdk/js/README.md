# Qurren SDK for JavaScript and TypeScript

A small typed client for the [Qurren API](https://www.qurren.com/docs) (`https://api.qurren.com`): live facts for coding
agents, package lookups and project checks. Zero runtime dependencies; uses the global `fetch`. ESM, Node 22+
(current Node LTS is 26), also Deno and Bun.

> **Not published yet.** `@qurren/sdk` is a placeholder name and `package.json` has `"private": true`: Daniel picks the
> final name before publishing. Types were matched by hand to the API docs and source on **3 Dec 2026**. Once the API
> serves `https://api.qurren.com/openapi.json`, regenerate or verify the types against it.

## Install from source

```sh
cd sdk/js
npm install          # dev dependency only: typescript (also builds dist/)
npm run build        # dist/index.js + dist/index.d.ts
```

Then in your project: `npm install /path/to/sdk/js`.

## Quickstart

```ts
import { readFile } from "node:fs/promises";
import { Qurren } from "@qurren/sdk";

const qurren = new Qurren(); // reads QURREN_API_KEY from the environment
const report = await qurren.check({ "package.json": await readFile("package.json", "utf8") });
if (!report.ok) console.log(report.outdated, report.findings);
```

Options: `new Qurren({ apiKey, baseUrl, timeoutMs, maxRetries, fetch })`.

| Option | Default |
| --- | --- |
| `apiKey` | `process.env.QURREN_API_KEY` |
| `baseUrl` | `process.env.QURREN_BASE_URL`, then `https://api.qurren.com` |
| `timeoutMs` | `60000` per attempt |
| `maxRetries` | `2` (0 to 2) |
| `fetch` | global `fetch` |

Pricing: 100 free calls per account, then €0.005 per call for facts, packages and check. `info()` and `usage()` are free.
Keep keys on the server.

## Methods

### `info()` — free, no key

```ts
const info = await qurren.info();
info.endpoints; // [{ id: "facts", method: "GET", path: "/v1/facts", pricePerCallEur: 0.005 }, …]
```

### `facts(topic?)`

`topic` is `"all"` (default: everything except retirements), `"models"`, `"runtimes"`, `"github-actions"` or `"retirements"`.

```ts
const { models } = await qurren.facts("models");
models?.anthropic.newest; // ["claude-opus-5-5", …]
const { runtimes } = await qurren.facts("runtimes");
runtimes?.node?.githubActions; // "node-version: 26"
```

### `package(name, { ecosystem? })`

Scoped npm names work as they are (`/` is kept in the path). `ecosystem` is `"npm"` (default) or `"pypi"`.

```ts
const p = await qurren.package("@supabase/supabase-js");
p.install;    // "npm install @supabase/supabase-js@latest"
p.agentNotes; // known mistakes agents make with it
const py = await qurren.package("pydantic", { ecosystem: "pypi" });
if (!py.exists) console.log("no such package"); // still a 200
```

### `check(files | { manifest })`

```ts
await qurren.check({ "package.json": "…", ".github/workflows/ci.yml": "…" });  // { path: content }
await qurren.check([{ path: "requirements.txt", content: "openai==1.0.0\n" }]); // [{ path, content }]
await qurren.check({ manifest: { dependencies: { zod: "^3.0.0" } } });          // a package.json object
```

Limits: 500 files, 512 KB per file, 3 MB in all. Don't send `node_modules`.

### `usage()` — free

```ts
const u = await qurren.usage();
u.billedThisMonth; u.costEurThisMonth; u.freeLeft;
```

### Usage headers

After every call, `qurren.lastCall` holds `{ status, billed, freeCallsLeft, rateLimit, rateLimitRemaining }` from the
`x-qurren-*` and `x-ratelimit-*` headers.

## Errors and retries

Every non-200 answer throws a `QurrenError` with `status`, `code` (stable, from the API), `message`, `retryAfter`
(seconds, from `Retry-After`) and `docs`. Timeouts and network failures throw with `status: 0` and code `timeout` or
`network_error`. Error calls are never billed.

```ts
import { QurrenError } from "@qurren/sdk";
try {
  await qurren.facts();
} catch (e) {
  if (e instanceof QurrenError && e.code === "need_card") console.log("Add a card in the dashboard");
  else throw e;
}
```

| Status | Codes |
| --- | --- |
| 400 | `bad_name` `bad_topic` `bad_ecosystem` `bad_files` `bad_manifest` `bad_path` `bad_json` `bad_body` `no_files` `duplicate_path` |
| 401 | `missing_key` `invalid_key` `key_expired` |
| 402 | `need_card` `payment_issue` `cap_reached` |
| 403 | `blocked` |
| 413 | `too_large` `too_many_files` `file_too_large` |
| 429 | `rate_limited` |
| 502 / 503 | `upstream_failed` / `unavailable` |

The client retries only on 429 and 5xx, at most 2 times. It waits `Retry-After` seconds when the API sends it
(and gives up at once if that is over 60 s), otherwise 0.5 s then 1 s plus a little jitter.

## Examples

Run from `sdk/js` (Node 22.18+ runs the `.ts` files directly):

- `node examples/info.ts` — free, no key
- `node examples/package-and-facts.ts` — 3 calls
- `node examples/check-project.ts [dir]` — 1 call

## Tests

```sh
npm test            # unit tests, mocked fetch, no network
npm run test:live   # GET /v1 and the free 401 paths on api.qurren.com (or QURREN_BASE_URL);
                    # paid calls only when QURREN_API_KEY is set (5 billed calls)
npm run typecheck
```
