# Changelog

## 1.0.0 — 2026-12-23

- Plan schema validation for 15 computer-use step types.
- Policy gate classifying steps as safe / review / blocked, with domain and
  command allowlists, destructive-shell detection, credential-typing and
  money/destructive-click review, approve-gate and isolation findings.
- Dry-run simulator against a fake desktop with variables, assertions and
  a step trace; shell commands are recorded, never executed.
- SHA-256 verifiable plan bundles (per-step and whole-bundle digests).
- Markdown review report with a human approval checklist.
- CLI (`init`, `validate`, `review`, `report`, `bundle`, `verify`, `serve`,
  `mcp`), local web studio, and an MCP stdio server with 4 tools.
- Zero dependencies; Node.js 18+.
