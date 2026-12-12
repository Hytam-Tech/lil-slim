// Starts the prebuilt lil-slimsh binary for this platform. stdio is handed
// straight to it. Ported from slim-claude's hooks/slimsh.mjs (MIT).
// Platform layout matches run.sh: hooks/bin/<platform>/slimsh[.exe].
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function platform() {
  if (process.env.LIL_HOOK_PLATFORM) return process.env.LIL_HOOK_PLATFORM;
  if (process.platform === 'win32') {
    return /^(AMD64|x86_64)$/i.test(process.env.PROCESSOR_ARCHITECTURE ?? '') ? 'windows-x64' : '';
  }
  if (process.platform !== 'linux' && process.platform !== 'darwin') return '';
  // Linux/darwin: run.sh uses uname -sm; Node builds name the same pairs.
  const arch = /arm64|aarch64/.test(process.arch) ? 'arm64' : 'x64';
  return `${process.platform}-${arch}`;
}

const plat = platform();
const exe = process.platform === 'win32' ? 'slimsh.exe' : 'slimsh';
const bin = plat ? path.join(here, 'bin', plat, exe) : '';
if (!bin || !fs.existsSync(bin)) {
  console.error(`lil-slimsh: no prebuilt binary for this platform${plat ? ` (${plat})` : ''}; build it with: cd hooks/slimsh-rust && cargo build --release`);
  process.exit(1);
}
if (process.platform !== 'win32') {
  try { fs.chmodSync(bin, 0o755); } catch { /* read-only install: git already keeps the exec bit */ }
}
const child = spawn(bin, [], { stdio: 'inherit' });
child.on('error', (err) => { console.error(`lil-slimsh: cannot start ${bin}: ${err.message}`); process.exit(1); });
child.on('exit', (code) => process.exit(code ?? 1));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
