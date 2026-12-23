'use strict';

function markdownReport(plan, validation, policy, simulation) {
  const lines = [];
  lines.push(`# CU-5 review: ${plan.name}`);
  lines.push('');
  if (plan.goal) lines.push(`Goal: ${plan.goal}`, '');
  lines.push(`- Steps: ${plan.steps.length}`);
  lines.push(`- Policy decision: **${policy.decision}** ` +
    `(safe ${policy.counts.safe}, review ${policy.counts.review}, blocked ${policy.counts.blocked})`);
  lines.push(`- Target isolated: ${policy.isolated ? 'yes' : 'no'}`);
  lines.push(`- Dry-run simulation: **${simulation.status}** ` +
    `(${simulation.stepsRun}/${simulation.stepsTotal} steps)`);
  lines.push('');

  if (validation.warnings.length) {
    lines.push('## Warnings', '');
    for (const w of validation.warnings) lines.push(`- ${w}`);
    lines.push('');
  }
  if (policy.findings.length) {
    lines.push('## Policy findings', '');
    for (const f of policy.findings) lines.push(`- ${f}`);
    lines.push('');
  }

  lines.push('## Steps', '');
  lines.push('| # | id | type | policy | simulation |');
  lines.push('|---|---|---|---|---|');
  plan.steps.forEach((step, i) => {
    const verdict = policy.verdicts[i];
    const trace = simulation.trace.find((t) => t.id === step.id);
    const sim = trace ? (trace.ok ? 'ok' : `FAILED: ${trace.detail}`) : 'not run';
    lines.push(`| ${i + 1} | ${step.id} | ${step.type} | ${verdict.level}` +
      `${verdict.reasons.length ? ` (${verdict.reasons.join('; ')})` : ''} | ${sim} |`);
  });
  lines.push('');

  const approvals = policy.verdicts.filter((v) => v.level !== 'safe');
  if (approvals.length) {
    lines.push('## Human approval checklist', '');
    for (const v of approvals) {
      lines.push(`- [ ] ${v.id} (${v.type}, ${v.level}): ${v.reasons.join('; ') || 'review'}`);
    }
    lines.push('');
  }
  lines.push('CU-5 never executes shell commands or drives a real browser; ' +
    'this report is the pre-flight check before a real computer-use agent runs.');
  lines.push('');
  return lines.join('\n');
}

module.exports = { markdownReport };
