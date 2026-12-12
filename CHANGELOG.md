# Changelog

All notable changes to lil-slim. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions are plugin manifest versions.

## [0.11.0] - 2026-12-12

### Added

- **slimsh**, a local MCP shell server (Rust, ported from [slim-claude](https://github.com/aw4e/slim-claude), idea from [fastsh](https://github.com/QwinkleTee/fastsh)): tools `run` (one command) and `run_batch` (independent commands in parallel, in one tool call — one model turn instead of eight). Ships as a second prebuilt binary per platform, registered as an MCP server in `plugin.json`; the guard-destructive hook covers it.
- **SLIMSH_ONLY=1** (opt-in, via `settings.json` env): Bash and PowerShell tools are blocked (except background commands) and the model is routed to slimsh. Implemented in both the Node guard and the Rust port, with parity cases.
- `hooks/slimsh-rust/test-shell.mjs`: 25 end-to-end stdio cases against the launcher and committed binary.

### Changed

- The Bash PreToolUse hook group now matches `Bash|PowerShell|mcp__.*slimsh__.*`.
- `update-binaries.mjs` and the `binaries` workflow build and ship two binaries per platform (`lil-hook`, `slimsh`); `BUILD.json` records a source hash per crate.

## [0.10.0] - 2026-12-07

### Changed

- Every agent renamed to the guild/keep theme (#15): marshal, sage, ranger, artisan, smith, scryer, assayer, magistrate, warden, tracker, trialmaster, sweeper, surgeon, loremaster, scribe, heretic, conclave, elder. The old names (orchestrator, fixer, explorer, ...) no longer resolve.
- Model tiers move to the `preset` skill (`skills/preset/presets.json`); agent frontmatter carries the shipped defaults.

## [0.9.2] - 2026-12-07

### Fixed

- Version manifest only: the directory-source marketplace caches per version, so the arbiter change from #13 did not reach an installed session.

## [0.9.1] - 2026-12-06

### Changed

- Post-release housekeeping: docs and install URLs after the Hytam-Tech transfer.

## [0.9.0] - 2026-12-05

### Changed

- Auditor prompts cut and scopes separated; fixer/orchestrator tightened; workflow-review hardening (#10).

### Added

- Eval: seeded-defect harness for reviewer prompts; skills: spec contract, verification table, review routing, finish step.

## [0.8.0] - 2026-11-29

### Added

- Hooks: report-gate and compact-plan; phase-reminder dropped (#5). All hooks rebuilt in Rust with CI-built prebuilt binaries per platform.

## [0.5.0] - 2026-11-24

Initial public plugin releases (orchestrator workflow, specialist agents, skills, safety hooks, marketplace).
