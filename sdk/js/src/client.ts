import { QurrenError, parseRetryAfter } from "./errors.ts";
import type {
  ApiInfo,
  CallInfo,
  CheckInput,
  CheckResult,
  Ecosystem,
  FactTopic,
  FactsResponse,
  PackageInfo,
  Usage,
} from "./types.ts";

export const DEFAULT_BASE_URL = "https://api.qurren.com";
export const VERSION = "0.1.0";

/** Retries happen only on 429 and 5xx, never more than this many times. */
const MAX_RETRIES = 2;
/** A Retry-After longer than this is not waited out: the error is thrown instead. */
const MAX_RETRY_AFTER_SECONDS = 60;

export type QurrenOptions = {
  /** Defaults to process.env.QURREN_API_KEY. */
  apiKey?: string;
  /** Defaults to process.env.QURREN_BASE_URL, then https://api.qurren.com. */
  baseUrl?: string;
  /** Per attempt. Default 60 000 ms (a check can take up to a minute). */
  timeoutMs?: number;
  /** Retries on 429 and 5xx, 0 to 2. Default 2. */
  maxRetries?: number;
  /** Your own fetch (for proxies or tests). Defaults to the global fetch. */
  fetch?: typeof fetch;
  /** How to wait between retries. Only for tests. */
  sleep?: (ms: number) => Promise<void>;
};

const env = (name: string): string | undefined =>
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name];

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** "/@supabase/supabase-js" stays as is; each segment is encoded, "/" and a leading "@" are kept. */
export function packagePath(name: string): string {
  return name
    .trim()
    .split("/")
    .map((s) => encodeURIComponent(s).replace(/^%40/, "@"))
    .join("/");
}

function toBody(input: CheckInput): Record<string, unknown> {
  if (Array.isArray(input)) return { files: input };
  if (input && typeof input === "object") {
    const o = input as Record<string, unknown>;
    // A wrapper when "manifest" or "files" holds an object; a file called "files" would hold a string.
    const wrapped =
      (o.manifest !== undefined && typeof o.manifest !== "string") || (o.files !== undefined && typeof o.files !== "string");
    if (wrapped) {
      const body: Record<string, unknown> = {};
      if (o.files !== undefined) body.files = o.files;
      if (o.manifest !== undefined) body.manifest = o.manifest;
      return body;
    }
    return { files: o };
  }
  throw new TypeError("check() takes files ({ path: content } or [{ path, content }]) or { manifest }");
}

export class Qurren {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  /** Usage headers of the last response (billed, free calls left, rate limit). */
  lastCall: CallInfo | null = null;
  #apiKey: string | undefined;
  #fetch: typeof fetch;
  #sleep: (ms: number) => Promise<void>;

  constructor(opts: QurrenOptions = {}) {
    this.#apiKey = opts.apiKey ?? env("QURREN_API_KEY");
    this.baseUrl = (opts.baseUrl ?? env("QURREN_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = opts.timeoutMs ?? 60_000;
    this.maxRetries = Math.min(Math.max(opts.maxRetries ?? MAX_RETRIES, 0), MAX_RETRIES);
    const f = opts.fetch ?? globalThis.fetch;
    if (!f) throw new Error("No fetch available: use Node 18+ or pass { fetch }");
    this.#fetch = f;
    this.#sleep = opts.sleep ?? defaultSleep;
  }

  /** GET /v1: name, endpoints and prices. Free, no key needed. */
  info(): Promise<ApiInfo> {
    return this.#request("GET", "/v1");
  }

  /** GET /v1/facts: newest models, runtimes, GitHub Actions majors, retirements. Paid. */
  facts(topic?: FactTopic): Promise<FactsResponse> {
    const q = topic ? `?topic=${encodeURIComponent(topic)}` : "";
    return this.#request("GET", `/v1/facts${q}`);
  }

  /** GET /v1/packages/{name}: latest version and risk of a package. Scoped npm names work as they are. Paid. */
  package(name: string, opts: { ecosystem?: Ecosystem } = {}): Promise<PackageInfo> {
    if (typeof name !== "string" || !name.trim()) throw new TypeError("package() needs a package name");
    const q = opts.ecosystem ? `?ecosystem=${encodeURIComponent(opts.ecosystem)}` : "";
    return this.#request("GET", `/v1/packages/${packagePath(name)}${q}`);
  }

  /**
   * POST /v1/check: outdated packages, retired models, end-of-life runtimes and old GitHub Actions in project files. Paid.
   * Pass `{ "package.json": "…" }`, `[{ path, content }]`, or `{ manifest: packageJsonObject }`.
   */
  check(input: CheckInput): Promise<CheckResult> {
    return this.#request("POST", "/v1/check", toBody(input));
  }

  /** GET /v1/usage: this key's account usage for the month. Free (not counted as a call). */
  usage(): Promise<Usage> {
    return this.#request("GET", "/v1/usage");
  }

  async #request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json", "user-agent": `qurren-sdk-js/${VERSION}` };
    if (this.#apiKey) headers.authorization = `Bearer ${this.#apiKey}`;
    const payload = body === undefined ? undefined : JSON.stringify(body);
    if (payload !== undefined) headers["content-type"] = "application/json";

    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await this.#fetch(this.baseUrl + path, { method, headers, body: payload, signal: AbortSignal.timeout(this.timeoutMs) });
      } catch (e) {
        const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
        throw new QurrenError({
          status: 0,
          code: timedOut ? "timeout" : "network_error",
          message: timedOut ? `No answer from ${this.baseUrl} within ${this.timeoutMs} ms` : `Could not reach ${this.baseUrl}: ${String((e as Error)?.message ?? e)}`,
          cause: e,
        });
      }
      this.lastCall = callInfo(res);
      if (res.ok) {
        try {
          return (await res.json()) as T;
        } catch (e) {
          throw new QurrenError({ status: res.status, code: "bad_response", message: "The API answered with something that is not JSON", cause: e });
        }
      }

      const err = await toError(res);
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= this.maxRetries) throw err;
      if (err.retryAfter != null && err.retryAfter > MAX_RETRY_AFTER_SECONDS) throw err;
      const backoff = 500 * 2 ** attempt + Math.floor(Math.random() * 250);
      await this.#sleep(err.retryAfter != null ? err.retryAfter * 1000 : backoff);
    }
  }
}

function num(v: string | null): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function callInfo(res: Response): CallInfo {
  const billed = res.headers.get("x-qurren-billed");
  return {
    status: res.status,
    billed: billed == null ? null : billed === "1",
    freeCallsLeft: num(res.headers.get("x-qurren-free-calls-left")),
    rateLimit: num(res.headers.get("x-ratelimit-limit")),
    rateLimitRemaining: num(res.headers.get("x-ratelimit-remaining")),
  };
}

async function toError(res: Response): Promise<QurrenError> {
  const retryAfter = parseRetryAfter(res.headers.get("retry-after"));
  const text = await res.text().catch(() => "");
  try {
    const parsed = JSON.parse(text) as { error?: { code?: unknown; message?: unknown; docs?: unknown } };
    const e = parsed?.error;
    if (e && typeof e.code === "string") {
      return new QurrenError({
        status: res.status,
        code: e.code,
        message: typeof e.message === "string" ? e.message : e.code,
        retryAfter,
        docs: typeof e.docs === "string" ? e.docs : null,
      });
    }
  } catch {
    // not JSON (e.g. a proxy's error page): fall through
  }
  return new QurrenError({ status: res.status, code: `http_${res.status}`, message: `HTTP ${res.status}: ${text.slice(0, 200)}`.trim(), retryAfter });
}
