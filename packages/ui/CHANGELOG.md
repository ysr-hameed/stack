# @slyxup/ui

## 3.4.0

### Minor Changes

- 3d93ae9: Add server-only project-scoped billing management, controlled coupons, timed access grants and refund review APIs. Add consumer coupon checkout and refund requests, editable coupon/refund UI components, and distinctive Jakarta typography presets.

### Patch Changes

- Updated dependencies [3d93ae9]
  - @slyxup/core@3.4.0

## 3.2.0

### Minor Changes

- 24h access + 7d refresh sessions with transparent auto-rotate. `SlyxupClient` stores the refresh token (memory or `sessionStorage`), retries once on 401 via `POST /v1/auth/refresh`, and exposes `refresh()`, `getRefreshToken()`, plus a `refreshToken` constructor option for apps that persist sessions themselves. Sign-up/sign-in/2FA/OAuth responses now include `refreshToken` and `refreshExpiresAt`. No breaking changes.

### Patch Changes

- Updated dependencies []:
  - @slyxup/core@3.2.0

## 3.1.0

### Minor Changes

- [`82eb003`](https://github.com/slyxup/stack/commit/82eb003052ab0b5f0122445cd2daae74f176eb06) - V4 SDK: CSRF double-submit support with automatic token capture and retry,
  actionable error catalog (`ERROR_CATALOG`, `err.hint`, `isRetryableCode`),
  client-side validation (`validateSignUp`, `validateSignIn`), theme presets
  (`THEME_PRESETS`), and accessible `ErrorDisplay` component.

### Patch Changes

- Updated dependencies [[`82eb003`](https://github.com/slyxup/stack/commit/82eb003052ab0b5f0122445cd2daae74f176eb06)]:
  - @slyxup/core@3.1.0

## 3.0.1

### Patch Changes

- Centralize auth and billing URLs, modernize UI, fix Slyxup.online references

  - Single source of truth for auth and billing URLs via packages/core/src/urls.ts
  - All UI components now use correct slyxup.com workers.dev endpoints
  - Modern responsive redesign across auth flows and billing primitives
  - Only one env place needed to change auth and billing URLs platform-wide

- Updated dependencies []:
  - @slyxup/core@3.0.1

## 3.0.0

### Major Changes

- Complete project OAuth automatically in the provider; SignIn and SignUp surface required second factors. SocialButtons uses the same proof-key flow.

- Make session transport explicit and project-scoped, validate Next.js middleware sessions, connect billing hooks to their auth provider, preserve actionable SDK errors, and complete username/recovery-code sign-in. Correct currency totals and remove automatic external font loading.

  Migration: legacy localStorage session tokens are no longer read. Sign in again; use memory sessions, explicitly opt into project-scoped tab storage, or use a same-origin HttpOnly server integration. Standalone billing clients must receive getToken. Middleware now accepts Request and returns Promise<Response>. See INTEGRATION_GUIDE.md and package READMEs before upgrading.

### Patch Changes

- Updated dependencies []:
  - @slyxup/core@3.0.0

## 0.2.7

### Patch Changes

- Updated dependencies []:
  - @slyxup/react@0.2.6

## 0.2.6

### Patch Changes

- Updated dependencies []:
  - @slyxup/react@0.2.5

## 0.2.5

### Patch Changes

- Updated dependencies []:
  - @slyxup/react@0.2.4

## 0.2.4

### Patch Changes

- Updated dependencies []:
  - @slyxup/react@0.2.3

## 0.2.3

### Patch Changes

- [`e110c4a`](https://github.com/slyxup/stack/commit/e110c4a1f4e136167d1efaaee41387159a78a04d) - Clerk-grade design overhaul + the big one: design tokens are now applied to `<html>` automatically, so inputs/buttons/cards always render with borders, radius and fonts in any host app (previously required a manual `.slyxup-root` wrapper). Adds `<SignIn onForgotPasswordClick>` and a refined dark mode.

- Updated dependencies []:
  - @slyxup/react@0.2.2

## 0.2.2

### Patch Changes

- [`9a14a5f`](https://github.com/slyxup/stack/commit/9a14a5f1357cd3e6bafc0957b1144d5e51d552e2) - Components now self-inject styles and fonts (no more missing borders/radius/fonts if `<SlyxUpStyles />` was forgotten). OAuth buttons redirect to the correct API origin instead of a relative path that broke on deployed apps.

## 0.2.1

### Patch Changes

- [`2011599`](https://github.com/slyxup/stack/commit/2011599a9c989560e34bcea3147c18923e15962d) - UI polish: black buttons in light mode, better card vs page contrast, inline missing-key banner in SignIn/SignUp, provider warns on missing publishableKey.

- Updated dependencies [[`2011599`](https://github.com/slyxup/stack/commit/2011599a9c989560e34bcea3147c18923e15962d), [`2011599`](https://github.com/slyxup/stack/commit/2011599a9c989560e34bcea3147c18923e15962d)]:
  - @slyxup/core@0.2.1
  - @slyxup/react@0.2.1

## 0.2.0

### Minor Changes

- [`7cf24ff`](https://github.com/slyxup/stack/commit/7cf24ffe37fe6f2bca41fdc0281618c2db02b3ae) - Full V1 core and UI SDK release with authenticated client helpers and themed components

### Patch Changes

- [`44da26b`](https://github.com/slyxup/stack/commit/44da26bd8f952b6fce4b67f75ddb0ef041a984ac) - ci: verify all packages CI/CD — little change in every package + auth/stack/billing

- [`fe4f8bb`](https://github.com/slyxup/stack/commit/fe4f8bb4ab412a58303f59921548d3625b0675c9) - ci: second verify all — 14:55

- Updated dependencies [[`44da26b`](https://github.com/slyxup/stack/commit/44da26bd8f952b6fce4b67f75ddb0ef041a984ac), [`fe4f8bb`](https://github.com/slyxup/stack/commit/fe4f8bb4ab412a58303f59921548d3625b0675c9), [`7cf24ff`](https://github.com/slyxup/stack/commit/7cf24ffe37fe6f2bca41fdc0281618c2db02b3ae)]:
  - @slyxup/core@0.2.0
  - @slyxup/react@0.2.0
