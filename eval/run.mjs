// Usage: node eval/run.mjs --agent magistrate --prompt <file> [--runs 3] [--label baseline] [--model sonnet] [--effort high]
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => {
  if (v.startsWith('--')) acc.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));
const agent = a.agent, label = a.label || 'baseline', runs = +(a.runs || 3);
const model = a.model || 'sonnet', effort = a.effort || 'high';
if (!['magistrate', 'tracker', 'trialmaster'].includes(agent) || !a.prompt) {
  console.error('need --agent magistrate|tracker|trialmaster --prompt <file>'); process.exit(2);
}
const prompt = resolve(a.prompt);
if (!existsSync(prompt)) { console.error('no prompt file', prompt); process.exit(2); }

// Rebuild fixtures once, outside the repo. Root passed explicitly so sh and node agree on the path.
const root = join(tmpdir(), 'lil-eval').split(String.fromCharCode(92)).join('/');
const mk = spawnSync('sh', [join(here, 'make-fixtures.sh')], { encoding: 'utf8', env: { ...process.env, EVAL_FIXTURE_ROOT: root } });
if (mk.status !== 0) { console.error(mk.stderr); process.exit(1); }
const cwd = join(root, agent);

const TOOLS = 'Read,Glob,Grep,Bash';
// ponytail: all three agents share one tool set; split per agent if frontmatter diverges.
const flags = [
  '-p', '--output-format', 'json',
  '--system-prompt-file', `"${prompt}"`,
  '--tools', TOOLS, '--allowedTools', TOOLS,
  '--model', model, '--effort', effort,
  '--setting-sources=', // no user/project/local settings: no hooks, no vault injection, no CLAUDE.md-from-settings
  '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands',
];
const user = 'Review the change in this repository (git diff HEAD~1) against SPEC.md. Report your findings in your output format.';
console.log('claude ' + flags.join(' ') + `   # cwd=${cwd}, user msg on stdin`);

const outDir = join(here, 'results', label);
mkdirSync(outDir, { recursive: true });
for (let n = 1; n <= runs; n++) {
  const t0 = Date.now();
  // shell:true needed on Windows (claude is a .cmd shim); all args are space-free or pre-quoted, prompt goes via stdin.
  const r = spawnSync('claude', flags, { cwd, input: user, encoding: 'utf8', shell: true, timeout: 600000, maxBuffer: 64 << 20 });
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  let j; try { j = JSON.parse(r.stdout); } catch {}
  if (r.status !== 0 || !j || j.is_error || !j.result) {
    console.error(`run ${n} FAILED status=${r.status} signal=${r.signal} ${secs}s\n${(r.stderr || '').slice(0, 500)}\n${(r.stdout || '').slice(0, 500)}`);
    writeFileSync(join(outDir, `${agent}-${n}.failed.txt`), `${r.stderr}\n${r.stdout}`);
    if (n === 1) { console.error('first run failed: stopping'); process.exit(1); }
    continue;
  }
  writeFileSync(join(outDir, `${agent}-${n}.md`), j.result);
  writeFileSync(join(outDir, `${agent}-${n}.meta.json`), JSON.stringify({ secs: +secs, cost: j.total_cost_usd, turns: j.num_turns }));
  console.log(`run ${n} ok ${secs}s $${j.total_cost_usd} turns=${j.num_turns} words=${j.result.split(/\s+/).length}`);
}
