import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const agentsDir = path.join(root, 'agents');

export const FORBIDDEN =
  /task_status|task_cancel|task_reply|apply_patch|wait_for_user|OpenCode|@explorer|@fixer|@oracle|@designer|@observer/;

function parse(file) {
  const text = readFileSync(file, 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(m, `${file}: frontmatter`);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (v.startsWith('[') && v.endsWith(']')) {
      v = v
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    fm[k] = v;
  }
  return { fm, body: m[2] };
}

const extrasDir = path.join(root, 'extras', 'agents');
const load = (dir) =>
  Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => [f.slice(0, -3), parse(path.join(dir, f))]),
  );
const coreAgents = load(agentsDir);
const extraAgents = load(extrasDir);
const agents = { ...coreAgents, ...extraAgents };

const CORE = ['artisan', 'ranger', 'smith', 'scryer', 'sage', 'marshal', 'assayer'];
const AUDIT = ['magistrate', 'tracker', 'sweeper', 'warden', 'trialmaster'];
const DOCS = ['loremaster', 'scribe'];
const UTIL = ['surgeon', 'apprentice', 'heretic'];
const COUNCIL = ['conclave', 'elder'];
const EXTRAS = [...AUDIT, ...DOCS, ...UTIL, ...COUNCIL].sort();
const ALL = [...CORE, ...EXTRAS].sort();

test('core agents/ holds all nineteen plugin agents (7 core + 12 promoted extras)', () => {
  assert.deepEqual(Object.keys(coreAgents).sort(), ALL);
  assert.equal(ALL.length, 19);
});

test('extras/agents/ copies match agents/ except the preset-managed model: and effort: lines', () => {
  const strip = (s) => s.split('\n').filter((l) => !/^(model|effort):/.test(l)).join('\n');
  for (const n of EXTRAS) {
    const a = readFileSync(path.join(extrasDir, `${n}.md`), 'utf8');
    const b = readFileSync(path.join(agentsDir, `${n}.md`), 'utf8');
    assert.equal(strip(b), strip(a), `${n}: agents/ drifted from extras/agents/`);
  }
});

test('extras/agents/ still holds the twelve promoted agents', () => {
  assert.deepEqual(Object.keys(extraAgents).sort(), EXTRAS);
  assert.equal(EXTRAS.length, 12);
});

test('leaf agents cannot use the Agent tool (sage/artisan may only reach scryer)', () => {
  const mayDispatch = new Set(['marshal', 'sage', 'artisan']);
  for (const n of ALL.filter((x) => !mayDispatch.has(x))) {
    const { fm } = agents[n];
    const allow = fm.tools === undefined ? null : String(fm.tools);
    const deny = String(fm.disallowedTools ?? '');
    const blocked = allow !== null ? !/\bAgent\b/.test(allow) : /\bAgent\b/.test(deny);
    assert.ok(blocked, `${n} can dispatch`);
  }
  for (const n of ['ranger', 'sage', 'artisan', 'smith', 'scryer']) {
    assert.match(agents[n].body, /do not (dispatch|spawn)/i, n);
  }
});

test('audit and council agents cannot edit files', () => {
  for (const n of [...AUDIT, 'conclave', 'elder', 'surgeon', 'assayer']) {
    const { fm } = agents[n];
    const allow = fm.tools === undefined ? null : String(fm.tools);
    if (allow !== null) {
      assert.doesNotMatch(allow, /\b(Edit|Write|NotebookEdit)\b/, `${n} allow`);
    } else {
      const d = String(fm.disallowedTools);
      assert.ok(d.includes('Edit') && d.includes('Write'), `${n} deny`);
    }
  }
  for (const n of DOCS) assert.match(String(agents[n].fm.tools), /Write/, n);
});

test('marshal routes to every dispatchable agent with a Don\'t clause', () => {
  const b = agents.marshal.body;
  const routed = ALL.filter(
    (x) => !['marshal', 'elder', 'conclave', 'heretic', 'apprentice'].includes(x),
  );
  for (const n of routed) {
    // artisan's upstream line is a rule ("Never do UI/design work yourself"),
    // not a Delegate/Don't pair
    const clause = n === 'artisan' ? /Never do UI/ : /(Don't|Delegate)/;
    const tag = `lil-slim:${n}`;
    const line = b.split('\n').find((l) => l.startsWith(`\`${tag}\``));
    assert.ok(line, `${n}: no routing line`);
    assert.match(line, clause, n);
  }
  assert.match(b, /Extra specialists \(plugin agents, dispatched as `lil-slim:<name>`\)/);
});

test('copied agents carry no sibling-plugin names or optional third-party tools', () => {
  for (const [n, { fm, body }] of Object.entries(agents)) {
    assert.doesNotMatch(body + fm.description, /slim-claude/, n);
    assert.doesNotMatch(body, /\brtk\b/, n);
  }
});

test('each agent has name = filename, description, no colon in name', () => {
  for (const [name, { fm }] of Object.entries(agents)) {
    assert.equal(fm.name, name);
    assert.ok(!name.includes(':'));
    assert.ok(fm.description && fm.description.length > 10, name);
  }
});

test('no OpenCode-only vocabulary in any agent', () => {
  for (const [name, { fm, body }] of Object.entries(agents)) {
    assert.doesNotMatch(body, FORBIDDEN, name);
    assert.doesNotMatch(fm.description, FORBIDDEN, name);
  }
});

test('read-only agents cannot write', () => {
  for (const n of ['ranger', 'sage']) {
    const d = agents[n].fm.disallowedTools;
    assert.ok(String(d).includes('Edit') && String(d).includes('Write'), n);
  }
  assert.equal(agents.scryer.fm.tools, 'Read');
});

test('core agent model/effort frontmatter is valid (values are rewritten by the preset hook)', () => {
  for (const [n, { fm }] of Object.entries(coreAgents)) {
    if (fm.model !== undefined) assert.ok(['haiku', 'sonnet', 'opus'].includes(fm.model), `${n} model ${fm.model}`);
    if (fm.effort !== undefined) assert.ok(['low', 'medium', 'high', 'xhigh', 'max'].includes(fm.effort), `${n} effort ${fm.effort}`);
  }
});

test('preset tiers: every entry is valid, balanced and mine keep their intent', () => {
  const presets = JSON.parse(readFileSync(path.join(root, 'skills', 'preset', 'presets.json'), 'utf8'));
  const M = ['haiku', 'sonnet', 'opus', 'inherit'];
  const E = ['low', 'medium', 'high', 'xhigh', 'max'];
  for (const [p, entries] of Object.entries(presets)) {
    for (const [a, v] of Object.entries(entries)) {
      if (v === null) continue;
      assert.ok(M.includes(v.model), `${p}.${a} model`);
      assert.ok(E.includes(v.effort), `${p}.${a} effort`);
    }
  }
  assert.deepEqual(presets.balanced.ranger, { model: 'haiku', effort: 'low' });
  assert.deepEqual(presets.balanced.sage, { model: 'sonnet', effort: 'high' });
  assert.deepEqual(presets.mine.marshal, { model: 'opus', effort: 'medium' });
});

test('every preloaded skill exists', () => {
  for (const [name, { fm }] of Object.entries(agents)) {
    for (const s of fm.skills ?? []) {
      assert.ok(s.startsWith('lil-slim:'), `${name}: ${s} unprefixed`);
      const dir = s.slice('lil-slim:'.length);
      assert.ok(
        existsSync(path.join(root, 'skills', dir, 'SKILL.md')),
        `${name} -> ${s}`,
      );
    }
  }
});

test('marshal delegates by prefixed name and specialists do not dispatch', () => {
  assert.match(agents.marshal.body, /lil-slim:ranger/);
  assert.match(agents.marshal.body, /lil-slim:smith/);
  for (const n of ['ranger', 'sage', 'artisan', 'smith', 'scryer']) {
    assert.match(agents[n].body, /do not (dispatch|spawn)/i, n);
  }
});

test('leaf specialists cannot use the Agent tool', () => {
  for (const n of ['ranger', 'smith']) {
    const d = agents[n].fm.disallowedTools;
    assert.ok(String(d ?? '').includes('Agent'), n);
  }
});

test('.mcp.json declares context7 and gh_grep', () => {
  const j = JSON.parse(readFileSync(path.join(root, '.mcp.json'), 'utf8'));
  assert.ok(j.mcpServers.context7.url.includes('context7'));
  assert.ok(j.mcpServers.gh_grep.url.includes('grep.app'));
});

test('marshal keeps per-agent delegate/do-not routing criteria', () => {
  const b = agents.marshal.body;
  assert.match(b, /Never do UI\/design work yourself/);
  assert.match(b, /Don't:[^\n]*small/);
  assert.match(b, /escalation, not a default/);
  assert.match(b, /full file path/);
});

test('read-only agents have no shell tools', () => {
  for (const n of ['ranger', 'sage']) {
    const d = String(agents[n].fm.disallowedTools);
    for (const t of ['Bash', 'PowerShell', 'Monitor']) {
      assert.ok(d.includes(t), `${n} allows ${t}`);
    }
  }
});

test('marshal carries the basics the default prompt would have', () => {
  const b = agents.marshal.body;
  assert.match(b, /prefer dedicated file\/search tools over shell/i);
  assert.match(b, /authorized security testing/i);
  assert.match(b, /Reference code as `?file_path:line_number/);
});

test('every extras agent declares its model tier explicitly', () => {
  for (const [n, { fm }] of Object.entries(extraAgents)) {
    assert.ok(fm.model, `${n} has no model: line (it would inherit the session model)`);
  }
});

test('extras model tiers: council on opus, the rest on sonnet or haiku', () => {
  assert.equal(extraAgents.conclave.fm.model, 'opus');
  for (const n of Object.keys(extraAgents).filter((x) => x !== 'conclave')) {
    assert.ok(['sonnet', 'haiku'].includes(extraAgents[n].fm.model), n);
  }
});

test('README documents the model tiers and the user-level agent default', () => {
  const r = readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.match(r, /### Model tiers/);
  assert.match(r, /~\/\.claude\/settings\.json/);
  assert.match(r, /`model:` and `effort:` in `agents\/<name>\.md`/);
  assert.match(r, /`preset` skill/);
});

test('heretic challenges proposals and stays read-only', () => {
  const { fm, body } = extraAgents.heretic;
  assert.equal(fm.model, 'sonnet');
  assert.equal(fm.tools, 'Read, Glob, Grep');
  assert.match(body, /steel-man/i);
  assert.match(body, /failure scenario/i);
  assert.match(body, /verdict/i);
  assert.match(body, /do not dispatch other agents/i);
});

test('apprentice runs commands and may commit, but never rewrites history', () => {
  const { fm, body } = extraAgents['apprentice'];
  assert.equal(fm.model, 'sonnet');
  assert.equal(fm.tools, 'Read, Glob, Grep, Bash, mcp__plugin_lil-slim_slimsh__run, mcp__plugin_lil-slim_slimsh__run_batch');
  assert.match(body, /PASS, FAIL, or BLOCKED/);
  assert.match(body, /Never amend, rebase, reset --hard/);
  assert.match(body, /do not dispatch other agents/i);
});

test('apprentice is not in the read-only shell guard, so it can commit', async () => {
  const { READONLY_SHELL_AGENTS } = await import('../hooks/scripts/readonly-shell-guard.mjs');
  assert.ok(!READONLY_SHELL_AGENTS.has('apprentice'));
  assert.ok(!READONLY_SHELL_AGENTS.has('heretic'), 'heretic has no Bash, so the guard is irrelevant');
});

test('third-party notices credit both new agents and their authors', () => {
  const n = readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  assert.match(n, /\bskeptic\b/);
  assert.match(n, /\bfast-generic\b/);
  assert.match(n, /mhenke/);
  assert.match(n, /github\.com\/mhenke/);
});

test('every agent that can commit is told not to add a Claude Code co-author', () => {
  const guard = new Set(['magistrate', 'tracker', 'trialmaster']);
  const committers = Object.entries(agents).filter(([n, { fm }]) => {
    if (guard.has(n)) return false;
    const allow = fm.tools === undefined ? null : String(fm.tools);
    const deny = String(fm.disallowedTools ?? '');
    return allow !== null ? /\bBash\b/.test(allow) : !/\bBash\b/.test(deny);
  });
  assert.ok(committers.length >= 5, 'expected several agents with Bash');
  // apprentice and smith are the two told to commit, so each carries the rule
  // itself; the others inherit it from the session skill, checked separately.
  assert.match(extraAgents['apprentice'].body, /Co-Authored-By/i);
  assert.match(extraAgents['apprentice'].body, /do not add|never add|omit/i);
  assert.match(agents['smith'].body, /Co-Authored-By/i);
  assert.match(agents['smith'].body, /no `Co-Authored-By`|do not add|never add|omit/i);
});
