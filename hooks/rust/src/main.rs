//! lil-hook: Rust build of the lil-slim guard hooks, one subcommand per hook.
//!   phase-reminder | search-path-guard | absolute-path-rescue
//!   tool-loop-guard | readonly-shell-guard
//!   guard-destructive | guard-secrets | check-json | council-nudge
//! Mirrors hooks/scripts/*.mjs. Any unreadable input or internal failure exits 0
//! with no output, so a hook bug never blocks the user's work.

mod common;
mod council;
mod guards;
mod loopguard;
mod pathops;
mod paths;
mod phase;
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
    const KNOWN: [&str; 10] = [
        "phase-reminder", "skill-bootstrap", "search-path-guard", "absolute-path-rescue",
        "tool-loop-guard", "readonly-shell-guard", "guard-destructive", "guard-secrets",
        "check-json", "council-nudge",
    ];
    if !KNOWN.contains(&hook.as_str()) {
        std::process::exit(3);
    }
    let Some(input) = read_input() else { return };
    let out = match hook.as_str() {
        "phase-reminder" => phase::decide(&input),
        "skill-bootstrap" => skillboot::decide(&input),
        "search-path-guard" => paths::search_guard(&input),
        "absolute-path-rescue" => paths::rescue(&input),
        "tool-loop-guard" => loopguard::decide(&input),
        "readonly-shell-guard" => shell::decide(&input),
        "guard-destructive" => guards::destructive(&input),
        "guard-secrets" => guards::secrets(&input),
        "check-json" => guards::check_json(&input),
        "council-nudge" => council::decide(&input),
        _ => None,
    };
    if let Some(v) = out {
        print!("{v}");
    }
}
