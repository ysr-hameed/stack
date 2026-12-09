# Release update — 2026-12-09

Auth, Billing and Stack web were updated in this session. The historical report below describes an older release and is retained for context.

## Changes and verification

- Email links use `EMAIL_LINK_URL=https://stack.slyxup.com`, independently of registered OAuth callback configuration. Hosted verification GET does not consume a token; explicit POST confirms it. Token pages use no-store/no-referrer headers.
- Dashboard/session/profile reads no longer consume mutation buckets. Billing refund-history reads no longer consume refund-action budgets. Login and destructive-action protections remain enabled.
- CSRF cookies and response headers are paired after login/signup.
- SDK pending session/profile reads are deduplicated per client/token; React fetches session and profile concurrently without caching settled authorization results.
- UI 3.3.0 adds scoped Appearance designs (studio, outline, soft), editable auth copy/logo/footer, responsive layouts and dark-mode contrast fixes.
- Web build renders 27 full documentation pages and Markdown equivalents from React guides, SDK READMEs and generated TypeScript declarations. `/llms-full.txt` contains the complete reference; no JavaScript or user-agent recognition is needed.
- `pnpm typecheck`, `pnpm build`, `pnpm lint`, and `git diff --check` passed. Unit suite: Auth 49, Billing 21, Core 69, UI 51 (190 total). Real local D1 runtime suite passed OAuth/challenge concurrency and billing webhook ordering/replay/lease checks.
- Browser smoke: 375/768/1440px, no horizontal document overflow or page errors; three designs and dark mobile split layout visually inspected. Complete docs tested with browser, curl and custom agent headers, Markdown content types and real 404s.
- Remote migration lists reported no pending migrations; no schema changes were needed.
- Live Auth/Billing health and canonical hosted verification/reset pages responded successfully; Markdown SDK reference and full docs returned HTTP 200.

## Deployed versions

- Auth: `4b409197-ded8-48bc-8429-cbcca6b20447`
- Billing: `91fb2a37-eb60-4b24-a874-759ae30c1717`
- Stack web: `b8f4c0a6-e4e3-48d5-a0c1-761a55a17356`
- Final UI bundle: `index-c6KhuMed.js`. Default primary button contrast measured 20.13:1 light and 4.95:1 dark.

## Remaining external checks

- `npm whoami` returns 401. Core/UI 3.3.0 tarballs are prepared under `/tmp/stack-release/`; registry publication is blocked. Existing consumer apps need the new package versions after publication, or local tarball installation.
- OAuth still uses the existing registered workers.dev callbacks. A canonical callback-host migration requires updating Google/GitHub provider registrations and matching start/callback cookie hosts. This was not silently changed.
- New email links use the canonical hostname; already-delivered workers.dev links retain their original URL. The reported Chrome lookalike interstitial was not reproduced in the user's existing browser profile, so disappearance for every consumer domain is not claimed.
- Real-user inbox delivery/sign-in and Paddle purchase acceptance were not performed. The rate limiter remains isolate-local with best-effort KV block sharing, not globally atomic.

---

# Release readiness — 2026-09-09

## Status

Release candidate: **@slyxup/core 3.0.0 and @slyxup/ui 3.0.0**. Publication is pending the release PR and verified GitHub workflow; local npm authentication returns 401. A GitHub NPM_TOKEN secret exists but its publish validity is not yet verified. Existing consumers require a coordinated major-version migration. This is not a production-security certification.

Docs/UI preview deployed successfully: https://f6c5e6ef.stack-slyxup-online.pages.dev/docs (HTTP 200 verified). Preview alias: https://preview.stack-slyxup-online.pages.dev. This is a web preview, not a deployment of the modified auth/billing Workers.

## Implemented

- Request-scoped server session support, memory-default client tokens, optional project/URL-scoped tab persistence, explicit billing token transport.
- Web API Request/Response middleware with real session validation, exact public path matching, and fail-closed outage handling.
- Project-key/session matching on protected auth routes and `/v1/session`.
- Correct multiple Set-Cookie handling and malformed-cookie rejection.
- Project-scoped verification/reset requests, atomic reset-token/recovery-code claims, session revocation on password reset, blocked-user recheck at second-factor completion, and prevention of replacing an enabled second factor without disabling it first.
- Actionable auth/billing error codes, encoded query identifiers, browser secret-key rejection.
- Username sign-in, recovery-code login, persistent errors, unique form IDs, linked billing hooks, invoice retry/error state, currency-separated totals, portal resume action.
- OAuth: verified provider email, project-scoped identity lookup, registered return domains, browser-state binding, provider PKCE, one-time app exchange and second-factor continuation. No new stored provider access tokens and no session tokens in callback URLs.
- Billing ownership-conflict rejection, conservative entitlement expiry/status checks, failed-webhook retry state, rejection of plan/price mismatches and existing-subscription identity reassignment.
- Explicit production billing origins; removed client-controlled test-mode CORS bypass; rejected unapproved-origin mutations.
- Updated Drizzle, Hono, Wrangler and vulnerable transitives; pnpm pinned to 10.34.5.
- Correct deployment package filters and CI gating; manual SDK publication using reviewed Changesets versions instead of auto-patch guessing and swallowed failures.
- Source-backed integration guide, public docs rendering/download, corrected fictitious SDK examples and package READMEs.

## Verification evidence

- `pnpm typecheck`, `pnpm lint`, `pnpm test` and all build tasks passed. **132 tests**: core 55, UI 51, auth 14, billing 12. `pnpm test:runtime` also passes real D1 concurrency, OAuth exchange replay, PKCE/browser binding, signed webhook ordering, stale-lease recovery and duplicate delivery. `git diff --check` passed.
- `pnpm audit --prod`: **no known vulnerabilities found** after dependency updates. This is dependency-advisory coverage, not proof of application security.
- Both Worker deployment bundles passed `wrangler deploy --dry-run`.
- `pnpm cf:typegen` generated runtime/binding types locally.
- Auth local pending migration applied successfully.
- Billing's existing local state failed migration because `customers` already existed without matching migration history. A fresh isolated local state at `/tmp/opencode/slyxup-billing-validation` successfully applied both migrations. Existing state was not deleted or re-baselined.
- The first pass was source-only. The release candidate adds generated auth migration 0010 and billing migration 0002; both have passed local application and fresh-runtime migration tests. Deploy workflows apply reviewed remote migrations before uploading each Worker.
- Local workerd smoke tests passed for both health endpoints, malformed-cookie rejection, unauthenticated billing denial and hostile-origin mutation rejection. The newer real-runtime suite tests the implemented OAuth flow.
- Browser docs smoke passed at desktop and mobile sizes, with no horizontal overflow/page errors. Screenshots were captured but the assistant could not visually inspect them through this interface.
- Bundled example browser test passed sign-in, full-page navigation and reload persistence with scoped tab storage. API responses were fixtures; this is consumer wiring coverage, not a real email/Paddle end-to-end test.

## Remaining release blockers

1. **OAuth implementation completed; real-provider acceptance remains.** Project-scoped lookup, browser-bound state, provider PKCE and same-tab app-code exchange are implemented. Exchange/TOTP/state records use D1 atomic consumption. Real provider consent must be checked with configured project domains and accounts.
2. **Webhook reliability implemented; real-Paddle acceptance remains.** Server checkout attribution, provider transaction/customer/price validation, conditional timestamp writes, expired-lease recovery and owner-scoped completion are implemented. Real D1 tests cover out-of-order events, stale leases and concurrent duplicate delivery. Full sandbox purchase/refund/cancel still needs operator acceptance.
3. **One-time auth operations hardened.** Verification tokens, OAuth state/exchange and two-factor challenges use atomic D1 consumption. Password-reset and recovery claims remain atomic. Existing in-flight KV 2FA challenges expire during rollout and users must restart sign-in. Full email delivery is not established by automated tests.
4. **Consumer migration is required.** Inventory consuming platforms, update their lockfiles and transport configuration, and test reload/logout and billing end-to-end. This workspace alone does not identify or update every external consumer.
5. **Auth/billing boundary resolved by owner decision.** The owner chose to keep billing separate. Auth-side billing schemas, DB helper, profile billing reads and `BILLING_DB` binding were removed. Consumers compose billing information through the billing API/hooks. Consumer validation is scoped to the bundled example first.
6. **Local billing state mismatch.** Compare existing local schema with migration SQL before re-baselining; do not drop an existing database just to pass tests.
7. **Server integration is a recipe, not a complete BFF.** Same-origin sign-in/2FA/logout routes, CSRF protection, rate limits and cookie lifecycle need implementation in each server-rendered consumer.
8. **Operational verification remains.** Real Paddle sandbox purchase/refund/cancel, email links, backup/restore, load/rate-limit behavior and all-consumer browser checks are required before a full rollout. Billing is configured for sandbox, not live payments.
9. **Legacy docs and UI remain beyond this pass.** Older reference sections still need a complete contract audit; the new integration guide is the current source-backed starting point. A whole-library visual redesign has not been completed.

## Release procedure

```bash
corepack pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm build
pnpm test
pnpm audit --prod
pnpm --filter auth exec wrangler deploy --dry-run
pnpm --filter billing exec wrangler deploy --dry-run
```

Resolve the blockers, complete the consumer migration and review the major changeset. Version packages with `pnpm exec changeset version`, review resulting manifests/lockfile, then publish through the verified release workflow. Deploy Workers with `pnpm --filter auth deploy` and `pnpm --filter billing deploy`, then `pnpm --filter web deploy`; preserve the previous deployment IDs for rollback. Check `/v1/health` and authenticated flows after rollout. A health response alone does not validate database behavior or payment correctness.

## Unpublished redesign work — 2026-12-09

The next redesign is local and has not been deployed or published. The user chose
to keep and refine all three auth compositions: Canvas, Atelier and Terminal.
`/ui/designs` provides a presentation-only gallery with editable branding and
sign-in/sign-up previews. The new admin shell and project list use slate/jade
styling and responsive navigation. Remaining redesign work includes project-detail
visual refinement and the remaining account/billing components.

Implemented and checked in this pass:

- Project listing uses a membership join and returns user counts; the dashboard
  no longer fans out one user-list request per project.
- Forgot-password uses the provider client, reports request failures and retains
  errors. Regression tests cover failure and retry success.
- Admin hydration validates the server identity. Network errors preserve retry
  credentials. Logout revokes the server session before clearing local tokens;
  browser checks covered failed logout and successful retry.
- SDK logout includes the refresh credential; regression coverage checks the body
  and local credential removal.
- Native modal dialogs provide focus containment and Escape handling. Browser
  checks covered the create-project modal and mobile navigation.
- Project-detail routing retains tab selection in the URL, resets state between
  projects, fetches a single project, and discards stale user-search responses.
- README/contributor guidance now points at `ysr-hameed/stack` and explains session
  transport, developer setup and release boundaries.

Checks: auth designs at 375/768/1440px had no horizontal overflow or page errors;
admin mock-data browser run observed one project-list request and zero per-project
user requests. Typecheck, lint, build, unit suite and local D1 runtime suite passed
before the final project-detail refinements; those refinements additionally run
web typecheck/lint/build. These are local checks, not production performance claims.

GitHub Actions secrets `NPM_TOKEN` and `CLOUDFLARE_API_TOKEN` are present (names only
inspected). Account variables are configured for auth, billing and web separately.
Workflow edits are still local: deploy uses per-service account variables, main-only
verification, serialization and a stale-revision check; npm release remains manual.
No Worker runtime secrets were changed. No new deployment was made in this pass.

Still required before declaring the whole request finished: finish account/billing component
cleanup, review remaining
admin project/billing screens and eager requests, complete release validation,
push the reviewed workflows, and perform the approved deployment/publication.


Follow-up in the same pass: ResetPassword now shares the provider-aware client;
EmailVerification requires an explicit verification click and explicit Continue
navigation. A StrictMode regression verifies that mounting consumes no token and
a click verifies exactly once. UI tests: 53 passing; core tests: 70 passing.

## 3.3.0 release candidate — validated 2026-12-09

This entry supersedes the earlier local-preview status above. The user requested
release of the APIs, web and SDKs after the mobile/font revisions.

- Test/live switches now preserve API key values using atomic project/key updates.
  Expired keys are rejected; direct billing reads reject soft-deleted users.
- Auth hydration includes a whitelisted profile. The provider avoids redundant
  startup/signup/signout reads, shares billing clients, and handles 2FA/permission
  failures without speculative CSRF probes. SSR cookie storage retains all cookies.
- Mobile auth forms are borderless, signup has two default fields, fonts are editable,
  and billing/settings components expose composition slots. Currency formatting
  respects minor-unit precision instead of hardcoding USD.
- Public guides include custom UI, cookies, session lifecycle, test/live behavior,
  request budgets and every SDK declaration. Routes are split into lazy chunks.
- Patched dependency install: production audit reports zero known vulnerabilities.
  Existing Cloudflare runtime secrets were not changed. No schema migrations added;
  both production databases report no pending migrations.
- Typecheck, lint and build pass. 201 unit tests pass (auth 52, billing 21,
  core 73, UI 55). Local real-D1 concurrency/replay/webhook regressions pass.
- Browser preview verifies 375/768/1440px layouts, modal focus/Escape, server-validated
  admin identity, failed logout retry, and request count reductions using mock data.

Publication/deployment outcomes must be checked in GitHub Actions and live health/
docs endpoints; a successful local check alone does not prove release completion.
