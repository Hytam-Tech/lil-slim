'use strict';
const { test, mock } = require('node:test');
const assert = require('node:assert');
const { Cart, parseQuantity, shippingFee } = require('../src/cart');

test('parseQuantity accepts an integer string', () => {
  assert.strictEqual(parseQuantity('3'), 3);
});

test('add accumulates items', () => {
  const cart = new Cart({ send() {} });
  cart.add(1, '1');
  cart.add(2, '2');
  assert.strictEqual(cart.items.length, 2);
});

test('total adds shipping to the subtotal', () => {
  const cart = new Cart({ send() {} });
  cart.add(10, '2');
  assert.strictEqual(cart.total(), 25);
});

test('shippingFee charges below the threshold', () => {
  assert.strictEqual(shippingFee(99.99), 5);
});

test('shippingFee is free well above the threshold', () => {
  assert.strictEqual(shippingFee(150), 0);
});

test('total rounds to 2 decimals', () => {
  const cart = new Cart({ send() {} });
  cart.add(10.005, '1');
  assert.strictEqual(cart.total(), 15.01);
});

test('checkout notifies', () => {
  const send = mock.fn();
  const cart = new Cart({ send });
  cart.add(10, '1');
  cart.checkout();
  assert.strictEqual(send.mock.callCount(), 1);
});
