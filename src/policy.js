'use strict';

// Policy gate: classifies every step before any real agent is allowed near
// a machine. Nothing here executes anything; it only decides what a human
// must approve, and what is refused outright.

const BLOCKED_SHELL = [
  { re: /\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\b/i, why: 'recursive force delete' },
  { re: /\bmkfs\b|\bdd\s+.*of=\/dev\//i, why: 'writes a raw disk device' },
  { re: /:\(\)\s*\{.*\};\s*:/, why: 'fork bomb' },
  { re: /\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba)?sh\b/i, why: 'pipes a download straight into a shell' },
  { re: /\bchmod\s+(-R\s+)?777\s+\//i, why: 'world-writable permissions on a system path' },
  { re: /\bhistory\s+-c\b|\bshred\b.*\.(log|history)/i, why: 'destroys audit history' },
];

const REVIEW_SHELL = [
  { re: /\bsudo\b/i, why: 'privilege escalation' },
  { re: /\b(apt|apt-get|yum|dnf|brew|pip3?|npm|yarn|pnpm)\s+(install|add|remove|uninstall)\b/i, why: 'installs or removes software' },
  { re: /\b(systemctl|service)\s+(start|stop|restart|enable|disable)\b/i, why: 'changes a system service' },
  { re: /\b(kill|killall|pkill)\b/i, why: 'terminates processes' },
  { re: /\b(chmod|chown)\b/i, why: 'changes permissions or ownership' },
  { re: /\bgit\s+push\b.*(--force|-f)\b/i, why: 'force-push rewrites shared history' },
  { re: /\b(curl|wget)\b/i, why: 'network fetch from the shell' },
  { re: />\s*\/(etc|usr|bin|sbin|boot)\//i, why: 'writes into a system directory' },
  { re: /\b(env|printenv|export)\b.*\b(KEY|TOKEN|SECRET|PASSWORD)\b/i, why: 'touches credential material' },
];

const SECRET_TEXT = [
  /\b(password|passwd|otp|one[- ]time code|api[_ -]?key|secret|token)\b/i,
  /\b\d{13,19}\b/, // card-number shaped
];

const MONEY_WORDS = /\b(pay|payment|checkout|buy now|place order|transfer|withdraw|send money)\b/i;
const DESTRUCTIVE_WORDS = /\b(delete|remove|erase|format|uninstall|deactivate|close account)\b/i;

function hostOf(url) {
  try { return new URL(String(url)).hostname.toLowerCase(); } catch { return ''; }
}

function domainAllowed(host, allow) {
  if (!allow || allow.length === 0) return true;
  return allow.some((d) => {
    const dom = String(d).toLowerCase().replace(/^\*\./, '');
    return host === dom || host.endsWith('.' + dom);
  });
}

function classifyStep(step, policy = {}) {
  const reasons = [];
  let level = 'safe'; // safe < review < blocked
  const raise = (next, why) => {
    reasons.push(why);
    if (next === 'blocked' || (next === 'review' && level === 'safe')) level = next;
  };

  const allowDomains = policy.allowDomains || [];
  const allowCommands = policy.allowCommands || null; // null = no allowlist

  switch (step.type) {
    case 'open_url':
    case 'download': {
      const host = hostOf(step.url);
      if (!domainAllowed(host, allowDomains)) {
        raise('blocked', `domain "${host}" is not in policy.allowDomains`);
      }
      if (step.type === 'download') raise('review', 'downloads a file from the network');
      break;
    }
    case 'shell': {
      const cmd = String(step.command || '');
      for (const rule of BLOCKED_SHELL) if (rule.re.test(cmd)) raise('blocked', rule.why);
      for (const rule of REVIEW_SHELL) if (rule.re.test(cmd)) raise('review', rule.why);
      if (allowCommands) {
        const head = cmd.trim().split(/\s+/)[0];
        if (!allowCommands.includes(head)) {
          raise('blocked', `command "${head}" is not in policy.allowCommands`);
        }
      }
      if (level === 'safe') raise('review', 'any shell command needs a human glance');
      break;
    }
    case 'type': {
      const text = String(step.text || '');
      const target = String(step.target || '');
      if (SECRET_TEXT.some((re) => re.test(text) || re.test(target))) {
        raise('review', 'types into a credential-shaped field or types secret-shaped text');
      }
      if (/\{\{\s*secret/i.test(text)) raise('review', 'types a templated secret reference');
      break;
    }
    case 'click': {
      const target = String(step.target || '');
      if (MONEY_WORDS.test(target)) raise('review', 'click looks like it spends money');
      if (DESTRUCTIVE_WORDS.test(target)) raise('review', 'click looks destructive');
      break;
    }
    case 'write_file':
      if (/^\/(etc|usr|bin|sbin|boot)\//.test(String(step.path || ''))) {
        raise('blocked', 'writes into a system directory');
      } else {
        raise('review', 'writes a file');
      }
      break;
    case 'upload':
      raise('review', 'uploads a local file off the machine');
      break;
    case 'clipboard':
      if (step.action === 'paste') raise('review', 'pastes clipboard contents, which are unknown');
      break;
    case 'approve':
      break; // an explicit approval gate is the safe pattern
    default:
      break;
  }
  return { id: step.id, type: step.type, level, reasons };
}

function evaluatePolicy(plan) {
  const policy = plan.policy || {};
  const verdicts = plan.steps.map((s) => classifyStep(s, policy));
  const counts = { safe: 0, review: 0, blocked: 0 };
  for (const v of verdicts) counts[v.level] += 1;

  const findings = [];
  if (counts.blocked > 0) findings.push(`${counts.blocked} step(s) are blocked by policy`);
  if (counts.review > 0 && !plan.steps.some((s) => s.type === 'approve')) {
    findings.push('plan has review-level steps but no explicit approve gate');
  }
  const isolated = Boolean(plan.target && plan.target.isolated);
  if ((counts.review > 0 || counts.blocked > 0) && !isolated) {
    findings.push('target.isolated is not true: run review-level plans only on an isolated machine/VM');
  }

  const decision = counts.blocked > 0 ? 'blocked'
    : counts.review > 0 ? 'needs-approval' : 'allowed';
  return { decision, counts, verdicts, findings, isolated };
}

module.exports = { classifyStep, evaluatePolicy, domainAllowed, hostOf };
