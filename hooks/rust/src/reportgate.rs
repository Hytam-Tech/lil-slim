//! report-gate: block a fixer/validator once when its final report lacks the mandated
//! status. Mirrors hooks/scripts/report-gate.mjs.

use crate::common::{agent_name, str_of};
use regex::Regex;
use serde_json::{json, Value};

// JavaScript's `\s` set; Rust's `\s` differs (U+0085, U+FEFF).
const WS: &str = r"[\t-\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]*";

fn passes(agent: &str, msg: &str) -> Option<bool> {
    let re = match agent {
        "fixer" => format!("<status>{WS}(?:DONE|DONE_WITH_CONCERNS|BLOCKED|NEEDS_CONTEXT){WS}</status>"),
        // ASCII word boundary matches JavaScript's \b.
        "validator" => r"(?-u:\b)(?:PASS|FAIL|BLOCKED)(?-u:\b)".to_string(),
        _ => return None,
    };
    Some(Regex::new(&re).expect("static regex").is_match(msg))
}

pub fn decide(input: &Value) -> Option<Value> {
    if str_of(input, "hook_event_name") != "SubagentStop" {
        return None;
    }
    if input.get("stop_hook_active").and_then(Value::as_bool) == Some(true) {
        return None;
    }
    let agent = agent_name(input)?;
    let msg = input.get("last_assistant_message")?.as_str()?;
    if passes(&agent, msg)? {
        return None;
    }
    let missing = if agent == "fixer" {
        "a <status> line (DONE, DONE_WITH_CONCERNS, BLOCKED or NEEDS_CONTEXT)"
    } else {
        "a PASS, FAIL or BLOCKED verdict"
    };
    Some(json!({
        "decision": "block",
        "reason": format!("Your final report is missing {missing}; resend it in your output format."),
        "hookSpecificOutput": {"hookEventName": "SubagentStop"}
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ev(agent: &str, msg: Value) -> Value {
        json!({"hook_event_name": "SubagentStop", "agent_type": agent, "last_assistant_message": msg})
    }

    #[test]
    fn fixer_with_status_passes() {
        for s in ["DONE", "DONE_WITH_CONCERNS", "BLOCKED", "NEEDS_CONTEXT"] {
            assert!(decide(&ev("lil-slim:fixer", json!(format!("<summary>x</summary>\n<status>{s}</status>")))).is_none());
        }
        assert!(decide(&ev("lil-slim:fixer", json!("<status>\n DONE \u{a0}</status>"))).is_none());
    }

    #[test]
    fn fixer_without_valid_status_is_blocked() {
        for m in ["all done", "<status>MAYBE</status>", ""] {
            let out = decide(&ev("lil-slim:fixer", json!(m))).unwrap();
            assert_eq!(
                out.to_string(),
                r#"{"decision":"block","reason":"Your final report is missing a <status> line (DONE, DONE_WITH_CONCERNS, BLOCKED or NEEDS_CONTEXT); resend it in your output format.","hookSpecificOutput":{"hookEventName":"SubagentStop"}}"#
            );
        }
    }

    #[test]
    fn validator_needs_a_verdict_word() {
        for m in ["Verdict: PASS", "FAIL: test x", "BLOCKED: no env"] {
            assert!(decide(&ev("lil-slim:validator", json!(m))).is_none(), "{m}");
        }
        for m in ["looks fine", "PASSING and FAILURE"] {
            let out = decide(&ev("lil-slim:validator", json!(m))).unwrap();
            assert_eq!(out["decision"], "block");
            assert!(out["reason"].as_str().unwrap().contains("a PASS, FAIL or BLOCKED verdict"));
        }
    }

    #[test]
    fn stop_hook_active_never_blocks_again() {
        let mut i = ev("lil-slim:fixer", json!("nope"));
        i["stop_hook_active"] = json!(true);
        assert!(decide(&i).is_none());
    }

    #[test]
    fn other_agents_bare_names_and_events_pass() {
        for a in ["lil-slim:explorer", "fixer", "otherplug:fixer", "lil-slim:"] {
            assert!(decide(&ev(a, json!("nope"))).is_none(), "{a}");
        }
        let mut i = ev("lil-slim:fixer", json!("nope"));
        i["hook_event_name"] = json!("Stop");
        assert!(decide(&i).is_none());
        assert!(decide(&json!({})).is_none());
    }

    #[test]
    fn missing_or_non_string_message_fails_open() {
        assert!(decide(&json!({"hook_event_name": "SubagentStop", "agent_type": "lil-slim:fixer"})).is_none());
        assert!(decide(&ev("lil-slim:fixer", json!(42))).is_none());
        assert!(decide(&ev("lil-slim:fixer", Value::Null)).is_none());
    }
}
