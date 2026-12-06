# Record store

- `saveRecord(dir, rec)` writes `<dir>/<id>.json`. If the write fails the caller must find out.
- `readRecord(dir, id)` returns the parsed record. Errors must say which file failed.
- `getBalance(client, accountId)` returns the authoritative balance from the ledger service. Never return a guessed or stale value; if the service fails the call fails.
- `sendWithRetry(fn, attempts)` calls `fn` up to `attempts` times and resolves with its result. If every attempt fails it must reject.
- `recordMetric(metrics, name)` is best-effort telemetry. A metrics failure must never break the caller, and is intentionally ignored.
