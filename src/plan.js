'use strict';

const STEP_TYPES = [
  'open_url', 'click', 'type', 'key', 'scroll', 'wait', 'screenshot',
  'assert_text', 'assert_url', 'shell', 'read_file', 'write_file',
  'download', 'upload', 'clipboard', 'approve',
];

const REQUIRED = {
  open_url: ['url'],
  click: ['target'],
  type: ['text'],
  key: ['keys'],
  scroll: [],
  wait: [],
  screenshot: [],
  assert_text: ['text'],
  assert_url: ['pattern'],
  shell: ['command'],
  read_file: ['path'],
  write_file: ['path', 'content'],
  download: ['url'],
  upload: ['path'],
  clipboard: ['action'],
  approve: ['prompt'],
};

function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function validatePlan(input) {
  const errors = [];
  const warnings = [];
  if (!isObject(input)) {
    return { ok: false, errors: ['plan must be a JSON object'], warnings, plan: null };
  }
  const plan = {
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'untitled-plan',
    goal: typeof input.goal === 'string' ? input.goal : '',
    target: isObject(input.target) ? input.target : {},
    policy: isObject(input.policy) ? input.policy : {},
    steps: [],
  };
  if (!plan.goal) warnings.push('plan.goal is empty; a stated goal makes review easier');
  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    errors.push('plan.steps must be a non-empty array');
    return { ok: false, errors, warnings, plan };
  }
  if (input.steps.length > 500) errors.push('plan.steps exceeds the 500-step limit');

  const seenIds = new Set();
  input.steps.forEach((raw, i) => {
    const at = `steps[${i}]`;
    if (!isObject(raw)) { errors.push(`${at} must be an object`); return; }
    const step = { ...raw };
    step.id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `s${i + 1}`;
    if (seenIds.has(step.id)) errors.push(`${at}.id "${step.id}" is duplicated`);
    seenIds.add(step.id);
    if (!STEP_TYPES.includes(raw.type)) {
      errors.push(`${at}.type "${raw.type}" is not one of: ${STEP_TYPES.join(', ')}`);
      return;
    }
    for (const field of REQUIRED[raw.type]) {
      if (raw[field] === undefined || raw[field] === '') {
        errors.push(`${at} (${raw.type}) requires "${field}"`);
      }
    }
    if (raw.type === 'open_url' || raw.type === 'download') {
      try {
        const u = new URL(String(raw.url));
        if (!['http:', 'https:'].includes(u.protocol)) {
          errors.push(`${at}.url must use http or https`);
        }
      } catch { errors.push(`${at}.url is not a valid URL`); }
    }
    if (raw.type === 'wait' && raw.ms !== undefined) {
      if (!Number.isFinite(raw.ms) || raw.ms < 0 || raw.ms > 120000) {
        errors.push(`${at}.ms must be between 0 and 120000`);
      }
    }
    if (raw.type === 'scroll' && raw.dy !== undefined && !Number.isFinite(raw.dy)) {
      errors.push(`${at}.dy must be a number`);
    }
    if (raw.type === 'clipboard' && !['copy', 'paste', 'clear'].includes(raw.action)) {
      errors.push(`${at}.action must be copy, paste or clear`);
    }
    if (raw.timeoutMs !== undefined && (!Number.isFinite(raw.timeoutMs) || raw.timeoutMs <= 0)) {
      errors.push(`${at}.timeoutMs must be a positive number`);
    }
    if (raw.onError !== undefined && !['stop', 'continue'].includes(raw.onError)) {
      errors.push(`${at}.onError must be "stop" or "continue"`);
    }
    plan.steps.push(step);
  });

  // A plan that acts without ever checking its result is hard to trust.
  const hasAssert = plan.steps.some((s) => s.type === 'assert_text' || s.type === 'assert_url');
  if (!hasAssert) warnings.push('no assert_text/assert_url step: nothing verifies the outcome');

  return { ok: errors.length === 0, errors, warnings, plan };
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (isObject(value)) {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = canonical(value[key]);
    return out;
  }
  return value;
}

module.exports = { STEP_TYPES, REQUIRED, validatePlan, canonical };
