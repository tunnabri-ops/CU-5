#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { review, validatePlan, makeBundle, verifyBundle } = require('../src/index');

const SAMPLE = {
  name: 'check-release-notes',
  goal: 'Open the project releases page and confirm the latest version is listed',
  target: { isolated: true, kind: 'vm' },
  policy: { allowDomains: ['github.com'] },
  steps: [
    { id: 'open', type: 'open_url', url: 'https://github.com/example/project/releases', pageText: 'Releases v1.2.0' },
    { id: 'shot', type: 'screenshot' },
    { id: 'check', type: 'assert_text', text: 'v1.2.0' },
    { id: 'url', type: 'assert_url', pattern: '/releases$' },
  ],
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function usage() {
  console.log(`CU-5 - pre-flight checks for computer-use agent plans

Usage:
  cu5 init [file]              write a sample plan (default cu5-plan.json)
  cu5 validate <plan.json>     schema check only
  cu5 review <plan.json>       validate + policy + dry-run simulation
  cu5 report <plan.json>       print the Markdown review report
  cu5 bundle <plan.json> [out] freeze a reviewed plan into a verifiable bundle
  cu5 verify <bundle.json>     check a bundle has not changed since review
  cu5 serve [port]             local web studio on 127.0.0.1 (default 4175)
  cu5 mcp                      MCP stdio server for AI agents

Exit codes: 0 ok, 1 invalid/blocked/failed, 2 usage error.
CU-5 never executes shell commands or drives a real browser.`);
}

function main(argv) {
  const [cmd, arg, arg2] = argv;
  switch (cmd) {
    case 'init': {
      const file = arg || 'cu5-plan.json';
      if (fs.existsSync(file)) { console.error(`${file} already exists`); return 1; }
      fs.writeFileSync(file, JSON.stringify(SAMPLE, null, 2) + '\n');
      console.log(`wrote ${file}`);
      return 0;
    }
    case 'validate': {
      if (!arg) { usage(); return 2; }
      const v = validatePlan(readJson(arg));
      for (const e of v.errors) console.error(`error: ${e}`);
      for (const w of v.warnings) console.log(`warning: ${w}`);
      console.log(v.ok ? `valid: ${v.plan.steps.length} steps` : 'invalid plan');
      return v.ok ? 0 : 1;
    }
    case 'review': {
      if (!arg) { usage(); return 2; }
      const r = review(readJson(arg));
      if (!r.ok) {
        for (const e of r.validation.errors) console.error(`error: ${e}`);
        return 1;
      }
      console.log(`plan: ${r.plan.name} (${r.plan.steps.length} steps)`);
      console.log(`policy: ${r.policy.decision} ` +
        `(safe ${r.policy.counts.safe}, review ${r.policy.counts.review}, blocked ${r.policy.counts.blocked})`);
      for (const f of r.policy.findings) console.log(`finding: ${f}`);
      for (const w of r.validation.warnings) console.log(`warning: ${w}`);
      console.log(`simulation: ${r.simulation.status} (${r.simulation.stepsRun}/${r.simulation.stepsTotal})`);
      for (const t of r.simulation.trace) {
        console.log(`  ${t.ok ? 'ok  ' : 'FAIL'} ${t.id} ${t.type} - ${t.detail}`);
      }
      return (r.policy.decision === 'blocked' || r.simulation.status === 'failed') ? 1 : 0;
    }
    case 'report': {
      if (!arg) { usage(); return 2; }
      const r = review(readJson(arg));
      if (!r.ok) {
        for (const e of r.validation.errors) console.error(`error: ${e}`);
        return 1;
      }
      console.log(r.report);
      return 0;
    }
    case 'bundle': {
      if (!arg) { usage(); return 2; }
      const v = validatePlan(readJson(arg));
      if (!v.ok) {
        for (const e of v.errors) console.error(`error: ${e}`);
        return 1;
      }
      const bundle = makeBundle(v.plan);
      const out = arg2 || arg.replace(/\.json$/, '') + '.bundle.json';
      fs.writeFileSync(out, JSON.stringify(bundle, null, 2) + '\n');
      console.log(`wrote ${out}`);
      console.log(`digest: ${bundle.digest}`);
      console.log(`policy: ${bundle.policyDecision}, simulation: ${bundle.simulationStatus}`);
      return bundle.policyDecision === 'blocked' ? 1 : 0;
    }
    case 'verify': {
      if (!arg) { usage(); return 2; }
      const result = verifyBundle(readJson(arg));
      for (const p of result.problems) console.error(`problem: ${p}`);
      console.log(result.ok ? 'bundle verified: unchanged since review' : 'bundle verification FAILED');
      return result.ok ? 0 : 1;
    }
    case 'serve': {
      const { startServer } = require('../src/server');
      const port = Number(arg || 4175);
      startServer(port).then((server) => {
        console.log(`CU-5 studio at http://127.0.0.1:${server.address().port}/`);
      });
      return 0;
    }
    case 'mcp': {
      require('../src/mcp').runMcp();
      return 0;
    }
    case '--help':
    case '-h':
    case undefined:
      usage();
      return cmd ? 0 : 2;
    default:
      console.error(`unknown command: ${cmd}`);
      usage();
      return 2;
  }
}

if (require.main === module) {
  try {
    const code = main(process.argv.slice(2));
    if (process.argv[2] !== 'serve' && process.argv[2] !== 'mcp') process.exit(code);
  } catch (err) {
    console.error(`cu5: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { main, SAMPLE };
