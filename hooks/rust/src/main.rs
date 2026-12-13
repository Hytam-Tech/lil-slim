//! lil-hook: Rust build of the lil-slim guard hooks, one subcommand per hook.
//!   search-path-guard | absolute-path-rescue
//!   tool-loop-guard | readonly-shell-guard
//!   guard-destructive | guard-secrets | check-json | council-nudge
//!   report-gate | compact-plan
//! Mirrors hooks/scripts/*.mjs. Any unreadable input or internal failure exits 0
//! with no output, so a hook bug never blocks the user's work.

mod common;
mod compactplan;
mod council;
mod guards;
mod loopguard;
mod pathops;
mod paths;
mod reportgate;
mod sdd;
mod shell;
mod skillboot;

use common::read_input;

fn decide_one(hook: &str, input: &serde_json::Value) -> Option<serde_json::Value> {
    match hook {
        "skill-bootstrap" => skillboot::decide(input),
        "search-path-guard" => paths::search_guard(input),
        "absolute-path-rescue" => paths::rescue(input),
        "tool-loop-guard" => loopguard::decide(input),
        "readonly-shell-guard" => shell::decide(input),
        "guard-destructive" => guards::destructive(input),
        "guard-secrets" => guards::secrets(input),
        "check-json" => guards::check_json(input),
        "council-nudge" => council::decide(input),
        "report-gate" => reportgate::decide(input),
        "compact-plan" => compactplan::decide(input).map(serde_json::Value::String),
        _ => None,
    }
}

/// Merge one hook's output into the batch result. PreToolUse decisions are
/// exclusive: deny wins over allow (updatedInput) wins over ask; context and
/// PostToolUse "decision" outputs pass through when nothing else fired.
fn merge(batch: &mut Option<serde_json::Value>, out: serde_json::Value) {
    let rank = |v: &serde_json::Value| -> u8 {
        if v.get("decision").is_some() {
            1
        } else if let Some(d) = v.pointer("/hookSpecificOutput/permissionDecision") {
            match d.as_str() {
                Some("deny") => 0,
                Some("allow") => 2,
                _ => 3,
            }
        } else {
            4
        }
    };
    match batch {
        Some(prev) if rank(&out) >= rank(prev) => *prev = out,
        Some(_) => {}
        None => *batch = Some(out),
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().map(String::as_str) == Some("sdd") {
        let out = sdd::run(&args[1..]);
        use std::io::Write;
        let _ = std::io::stdout().write_all(out.stdout.as_bytes());
        let _ = std::io::stderr().write_all(out.stderr.as_bytes());
        std::process::exit(out.code);
    }
    // Comma-separated hook names run in one process: one spawn per tool call
    // instead of one per hook. Single-name calls behave exactly as before.
    let names: Vec<&str> = args
        .first()
        .map(String::as_str)
        .unwrap_or("")
        .split(',')
        .collect();
    // Exit 3 for a hook this binary does not know, so run.sh can fall back to the
    // Node script instead of treating a silent no-op as success.
    const KNOWN: [&str; 11] = [
        "skill-bootstrap", "search-path-guard", "absolute-path-rescue",
        "tool-loop-guard", "readonly-shell-guard", "guard-destructive", "guard-secrets",
        "check-json", "council-nudge", "report-gate", "compact-plan",
    ];
    if names.is_empty() || names.iter().any(|h| !KNOWN.contains(h)) {
        std::process::exit(3);
    }
    let Some(input) = read_input() else { return };
    let mut batch: Option<serde_json::Value> = None;
    for hook in names {
        if let Some(out) = decide_one(hook, &input) {
            merge(&mut batch, out);
        }
    }
    match batch {
        // compact-plan prints plain text; every other hook prints JSON.
        Some(serde_json::Value::String(t)) => print!("{t}"),
        Some(v) => print!("{v}"),
        None => {}
    }
}
