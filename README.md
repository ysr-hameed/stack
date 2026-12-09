# SlyxUp Stack

**Open-source authentication and billing for React and TypeScript, built on Cloudflare Workers and D1.**

Give each product its own users, sessions, keys and domains. Use the headless SDK
with your own interface, or compose React sign-in, account and billing screens.
Run the auth service, billing service and developer console on Cloudflare.

[Documentation](https://stack.slyxup.com/docs) · [Integration guide](INTEGRATION_GUIDE.md) ·
[Core SDK](packages/core/README.md) · [React UI](packages/ui/README.md) ·
[Contribute](CONTRIBUTING.md) · [Release status](RELEASE_READINESS.md)

## What you can build

- **Authentication:** email/password, email verification, password reset, Google and GitHub OAuth.
- **Sessions:** database-backed access and refresh sessions, session listing and revocation.
- **Project isolation:** publishable and secret keys, allowed domains, users and project membership.
- **Billing:** a separate Paddle-backed service for trials, subscriptions, checkout, invoices, limited-use coupons, refund review and expiring access grants.
- **React interfaces:** ready-made forms and account/billing components, scoped themes and composable layouts.
- **Developer console:** project workspaces, customer billing and security details, keys, domains, revenue and customer-care controls.

The source includes **customizable UI compositions**: Canvas, Atelier and Terminal,
with editable fonts, compact mobile forms and billing/settings primitives. Explore the [component studio](https://stack.slyxup.com/ui) and manage billing from your server with [BillingAdminClient](packages/core/README.md).

[Performance measurements](PERFORMANCE.md) document direct API versus SDK timings.
Weekly database backups are verified and stored in private R2; see [backup operations](ENV_GUIDE.md).
Source code and deployed services are not proof of an npm release. Check the package registry and [release evidence](RELEASE_READINESS.md)
before upgrading production applications.

## Add auth to a React app

```sh
pnpm add @slyxup/core @slyxup/ui
```

Create a project and register your application's domain in the console, then use
its publishable key. Pass Vite environment variables explicitly:

```tsx
import { SlyxUpProvider, SignIn, useUser } from '@slyxup/ui';

function Account() {
  const { isLoaded, user } = useUser();
  if (!isLoaded) return <p>Loading your account…</p>;
  return user ? <p>Signed in as {user.email}</p> : <SignIn />;
}

export default function App() {
  return (
    <SlyxUpProvider
      apiUrl={import.meta.env.VITE_SLYXUP_API_URL}
      publishableKey={import.meta.env.VITE_SLYXUP_PUBLISHABLE_KEY}
      tokenStorage="sessionStorage"
    >
      <Account />
    </SlyxUpProvider>
  );
}
```

A publishable key identifies a project; it does not authenticate a user. Secret
keys belong only on your server. For sign-up, verification, OAuth redirects and
server-side authorization, follow the [complete integration guide](INTEGRATION_GUIDE.md).

## Understand sessions before choosing storage

| Integration | Where credentials live | What you implement |
| --- | --- | --- |
| Browser SDK, default | Memory | Sign-in again after reload, or choose persistence |
| Browser SDK, `sessionStorage` | Project-scoped browser session storage | Protect against XSS; validate authorization on your API |
| Server-rendered app / backend-for-frontend | Your application's HttpOnly cookies | Same-origin login, refresh and logout routes; CSRF protection |
| SlyxUp developer console | Browser credentials for the platform session | Server-verified identity and explicit session revocation |

SlyxUp cannot set an HttpOnly cookie for an unrelated application's domain. For
cookie-based integrations, your server owns those cookies and sends the session
to the auth service. Read [session transport and recipes](INTEGRATION_GUIDE.md)
for access-token rotation, cookie attributes and logout behavior.

## Architecture

```mermaid
flowchart LR
  App[Your React or TypeScript app] --> SDK[Core SDK / React UI]
  SDK --> Auth[Auth Worker · Hono]
  SDK --> Billing[Billing Worker · Paddle]
  Console[Console + public docs] --> Auth
  Console --> Billing
  Auth --> AuthDB[(Auth D1 + KV)]
  Billing --> BillingDB[(Billing D1)]
  Billing -. read-only session validation .-> AuthDB
```

Billing owns billing tables. The auth service does not own payment state. Workers
use Drizzle's SQLite schema and D1 bindings; no PostgreSQL or Docker is required.

| Path | Responsibility |
| --- | --- |
| `auth/` | Authentication API, sessions, projects, email and OAuth |
| `billing/` | Paddle, subscriptions, invoices and billing webhooks |
| `packages/core/` | Framework-independent TypeScript SDK |
| `packages/ui/` | React provider, hooks, components and themes |
| `web/` | Vite console and static HTML/Markdown docs, served by a Worker |
| `examples/` | Integration examples |

## Run locally

Use Node 24 and the pnpm version pinned in `package.json`.

```sh
git clone https://github.com/ysr-hameed/stack.git
cd stack
pnpm install --frozen-lockfile
pnpm --filter auth db:migrate:local
pnpm --filter billing db:migrate:local
pnpm typecheck
pnpm build
```

Configure local bindings and `.dev.vars` using [ENV_GUIDE.md](ENV_GUIDE.md) before
starting services. Use your own D1/KV resources when self-hosting; the active
Wrangler configs identify the existing deployment and must not be blindly reused.

```sh
# Run in separate terminals
pnpm dev:auth
pnpm dev:billing
pnpm dev:web
```

There is no shared default administrator password. Use the supported bootstrap
flow described in the environment guide. Never commit `.dev.vars` or tokens.

## Documentation for people and agents

The docs are served as complete HTML without requiring JavaScript. Each guide also
has a Markdown representation, and the full corpus is available for tooling:

```sh
curl -fsS https://stack.slyxup.com/docs/core-sdk.md
curl -fsS https://stack.slyxup.com/llms.txt
curl -fsS https://stack.slyxup.com/llms-full.txt
```

Start with [INTEGRATION_GUIDE.md](INTEGRATION_GUIDE.md), then the relevant package
README. Contributors should also read [AGENTS.md](AGENTS.md),
[TECH_STACK.md](TECH_STACK.md) and [DRIZZLE_GUIDE.md](DRIZZLE_GUIDE.md). Public API
changes must update their package README in the same change.

## Quality and releases

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:runtime
```

Runtime checks exercise local Workers and fresh D1 migrations. They complement
unit tests; neither is a claim that every production integration was exercised.

GitHub Actions verifies pushes and pull requests. Successful main-branch CI
triggers Cloudflare deployment, with independent auth, billing and web account
variables. SDK publishing is a separate manual workflow after version and preview
review. See [CI secrets and deployment](ENV_GUIDE.md) for setup; existing Worker
runtime secrets are preserved.

## Help improve the stack

Bug reports with a minimal reproduction, integration examples, accessibility fixes,
clearer docs and regression tests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).
Report security issues according to [SECURITY.md](SECURITY.md), not public issues
containing credentials or session tokens.

[MIT license](LICENSE)
