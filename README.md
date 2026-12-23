# CU-5

**Check a computer-use agent's plan before it touches a real machine.**

Computer-use agents click, type and run shell commands on a desktop. CU-5 is
the pre-flight layer in front of that: write the task as a declarative JSON
plan, then validate it, run it through a policy gate, and dry-run it against
a fake desktop — so a destructive command, a wrong domain or a broken
assertion is caught in review, not on someone's computer.

Zero dependencies. Node.js 18+.

## What it does

- **Plan schema** — 15 step types (`open_url`, `click`, `type`, `key`,
  `scroll`, `wait`, `screenshot`, `assert_text`, `assert_url`, `shell`,
  `read_file`, `write_file`, `download`, `upload`, `clipboard`, `approve`)
  with per-type required fields, duplicate-id and URL checks, and a warning
  when nothing in the plan verifies the outcome.
- **Policy gate** — every step is classified `safe`, `review` or `blocked`:
  - domain allowlist for navigation/downloads (subdomains included),
  - optional shell-command allowlist,
  - blocked outright: recursive force-delete, raw-disk writes, fork bombs,
    download-piped-to-shell, world-writable system paths, audit-history
    destruction, writes into system directories,
  - human review: `sudo`, installs, service changes, process kills,
    permission changes, force-push, credential-shaped typing, money or
    destructive clicks, uploads, clipboard paste, any shell command.
  - Findings call out review-level plans with no explicit `approve` gate and
    plans whose target is not marked `isolated` (run those only on a VM or
    throwaway machine).
- **Dry-run simulation** — executes the plan against a small fake desktop
  (URL, page text, fields, clipboard, virtual files, downloads, screenshots)
  with `{{variable}}` substitution, assertions, `onError: continue`, and a
  step-by-step trace. Shell commands are recorded, never executed.
- **Verifiable bundles** — freeze a reviewed plan with a SHA-256 digest per
  step plus a whole-bundle digest. If any step changes after approval,
  `verify` fails and the plan must be re-reviewed.
- **Markdown report** — decision, counts, findings, per-step policy and
  simulation results, and a human approval checklist.
- **Local web studio** — paste a plan, get the report, on `127.0.0.1` only.
- **MCP server** — `validate_plan`, `review_plan`, `make_bundle` and
  `verify_bundle` tools so an AI agent can check its own plan first.

## Quick start

```sh
git clone https://github.com/tunnabri-ops/CU-5.git
cd CU-5

node bin/cu5.js init                 # writes cu5-plan.json
node bin/cu5.js review cu5-plan.json  # validate + policy + simulation
node bin/cu5.js report examples/research-plan.json
node bin/cu5.js review examples/risky-plan.json   # policy: blocked
node bin/cu5.js bundle examples/research-plan.json
node bin/cu5.js verify examples/research-plan.bundle.json
node bin/cu5.js serve                 # studio at http://127.0.0.1:4175/
node bin/cu5.js mcp                   # MCP stdio server
npm test
```

Exit codes: `0` ok, `1` invalid / blocked / simulation failed, `2` usage.

## Plan format

```json
{
  "name": "check-release-notes",
  "goal": "Confirm the latest version is listed",
  "target": { "isolated": true, "kind": "vm" },
  "policy": { "allowDomains": ["github.com"], "allowCommands": ["ls", "cat"] },
  "steps": [
    { "id": "open", "type": "open_url",
      "url": "https://github.com/example/project/releases",
      "pageText": "Releases v1.2.0" },
    { "id": "shot", "type": "screenshot" },
    { "id": "check", "type": "assert_text", "text": "v1.2.0" }
  ]
}
```

`pageText`, `navigatesTo`, `simulatedStdout` and friends describe what the
dry-run should pretend the machine shows, so assertions can be tested
without a real desktop. See `examples/` for a passing plan and a plan the
policy gate refuses.

## Library use

```js
const { review, makeBundle, verifyBundle } = require('./src/index');

const result = review(planJson);
console.log(result.policy.decision);      // allowed | needs-approval | blocked
console.log(result.simulation.status);    // passed | failed | passed-with-errors
console.log(result.report);               // Markdown
```

## Honest limits

- CU-5 is a **planning and review layer only**. It does not drive a real
  browser or desktop, call a model, or execute shell commands — pair it
  with the computer-use agent of your choice and hand that agent only
  bundles that verify.
- The policy rules are pattern-based, not a sandbox. They catch common
  destructive shapes and force a human glance at risky steps; they cannot
  prove a command is safe. Isolation of the target machine still matters.
- Simulation is only as good as the snapshot/`pageText` you give it; it
  checks plan logic, not what a live site will actually show.

## Inspired by

The current wave of open computer-use agents — notably
[NVIDIA/NOCA](https://github.com/NVIDIA/NOCA), trending on GitHub on
2026-12-23 — which run desktop, browser and terminal workflows on isolated
target machines. CU-5 is an independent, much smaller take on the safety
side of that idea: review the plan before the agent runs it. No code or
text was copied.

## License

MIT
