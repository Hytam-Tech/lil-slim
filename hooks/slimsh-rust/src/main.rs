//! lil-slimsh: an MCP stdio server that runs shell commands, ported from
//! slim-claude's slimsh (MIT, https://github.com/aw4e/slim-claude; the idea
//! comes from fastsh). Tools: `run` (one command) and `run_batch`
//! (independent commands in parallel, in one tool call).
//! - A plain call to a known native tool (`git status`) is spawned directly;
//!   everything else goes to bash.
//! - Output goes to a temp file, not a pipe, so a background child that keeps
//!   the handle open cannot stall a call.
//! - A timeout kills the whole process tree.
//! This runs any command it is given. It is not a sandbox.

mod shell;

fn main() {
    shell::serve();
}
