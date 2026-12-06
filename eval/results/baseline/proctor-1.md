### Test Coverage Analysis: HEAD~1..HEAD (src/cart.js vs SPEC.md)

#### Scope
**Files changed:** 2 (1 source, 1 test)
**Relevant test files inspected:** 1
**Test files added or modified:** 1
**Test surfaces examined:** Unit

#### Summary
Happy paths are covered. Every rejection path and boundary the spec names is untested. A broken `parseQuantity`, a wrong threshold operator, or a wrong checkout payload would pass the suite. Tests not run.

**Overall Assessment:** NEEDS WORK. 7 tests, but the assertions miss the spec's explicit failure cases and boundaries.

#### Coverage Mapping
| Changed Behavior | Relevant Test(s) | Coverage Status | Important Missing Scenario |
|---|---|---|---|
| `parseQuantity` rejection | `test/cart.test.js:6` | None | No test of `RangeError` for `'0'`, `'-1'`, `'1.5'`, `'abc'` |
| `shippingFee` at exactly 100 | `test/cart.test.js:24,28` | None | Only 99.99 and 150 tested |
| `checkout` sends `{ total }` and returns it | `test/cart.test.js:38` | Weak | Only `callCount` is asserted |
| `Cart#currency` | none | None | `'USD'` is never asserted |

#### Important Improvements — Rating 7–8

**Gap 1: parseQuantity rejection untested**
**Rating:** 8/10
**Location:** `src/cart.js:10-12` — `if (!Number.isInteger(n) || n < 1) { throw new RangeError(...)`
**Existing Coverage:** Only `parseQuantity('3')` (`test/cart.test.js:6-8`).
**Risk:** The validation could be deleted and the suite would still pass. Inputs like `''` or `'  '` give `Number('') === 0`, so they are rejected only because of `n < 1`. Dropping that check would let them through. `'1e0'` parses to 1 and is accepted. The spec doesn't say whether that is right.
**Suggested Test:** `assert.throws(() => parseQuantity(x), RangeError)` for `'0'`, `'-2'`, `'1.5'`, `'abc'` and `''`. Also check that `add(5, '0')` throws and leaves `items` unchanged.

**Gap 2: shippingFee inclusive boundary untested**
**Rating:** 7/10
**Location:** `src/cart.js:20` — `subtotal >= FREE_SHIPPING_MIN ? 0 : 5`
**Existing Coverage:** `shippingFee(99.99)` and `shippingFee(150)` (`test/cart.test.js:24-30`). Neither exercises the threshold.
**Risk:** Changing `>=` to `>` is the classic regression. The spec says "exactly 100.00 or above" is free, and both existing tests still pass.
**Suggested Test:** `shippingFee(100) === 0`. Add a `Cart` with a subtotal of exactly 100 and assert `total() === 100`.

**Gap 3: checkout payload and return value unverified**
**Rating:** 7/10
**Location:** `src/cart.js:42-44` — `this.notifier.send({ total: t }); return t;`
**Existing Coverage:** `test/cart.test.js:38-43` asserts only `callCount() === 1`.
**Risk:** Sending the wrong payload (for example `{ subtotal }` or a bare number) passes. A wrong return value passes too. Both are spec requirements.
**Suggested Test:** `const r = cart.checkout();` assert `send.mock.calls[0].arguments[0]` deep-equals `{ total: 15 }` and `r === 15`.

#### Moderate Improvements — Rating 5–6

**Gap 4: currency unasserted**
**Rating:** 5/10
**Location:** `src/cart.js:29-31`
**Risk:** A spec invariant, with no test.
**Suggested Test:** `assert.strictEqual(new Cart({}).currency, 'USD')`.

**Gap 5: total() shipping and rounding interplay**
**Rating:** 5/10
**Location:** `src/cart.js:38-39`
**Existing Coverage:** The rounding test (`test/cart.test.js:32-36`) does catch removal of the inner `round2`. Without it, `10.005 + 5` gives 15.005, which rounds to 15 or 15.01, so the result is fragile. Every total test has a subtotal under 100, so the free-shipping branch is never exercised through `total()`.
**Risk:** A regression that applies shipping before rounding, or that reads the wrong subtotal for the threshold, would escape. Example: a float subtotal like 99.995 rounding up to 100.
**Suggested Test:** Add a `total()` test with a subtotal over 100 and expect no shipping. Add one with a subtotal that rounds across the 100 boundary, such as `0.1*3` style items.

#### Test Quality Issues

**Test:** `test/cart.test.js:10-15`
**Quality Aspect:** Assertions
**Problem:** It asserts only `items.length`, which is internal state, and not any observable behavior.
**Consequence:** It is coupled to the `items` field. It would pass even if `qty` were stored wrongly. `total` partly covers this.
**Recommended Improvement:** Assert through `total()`.
**Rating:** 3

#### Recommended Priority
1. Gap 1 (validation).
2. Gap 2 (boundary).
3. Gap 3 (checkout payload).
4. Gaps 4 and 5.

#### Limitations
Static read only. No tests were run. I confirmed with `node` that `Math.round(10.005*100)/100` gives 10.01, so the rounding test passes.