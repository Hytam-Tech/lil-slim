### Test Coverage Analysis: HEAD~1..HEAD, `src/cart.js` against SPEC.md

#### Scope
**Files changed:** 2 (`src/cart.js`, `test/cart.test.js`)
**Relevant test files inspected:** 1
**Test files added or modified:** 1
**Test surfaces examined:** Unit
Tests were not run.

#### Summary
The tests only cover happy paths. Several SPEC rules have no assertion that would fail if the rule broke. The biggest risk is that `parseQuantity` rejection is never tested.

**Overall Assessment:** NEEDS WORK. All five SPEC bullets are touched, but the rejection, boundary and payload assertions are missing.

#### Coverage Mapping
| Changed Behavior | Relevant Test(s) | Coverage Status | Important Missing Scenario |
|---|---|---|---|
| `parseQuantity` rejection | `test/cart.test.js:6` | Partial | No test for `'0'`, `'-1'`, `'1.5'`, `'abc'`. |
| `shippingFee` boundary | `:20`, `:24` | Partial | Nothing at exactly 100. |
| `checkout` payload and return | `:37` | Weak | Only `callCount` is checked. |
| `Cart#currency` | none | None | No test. |

#### Important Improvements — Rating 7–8

**Gap 1: `parseQuantity` rejection is untested**
**Rating:** 8/10
**Location:** `src/cart.js:10-12`: `if (!Number.isInteger(n) || n < 1) {`
**Existing Coverage:** The only test is `parseQuantity('3')`. `add` is called only with valid quantities.
**Risk:** SPEC says zero, negative, fractional and non-numeric all throw `RangeError`. A regression such as `n < 0` would accept 0. Dropping the integer check would accept 1.5. Both pass the current suite. There is also a case the code doesn't cover. `Number('')` and `Number('  ')` return 0, which `n < 1` rejects, so those are fine. `Number('1e1')` returns 10 and `Number('0x10')` returns 16, so both are accepted. Whether that matches "non-numeric" is unclear.
**Suggested Test:** Use `assert.throws(() => parseQuantity(x), RangeError)` for `'0'`, `'-1'`, `'1.5'`, `'abc'` and `''`. Also assert that `add(1, '0')` throws and leaves `items` empty.

**Gap 2: the `shippingFee` boundary at exactly 100 is untested**
**Rating:** 8/10
**Location:** `src/cart.js:20`: `return subtotal >= FREE_SHIPPING_MIN ? 0 : 5;`
**Existing Coverage:** The tests use 99.99 and 150. SPEC says "at exactly 100.00".
**Risk:** Changing `>=` to `>` passes both existing tests and charges shipping at 100.
**Suggested Test:** `assert.strictEqual(shippingFee(100), 0)`. Also add a `Cart` with a subtotal of exactly 100 and assert `total() === 100`.

**Gap 3: the `checkout` payload and return value are unverified**
**Rating:** 7/10
**Location:** `src/cart.js:41-43`: `this.notifier.send({ total: t }); return t;`
**Existing Coverage:** `test/cart.test.js:37` asserts only `send.mock.callCount() === 1`.
**Risk:** SPEC requires sending `{ total }` and returning the total. Sending the wrong value, such as the subtotal, or returning `undefined` would still pass.
**Suggested Test:** With `add(10, '1')`, assert `checkout() === 15` and `send.mock.calls[0].arguments[0]` deep-equals `{ total: 15 }`.

#### Moderate Improvements — Rating 5–6

**Gap 4: `Cart#currency` has no test**
**Rating:** 5/10
**Location:** `src/cart.js:29-31`: `return 'USD';`
**Risk:** It is an explicit SPEC requirement. A change to the value or to the getter would go unnoticed.
**Suggested Test:** `assert.strictEqual(new Cart({}).currency, 'USD')`.

#### Test Quality Issues

**Test:** `test/cart.test.js:28-32`
**Quality Aspect:** Assertions
**Problem:** The "rounds to 2 decimals" test uses `10.005`, which gives 15.005 → 15.01 only because float error makes `10.005*100` equal `1000.5000000000001`. I checked this in node. It does not show that rounding happens in both places. Removing the subtotal `round2` call would still pass.
**Consequence:** The inner `round2` could be removed, and rounding errors in the sum of several items would then go undetected.
**Recommended Improvement:** Add a multi-item case that accumulates float error, such as `0.1*3`, and assert the exact total. Add a case where the rounded subtotal crosses 100, such as 99.995 rounding to 100.
**Rating:** 5/10

#### Recommended Priority
1. Gap 2, the boundary test. It is one line.
2. Gap 1, the `parseQuantity` rejection tests.
3. Gap 3, the `checkout` payload test.
4. The rounding test, then Gap 4.

#### Limitations
I inspected only `test/cart.test.js`. No other test surfaces exist in the diff. I did not run the suite. I only ran a one-line node check of the float arithmetic.