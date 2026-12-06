import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { decide } from '../hooks/scripts/compact-plan.mjs';

const ev = (cwd) => ({ hook_event_name: 'PreCompact', cwd });
const put = (dir, rel, text) => {
  const f = path.join(dir, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  return f;
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'compact-plan-'));

test('lists open plans and progress.md only', () => {
  const d = tmp();
  try {
    const open = put(d, 'docs/plans/open.md', '# P\n- [x] a\n- [ ] b\n');
    put(d, 'docs/plans/done.md', '---\nstatus: done\n---\n- [ ] leftover\n');
    put(d, 'docs/plans/ticked.md', '- [x] a\n- [x] b\n');
    const open2 = put(d, 'docs/lil-slim/plans/two.md', '- [ ] z\n');
    const prog = put(d, '.slim-claude/deepwork/run1/progress.md', 'phase 1 done\n');
    const out = decide(ev(d));
    const lines = out.split('\n');
    assert.match(lines[0], /^Keep these in-progress plan files/);
    assert.deepEqual(lines.slice(1).sort(), [open, open2, prog].sort());
    assert.ok(out.length < 10000);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('caps at 10 paths, newest first', () => {
  const d = tmp();
  try {
    for (let i = 0; i < 12; i++) {
      const f = put(d, `docs/plans/p${i}.md`, '- [ ] t\n');
      fs.utimesSync(f, new Date(2020, 0, 1 + i), new Date(2020, 0, 1 + i));
    }
    const lines = decide(ev(d)).split('\n').slice(1);
    assert.equal(lines.length, 10);
    assert.equal(path.basename(lines[0]), 'p11.md');
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('empty dir, missing cwd and other events give null', () => {
  const d = tmp();
  try {
    assert.equal(decide(ev(d)), null);
    assert.equal(decide({ hook_event_name: 'PreCompact' }), null);
    assert.equal(decide({ hook_event_name: 'SessionStart', cwd: d }), null);
    assert.equal(decide(ev(path.join(d, 'nope'))), null);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});
