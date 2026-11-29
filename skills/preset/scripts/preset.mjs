// Usage: node preset.mjs <name> [--dir <agents-dir>]... [--cache]   |   node preset.mjs --list
// Rewrites `model:` and `effort:` frontmatter lines of each agent named in presets.json.
// Entry value: "haiku" (model only) or { "model": "sonnet", "effort": "high" }.
// model "inherit" removes the line. Any agent listed (orchestrator included) is changed; unlisted are not.
// Key "*" is the default for every other .md in the target dirs; a null entry leaves that agent untouched.
// --dir may repeat. --cache adds the newest installed lil-slim plugin cache agents dir.
// Default (no --dir/--cache): the agents dir next to this checkout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const presets = JSON.parse(fs.readFileSync(path.join(here, '..', 'presets.json'), 'utf8'));
const args = process.argv.slice(2);

const spec = (v) => (typeof v === 'string' ? { model: v } : v);

if (args.includes('--list') || args.length === 0) {
  for (const [name, map] of Object.entries(presets)) {
    const row = Object.entries(map).map(([a, v]) => {
      if (v === null) return `${a}=skip`;
      const { model, effort } = spec(v);
      return `${a}=${[model, effort].filter(Boolean).join(':')}`;
    });
    console.log(`${name}: ${row.join(' ')}`);
  }
  process.exit(0);
}

const name = args[0];
const dirs = [];
for (let i = 1; i < args.length; i++) if (args[i] === '--dir') dirs.push(args[++i]);
if (args.includes('--cache')) {
  const base = path.join(os.homedir(), '.claude', 'plugins', 'cache', 'lil-slim-marketplace', 'lil-slim');
  const vers = fs.existsSync(base) ? fs.readdirSync(base).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
  if (vers.length) dirs.push(path.join(base, vers.at(-1), 'agents'));
}
if (!dirs.length) dirs.push(path.resolve(here, '..', '..', '..', 'agents'));

const preset = presets[name];
if (!preset) {
  console.error(`Unknown preset "${name}". Available: ${Object.keys(presets).join(', ')}`);
  process.exit(1);
}

// Expand "*" to every agent file present in the target dirs that has no own entry.
const { '*': fallback, ...named } = preset;
const entries = Object.entries(named).filter(([, v]) => v !== null);
if (fallback) {
  const seen = new Set(Object.keys(named));
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const a = f.replace(/\.md$/, '');
      if (f.endsWith('.md') && !seen.has(a)) { seen.add(a); entries.push([a, fallback]); }
    }
  }
}

let changed = 0;
for (const [agent, value] of entries) {
  const { model, effort } = spec(value);
  let found = false;
  for (const dir of dirs) {
    const file = path.join(dir, `${agent}.md`);
    if (!fs.existsSync(file)) continue;
    found = true;
    const text = fs.readFileSync(file, 'utf8');
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) { console.warn(`skip ${file}: no frontmatter`); continue; }
    let lines = m[1].split(/\r?\n/);
    if (model) {
      lines = lines.filter((l) => !/^model:/.test(l));
      if (model !== 'inherit') lines.push(`model: ${model}`);
    }
    if (effort) {
      lines = lines.filter((l) => !/^effort:/.test(l));
      lines.push(`effort: ${effort}`);
    }
    const next = text.replace(m[1], lines.join('\n'));
    if (next !== text) { fs.writeFileSync(file, next); changed++; }
  }
  if (!found) console.warn(`skip ${agent}: not found in ${dirs.join(', ')}`);
}
console.log(`preset "${name}" applied: ${changed} agent file(s) changed in ${dirs.join(', ')}`);
