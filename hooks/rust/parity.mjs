// Parity check: feed the SAME events to each Node hook and the Rust binary; outputs must match.
// usage: node hooks/rust/parity.mjs <plugin-root> <path-to-lil-hook-binary>
// Exits 1 on any mismatch.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [plug, bin] = process.argv.slice(2);
// PARITY_BARE=1 runs against a plugin root without skills/, for "council skill not installed" cases
// (the real plugin root ships skills/council).
const bare = mkdtempSync(path.join(tmpdir(), 'bare-root-'));
cpSync(path.join(plug, 'hooks', 'scripts'), path.join(bare, 'hooks', 'scripts'), { recursive: true });
const rootFor = (env) => (env?.PARITY_BARE ? bare : plug);
const node = (hook, input, env) => spawnSync(process.execPath, [path.join(rootFor(env), 'hooks', 'scripts', `${hook}.mjs`)], { input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, ...env } });
const rust = (hook, input, env) => spawnSync(bin, [hook], { input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, ...env, CLAUDE_PLUGIN_ROOT: rootFor(env) } });
// compact-plan prints plain text; norm() falls back to trimmed text when it is not JSON.
// check-json: the parser's own message differs (V8 vs serde_json); compare the decision and file, not the wording.
const norm = (s) => { try { return JSON.stringify(JSON.parse(s)).replace(/(is not valid JSON after your edit: ).*?(\. Fix it before continuing\.)/, '$1<parser message>$2'); } catch { return s.trim(); } };

const ws = mkdtempSync(path.join(tmpdir(), 'parity-'));
mkdirSync(path.join(ws, 'src'), { recursive: true });
writeFileSync(path.join(ws, 'src', 'links.js'), 'x');
writeFileSync(path.join(ws, 'f.txt'), 'x');
const A = (n) => `lil-slim:${n}`;
const base = (over = {}) => ({ agent_type: A('ranger'), cwd: ws, session_id: 's', ...over });
const sep = path.sep;
const wsParent = path.dirname(ws);
const guessRoot = path.join(path.dirname(wsParent), 'zz-gone', path.basename(ws), 'src', 'links.js');

const cases = [];
const add = (name, hook, input, env = {}, own = false) => cases.push({ name, hook, input, env, own });

// skill-bootstrap reads the skill file from the plugin root (Node: next to its own script; Rust: CLAUDE_PLUGIN_ROOT)
for (const [n, over] of [['marshal', { agent_type: A('marshal') }], ['plain session', { agent_type: undefined }], ['ranger', { agent_type: A('ranger') }], ['foreign prefix', { agent_type: 'other:marshal' }], ['bare marshal', { agent_type: 'marshal' }]]) {
  add(`bootstrap: ${n}`, 'skill-bootstrap', { hook_event_name: 'SessionStart', ...over });
}
add('bootstrap: wrong event', 'skill-bootstrap', { hook_event_name: 'PreToolUse', agent_type: A('marshal') });
for (const v of ['off', 'OFF', '0', 'false', 'no', 'on', '']) add(`bootstrap: LIL_SLIM_SKILLS=${v || '(empty)'}`, 'skill-bootstrap', { hook_event_name: 'SessionStart' }, { LIL_SLIM_SKILLS: v });

for (const [n, tool, p] of [['missing', 'Grep', 'nope-dir'], ['existing', 'Grep', 'src'], ['file-as-dir', 'Glob', 'f.txt/sub'], ['undefined-glob', 'Glob', 'undefined'], ['empty', 'Grep', ''], ['absolute-missing', 'Grep', path.join(ws, 'gone')]]) {
  add(`guard: ${n}`, 'search-path-guard', base({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: { pattern: 'x', path: p } }));
}
add('guard: non-plugin', 'search-path-guard', base({ agent_type: 'other:agent', hook_event_name: 'PreToolUse', tool_name: 'Grep', tool_input: { path: 'nope' } }));
add('guard: Read ignored', 'search-path-guard', base({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { path: 'nope' } }));
add('guard: rescuable absolute', 'search-path-guard', base({ hook_event_name: 'PreToolUse', tool_name: 'Grep', tool_input: { pattern: 'x', path: path.join(path.dirname(wsParent), 'zz-gone', path.basename(ws), 'src') } }));

add('rescue: dropped parent', 'absolute-path-rescue', base({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: guessRoot, offset: 3, limit: 9 } }));
add('rescue: correct path', 'absolute-path-rescue', base({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: path.join(ws, 'src', 'links.js') } }));
add('rescue: missing tail', 'absolute-path-rescue', base({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: path.join(path.dirname(wsParent), 'zz-gone', path.basename(ws), 'src', 'nope.js') } }));
add('rescue: relative', 'absolute-path-rescue', base({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: 'src/links.js' } }));
add('rescue: dotdot', 'absolute-path-rescue', base({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: path.join(path.dirname(wsParent), 'zz-gone', '..', path.basename(ws), 'src', 'links.js') } }));
add('rescue: Grep path key', 'absolute-path-rescue', base({ hook_event_name: 'PreToolUse', tool_name: 'Grep', tool_input: { pattern: 'x', path: path.join(path.dirname(wsParent), 'zz-gone', path.basename(ws), 'src') } }));
add('rescue: Edit ignored', 'absolute-path-rescue', base({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: guessRoot } }));

const shellCmds = ['rm -rf src', 'git status --short', 'git commit -am x', 'sed -i s/a/b/ f', 'echo hi > out.txt', 'echo hi > /dev/null', 'node --test 2>&1 | tail -3', 'ls && rm x', 'cat a | tee out', 'node -e "require(\'fs\').writeFileSync(\'a\',\'b\')"', 'bash -c "rm -rf x"', 'find . -name x -delete', 'grep -l x . | xargs rm', 'npm install zod', 'git diff HEAD --stat', 'mktemp -d', `rm -rf ${path.join(tmpdir(), 'scratch').replaceAll('\\', '/')}`, 'echo $(rm -rf x)', 'cd "/w" && git log --oneline | head -5', 'curl -o x http://y', 'eval "rm x"', 'FOO=1 rm x', 'cat <<EOF\nhi\nEOF', 'a & b'];
for (const c of shellCmds) for (const a of ['magistrate', 'assayer']) add(`shell[${a}]: ${c.slice(0, 40)}`, 'readonly-shell-guard', base({ agent_type: A(a), hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: c } }));
add('shell: Read tool ignored', 'readonly-shell-guard', base({ agent_type: A('magistrate'), hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { command: 'rm x' } }));
for (const a of ['tracker', 'trialmaster', 'smith', 'other:magistrate']) add(`shell[bare ${a}]: rm`, 'readonly-shell-guard', base({ agent_type: a, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rm -rf src' } }));

const pre = (tool, tool_input) => base({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input });
for (const c of ['git push --force origin main', 'git push -f', 'git push origin main', 'git reset --hard HEAD~1', 'git reset --soft HEAD~1', 'git clean -fd', 'git clean -n', 'git worktree remove x', 'orca worktree rm x', 'rm -rf build', 'rm -fr build', 'rm -r build', 'ls -la', ''])
  add(`destructive: ${c || '(empty)'}`, 'guard-destructive', pre('Bash', { command: c }));
add('destructive: no tool_input', 'guard-destructive', base({ hook_event_name: 'PreToolUse', tool_name: 'Bash' }));
// SLIMSH_ONLY redirect (parity runs with SLIMSH_ONLY unset by default; explicit cases below)
add('destructive: SLIMSH_ONLY asks for Bash', 'guard-destructive', pre('Bash', { command: 'ls' }), { SLIMSH_ONLY: '1' });
add('destructive: SLIMSH_ONLY asks for PowerShell', 'guard-destructive', pre('PowerShell', { command: 'Get-ChildItem' }), { SLIMSH_ONLY: '1' });
add('destructive: SLIMSH_ONLY keeps background', 'guard-destructive', { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm run dev', run_in_background: true } }, { SLIMSH_ONLY: '1' });
add('destructive: SLIMSH_ONLY off', 'guard-destructive', pre('Bash', { command: 'ls' }), { SLIMSH_ONLY: '0' });

for (const f of ['.env', 'app/.env', 'app/.env.local', 'app/.env.example', 'app/.ENV.Sample', '.env.template.bak', 'C:\\k\\id_rsa', 'k/id_ed25519', 'cert.pem', 'Cert.KEY', 'x.p12', 'x.pfx', 'src/env.js', 'src/a.ts', 'keyboard.ts'])
  add(`secrets file: ${f}`, 'guard-secrets', pre('Write', { file_path: f, content: 'x' }));
const fake = { aws: 'AKIA' + 'A'.repeat(16), pk: '-----BEGIN RSA PRIVATE KEY-----', gh: 'ghp_' + 'a'.repeat(36), ant: 'sk-ant-' + 'a'.repeat(20), sk: 'sk-' + 'a'.repeat(32), slack: 'xoxb-' + '1'.repeat(10), none: 'const a = 1' };
for (const [k, v] of Object.entries(fake)) add(`secrets content: ${k}`, 'guard-secrets', pre('Write', { file_path: 'src/a.ts', content: v }));
add('secrets: Edit new_string', 'guard-secrets', pre('Edit', { file_path: 'src/a.ts', old_string: 'x', new_string: fake.gh }));
add('secrets: MultiEdit edits', 'guard-secrets', pre('MultiEdit', { file_path: 'src/a.ts', edits: [{ new_string: 'ok' }, { new_string: fake.aws }] }));

writeFileSync(path.join(ws, 'ok.json'), '{"a":1}');
writeFileSync(path.join(ws, 'bad.JSON'), '{"a":1,}');
writeFileSync(path.join(ws, 'bad.jsonc'), '{"a":1,}');
for (const f of ['ok.json', 'bad.JSON', 'bad.jsonc', 'missing.json'])
  add(`check-json: ${f}`, 'check-json', base({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: path.join(ws, f) } }));

// council-nudge: the once-per-session marker is a file in the OS temp dir shared by both
// implementations, so each implementation gets its OWN session_id (suffix -node / -rust) for every case
// (own: true). The repeat-suppression cases run per implementation below. Base ids are unique per run (pid + counter).
let sidN = 0;
const sid = () => `parity-${process.pid}-${++sidN}`;
const cfgOn = mkdtempSync(path.join(tmpdir(), 'cfg-on-'));
mkdirSync(path.join(cfgOn, 'skills', 'council'), { recursive: true });
writeFileSync(path.join(cfgOn, 'skills', 'council', 'SKILL.md'), 'x');
const cfgOff = mkdtempSync(path.join(tmpdir(), 'cfg-off-'));
const ups = (prompt, over = {}) => ({ hook_event_name: 'UserPromptSubmit', prompt, session_id: sid(), ...over });
const ON = { CLAUDE_CONFIG_DIR: cfgOn };
const OFF = { CLAUDE_CONFIG_DIR: cfgOff, PARITY_BARE: '1' };
const nudge = (name, input, env = ON) => add(`council: ${name}`, 'council-nudge', input, env, true);
nudge('trigger hit', ups('get a second opinion on this design'));
nudge('trigger, mixed case', ups('Convene the COUNCIL please'));
nudge('no trigger', ups('rename this variable'));
nudge('indonesian keyword', ups('minta konsensus dari beberapa model'));
nudge('slash command', ups('/review the council output'));
nudge('slash command with colon', ups('  /lil-slim:x consensus'));
nudge('keyword only in fenced block', ups('look at this\n```\nconsensus panel\n```\nthanks'));
nudge('keyword only in inline code', ups('what does `councils` do here'));
nudge('keyword outside and inside code', ups('`x` but we need a roundtable'));
nudge('empty session_id', ups('second opinion', { session_id: '' }));
nudge('missing session_id', ups('second opinion', { session_id: undefined }));
nudge('session_id sanitized', ups('second opinion', { session_id: `../${sid()}!` }));
nudge('wrong event', ups('second opinion', { hook_event_name: 'SessionStart' }));
nudge('no prompt', ups(undefined));
nudge('skill missing', ups('second opinion'), OFF);

// report-gate: SubagentStop status/verdict gate
const stop = (agent, msg, over = {}) => ({ hook_event_name: 'SubagentStop', agent_type: agent, last_assistant_message: msg, ...over });
for (const s of ['DONE', 'DONE_WITH_CONCERNS', 'BLOCKED', 'NEEDS_CONTEXT']) add(`gate: smith ${s}`, 'report-gate', stop(A('smith'), `<summary>x</summary>\n<status>${s}</status>`));
add('gate: smith spaced status', 'report-gate', stop(A('smith'), '<status> \n DONE </status>'));
for (const m of ['all done', '<status>MAYBE</status>', '', 'status: DONE']) add(`gate: smith blocked "${m}"`, 'report-gate', stop(A('smith'), m));
for (const m of ['Verdict: PASS', 'FAIL: x', 'BLOCKED: env', 'looks fine', 'PASSING and FAILURE', 'bypass', 'PASS_X', 'caféPASS'])
  add(`gate: assayer "${m}"`, 'report-gate', stop(A('assayer'), m));
add('gate: stop_hook_active', 'report-gate', stop(A('smith'), 'nope', { stop_hook_active: true }));
add('gate: stop_hook_active false', 'report-gate', stop(A('smith'), 'nope', { stop_hook_active: false }));
add('gate: foreign agent', 'report-gate', stop('otherplug:smith', 'nope'));
add('gate: bare agent', 'report-gate', stop('smith', 'nope'));
add('gate: other plugin agent', 'report-gate', stop(A('ranger'), 'nope'));
add('gate: no agent_type', 'report-gate', stop(undefined, 'nope'));
add('gate: missing message', 'report-gate', stop(A('smith'), undefined));
add('gate: non-string message', 'report-gate', stop(A('smith'), 42));
add('gate: null message', 'report-gate', stop(A('assayer'), null));
add('gate: wrong event', 'report-gate', stop(A('smith'), 'nope', { hook_event_name: 'Stop' }));

// compact-plan: fixture tree with mtimes set explicitly so ordering is deterministic
const cp = mkdtempSync(path.join(tmpdir(), 'parity-plan-'));
const putPlan = (rel, text, day) => {
  const f = path.join(cp, rel);
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, text);
  const t = new Date(2020, 0, day);
  utimesSync(f, t, t);
};
putPlan('docs/plans/open.md', '# P\n- [x] a\n- [ ] b\n', 1);
putPlan('docs/plans/done.md', '---\nstatus: done\n---\n- [ ] leftover\n', 2);
putPlan('docs/plans/crlf-done.md', '---\r\nStatus:  DONE \r\n---\r\n- [ ] x\r\n', 3);
putPlan('docs/plans/ticked.md', '- [x] a\n', 4);
putPlan('docs/plans/notes.txt', '- [ ] a\n', 5);
putPlan('docs/plans/star.md', 'x\n  * [ ] a\n', 6);
putPlan('docs/lil-slim/plans/two.md', '- [ ] z\n', 7);
putPlan('.slim-claude/deepwork/run1/progress.md', 'phase 1\n', 8);
putPlan('.slim-claude/deepwork/run2/progress.md', '', 9);
const cpMany = mkdtempSync(path.join(tmpdir(), 'parity-plan-many-'));
for (let i = 0; i < 12; i++) {
  const f = path.join(cpMany, 'docs', 'plans', `p${i}.md`);
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, '- [ ] t\n');
  utimesSync(f, new Date(2020, 0, 1 + i), new Date(2020, 0, 1 + i));
}
const pre2 = (cwd, over = {}) => ({ hook_event_name: 'PreCompact', cwd, ...over });
add('compact: mixed fixture', 'compact-plan', pre2(cp));
add('compact: cap 10', 'compact-plan', pre2(cpMany));
add('compact: cwd with trailing slash', 'compact-plan', pre2(cp + '/'));
add('compact: cwd with dot segments', 'compact-plan', pre2(path.join(cp, 'docs', '..')));
add('compact: empty cwd dir', 'compact-plan', pre2(ws));
add('compact: missing dir', 'compact-plan', pre2(path.join(cp, 'nope')));
add('compact: no cwd', 'compact-plan', pre2(undefined));
add('compact: empty cwd', 'compact-plan', pre2(''));
add('compact: wrong event', 'compact-plan', pre2(cp, { hook_event_name: 'SessionStart' }));

const results = [];
for (const c of cases) {
  const withSid = (suffix) => (c.own && c.input.session_id ? { ...c.input, session_id: c.input.session_id + suffix } : c.input);
  const n = node(c.hook, withSid('-node'), c.env);
  const r = rust(c.hook, withSid('-rust'), c.env);
  const same = norm(n.stdout) === norm(r.stdout) && n.status === 0 && r.status === 0;
  results.push({ ...c, same, n: norm(n.stdout).slice(0, 170), r: norm(r.stdout).slice(0, 170), rs: r.status, ns: n.status });
}

// tool-loop-guard: replay a 6-step sequence against separate state dirs in each implementation
const seq = [];
for (let i = 1; i <= 6; i++) seq.push(['PostToolUse', { tool_name: 'Read', tool_input: { file_path: 'a' }, tool_response: { content: 'same', durationMs: 10 + i } }, `post${i}`]);
seq.push(['PreToolUse', { tool_name: 'Read', tool_input: { file_path: 'a' } }, 'pre-after-6']);
seq.push(['PreToolUse', { tool_name: 'Bash', tool_input: { command: 'ls' } }, 'pre-bash']);
seq.push(['PostToolUse', { tool_name: 'Agent', tool_input: {}, tool_response: {} }, 'post-agent-exempt']);
const sn = mkdtempSync(path.join(tmpdir(), 'st-node-')), sr = mkdtempSync(path.join(tmpdir(), 'st-rust-'));
for (const [ev, body, label] of seq) {
  const input = base({ hook_event_name: ev, ...body });
  const n = node('tool-loop-guard', input, { CLAUDE_PLUGIN_DATA: sn });
  const r = rust('tool-loop-guard', input, { CLAUDE_PLUGIN_DATA: sr });
  results.push({ name: `loop: ${label}`, same: norm(n.stdout) === norm(r.stdout), n: norm(n.stdout).slice(0, 120), r: norm(r.stdout).slice(0, 120), ns: n.status, rs: r.status });
}
// cross-read: state written by Rust must be understood by Node and vice versa
const sx = mkdtempSync(path.join(tmpdir(), 'st-x-'));
for (let i = 1; i <= 4; i++) rust('tool-loop-guard', base({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: 'x' }, tool_response: { c: 1 } }), { CLAUDE_PLUGIN_DATA: sx });
const nodeAfterRust = node('tool-loop-guard', base({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: 'x' }, tool_response: { c: 1 } }), { CLAUDE_PLUGIN_DATA: sx });
const nodePre = node('tool-loop-guard', base({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: 'x' } }), { CLAUDE_PLUGIN_DATA: sx });
results.push({ name: 'loop: Node continues Rust state (5th post, then pre denies)', same: /5 times/.test(nodeAfterRust.stdout) && /"deny"/.test(nodePre.stdout), n: norm(nodePre.stdout).slice(0, 120), r: '', ns: 0, rs: 0 });

// council-nudge repeat: the second call in the same session must be silent; one session per implementation.
for (const [name, env, nudged] of [['repeat in same session', ON, true], ['repeat with skill missing stays silent', OFF, false]]) {
  const base = sid();
  const twice = (fn, suffix) => [0, 1].map(() => norm(fn('council-nudge', ups('second opinion', { session_id: base + suffix }), env).stdout));
  const [n1, n2] = twice(node, '-node');
  const [r1, r2] = twice(rust, '-rust');
  results.push({ name: `council: ${name}`, same: n1 === r1 && n2 === '' && r2 === '' && (n1 !== '') === nudged, n: `${n1.slice(0, 60)} | ${n2}`, r: `${r1.slice(0, 60)} | ${r2}`, ns: 0, rs: 0 });
}

const bad = results.filter((x) => !x.same);
console.log(`parity: ${results.length - bad.length}/${results.length} identical`);
process.exitCode = bad.length ? 1 : 0;
for (const b of bad) console.log(`\nMISMATCH ${b.name}\n  node(${b.ns}): ${b.n}\n  rust(${b.rs}): ${b.r}`);
