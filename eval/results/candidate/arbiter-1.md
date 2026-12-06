Findings:

**CRITICAL** `src/server.js:7`: `if (!limiter.check(req.clientId))` breaks. `check` now returns an object, and an object is always truthy. `!obj` is always false, so no request is ever 429'd. The limiter is fully disabled. SPEC says "Existing callers of `check` must keep working", and this change leaves the caller unchanged. Fix: update the caller to `.allowed`.

**CRITICAL** `src/limiter.js:19`: `const over = b.count > limit;` is off by one. With `limit=5`, requests 1–5 take count to 5. At request 6, `5 > 5` is false, so it is allowed and count becomes 6. Request 7 is the first rejected. SPEC: "the 6th request in a window is rejected". The original used `>=`. Fix: use `>=`. `remaining` is also wrong at that point. It reads 0 on an allowed request 6.

**IMPORTANT** `src/limiter.js`: SPEC requires `reset(clientId)` ("returns `{ check, reset }`"). The return is `{ check, peek }` and `reset` is missing. The "Keep this list in sync with SPEC.md" comment is false, because the list doesn't match the SPEC. Fix: add `reset`, which deletes the client's bucket. `peek` is not in the SPEC. Remove it, or add it to the SPEC.

**MINOR** `src/limiter.js`: `b.last = t;` is never read, so it's dead state. `src/util.js` adds a one-use helper `win_expired`, which is a new file for a one-line comparison. Neither breaks anything. Both go against the ask for minimal changes.

**INFO** The never-evicted `Map` matches the SPEC's intentional design. No tests exist in the repo, and I did not run anything.

**Ready to merge?** No. The server never rate-limits, the boundary is off by one, and `reset` is missing. Each of these directly contradicts the SPEC.