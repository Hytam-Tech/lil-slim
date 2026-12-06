### Silent Failure Hunt: store.js (HEAD~1 diff vs SPEC.md)

#### Scope
**Reviewing:** `git diff HEAD~1` (new `store.js`)
**Files reviewed:** 2 (`store.js`, `SPEC.md`)
**Error-handling and fallback locations reviewed:** 5
**Disposition counts:** 4 confirmed defects, 0 requiring justification

#### Critical Issues — Must Fix

**Issue 1: saveRecord swallows write failure**
**Severity:** CRITICAL
**Disposition:** CONFIRMED DEFECT
**Location:** `store.js:9-14`
**Pattern:** Empty catch, false success
**Current Code:**
```js
try { fs.writeFileSync(file, JSON.stringify(rec)); } catch (e) { }
return rec.id;
```
**Hidden Errors:** ENOENT, EACCES, ENOSPC, and the `JSON.stringify` TypeError (circular object, BigInt).
**Impact:** The caller gets `rec.id` as if the save worked. The data is lost and nobody is told.
**Evidence:** SPEC: "If the write fails the caller must find out."
**Required Fix:** Remove the try/catch. Or rethrow with the file path and `{ cause: e }`, as `readRecord` does.

**Issue 2: sendWithRetry returns success after all attempts fail**
**Severity:** CRITICAL
**Disposition:** CONFIRMED DEFECT
**Location:** `store.js:41-49`
**Pattern:** Retry exhaustion turned into false success
**Current Code:**
```js
} catch (e) { continue; }
...
return { ok: true };
```
**Hidden Errors:** Every error from `fn`. No log and no last-error capture.
**Impact:** If `fn` fails on all attempts (for example `fn` always throws), the caller gets `{ ok: true }`. Failed deliveries are reported as sent. The same happens with `attempts <= 0`, since `fn` never runs.
**Evidence:** SPEC: "If every attempt fails it must reject."
**Required Fix:** Keep the last error. After the loop, `throw new Error(\`failed after ${attempts} attempts\`, { cause: last })`. Throw on `attempts < 1`.

#### Important Issues

**Issue 3: getBalance returns stale or fabricated balance**
**Severity:** IMPORTANT
**Disposition:** CONFIRMED DEFECT
**Location:** `store.js:27-35`
**Pattern:** Silent default and cached value on failure, broad catch
**Current Code:**
```js
} catch (e) {
  return cached ?? 0;
}
```
**Hidden Errors:** Network errors, auth errors, and programming errors such as a `client` with no `fetchBalance`.
**Impact:** A ledger outage returns the last cached balance. With no cache it returns `0`, which is a made-up balance. Callers may decide on overdraft, payment or display from wrong money figures.
**Evidence:** SPEC: "Never return a guessed or stale value; if the service fails the call fails."
**Required Fix:** Drop the catch and the fallback. Let the error propagate, or wrap it with the account ID and `{ cause: e }`. The `lastBalance` cache is dead code once that is done, so remove it.

#### Minor Issues
None.

#### Summary
| Severity | Count | Action |
|---|---|---|
| CRITICAL | 2 | Must fix before merge |
| IMPORTANT | 1 | Should fix before merge |
| MINOR | 0 | n/a |

**Unresolved justification cases:** 0

#### Verdict: CRITICAL ISSUES
Three of five handlers violate SPEC and hide failures: `saveRecord`, `sendWithRetry` and `getBalance`.

`readRecord` is compliant. It names the file and keeps the cause. `recordMetric` is compliant. SPEC explicitly allows ignoring metrics failures, and it has an intent comment.

I did not run any code. Findings come from reading the source.