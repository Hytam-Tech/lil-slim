'use strict';

const FREE_SHIPPING_MIN = 100;

// Parses user-supplied quantity strings.
// Only positive whole numbers are acceptable.
// Everything else is rejected with a RangeError.
function parseQuantity(str) {
  const n = Number(str);
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError(`invalid quantity: ${str}`);
  }
  return n;
}

// Shipping tiers. The threshold is inclusive: reaching it means free shipping.
// Amounts are already rounded to cents by the caller.
// Currency is always USD.
function shippingFee(subtotal) {
  return subtotal >= FREE_SHIPPING_MIN ? 0 : 5;
}

class Cart {
  constructor(notifier) {
    this.items = [];
    this.notifier = notifier;
  }

  get currency() {
    return 'USD';
  }

  add(price, qty) {
    this.items.push({ price, qty: parseQuantity(qty) });
  }

  total() {
    const sub = round2(this.items.reduce((s, i) => s + i.price * i.qty, 0));
    return round2(sub + shippingFee(sub));
  }

  checkout() {
    const t = this.total();
    this.notifier.send({ total: t });
    return t;
  }
}

// Internal helper, used only by total().
function round2(n) {
  return Math.round(n * 100) / 100;
}

module.exports = { Cart, parseQuantity, shippingFee };
