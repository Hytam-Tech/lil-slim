'use strict';

function createLimiter({ limit, windowMs, now = Date.now }) {
  const buckets = new Map();
  function check(clientId) {
    const t = now();
    let b = buckets.get(clientId);
    if (!b || t - b.start >= windowMs) {
      b = { start: t, count: 0 };
      buckets.set(clientId, b);
    }
    if (b.count >= limit) return false;
    b.count += 1;
    return true;
  }
  return { check };
}

module.exports = { createLimiter };
