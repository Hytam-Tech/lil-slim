import { agentName, isMain, runHook } from './lib/hook-io.mjs';

const REQUIRED = {
  fixer: {
    re: /<status>\s*(DONE|DONE_WITH_CONCERNS|BLOCKED|NEEDS_CONTEXT)\s*<\/status>/,
    missing: 'a <status> line (DONE, DONE_WITH_CONCERNS, BLOCKED or NEEDS_CONTEXT)',
  },
  validator: {
    re: /\b(PASS|FAIL|BLOCKED)\b/,
    missing: 'a PASS, FAIL or BLOCKED verdict',
  },
};

/** Block a fixer/validator once when its final report lacks the mandated status. */
export function decide(input) {
  if (input.hook_event_name !== 'SubagentStop') return null;
  if (input.stop_hook_active === true) return null;
  const rule = Object.hasOwn(REQUIRED, agentName(input) ?? '')
    ? REQUIRED[agentName(input)]
    : null;
  if (!rule) return null;
  const msg = input.last_assistant_message;
  if (typeof msg !== 'string') return null;
  if (rule.re.test(msg)) return null;
  return {
    decision: 'block',
    reason: `Your final report is missing ${rule.missing}; resend it in your output format.`,
    hookSpecificOutput: { hookEventName: 'SubagentStop' },
  };
}

if (isMain(import.meta.url)) await runHook((input) => decide(input));
