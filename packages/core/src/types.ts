// SlyxUp Core SDK — shared types

export interface SlyxupUser {
  id: string;
  projectId: string | null;
  email: string;
  emailVerified: boolean;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  twoFactorEnabled: boolean;
  preferences: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  /** Extended profile bio (from the auth worker user_profiles table). */
  bio?: string | null;
}

export interface SlyxupSession {
  id: string;
  userId: string;
  expiresAt: string;
}

export interface SignInInput {
  email?: string;
  username?: string;
  password: string;
  projectId?: string;
}

export interface SignUpInput extends Omit<SignInInput, 'username'> {
  firstName?: string;
  lastName?: string;
  username?: string;
}

export interface UpdateUserInput {
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  username?: string | null;
  preferences?: Record<string, unknown>;
  bio?: string | null;
}

export interface SessionResponse {
  /** Complete safe profile when supported by the server; avoids a second user request. */
  profile?: SlyxupUser;
  ok: true;
  user: Pick<SlyxupUser, 'id' | 'email'> & {
    name?: string | null;
    username?: string | null;
    avatarUrl?: string | null;
    bio?: string | null;
  };
  session: Pick<SlyxupSession, 'id' | 'expiresAt'>;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface SlyxupSessionInfo {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  createdAt: string;
  /** true when this session belongs to the caller's current cookie */
  isCurrent: boolean;
}

export interface SessionsResponse {
  ok: true;
  sessions: SlyxupSessionInfo[];
  total: number;
  limit: number;
  offset: number;
}

export interface RevokeSessionsResponse {
  ok: true;
  revoked: number;
}

export interface UserResponse {
  ok: true;
  user: SlyxupUser;
}

export interface AuthResponse {
  ok: true;
  user: Pick<SlyxupUser, 'id' | 'email'> & {
    name?: string | null;
    username?: string | null;
    avatarUrl?: string | null;
    bio?: string | null;
  };
  sessionToken?: string;
  /** 7-day refresh token — the SDK rotates the 24h access token with it automatically. */
  refreshToken?: string;
  expiresAt?: string;
  refreshExpiresAt?: string;
}

/** Returned by signIn when the account has 2FA enabled. */
export interface TwoFactorRequiredResponse {
  ok: false;
  code: '2FA_REQUIRED';
  challengeToken: string;
}

/** Union returned by client.auth.signIn. */
export type SignInResponse = AuthResponse | TwoFactorRequiredResponse;

export interface TOTPSetupResponse {
  ok: true;
  secret: string;
  provisioningUri: string;
  accountName: string;
}

export interface EnableTOTPResponse {
  ok: true;
  recoveryCodes: string[];
}

export interface TwoFactorStatusResponse {
  ok: boolean;
  enabled: boolean;
}

export interface ConnectedAccount {
  id: string;
  provider: 'google' | 'github';
  providerAccountId: string;
  createdAt: string;
}

export interface ConnectedAccountsResponse {
  ok: true;
  accounts: ConnectedAccount[];
}

/** Input for completing a 2FA sign-in challenge. */
export interface CompleteSignInInput {
  challengeToken: string;
  code?: string;
  recoveryCode?: string;
}

export interface ErrorResponse {
  ok: false;
  error: string;
}

export type Result<T> = T | ErrorResponse;

export interface SlyxupClientOptions {
  /** Publishable key — pk_xxx; behavior follows the project's environment. */
  publishableKey?: string;
  /** Secret key — sk_xxx; behavior follows the project's environment. */
  secretKey?: string;
  /** API base URL, default is the deployed Auth Worker */
  apiUrl?: string;
  /** Session token supplied by a request-scoped server integration. */
  sessionToken?: string;
  /**
   * Refresh token paired with `sessionToken`. Pass it whenever you restore a
   * persisted session yourself (e.g. from localStorage) — without it the
   * client cannot rotate an expired 24h access token and the user is signed out.
   */
  refreshToken?: string;
  /** Memory by default. sessionStorage is an explicit, script-readable SPA opt-in. */
  tokenStorage?: 'memory' | 'sessionStorage';
}
