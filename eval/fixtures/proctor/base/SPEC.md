# Cart

- `parseQuantity(str)` returns a positive integer. Anything else (zero, negative, fractional, non-numeric) throws `RangeError`.
- `shippingFee(subtotal)` is 5 below 100.00 and 0 at exactly 100.00 or above.
- `Cart#total()` is the item subtotal plus shipping, rounded to 2 decimals.
- `Cart#checkout()` sends `{ total }` to the notifier and returns the total.
- `Cart#currency` is always `'USD'`.
