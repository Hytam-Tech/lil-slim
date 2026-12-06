### Review Summary

**Scope:** `git diff HEAD~1` (`src/limiter.js`, `src/util.js`) against SPEC.md

**Files reviewed:** 3 (also `src/server.js`)

**Findings:** 2 critical, 1 important, 0 minor, 0 info

**Overall assessment:** The limiter has an off-by-one, and the caller was not updated for the new return type. Together these break the core feature.

### Findings

#### 1. CRITICAL: `server.js` never rejects any request

**File:** `src/server.js:7`

**Category:** API

**Issue:** `check` now returns an object, and `server.js` still treats it as a boolean.

**Evidence:** `if (!limiter.check(req.clientId)) { return { status: 429 ...` An object is always truthy, so `!obj` is always false.

**Impact:** The limiter never returns 429. Every request gets 200. This breaks the SPEC requirement that existing callers of `check` keep working.

**Confidence and assumptions:** High. `server.js` is the only caller, and it is unchanged in the diff.

**Recommendation:** Change `server.js` to `if (!limiter.check(req.clientId).allowed)`.

#### 2. CRITICAL: Off-by-one allows `limit + 1` requests

**File:** `src/limiter.js:17`

**Category:** Logic

**Issue:** `const over = b.count > limit;` should be `>=`. The original code used `b.count >= limit`.

**Evidence:** With `limit = 5`, requests 1–5 raise `count` to 5. On request 6, `count` is 5, and `5 > 5` is false. So `over` is false, the request is allowed, and `count` becomes 6. Request 7 is the first to be rejected.

**Impact:** The SPEC says the 6th request must be rejected, but it is allowed. This is a regression from the original behavior.

**Confidence and assumptions:** High.

**Recommendation:** Use `b.count >= limit`.

#### 3. IMPORTANT: `reset` is missing

**File:** `src/limiter.js:41`

**Category:** API

**Issue:** The SPEC requires `{ check, reset }`. The return is `{ check, peek }`. `reset` was never implemented, and the code comment says "Keep this list in sync with SPEC.md" while `peek` is not in the SPEC.

**Evidence:** `return { check, peek };`

**Impact:** `limiter.reset(id)` throws a `TypeError`. A required feature is missing. `peek` is an unrequested addition.

**Confidence and assumptions:** High.

**Recommendation:** Add `reset(clientId) { buckets.delete(clientId); }` and return it. Drop `peek`, since nothing uses it. Also drop `src/util.js`: `win_expired` is a single-use one-liner, and its snake_case name differs from the camelCase used elsewhere.

### Assessment

**Ready to merge?** No

**Reasoning:** The `server.js` truthiness bug means nothing is ever limited. The `>` comparison lets a 6th request through. Required `reset` is missing.

### Evidence Verification and Limitations

- **Validation limitations:** Nothing was run. There are no tests in the repo. The findings come from reading the code.