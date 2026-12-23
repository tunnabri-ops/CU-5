# CU-5 skill: check a computer-use plan before running it

Use CU-5 whenever you are about to let an agent click, type or run shell
commands on a desktop, browser or terminal.

## Workflow

1. Write the task as a CU-5 plan JSON: a stated `goal`, an `isolated`
   target, `policy.allowDomains` (and `allowCommands` if shell is needed),
   and steps ending in an `assert_text`/`assert_url` that proves success.
2. Run `node bin/cu5.js review plan.json` (or the MCP `review_plan` tool).
3. If the decision is `blocked`, rewrite the offending steps — do not
   weaken the policy to make a destructive step pass.
4. If the decision is `needs-approval`, show the report's approval
   checklist to a human and wait. Add an explicit `approve` step before
   the first review-level step.
5. If the simulation fails, fix the plan logic (order, navigation,
   assertions, variables) and re-run.
6. Freeze the approved plan with `node bin/cu5.js bundle plan.json` and
   hand only a bundle that passes `verify` to the real agent.

## Rules

- Never put real passwords, tokens or card numbers in a plan; reference
  secrets as `{{secret:name}}` so the policy gate flags the step.
- Keep `allowDomains` as narrow as the task allows.
- A passing CU-5 review is not proof a step is safe — the target machine
  should still be isolated for anything review-level.
