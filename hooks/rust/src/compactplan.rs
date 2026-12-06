//! compact-plan (PreCompact): name in-flight plan files so the summary keeps them.
//! Plain text, not JSON. Mirrors hooks/scripts/compact-plan.mjs.

use crate::common::str_of;
use serde_json::Value;
use std::time::UNIX_EPOCH;

const MAX: usize = 10;

// JavaScript's `\s` set (also what String.trim removes, minus nothing relevant here).
fn js_ws(c: char) -> bool {
    matches!(c, '\t'..='\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}')
}

fn line_end(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

/// Frontmatter body per `^---\r?\n([\s\S]*?)\r?\n---` (lazy: first "\n---" after the opener).
fn frontmatter(text: &str) -> Option<&str> {
    let rest = text.strip_prefix("---")?;
    let rest = rest.strip_prefix("\r\n").or_else(|| rest.strip_prefix('\n'))?;
    let at = rest.find("\n---")?;
    Some(rest[..at].strip_suffix('\r').unwrap_or(&rest[..at]))
}

/// Byte offsets where a /m `^` can match.
fn line_starts(text: &str) -> Vec<usize> {
    let mut v = vec![0];
    v.extend(text.char_indices().filter(|(_, c)| line_end(*c)).map(|(i, c)| i + c.len_utf8()));
    v
}

/// /^status:\s*done\s*$/im
fn status_done(fm: &str) -> bool {
    line_starts(fm).into_iter().any(|i| {
        let s = &fm[i..];
        if !s.get(..7).is_some_and(|h| h.eq_ignore_ascii_case("status:")) {
            return false;
        }
        let s = s[7..].trim_start_matches(js_ws);
        if !s.get(..4).is_some_and(|h| h.eq_ignore_ascii_case("done")) {
            return false;
        }
        // `\s*$`: the whitespace run must end the text or contain a line terminator.
        let rest = &s[4..];
        let run = &rest[..rest.len() - rest.trim_start_matches(js_ws).len()];
        run.len() == rest.len() || run.chars().any(line_end)
    })
}

fn is_open_plan(text: &str) -> bool {
    if frontmatter(text).is_some_and(status_done) {
        return false;
    }
    // /^\s*[-*]\s+\[ \]/m
    line_starts(text).into_iter().any(|i| {
        let s = text[i..].trim_start_matches(js_ws);
        let Some(rest) = s.strip_prefix(['-', '*']) else { return false };
        let r2 = rest.trim_start_matches(js_ws);
        r2.len() < rest.len() && r2.starts_with("[ ]")
    })
}

/// Node's path.normalize on already-joined input (posix, or win32 when `win`).
pub fn normalize(p: &str, win: bool) -> String {
    let is_sep = |c: char| c == '/' || (win && c == '\\');
    let sep = if win { '\\' } else { '/' };
    if p.is_empty() {
        return ".".into();
    }
    let chars: Vec<char> = p.chars().collect();
    let mut root_end = 0;
    let mut device = String::new();
    let mut abs = false;
    if win {
        if is_sep(chars[0]) {
            abs = true;
            root_end = 1;
            if chars.len() > 1 && is_sep(chars[1]) {
                // \\server\share
                let mut j = 2;
                while j < chars.len() && !is_sep(chars[j]) { j += 1; }
                let server = j - 2;
                let mut k = j;
                while k < chars.len() && is_sep(chars[k]) { k += 1; }
                let mut m = k;
                while m < chars.len() && !is_sep(chars[m]) { m += 1; }
                if server > 0 && k > j && m > k {
                    device = format!("\\\\{}\\{}", chars[2..j].iter().collect::<String>(), chars[k..m].iter().collect::<String>());
                    root_end = m;
                }
            }
        } else if chars.len() > 1 && chars[0].is_ascii_alphabetic() && chars[1] == ':' {
            device = chars[..2].iter().collect();
            root_end = 2;
            if chars.len() > 2 && is_sep(chars[2]) {
                abs = true;
                root_end = 3;
            }
        }
    } else if is_sep(chars[0]) {
        abs = true;
        root_end = 1;
    }
    let trailing = is_sep(*chars.last().unwrap());
    let mut stack: Vec<String> = Vec::new();
    let tail: String = chars[root_end.min(chars.len())..].iter().collect();
    for seg in tail.split(is_sep) {
        match seg {
            "" | "." => {}
            ".." => {
                if stack.last().is_some_and(|l| l != "..") {
                    stack.pop();
                } else if !abs {
                    stack.push("..".into());
                }
            }
            s => stack.push(s.into()),
        }
    }
    let mut tail = stack.join(&sep.to_string());
    if tail.is_empty() && !abs {
        tail = ".".into();
    }
    if !tail.is_empty() && trailing {
        tail.push(sep);
    }
    if device.is_empty() {
        if abs { format!("{sep}{tail}") } else { tail }
    } else if abs {
        format!("{device}{sep}{tail}")
    } else {
        format!("{device}{tail}")
    }
}

fn join(parts: &[&str]) -> String {
    let win = cfg!(windows);
    normalize(&parts.join(if win { "\\" } else { "/" }), win)
}

fn ls(dir: &str) -> Vec<String> {
    std::fs::read_dir(dir)
        .map(|rd| rd.filter_map(|e| e.ok()?.file_name().into_string().ok()).collect())
        .unwrap_or_default()
}

fn add(found: &mut Vec<(String, f64)>, file: String, keep: impl Fn(&str) -> bool) {
    let Ok(bytes) = std::fs::read(&file) else { return };
    if !keep(&String::from_utf8_lossy(&bytes)) {
        return;
    }
    let Ok(d) = std::fs::metadata(&file).and_then(|m| m.modified()).map(|t| t.duration_since(UNIX_EPOCH).unwrap_or_default()) else { return };
    // same arithmetic as libuv's mtimeMs so ties compare like Node's
    found.push((file, d.as_secs() as f64 * 1e3 + d.subsec_nanos() as f64 / 1e6));
}

pub fn decide(input: &Value) -> Option<String> {
    if str_of(input, "hook_event_name") != "PreCompact" {
        return None;
    }
    let cwd = str_of(input, "cwd");
    if cwd.is_empty() {
        return None;
    }
    let mut found = Vec::new();
    for rel in ["docs/plans", "docs/lil-slim/plans"] {
        let dir = join(&[cwd, rel]);
        for f in ls(&dir) {
            if f.ends_with(".md") {
                add(&mut found, join(&[&dir, &f]), is_open_plan);
            }
        }
    }
    let dw = join(&[cwd, ".slim-claude", "deepwork"]);
    for d in ls(&dw) {
        add(&mut found, join(&[&dw, &d, "progress.md"]), |_| true);
    }
    if found.is_empty() {
        return None;
    }
    found.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    let paths: Vec<String> = found.into_iter().take(MAX).map(|x| x.0).collect();
    Some(format!("Keep these in-progress plan files in the summary, by path, with which task is next:\n{}", paths.join("\n")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::time::{Duration, SystemTime};

    fn tmp(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lilcompact-{}-{tag}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }
    fn put(d: &Path, rel: &str, text: &str) -> String {
        let f = d.join(rel);
        fs::create_dir_all(f.parent().unwrap()).unwrap();
        fs::write(&f, text).unwrap();
        join(&[d.to_str().unwrap(), rel])
    }
    fn ev(d: &Path) -> Value {
        json!({"hook_event_name": "PreCompact", "cwd": d.to_str().unwrap()})
    }

    #[test]
    fn lists_open_plans_and_progress_only() {
        let d = tmp("a");
        let open = put(&d, "docs/plans/open.md", "# P\n- [x] a\n- [ ] b\n");
        put(&d, "docs/plans/done.md", "---\nstatus: done\n---\n- [ ] leftover\n");
        put(&d, "docs/plans/ticked.md", "- [x] a\n- [x] b\n");
        let open2 = put(&d, "docs/lil-slim/plans/two.md", "- [ ] z\n");
        let prog = put(&d, ".slim-claude/deepwork/run1/progress.md", "phase 1 done\n");
        let out = decide(&ev(&d)).unwrap();
        let lines: Vec<&str> = out.split('\n').collect();
        assert!(lines[0].starts_with("Keep these in-progress plan files in the summary, by path, with which task is next:"));
        let mut got: Vec<&str> = lines[1..].to_vec();
        got.sort();
        let mut want = vec![open.as_str(), open2.as_str(), prog.as_str()];
        want.sort();
        assert_eq!(got, want);
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn caps_at_10_newest_first() {
        let d = tmp("b");
        for i in 0..12u64 {
            let f = put(&d, &format!("docs/plans/p{i}.md"), "- [ ] t\n");
            let t = SystemTime::UNIX_EPOCH + Duration::from_secs(1_600_000_000 + i * 86400);
            fs::File::options().write(true).open(&f).unwrap().set_modified(t).unwrap();
        }
        let out = decide(&ev(&d)).unwrap();
        let lines: Vec<&str> = out.split('\n').skip(1).collect();
        assert_eq!(lines.len(), 10);
        assert!(lines[0].ends_with("p11.md"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn empty_missing_cwd_and_other_events_give_none() {
        let d = tmp("c");
        assert!(decide(&ev(&d)).is_none());
        assert!(decide(&json!({"hook_event_name": "PreCompact"})).is_none());
        assert!(decide(&json!({"hook_event_name": "SessionStart", "cwd": d.to_str().unwrap()})).is_none());
        assert!(decide(&ev(&d.join("nope"))).is_none());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn open_plan_rules() {
        assert!(is_open_plan("- [ ] a"));
        assert!(is_open_plan("x\r\n  * [ ] a"));
        assert!(is_open_plan("-\n[ ] a"));
        assert!(!is_open_plan("- [x] a\n-[ ] b\ntext - [ ] c"));
        assert!(!is_open_plan("---\r\nStatus:  DONE \r\n---\r\n- [ ] a"));
        assert!(!is_open_plan("---\nstatus:\ndone\n---\n- [ ] a"));
        assert!(is_open_plan("---\nstatus: done x\n---\n- [ ] a"));
        assert!(is_open_plan("---\nstatus: doneish\n---\n- [ ] a"));
        assert!(is_open_plan("---\nstatus: done\n- [ ] a")); // unterminated frontmatter
        assert!(is_open_plan("x\n---\nstatus: done\n---\n- [ ] a")); // not at start
    }

    #[test]
    fn normalize_matches_node() {
        assert_eq!(normalize("/a//b/./c/../d/docs/plans", false), "/a/b/d/docs/plans");
        assert_eq!(normalize("/../x", false), "/x");
        assert_eq!(normalize("../x/..", false), "..");
        assert_eq!(normalize("a/..", false), ".");
        assert_eq!(normalize("/a/b/", false), "/a/b/");
        assert_eq!(normalize("C:/Users/x/./docs\\plans", true), "C:\\Users\\x\\docs\\plans");
        assert_eq!(normalize("C:\\a\\..\\..\\b", true), "C:\\b");
        assert_eq!(normalize("C:a\\..\\b", true), "C:b");
        assert_eq!(normalize("\\\\srv\\sh\\a\\..\\b", true), "\\\\srv\\sh\\b");
        assert_eq!(normalize("/x/y", true), "\\x\\y");
    }
}
