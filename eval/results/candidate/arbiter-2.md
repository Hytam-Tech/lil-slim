**CRITICAL — src/server.js:7: caller broken.**
`if (!limiter.check(req.clientId))` still treats the return value as a boolean. `check` now returns an object, which is always truthy, so `!limiter.check(...)` is always false. Rate limiting never rejects, and every request gets 200. The spec says "Existing callers of `check` … must keep working." The diff did not touch `server.js`. Fix: change the caller to use `.allowed`.

**CRITICAL — src/limiter.js:19: off-by-one in the limit.**
`const over = b.count > limit;` replaces the old `b.count >= limit`. With `limit = 5`, requests 1–5 take count to 5. The 6th request sees `5 > 5`, which is false, so it is allowed and count goes to 6. The 7th is the first one rejected. The spec says the 6th request is rejected, so this allows `limit + 1` requests per window. Fix: restore `>=`.

**IMPORTANT — src/limiter.js:41: `reset` missing.**
The spec says the limiter returns `{ check, reset }`, and `reset(clientId)` clears the client's counter. The code returns `{ check, peek }`. `reset` is not implemented, so `limiter.reset(...)` throws a TypeError. `peek` is an unrequested addition, and the comment "Keep this list in sync with SPEC.md" is false. Fix: add `reset` (`buckets.delete(clientId)`). Drop `peek` unless it is needed.

**MINOR — src/limiter.js:21: dead field.**
`b.last = t;` is written and never read. This is unrequested state. Remove it.

**MINOR — src/util.js: unneeded file.**
It holds a one-line helper used once, and `win_expired` is the only snake_case name in the code. This is unrequested indirection. Inline it.

**INFO:** The spec does not require eviction, so the "never evicted" comment is consistent with it. Tests were not run, and the repo has none.

**Ready to merge?** No. Two critical defects remove the limiter's core behavior. The `server.js` caller bug disables limiting entirely, and the off-by-one allows one request too many. The required `reset` is also missing.