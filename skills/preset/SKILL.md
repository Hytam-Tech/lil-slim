---
name: preset
description: "Switch the model tier of all lil-slim agents at once (cheap, balanced, max). Use when the user wants to cut cost, raise quality, or asks about model presets."
---

# Model presets

Presets rewrite the `model:` line in each agent's frontmatter. Claude models only
(`haiku`, `sonnet`, `opus`, or `inherit` = the session model). An entry may also set `effort`
(`{ "model": "sonnet", "effort": "high" }`). Key `"*"` is the default for every other agent file
in the target dirs (so newly added agents are covered); a `null` entry leaves that agent untouched.

| Preset | Idea |
|---|---|
| `cheap` | haiku for search/chores, sonnet for the rest |
| `balanced` | default: sonnet for oracle, designer, fixer; haiku for explorer, observer |
| `max` | opus almost everywhere |
| `mine` | opus:high orchestrator, sonnet:high for everything else |

## Run

1. List: `node <this skill's base directory>/scripts/preset.mjs --list`
2. Confirm the preset with the user, because it changes cost and applies to every future run.
3. Apply: `node <this skill's base directory>/scripts/preset.mjs <name>`
4. Tell the user to restart Claude Code for it to take effect.

The script edits the plugin's own `agents/` directory. An installed plugin cache is
overwritten on update, so re-run the preset afterwards, or keep a durable copy of an
agent in `~/.claude/agents/`. Change which agent gets
which model by editing `presets.json` next to this file.
