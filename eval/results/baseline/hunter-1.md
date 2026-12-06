### Silent Failure Hunt: store.js (HEAD~1..HEAD)

#### Scope
**Reviewing:** diff HEAD~1, vs SPEC.md
**Files reviewed:** 2
**Locations reviewed:** 5 (saveRecord catch, readRecord catch, getBalance catch, sendWithRetry catch + fallthrough, recordMetric catch)
**Disposition counts:** 4 confirmed defects, 0 requiring justification

#### Critical Issues

**Issue 1: saveRecord swallows write failure**
**Severity:** CRITICAL | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:9-14`
**Current Code:**
```js
try { fs.writeFileSync(file, JSON.stringify(rec)); } catch (e) { }
return rec.id;
```
**Hidden Errors:** ENOENT, EACCES, ENOSPC, and the TypeError from circular JSON.
**Impact:** Returns the id as if the write succeeded. Data is lost. A later `readRecord` fails with no link to the cause.
**Evidence:** SPEC: "If the write fails the caller must find out."
**Fix:** Remove the try/catch. Or rethrow with `{ cause: e }` and the file path.

**Issue 2: sendWithRetry reports success after total failure**
**Severity:** CRITICAL | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:41-48`
**Current Code:**
```js
} catch (e) { continue; }
...
return { ok: true };
```
**Hidden Errors:** Every `fn()` rejection. Also `attempts <= 0`, where `fn` is never called.
**Impact:** Undelivered outbound messages are reported as `{ ok: true }`. Callers never retry or alert. Each attempt's error is lost.
**Evidence:** SPEC: "If every attempt fails it must reject."
**Fix:** Keep the last error. After the loop, `throw new Error('all N attempts failed', { cause: lastErr })`. Also throw if `attempts < 1`.

#### Important Issues

**Issue 3: getBalance returns stale or guessed values**
**Severity:** IMPORTANT | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:26-34`
**Current Code:**
```js
} catch (e) { return cached ?? 0; }
```
**Hidden Errors:** Ledger outage, auth failure, timeout, and a bug in `fetchBalance`.
**Impact:** A stale cached balance is returned. With no cache the balance is a fabricated `0`. Callers may make wrong financial decisions, such as overdraft or payment checks. Nothing is logged.
**Evidence:** SPEC: "Never return a guessed or stale value; if the service fails the call fails."
**Fix:** Remove the try/catch and the `cached` fallback. Drop the `lastBalance` map if nothing else uses it.

#### Minor Issues

**Issue 4: readRecord conflates unrelated failures (borderline)**
**Severity:** MINOR | **Disposition:** CONFIRMED DEFECT
**Location:** `store.js:17-23`
**Current Code:**
```js
throw new Error(`cannot read record ${file}`, { cause: e });
```
**Impact:** The spec is met. The file is named and the cause is kept. The message doesn't say whether the file is missing or the JSON is corrupt. Operators must inspect `cause`. Optional improvement only.

#### Summary
| Severity | Count | Action |
|---|---|---|
| CRITICAL | 2 | Must fix |
| IMPORTANT | 1 | Should fix |
| MINOR | 1 | Optional |

**Unresolved justification cases:** 0

Not reported: `recordMetric` swallows all errors. The spec says "intentionally ignored", and the code carries a comment citing SPEC.md.

#### Verdict: CRITICAL ISSUES
`saveRecord` and `sendWithRetry` report success on failure. `getBalance` returns fabricated or stale data. All three break explicit SPEC requirements.