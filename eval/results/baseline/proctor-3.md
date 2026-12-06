### Test Coverage Analysis: HEAD~1 diff vs SPEC.md (`src/cart.js`, `test/cart.test.js`)

#### Scope
**Files changed:** 2
**Relevant test files inspected:** 1
**Test files added or modified:** 1
**Test surfaces examined:** Unit

#### Summary
Happy paths are covered. Spec's rejection and boundary clauses have no tests. One test looks wrong. Greatest risk: `parseQuantity` validation is untested.

**Overall Assessment:** NEEDS WORK. Every spec'd failure path and the inclusive threshold are unverified, and the rounding test appears to contradict the implementation. Nothing was run.

#### Coverage Mapping
| Changed Behavior | Test | Status | Missing |
|---|---|---|---|
| `parseQuantity` rejection | `test/cart.test.js:6` | None | 0, -1, 1.5, 'abc', '' |
| `shippingFee` at 100 | `:23`, `:27` | Partial | exactly 100 |
| `checkout` payload/return | `:38-43` | Weak | payload and return value |
| `total` free shipping | `:16` | Partial | subtotal ≥ 100 |

#### Important Improvements — Rating 7–8

**Gap 1: `parseQuantity` rejections untested**
**Rating:** 8/10
**Location:** `src/cart.js:10-12` — `if (!Number.isInteger(n) || n < 1) { throw new RangeError(...)`
**Existing Coverage:** Only `parseQuantity('3')` (`:6`).
**Risk:** The whole throw branch could be deleted, or `n < 1` changed to `n < 0`, and all tests would still pass. That would let a zero quantity through.
**Suggested Test:** `assert.throws(() => parseQuantity(x), RangeError)` for `'0'`, `'-2'`, `'1.5'`, `'abc'`, `''`. Also check that `cart.add(5, '0')` throws and leaves `items` empty.

**Gap 2: Inclusive free-shipping boundary untested**
**Rating:** 7/10
**Location:** `src/cart.js:20` — `subtotal >= FREE_SHIPPING_MIN ? 0 : 5`
**Existing Coverage:** Tests use 99.99 and 150 only.
**Risk:** Changing `>=` to `>` passes both tests. Spec says 0 at exactly 100.00.
**Suggested Test:** `assert.strictEqual(shippingFee(100), 0)`. Add a `Cart` with a 100.00 subtotal and assert `total() === 100`.

**Gap 3: `checkout` contract unverified**
**Rating:** 7/10
**Location:** `src/cart.js:43-46` — `this.notifier.send({ total: t }); return t;`
**Existing Coverage:** `:38-43` asserts only `callCount() === 1`.
**Risk:** A wrong payload (e.g. `{ subtotal }`) or a wrong or missing return value passes.
**Suggested Test:** Assert `send.mock.calls[0].arguments[0]` deep-equals `{ total: 15 }` and that `checkout()` returns 15.

#### Test Quality Issues

**Test:** `test/cart.test.js:30-34` ("total rounds to 2 decimals")
**Quality Aspect:** Assertions
**Problem:** It expects 15.01 for price 10.005. `round2` is `Math.round(n * 100) / 100`. In IEEE-754, `10.005 * 100` is 1000.4999999999999, so I expect 10 and a total of 15. I did not run it, so this is unverified.
**Consequence:** If I'm right, the test fails now. Either the test or the rounding is wrong against the spec ("rounded to 2 decimals"). It also doesn't isolate rounding from shipping.
**Recommended Improvement:** Run it to confirm. Then use a value that is unambiguous under float math (e.g. `0.1 * 3` with qty 1 → 0.3 + 5 = 5.3). If half-up on decimal input is intended, fix `round2` (e.g. `Number.EPSILON` or `toFixed`-based rounding).
**Rating:** 7

#### Lower-Priority Observations — Rating 3–4
- **`currency`** (`src/cart.js:30`): no test. Spec'd constant. Optional one-liner `assert.strictEqual(new Cart({}).currency, 'USD')`.

#### Recommended Priority
1. Resolve the rounding test (Quality Issue above).
2. Gap 1.
3. Gap 2.
4. Gap 3.

#### Limitations
Unit tests only. No test suite or code was executed, so the rounding conclusion is by reasoning.