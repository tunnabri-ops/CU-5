'use strict';

// Minimal MCP stdio server (JSON-RPC 2.0, newline-delimited) so an AI
// agent can ask CU-5 to check a computer-use plan before running it.

const readline = require('node:readline');
const { review, validatePlan, makeBundle, verifyBundle } = require('./index');

const TOOLS = [
  {
    name: 'validate_plan',
    description: 'Schema-check a computer-use plan (JSON object with steps).',
    inputSchema: { type: 'object', properties: { plan: { type: 'object' } }, required: ['plan'] },
  },
  {
    name: 'review_plan',
    description: 'Validate, policy-check and dry-run simulate a computer-use plan. Never executes anything.',
    inputSchema: {
      type: 'object',
      properties: { plan: { type: 'object' }, snapshot: { type: 'object' }, vars: { type: 'object' } },
      required: ['plan'],
    },
  },
  {
    name: 'make_bundle',
    description: 'Freeze a reviewed plan into a digest-verifiable bundle.',
    inputSchema: { type: 'object', properties: { plan: { type: 'object' } }, required: ['plan'] },
  },
  {
    name: 'verify_bundle',
    description: 'Check a CU-5 bundle has not changed since it was reviewed.',
    inputSchema: { type: 'object', properties: { bundle: { type: 'object' } }, required: ['bundle'] },
  },
];

function callTool(name, args = {}) {
  switch (name) {
    case 'validate_plan': {
      const v = validatePlan(args.plan);
      return { ok: v.ok, errors: v.errors, warnings: v.warnings };
    }
    case 'review_plan': {
      const r = review(args.plan, { snapshot: args.snapshot, vars: args.vars });
      if (!r.ok) return { ok: false, errors: r.validation.errors, warnings: r.validation.warnings };
      return {
        ok: true,
        policy: { decision: r.policy.decision, counts: r.policy.counts, findings: r.policy.findings },
        simulation: { status: r.simulation.status, trace: r.simulation.trace },
        report: r.report,
      };
    }
    case 'make_bundle': {
      const v = validatePlan(args.plan);
      if (!v.ok) return { ok: false, errors: v.errors };
      return { ok: true, bundle: makeBundle(v.plan) };
    }
    case 'verify_bundle':
      return verifyBundle(args.bundle);
    default:
      throw new Error(`unknown tool: ${name}`);
  }
}

function handleMessage(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0', id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'cu5', version: '1.0.0' },
      },
    };
  }
  if (method === 'notifications/initialized') return null;
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  if (method === 'tools/call') {
    try {
      const result = callTool(params.name, params.arguments || {});
      return {
        jsonrpc: '2.0', id,
        result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0', id,
        result: { isError: true, content: [{ type: 'text', text: String(err.message) }] },
      };
    }
  }
  if (id === undefined) return null;
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } };
}

function runMcp(input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const response = handleMessage(msg);
    if (response) output.write(JSON.stringify(response) + '\n');
  });
  return rl;
}

module.exports = { TOOLS, callTool, handleMessage, runMcp };
