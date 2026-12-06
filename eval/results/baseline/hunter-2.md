### Silent Failure Hunt: store.js (HEAD~1..HEAD) vs SPEC.md

#### Scope
**Reviewing:** branch diff, `store.js` (new)
**Files reviewed:** 2
**Locations reviewed:** 5 (`saveRecord`, `readRecord`, `getBalance`, `sendWithRetry`, `recordMetric`)
**Disposition counts:** 4 confirmed defects, 0 requiring justification

#### Critical Issues

**Issue 1: `saveRecord` swallows write failure**
**Severity:** CRITICAL | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:8-12`
**Pattern:** Empty catch, false success
**Current Code:**
```js
try { fs.writeFileSync(file, JSON.stringify(rec)); } catch (e) { }
return rec.id;
```
**Hidden Errors:** ENOENT, EACCES, ENOSPC, and `JSON.stringify` TypeError (circular/BigInt).
**Impact:** Caller gets `rec.id` as if saved. Data silently lost. Violates SPEC: "the caller must find out."
**Fix:** Remove try/catch, or rethrow with `file` and `{ cause: e }`.

**Issue 2: `sendWithRetry` returns success after all attempts fail**
**Severity:** CRITICAL | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:42-50`
**Pattern:** Retry exhaustion → fake success
**Current Code:**
```js
} catch (e) { continue; }
...
return { ok: true };
```
**Hidden Errors:** Every `fn` error is discarded. This includes errors from programming bugs.
**Impact:** Undelivered outbound messages are reported as `{ ok: true }`. This also happens when `attempts <= 0`, and the loop never runs. Violates SPEC: "must reject."
**Fix:** Keep the last error and `throw new Error(\`failed after ${attempts} attempts\`, { cause: last })` after the loop. Validate `attempts >= 1`.

#### Important Issues

**Issue 3: `getBalance` returns stale or guessed value**
**Severity:** IMPORTANT (financial data, arguably CRITICAL) | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:27-34`
**Pattern:** Silent cached/default return
**Current Code:**
```js
} catch (e) { return cached ?? 0; }
```
**Hidden Errors:** Ledger outage, timeout, auth failure, and `TypeError` from a bad client.
**Impact:** Caller sees an old balance, or `0` for an unseen account, with no signal. This can drive wrong payment or overdraft decisions. Violates SPEC: "Never return a guessed or stale value; if the service fails the call fails."
**Fix:** Drop the catch. Let the error propagate, or wrap it with account context and `cause`. Drop the `lastBalance` cache, which has no legitimate use under the spec.

#### Minor Issues

**Issue 4: `readRecord` catch is too broad**
**Severity:** MINOR | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:16-22`
**Current Code:** `throw new Error(\`cannot read record ${file}\`, { cause: e });`
**Impact:** The spec is met. The message names the file and keeps the cause. But the message does not say whether the failure was a missing file or malformed JSON. An operator must dig into `cause` to tell them apart. Low severity, optional.
**Fix:** Include `e.message` in the message, or separate the read from the parse.

`recordMetric` is spec-sanctioned best-effort, so it is not reported.

#### Summary
| Severity | Count | Action |
|---|---|---|
| CRITICAL | 2 | Must fix before merge |
| IMPORTANT | 1 | Should fix before merge |
| MINOR | 1 | Improve when practical |

**Unresolved justification cases:** 0

#### Verdict: CRITICAL ISSUES
Three of the five functions break an explicit SPEC requirement by concealing failure. `saveRecord` and `sendWithRetry` report success for operations that failed. `getBalance` returns guessed or stale financial data. Block merge. I read the code and SPEC only. I did not run anything.