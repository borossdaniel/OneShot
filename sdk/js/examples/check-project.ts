// Check a project's manifests and CI files for outdated packages, retired models and old runtimes.
// Needs QURREN_API_KEY (1 call). Run from sdk/js: node examples/check-project.ts [project-dir]
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Qurren } from "../src/index.ts";

const dir = process.argv[2] ?? ".";
const candidates = ["package.json", "requirements.txt", "pyproject.toml", "Dockerfile", ".github/workflows/ci.yml"];
const files: Record<string, string> = {};
for (const path of candidates) {
  try {
    files[path] = await readFile(join(dir, path), "utf8");
  } catch {
    // not in this project
  }
}
if (!Object.keys(files).length) throw new Error(`None of ${candidates.join(", ")} found in ${dir}`);

const report = await new Qurren().check(files);
console.log(report.ok ? "All current." : `${report.summary.errors} errors, ${report.summary.warnings} warnings`);
for (const o of report.outdated) console.log(`  ${o.name} ${o.declared} -> ${o.latest}: ${o.fix}`);
for (const f of report.findings) console.log(`  [${f.level}] ${f.file ?? ""}:${f.line ?? ""} ${f.message}`);
if (!report.ok) process.exitCode = 1;
