import type { ErrorCode } from "./types.ts";

/** Thrown for every non-200 answer, and for timeouts and network failures (status 0). */
export class QurrenError extends Error {
  /** HTTP status; 0 when no answer came back (timeout, network error). */
  readonly status: number;
  /** Stable code from the API's error body, e.g. "need_card" or "rate_limited". */
  readonly code: ErrorCode | (string & {});
  /** Seconds to wait before retrying, from the Retry-After header (429 and 503); null otherwise. */
  readonly retryAfter: number | null;
  /** Link to the docs from the error body, when given. */
  readonly docs: string | null;

  constructor(opts: { status: number; code: string; message: string; retryAfter?: number | null; docs?: string | null; cause?: unknown }) {
    super(opts.message, opts.cause === undefined ? undefined : { cause: opts.cause });
    this.name = "QurrenError";
    this.status = opts.status;
    this.code = opts.code;
    this.retryAfter = opts.retryAfter ?? null;
    this.docs = opts.docs ?? null;
  }
}

/** Retry-After as seconds: a number of seconds or an HTTP date. null when absent or unreadable. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (value == null || value.trim() === "") return null;
  const v = value.trim();
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v);
  const when = Date.parse(v);
  if (Number.isNaN(when)) return null;
  return Math.max(0, Math.ceil((when - now) / 1000));
}
