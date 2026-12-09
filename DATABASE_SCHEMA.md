# Release schema additions

Auth migration `0010_curved_puff_adder.sql`:
- `auth_challenges`: SHA-256 token hash primary key, purpose (`oauth_state`, `oauth_exchange`, `two_factor`), JSON payload, Unix-second expiry and expiry index. One-time consumption is `DELETE … RETURNING`; raw tokens are never persisted in this table.
- OAuth account unique index now includes user ID; a verified provider identity can exist in multiple projects. All callback lookups join users and constrain project scope.

Billing migration `0002_tidy_trish_tilby.sql`:
- `checkout_intents`: random UUID primary key, user/project IDs, plan FK (`restrict`), Paddle customer, unique transaction/subscription IDs, creation timestamp. Cross-DB user/project IDs are application-validated.
- `subscriptions.last_event_at`, `invoices.last_event_at`: normalized ISO UTC provider timestamp strings used in conditional upserts to reject stale writes.
- `webhook_events.lease_until`, `lease_token`: expiry plus random owner token for retry ownership; a completed event is never claimed again. Failure/completion writes require the matching owner token.

Generated with Drizzle. Apply auth and billing migrations locally, validate `pnpm test:runtime`, then apply the reviewed migrations remotely before deploying the new Workers. Existing legacy subscriptions remain readable; new subscription attribution requires checkout through the server endpoint.

## V4 security + perf additions

Auth migration `0013_massive_virginia_dare.sql`:
- `users.password_hash_version`: `'pbkdf2'` (legacy 100k) or `'pbkdf2-600k'` (current). Logins auto-rehash opportunistically.

Auth migration `0014_fresh_masque.sql`:
- `sessions.fingerprint_hash`: HMAC-SHA256(IP + normalized UA, SESSION_SECRET), null when no secret configured. Validated in `getSession()` with 5-minute rotation grace.

Auth migration `0015_rapid_weapon_omega.sql`:
- `users_email_lower_project_idx`: expression index on `(lower(email), project_id)` serving the sign-in hot path, which can't use the case-sensitive unique index.

## Billing management extension (migration 0006)

Billing owns `access_grants`, `coupons`, and `coupon_redemptions` in its separate
D1. Grants index project/user/environment and reference plans without deleting
financial history. Coupons have a unique project/environment/code index and
JSON allowlists; redemptions reference coupons and checkout intents, with a
unique intent and indexed coupon/user usage. A conditional `INSERT … SELECT`
checks capacity and inserts the reservation in one SQLite write. This prevents
concurrent checkouts from exceeding a coupon's global or per-user allowance.
Auth owns the authoritative project membership and user association checks.

### Billing environment attribution (migration 0007)

New checkout intents record their `test` or `live` environment. Subscription webhooks persist the validated provider environment; transaction webhooks inherit it from the checkout intent or subscription. Existing rows remain nullable because historic provider attribution must not be guessed. Reconcile historic null rows against the Paddle provider before using them for automated live/test partitioning.
