<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="lil-slim" width="320">
  </picture>
</p>

<p align="center">
  An marshal and a team of specialist agents for Claude Code.<br>
  Plain markdown, JSON and small hook scripts: no build step, no <code>node_modules</code>.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#install-with-an-agent">Install with an agent</a> ·
  <a href="#configure">Configure</a> ·
  <a href="#agents">Agents</a> ·
  <a href="#skills">Skills</a> ·
  <a href="#hooks">Hooks</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

---

## What it is

lil-slim is an add-on (a "plugin") for Claude Code, the AI coding assistant that runs in your terminal. It turns one assistant into a small team: a lead that plans the work, and helpers that each do one job well, such as searching the code, writing the change, checking the design or running the tests.

**Why.** A single assistant that does everything tends to lose track on big tasks, guesses instead of checking, and spends expensive model time on cheap chores. Splitting the work gives each step a clear owner, lets cheap models do cheap work, and makes the lead check results instead of trusting them.

**How.** You talk to the lead, called the marshal. For a small, clear change it just does it. For anything bigger it splits the work into pieces, hands each piece to the right helper, reads what they produce, fixes what is missing, and runs the final checks before telling you it is done. A few safety rules run in the background the whole time: they block dangerous commands, stop the assistant from writing passwords into files, and keep the review helpers from changing code.

It is a port of [oh-my-opencode-slim](https://github.com/alvinunreal/oh-my-opencode-slim), an add-on for a different assistant (OpenCode), rebuilt for Claude Code.

## What you get

- **19 agents** (helpers): the marshal, 6 core helpers, 5 reviewers that only read, 2 for documentation, 3 utilities and a 2-agent "conclave" for second opinions.
- **7 skills** (reusable instructions), including `preset` to switch every helper's model at once and `council` for a multi-model vote.
- **10 safety hooks** (rules that run automatically before and after each action; one process per tool call — grouped commands run as a single batch in the hook binary).
- **2 lookup services** with no API key: `context7` for up-to-date library docs and `gh_grep` for searching code on GitHub.

## Built with

| Part | Technology |
|---|---|
| Host | [Claude Code](https://docs.claude.com/en/docs/claude-code) plugin system (agents, skills, hooks, MCP) |
| Agents and skills | Markdown files with YAML frontmatter |
| Hooks | Rust (prebuilt binaries for 5 platforms), with equivalent Node.js scripts as a fallback, launched by a POSIX `sh` script |
| Lookup services | MCP over HTTP: [Context7](https://context7.com) and [grep.app](https://grep.app) |
| Models | Anthropic Claude: `opus`, `sonnet`, `haiku`, chosen per agent |
| Tests and CI | `node --test`, GitHub Actions |

No build step and no `node_modules`.

## Contents

- [Requirements](#requirements)
- [Install](#install)
- [Changelog](CHANGELOG.md)
- [Install with an agent](#install-with-an-agent)
- [Configure](#configure)
- [Everyday use](#everyday-use)
- [How a session runs](#how-a-session-runs)
- [Agents](#agents)
- [Skills](#skills)
- [Hooks](#hooks)
- [Council](#council)
- [Extras](#extras)
- [Extend it](#extend-it)
- [Safety notes](#safety-notes)
- [Hooks: prebuilt Rust, Node as fallback](#hooks-prebuilt-rust-node-as-fallback)
- [Skills load automatically (extras, inactive)](#skills-load-automatically-extras-inactive)
- [State directory](#state-directory)
- [Overlap with other plugins](#overlap-with-other-plugins)
- [Troubleshooting](#troubleshooting)
- [Privacy](#privacy)
- [Contributing](#contributing)
- [License](#license)

## Requirements

- Claude Code 2.1.275 or newer.
- Nothing else on Linux (x64, arm64), macOS (x64, arm64) and Windows x64: the hooks and slimsh are prebuilt binaries.
- Other platforms: Node.js 18+ on `PATH` for the hooks. Without it, agents and skills still work, the hooks stay silent, and SessionStart tells you once.
- `sh` on `PATH` (Git Bash on Windows, which Claude Code already uses).

## Install

From the marketplace:

```bash
claude plugin marketplace add Hytam-Tech/lil-slim
claude plugin install lil-slim@lil-slim-marketplace
```

Inside a running session the same thing is `/plugin marketplace add Hytam-Tech/lil-slim`, then `/plugin install lil-slim@lil-slim-marketplace`. Restart Claude Code afterwards.

Start a session with the marshal:

```bash
claude --agent lil-slim:marshal
```

Try it from a local checkout without installing:

```bash
git clone https://github.com/Hytam-Tech/lil-slim
claude --plugin-dir ./lil-slim --agent lil-slim:marshal
```

Update later with `claude plugin marketplace update lil-slim-marketplace`, then restart.

## Install with an agent

Paste the prompt below into Claude Code (plain `claude`, any directory). It installs the plugin, asks you the three choices that matter, applies them, and verifies the result. It asks before every change to your settings.

```text
Install and configure the lil-slim plugin for Claude Code (https://github.com/Hytam-Tech/lil-slim).

1. Check prerequisites. Run `claude --version` and confirm it is 2.1.275 or newer;
   if it is older, stop and tell me to update. Note my OS and CPU. If it is not
   Linux x64/arm64, macOS x64/arm64 or Windows x64, check `node --version` and
   warn me if Node.js 18+ is missing (the guard hooks need it there).

2. Install:
     claude plugin marketplace add Hytam-Tech/lil-slim
     claude plugin install lil-slim@lil-slim-marketplace
   If the marketplace is already added, run
     claude plugin marketplace update lil-slim-marketplace
   instead of adding it again.

3. Ask me these questions in one go, with the default marked, then wait:
   a. Marshal as default agent? Options: every session (user settings,
      ~/.claude/settings.json), this project only (.claude/settings.json),
      or no (I will run `claude --agent lil-slim:marshal` myself).
      Default: every session.
   b. Model preset? Options: balanced (default; sonnet for most agents, haiku
      for search and checks), cheap (haiku for most), max (opus almost
      everywhere), mine (opus marshal, sonnet for the rest), or keep the
      shipped frontmatter.
   c. Keep the context7 and gh_grep MCP servers? They are remote services
      (mcp.context7.com, mcp.grep.app), so queries leave my machine.
      Default: keep.

4. Apply my answers:
   a. Merge {"agent": "lil-slim:marshal"} into the chosen settings file.
      Read it first, keep every existing key, write valid JSON, and show me the
      diff before saving.
   b. Find the installed plugin directory under
      ~/.claude/plugins/cache/lil-slim-marketplace/lil-slim/<version>/ and run
        node <that dir>/skills/preset/scripts/preset.mjs --list
        node <that dir>/skills/preset/scripts/preset.mjs <preset>
      Tell me that a plugin update overwrites the cache, so the preset must be
      re-applied after each update.
   c. If I said no to the MCP servers, disable them through `/mcp` or the
      settings file rather than editing files inside the plugin cache.

5. Verify and report:
   - `claude plugin list` shows lil-slim enabled.
   - `claude plugin details lil-slim@lil-slim-marketplace` lists 19 agents and 7 skills.
   - Every agents/*.md in the plugin directory has the model and effort lines
     the preset should have set.
   Then tell me to restart Claude Code, and how to start: `claude` (if the
   marshal is the default) or `claude --agent lil-slim:marshal`.

Do not edit files inside the plugin directory except through preset.mjs.
Do not touch other plugins or unrelated settings.
```

## Configure

### Marshal as the default agent

Make it the default for every session in `~/.claude/settings.json`, or for one project in `.claude/settings.json`:

```json
{ "agent": "lil-slim:marshal" }
```

Plain `claude` still works without it: the specialists stay available through Claude Code's own routing (their `description` fields), just without the marshal.

### Model tiers

Every agent declares its own `model:` and `effort:` in `agents/<name>.md`, so none of them inherit the session model. Claude Code maps `opus`, `sonnet` and `haiku` to whatever your setup points them at.

To switch all of them at once, use the `preset` skill: ask "switch lil-slim to the cheap preset", or run the script directly.

| Preset | Idea |
|---|---|
| `cheap` | haiku for most agents; sonnet for sage, artisan and the marshal |
| `balanced` | sonnet at medium effort; haiku for ranger, scryer, assayer; sage at high |
| `max` | opus at high effort almost everywhere; sonnet for ranger, scryer, assayer |
| `mine` | opus:high marshal, sonnet:high for everything else |

```bash
node <plugin-dir>/skills/preset/scripts/preset.mjs --list
node <plugin-dir>/skills/preset/scripts/preset.mjs balanced
```

Edit `skills/preset/presets.json` to change which agent gets which model. `"*"` is the default for every other agent (so new agents are covered); `null` leaves an agent untouched. The script rewrites the plugin's own `agents/` directory, and an installed cache is replaced on update, so re-run the preset after updating.

### MCP servers

`.mcp.json` registers `context7` and `gh_grep`. Both are remote and keyless. Disable either one through `/mcp` if you do not want queries to leave your machine.

### slimsh (bundled shell server)

The plugin also registers **slimsh**, a local MCP server written in Rust (ported from [slim-claude](https://github.com/aw4e/slim-claude), MIT; idea from [fastsh](https://github.com/QwinkleTee/fastsh)), with two tools: `run` (one command) and `run_batch` (independent commands in parallel, in one tool call). It starts with the plugin; there is nothing to build or register.

- **It runs whatever command it is given and is not a sandbox.** Claude Code asks permission for it as an MCP tool, and your `Bash(...)` allow and deny rules do not apply to it. Choosing "always allow" lets the model run any command, and in `bypassPermissions` mode there is no prompt at all. The destructive-command guard does cover it. To turn it off: `/mcp`, then disable `slimsh`.
- Plain calls to native tools (`git`, `node`, `cargo`, `python`, `rg`, `gh`, ...) start without a shell; anything else runs in bash (Git Bash on Windows; set `SLIMSH_BASH` to override).
- No persistent session: `cd` and variables do not carry over between calls. No interactive input.
- Measured on one Windows machine, per call: `git --version` 34 ms direct, 50 ms through bash; a new `pwsh` about 250 ms. Eight `git` calls take 61 ms in one `run_batch` against 273 ms one after another. The larger saving is that a batch is one model turn instead of eight.
- **Send everything to slimsh (opt-in).** Set `"env": { "SLIMSH_ONLY": "1" }` in your `settings.json`: the Bash and PowerShell tools are then blocked (except background commands) and the model is told to use slimsh. This applies to every session and every plugin on that machine, and your `Bash(...)` permission rules stop mattering.

**The binary.** `hooks/bin/<platform>/slimsh` holds the prebuilt file, shipped for the same platforms as `lil-hook`; the source is [`hooks/slimsh-rust`](hooks/slimsh-rust) and the CI builds it in the same `binaries` workflow. On a platform with no binary, slimsh shows as failed in `/mcp` and everything else works. On Windows, an update cannot replace the file while a session is using it; close Claude Code first.

### Environment variables

| Variable | Effect |
|---|---|
| `LIL_SLIM_SKILLS=off` | turns off the skill bootstrap when it is wired (it is not by default, see [below](#skills-load-automatically-extras-inactive)) |
| `LIL_HOOK_PLATFORM`, `LIL_HOOK_BIN` | override binary selection in `run.sh` (tests and debugging) |
| `SLIMSH_BASH` | bash used by slimsh on Windows (default: Git Bash) |
| `SLIMSH_ONLY=1` | block Bash/PowerShell (except background commands) and route shell work to slimsh |

## Everyday use

Start Claude Code with the marshal (or just `claude` if you made it the default) and describe what you want in normal words. You do not need to name agents.

| You want to | Say something like |
|---|---|
| Change code | "Add rate limiting to the login endpoint and test it" |
| Understand code | "Where is the payment retry logic and how does it work?" |
| Fix a bug | "The export job fails on empty files, find out why and fix it" |
| Work on a UI | "Make the settings page work on phones" |
| Get a review | "Check this branch for security problems before I merge" |
| Ask for opinions | "Convene the council: Postgres or SQLite for this app?" |
| Spend less | "Switch lil-slim to the cheap preset" |
| Read an image or PDF | "What does the diagram in docs/arch.png say?" |

You can also name a helper directly: "ask smith to rename `getUser` to `fetchUser` everywhere". The marshal passes your words to it unchanged.

Tips:

- Say what "done" means ("tests pass", "works on mobile"). The marshal checks for it before finishing.
- Big jobs fan out to several agents and cost more. Cap a session with `claude --max-budget-usd 5`.
- If it keeps patching the same problem, say "step back"; the `step-back` skill makes it rethink the approach.

## How a session runs

1. **Plan.** The marshal decides whether the request is small and clear (do it directly) or needs lanes (independent pieces with their own scope).
2. **Delegate.** Each lane goes to one specialist with an explicit scope, file paths and who validates it. Independent lanes run in parallel; writers never share files.
3. **Reconcile.** Agent summaries are treated as claims. The marshal reads the produced artifacts, checks for missing scope and out-of-scope extras, and sends repairs back to the same specialist.
4. **Verify.** Final checks run once, after all writers finish, with real commands and exit statuses. Results made stale by later edits are re-run.

Auditors (`magistrate`, `warden`, `tracker`, `trialmaster`, `sweeper`) run after the work when the risk calls for one, not on every change. `sage` is an escalation for hard decisions or bugs that survived two fixes.

## Agents

All agents are called with the `lil-slim:` prefix, for example `lil-slim:smith`.

> **Renamed in 0.10.0.** Every agent has a new name. The old names no longer
> resolve, so a saved prompt that says `lil-slim:fixer` will fail with an unknown
> agent error; update it to `lil-slim:smith`. The `council` skill keeps its name;
> only its two agents were renamed.
>
> | Old | New | | Old | New |
> |---|---|---|---|---|
> | `orchestrator` | `marshal` | | `janitor` | `sweeper` |
> | `oracle` | `sage` | | `debugger` | `surgeon` |
> | `explorer` | `ranger` | | `chronicler` | `loremaster` |
> | `designer` | `artisan` | | `documenter` | `scribe` |
> | `fixer` | `smith` | | `skeptic` | `heretic` |
> | `observer` | `scryer` | | `fast-generic` | `apprentice` |
> | `validator` | `assayer` | | `council` (agent) | `conclave` |
> | `arbiter` | `magistrate` | | `councillor` | `elder` |
> | `paladin` | `warden` | | `hunter` | `tracker` |
> | `proctor` | `trialmaster` | | | |

| Agent | Role | Writes code? |
|---|---|---|
| `marshal` | Plans, delegates, reconciles, verifies. Run it as the main agent. | yes |
| **Core** | | |
| `ranger` | Codebase recon and external docs research | no |
| `sage` | Architecture, risk, hard debugging, review | no |
| `artisan` | UI/UX: layout, typography, color, motion, responsiveness | yes |
| `smith` | Bounded, well-specified implementation | yes |
| `scryer` | Images, screenshots, diagrams, PDFs | no |
| `assayer` | Tests, lint, typecheck, build; concise failure evidence | runs builds |
| **Auditors** (read-only) | | |
| `magistrate` | Merge-readiness review against the plan | no |
| `warden` | Security at trust boundaries | no |
| `tracker` | Error handling: swallowed failures, bad fallbacks | no |
| `trialmaster` | Test sufficiency and regression risk | no |
| `sweeper` | Maintainability: duplication, dead paths, oversized modules | no |
| **Docs** | | |
| `loremaster` | README, API reference, changelog rebuilt from source | yes (docs) |
| `scribe` | Stale-doc upkeep: structure, links, references | yes (docs) |
| **Utilities** | | |
| `surgeon` | Live debugging with breakpoints; needs a debugger MCP or CLI that this plugin does not ship | no |
| `heretic` | Stress-tests a proposal before implementation, go/no-go | no |
| `apprentice` | Routine shell work, commits, pushes, bounded checks | git only |
| **Council** | | |
| `elder` | One independent seat, dispatched by the `council` skill | no |
| `conclave` | Synthesizes seat answers into consensus plus dissent | no |

## Skills

| Skill | Use it for |
|---|---|
| `preset` | Switch the model tier of every agent at once |
| `council` | Multi-model consensus on a high-stakes decision |
| `ai-estimates` | Estimating work done by a human with AI, separating AI-speed work from human bottlenecks |
| `deanchor` | Requests with examples or templates: infer the intent instead of copying |
| `simplify` | Make code clearer without changing behavior |
| `step-back` | A task growing through patches and workarounds: stop and reassess |
| `worktrees` | Git worktrees as isolated lanes for risky or parallel work |

Call them as `lil-slim:<skill>` or just describe the task; Claude Code picks skills by their descriptions.

## Hooks

| Hook | Event | Scope | What it does |
|---|---|---|---|
| `absolute-path-rescue` | PreToolUse Read/Grep/Glob | plugin agents | Fixes paths that point outside the project by mistake |
| `search-path-guard` | PreToolUse Grep/Glob | plugin agents | Stops searches over huge or irrelevant trees |
| `tool-loop-guard` | Pre/PostToolUse | plugin agents | Breaks repeated identical tool calls |
| `readonly-shell-guard` | PreToolUse Bash | `magistrate`, `tracker`, `trialmaster` | Denies shell commands that write |
| `guard-destructive` | PreToolUse Bash | every session | Blocks destructive commands such as `rm -rf /` |
| `guard-secrets` | PreToolUse Write/Edit | every session | Blocks writing secrets into files |
| `check-json` | PostToolUse | every session | Flags invalid JSON after an edit |
| `council-nudge` | UserPromptSubmit | every session | One-line reminder that the `council` skill exists |
| `report-gate` | SubagentStop | `smith`, `assayer` | Blocks once if the final report lacks the required status or verdict |
| `compact-plan` | PreCompact | every session | Asks the compaction summary to keep open plan files by path |

Each hook is one script in `hooks/scripts/` plus one entry in `hooks/hooks.json`. Hooks that guard the same event share one entry: the command lists them comma-separated (`run.sh absolute-path-rescue,search-path-guard,...`) and the binary runs them all in a single process, one spawn per tool call instead of one per hook. Each hook filters `tool_name`/`agent_type` itself, so a shared matcher is safe; when several fire, a `deny` beats `allow` (`updatedInput`), which beats `ask`; context notes pass through when nothing else fires. Remove a hook from the list to disable it. Scripts export a pure `decide(input, deps)` and run through `runHook` in `hooks/scripts/lib/hook-io.mjs`, which exits 0 silently on any error, so a hook bug never blocks your work.

The path and loop guards act only for agents defined in this plugin; plain `claude` sessions and other plugins' agents are untouched. `readonly-shell-guard` matches `magistrate`, `tracker` and `trialmaster` by name, bare or `lil-slim:`-prefixed, so it covers both the plugin agents and any user-scope copies. Loop-guard state lives in `${CLAUDE_PLUGIN_DATA}` and is capped at 64 small files.

`council-nudge` matches consensus keywords in the prompt (`council`, `consensus`, `second opinion`, `roundtable`, `multi-model`, `panel`, `deliberate`, plus Indonesian `konsensus`, `pendapat kedua`, `dewan`). Code blocks, inline code and slash-command prompts are ignored. It fires at most once per session (marker `lil-slim-council-<session_id>` in the OS temp dir) and stays silent unless the `council` skill is present: plugin `skills/council/` (always, since 0.9.0) or `~/.claude/skills/council/` (`$CLAUDE_CONFIG_DIR` if set).

## Council

No setup. Ask the marshal to "convene the council" on a decision. The `council` skill dispatches three `lil-slim:elder` seats in parallel (opus, sonnet, haiku), then one `lil-slim:conclave` synthesizer, and returns a report with the consensus level and dissent. It costs one call per seat plus one for synthesis (about $0.30 in our test, more with real code), so keep it for decisions that deserve it.

## Extras

`extras/` is not loaded by the plugin.

- `extras/skills/` holds the plan-and-execute workflow skills: `brainstorming`, `writing-plans`, `subagent-driven-development`, `test-driven-development`, `systematic-debugging`, `requesting-code-review`, `receiving-code-review`, `verification-before-completion`, `finishing-a-development-branch`, and `using-lil-slim`. Copy `extras/skills/<name>/` to `~/.claude/skills/` to use one, and call it by bare name.
- `extras/agents/` and `extras/skills/council/` are copies of the twelve agents and the skill promoted into the plugin in 0.9.0. A test fails if the copies drift from `agents/` (only `model:` and `effort:` may differ, since the `preset` skill rewrites those). If you copied the old agents to `~/.claude/agents/`, delete them: they shadow nothing, but they are stale.

## Extend it

### Add an agent

Create `agents/<name>.md`. That is all: no registry, no code.

```markdown
---
name: reviewer
description: When Claude should pick this agent, in one or two sentences.
model: sonnet
effort: medium
disallowedTools: Edit, Write, NotebookEdit
skills: [lil-slim:step-back]
---

Prompt body. Do not dispatch other agents.
```

- `name` must equal the filename and contain no `:`.
- `skills:` preloads the full skill text into that agent (max 32). Use the prefixed form `lil-slim:<skill>`; a bare name does not resolve to this plugin's skill.
- Guard hooks automatically cover any agent that has a file in `agents/`.
- To let the marshal route to it, add one line to the `<Agents>` block in `agents/marshal.md`.
- The `preset` skill covers it through the `"*"` entry.

### Add a hook

Add one script to `hooks/scripts/` that exports `decide(input, deps)` and calls `runHook`, then one entry in `hooks/hooks.json`. Hooks also need a Rust implementation in `hooks/rust` to run through the binary; without one, `run.sh` falls back to Node for that hook (the binary exits 3 for an unknown hook).

## Safety notes

- **Read-only is enforced, not just requested.** `magistrate`, `tracker` and `trialmaster` keep `Bash` so they can inspect the repo and run tests; `readonly-shell-guard` denies shell commands that write: `rm`, `mv`, redirects to files, `git commit/checkout/reset/stash/push`, `sed -i`, package installs, and inline `node -e`/`python -c` that write files. Writes under the OS temp directory are allowed. It is a seatbelt against accidents, not a sandbox: a script file you ask it to run, or a command it cannot parse, is not inspected. `assayer` is deliberately not restricted because builds and tests write artifacts.
- **Permissions:** most testing used `--dangerously-skip-permissions`. One headless run in the default permission mode showed the same hook decisions. Interactive approval prompts, and how the path-rescue hook interacts with your `ask` rules, have not been exercised.
- **Cost:** one large ticket that fans out to many agents cost roughly $12-17 in testing. Use `--max-budget-usd` to cap a session, and a cheaper preset for routine work.

## Hooks: prebuilt Rust, Node as fallback

All ten hooks ship as one small Rust binary per platform in `hooks/bin/` (`linux-x64`, `linux-arm64`, `darwin-arm64`, `darwin-x64`, `windows-x64`; about 1-1.5 MB each). `hooks/scripts/run.sh` picks the one for your OS and CPU. **Node.js is not needed** on those platforms.

- **Fallback:** on any other platform, if the binary cannot start, or if it exits 3 (an older binary that does not know the hook), `run.sh` runs the equivalent Node scripts (Node 18+). If neither is available the hooks stay silent and SessionStart tells you once.
- **Never blocks:** a crashing or missing hook never produces an error exit.
- **Same behavior:** `hooks/rust/parity.mjs` feeds 192 events to both implementations and requires identical output. CI runs it against the committed binaries natively on all five platforms.
- **Integrity:** `hooks/bin/SHA256SUMS` lists every binary, and `hooks/bin/BUILD.json` records a hash of the exact Rust sources they were built from. A test fails if `hooks/rust` changes without the binaries being rebuilt.
- **Built in CI, not on a laptop:** the `binaries` workflow builds all five from the locked sources (static where the platform allows; macOS binaries link only the system libSystem). Rebuild with the workflow, download the artifacts, then `node hooks/rust/update-binaries.mjs <artifacts-dir>` and review the change as a normal pull request.
- **Trust:** the binaries are opaque. To audit one, build `hooks/rust` yourself (`cargo build --release --locked`) and compare its behavior with `parity.mjs`; byte-identical rebuilds are not guaranteed across toolchains. Remove `hooks/bin` to force the Node scripts.

Measured on one Windows machine (30 runs each): about 59 ms per hook call through `run.sh` with the binary versus about 148 ms with Node. Claude Code's own per-hook timing in a real session includes its process launch, so expect a smaller absolute gain.

## Skills load automatically (extras, inactive)

Since 0.7.0 this is not wired: `using-lil-slim` lives in `extras/skills/` and `skill-bootstrap` is not in `hooks/hooks.json`. To restore it, move the skill back to `skills/` and add a `SessionStart` entry for `run.sh skill-bootstrap`. The text below describes how it behaved when active.

At session start a hook injects the `lil-slim:using-lil-slim` skill, the same way the original superpowers plugin does: it tells the model to check for a matching skill before any response, and it maps each skill to the lil-slim agent that does the work (brainstorming to `sage` and `artisan`, plan execution to `smith`, `magistrate` and `assayer`, debugging to `ranger` and `surgeon`, and so on). It applies to the marshal and to a plain session; subagents are left alone. The text comes from `skills/using-lil-slim/SKILL.md`, so editing that file changes it.

- **Turn it off:** set `LIL_SLIM_SKILLS=off`. Skills stay available to call by name.
- **With superpowers installed:** both plugins would inject a mandatory skill-first rule, so use one. Disable superpowers (`/plugin disable superpowers@claude-plugins-official`) or turn this off. The workflow skills here are adapted copies and do not need superpowers.
- **Cost rules:** the skill ends with a short "Cost discipline" section: a plan that already says test-first does not also load the TDD skill, and small plans (up to 3 tasks) skip the ledger and workspace. This is a hint to the model, not a guarantee; it may still pick the full process. The ledger exists so work can resume after an interrupted or compacted session, so for long or risky plans keep it.

### What was measured

Same fixtures and prompts, `lil-slim` with this hook versus `lil-slim` with the real superpowers plugin, 3 runs per cell. The four-task set ran up to 6 runs at once and the two cost figures for the 2-task plan come from two separate batches; the 5-task plan ran 2 at a time. Pass/fail is checked by running the resulting code, except the "vague request" row, where asking before building was judged correct.

| Task | superpowers | lil-slim hook |
|---|---|---|
| Vague feature request | asked first, 3/3 | asked first, 3/3 (0/3 before the hook) |
| Failing test | 3/3 | 3/3 |
| Small rename | 3/3, no skill | 3/3, no skill |
| Plan with 2 tasks | 3/3, about $0.39 | 3/3, about $0.36 after the cost rules (about $0.84 before) |
| Plan with 5 tasks | not measured | 3/3, $0.64 to $1.39 (only 1 of 3 runs used the ledger and review) |

Limits: three runs per cell is a direction, not a statistic. Costs are in USD for one model and one machine. The 5-task result shows the cost rules do not reliably force the full process on bigger plans. Two earlier 5-task attempts with 6 runs at once died silently for an unknown reason; the table uses a rerun with 2 at a time.

### Resuming an interrupted plan

A 5-task plan was stopped after task 3 (tasks 1 to 3 committed, tests green) and a new session was told only "the previous session was interrupted, continue". Three runs had the ledger (since removed: `sdd task-done`), three had it deleted.

| | with ledger | without ledger |
|---|---|---|
| Finished all 5 tasks, every check passed | 3/3 | 3/3 |
| Redid a finished task | no | no |
| Cost | $0.32 to $0.88 | $0.22 to $0.62 |
| Opened the ledger | 1 of 3 | n/a |

Without the ledger the model worked out where it stood from git history and the test files, and no task was redone in any of the six runs, so in this setup the ledger did not change the outcome. Not tested: a session cut off mid-task with uncommitted changes, a plan whose commits do not map to tasks, and anything longer than 5 tasks.

### Running next to superpowers

Both plugins loaded in one session (one run): both SessionStart hooks ran and exited 0, both mandatory rules were injected, and both `brainstorming` skills were visible. The model picked `lil-slim:brainstorming`, asked a clarifying question and edited no code; it never mentioned the second rule. This is one run, not a stability claim. The advice above still stands: use one of the two.

## State directory

Multi-phase work (`subagent-driven-development`) and `worktrees` keep their state under `.lil-slim/` in your project (`.lil-slim/phases/<slug>/progress.md`, `.lil-slim/sdd/<plan>/`, `.lil-slim/worktrees/<slug>/`, `.lil-slim/worktrees.json`). Both skills add the paths to `.gitignore` themselves.

## Overlap with other plugins

The `ranger`, `sage` and `smith` agents and the `worktrees` skill overlap with Claude Code built-ins and plugins such as superpowers and caveman. Names are namespaced, so nothing collides, but routing by `description` may pick another plugin's agent; the marshal always uses the prefixed names. Hooks from other plugins (for example superpowers' skill-first SessionStart) still run in marshal sessions; if they fight the marshal's "act directly when small" rule, disable them for that session.

Skipped from the OpenCode original: `reflect`, `codemap`, `clonedeps`, the config skill, `apply_patch`, cache hooks, TUI and multiplexer. See `docs/decisions.md`.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `lil-slim:marshal` not found | plugin not installed or not enabled, or no restart | `claude plugin list`, enable it, restart |
| SessionStart says the guard hooks are inactive | no binary for this platform and no Node 18+ | install Node.js 18+, or ignore: agents and skills still work |
| Preset "did not change anything" | the plugin cache was replaced by an update, or Claude Code was not restarted | re-run `preset.mjs` against the installed plugin dir, then restart |
| A stale bare-name agent (`magistrate`, `conclave`, ...) shows up next to `lil-slim:` ones | old copies in `~/.claude/agents/` from before 0.9.0 | delete those copies |
| Hooks seem to fire twice or fight the marshal | another plugin's hooks (for example superpowers) | disable the other plugin for marshal sessions |
| A read-only auditor cannot run a command | `readonly-shell-guard` saw a write | expected; have `assayer` or `smith` run it |

## Privacy

This plugin collects nothing and makes no network calls of its own.

`context7` and `gh_grep` are remote MCP servers (`mcp.context7.com`, `mcp.grep.app`); queries sent through them leave your machine. Disable them to opt out.

## Contributing

Issues and pull requests are welcome at [Hytam-Tech/lil-slim](https://github.com/Hytam-Tech/lil-slim).

1. Fork and clone the repo, then create a branch.
2. Make the change. To add an agent, skill or hook, see [Extend it](#extend-it).
3. Try it in a real session: `claude --plugin-dir . --agent lil-slim:marshal`.
4. Run the checks:

   ```bash
   node --test
   claude plugin validate .
   ```

5. Open a pull request that says what changed and how you tested it.

The tests cover the agents, skills, hooks and this README (every shipped agent and skill must be listed here). Changes to `hooks/rust` need rebuilt binaries from the `binaries` workflow, see [Hooks: prebuilt Rust, Node as fallback](#hooks-prebuilt-rust-node-as-fallback). Repo layout:

```
agents/          19 agent definitions (frontmatter + prompt)
skills/          7 skills loaded by the plugin
hooks/           hooks.json, run.sh, Node scripts, Rust sources, slimsh MCP server, prebuilt binaries
extras/          workflow skills and agent copies, not loaded
docs/            design decisions
test/            node --test suite
.mcp.json        context7 and gh_grep
```

## License

MIT. Adapted from [oh-my-opencode-slim](https://github.com/alvinunreal/oh-my-opencode-slim) (MIT). The audit, docs, assayer, debugger and council agents and the `conclave` skill come from [slim-claude](https://github.com/aw4e/slim-claude) (MIT) and its upstream authors; see `LICENSE` and `THIRD_PARTY_NOTICES.md`.
