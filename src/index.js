'use strict';

const { STEP_TYPES, validatePlan } = require('./plan');
const { classifyStep, evaluatePolicy } = require('./policy');
const { simulate } = require('./simulator');
const { makeBundle, verifyBundle } = require('./bundle');
const { markdownReport } = require('./report');

function review(input, options = {}) {
  const validation = validatePlan(input);
  if (!validation.ok) {
    return { ok: false, validation, policy: null, simulation: null, report: null };
  }
  const plan = validation.plan;
  const policy = evaluatePolicy(plan);
  const simulation = simulate(plan, options);
  const report = markdownReport(plan, validation, policy, simulation);
  return { ok: true, plan, validation, policy, simulation, report };
}

module.exports = {
  STEP_TYPES, validatePlan, classifyStep, evaluatePolicy,
  simulate, makeBundle, verifyBundle, markdownReport, review,
};
