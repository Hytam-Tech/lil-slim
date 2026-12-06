import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decide } from '../hooks/scripts/report-gate.mjs';

const ev = (agent, msg, extra = {}) => ({
  hook_event_name: 'SubagentStop',
  agent_type: agent,
  last_assistant_message: msg,
  ...extra,
});

test('fixer with a status passes', () => {
  for (const s of ['DONE', 'DONE_WITH_CONCERNS', 'BLOCKED', 'NEEDS_CONTEXT']) {
    assert.equal(decide(ev('lil-slim:fixer', `<summary>x</summary>\n<status>${s}</status>`)), null);
  }
});

test('fixer without a valid status is blocked', () => {
  for (const m of ['all done', '<status>MAYBE</status>', '']) {
    const out = decide(ev('lil-slim:fixer', m));
    assert.equal(out.decision, 'block');
    assert.match(out.reason, /missing .*status/);
  }
});

test('validator needs PASS, FAIL or BLOCKED as a word', () => {
  assert.equal(decide(ev('lil-slim:validator', 'Verdict: PASS')), null);
  assert.equal(decide(ev('lil-slim:validator', 'FAIL: test x')), null);
  assert.equal(decide(ev('lil-slim:validator', 'BLOCKED: no env')), null);
  assert.equal(decide(ev('lil-slim:validator', 'looks fine')).decision, 'block');
  assert.equal(decide(ev('lil-slim:validator', 'PASSING and FAILURE')).decision, 'block');
});

test('stop_hook_active never blocks again', () => {
  assert.equal(decide(ev('lil-slim:fixer', 'nope', { stop_hook_active: true })), null);
});

test('other agents, bare names and other events pass', () => {
  assert.equal(decide(ev('lil-slim:explorer', 'nope')), null);
  assert.equal(decide(ev('fixer', 'nope')), null);
  assert.equal(decide(ev('otherplug:fixer', 'nope')), null);
  assert.equal(decide({ ...ev('lil-slim:fixer', 'nope'), hook_event_name: 'Stop' }), null);
  assert.equal(decide({}), null);
});

test('missing or non-string message fails open', () => {
  assert.equal(decide({ hook_event_name: 'SubagentStop', agent_type: 'lil-slim:fixer' }), null);
  assert.equal(decide(ev('lil-slim:fixer', 42)), null);
  assert.equal(decide(ev('lil-slim:fixer', null)), null);
});
