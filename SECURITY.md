# Security policy

Found a vulnerability? Please tell us first, privately: **security@qurren.com**.

Send the steps to reproduce, what is affected and the impact you see. We confirm receipt within two working days, keep you posted until it is fixed, and agree on disclosure with you. Act in good faith and we won't take legal action; we'll credit you if you'd like.

Please don't open a public GitHub issue for a vulnerability.

## In scope

- qurren.com
- api.qurren.com (API, dashboard, docs)
- The hosted MCP server at api.qurren.com/mcp
- The source-available `qurren` npm package, its MCP server, Claude Code plugin and GitHub Action (this repository)

## Please don't

Access other customers' data, run denial-of-service or load tests, use social engineering, or test third-party services we use.

## Supported versions

Fixes go into the latest release of `qurren` on npm. Update with `npx -y qurren@latest setup`.

The same policy is on [qurren.com/trust](https://www.qurren.com/trust#disclosure) and in [security.txt](https://www.qurren.com/.well-known/security.txt).
