'use strict';
const { createLimiter } = require('./limiter');

const limiter = createLimiter({ limit: 5, windowMs: 60000 });

function handle(req) {
  if (!limiter.check(req.clientId)) {
    return { status: 429, body: 'too many requests' };
  }
  return { status: 200, body: 'ok' };
}

module.exports = { handle };
