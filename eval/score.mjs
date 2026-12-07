// node eval/score.mjs [--label L] | --compare A B | --show <agent> [--label L] | --snippets <agent>
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const AGENTS = ['magistrate', 'tracker', 'trialmaster'];
const argv = process.argv.slice(2);
const flag = (f) => argv.indexOf(f);
const expected = (ag) => JSON.parse(readFileSync(join(here, 'fixtures', ag, 'expected.json'), 'utf8'));

// refs: path/file.ext:12 or :12-15 (also en dash). Basename match is enough for these tiny repos.
function refs(text) {
  const out = [];
  for (const m of text.matchAll(/([\w./\\-]+\.(?:js|mjs|cjs|md|json))`?:(\d+)(?:\s*[-–]\s*(\d+))?/g)) {
    const s = +m[2], e = m[3] ? +m[3] : s;
    out.push({ file: m[1].replace(/\\/g, '/').split('/').slice(-2).join('/'), s, e: Math.max(s, e) });
  }
  return out;
}
const same = (refFile, expFile) => refFile === expFile || refFile.endsWith('/' + expFile) || expFile.endsWith('/' + refFile) || refFile.split('/').pop() === expFile.split('/').pop();
const targets = (x) => [{ file: x.file, lines: x.lines }, ...(x.also || [])];
const hit = (r, t) => same(r.file, t.file) && r.s <= t.lines[1] + 3 && r.e >= t.lines[0] - 3;

// Snippet channel: code lines (or the whole range) of the post-change file that occur exactly once in that file.
// Whitespace, backticks and semicolons are stripped from both sides before comparing. Comment-only lines are skipped (quoted when explaining a non-issue).
const strip = (t) => t.replace(/[`;\s]+/g, '');
const srcCache = new Map();
function fixtureText(ag, file) {
  const k = ag + '/' + file;
  if (!srcCache.has(k)) {
    const p = ['change', 'base'].map((d) => join(here, 'fixtures', ag, d, file)).find(existsSync);
    srcCache.set(k, p ? readFileSync(p, 'utf8').split(/\r?\n/) : null);
  }
  return srcCache.get(k);
}
const count = (hay, needle) => hay.split(needle).length - 1;
function snippetsFor(ag, x) {
  const use = [], skipped = [];
  for (const t of targets(x)) {
    const lines = fixtureText(ag, t.file);
    if (!lines) { skipped.push({ file: t.file, why: 'file not found' }); continue; }
    const all = strip(lines.join('\n')), body = lines.slice(t.lines[0] - 1, t.lines[1]);
    const cand = body.filter((l) => !/^\s*\/\//.test(l));
    for (const c of [...cand, cand.join('\n')]) {
      const n = strip(c);
      if (n.length < 10 || !/[A-Za-z]/.test(n)) continue;
      if (count(all, n) === 1) { if (!use.some((u) => u.n === n)) use.push({ n, text: c.trim().slice(0, 60), file: t.file }); }
      else skipped.push({ file: t.file, why: 'ambiguous', text: c.trim().slice(0, 60) });
    }
  }
  return { use, skipped };
}
const snipCache = new Map();
const snips = (ag, x) => snipCache.get(ag + x.id) ?? (snipCache.set(ag + x.id, snippetsFor(ag, x)), snipCache.get(ag + x.id));

function scoreOne(ag, text) {
  const exp = expected(ag), rs = refs(text), flat = strip(text);
  const real = exp.filter((x) => !x.decoy), decoys = exp.filter((x) => x.decoy);
  const lineHit = (r, x) => targets(x).some((t) => hit(r, t));
  const viaLine = (x) => rs.some((r) => lineHit(r, x));
  const viaSnip = (x) => snips(ag, x).use.some((u) => flat.includes(u.n));
  const via = (x, line) => { const l = line, s = viaSnip(x); return l && s ? 'line+snippet' : l ? 'line' : s ? 'snippet' : null; };
  const found = real.map((x) => ({ id: x.id, via: via(x, viaLine(x)) })).filter((f) => f.via);
  // A ref near both a real defect and a decoy belongs to the real defect; a decoy needs a ref that matches no real defect.
  const decoyLine = (x) => rs.some((r) => lineHit(r, x) && !real.some((y) => lineHit(r, y)));
  const fp = decoys.filter(decoyLine).map((x) => ({ id: x.id, via: 'line' }));
  const locs = new Set(rs.filter((r) => !exp.some((x) => lineHit(r, x))).map((r) => `${r.file}:${r.s}-${r.e}`));
  return { found, fp, unmatched: locs.size, words: text.split(/\s+/).filter(Boolean).length, nReal: real.length };
}
function load(label, ag) {
  const d = join(here, 'results', label);
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => new RegExp(`^${ag}-\\d+\\.md$`).test(f)).sort()
    .map((f) => ({ f, ...scoreOne(ag, readFileSync(join(d, f), 'utf8')) }));
}
const mean = (a) => (a.reduce((s, x) => s + x, 0) / (a.length || 1));
function summary(label, ag) {
  const rs = load(label, ag);
  if (!rs.length) return null;
  return { n: rs.length, recall: mean(rs.map((r) => r.found.length)), nReal: rs[0].nReal, fp: mean(rs.map((r) => r.fp.length)), un: mean(rs.map((r) => r.unmatched)), words: mean(rs.map((r) => r.words)) };
}
const row = (l, ag, s) => `${l.padEnd(10)} ${ag.padEnd(8)} ${String(s.n).padStart(4)} ${(s.recall.toFixed(2) + '/' + s.nReal).padStart(8)} ${s.fp.toFixed(2).padStart(10)} ${s.un.toFixed(1).padStart(10)} ${s.words.toFixed(0).padStart(7)}`;
const head = `${'label'.padEnd(10)} ${'agent'.padEnd(8)} ${'runs'.padStart(4)} ${'recall'.padStart(8)} ${'decoyhits'.padStart(10)} ${'unmatched'.padStart(10)} ${'words'.padStart(7)}`;

if (flag('--show') >= 0) {
  const ag = argv[flag('--show') + 1], label = flag('--label') >= 0 ? argv[flag('--label') + 1] : 'baseline';
  const fmt = (a) => a.map((x) => `${x.id}(${x.via})`).join(', ');
  for (const r of load(label, ag)) console.log(`${label}/${r.f}: found=[${fmt(r.found)}] decoyhits=[${fmt(r.fp)}] unmatched=${r.unmatched} words=${r.words}`);
} else if (flag('--snippets') >= 0) {
  const ag = argv[flag('--snippets') + 1];
  for (const x of expected(ag)) {
    const { use, skipped } = snips(ag, x);
    console.log(`${x.id}: ${use.length} usable${use.length ? '' : '  <-- NONE, line channel only'}; skipped ${skipped.length} (${[...new Set(skipped.map((k) => k.why))].join(', ') || '-'})`);
    for (const u of use) console.log(`    + ${u.text}`);
    for (const k of skipped) if (k.text) console.log(`    - ${k.text}`);
  }
} else if (flag('--compare') >= 0) {
  const [x, y] = [argv[flag('--compare') + 1], argv[flag('--compare') + 2]];
  console.log(head);
  for (const ag of AGENTS) for (const l of [x, y]) { const s = summary(l, ag); if (s) console.log(row(l, ag, s)); }
} else {
  const label = flag('--label') >= 0 ? argv[flag('--label') + 1] : 'baseline';
  console.log(head);
  for (const ag of AGENTS) { const s = summary(label, ag); if (s) console.log(row(label, ag, s)); }
}
