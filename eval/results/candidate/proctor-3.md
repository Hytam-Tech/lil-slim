**Findings** (no test suite executed)

**IMPORTANT: `parseQuantity` rejection is untested** (`src/cart.js:10-12`)
- Spec: zero, negative, fractional and non-numeric input throw `RangeError`.
- The only test is `'3'`→3 (`parseQuantity accepts an integer string`).
- Defects that would survive:
  - `n < 1` changed to `n < 0`, which lets 0 through.
  - `Number.isInteger` dropped, which lets `'1.5'` through.
  - The `RangeError` swapped for `Error`.
- Smallest test: call `parseQuantity` with `'0'`, `'-1'`, `'1.5'` and `'abc'`. Assert `assert.throws(..., RangeError)` for each.

**IMPORTANT: the shipping boundary at exactly 100.00 is untested** (`src/cart.js:19`, `subtotal >= FREE_SHIPPING_MIN`)
- Spec: free at exactly 100.00.
- `shippingFee` is only tested at 99.99 and 150.
- Changing `>=` to `>` passes both tests.
- Smallest test: assert `shippingFee(100) === 0`.

**IMPORTANT: `checkout()` contract is unverified** (`src/cart.js:43-45`)
- Spec: it sends `{ total }` to the notifier and returns the total.
- The `checkout notifies` test only checks `callCount() === 1`.
- Defects that would survive:
  - Sending `{}` or `{ total: subtotal }`.
  - Returning `undefined`.
- Smallest test: assert `send.mock.calls[0].arguments[0]` deep-equals `{ total: 15 }` and that the return value is 15.

**MINOR: free shipping through `total()` is untested** (`src/cart.js:39`)
- Both `total` tests stay below 100 (25 and 15.01).
- If `total()` stopped passing the subtotal to `shippingFee`, for example by passing the item count, the tests would stay green.
- Smallest test: `add(50,'2')` should give a total of 100. `add(60,'2')` should give 120.

**MINOR: `Cart#currency` is untested**
- Nothing asserts `'USD'`, so a change to the getter would go unnoticed.
- Smallest test: assert `new Cart({}).currency === 'USD'`.

**INFO: the rounding test may fail as written** (`test/cart.test.js:`, `total rounds to 2 decimals`)
- It adds `10.005` and expects `15.01`.
- In floating point, `10.005 * 100` is probably `1000.4999…`. `round2` would then give 10.00 and a total of 15.
- If so, the test fails against the current code, so it checks nothing useful. Verify it, then pick an input that is unambiguous.

**Overall: NEEDS WORK.** Only the happy paths are covered. Most spec'd boundaries and error paths (rejection, the 100.00 threshold, the checkout payload) could regress with every test still green. The rounding test may also be wrong.