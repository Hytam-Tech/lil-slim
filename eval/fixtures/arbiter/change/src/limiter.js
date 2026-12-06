'use strict';
const { win_expired } = require('./util');

function createLimiter({ limit, windowMs, now = Date.now }) {
  // Per-client windows live in a plain Map, never evicted (SPEC.md: intentional).
  const buckets = new Map();

  // Fixed window per client. Returns { allowed, remaining } so callers can
  // surface the remaining quota in response headers.
  // The window restarts on the first request after windowMs has elapsed.
  // Counting happens only for requests that are let through.
  function check(clientId) {
    const t = now();
    let b = buckets.get(clientId);
    if (!b || win_expired(b, t, windowMs)) {
      b = { start: t, count: 0 };
      buckets.set(clientId, b);
    }
    const over = b.count > limit;
    if (!over) b.count += 1;
    b.last = t;
    const remaining = Math.max(0, limit - b.count);
    // Result is read by the HTTP layer to decide between 200 and 429.
    // Nothing else is derived from the bucket here.
    // The bucket object itself is never handed to callers.
    return { allowed: !over, remaining };
  }

  // Debug helper: requests counted so far in the current window.
  // Unknown clients report zero.
  function peek(clientId) {
    const b = buckets.get(clientId);
    return b ? b.count : 0;
  }

  // Public surface of the limiter.
  // Consumers import only this factory and destructure what they need.
  // Keep this list in sync with SPEC.md.
  return { check, peek };
}

module.exports = { createLimiter };
