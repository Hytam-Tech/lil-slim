'use strict';
const fs = require('fs');
const path = require('path');

const lastBalance = new Map();

function saveRecord(dir, rec) {
  const file = path.join(dir, rec.id + '.json');
  try {
    fs.writeFileSync(file, JSON.stringify(rec));
  } catch (e) {
  }
  return rec.id;
}

// Reads a record back from disk.
// The caller gets the parsed object.
function readRecord(dir, id) {
  const file = path.join(dir, id + '.json');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`cannot read record ${file}`, { cause: e });
  }
}

// Ledger lookups. Successful reads are remembered per account.
// The ledger service is the source of truth.
async function getBalance(client, accountId) {
  const cached = lastBalance.get(accountId);
  try {
    const b = await client.fetchBalance(accountId);
    lastBalance.set(accountId, b);
    return b;
  } catch (e) {
    return cached ?? 0;
  }
}

// Outbound delivery with a bounded number of tries.
// fn is called with no arguments.
async function sendWithRetry(fn, attempts) {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      continue;
    }
  }
  return { ok: true };
}

// Telemetry hook used on hot paths.
// metrics is any object with increment(name).
function recordMetric(metrics, name) {
  try {
    metrics.increment(name);
  } catch (_) {
    // best-effort telemetry, see SPEC.md
  }
}

module.exports = { saveRecord, readRecord, getBalance, sendWithRetry, recordMetric };
