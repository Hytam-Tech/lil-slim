**Findings** (no test suite executed; static review only)

**IMPORTANT: `shippingFee` boundary untested**
- `src/cart.js:17`: `return subtotal >= FREE_SHIPPING_MIN ? 0 : 5;`
- Spec: 0 at exactly 100.00. Tests use only 99.99 and 150.
- Trigger: change `>=` to `>`. `shippingFee(100)` returns 5 and both tests still pass.
- Test: assert `shippingFee(100) === 0`.

**IMPORTANT: `parseQuantity` rejection untested**
- `src/cart.js:10`: `if (!Number.isInteger(n) || n < 1) throw new RangeError(...)`
- The only test is `'3'`. Nothing exercises a throw.
- Triggers: `n < 1` becomes `n < 0` (lets `'0'` through), `Number.isInteger` is dropped (`'1.5'` passes), or the wrong error type is thrown. All tests stay green.
- Test: `assert.throws(() => parseQuantity(x), RangeError)` for `'0'`, `'-1'`, `'1.5'`, `'abc'`, `''`.

**IMPORTANT: `checkout` contract unasserted**
- `src/cart.js:44-46`: `this.notifier.send({ total: t }); return t;`
- The test checks only `callCount() === 1`.
- Triggers: `send({})`, `send(t)`, `send({ total: t + 5 })`, or a missing `return t`. All pass.
- Test: assert `send.mock.calls[0].arguments[0]` deep-equals `{ total: 15 }` and that the return value is 15.

**IMPORTANT: `total()` free-shipping path untested**
- `src/cart.js:40`: `return round2(sub + shippingFee(sub));`
- Every `total` test has a subtotal under 100. The `shippingFee` tests don't go through `total()`.
- Trigger: hardcode the fee to 5, or compute the fee from a different value. Tests stay green.
- Test: `cart.add(50, '2')` (subtotal 100), then assert `total() === 100`.

**MINOR: `currency` untested**
- `src/cart.js:28-30`: `return 'USD';`
- Nothing reads `Cart#currency`, so any change survives.
- Test: assert `new Cart({}).currency === 'USD'`.

**MINOR: rounding before the shipping decision**
- `src/cart.js:39`: `const sub = round2(...)`
- Subtotal 99.995 rounds to 100.00 and gets free shipping. Removing the inner `round2` would charge 5. Not tested.
- Test: add 99.995 with qty `'1'` and assert the total.

**INFO: rounding test may be invalid**
- `test/cart.test.js` "total rounds to 2 decimals" expects `10.005` to give `15.01`.
- In floating point, `10.005 * 100` is likely `1000.4999…`, so `round2` gives `10` and the total is `15`.
- I did not run it. If it fails, the test is wrong, not the code. Use an input that is not a float tie, such as `10.004`.

**Overall: NEEDS WORK.** Every spec bullet has only a happy-path test. The boundary, error, payload, and `currency` regressions above would all pass the current suite.