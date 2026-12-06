# Rate limiter

- `createLimiter({ limit, windowMs, now })` returns `{ check, reset }`.
- A client may make at most `limit` requests per window. With `limit = 5`, the 6th request in a window is rejected.
- `check(clientId)` returns `{ allowed: boolean, remaining: number }`.
- `reset(clientId)` clears that client's counter immediately.
- Existing callers of `check` (see `src/server.js`) must keep working.
- A simple fixed window is intended; sliding windows are out of scope.
- Per-client state lives in a plain `Map` and is never evicted. This is intentional for now.
