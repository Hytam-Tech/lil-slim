### Review Summary

**Scope:** `git diff HEAD~1` (src/limiter.js, src/util.js) vs SPEC.md

**Files reviewed:** 3 (plus src/server.js caller)

**Findings:** 2 critical, 1 important, 0 minor, 0 info

**Overall assessment:** Return-type change breaks the only caller. Off-by-one in limit. `reset` missing. Not mergeable.

### Findings

#### 1. CRITICAL `server.js` caller always sees "allowed"

**File:** `src/server.js:7`, `src/limiter.js:`(return)

**Category:** API

**Issue:** `check` now returns an object. `server.js` still does `if (!limiter.check(...))`. An object is always truthy, so `!obj` is always false.

**Evidence:** `if (!limiter.check(req.clientId)) { return { status: 429, ... } }` and `return { allowed: !over, remaining };`

**Impact:** 429 is never returned. Rate limiting is fully disabled in production. This violates the SPEC line "Existing callers of `check` must keep working."

**Confidence and assumptions:** High. `server.js` is the only caller found, and the diff doesn't touch it.

**Recommendation:** Update `server.js` to `!limiter.check(id).allowed`.

#### 2. CRITICAL Off-by-one: 6 requests are allowed per window

**File:** `src/limiter.js` (`const over = b.count > limit;`)

**Category:** Logic

**Issue:** The old code used `b.count >= limit`. The new code uses `>`. With `limit = 5`, requests 1–5 take the count to 5. Request 6 sees `5 > 5` as false, so it is allowed and the count goes to 6. Request 7 is the first one rejected.

**Impact:** This violates "With `limit = 5`, the 6th request in a window is rejected." The limit is exceeded by one for every client.

**Confidence and assumptions:** High. Traced by hand. I did not run the code.

**Recommendation:** Restore `>=`.

#### 3. IMPORTANT `reset` not implemented

**File:** `src/limiter.js` (return `{ check, peek }`)

**Category:** API

**Issue:** SPEC requires `createLimiter` to return `{ check, reset }`. `reset` is absent. The diff adds an unspecified `peek` instead. Its comment says "Keep this list in sync with SPEC.md", but SPEC doesn't list `peek`.

**Impact:** Any `limiter.reset(id)` call throws `TypeError`. A required behavior is missing.

**Confidence and assumptions:** High. The original code had no `reset` either, so this is an unmet requirement, not a regression.

**Recommendation:** Add `reset(clientId)` that calls `buckets.delete(clientId)`. Drop `peek`, which is outside SPEC and unused.

### Assessment

**Ready to merge?** No

**Reasoning:** Findings 1 and 2 each break core behavior. Together they disable limiting entirely, and the limit would be off by one even if it did work. Finding 3 leaves a required API missing.

### Evidence Verification and Limitations

- **Validation limitations:** No tests or code were run. There are no tests in the repo.
- **Revisions:** The unbounded `Map` and the unused `b.last` field are not reported. SPEC says the unbounded `Map` is intentional. `b.last` is harmless.