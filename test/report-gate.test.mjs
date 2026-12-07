import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decide } from '../hooks/scripts/report-gate.mjs';

const ev = (agent, msg, extra = {}) => ({
  hook_event_name: 'SubagentStop',
  agent_type: agent,
  last_assistant_message: msg,
  ...extra,
});

test('smith with a status passes', () => {
  for (const s of ['DONE', 'DONE_WITH_CONCERNS', 'BLOCKED', 'NEEDS_CONTEXT']) {
    assert.equal(decide(ev('lil-slim:smith', `<summary>x</summary>\n<status>${s}</status>`)), null);
  }
});

test('smith without a valid status is blocked', () => {
  for (const m of ['all done', '<status>MAYBE</status>', '']) {
    const out = decide(ev('lil-slim:smith', m));
    assert.equal(out.decision, 'block');
    assert.match(out.reason, /missing .*status/);
  }
});

test('assayer needs PASS, FAIL or BLOCKED as a word', () => {
  assert.equal(decide(ev('lil-slim:assayer', 'Verdict: PASS')), null);
  assert.equal(decide(ev('lil-slim:assayer', 'FAIL: test x')), null);
  assert.equal(decide(ev('lil-slim:assayer', 'BLOCKED: no env')), null);
  assert.equal(decide(ev('lil-slim:assayer', 'looks fine')).decision, 'block');
  assert.equal(decide(ev('lil-slim:assayer', 'PASSING and FAILURE')).decision, 'block');
});

test('stop_hook_active never blocks again', () => {
  assert.equal(decide(ev('lil-slim:smith', 'nope', { stop_hook_active: true })), null);
});

test('other agents, bare names and other events pass', () => {
  assert.equal(decide(ev('lil-slim:ranger', 'nope')), null);
  assert.equal(decide(ev('smith', 'nope')), null);
  assert.equal(decide(ev('otherplug:smith', 'nope')), null);
  assert.equal(decide({ ...ev('lil-slim:smith', 'nope'), hook_event_name: 'Stop' }), null);
  assert.equal(decide({}), null);
});

test('missing or non-string message fails open', () => {
  assert.equal(decide({ hook_event_name: 'SubagentStop', agent_type: 'lil-slim:smith' }), null);
  assert.equal(decide(ev('lil-slim:smith', 42)), null);
  assert.equal(decide(ev('lil-slim:smith', null)), null);
});
