'use strict';

const crypto = require('node:crypto');
const { canonical, validatePlan } = require('./plan');
const { evaluatePolicy } = require('./policy');
const { simulate } = require('./simulator');

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function stepDigest(step) {
  return sha256(JSON.stringify(canonical(step)));
}

// A bundle is the reviewed, frozen form of a plan: if any step changes
// after approval, verification fails and the plan must be re-reviewed.
function makeBundle(plan, options = {}) {
  const policy = evaluatePolicy(plan);
  const simulation = simulate(plan, options);
  const steps = plan.steps.map((s) => ({ id: s.id, type: s.type, sha256: stepDigest(s) }));
  const bundle = {
    format: 'cu5-bundle/1',
    name: plan.name,
    goal: plan.goal,
    createdAt: options.now || new Date().toISOString(),
    target: plan.target || {},
    policyDecision: policy.decision,
    policyCounts: policy.counts,
    simulationStatus: simulation.status,
    steps,
    plan,
  };
  bundle.digest = sha256(JSON.stringify(canonical({ ...bundle, digest: undefined })));
  return bundle;
}

function verifyBundle(bundle) {
  const problems = [];
  if (!bundle || bundle.format !== 'cu5-bundle/1') {
    return { ok: false, problems: ['not a cu5-bundle/1 document'] };
  }
  const { digest, ...rest } = bundle;
  const expected = sha256(JSON.stringify(canonical({ ...rest, digest: undefined })));
  if (digest !== expected) problems.push('bundle digest mismatch: contents changed after bundling');

  const checked = validatePlan(bundle.plan || {});
  if (!checked.ok) problems.push(`bundled plan no longer validates: ${checked.errors.join('; ')}`);
  else {
    const plan = checked.plan;
    if (plan.steps.length !== (bundle.steps || []).length) {
      problems.push('step count changed after bundling');
    } else {
      plan.steps.forEach((s, i) => {
        if (stepDigest(s) !== bundle.steps[i].sha256) {
          problems.push(`step ${s.id} changed after bundling`);
        }
      });
    }
    const policy = evaluatePolicy(plan);
    if (policy.decision !== bundle.policyDecision) {
      problems.push(`policy decision changed: was ${bundle.policyDecision}, now ${policy.decision}`);
    }
  }
  return { ok: problems.length === 0, problems };
}

module.exports = { makeBundle, verifyBundle, stepDigest, sha256 };
