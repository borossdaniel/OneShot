"""Response types for the Qurren API, matched by hand to the API source and docs on 3 Dec 2026.

Regenerate or verify against https://api.qurren.com/openapi.json once the API serves it.
Responses are plain dicts at runtime; these TypedDicts describe them for type checkers and editors.
"""

from dataclasses import dataclass
from typing import Any, Literal, NotRequired, TypedDict

FactTopic = Literal["all", "models", "runtimes", "github-actions", "retirements"]
Ecosystem = Literal["npm", "pypi"]


class Engine(TypedDict):
    package: str
    version: str


# ---------- GET /v1 ----------


class EndpointInfo(TypedDict):
    id: str
    method: str
    path: str
    pricePerCallEur: float


class ApiInfo(TypedDict):
    name: str
    docs: str
    auth: str
    freeCalls: int
    endpoints: list[EndpointInfo]


# ---------- GET /v1/facts ----------


class ModelFacts(TypedDict):
    newest: list[str]
    alsoCurrent: list[str]
    notes: NotRequired[str]
    outdatedExamples: list[str]
    source: NotRequired[str]
    checkedAt: str


class NodeRuntime(TypedDict):
    ltsMajor: int
    ltsVersion: str
    currentMajor: int
    supportedMajors: list[int]
    docker: str
    githubActions: str
    source: str
    checkedAt: str


class PythonRuntime(TypedDict):
    latest: str
    latestVersion: str
    supported: list[str]
    docker: str
    source: str
    checkedAt: str


class RuntimeFacts(TypedDict, total=False):
    node: NodeRuntime
    python: PythonRuntime


class GitHubActionFacts(TypedDict):
    major: int
    uses: str
    source: str
    checkedAt: str


class RetiredModel(TypedDict):
    model: str
    provider: str
    retires: str
    replacement: NotRequired[str]
    source: NotRequired[str]


class RetirementFacts(TypedDict):
    checkedAt: str
    note: NotRequired[str]
    sources: NotRequired[dict[str, str]]
    models: list[RetiredModel]


class FactsResponse(TypedDict):
    """Which keys are present depends on the topic: "all" returns everything except retirements."""

    topic: FactTopic
    generatedAt: str
    models: NotRequired[dict[str, ModelFacts]]
    runtimes: NotRequired[RuntimeFacts]
    githubActions: NotRequired[dict[str, GitHubActionFacts]]
    retirements: NotRequired[RetirementFacts]
    engine: Engine


# ---------- GET /v1/packages/{name} ----------


class PackageBoard(TypedDict, total=False):
    runs: int
    old: int
    oldVersions: list[str]


class PackageSources(TypedDict):
    version: str
    history: str


class PackageInfo(TypedDict):
    package: str
    ecosystem: Ecosystem
    exists: bool
    """False when the name is not on the registry (still a 200)."""
    latest: str | None
    latestMajor: int | None
    install: str | None
    risk: str | None
    """"high", "medium", "low", "deprecated" or None."""
    majorSince: str | None
    previousVersion: str | None
    deprecated: str | None
    agentNotes: list[str]
    board: PackageBoard | None
    advice: str
    card: Any | None
    """The package's API card; None until cards ship for that package."""
    checkedAt: str
    sources: PackageSources


# ---------- POST /v1/check ----------


class CheckFile(TypedDict):
    path: str
    content: str


class Finding(TypedDict):
    kind: str
    level: Literal["error", "warning"]
    file: NotRequired[str]
    line: NotRequired[int]
    found: NotRequired[str]
    fix: NotRequired[str]
    message: str
    retires: NotRequired[str]


class OutdatedPackage(TypedDict):
    name: str
    ecosystem: str
    declared: str
    declaredMajor: int
    latest: str
    latestMajor: int
    behind: int
    fix: str
    agentNotes: list[str]


class SkippedPackage(TypedDict):
    name: str
    ecosystem: str
    declared: str
    reason: str


class CheckSummary(TypedDict):
    errors: int
    warnings: int
    outdatedPackages: int
    findings: int
    filesChecked: int


class CheckResult(TypedDict):
    ok: bool
    summary: CheckSummary
    outdated: list[OutdatedPackage]
    findings: list[Finding]
    skipped: list[SkippedPackage]
    checkedPackages: int
    checkedAt: str
    engine: Engine


# ---------- GET /v1/usage ----------


class EndpointUsage(TypedDict):
    endpoint: str
    calls: int
    billed: int


class DayUsage(TypedDict):
    day: str
    calls: int


class Usage(TypedDict):
    month: str
    callsThisMonth: int
    freeCallsThisMonth: int
    billedThisMonth: int
    costCentsThisMonth: float
    costEurThisMonth: float
    freeLeft: int
    freeTotal: int
    byEndpoint: list[EndpointUsage]
    byDay: list[DayUsage]
    cardOnFile: bool
    monthlyCap: int | None


# ---------- usage headers ----------


@dataclass(frozen=True)
class CallInfo:
    """Usage headers of the last response (None where the API did not send them)."""

    status: int
    billed: bool | None
    free_calls_left: int | None
    rate_limit: int | None
    rate_limit_remaining: int | None
