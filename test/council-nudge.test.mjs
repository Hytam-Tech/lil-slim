import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TEXT, TRIGGER, decide } from '../hooks/scripts/council-nudge.mjs';

const SKILL = /council[/]SKILL[.]md$/;
const fwd = (p) => p.replaceAll(String.fromCharCode(92), '/');
/** Fake fs/env: skill installed under the config dir, markers kept in a Set. */
function deps(over = {}) {
  const files = new Set(over.files ?? []);
  return {
    root: '/plug',
    tmp: '/tmp',
    env: { CLAUDE_CONFIG_DIR: '/cfg' },
    exists: (p) => files.has(fwd(p)) || (over.skill !== false && SKILL.test(fwd(p)) && fwd(p).startsWith('/cfg')),
    write: (p) => files.add(fwd(p)),
    files,
    ...over.deps,
  };
}
const ev = (prompt, over = {}) => ({ hook_event_name: 'UserPromptSubmit', prompt, session_id: 's1', ...over });

test('trigger words nudge with the council text', () => {
  const out = decide(ev('get a second opinion on this'), deps());
  assert.equal(out.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.equal(out.hookSpecificOutput.additionalContext, TEXT);
  assert.doesNotMatch(TEXT, /slim-claude/);
});

test('TRIGGER matches English and Indonesian keywords, not substrings', () => {
  for (const w of ['Council', 'consensus', 'multi-model', 'multimodel', 'deliberating', 'konsensus', 'pendapat kedua', 'dewan'])
    assert.match(w, TRIGGER, w);
  for (const w of ['counsel', 'counciling', 'panels of glass x', 'rename a variable'])
    assert.doesNotMatch(w, TRIGGER, w);
});

test('no trigger, other events, missing prompt give nothing', () => {
  assert.equal(decide(ev('rename this variable'), deps()), null);
  assert.equal(decide(ev('second opinion', { hook_event_name: 'SessionStart' }), deps()), null);
  assert.equal(decide(ev(undefined), deps()), null);
  assert.equal(decide({}, deps()), null);
});

test('keywords inside fenced or inline code are ignored', () => {
  assert.equal(decide(ev('see\n```\nconsensus panel\n```\nok'), deps()), null);
  assert.equal(decide(ev('what does `councils` do'), deps()), null);
  assert.ok(decide(ev('`x` but we need a roundtable'), deps()));
});

test('slash-command prompts are skipped', () => {
  assert.equal(decide(ev('/review the council'), deps()), null);
  assert.equal(decide(ev('  /lil-slim:x consensus'), deps()), null);
  assert.ok(decide(ev('please /review the council'), deps()));
});

test('marker suppresses a repeat in the same session, not other sessions', () => {
  const d = deps();
  assert.ok(decide(ev('second opinion'), d));
  assert.ok(d.files.has('/tmp/lil-slim-council-s1'));
  assert.equal(decide(ev('second opinion'), d), null);
  assert.ok(decide(ev('second opinion', { session_id: 's2' }), d));
});

test('session_id is sanitized; empty id writes no marker and may repeat', () => {
  const d = deps();
  assert.ok(decide(ev('second opinion', { session_id: '../a b!' }), d));
  assert.ok(d.files.has('/tmp/lil-slim-council-ab'));
  const e = deps();
  assert.ok(decide(ev('second opinion', { session_id: '' }), e));
  assert.ok(decide(ev('second opinion', { session_id: undefined }), e));
  assert.equal(e.files.size, 0);
});

test('a failing marker write still nudges', () => {
  const d = deps({ deps: { write: () => { throw new Error('ro'); } } });
  assert.ok(decide(ev('second opinion'), d));
});

test('silent, and no marker, unless the council skill is installed', () => {
  const none = deps({ skill: false });
  assert.equal(decide(ev('second opinion'), none), null);
  assert.equal(none.files.size, 0);
  const inPlugin = deps({ skill: false, files: ['/plug/skills/council/SKILL.md'] });
  assert.ok(decide(ev('second opinion'), inPlugin));
});

test('config dir falls back to ~/.claude via USERPROFILE then HOME', () => {
  const seen = [];
  const exists = (p) => (seen.push(fwd(p)), false);
  decide(ev('second opinion'), { root: '/plug', exists, env: { USERPROFILE: '/u', HOME: '/h' } });
  assert.ok(seen.includes('/u/.claude/skills/council/SKILL.md'));
  seen.length = 0;
  decide(ev('second opinion'), { root: '/plug', exists, env: { HOME: '/h' } });
  assert.ok(seen.includes('/h/.claude/skills/council/SKILL.md'));
});
