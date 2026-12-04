// Response types for the Qurren API, matched by hand to the API source and docs on 3 Dec 2026.
// Regenerate or verify against https://api.qurren.com/openapi.json once the API serves it.

export type FactTopic = "all" | "models" | "runtimes" | "github-actions" | "retirements";
export type Ecosystem = "npm" | "pypi";

/** The engine (the qurren package) that produced an answer. */
export type Engine = { package: string; version: string };

// ---------- GET /v1 ----------

export type EndpointInfo = { id: string; method: string; path: string; pricePerCallEur: number };

export type ApiInfo = {
  name: string;
  docs: string;
  auth: string;
  /** Free calls every new account gets, once. */
  freeCalls: number;
  endpoints: EndpointInfo[];
};

// ---------- GET /v1/facts ----------

export type ModelFacts = {
  newest: string[];
  alsoCurrent: string[];
  notes?: string;
  outdatedExamples: string[];
  source?: string;
  checkedAt: string;
};

export type RuntimeEntry = { source: string; checkedAt: string; [field: string]: unknown };

export type NodeRuntime = RuntimeEntry & {
  ltsMajor: number;
  ltsVersion: string;
  currentMajor: number;
  supportedMajors: number[];
  docker: string;
  githubActions: string;
};

export type PythonRuntime = RuntimeEntry & {
  latest: string;
  latestVersion: string;
  supported: string[];
  docker: string;
};

export type RuntimeFacts = { node?: NodeRuntime; python?: PythonRuntime; [runtime: string]: RuntimeEntry | undefined };

export type GitHubActionFacts = { major: number; uses: string; source: string; checkedAt: string };

export type RetiredModel = {
  model: string;
  provider: string;
  retires: string;
  replacement?: string;
  source?: string;
  [field: string]: unknown;
};

export type RetirementFacts = {
  checkedAt: string;
  note?: string;
  sources?: Record<string, string>;
  models: RetiredModel[];
};

/** Which keys are present depends on the topic: "all" returns everything except retirements. */
export type FactsResponse = {
  topic: FactTopic;
  generatedAt: string;
  models?: Record<string, ModelFacts>;
  runtimes?: RuntimeFacts;
  githubActions?: Record<string, GitHubActionFacts>;
  retirements?: RetirementFacts;
  engine: Engine;
};

// ---------- GET /v1/packages/{name} ----------

export type PackageRisk = "high" | "medium" | "low" | "deprecated";

export type PackageInfo = {
  package: string;
  ecosystem: Ecosystem;
  /** false when the name is not on the registry (still a 200). */
  exists: boolean;
  latest: string | null;
  latestMajor: number | null;
  install: string | null;
  risk: PackageRisk | (string & {}) | null;
  majorSince: string | null;
  previousVersion: string | null;
  deprecated: string | null;
  agentNotes: string[];
  board: { runs?: number; old?: number; oldVersions?: string[] } | null;
  advice: string;
  /** The package's API card; null until cards ship for that package. */
  card: unknown | null;
  checkedAt: string;
  sources: { version: string; history: string };
};

// ---------- POST /v1/check ----------

/** `{ "package.json": "…" }` or `[{ path: "package.json", content: "…" }]`. */
export type CheckFiles = Record<string, string> | { path: string; content: string }[];

/** A package.json object; sent as `{ manifest }` and checked as package.json. */
export type Manifest = Record<string, unknown>;

export type CheckInput = CheckFiles | { files?: CheckFiles; manifest?: Manifest };

export type Finding = {
  kind: string;
  level: "error" | "warning";
  file?: string;
  line?: number;
  found?: string;
  fix?: string;
  message: string;
  /** Retirement date, for retired models. */
  retires?: string;
};

export type OutdatedPackage = {
  name: string;
  ecosystem: string;
  declared: string;
  declaredMajor: number;
  latest: string;
  latestMajor: number;
  behind: number;
  fix: string;
  agentNotes: string[];
};

export type SkippedPackage = { name: string; ecosystem: string; declared: string; reason: string };

export type CheckResult = {
  ok: boolean;
  summary: { errors: number; warnings: number; outdatedPackages: number; findings: number; filesChecked: number };
  outdated: OutdatedPackage[];
  findings: Finding[];
  skipped: SkippedPackage[];
  checkedPackages: number;
  checkedAt: string;
  engine: Engine;
};

// ---------- GET /v1/usage ----------

export type Usage = {
  /** "2026-12" */
  month: string;
  callsThisMonth: number;
  freeCallsThisMonth: number;
  billedThisMonth: number;
  costCentsThisMonth: number;
  costEurThisMonth: number;
  freeLeft: number;
  freeTotal: number;
  byEndpoint: { endpoint: string; calls: number; billed: number }[];
  byDay: { day: string; calls: number }[];
  cardOnFile: boolean;
  monthlyCap: number | null;
};

// ---------- errors and headers ----------

/** Error codes from the docs and API source. Unknown codes may still arrive as plain strings. */
export type ErrorCode =
  | "bad_body"
  | "bad_name"
  | "bad_topic"
  | "bad_ecosystem"
  | "bad_files"
  | "bad_manifest"
  | "bad_path"
  | "bad_json"
  | "bad_request"
  | "no_files"
  | "duplicate_path"
  | "missing_key"
  | "invalid_key"
  | "key_expired"
  | "need_card"
  | "payment_issue"
  | "cap_reached"
  | "blocked"
  | "too_large"
  | "too_many_files"
  | "file_too_large"
  | "rate_limited"
  | "upstream_failed"
  | "unavailable"
  // client-side
  | "timeout"
  | "network_error"
  | "bad_response";

export type ErrorBody = { error: { code: string; message: string; docs?: string } };

/** Usage headers from the last response (null where the API did not send them). */
export type CallInfo = {
  status: number;
  /** x-qurren-billed: true when this call was billed, false when it was a free call. */
  billed: boolean | null;
  freeCallsLeft: number | null;
  rateLimit: number | null;
  rateLimitRemaining: number | null;
};
