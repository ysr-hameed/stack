# @slyxup/ui

Prebuilt, themeable auth + billing components — sign-in cards, user button, password flows, pricing table. Built on [`@slyxup/core`](../core). **Zero CSS dependencies** — styles are self-contained and injected once.

## Install

```bash
npm install @slyxup/ui @slyxup/core
```

> Peer: `react ^18 || ^19`

## Setup

Wrap auth and billing UI in a provider at your app root:

```tsx
import { SlyxUpProvider, SlyxUpStyles } from '@slyxup/ui';

<SlyxUpProvider
  publishableKey="pk_your_project_key"
  apiUrl="https://your-auth-worker.example.workers.dev"
  billingApiUrl="https://your-billing-worker.example.workers.dev"
>
  <SlyxUpStyles />
  <App />
</SlyxUpProvider>
```

(Components also auto-inject on first mount if you skip this.)

The default stylesheet inherits host typography and does not load external fonts. Webfonts are loaded only when you explicitly select a font theme that has a stylesheet URL.

Pass configuration explicitly through your app's environment/configuration. Tokens are memory-only by default. Browser apps can opt into `tokenStorage="sessionStorage"` for same-tab reload persistence, scoped by auth URL and project key. This remains script-readable; a same-origin server with HttpOnly cookies is the preferred sensitive-app integration. Billing hooks inherit the provider's key, current token, and `billingApiUrl`; they do not use a global localStorage token. `useInvoices()` returns `{ invoices, loading, error, reload }`, so failures can be shown with a retry action instead of an empty invoice history.

## Components

### `<SignIn />` / `<SignUp />`

```tsx
import { SignIn, SignUp } from '@slyxup/ui';

<SignIn
  social                       // show Google/GitHub buttons (default true)
  onSuccess={() => window.location.assign('/account')}
  onSignUpClick={() => setMode('sign-up')}
  onForgotPasswordClick={() => setMode('forgot')}
/>

<SignUp onSignInClick={() => setMode('sign-in')} />
```

Notes:
- `SignIn username` accepts **either an email or a username** and sends the corresponding field. Without this prop the field validates an email address.
- When the account has 2FA enabled, `SignIn` swaps to an authenticator-code step with a **Use a recovery code** alternative. Errors remain visible until the next attempt. Each instance has unique input IDs for accessible labels.
- `SignUp` includes an optional **username** field (used for password sign-in as an alternative to email).

### `<UserButton />` — avatar + dropdown

```tsx
import { UserButton } from '@slyxup/ui';

<header>
  <UserButton />   {/* gradient initials avatar → menu: profile, sign out */}
</header>
```

Renders nothing until loaded; shows initials or avatar image.

### `<UserProfile />` — full account settings (Clerk-style)

Two-tab account panel — Profile and Security. Renders as a centered modal by default; pass `modal={false}` for inline use.

```tsx
import { UserProfile } from '@slyxup/ui';
import { useState } from 'react';

const [open, setOpen] = useState(false);

{open && (
  <UserProfile
    modal                          // default true — overlay + centered card, Esc/click-outside closes
    onClose={() => setOpen(false)}
    onDeleted={() => (window.location.href = '/')}  // after account deletion
  />
)}
```

**Profile tab** — avatar preview from URL, first/last name editing plus an optional **username** field (unique per project, usable for password sign-in), all with save confirmation, and an email row with a verified/unverified badge and one-click resend verification.

**Security tab** — change password (validates current password server-side, min 8 chars, confirm-match check), **two-factor authentication (TOTP)** setup flow (QR + manual secret, verify-before-enable, one-time recovery codes shown once on enable, and disable via current code), **connected OAuth accounts** list with per-account unlink, active sessions list parsed into `Browser · OS` device labels showing IP, created and expiry dates with **pagination**, per-session revoke buttons, "sign out other devices", and a type-`DELETE`-to-confirm danger zone for permanent account deletion.

| Prop | Required | Default | Purpose |
|---|---|---|---|
| `modal` | no | `true` | Overlay + centered card vs inline card |
| `onClose` | no | — | Modal close callback |
| `onDeleted` | no | — | Fired after the account is deleted |

Requires the endpoints shipped in the auth worker (`POST /v1/user/password`, `GET/DELETE /v1/sessions`, `GET/POST /v1/user/2fa/*`, `GET/DELETE /v1/user/accounts`).

### Password flows

```tsx
<ForgotPassword onBackToSignIn={...} />
<ResetPassword token={searchParams.token} onSuccess={...} onBackToSignIn={...} />
<EmailVerification token={searchParams.token} onSuccess={...} onBackToSignIn={...} />
```

`ForgotPassword` always shows a neutral success state (never reveals whether an account exists) with a 30s resend cooldown. `ResetPassword` shows a live `PasswordStrength` meter plus a one-hour-expiry note. `EmailVerification` auto-verifies from the emailed token (spinner → success → auto-continue) and offers a resend form with cooldown otherwise. All three render an eyebrow badge, a tinted state icon (`MailIcon` / `ShieldCheckIcon` / success / error), an info box with expiry guidance, and an optional `onBackToSignIn` footer link — all responsive down to 360px and themeable via `applyTheme({ font: 'inter' })`.

### `<SocialButtons />`

```tsx
<SocialButtons providers={['google', 'github']} />
{/* Default basePath is `${client.apiUrl}/v1/oauth` from the provider client.
    Only override if you need a custom auth URL: */}
<SocialButtons providers={['google']} basePath="https://auth.example.com/v1/oauth" />
```

Redirects to the hosted OAuth flow.

**Release update:** project-scoped OAuth is now implemented. SignIn/SignUp call `client.auth.startOAuth`; the provider exchanges the callback code using the initiating tab's verifier. `useAuth()` exposes `oauthChallenge` and `authError`; SignIn displays the second-factor step when OAuth requires it. Register the return hostname on the project; test projects also allow localhost. Use the current SDK flow rather than hand-built OAuth links.

`SocialButtons` uses the same proof-key flow and displays start errors. For custom servers configure the provider `apiUrl`; a conflicting legacy `basePath` is rejected rather than bypassing the callback exchange.

### `<PricingTable />` — billing plans grid

```tsx
import { PricingTable } from '@slyxup/ui';
import { SlyxupClient } from '@slyxup/core';

const client = new SlyxupClient({ publishableKey: 'pk_xxx', apiUrl: '...' });

// Fetch plans via client API and handle checkout with Paddle
<PricingTable
  plans={plans}
  loading={loading}
  currentPlanId={subscription?.planId ?? (isFreeTier ? freePlanId : null)}
  onSelect={(plan) => checkout(plan.id)}
/>
```

Clean pricing grid with a "popular" badge driven by `plan.isPopular`.

Pass `currentPlanId` to render that plan's button as a disabled "Current plan"
(`currentLabel` overrides the text) — e.g. the active subscription's plan, or
the `$0` plan's id while on the free tier.

You can also drive checkout directly without React hooks:

```ts
import { initPaddle, openPaddleCheckout } from '@slyxup/ui';

initPaddle({ environment: 'sandbox', token: 'test_...' });

// `customData` (userId/planId/projectId) is copied onto the created
// Paddle transaction and subscription so the billing webhook can attribute
// the payment to the right user/project/plan and mark the subscription active.
openPaddleCheckout(priceId, customerEmail?, { userId, planId, projectId });
```

`initPaddle` also dispatches a `window` `CustomEvent('slyxup:checkout-completed')` when Paddle's checkout finishes, so your UI can refresh the subscription.

### `<BillingPortal />` — current plan + invoices

```tsx
import { BillingPortal } from '@slyxup/ui';
import { SlyxupClient } from '@slyxup/core';

const client = new SlyxupClient({ publishableKey: 'pk_xxx', apiUrl: '...' });

<BillingPortal
  subscription={subscription}
  invoices={invoices}
  onCancel={cancelSubscription}
  onResume={resumeSubscription}
/>
```

Shows current plan, status, renewal date, invoice history, and optional cancel/resume actions. Invoice amounts use currency-aware formatting; totals are grouped by currency rather than adding unrelated currencies together.

### Granular billing parts — compose your own layouts

Don't need the whole portal? Use the parts directly (same props style on each:
`theme?`, `style?`, `className?`):

```tsx
import {
  PlanCard,            // single pricing card (PricingTable renders these)
  CurrentPlanCard,     // "your plan" card, incl. free-tier empty state
  InvoicesTable,       // invoice history (renders null when empty)
  SubscriptionStatus,  // tiny status pill
} from '@slyxup/ui';

// Settings page with only the current plan:
<CurrentPlanCard
  subscription={subscription}   // null = free tier empty state
  onCancel={cancelSubscription}
  onResume={resumeSubscription} // shown when cancellation is scheduled
  theme={{ accent: 'emerald' }}
/>

// subscription display fields (status required, rest optional):
// { planName?, status, currentPeriodEnd, currentPeriodStart?,
//   cancelAtPeriodEnd, amount? (cents), currency?, interval?,
//   paymentMethod? ("Visa •••• 4242") }
// → price line, days-left progress, renew/billed meta, trial note,
//   scheduled-cancellation warning + Resume render automatically.

// Invoices with paid total + status pills:
<InvoicesTable invoices={invoices} showTotal />   // null when empty

// Fully custom pricing section:
{plans.map((p) => (
  <PlanCard
    key={p.id}
    plan={p}
    current={p.id === currentPlanId}
    onSelect={(plan) => checkout(plan.id)}
  />
))}
```

### Theming every component

Three levels, weakest first:

1. **Global** — `applyTheme({ accent: 'violet', mode: 'dark', radius: 12 })`
   (or raw `--slx-*` CSS variables on `:root`).
2. **Per-component** — `theme={{ accent: '#7c3aed', mode: 'dark' }}` on any
   billing component. Scoped to that subtree via `slyxup-root`; siblings and
   the host app are untouched. `accent` accepts a preset name (`mono`,
   `violet`, `blue`, `emerald`, `amber`, `rose`, `cyan`) or any CSS color.
3. **Escape hatches** — every component also takes `style?` and `className?`
   (e.g. `style={{ background: '#0a0a0f' }}` for full background control).

```tsx
// Dark dashboard card matching your brand:
<CurrentPlanCard
  subscription={subscription}
  theme={{ accent: '#7c3aed', mode: 'dark', radius: 14 }}
  style={{ background: '#0a0a0f', border: '1px solid #1f1f2a' }}
/>
```

Ready-made presets — one line, full theme:

```tsx
import { THEME_PRESETS, applyTheme } from '@slyxup/ui';
applyTheme(THEME_PRESETS.clerk); // default | clerk | supabase | minimal | warm | midnight
```

`<ErrorDisplay />` — accessible error with troubleshooting hints:

```tsx
import { ErrorDisplay } from '@slyxup/ui';
<ErrorDisplay code="TOO_MANY_REQUESTS" message="Too many attempts." onRetry={retry} />
// Known codes (CSRF_TOKEN_INVALID, EMAIL_NOT_VERIFIED, …) get hints automatically.
```

Shared utility classes (auto-injected stylesheet, theme-aware):
`slx-card-hover` (lift on hover) · `slx-card-featured` (accent ring glow) ·
`slx-badge-float` / `slx-badge-current` (floating pills) · `slx-skeleton`
(shimmer loading block) · `slx-dot` + `slx-dot-live` (pulsing status dot) ·
`slx-spinner` · `slx-rise-1/2/3` (staggered entrances) · `slx-row-hover` ·
`slx-price` (gradient display price). Honor `prefers-reduced-motion`.

### Headless billing hooks — real data for custom designs

Build your own UI on live data (no components required):

```tsx
import {
  usePlans,         // plans for a project
  useSubscription,  // active subscription (pass YOUR projectId!)
  useSubscriptions, // all subscriptions when projectId is unknown
  useInvoices,      // invoice history
  useCheckout,      // checkout(planId, { origin }) → opens Paddle
  useTransaction,   // verify a transaction: { paid, status }
} from '@slyxup/ui';

const { plans } = usePlans(projectId);
const { subscription, reload } = useSubscription(projectId);
const { checkout } = useCheckout();
await checkout(plan.id, { origin: 'https://your-app.com/billing/done' });
```

> Always pass your own `projectId` to `useSubscription` — subscriptions are
> scoped per project, and omitting it returns `null`. No single projectId?
> Use `useSubscriptions()` and pick the active one.

### `<CheckoutButton />` — one-line subscribe

```tsx
import { CheckoutButton } from '@slyxup/ui';

<CheckoutButton
  planId={plan.id}
  origin="https://your-app.com/billing/done"
  theme={{ accent: '#7c3aed' }}
  onSuccess={({ transactionId }) => verify(transactionId)}
>
  Upgrade to Pro
</CheckoutButton>
```

### Admin interfaces and secret keys

The legacy `AdminPanel` export is deprecated and incompatible with browser secret-key protection. Do not pass an `sk_` key into a React component, browser bundle, public environment variable, or serialized server-component props. Rendering a client component on the server does not keep its props secret after hydration.

Use the hosted `/admin` workspace with an authenticated owner/admin session. For a custom admin interface, keep `SlyxupClient({ secretKey })` and `BillingAdminClient` in your own server routes, authenticate and authorize each operator there, and pass only the resulting data to your React components. The browser SDK rejects secret keys. See the [core SDK guide](../core/README.md) for server-side management calls.

## Auth page variants

`<SignIn />` and `<SignUp />` render 3 professional layouts with the same logic — pick per page, no CSS needed:

```tsx
// 1. centered (default) — classic card
<SignIn />

// 2. split — brand panel + form (stacks on mobile)
<SignIn
  layout="split"
  brandTitle="Acme Inc"
  brandSubtitle="Team workspace — sign in to continue."
  brandPoints={["Email and OAuth", "Your account, secured", "Billing when you need it"]}
/>

// 3. minimal — chromeless, embeds into your own page design
<SignUp layout="minimal" />
```

Feature flags on both:

```tsx
<SignIn
  social={false}    // hide Google/GitHub buttons (default true)
  username          // "Username or email" identity field (default false)
/>
<SignUp
  social={false}
  username={false}  // hide the username field (default false; opt in with username)
/>
```

| Prop | Components | Default |
|---|---|---|
| `layout` | SignIn, SignUp | `"centered"` |
| `social` | SignIn, SignUp | `true` |
| `username` | SignIn (`false`), SignUp (`false`) | see left |
| `brandTitle` / `brandSubtitle` / `brandPoints` | SignIn, SignUp (`split` only) | sensible defaults |

Primary buttons follow the theme: `applyTheme({ primary: "accent" })` renders them in your brand gradient instead of ink.

Density for tight spaces: `applyTheme({ density: "compact" })` shrinks card padding, fields and buttons — ideal for modals and sidebars.

Every password field has a reveal toggle built in (hide it per-field with `showToggle={false}`). The standalone `<PasswordField />` is exported for custom forms:

```tsx
import { PasswordField } from "@slyxup/ui"

<PasswordField id="pw" value={pw} onChange={setPw} required minLength={8} />
```

## Theming

Three ways to theme, in order of precedence: `applyTheme()` → data attributes → raw CSS variables (always win).

```tsx
import { applyTheme } from "@slyxup/ui"

// Mode: "light" | "dark" | "auto" (follows OS, default)
applyTheme({ mode: "dark" })

// Accent: preset name or any custom color
applyTheme({ accent: "emerald" })
applyTheme({ accent: "#e8562a" })

// Font: preset or custom stack (default inherits your app font — best for embeds)
applyTheme({ font: "inter" })
applyTheme({ font: { body: "'Plus Jakarta Sans', sans-serif", display: "'Plus Jakarta Sans', sans-serif" } })

// Radius: base corner radius in px (sm/lg scale from it)
applyTheme({ radius: 16 })

// Everything at once, scoped to one panel instead of the whole page:
const cleanup = applyTheme(
  { mode: "dark", accent: "cyan", font: "dm", radius: 14 },
  document.getElementById("preview")!
)
cleanup() // restore previous values
```

Accent presets: `violet` (default), `blue`, `emerald`, `amber`, `rose`, `cyan` — every gradient, badge, avatar and focus ring follows the accent.
Font presets: `default` (inherit host — recommended), `system`, `dm` (DM Sans + Space Grotesk), `inter`.

Prefer markup? Set attributes directly (works without JS):

```html
<div class="slyxup-root" data-slyxup-theme="dark" data-slyxup-accent="blue">
  <!-- components here -->
</div>
```

Or go fully manual with CSS variables on any wrapper — light/dark is automatic via `prefers-color-scheme`:

```css
.slyxup-root {
  --slx-accent: #e8562a;        /* your brand color */
  --slx-accent-2: #ff8a5c;      /* gradient end */
  --slx-radius: 16px;
  --slx-font: "Inter", sans-serif;
  --slx-display: "Inter", sans-serif;
  --slx-mono: ui-monospace, monospace;
}
```

| Variable | Default (light) |
|---|---|
| `--slx-accent` | `#5b5bd6` |
| `--slx-accent-2` | `#8b5cf6` |
| `--slx-bg` | `#ffffff` |
| `--slx-ink` | `#16161d` |
| `--slx-muted` | `#6f6f7b` |
| `--slx-border` | `#e6e6ec` |
| `--slx-danger` | `#d64550` |
| `--slx-radius` | `10px` |

Extra classes: `.slx-btn-accent` renders the primary button in your accent instead of ink — `<button className="slx-btn slx-btn-accent">`.

## Form primitives

Small building blocks for custom auth screens — same tokens, same theme:

```tsx
import { OtpInput, PasswordStrength, CopyField, EmptyState, passwordScore } from "@slyxup/ui"

// 6-box authenticator / verification code (paste + arrow-key support)
<OtpInput length={6} onComplete={(code) => verify(code)} />

// Strength meter — pair with any password field
<PasswordStrength password={pw} />
if (passwordScore(pw) < 2) return "Pick something stronger"

// Masked value + copy button (API keys, secrets)
<CopyField label="Secret key" value="sk_abc..." />

// Friendly placeholder for empty lists
<EmptyState title="No keys yet" desc="Create one to get started." action={<button>Create key</button>} />
```

Responsive + accessible by default: auth cards reflow under 460px, UserProfile nav collapses to a horizontal strip under 680px, labeled fields, visible focus rings, `prefers-reduced-motion` respected, semantic buttons throughout.

Contrast is engineered, not eyeballed: body/secondary/link/error/success text pass WCAG AA (≥4.5) in both modes, and every gradient surface (avatars, marks, badges, split panels, accent buttons) deepens automatically so white text stays readable under **any** accent — including custom hex colors.

## License

MIT © [SlyxUp](https://github.com/ysr-hameed/stack)

## Scoped designs and editable auth cards

```tsx
import { Appearance, SlyxUpProvider, SignIn } from '@slyxup/ui';

<SlyxUpProvider publishableKey="pk_YOUR_PROJECT" tokenStorage="sessionStorage">
  <Appearance design="studio" theme={{ mode: 'light', accent: 'blue', font: 'system', radius: 12 }}>
    <SignIn
      title="Welcome to Acme"
      subtitle="Your workspace, ready when you are."
      logo={<img src="/logo.svg" alt="Acme" />}
      footer={<a href="/privacy">Privacy policy</a>}
      layout="centered"
      onSuccess={() => window.location.assign('/account')}
    />
  </Appearance>
</SlyxUpProvider>
```

`Appearance` accepts `design="studio" | "outline" | "soft"`, `theme`, `className`, `style`, and children. Use it around auth, profile and billing UI. Each boundary has independent colors, mode, radius and typography. `studio` uses quiet outlined surfaces; `outline` uses strong borders and offset shadows; `soft` uses tinted surfaces and pill buttons. All support light/dark mode and the existing centered/split/minimal auth layouts. Split auth collapses to a single form on narrow screens. Fonts are opt-in; system fonts require no download.

`SignIn` and `SignUp` additionally accept `title`, `subtitle`, `logo`, `footer`, `className`, and `style`. Existing social, username, brand panel and callback props remain supported. CSS variables such as `--slx-bg`, `--slx-ink`, `--slx-accent`, `--slx-border` can override scoped tokens. Sign-up errors remain visible until another submission instead of disappearing on a timer.

The provider loads session and profile concurrently. The core client shares overlapping reads, without caching completed auth results. Network errors surface through `useAuth().authError`; a successful reload clears the error.


### Full-page auth compositions (3.3.0)

`AuthPage` composes your existing forms into three responsive layouts: `canvas`
(calm split page), `atelier` (editorial cobalt), and `terminal` (developer workspace).
It does not create another client or change session behavior. Wrap it in your existing
`SlyxUpProvider` when using `SignIn` or `SignUp`.

```tsx
import { AuthPage, SignIn } from '@slyxup/ui';

<AuthPage design="atelier" brand="Acme" eyebrow="Your creative workspace"
  heading="Good work starts here." description="Sign in to your Acme account."
  footer={<a href="/privacy">Privacy policy</a>}>
  <SignIn />
</AuthPage>
```

All content props (`brand`, `eyebrow`, `heading`, `description`, `illustration`,
`footer`, and `children`) accept React nodes. Use `illustration` to replace the
built-in decorative artwork. `theme` scopes form tokens to this page; `className`
and `style` let you customize the container. CSS variables `--slx-page-paper`,
`--slx-page-ink`, and `--slx-page-accent` customize Canvas branding. Page layouts
collapse to one column at 700px; decorative artwork is hidden on small screens.


`ForgotPassword` uses the surrounding provider's client, including the project's
publishable key. For standalone usage pass `apiUrl` and `publishableKey` explicitly.
It reports transport/API errors instead of displaying a false sent confirmation;
errors remain visible until retry. Account existence is still kept private by the
API's generic success response. Resend failures are also shown in the sent state.


`ResetPassword` also uses the provider client, or explicit standalone `apiUrl` and
`publishableKey`. It no longer reads `process.env` in the browser. Validation/API
errors persist until the next submission. `onSuccess` remains the callback for the
success screen's Continue button; it does not automatically redirect.


**Email verification behavior in 3.3.0:** `EmailVerification` with a token now asks
for an explicit **Verify email** click. Mounting the component does not consume a
single-use token, including React StrictMode remounts. After success, `onSuccess`
is invoked by the Continue button; there is no delayed automatic redirect. The
component uses its provider client or standalone `apiUrl`/`publishableKey`, and
resend errors no longer appear as successful email delivery.


### Provider request budget

With the updated API, authenticated hydration uses one session request containing
the safe profile; older APIs fall back to `/v1/user`. A project provider with no
stored credentials skips unauthenticated probes. Verification-required signup
and successful signout no longer trigger failing profile/session reloads.
Billing hooks under one provider share a client, allowing identical concurrent
reads to be coalesced. No settled response cache is used for permissions or billing.


### Compact forms, mobile surfaces and fonts

`SignUp` defaults to email/password. Opt in to profile fields with `name` and
`username` (`<SignUp name username />`). Use `AuthPage` or `Appearance` to scope a
font: `theme={{ font: 'manrope' }}`. Presets include inherited, system, Inter,
DM Sans/Space Grotesk, Manrope, Plus Jakarta Sans, editorial serif and developer
mono. System/editorial/mono need no external font request. Custom self-hosted
fonts use `theme={{ font: { body: 'My Sans, sans-serif', display: 'My Serif, serif' } }}`.
Web-font presets load Google Fonts; self-host for stricter privacy/CSP needs.
Auth forms remove their enclosing border, radius and shadow on small screens;
billing and account card surfaces remain separate. Inputs retain visible boundaries.


### Composable billing and settings

`PlanCard` supports `variant` (outline by default, elevated or minimal), `locale`, `description`, `footer`, `renderPrice(plan)`, CTA
labels, callbacks, scoped `theme`, `className` and `style`. Price displays now honor
currency and minor-unit precision (including JPY); invoice totals stay separated
by currency. Never trust a displayed price as payment authorization: checkout must
use a server-validated plan/Paddle price.

```tsx
import { Appearance, PlanCard, SettingsSection, SettingsRow } from '@slyxup/ui';

<Appearance design="outline" theme={{ font: 'manrope', accent: 'emerald' }}>
  <PlanCard plan={plan} ctaLabel="Choose plan" onSelect={startCheckout}
    description="For your growing workspace" footer={<a href="/terms">Terms</a>} />
</Appearance>

<SettingsSection title="Preferences" description="Make this workspace yours."
  theme={{ font: 'system' }} footer={<button onClick={save}>Save preferences</button>}>
  <SettingsRow title="Product updates" description="Receive occasional updates."
    htmlFor="product-updates">
    <input id="product-updates" type="checkbox" checked={updates}
      onChange={event => setUpdates(event.target.checked)} />
  </SettingsRow>
</SettingsSection>
```

`SettingsSection` accepts title/description/footer/content slots, design, theme,
className and style. `SettingsRow` accepts title, description, htmlFor, danger and
any control as children. Your application owns persistence, pending/errors and
confirmation for destructive changes. Use `UserProfile`, `CurrentPlanCard`,
`InvoicesTable`, `BillingPortal` or granular hooks for connected account/billing
flows; use these primitives to build your own layout without duplicate clients.

### Coupons and refund requests

`CouponField` is a controlled, themeable input with editable `label`, `hint`,
`error`, `disabled`, `className` and `style`. It makes no requests. Pass its value
as `couponCode` to `CheckoutButton` or `useCheckout().checkout(planId, options)`;
only the server decides eligibility and reserves usage.

```tsx
<CouponField value={code} onChange={setCode} theme={{ font: 'jakarta' }} />
<CheckoutButton planId={plan.id} couponCode={code || undefined}>Continue</CheckoutButton>
<RefundRequestForm invoiceId={invoice.id} onRequested={setRefund} />
```

`RefundRequestForm` uses the provider's signed-in billing client, takes
`invoiceId`, optional `apiUrl`, `onRequested`, `title`, `description`,
`reasonLabel`, `submitLabel`, `successMessage`, and scoped `theme`, `design`,
`className` and `style`. It submits only on explicit user action and reports
**review requested**, never that funds were returned. Invoice ownership and
refund eligibility are checked by the server.

The `clerk`, `supabase` and `midnight` presets now use Plus Jakarta Sans. Font
selection stays editable: use `font: 'manrope'`, `'jakarta'`, `'dm'`, a custom
self-hosted font object, or `'default'` to inherit your application typography.
Explicit `font: 'inter'` remains available for existing integrations.
