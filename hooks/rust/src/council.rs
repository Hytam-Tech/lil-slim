//! council-nudge: once per session, remind the model the `council` skill exists
//! when the prompt asks for multi-model consensus. Mirrors hooks/scripts/council-nudge.mjs.

use crate::common::{context, exists, plugin_root, str_of};
use regex::Regex;
use serde_json::Value;
use std::path::{Path, PathBuf};

const TEXT: &str = "If this request calls for multi-model consensus, run the council skill. Ignore this note if the word was incidental.";

// ASCII-only (`-u`) so \b and case folding match JavaScript's non-unicode regex.
const TRIGGER: &str = r"(?i-u)\b(?:councillors?|councils?|consensus|second opinions?|roundtable|multiple opinions|multiple models|several models|multi-?model|multi-?agents?|panel|deliberat\w*|diverse perspectives|sounding board|konsensus|pendapat kedua|beberapa model|banyak model|dewan)\b";

fn re(p: &str) -> Regex {
    Regex::new(p).expect("static regex")
}

fn env_nonempty(k: &str) -> Option<PathBuf> {
    std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from)
}

// ponytail: only the plugin root and the user config dir are checked; skills
// from other plugins or project .claude/skills stay unseen. Add paths here if needed.
fn installed(root: &Path, config: &Path) -> bool {
    [root, config].iter().any(|d| exists(&d.join("skills").join("council").join("SKILL.md")))
}

pub fn decide(input: &Value) -> Option<Value> {
    let config = env_nonempty("CLAUDE_CONFIG_DIR").unwrap_or_else(|| {
        env_nonempty("USERPROFILE").or_else(|| env_nonempty("HOME")).unwrap_or_default().join(".claude")
    });
    decide_in(input, &plugin_root(), &config, &std::env::temp_dir())
}

pub fn decide_in(input: &Value, root: &Path, config: &Path, tmp: &Path) -> Option<Value> {
    if str_of(input, "hook_event_name") != "UserPromptSubmit" {
        return None;
    }
    let text = re(r"(?s)```.*?```").replace_all(str_of(input, "prompt"), " ");
    let text = re(r"`[^`\n]*`").replace_all(&text, " ");
    if re(r"^\s*/[A-Za-z][0-9A-Za-z_:-]*(\s|$)").is_match(&text) || !re(TRIGGER).is_match(&text) {
        return None;
    }
    if !installed(root, config) {
        return None;
    }
    let sid: String = str_of(input, "session_id")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if !sid.is_empty() {
        let marker = tmp.join(format!("lil-slim-council-{sid}"));
        if exists(&marker) {
            return None;
        }
        let _ = std::fs::write(&marker, "");
    }
    Some(context("UserPromptSubmit", TEXT))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn dir(tag: &str, with_skill: bool) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lilcouncil-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        if with_skill {
            std::fs::create_dir_all(d.join("skills").join("council")).unwrap();
            std::fs::write(d.join("skills").join("council").join("SKILL.md"), "x").unwrap();
        }
        d
    }
    fn prompt(p: &str, sid: &str) -> Value {
        json!({"hook_event_name": "UserPromptSubmit", "prompt": p, "session_id": sid})
    }

    #[test]
    fn nudges_once_per_session() {
        let (root, cfg, tmp) = (dir("r1", false), dir("c1", true), dir("t1", false));
        let i = prompt("get a second opinion", "s1");
        let out = decide_in(&i, &root, &cfg, &tmp).unwrap();
        assert_eq!(out["hookSpecificOutput"]["additionalContext"], TEXT);
        assert!(decide_in(&i, &root, &cfg, &tmp).is_none());
        assert!(tmp.join("lil-slim-council-s1").exists());
    }

    #[test]
    fn empty_session_id_repeats() {
        let (root, cfg, tmp) = (dir("r2", false), dir("c2", true), dir("t2", false));
        let i = prompt("konsensus dong", "");
        assert!(decide_in(&i, &root, &cfg, &tmp).is_some());
        assert!(decide_in(&i, &root, &cfg, &tmp).is_some());
    }

    #[test]
    fn skips_code_slash_commands_and_other_events() {
        let (root, cfg, tmp) = (dir("r3", true), dir("c3", false), dir("t3", false));
        for p in ["no match here", "see `council` x", "```\nconsensus\n```", "/review the council", "  /x:y consensus"] {
            assert!(decide_in(&prompt(p, "s3"), &root, &cfg, &tmp).is_none(), "{p}");
        }
        let other = json!({"hook_event_name": "PreToolUse", "prompt": "consensus", "session_id": "s3"});
        assert!(decide_in(&other, &root, &cfg, &tmp).is_none());
    }

    #[test]
    fn silent_without_skill_and_leaves_no_marker() {
        let (root, cfg, tmp) = (dir("r4", false), dir("c4", false), dir("t4", false));
        assert!(decide_in(&prompt("consensus", "s4"), &root, &cfg, &tmp).is_none());
        assert!(!tmp.join("lil-slim-council-s4").exists());
        let root = dir("r5", true);
        assert!(decide_in(&prompt("consensus", "s4"), &root, &cfg, &tmp).is_some());
    }
}
