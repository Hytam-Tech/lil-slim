//! Node parity: hooks/scripts/guard-destructive.mjs, guard-secrets.mjs, check-json.mjs.
//! These three ask for confirmation (or report a parse error) for every agent and
//! for a plain session, so unlike the other guards they do not filter on agent_type.

use crate::common::ask;
use regex::Regex;
use serde_json::{json, Value};

const MAX_JSON_BYTES: u64 = 5 * 1024 * 1024;

fn tool_input<'a>(input: &'a Value, key: &str) -> &'a str {
    input
        .get("tool_input")
        .and_then(|t| t.get(key))
        .and_then(Value::as_str)
        .unwrap_or("")
}

/// True when a prebuilt slimsh binary exists for this platform (hooks/bin/<plat>/slimsh[.exe]).
fn slimsh_installed() -> bool {
    let plat = std::env::var_os("LIL_HOOK_PLATFORM")
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|| match (std::env::consts::OS, std::env::consts::ARCH) {
            ("windows", "x86_64") => "windows-x64".into(),
            ("linux", "x86_64") => "linux-x64".into(),
            ("linux", _) => "linux-arm64".into(),
            ("macos", "aarch64") => "darwin-arm64".into(),
            ("macos", _) => "darwin-x64".into(),
            _ => String::new(),
        });
    if plat.is_empty() {
        return false;
    }
    let exe = if cfg!(windows) { "slimsh.exe" } else { "slimsh" };
    crate::common::plugin_root().join("hooks").join("bin").join(plat).join(exe).exists()
}

/// Hard-to-reverse shell commands. Patterns mirror the Node list in order.
pub fn destructive(input: &Value) -> Option<Value> {
    // Opt-in SLIMSH_ONLY=1 redirects Bash/PowerShell (except background
    // commands) to the slimsh MCP server.
    let shell_tool = matches!(input.get("tool_name").and_then(Value::as_str), Some("Bash" | "PowerShell"));
    if shell_tool
        && std::env::var("SLIMSH_ONLY").as_deref() == Ok("1")
        && input.get("tool_input").and_then(|t| t.get("run_in_background")).and_then(Value::as_bool) != Some(true)
        && slimsh_installed()
    {
        return Some(ask(
            "lil-slim: SLIMSH_ONLY is on. Run this with the slimsh MCP tools: run (one command) or run_batch (several). Bash syntax; for a PowerShell cmdlet use pwsh -NoProfile -c. Background commands stay on Bash/PowerShell.",
        ));
    }
    let command = tool_input(input, "command");
    if command.is_empty() {
        return None;
    }
    let patterns: [(&str, &str); 6] = [
        (r"\bgit\s+push\b[^|;&]*(--force\b|--force-with-lease\b|\s-f\b)", "force-push rewrites remote history"),
        (r"\bgit\s+reset\s+--hard\b", "git reset --hard discards uncommitted work"),
        (r"\bgit\s+clean\b[^|;&]*\s-[a-z]*f", "git clean -f deletes untracked files"),
        (r"\bgit\s+worktree\s+remove\b", "removes a worktree"),
        (r"\borca\s+worktree\s+rm\b", "removes an Orca worktree"),
        (r"\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\b", "recursive force delete"),
    ];
    for (re, why) in patterns {
        if Regex::new(re).ok()?.is_match(command) {
            return Some(ask(&format!("lil-slim guard: {why}. Confirm before running.")));
        }
    }
    None
}

/// Basename after either separator, matching Node's `path.basename` on Windows.
fn basename(p: &str) -> &str {
    p.rsplit(['/', '\\']).next().unwrap_or(p)
}

pub fn secrets(input: &Value) -> Option<Value> {
    let file = tool_input(input, "file_path");
    let mut parts: Vec<String> = Vec::new();
    for key in ["content", "new_string"] {
        let v = tool_input(input, key);
        if !v.is_empty() {
            parts.push(v.to_string());
        }
    }
    if let Some(edits) = input.get("tool_input").and_then(|t| t.get("edits")).and_then(Value::as_array) {
        for e in edits {
            if let Some(s) = e.get("new_string").and_then(Value::as_str) {
                if !s.is_empty() {
                    parts.push(s.to_string());
                }
            }
        }
    }
    let text = parts.join("\n");

    // Node: `\.env(\.(?!example|sample|template)[^\\/]*)?`. Rust regex has no
    // lookahead, so match the general form, then exclude the template basenames.
    let sensitive = r"(?i)(^|[\\/])(\.env(\.[^\\/]*)?|id_rsa|id_ed25519|[^\\/]+\.(pem|key|p12|pfx))$";
    let template = r"(?i)(^|[\\/])\.env\.(example|sample|template)[^\\/]*$";
    let reason = if !file.is_empty()
        && Regex::new(sensitive).ok()?.is_match(file)
        && !Regex::new(template).ok()?.is_match(file)
    {
        format!("writes to a secret-bearing file ({})", basename(file))
    } else {
        let patterns: [(&str, &str); 6] = [
            (r"AKIA[0-9A-Z]{16}", "AWS access key id"),
            (r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----", "private key block"),
            (r"\bgh[pousr]_[A-Za-z0-9]{36,}\b", "GitHub token"),
            (r"\bsk-ant-[A-Za-z0-9_-]{20,}", "Anthropic API key"),
            (r"\bsk-[A-Za-z0-9]{32,}\b", "API secret key"),
            (r"\bxox[baprs]-[A-Za-z0-9-]{10,}", "Slack token"),
        ];
        let mut hit = String::new();
        for (re, what) in patterns {
            if !text.is_empty() && Regex::new(re).ok()?.is_match(&text) {
                hit = format!("content looks like a {what}");
                break;
            }
        }
        hit
    };
    if reason.is_empty() {
        return None;
    }
    Some(ask(&format!("lil-slim guard: {reason}. Confirm before writing.")))
}

/// A `.json` file that no longer parses after an edit. Unreadable or oversized
/// files are skipped: a read error is not a parse error.
pub fn check_json(input: &Value) -> Option<Value> {
    let file = tool_input(input, "file_path");
    if !file.to_ascii_lowercase().ends_with(".json") {
        return None;
    }
    let meta = std::fs::metadata(file).ok()?;
    if meta.len() > MAX_JSON_BYTES {
        return None;
    }
    let text = std::fs::read_to_string(file).ok()?;
    let err = match serde_json::from_str::<Value>(&text) {
        Ok(_) => return None,
        Err(e) => e,
    };
    Some(json!({
        "decision": "block",
        "reason": format!("{file} is not valid JSON after your edit: {err}. Fix it before continuing."),
    }))
}
