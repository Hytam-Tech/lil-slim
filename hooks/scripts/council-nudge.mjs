import { existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { contextOutput, isMain, runHook } from './lib/hook-io.mjs';

const DEFAULT_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const TRIGGER =
  /\b(?:councillors?|councils?|consensus|second opinions?|roundtable|multiple opinions|multiple models|several models|multi-?model|multi-?agents?|panel|deliberat\w*|diverse perspectives|sounding board|konsensus|pendapat kedua|beberapa model|banyak model|dewan)\b/i;
const SLASH_COMMAND = /^\s*\/[a-z][\w:-]*(\s|$)/i;
export const TEXT =
  'If this request calls for multi-model consensus, run the council skill. Ignore this note if the word was incidental.';

// ponytail: only the plugin root and the user config dir are checked; skills
// from other plugins or project .claude/skills stay unseen. Add paths here if needed.
function councilInstalled(deps) {
  const env = deps.env ?? process.env;
  const exists = deps.exists ?? existsSync;
  const home = env.USERPROFILE || env.HOME || '';
  const config = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  return [deps.root ?? DEFAULT_ROOT, config].some((dir) =>
    exists(path.join(dir, 'skills', 'council', 'SKILL.md')),
  );
}

/** Nudge once per session when the prompt asks for multi-model consensus. */
export function decide(input, deps = {}) {
  if (input.hook_event_name !== 'UserPromptSubmit') return null;
  const prompt = typeof input.prompt === 'string' ? input.prompt : '';
  const text = prompt.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
  if (SLASH_COMMAND.test(text) || !TRIGGER.test(text)) return null;
  if (!councilInstalled(deps)) return null;

  const sid = (typeof input.session_id === 'string' ? input.session_id : '').replace(/[^\w-]/g, '');
  if (sid) {
    // Not stateDir(): tool-loop-guard prunes that directory.
    const marker = path.join(deps.tmp ?? tmpdir(), `lil-slim-council-${sid}`);
    if ((deps.exists ?? existsSync)(marker)) return null;
    try {
      (deps.write ?? writeFileSync)(marker, '');
    } catch {
      // best effort: the nudge may repeat
    }
  }
  return contextOutput('UserPromptSubmit', TEXT);
}

if (isMain(import.meta.url)) await runHook((input) => decide(input));
