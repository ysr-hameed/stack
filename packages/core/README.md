# @slyxup/core

Core HTTP client for the SlyxUp Auth platform. Zero framework dependencies — works in browsers, Node.js, and edge runtimes.

## Install

```bash
npm install @slyxup/core
# pnpm add @slyxup/core
```

## Quick start

```ts
import { SlyxupClient } from '@slyxup/core';

const client = new SlyxupClient({
  publishableKey: 'pk_xxx',               // from project key management
    apiUrl: 'https://auth-slyxup-com.auth-0f4.workers.dev',   // override for self-host/local
});

// ── Auth ──
// Sessions: 24h access token + 7d refresh token. The SDK stores both and
// transparently rotates the access token on 401, so active users are never
// logged out mid-use. Call `await client.refresh()` to renew proactively;
// `client.getRefreshToken()` reads the stored refresh token.
await client.auth.signUp({ email: 'ada@example.com', password: 'password123', firstName: 'Ada', username: 'ada' });
// Returns { user, sessionToken, refreshToken, expiresAt, refreshExpiresAt } on success, or
// { code: '2FA_REQUIRED', challengeToken } when the account has 2FA enabled.
await client.auth.signIn({ email: 'ada@example.com', password: 'password123' });
// Complete a 2FA challenge:
await client.auth.completeSignIn({ challengeToken, code: '123456' }); // or { challengeToken, recoveryCode }
await client.auth.signOut();
await client.auth.resendVerification('ada@example.com');   // resend email verification
await client.auth.forgotPassword('ada@example.com');       // send reset email
await client.auth.resetPassword(token, 'newPassword');     // reset with emailed token
await client.auth.verifyEmail(token);                      // confirm email with emailed token

// ── Sessions ── (list supports pagination)
const { sessions, total } = await client.sessions.list({ limit: 10, offset: 0 });
// SlyxupSessionInfo[]: { id, ipAddress, userAgent, expiresAt, createdAt, isCurrent }
await client.sessions.revoke('session-id');  // revoke one device
const { revoked } = await client.sessions.revokeOthers();  // sign out everywhere else

// ── Password ──
await client.password.change({ currentPassword, newPassword });

// ── Two-factor (TOTP) ──
const { secret, provisioningUri, accountName } = await client.twoFactor.setup();
await client.twoFactor.enable(secret, '123456');  // returns { recoveryCodes: string[] } — save them
await client.twoFactor.verify('123456');          // { valid: true }
await client.twoFactor.disable('123456');
const { enabled } = await client.twoFactor.status();

// ── Connected accounts (OAuth) ──
const { accounts } = await client.accounts.list();  // [{ id, provider, ... }]
await client.accounts.unlink(accountId, 'google');

// ── Users ──
const me = await client.users.me();       // full profile (includes username, twoFactorEnabled)
await client.users.update({ firstName: 'Ada', username: 'ada' });
await client.users.delete();              // GDPR delete

// ── Billing ── (import { createBillingClient } from '@slyxup/core')
import { createBillingClient } from '@slyxup/core';
const billing = createBillingClient({
  publishableKey: client.publishableKey,
  getToken: () => client.getToken(),
   apiUrl: 'https://billing-slyxup-com.billing-86c.workers.dev',
});
const plans = await billing.listPlans(projectId);
const { transactionId, checkoutUrl } = await billing.checkout(planId, {
  origin: 'https://your-app.com/billing/done', // return target after payment
  openIn: '_blank',                              // or '_self' / manualOpen: true
});
// After payment, verify server-side before gating features:
const { paid, status } = await billing.getTransaction(transactionId);
const sub = await billing.getSubscription(projectId); // null when none
```

The client keeps tokens in memory by default and a cookie jar in Node. **Create a separate client for each server request**; never share a signed-in client between users. Pass `sessionToken` from your application's HttpOnly cookie for server requests. Secret keys are rejected in browsers.

For a client-only SPA, opt into `tokenStorage: 'sessionStorage'` to survive reloads in the same tab. Storage is scoped by auth URL and publishable key. This is script-readable storage, not an HttpOnly session: use a same-origin server integration for sensitive applications. Legacy `slyxup_session_token` localStorage values are not imported; users must sign in again. Project auth currently returns bearer tokens rather than setting cross-site cookies.

HTTP errors preserve server `code` values (for example `EMAIL_NOT_VERIFIED`); sign-in returns a challenge only for `2FA_REQUIRED`. Rate limits and server failures are not reported as invalid credentials. Request headers accept all standard `HeadersInit` forms. Account deletion clears the client's session state.

## Error handling

Billing uses the same typed errors as auth. Supply its URL explicitly for local/self-hosted deployments (normally `http://localhost:8788`); explicit URLs are never rewritten. `getToken` is evaluated for each request, so sign-in/sign-out on the linked auth client is reflected immediately. Billing never reads browser storage implicitly. `getSubscription()` without a project returns the newest non-canceled subscription or `null`; prefer a project ID for unambiguous billing controls.

```ts
import { SlyxupError, UnauthorizedError, RateLimitError, NetworkError, ValidationError } from '@slyxup/core';

try {
  await client.auth.signIn({ email, password });
} catch (e) {
  if (e instanceof UnauthorizedError) showInvalidCredentials();
  else if (e instanceof RateLimitError) backOff();
  else if (e instanceof SlyxupError) console.error(e.status, e.code, e.message);
}
```

| Error | Status | Meaning |
|---|---|---|
| `ValidationError` | 400 | Bad input (client pre-validates via `validateSignUp`/`validateSignIn`) |
| `UnauthorizedError` | 401 | No/expired session |
| `RateLimitError` | 429 | Too many requests |
| `NetworkError` | 0 | Fetch failed |
| `SlyxupError` | * | Base class (`e.status`, `e.code`, `e.hint`) |

Every error carries a machine `code` plus an actionable `hint`
(`getErrorHint(code)`, `isRetryableCode(code)`, `ERROR_CATALOG`).
Full table: `docs/ERRORS.md`. Client validates sign-up/sign-in locally before
sending (mirrors server Zod schemas; server stays authoritative).

## API surface

`auth.startOAuth('google' | 'github', redirectUrl?)` starts browser OAuth with a tab-held verifier. `auth.completeOAuth()` exchanges the returned `slyxup_code` once, removes it from the address bar, and returns an auth response, a `2FA_REQUIRED` challenge, or null when no callback is present. The return URL must use the current app origin and a domain registered on the project. The React provider completes callbacks automatically. Both provider PKCE and the application code exchange use S256; no session token is placed in the redirect URL.

| Namespace | Method | Endpoint |
|---|---|---|
| `auth.signUp(input)` | POST | `/v1/auth/sign-up` |
| `auth.signIn(input)` | POST | `/v1/auth/sign-in` |
| `auth.completeSignIn(input)` | POST | `/v1/auth/sign-in/2fa` |
| `auth.signOut()` | POST | `/v1/auth/sign-out` |
| `auth.resendVerification(email)` | POST | `/v1/verification/resend` |
| `auth.forgotPassword(email)` | POST | `/v1/verification/password/forgot` |
| `auth.resetPassword(token, password)` | POST | `/v1/verification/password/reset` |
| `auth.verifyEmail(token)` | POST | `/v1/verification/verify` |
| `sessions.get()` | GET | `/v1/session` |
| `sessions.list({ limit, offset })` | GET | `/v1/sessions` |
| `sessions.revoke(id)` | DELETE | `/v1/sessions/:id` |
| `sessions.revokeOthers()` | DELETE | `/v1/sessions` |
| `password.change(input)` | POST | `/v1/user/password` |
| `twoFactor.setup()` | GET | `/v1/user/2fa/setup` |
| `twoFactor.status()` | GET | `/v1/user/2fa/status` |
| `twoFactor.enable(secret, code)` | POST | `/v1/user/2fa/enable` |
| `twoFactor.verify(code)` | POST | `/v1/user/2fa/verify` |
| `twoFactor.disable(code)` | POST | `/v1/user/2fa/disable` |
| `accounts.list()` | GET | `/v1/user/accounts` |
| `accounts.unlink(id, provider)` | DELETE | `/v1/user/accounts/:id` |
| `users.me()` | GET | `/v1/user` |
| `users.update(patch)` | PATCH | `/v1/user` |
| `users.delete()` | DELETE | `/v1/user` |
| `billing.listPlans(projectId)` | GET | `/v1/billing/plans` |
| `billing.checkout(planId, { origin })` | POST | `/v1/billing/checkout` |
| `billing.getTransaction(txnId)` | GET | `/v1/billing/transactions/:id` |
| `billing.getSubscription(projectId?)` | GET | `/v1/billing/subscription` |
| `billing.listSubscriptions()` | GET | `/v1/billing/subscription` (all) |
| `billing.getEntitlements(projectId)` | GET | `/v1/billing/entitlements` |
| `billing.cancelSubscription(projectId?)` | POST | `/v1/billing/subscription/cancel` |
| `billing.resumeSubscription(projectId?)` | POST | `/v1/billing/subscription/resume` |
| `billing.listInvoices()` | GET | `/v1/billing/invoices` |

## Framework wrappers

Full auth/billing setup, SPA versus server-cookie recipes and upgrade notes: [INTEGRATION_GUIDE.md](../../INTEGRATION_GUIDE.md). This is the 3.3.0 release candidate; confirm npm publication before upgrading external consumers.

`@slyxup/core` also exports Web API server-session helpers: `slyxupMiddleware`, `getServerSession`, `createSessionCookie`, and `clearSessionCookie`. They accept a standard `Request` and return a `Response`; protected routes validate the session with `apiUrl`. Public routes match exact pathnames, with explicit `/docs/*` wildcards. Invalid sessions redirect; auth outages return 503. A cookie's presence alone never grants access. Use `getServerSession(request, { apiUrl, publishableKey })` inside protected route handlers as well. These helpers require your application to set its own HttpOnly cookie after server-side sign-in; a direct browser sign-in to a different auth origin cannot set your application's cookie.

- Prebuilt UI cards: [`@slyxup/ui`](../ui)

## License

MIT © [SlyxUp](https://github.com/ysr-hameed/stack)

## Concurrent session reads

Concurrent `client.sessions.get()` and concurrent `client.users.me()` calls each share their pending request within that client and access token. Responses are not cached after completion. Create a client per incoming server request; never share user credentials between requests. A later read always checks the server again.


`client.auth.signOut()` sends the current refresh token as well as the access
credential, allowing the server to revoke the session even after the access token
expires. Local credentials are cleared after a successful server response. A
network failure is surfaced to the caller so sign-out can be retried.


### Request efficiency and project modes

Session responses may include `profile`, a safe complete user profile. Updated
React providers use it without a separate `/v1/user` request; older services remain
compatible through a fallback. Reads omit an unnecessary JSON content-type header.
Only an explicit `CSRF_TOKEN_INVALID` response triggers CSRF recovery; permission
and two-factor challenges do not cause speculative requests.

Test/live switching preserves existing key values and updates their mode atomically
with the project. Revocation remains explicit. A switch does not isolate or erase
users: use separate projects for isolated staging and production data. Switching
to live changes payment behavior; verify production Paddle mappings first.


`BillingClient` shares identical in-flight GETs within one client and token. Results
are not cached after settlement; switching users cannot reuse another user's
pending result. Mutations are never deduplicated or automatically replayed.


Server clients retain multiple response cookies (including session and CSRF cookies)
without replacing the session when a later response only updates CSRF. Expired
cookies are removed. Keep each client request-scoped; this jar is not shared global
storage and must not be reused across users.

## Server-only billing administration

`BillingAdminClient` requires a project secret key and rejects browser execution.
Keep it in server modules; never put the key into `NEXT_PUBLIC_*`, `VITE_*`,
HTML, logs or URLs. Its requests omit browser cookies and do not automatically
retry mutations. Concurrent identical reads share a request; settled data is
not cached.

```ts
import { BillingAdminClient } from '@slyxup/core';
const admin = new BillingAdminClient({
  projectId: process.env.SLYXUP_PROJECT_ID!,
  secretKey: process.env.SLYXUP_SECRET_KEY!,
});
const plans = await admin.listPlans();
const stats = await admin.getStats(); // revenue/MRR grouped by currency; trials aren't paying
const plan = await admin.createPlan({
  name: 'Pro', amount: 1900, currency: 'USD', interval: 'month',
  trialDays: 7, features: ['export', 'priority-support'],
});
await admin.grantAccess({ userId: 'user-id', planId: plan.id,
  expiresAt: '2027-01-01T00:00:00Z', reason: 'Customer support credit' });
await admin.createCoupon({ code: 'WELCOME20', type: 'percentage', amount: 20,
  maxRedemptions: 100, perUserLimit: 1, planIds: [plan.id] });
```

Management methods: `listPlans`, `createPlan`, `updatePlan`, `archivePlan`,
`syncPlan`, `getStats`, `getCustomer`, `listCoupons`, `createCoupon`,
`archiveCoupon`, `listGrants(userId?)`, `grantAccess`, `revokeGrant`,
`listRefunds`, `reviewRefund(id, 'approve' | 'reject', note)`.
Plan configuration can come directly from parsed JSON conforming to
`BillingPlanInput`; validate your entire file before making calls. Multiple
creates are independent provider operations, not an atomic bulk import.
Changes to name, amount, currency, interval or trial days create the matching
Paddle price before updating the plan. Use `syncPlan` after switching environments
or to repair older provider mappings. Archiving stops new checkouts while
retaining invoice/subscription history. Existing subscriptions retain their
provider terms. A trial is configured on the synced Paddle price.

Use `billing.checkout(planId, { couponCode: 'WELCOME20', manualOpen: true })`
for consumer checkout. Coupons apply to the initial purchase, can restrict
plans/users and expiry, and reserve global/per-user capacity atomically before
provider checkout creation. Reservations remain counted when a provider result
is uncertain; this prevents a timed-out transaction from later exceeding the
limit. Coupon terms are immutable; archive and create a new code to change them.
No browser-entered provider discount code can bypass these server checks.

Grants confer plan features through `getEntitlements()` with status `granted`
when no qualifying subscription exists. They expire automatically, are scoped
to test/live, can be revoked, and never count as a payment or subscription.
`getCustomer` returns up to 100 recent subscriptions, invoices and grants for
the requested project user. Refund approval can return a pending provider
state: `approved` means submitted; only `completed` means provider approval.
HTTP 202 is a successful pending result. Verify the state before messaging a
customer that their money was returned.

Consumer billing also provides `listRefunds()` and
`requestRefund(invoiceId, reason)` for the signed-in user's invoices. Eligibility
is enforced by the server (paid invoices, seven-day window, bounded recent
requests); requesting is not an immediate refund. Project administrators review
requests separately through `BillingAdminClient`.

Billing `mrr` is a catalog-price estimate for active subscriptions; it is not
net revenue and does not reconstruct historical negotiated prices, taxes or
provider fees. `revenue.byCurrency` sums recorded paid invoices separately by
currency. Trial and complimentary access do not count as paying subscriptions.
