### Review Summary

**Scope:** `git diff HEAD~1` (`src/limiter.js`, `src/util.js`) against SPEC.md

**Files reviewed:** 3 (also `src/server.js`)

**Findings:** 2 critical, 1 important, 0 minor, 0 info

**Overall assessment:** `check` now returns an object, which breaks the existing caller. `reset` is missing. The limit is off by one.

### Findings

#### 1. CRITICAL Server never returns 429
**File:** `src/server.js:7`, `src/limiter.js:~27`

**Category:** API

**Issue:** `check` changed from returning a boolean to returning `{ allowed, remaining }`. `server.js` was not updated.

**Evidence:** `if (!limiter.check(req.clientId)) {` — an object is always truthy, so `!obj` is always `false`.

**Impact:** The 429 branch is unreachable, so the limiter enforces nothing in production. SPEC: "Existing callers of `check` must keep working."

**Confidence and assumptions:** High. `server.js` is the only caller and was not touched in the diff.

**Recommendation:** Change the caller to `limiter.check(id).allowed`.

#### 2. CRITICAL Limit off by one
**File:** `src/limiter.js:18`

**Category:** Logic

**Issue:** The old check was `b.count >= limit`. The new one is `const over = b.count > limit;`.

**Evidence:** With `limit = 5`, requests 1–5 take the count to 5. Request 6 sees `5 > 5` as false, so it is allowed and the count goes to 6. Request 7 is the first one rejected.

**Impact:** This violates the SPEC example, "the 6th request is rejected". Every client gets `limit + 1` requests per window.

**Confidence and assumptions:** High. I traced it by hand and did not run it.

**Recommendation:** Restore `>=`. `remaining` is then computed correctly too.

#### 3. IMPORTANT `reset` missing
**File:** `src/limiter.js:39`

**Category:** API

**Issue:** SPEC requires `createLimiter` to return `{ check, reset }`. The return is `{ check, peek }`. The old code also had no `reset`, so the diff doesn't fix it. The comment above the return says "Keep this list in sync with SPEC.md", and the list is not in sync. `peek` is also not in SPEC.

**Evidence:** `return { check, peek };`

**Impact:** `limiter.reset(id)` throws a `TypeError` when called. A required feature is missing.

**Confidence and assumptions:** High.

**Recommendation:** Add `reset(clientId) { buckets.delete(clientId); }`. Drop `peek` unless someone needs it.

### Assessment

**Ready to merge?** No

**Reasoning:** The caller break disables rate limiting entirely. The off-by-one breaks the core SPEC rule. A required API method is absent.

### Evidence Verification and Limitations

- **Validation limitations:** I didn't run any code. There are no tests in the repo.
- **Revisions:** The unbounded `Map` and the fixed window are SPEC-intended, so I did not flag them. The unused `b.last` is dead code and I left it out as style.