# Reviewer-prompt eval

Checks whether a shorter `magistrate` / `tracker` / `trialmaster` prompt keeps recall and adds no noise.
Each agent reviews a tiny JS repo with 3 seeded defects and 2 decoys (`fixtures/<agent>/expected.json`).

## Rerun
```
sh eval/make-fixtures.sh            # optional; run.mjs rebuilds repos in $TMPDIR/lil-eval
node eval/run.mjs --agent magistrate --prompt eval/prompts/<set>/magistrate.md --runs 3 --label <set>
node eval/score.mjs --label <set>
node eval/score.mjs --compare baseline <set>
node eval/score.mjs --show magistrate --label <set>   # which ids matched + channel, per run (--label defaults to baseline)
```
Prompts are body-only (no frontmatter). `prompts/baseline/` = pre-trim snapshot. Raw outputs: `results/<label>/`.
Runs use `claude -p`, sonnet/high, tools Read,Glob,Grep,Bash, `--setting-sources=` (no user/project settings, hooks, vault),
`--strict-mcp-config`, `--disable-slash-commands`, `--no-session-persistence`. Sequential; ~1 min each.

## How matching works
An expected entry counts as FOUND when either channel fires (`--show` prints which: `line`, `snippet`, or `line+snippet`, so you can audit).
- `line`: output cites `file:N` or `file:N-M` within +-3 lines of the entry's range (or of an `also` location). Any defect a correct reviewer could cite in two files (production site vs the test or caller that exposes it) carries an `also` list; the snippet channel derives snippets from every `also` file too.
- `snippet`: output quotes code that occurs exactly once in the post-change fixture file and lies inside the entry's range. Whitespace, backticks and `;` are ignored on both sides. Comment-only lines are never used. A candidate that also occurs elsewhere in the file is ambiguous and skipped. Inspect with `node eval/score.mjs --snippets <agent>` (lists used `+` and skipped `-` snippets per entry).

Decoy attribution: a cited location within +-3 of BOTH a real defect and a decoy belongs to the real defect. A decoy hit needs a reference that matches no real defect. Decoys are scored on the `line` channel only (a snippet quote of a decoy usually means "not reported" / "intentional", so it is not counted).

## Scorer limits
- A finding described in prose with neither a `file:line` ref nor a quotable unique snippet is still a miss.
- Snippets are weak evidence in `trialmaster` (test names and assertions are quoted as "existing coverage" too, so a quote does not prove the gap was flagged). Tracker/magistrate snippets are tighter.
- Right line or snippet but wrong reason still counts as found. Spot-check with `--show` + the raw output.
- Decoy hit = any ref outside real defects near a decoy, even if the output only mentions it as "not an issue". Decoys discussed without a line number are not seen at all. Read the output.
- Correctness of the model's reasoning, severity, and fix quality are not scored.
- "unmatched" = distinct cited locations outside all expected entries: noise OR genuine extra defects. Not auto-judged. Snippet quotes do not count toward it.
- A defect cited only as `file:` without a line number, or only in prose, is a miss even when the explanation is right (e.g. candidate arbiter-1 A2). This understates recall equally for both arms in principle, but not in practice: it hit candidate once.
- Run-to-run variance is high with 3 runs; treat +-1 defect as noise.
- Line numbers in `expected.json` refer to post-change files; edit fixtures and numbers together.
