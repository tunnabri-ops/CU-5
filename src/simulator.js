'use strict';

// Dry-run simulator: executes a plan against a small fake desktop so logic
// errors (wrong order, missing navigation, failed assertions) surface
// before a real agent touches a real machine. It never runs shell
// commands, opens a browser, or touches the filesystem.

function freshState(snapshot = {}) {
  return {
    url: snapshot.url || 'about:blank',
    title: snapshot.title || '',
    pageText: snapshot.pageText || '',
    focused: null,
    fields: { ...(snapshot.fields || {}) },
    clipboard: snapshot.clipboard || '',
    files: { ...(snapshot.files || {}) },
    downloads: [],
    screenshots: 0,
    scrollY: 0,
    approvals: [],
    shellLog: [],
  };
}

function substitute(text, vars) {
  return String(text).replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (m, key) => {
    return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : m;
  });
}

function simulate(plan, options = {}) {
  const state = freshState(options.snapshot || {});
  const vars = { ...(options.vars || {}) };
  const trace = [];
  let status = 'passed';

  for (const step of plan.steps) {
    const entry = { id: step.id, type: step.type, ok: true, detail: '' };
    try {
      switch (step.type) {
        case 'open_url': {
          state.url = substitute(step.url, vars);
          state.title = step.expectTitle || state.title;
          if (step.pageText) state.pageText = step.pageText;
          entry.detail = `navigate to ${state.url}`;
          break;
        }
        case 'click':
          state.focused = step.target;
          if (step.navigatesTo) state.url = step.navigatesTo;
          if (step.pageText) state.pageText = step.pageText;
          entry.detail = `click "${step.target}"`;
          break;
        case 'type': {
          const target = step.target || state.focused || 'focused-field';
          const text = substitute(step.text, vars);
          if (/\{\{/.test(text)) throw new Error(`unresolved template in type step: ${text}`);
          state.fields[target] = (state.fields[target] || '') + text;
          entry.detail = `type ${text.length} chars into "${target}"`;
          break;
        }
        case 'key':
          entry.detail = `press ${step.keys}`;
          if (/^enter$/i.test(String(step.keys)) && step.navigatesTo) state.url = step.navigatesTo;
          break;
        case 'scroll':
          state.scrollY = Math.max(0, state.scrollY + (step.dy || 600));
          entry.detail = `scroll to y=${state.scrollY}`;
          break;
        case 'wait':
          entry.detail = `wait ${step.ms || 0}ms (simulated, no real delay)`;
          break;
        case 'screenshot':
          state.screenshots += 1;
          entry.detail = `screenshot #${state.screenshots} of ${state.url}`;
          break;
        case 'assert_text': {
          const hay = `${state.title}\n${state.pageText}\n${Object.values(state.fields).join('\n')}`;
          if (!hay.toLowerCase().includes(String(step.text).toLowerCase())) {
            throw new Error(`assert_text failed: "${step.text}" not present on page`);
          }
          entry.detail = `found "${step.text}"`;
          break;
        }
        case 'assert_url': {
          const re = new RegExp(step.pattern);
          if (!re.test(state.url)) {
            throw new Error(`assert_url failed: ${state.url} does not match /${step.pattern}/`);
          }
          entry.detail = `url ${state.url} matches`;
          break;
        }
        case 'shell':
          state.shellLog.push(step.command);
          entry.detail = `shell (NOT executed): ${step.command}`;
          if (step.stdoutAs) vars[step.stdoutAs] = step.simulatedStdout || '';
          break;
        case 'read_file': {
          if (!(step.path in state.files)) throw new Error(`read_file: ${step.path} not in snapshot files`);
          if (step.as) vars[step.as] = state.files[step.path];
          entry.detail = `read ${step.path} (${state.files[step.path].length} chars)`;
          break;
        }
        case 'write_file':
          state.files[step.path] = substitute(step.content, vars);
          entry.detail = `write ${step.path} (virtual)`;
          break;
        case 'download':
          state.downloads.push(step.url);
          entry.detail = `download ${step.url} (simulated)`;
          break;
        case 'upload':
          if (!(step.path in state.files)) throw new Error(`upload: ${step.path} not in snapshot files`);
          entry.detail = `upload ${step.path} (simulated)`;
          break;
        case 'clipboard':
          if (step.action === 'copy') state.clipboard = step.text || '';
          if (step.action === 'clear') state.clipboard = '';
          if (step.action === 'paste') {
            const target = step.target || state.focused || 'focused-field';
            state.fields[target] = (state.fields[target] || '') + state.clipboard;
          }
          entry.detail = `clipboard ${step.action}`;
          break;
        case 'approve':
          state.approvals.push(step.prompt);
          entry.detail = `approval gate: ${step.prompt}`;
          break;
        default:
          throw new Error(`unknown step type ${step.type}`);
      }
      if (step.saveAs && step.type === 'assert_text') vars[step.saveAs] = step.text;
    } catch (err) {
      entry.ok = false;
      entry.detail = err.message;
      status = 'failed';
      trace.push(entry);
      if (step.onError !== 'continue') break;
      status = 'passed-with-errors';
      continue;
    }
    trace.push(entry);
  }

  return {
    status,
    stepsRun: trace.length,
    stepsTotal: plan.steps.length,
    trace,
    finalState: {
      url: state.url,
      fields: state.fields,
      files: Object.keys(state.files),
      downloads: state.downloads,
      screenshots: state.screenshots,
      approvals: state.approvals,
      shellCommandsNotExecuted: state.shellLog,
    },
  };
}

module.exports = { simulate, freshState, substitute };
