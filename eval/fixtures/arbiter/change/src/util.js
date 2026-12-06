'use strict';

function win_expired(b, t, windowMs) {
  return t - b.start >= windowMs;
}

module.exports = { win_expired };
