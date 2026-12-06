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

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().map(String::as_str) == Some("sdd") {
        let out = sdd::run(&args[1..]);
        use std::io::Write;
        let _ = std::io::stdout().write_all(out.stdout.as_bytes());
        let _ = std::io::stderr().write_all(out.stderr.as_bytes());
        std::process::exit(out.code);
    }
    let hook = args.first().cloned().unwrap_or_default();
    // Exit 3 for a hook this binary does not know, so run.sh can fall back to the
    // Node script instead of treating a silent no-op as success.
    const KNOWN: [&str; 11] = [
        "skill-bootstrap", "search-path-guard", "absolute-path-rescue",
        "tool-loop-guard", "readonly-shell-guard", "guard-destructive", "guard-secrets",
        "check-json", "council-nudge", "report-gate", "compact-plan",
    ];
    if !KNOWN.contains(&hook.as_str()) {
        std::process::exit(3);
    }
    let Some(input) = read_input() else { return };
    let out = match hook.as_str() {
        "skill-bootstrap" => skillboot::decide(&input),
        "search-path-guard" => paths::search_guard(&input),
        "absolute-path-rescue" => paths::rescue(&input),
        "tool-loop-guard" => loopguard::decide(&input),
        "readonly-shell-guard" => shell::decide(&input),
        "guard-destructive" => guards::destructive(&input),
        "guard-secrets" => guards::secrets(&input),
        "check-json" => guards::check_json(&input),
        "council-nudge" => council::decide(&input),
        "report-gate" => reportgate::decide(&input),
        "compact-plan" => compactplan::decide(&input).map(serde_json::Value::String),
        _ => None,
    };
    match out {
        // compact-plan prints plain text; every other hook prints JSON.
        Some(serde_json::Value::String(t)) => print!("{t}"),
        Some(v) => print!("{v}"),
        None => {}
    }
}
