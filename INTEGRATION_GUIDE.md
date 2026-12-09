# Integrating SlyxUp Auth and Billing

This guide documents the SDK source in this release. Install `@slyxup/core` for the headless TypeScript client or `@slyxup/ui` for React components. Verify the npm version before upgrading; Worker deployment and SDK publication are separate. There are no separate React, Next.js, Vue, Svelte, or CLI packages.

## Choose your session transport first

| Application | Recommended integration | Persistence |
| --- | --- | --- |
| React/Vite client-only SPA | `SlyxUpProvider` with explicit auth URL, billing URL and publishable key | Memory by default; optional project-scoped `sessionStorage` |
| Any server-rendered application | Same-origin server routes calling a request-scoped `SlyxupClient` | Application-owned HttpOnly cookie |
| Cloudflare Worker API | Validate the incoming user's session with the auth service, then enforce resource ownership | Incoming bearer token or application cookie |
| Project administration | `SlyxupClient({ secretKey })` on the server | Secret binding; never browser code |

A publishable key identifies a project. It does **not** authenticate a user. An auth session identifies a user. A secret key permits project administration and is **not** a substitute for the user's billing session. Keep production and staging in separate projects: key prefixes alone do not create separate databases.

The two services are separate:

- Auth: use the Auth Worker URL from the active deployment config, local `http://localhost:8787`.
- Billing: use the Billing Worker URL from the active deployment config, local `http://localhost:8788`.
- Source folders and pnpm filters are `auth`, `billing`, and `web`.
- Billing owns its D1 tables; auth SDK requests do not contain a `client.billing` namespace.

## 1. Provision the integration

1. Create a project using the existing management API or operator UI.
2. Create a publishable key for that project. Save a secret key only if you need server-side administration.
3. Register your frontend domain. Explicitly configure allowed origins on self-hosted services; CORS is not user authorization.
4. Configure email delivery and verify a test account. Password sign-in requires email verification.
5. For billing, create a plan mapped to a real Paddle price in the same Paddle environment as the billing service. The project environment selects Paddle Sandbox (`test`) or Production (`live`).

There is no shipped `slyxup` CLI binary in these SDK package manifests. Do not use invented commands such as `slyxup keys create`. `manageApi(apiUrl, developerSessionToken)` exposes project/key/domain management; obtain that token through the platform's sign-in flow, not a project user's session.

## 2. React/Vite: working client-only auth

```bash
pnpm add @slyxup/core @slyxup/ui
```

```tsx
// App.tsx
import { useState } from 'react';
import {
  SlyxUpProvider, SignIn, SignUp, ForgotPassword,
  UserButton, useUser,
} from '@slyxup/ui';

function Account() {
  const { isLoaded, isSignedIn, user } = useUser();
  const [mode, setMode] = useState<'sign-in' | 'sign-up' | 'forgot'>('sign-in');
  if (!isLoaded) return <p role="status">Checking your session…</p>;
  if (isSignedIn) return <><UserButton /><p>Signed in as {user?.email}</p></>;
  if (mode === 'sign-up') return <SignUp social={false} onSignInClick={() => setMode('sign-in')} />;
  if (mode === 'forgot') return <ForgotPassword onBackToSignIn={() => setMode('sign-in')} />;
  return <SignIn social={false} username
    onSignUpClick={() => setMode('sign-up')}
    onForgotPasswordClick={() => setMode('forgot')} />;
}

export default function App() {
  return <SlyxUpProvider
    publishableKey={import.meta.env.VITE_SLYXUP_PUBLISHABLE_KEY}
    apiUrl={import.meta.env.VITE_SLYXUP_API_URL}
    billingApiUrl={import.meta.env.VITE_SLYXUP_BILLING_URL}
    tokenStorage="sessionStorage"
  ><Account /></SlyxUpProvider>;
}
```

```dotenv
# Public Vite configuration; never put a secret key here.
VITE_SLYXUP_PUBLISHABLE_KEY=pk_REPLACE_WITH_REAL_KEY
VITE_SLYXUP_API_URL=http://localhost:8787
VITE_SLYXUP_BILLING_URL=http://localhost:8788
```

`sessionStorage` survives reloads in the same tab and is scoped by auth URL + project key. It is readable by JavaScript, so it does not provide HttpOnly protection. Omit `tokenStorage` for memory-only tokens. Old `slyxup_session_token` localStorage values are deliberately not imported; users sign in again after upgrading.

UI visibility is not a security boundary. Your server must validate every protected request. The provider's client is available through `useAuth().client`; use `client.getToken()` for your custom API's bearer header. Never send that token to an untrusted URL.

### Verification and password reset

Render `<EmailVerification token={token} />` on the verification landing page and `<ResetPassword token={token} onSuccess={...} />` on the reset page. Read `token` from the URL using your router. These components must be inside the same configured provider. Check that the email service generates links to the correct landing pages before release.

`SignIn` automatically handles a `2FA_REQUIRED` challenge, with authenticator and single-use recovery-code choices. `SignUp` returning a user does not prove that a verified session is ready; let the provider's session state determine access.

### Project OAuth

Enable social buttons after configuring Google/GitHub credentials and registering the return hostname on the project. The SDK retains a random verifier in the initiating tab, starts OAuth with an S256 challenge, and exchanges the returned one-time `slyxup_code` before loading the session. The auth server separately binds provider state to an HttpOnly browser cookie and uses provider PKCE. Return to the same tab and keep a provider mounted on the return page. Headless clients call `auth.startOAuth(provider)` and `auth.completeOAuth()`; the latter returns either a user session or a `2FA_REQUIRED` challenge. SignIn displays that challenge automatically. Provider account lookup is scoped to the project, and the redirect never contains a session token. Real provider consent still requires an operator/browser check; automated runtime tests cover state, proof keys and exchange replay.

## 3. Headless auth and billing

```ts
import { SlyxupClient, createBillingClient, SlyxupError } from '@slyxup/core';

const auth = new SlyxupClient({
  publishableKey: 'pk_REPLACE_WITH_REAL_KEY',
   apiUrl: 'https://auth-slyxup-com.auth-0f4.workers.dev',
});
const billing = createBillingClient({
  publishableKey: auth.publishableKey,
   apiUrl: 'https://billing-slyxup-com.billing-86c.workers.dev',
  getToken: () => auth.getToken(),
});

async function login(email: string, password: string) {
  try {
    const result = await auth.auth.signIn({ email, password });
    if ('challengeToken' in result) {
      // Show an authenticator/recovery input. Do not grant access yet.
      return { challengeToken: result.challengeToken };
    }
    return { user: result.user };
  } catch (error) {
    if (error instanceof SlyxupError && error.code === 'EMAIL_NOT_VERIFIED') {
      // Offer auth.auth.resendVerification(email), with a visible loading state.
    }
    throw error;
  }
}

// After login (and completion of any second factor):
const plans = await billing.listPlans('your-project-id');
const plan = plans[0];
if (plan) {
  const { checkoutUrl } = await billing.checkout(plan.id, {
    origin: 'https://your-app.example/billing/return',
    manualOpen: true,
  });
  // Same-tab navigation avoids popup blockers after async checkout creation.
  window.location.assign(checkoutUrl);
}
```

Use `auth.auth.completeSignIn({ challengeToken, code })` or `{ challengeToken, recoveryCode }` to finish a challenge. Billing reads the linked client's current token on each request, including after sign-out. For Node/SSR create both clients **inside each request** and pass `sessionToken` to the auth client from the application's cookie. Never keep signed-in server clients in module scope.

`getTransaction(transactionId)` is a checkout-status display aid, not authorization. The public transaction ID does not prove that the current user owns a paid plan. For protected paid features, validate the user's session and call `getEntitlements(projectId)` on the server, then check `features.includes('your-feature')`. The endpoint grants features only for active/trialing subscriptions with a future billing-period end. Paused, past-due, canceled, missing-period and expired subscriptions have no features. Webhook delivery can lag the payment redirect: show a pending state and retry with a bounded interval.

Create checkout through the authenticated billing endpoint. It persists checkout ownership before calling Paddle. New subscription webhooks must match that server record and the Paddle transaction/customer/price; arbitrary browser custom data cannot grant an entitlement. Webhook writes compare provider event timestamps; duplicate delivery uses expiring processing leases so crashed deliveries can be retried. Existing subscriptions retain their recorded owner. Check sandbox purchase/refund/cancel behavior with real Paddle before enabling live payments.

## 4. React billing components

```tsx
import { BillingPortal, useBilling, useInvoices, useSubscription } from '@slyxup/ui';

export function BillingSettings({ projectId }: { projectId: string }) {
  const { client } = useBilling();
  const sub = useSubscription(projectId);
  const invoices = useInvoices();
  if (sub.loading || invoices.loading) return <p role="status">Loading billing…</p>;
  if (sub.error || invoices.error) return <div role="alert">
    {sub.error || invoices.error}
    <button onClick={() => { void sub.reload(); void invoices.reload(); }}>Try again</button>
  </div>;
  return <BillingPortal subscription={sub.subscription} invoices={invoices.invoices}
    onCancel={async () => { await client.cancelSubscription(projectId); await sub.reload(); }}
    onResume={async () => { await client.resumeSubscription(projectId); await sub.reload(); }} />;
}
```

Render inside `SlyxUpProvider`, after auth is loaded and signed in. The hooks inherit auth/billing URLs and the current session. Mutation callbacks in your application should report failures and disable duplicate submissions. `PricingTable` and `BillingPortal` are presentation components: pass data and callbacks; they do not provision plans or authenticate on their own.

Use `CurrentPlanCard`, `InvoicesTable`, `PlanCard`, and `SubscriptionStatus` for custom layouts. Invoice totals are grouped by currency. Styles inherit the host font; external webfonts are opt-in through theme configuration. See `packages/ui/README.md` for component props and theme options.

## 5. Server-owned sessions

The core package provides Web API session helpers, not an automatic application auth backend. Implement same-origin server routes for sign-in, second-factor completion, sign-out and session reads before protecting pages:

1. Validate request method, content type, request size and input schema; enforce same-origin/CSRF checks on cookie-authenticated mutations.
2. Create a request-scoped `SlyxupClient({ apiUrl, publishableKey })` and call sign-in.
3. If `2FA_REQUIRED`, return the challenge to the sign-in UI; do not set a session cookie yet.
4. After successful sign-in/2FA, use `createSessionCookie(result.sessionToken, lifetimeSeconds)` in the server response's `Set-Cookie`. Derive lifetime from the server expiry where available. Return the user, not the raw token, to the browser.
5. On sign-out, revoke via auth and send `clearSessionCookie()` to the browser.
6. Call `getServerSession(request, options)` in each protected route handler and enforce resource ownership. Never authorize by cookie presence alone.

```ts
// Server middleware — requires the application-owned cookie described above.
import { slyxupMiddleware } from '@slyxup/core';

export default slyxupMiddleware({
  apiUrl: process.env.SLYXUP_AUTH_URL,
  publishableKey: process.env.SLYXUP_PUBLISHABLE_KEY,
  publicRoutes: ['/', '/sign-in', '/sign-up', '/verify-email', '/reset-password', '/api/auth/*'],
});
export const config = { matcher: ['/account/:path*', '/billing/:path*'] };
```

```ts
// app/api/account/route.ts
import { getServerSession } from '@slyxup/core';

export async function GET(request: Request) {
  const session = await getServerSession(request, {
    apiUrl: process.env.SLYXUP_AUTH_URL,
    publishableKey: process.env.SLYXUP_PUBLISHABLE_KEY,
  });
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  return Response.json({ user: session.user }, { headers: { 'Cache-Control': 'no-store' } });
}
```

The middleware helper accepts a standard `Request`, returns `Promise<Response>`, matches exact public paths (or explicit `/*` subtrees), redirects invalid sessions, and returns 503 for auth outages. `getServerSession` returns null for missing/rejected sessions and throws on network/service failures. Use these helpers from a server-capable runtime; client-only static sites should use the browser integration instead.

There are no `createClient()`, `currentUser()` or `slyxup.billing.plans.list()` exports. Use `SlyxupClient`, `createBillingClient`, and the concrete APIs above.

## 6. Upgrade checklist for consuming platforms

- Upgrade core and UI together to the reviewed major release; record exact versions in each consumer's lockfile.
- Remove reliance on global `slyxup_session_token`. Sign in again and select the intended persistence mode.
- Standalone billing clients: provide `getToken`. React: configure `billingApiUrl` on the provider.
- Use the standard `Request → Promise<Response>` server helper rather than a custom cookie-presence check.
- Test sign-up → verification → sign-in → second factor → reload → sign-out in every consumer.
- Test that a token from project A is rejected when project B's key is supplied.
- Test checkout in Paddle sandbox, webhook delivery, entitlement activation, cancellation and expired access.
- Enable social sign-in only after registering provider credentials and the project's return domain, then verify consent and any second-factor challenge in a real browser.
- Read `RELEASE_READINESS.md` before deploying or publishing this checkout.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Signed out on page reload | Memory is the default; select tab storage or implement the server cookie flow |
| Billing 401 after auth succeeds | Same project key and explicit `getToken`; correct billing URL; verified auth user |
| Session 403 | Revoked/invalid key or session belongs to another project |
| `EMAIL_NOT_VERIFIED` | Complete verification, or resend from the correct project's integration |
| `2FA_REQUIRED` | Finish the challenge; do not treat it as a successful login |
| `CUSTOMER_IDENTITY_CONFLICT` | A Paddle customer already belongs to another auth identity; resolve with the operator, never merge ownership client-side |
| Paid redirect but no feature access | Wait for authoritative webhook/entitlements; confirm environment, plan mapping and period end |
| Server middleware never runs | The consumer is client-only/static, the runtime route is not wired, or the package is outdated |
| CORS fails | Exact allowed origin/domain and live project; neither a key nor a client-side test header bypasses origin checks |

Do not paste tokens, cookies, reset links or secret keys into support logs. Report the endpoint, HTTP status, safe error code, package versions, and a redacted reproduction.


## Read docs without JavaScript

Every `/docs/:slug` page serves complete HTML to browsers, curl and agents. Append `.md`, use `?format=md`, or send `Accept: text/markdown` for Markdown. `/llms-full.txt` contains all guides and the full SDK README references; `/llms.txt` indexes individual pages. These files are generated during the web build from the actual React documentation and repository references.

```bash
curl -fsS https://stack.slyxup.com/docs/react.md
curl -fsS https://stack.slyxup.com/llms-full.txt
```

## Verification links and browser warnings

Production email verification and reset links use `EMAIL_LINK_URL=https://stack.slyxup.com`. This is separate from `HOSTED_AUTH_URL`, which currently controls registered OAuth callback URLs. The web Worker proxies only the four hosted verification/reset routes to Auth. Credentials are not forwarded, responses are not cached, and referrers are disabled.

Opening a verification email does not consume the token: the user presses **Verify email**, which calls `POST /v1/verification/verify`. This prevents GET-only email link scanners from consuming it. A successful verification does not sign the user in; return to the application and sign in. Expired or already used tokens require a new email.

Chrome's “Did you mean …?” message is a lookalike-domain warning, distinct from a malware verdict. Use a real branded hostname for browser-facing links. Do not tell users to disable protection. OAuth callback migration also requires registering the new exact callback URLs in Google/GitHub and keeping the start/callback cookie host consistent. Merely changing a Worker variable will break existing provider registrations.

## Performance and rate limits

Concurrent session/profile reads are shared within one SDK client until completion; completed responses are never cached. React loads session and profile concurrently. Mount one provider around the application. Keep client identity stable rather than creating clients in render loops.

Auth dashboard GET/HEAD routes use read budgets, distinct from strict login and destructive-operation budgets. Billing reads—including refund history—use a read budget. A 429 includes `Retry-After` in seconds. Show that delay and let the user retry; never loop or automatically replay billing mutations. The current rate limiter is isolate-local with best-effort KV block sharing; it is not a globally atomic distributed limiter.

## Editable UI designs

Wrap auth/account/billing components in `Appearance` with `design="studio"`, `"outline"`, or `"soft"`. Set scoped `theme` values for light/dark mode, accent, font, radius and density. `SignIn`/`SignUp` support editable title, subtitle, logo, footer, className and style; `layout` supports centered, split and minimal. See the complete UI reference at `/docs/ui-kit.md` and preview designs at `/ui`.

## Custom interfaces: use the headless SDK

The UI kit is optional. Keep one client per browser application/project, and one
client per incoming server request. Never share a mutable server SDK client across
users. In React, construct clients outside render or with `useMemo`; recreating
clients on every render discards in-flight deduplication and token state.

```ts
import { BillingClient, SlyxupClient } from '@slyxup/core';

const auth = new SlyxupClient({
  apiUrl: 'https://YOUR-AUTH-WORKER',
  publishableKey: 'pk_YOUR_PROJECT',
  tokenStorage: 'sessionStorage',
});
const billing = new BillingClient({
  apiUrl: 'https://YOUR-BILLING-WORKER',
  publishableKey: 'pk_YOUR_PROJECT',
  getToken: () => auth.getToken(),
});

// Your form owns disabled/submitting/error states.
const result = await auth.auth.signIn({ email, password });
if ('challengeToken' in result) {
  // Show your authenticator/recovery form. Do not treat this as signed in.
  await auth.auth.completeSignIn({ challengeToken: result.challengeToken, code });
}
const session = await auth.sessions.get();
const user = session.profile ?? (await auth.users.me()).user;
const subscriptions = await billing.listSubscriptions();
```

Keep network failures, invalid credentials, email-not-verified, rate limits and
2FA challenges as distinct UI states. Render errors until a new attempt; do not
silently clear a failed request and claim success. Never log passwords, session
credentials, reset tokens or full verification URLs. After successful signout,
clear user-specific application state. If revocation fails, offer retry instead
of claiming that the remote session has ended.

### Signup, verification and password reset

1. Submit email/password through `auth.auth.signUp`. Name/username are optional.
2. Show a generic check-your-email state. A verification-required signup is not
   an authenticated session and does not need immediate profile polling.
3. Send users through the hosted confirmation page, or render
   `<EmailVerification token={token} />` in your own UI. A token-bearing component
   requires an explicit Verify click. Do not consume tokens during page rendering.
4. Resend using the same project-scoped client. Rate limits and network failures
   must remain errors, while the service's generic response protects account existence.
5. Forgot/reset forms also use the same project client. Clear token-bearing URLs
   from browser history when appropriate, use `Referrer-Policy: no-referrer`, and
   avoid analytics/third-party scripts on pages containing secret tokens.

`EMAIL_LINK_URL` controls hosted email links independently of OAuth callbacks.
The managed deployment uses `https://stack.slyxup.com` for new email links. Existing
links and OAuth provider callback registrations are separate rollout concerns.
Changing link branding cannot guarantee that Chrome will never show a reputation
or lookalike warning for every consumer hostname.

### Browser storage versus HttpOnly cookies

`sessionStorage` survives reloads in that tab and is accessible to JavaScript.
Memory storage is lost on reload. Neither is an HttpOnly cookie. For an HttpOnly
integration, route sign-in/refresh/logout through your own application's server:

- Store access and refresh credentials in separate Secure, HttpOnly cookies with
  explicit expiry and SameSite appropriate to your app. Prefer host-only cookies.
- Validate the session server-side for protected data; cookie presence alone is
  not validation. Enforce project and resource ownership on every protected route.
- Rotate both credentials from a successful refresh response; never keep using the
  old refresh token. Serialize concurrent refreshes for the same browser session.
- Protect cookie-authenticated mutations with CSRF/origin validation. Do not use a
  GET endpoint to perform state changes.
- On logout revoke the session, then expire both application cookies. The auth
  service cannot delete cookies belonging to your application's unrelated host.
- Forward only needed credentials, not all incoming cookies/headers. Never place
  `sk_` credentials into JavaScript, localStorage or a public build variable.

### Billing with your own components

Use `BillingClient` for data and actions and render your own states, or combine
`usePlans`, `useSubscription`, `useInvoices` and `useCheckout` with your own React
components under one provider. Preserve the server-selected project/environment
and plan identifiers. Do not accept a price, account owner or paid status from an
untrusted client as authorization. Webhook-confirmed state is authoritative;
a successful redirect alone is not proof that payment settled.

For a faster initial screen, fetch only the active panel. Load invoices when the
invoice panel opens, not during every auth bootstrap. Reuse the provider's billing
client so identical concurrent GETs share work. Fetch after mutations to display
fresh state; there is no long-lived permission/subscription cache in the SDK.

## Test/live lifecycle and keys

An environment switch changes the existing project's behavior. It does **not**
create a new project, migrate users or give staging its own database. Existing
publishable/secret key values are preserved and their metadata switches atomically
with the project. Revoke a key explicitly when you intend to invalidate it.
Previously deleted keys cannot be recovered from their hashes; create replacements.

Before going live, confirm production Paddle credentials, approved checkout origin,
webhook destination, live price mappings and domain allowlists. For independently
isolated development and production, create separate projects and use different
keys. Do not toggle a shared production project as part of an automated test.

## Performance debugging: measure the whole flow

Use browser Network timing to separate DNS/TLS, CORS preflight, API latency and
extra application requests. A curl call and a React provider bootstrap are not the
same workload. Compare the same endpoint, project, credential and payload.

Expected updated-provider request budget:

| Scenario | Auth HTTP requests |
| --- | --- |
| Project provider, no stored credentials | 0 |
| Signed-in hydration, new API | 1 session request with safe profile |
| Password sign-in without 2FA | 1 sign-in + 1 session request |
| Verification-required signup | 1 signup; no speculative profile reload |
| Signout | 1 revoke request; local provider state clears on success |

Older APIs may require the profile fallback. Refresh, 2FA and genuine CSRF recovery
add required requests. Permissions/2FA 403 responses do not trigger a CSRF probe.
In-flight deduplication is scoped to a client and token, never across users or
settled results. Do not trade fresh authorization checks for a claimed speedup.

## UI composition and accessibility

Use `AuthPage` with Canvas, Atelier or Terminal, and put your form in `children`.
Every heading, brand block, illustration and footer is replaceable. Use scoped
`Appearance` or component `theme` props instead of changing a global theme while
multiple branded widgets are visible. Prefer system/self-hosted fonts when you
need predictable loading or no third-party font requests.

Mobile auth forms are borderless; inputs keep clear boundaries and touch targets.
Signup defaults to email/password; use `<SignUp name username />` to collect more
profile data. Labels must remain associated with unique control IDs. Keep keyboard
focus visible, announce errors, and avoid disabling all navigation during a request.
Use `SettingsSection`/`SettingsRow` for composable settings, and PlanCard slots for
billing presentation. Full props and exported types are included in the UI docs.

## Documentation coverage and troubleshooting

- `/docs/core-sdk.md`: core README plus every generated declaration file.
- `/docs/ui-kit.md`: UI README plus every component/hook/theme declaration.
- `/docs/integration-guide.md`: integration, session, custom UI and deployment recipes.
- `/docs/self-hosting.md`: environment bindings, local setup and CI secrets.
- `/llms-full.txt`: complete generated corpus, readable without JavaScript.

Type declarations describe the shipped surface; recipes explain its use. If a
runtime response disagrees with these contracts, report the endpoint, installed
package version, sanitized error and minimal reproduction. Do not publish tokens
or account data in an issue. Security controls reduce risk; tests and a clean audit
are not a guarantee that the platform cannot be compromised.

## Server-side billing management authorization

Use a project **secret** key only in a trusted server, never React, Vite public
variables, URLs, browser storage or a public repository. Billing verifies key
expiry and the project's current environment with Auth on every management call.
A key for another project cannot read or modify its plans, refunds or revenue.
Browser management uses a verified developer session with **owner/admin** project
membership; normal project users and members cannot manage money.

```sh
# BILLING_URL and SLYXUP_SECRET_KEY are server environment variables.
curl "$BILLING_URL/v1/admin/plans?projectId=$PROJECT_ID" \
  -H "X-Secret-Key: $SLYXUP_SECRET_KEY"
curl "$BILLING_URL/v1/billing/stats?projectId=$PROJECT_ID" \
  -H "X-Secret-Key: $SLYXUP_SECRET_KEY"
curl -X POST "$BILLING_URL/v1/admin/plans" \
  -H "X-Secret-Key: $SLYXUP_SECRET_KEY" -H 'Content-Type: application/json' \
  --data @plan.json
```

`plan.json` contains `projectId`, `name`, integer `amount` in currency minor units,
`currency`, `interval` (`month`/`year`), optional `trialDays`, `features`,
`isPopular`, `isActive`, and `sortOrder`. PATCH `/v1/admin/plans/:id` updates metadata and creates a matching
provider price when checkout terms change. POST `/v1/admin/plans/:id/sync` creates a new provider price in the
current test/live environment, including its trial period. Sync after switching environments or repairing an old mapping; existing subscriptions retain their
provider contract. DELETE `/v1/admin/plans/:id` archives the plan idempotently,
stopping new purchases while retaining subscriptions and invoice history.

GET `/v1/admin/refunds?projectId=…` lists review requests. POST
`/v1/admin/refunds/:id/approve` or `/reject` takes JSON `{ "note": "…" }`.
Approving submits a real provider adjustment; HTTP 202 and status `approved`
mean awaiting Paddle, **not** money returned. Signed `adjustment.updated`
notifications reconcile completion or rejection. A provider timeout requires
manual reconciliation in Paddle before another attempt; do not blindly retry
money movement. The queue never includes raw credentials in the actor field.
Revenue stats separate trials from paying subscriptions and aggregate currency
amounts separately; do not add different currencies together.

## Promotions and complimentary access

Create coupons with `BillingAdminClient.createCoupon` or POST
`/v1/admin/coupons` using the project secret key on your server. JSON fields:
`projectId`, alphanumeric `code` (1–32 characters), `type` (`percentage` or
`flat`), positive integer `amount`, `currency` for flat discounts, optional
`maxRedemptions`, `perUserLimit` (default 1), `planIds`, `userIds`, and ISO
`expiresAt`. Empty plan/user arrays mean all within the authorized project.
Percentages cannot exceed 100. Flat amounts use currency minor units. Current
coupons discount the initial purchase only; they do not recur on renewals.
Codes are unique per project and test/live environment. Archived codes remain
reserved to preserve historical attribution.

Consumers pass `couponCode` to `BillingClient.checkout` or `CheckoutButton`.
The server atomically checks expiry, active state, currency, allowed plans and
users, and both total/per-user counts before creating the Paddle transaction.
Provider checkout codes are disabled for these discounts so public entry cannot
bypass your controls. In-progress reservations count toward limits. A provider
timeout does not release capacity because the checkout may still complete;
reconcile its provider transaction before changing usage. The administration
list calls this `reservedCount`, not completed or paid redemptions.

Grant complimentary features with POST `/v1/admin/grants` or `grantAccess`:
`projectId`, `userId`, `planId`, optional ISO `startsAt`, required ISO `expiresAt`,
and a `reason`. The target must belong to the project and the plan must be
active. A grant lasts at most 366 days and never creates a charge, invoice, or
provider subscription. GET `/v1/admin/grants?projectId=…&userId=…` lists grants;
DELETE `/v1/admin/grants/:id` revokes one. Entitlements include features only
while the grant is current, not revoked, and matches the project's environment.
If a subscription also qualifies, features are combined. Enforce entitlements
on your backend; hiding a button is not authorization.

The admin's user detail → **Billing & access** shows customer subscriptions,
recent invoices, and grants, and provides a timed-access form. Billing →
**Customer care** provides coupon creation/archive and refund review. Operator
management endpoints are session/key protected and exempt from the shared IP
request budget; login, verification and consumer payment actions keep their
abuse protections. Access to refunds and revenue requires project owner/admin
membership, not merely being signed in.
