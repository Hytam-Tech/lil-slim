// Asks for confirmation (never denies) before hard-to-reverse shell commands.
// Opt-in SLIMSH_ONLY=1 also redirects Bash/PowerShell (except background
// commands) to the slimsh MCP server, when a binary exists for this platform.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PATTERNS = [
  [/\bgit\s+push\b[^|;&]*(--force\b|--force-with-lease\b|\s-f\b)/, 'force-push rewrites remote history'],
  [/\bgit\s+reset\s+--hard\b/, 'git reset --hard discards uncommitted work'],
  [/\bgit\s+clean\b[^|;&]*\s-[a-z]*f/, 'git clean -f deletes untracked files'],
  [/\bgit\s+worktree\s+remove\b/, 'removes a worktree'],
  [/\borca\s+worktree\s+rm\b/, 'removes an Orca worktree'],
  [/\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\b/, 'recursive force delete'],
];

function slimshInstalled(root) {
  const plat =
    process.env.LIL_HOOK_PLATFORM ||
    (process.platform === 'win32' && /^(AMD64|x86_64)$/i.test(process.env.PROCESSOR_ARCHITECTURE ?? '')
      ? 'windows-x64'
      : process.platform === 'linux' || process.platform === 'darwin'
        ? `${process.platform}-${/arm64|aarch64/.test(process.arch) ? 'arm64' : 'x64'}`
        : '');
  if (!plat) return false;
  const exe = process.platform === 'win32' ? 'slimsh.exe' : 'slimsh';
  return fs.existsSync(path.join(root ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), 'hooks', 'bin', plat, exe));
}

let input = {};
try { input = JSON.parse(fs.readFileSync(0, 'utf8')); } catch { process.exit(0); }
const ti = input.tool_input ?? {};
const shellTool = input.tool_name === 'Bash' || input.tool_name === 'PowerShell';
if (process.env.SLIMSH_ONLY === '1' && shellTool && !ti.run_in_background && slimshInstalled()) {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: 'lil-slim: SLIMSH_ONLY is on. Run this with the slimsh MCP tools: run (one command) or run_batch (several). Bash syntax; for a PowerShell cmdlet use pwsh -NoProfile -c. Background commands stay on Bash/PowerShell.',
    },
  }));
  process.exit(0);
}

let command = '';
try { command = input.tool_input?.command ?? ''; } catch { process.exit(0); }

const hit = PATTERNS.find(([re]) => re.test(command));
if (hit) {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: `lil-slim guard: ${hit[1]}. Confirm before running.`,
    },
  }));
}
