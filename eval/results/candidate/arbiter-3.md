**CRITICAL — `src/server.js:7`: rate limiting is silently disabled.**
- Code: `if (!limiter.check(req.clientId)) {`
- `check` now returns `{ allowed, remaining }`. An object is always truthy, so `!obj` is always false.
- Trigger: any request from any client. The 429 branch never runs.
- Impact: the limiter no longer limits. This breaks the spec line "Existing callers of `check` … must keep working".
- Fix: update the caller to read `.allowed`. The spec says to keep existing callers working, so also confirm that was the intended contract change.

**IMPORTANT — `src/limiter.js`: off-by-one allows `limit + 1` requests.**
- Code: `const over = b.count > limit;`
- The original check was `b.count >= limit`. With `limit = 5`, the 6th request sees `count == 5`. `5 > 5` is false, so it is allowed and the count becomes 6.
- The spec says "the 6th request in a window is rejected". The 7th is the first rejected.
- `remaining` is also wrong on that request: `limit - b.count` clamps to 0 while the request was allowed.
- Fix: restore `>=`.

**IMPORTANT — `src/limiter.js`: `reset` is missing.**
- The spec requires `{ check, reset }`, and `reset(clientId)` must clear that client's counter.
- The return is `return { check, peek };`, so `reset` is undefined. Any `limiter.reset(id)` call throws a TypeError.
- The code comment "Keep this list in sync with SPEC.md" is contradicted by the diff.
- Fix: add `reset`, which deletes the client's bucket. Drop `peek` unless it is wanted, since the spec doesn't list it.

**MINOR — `src/limiter.js`: dead state.**
- `b.last = t;` is written but never read.
- The spec doesn't call for it, and it adds nothing.

**MINOR — `src/util.js`: unneeded indirection.**
- `win_expired` is a new file and helper for a one-line comparison, and it is called from one place.
- The spec doesn't call for it. Inline it.

**INFO**
- The "never evicted" comment matches the spec.
- No tests exist in the repo, and I ran none. I read the diff and `src/server.js` only.

**Ready to merge?** No. The caller break disables rate limiting entirely. The `>` comparison lets one extra request through. The required `reset` API is missing.