import fs from 'node:fs';
import path from 'node:path';

import { isMain, parseInput } from './lib/hook-io.mjs';

const MAX = 10;

function ls(fsImpl, dir) {
  try {
    return fsImpl.readdirSync(dir);
  } catch {
    return [];
  }
}

function isOpenPlan(text) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (fm && /^status:\s*done\s*$/im.test(fm[1])) return false;
  return /^\s*[-*]\s+\[ \]/m.test(text);
}

/** PreCompact: name in-flight plan files so the summary keeps them. Plain text, not JSON. */
export function decide(input, fsImpl = fs) {
  if (input.hook_event_name !== 'PreCompact') return null;
  const cwd = input.cwd;
  if (typeof cwd !== 'string' || !cwd) return null;

  const found = [];
  const add = (file, keep) => {
    try {
      if (!keep(fsImpl.readFileSync(file, 'utf8'))) return;
      found.push({ file, mtime: fsImpl.statSync(file).mtimeMs });
    } catch {
      // unreadable file: skip
    }
  };
  for (const rel of ['docs/plans', 'docs/lil-slim/plans']) {
    const dir = path.join(cwd, rel);
    for (const f of ls(fsImpl, dir)) {
      if (f.endsWith('.md')) add(path.join(dir, f), isOpenPlan);
    }
  }
  const dw = path.join(cwd, '.slim-claude', 'deepwork');
  for (const d of ls(fsImpl, dw)) add(path.join(dw, d, 'progress.md'), () => true);

  if (found.length === 0) return null;
  const paths = found
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, MAX)
    .map((x) => x.file);
  return `Keep these in-progress plan files in the summary, by path, with which task is next:\n${paths.join('\n')}`;
}

if (isMain(import.meta.url)) {
  try {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    const input = parseInput(Buffer.concat(chunks).toString('utf8'));
    const out = input && decide(input);
    if (out) process.stdout.write(out);
  } catch {
    // never block compaction because of a hook bug
  }
}
