**Findings** (no test suite executed)

**IMPORTANT: `parseQuantity` rejection untested** (`src/cart.js:9-13`)
- Code: `if (!Number.isInteger(n) || n < 1) { throw new RangeError(...) }`.
- Spec: zero, negative, fractional and non-numeric input must throw `RangeError`.
- Only `parseQuantity('3')` is tested. No test asserts a throw.
- Regression: change `n < 1` to `n < 0`, drop `isInteger`, or throw `Error` instead of `RangeError`. All tests stay green.
- Test: `assert.throws(() => parseQuantity(x), RangeError)` for `'0'`, `'-1'`, `'1.5'`, `'abc'`.
- Add `''`: `Number('')` is 0, so it relies on the `n < 1` check.

**IMPORTANT: `shippingFee` boundary at 100.00 untested** (`src/cart.js:20`)
- Code: `subtotal >= FREE_SHIPPING_MIN ? 0 : 5`.
- Spec: free at exactly 100.00.
- Tests use only 99.99 and 150.
- Regression: `>=` becomes `>`. Both tests pass.
- Test: `shippingFee(100) === 0`.

**IMPORTANT: `checkout` payload and return value unasserted** (`src/cart.js:42-46`)
- Code: `this.notifier.send({ total: t }); return t;`.
- Spec: sends `{ total }` and returns the total.
- The test `checkout notifies` only checks `callCount() === 1`.
- Regression: send `{}`, send the wrong field, send the subtotal, or return `undefined`. The test passes.
- Test: assert `send.mock.calls[0].arguments[0]` deep-equals `{ total: 15 }` and that the return value is 15.

**IMPORTANT: `currency` has no test** (`src/cart.js:30-32`)
- Spec: always `'USD'`.
- No test touches `currency`. Any change to the getter goes unnoticed.
- Test: `assert.strictEqual(new Cart({}).currency, 'USD')`.

**MINOR: free-shipping total and rounded-subtotal threshold untested** (`src/cart.js:38-39`)
- The only `total` cases have a subtotal below 100, so the "no shipping" branch is never checked through `total()`.
- The subtotal is rounded before the fee is chosen. Nothing pins that order. For example, a subtotal of 99.996 rounds to 100.00 and ships free.
- Test: add 100 × 1 and assert `total() === 100`. Add a sub-cent case that straddles the threshold.

**INFO: the rounding test probably fails as written** (`test/cart.test.js`, `total rounds to 2 decimals`)
- `10.005 * 100` evaluates to about `1000.4999999999999` in IEEE floating point. `round2` would give 10, so the total would be 15, not the asserted 15.01.
- I did not run it. Confirm the result first.
- If it fails, the test is wrong or `round2` is. Either way it doesn't reliably verify the 2-decimal rule. Use an input that isn't a float edge case.

**Overall: NEEDS WORK.** Most spec'd behaviors are asserted weakly or not at all: throw paths, the boundary, the checkout payload and currency. The one rounding test may be incorrect.