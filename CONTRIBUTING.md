# Contributing to SlyxUp Stack

Thanks for helping make auth integrations easier to build and maintain. The current
repository is [ysr-hameed/stack](https://github.com/ysr-hameed/stack).

## Before changing code

Read `AGENTS.md`, `TECH_STACK.md`, `DRIZZLE_GUIDE.md` and `ENV_GUIDE.md`.
Use a focused branch and preserve unrelated work. The dependency order is schema,
API, core SDK, UI SDK, Worker plumbing, website/docs, then CI/release. Run typecheck
and build at each phase. Keep billing storage and logic inside the billing service.

## Develop and verify

Install using `pnpm install --frozen-lockfile`. Use local D1 and your own local
secrets as described in the environment guide. Never run migrations against a
shared remote database merely to test a contribution. Schema changes require a
migration and local/remote verification before release; the deployment operator
coordinates remote application.

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:runtime
```

For behavior changes, add a regression test for the user-visible failure. For UI
changes, attach desktop/mobile screenshots and check keyboard navigation, focus,
loading, errors and empty states. Use mock accounts for screenshots and never
capture live credentials. Public SDK changes require a package README update and
a changeset when preparing a published release.

## Open a pull request

Explain the problem, resulting behavior and checks you ran. Link the relevant
issue, if one exists. Keep generated migration SQL with its schema change. Include
any deployment ordering or compatibility concern. Start large changes as draft
pull requests so their scope can be reviewed before release.

Use conventional commits (`fix:`, `feat:`, `docs:`). Do not commit generated build
output, local tokens or `.dev.vars`. Never weaken auth checks, erase production
data or bypass failing tests to get CI green.

## Report a bug

Include package versions, runtime/framework, the affected endpoint or component,
expected behavior and a minimal reproduction. Redact tokens, cookies, keys, email
addresses and personal data from logs. Security reports follow `SECURITY.md`.

## Release ownership

A merge to main can deploy the services once CI is configured. Publishing SDKs is
separate and manual. Maintainers review version changes and UI previews before
publication. Contributors do not need npm or Cloudflare production tokens.
