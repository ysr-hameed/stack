'use client';

import { SlyxupClient } from '@slyxup/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { injectStyles } from '../../styles';

/** @deprecated Use the session-authenticated hosted admin or server-side management APIs. Never serialize secret keys into React props. */
export interface AdminPanelProps {
  /** Secret key — sk_xxx */
  secretKey: string;
  /** API base URL (set this to the Auth Worker URL) */
  apiUrl?: string;
  /** Render as full-page (default) or inline */
  fullPage?: boolean;
}

type Tab = 'overview' | 'users' | 'sessions' | 'keys' | 'audit';

interface Project {
  id: string;
  name: string;
  environment: 'test' | 'live';
  createdAt: string;
}

interface User {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  emailVerified: boolean;
  blocked: boolean;
  blockedReason: string | null;
  role: string;
  createdAt: string;
}

interface Session {
  id: string;
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  isExpired: boolean;
  createdAt: string;
}

interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  type: string;
  lastUsedAt: string | null;
  createdAt: string;
}

interface AuditLog {
  id: string;
  action: string;
  userId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

interface Stats {
  totalUsers: number;
  totalSessions: number;
  blockedUsers: number;
  verifiedUsers: number;
  totalKeys: number;
}

function displayName(u: {
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string {
  const parts = [u.firstName?.trim(), u.lastName?.trim()].filter(Boolean);
  return parts.join(' ') || u.email;
}

function initials(u: {
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string {
  const f = u.firstName?.trim();
  const l = u.lastName?.trim();
  if (f && l) return (f[0] + l[0]).toUpperCase();
  if (f) return f.slice(0, 1).toUpperCase();
  if (l) return l.slice(0, 1).toUpperCase();
  return u.email.slice(0, 1).toUpperCase();
}

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'overview', label: 'Overview', icon: '📊' },
  { key: 'users', label: 'Users', icon: '👥' },
  { key: 'sessions', label: 'Sessions', icon: '🔐' },
  { key: 'keys', label: 'API Keys', icon: '🔑' },
  { key: 'audit', label: 'Audit Log', icon: '📋' },
];

const AUDIT_ACTIONS = [
  'user.created',
  'user.signed_in',
  'user.signed_out',
  'user.blocked',
  'user.unblocked',
  'email.verified',
  'password.reset',
  'password.changed',
  'key.created',
  'key.revoked',
];

export function AdminPanel({
  secretKey,
  apiUrl,
  fullPage = true,
}: AdminPanelProps) {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditFilter, setAuditFilter] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyType, setNewKeyType] = useState<'publishable' | 'secret'>(
    'secret'
  );
  const [createdKeyValue, setCreatedKeyValue] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: string;
    id: string;
    label: string;
  } | null>(null);

  const client = useMemo(
    () => new SlyxupClient({ secretKey, apiUrl }),
    [secretKey, apiUrl]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, s, u, se, k] = await Promise.all([
        client.admin.getProject(),
        client.admin.getStats(),
        client.admin.listUsers({ limit: 100 }),
        client.admin.listSessions({ limit: 100 }),
        client.admin.listKeys(),
      ]);
      setProject(p.project);
      setStats(s.stats);
      setUsers(u.users);
      setSessions(se.sessions);
      setKeys(k.keys);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load admin data';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [client]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const res = await client.admin.listAuditLogs({
        action: auditFilter || undefined,
        limit: 50,
      });
      setAuditLogs(res.logs);
      setAuditTotal(res.total);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load audit logs';
      setError(msg);
    }
  }, [client, auditFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === 'audit') loadAuditLogs();
  }, [tab, loadAuditLogs]);

  const handleCreateKey = useCallback(async () => {
    if (!newKeyName.trim()) return;
    setCreatingKey(true);
    try {
      const res = await client.admin.createKey({
        name: newKeyName.trim(),
        type: newKeyType,
      });
      setCreatedKeyValue(res.key);
      setNewKeyName('');
      const k = await client.admin.listKeys();
      setKeys(k.keys);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create key';
      setError(msg);
    } finally {
      setCreatingKey(false);
    }
  }, [client, newKeyName, newKeyType]);

  const handleRevokeKey = useCallback(
    async (keyId: string) => {
      try {
        await client.admin.revokeKey(keyId);
        const k = await client.admin.listKeys();
        setKeys(k.keys);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to revoke key';
        setError(msg);
      }
    },
    [client]
  );

  const handleBlockUser = useCallback(
    async (userId: string) => {
      try {
        await client.admin.blockUser(userId, 'Blocked by admin');
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, blocked: true } : u))
        );
        setStats((prev) =>
          prev ? { ...prev, blockedUsers: prev.blockedUsers + 1 } : prev
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to block user';
        setError(msg);
      }
      setConfirmAction(null);
    },
    [client]
  );

  const handleUnblockUser = useCallback(
    async (userId: string) => {
      try {
        await client.admin.unblockUser(userId);
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, blocked: false } : u))
        );
        setStats((prev) =>
          prev
            ? { ...prev, blockedUsers: Math.max(0, prev.blockedUsers - 1) }
            : prev
        );
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Failed to unblock user';
        setError(msg);
      }
      setConfirmAction(null);
    },
    [client]
  );

  const handleDeleteUser = useCallback(
    async (userId: string) => {
      try {
        await client.admin.deleteUser(userId);
        setUsers((prev) => prev.filter((u) => u.id !== userId));
        setStats((prev) =>
          prev ? { ...prev, totalUsers: prev.totalUsers - 1 } : prev
        );
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Failed to delete user';
        setError(msg);
      }
      setConfirmAction(null);
    },
    [client]
  );

  const handleRevokeSession = useCallback(
    async (sessionId: string) => {
      try {
        await client.admin.revokeSession(sessionId);
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Failed to revoke session';
        setError(msg);
      }
    },
    [client]
  );

  const handleRevokeAllSessions = useCallback(
    async (userId: string) => {
      try {
        await client.admin.revokeAllSessions(userId);
        setSessions((prev) => prev.filter((s) => s.userId !== userId));
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Failed to revoke sessions';
        setError(msg);
      }
      setConfirmAction(null);
    },
    [client]
  );

  const activeSessions = sessions.filter((s) => !s.isExpired);
  const secretKeys = keys.filter((k) => k.type === 'secret');

  injectStyles();

  const scopeStyle: React.CSSProperties = fullPage
    ? {
        minHeight: '100vh',
        background: 'var(--slx-bg-page, #f4f4f5)',
        padding: '32px 24px',
      }
    : {
        background: 'var(--slx-bg, #fff)',
        borderRadius: 'var(--slx-radius-lg, 14px)',
        border: '1px solid var(--slx-border, #e4e4e7)',
        padding: 24,
      };

  return (
    <div className="slyxup-root" style={scopeStyle}>
      <style>{`
        .slx-admin-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 24px; }
        .slx-admin-stat { background: var(--slx-bg, #fff); border: 1px solid var(--slx-border, #e4e4e7); border-radius: var(--slx-radius, 10px); padding: 20px; }
        .slx-admin-stat-value { font-size: 28px; font-weight: 700; color: var(--slx-ink, #16161d); font-family: var(--slx-display, inherit); }
        .slx-admin-stat-label { font-size: 13px; color: var(--slx-muted, #71717a); margin-top: 4px; font-weight: 500; }
        .slx-admin-tabs { display: flex; gap: 4px; background: var(--slx-bg-subtle, #f4f4f5); border-radius: var(--slx-radius, 10px); padding: 4px; margin-bottom: 24px; width: fit-content; flex-wrap: wrap; }
        .slx-admin-tab { padding: 8px 16px; border-radius: 8px; border: none; background: transparent; color: var(--slx-muted, #71717a); font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.15s; font-family: var(--slx-font, inherit); }
        .slx-admin-tab:hover { color: var(--slx-ink, #16161d); }
        .slx-admin-tab--active { background: var(--slx-bg, #fff); color: var(--slx-ink, #16161d); box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
        .slx-admin-card { background: var(--slx-bg, #fff); border: 1px solid var(--slx-border, #e4e4e7); border-radius: var(--slx-radius-lg, 14px); padding: 24px; margin-bottom: 16px; }
        .slx-admin-card-title { font-size: 16px; font-weight: 600; color: var(--slx-ink, #16161d); margin-bottom: 16px; }
        .slx-admin-row { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-radius: var(--slx-radius-sm, 8px); border: 1px solid var(--slx-border, #e4e4e7); margin-bottom: 8px; transition: border-color 0.15s; }
        .slx-admin-row:hover { border-color: var(--slx-border-strong, #d1d5db); }
        .slx-admin-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 600; }
        .slx-admin-badge--green { background: rgba(34, 197, 94, 0.12); color: #16a34a; }
        .slx-admin-badge--yellow { background: rgba(234, 179, 8, 0.12); color: #ca8a04; }
        .slx-admin-badge--red { background: rgba(239, 68, 68, 0.12); color: #dc2626; }
        .slx-admin-badge--blue { background: rgba(59, 130, 246, 0.12); color: #2563eb; }
        .slx-admin-badge--gray { background: rgba(113, 113, 122, 0.12); color: #71717a; }
        .slx-admin-badge--purple { background: rgba(139, 92, 246, 0.12); color: #7c3aed; }
        .slx-admin-avatar { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; font-weight: 700; font-size: 13px; color: #fff; flex-shrink: 0; }
        .slx-admin-empty { text-align: center; padding: 48px 24px; color: var(--slx-muted, #71717a); font-size: 14px; }
        .slx-admin-input { padding: 10px 14px; border-radius: var(--slx-radius-sm, 8px); border: 1px solid var(--slx-border, #e4e4e7); background: var(--slx-bg, #fff); color: var(--slx-ink, #16161d); font-size: 14px; font-family: var(--slx-font, inherit); outline: none; width: 100%; transition: border-color 0.15s; box-sizing: border-box; }
        .slx-admin-input:focus { border-color: var(--slx-accent, #5b5bd6); }
        .slx-admin-select { padding: 10px 14px; border-radius: var(--slx-radius-sm, 8px); border: 1px solid var(--slx-border, #e4e4e7); background: var(--slx-bg, #fff); color: var(--slx-ink, #16161d); font-size: 14px; font-family: var(--slx-font, inherit); outline: none; cursor: pointer; }
        .slx-admin-btn { padding: 10px 20px; border-radius: var(--slx-radius-sm, 8px); border: none; font-size: 14px; font-weight: 600; cursor: pointer; font-family: var(--slx-font, inherit); transition: all 0.15s; }
        .slx-admin-btn--primary { background: var(--slx-accent, #5b5bd6); color: #fff; }
        .slx-admin-btn--primary:hover { background: var(--slx-accent-hover, #4c4cc4); }
        .slx-admin-btn--primary:disabled { opacity: 0.6; cursor: not-allowed; }
        .slx-admin-btn--danger { background: transparent; color: var(--slx-danger, #d64550); border: 1px solid var(--slx-danger, #d64550); }
        .slx-admin-btn--danger:hover { background: rgba(214, 69, 80, 0.08); }
        .slx-admin-btn--warning { background: transparent; color: #ca8a04; border: 1px solid #ca8a04; }
        .slx-admin-btn--warning:hover { background: rgba(202, 138, 4, 0.08); }
        .slx-admin-btn--ghost { background: transparent; color: var(--slx-muted, #71717a); border: 1px solid var(--slx-border, #e4e4e7); }
        .slx-admin-btn--ghost:hover { background: var(--slx-bg-subtle, #f4f4f5); }
        .slx-admin-btn--sm { padding: 4px 10px; font-size: 12px; }
        .slx-admin-create-form { display: flex; gap: 8px; align-items: end; flex-wrap: wrap; margin-bottom: 16px; }
        .slx-admin-create-field { display: flex; flex-direction: column; gap: 4px; }
        .slx-admin-create-label { font-size: 12px; font-weight: 600; color: var(--slx-muted, #71717a); text-transform: uppercase; letter-spacing: 0.5px; }
        .slx-admin-key-display { background: var(--slx-bg-subtle, #f4f4f5); border: 1px solid var(--slx-border, #e4e4e7); border-radius: var(--slx-radius-sm, 8px); padding: 12px 16px; margin-bottom: 16px; font-family: var(--slx-mono, monospace); font-size: 13px; word-break: break-all; color: var(--slx-ink, #16161d); }
        .slx-admin-loading { display: flex; justify-content: center; align-items: center; padding: 64px; }
        .slx-admin-spinner { width: 32px; height: 32px; border: 3px solid var(--slx-border, #e4e4e7); border-top-color: var(--slx-accent, #5b5bd6); border-radius: 50%; animation: slx-spin 0.6s linear infinite; }
        @keyframes slx-spin { to { transform: rotate(360deg); } }
        .slx-admin-error { background: rgba(214, 69, 80, 0.08); border: 1px solid rgba(214, 69, 80, 0.2); border-radius: var(--slx-radius-sm, 8px); padding: 12px 16px; margin-bottom: 16px; color: var(--slx-danger, #d64550); font-size: 14px; }
        .slx-admin-confirm-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: grid; place-items: center; z-index: 1000; }
        .slx-admin-confirm-box { background: var(--slx-bg, #fff); border-radius: var(--slx-radius-lg, 14px); padding: 24px; max-width: 400px; width: 90%; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
        .slx-admin-confirm-title { font-size: 16px; font-weight: 600; color: var(--slx-ink, #16161d); margin-bottom: 8px; }
        .slx-admin-confirm-msg { font-size: 14px; color: var(--slx-muted, #71717a); margin-bottom: 20px; }
        .slx-admin-confirm-actions { display: flex; gap: 8px; justify-content: flex-end; }
        .slx-admin-audit-action { font-family: var(--slx-mono, monospace); font-size: 12px; padding: 2px 6px; border-radius: 4px; }
        @media (max-width: 640px) {
          .slx-admin-grid { grid-template-columns: 1fr 1fr; }
          .slx-admin-tabs { width: 100%; overflow-x: auto; }
          .slx-admin-create-form { flex-direction: column; align-items: stretch; }
          .slx-admin-create-field { width: 100%; }
          .slx-admin-row { flex-direction: column; align-items: flex-start; gap: 8px; }
        }
      `}</style>

      {/* Confirm Dialog */}
      {confirmAction && (
        <div
          className="slx-admin-confirm-overlay"
          onClick={() => setConfirmAction(null)}
          onKeyDown={(e) => e.key === 'Escape' && setConfirmAction(null)}
          tabIndex={-1}
        >
          <div
            className="slx-admin-confirm-box"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <div className="slx-admin-confirm-title">Confirm Action</div>
            <div className="slx-admin-confirm-msg">
              {confirmAction.type === 'block' &&
                'Block this user? They will be signed out immediately.'}
              {confirmAction.type === 'unblock' &&
                'Unblock this user? They will be able to sign in again.'}
              {confirmAction.type === 'delete' &&
                'Delete this user permanently? This cannot be undone.'}
              {confirmAction.type === 'revokeAllSessions' &&
                'Revoke all sessions for this user? They will need to sign in again.'}
            </div>
            <div className="slx-admin-confirm-actions">
              <button
                type="button"
                className="slx-admin-btn slx-admin-btn--ghost"
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`slx-admin-btn ${confirmAction.type === 'delete' ? 'slx-admin-btn--danger' : confirmAction.type === 'block' ? 'slx-admin-btn--warning' : 'slx-admin-btn--primary'}`}
                onClick={() => {
                  if (confirmAction.type === 'block')
                    handleBlockUser(confirmAction.id);
                  else if (confirmAction.type === 'unblock')
                    handleUnblockUser(confirmAction.id);
                  else if (confirmAction.type === 'delete')
                    handleDeleteUser(confirmAction.id);
                  else if (confirmAction.type === 'revokeAllSessions')
                    handleRevokeAllSessions(confirmAction.id);
                }}
              >
                {confirmAction.type === 'block'
                  ? 'Block'
                  : confirmAction.type === 'delete'
                    ? 'Delete'
                    : confirmAction.type === 'unblock'
                      ? 'Unblock'
                      : 'Revoke All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          className="slx-admin-error"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            className="slx-admin-btn slx-admin-btn--ghost slx-admin-btn--sm"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="slx-admin-loading">
          <div className="slx-admin-spinner" />
        </div>
      ) : (
        <>
          <div style={{ marginBottom: 24 }}>
            <h1
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: 'var(--slx-ink, #16161d)',
                fontFamily: 'var(--slx-display, inherit)',
                margin: 0,
              }}
            >
              Admin Dashboard
            </h1>
            {project && (
              <p
                style={{
                  fontSize: 14,
                  color: 'var(--slx-muted, #71717a)',
                  marginTop: 4,
                }}
              >
                {project.name}
              </p>
            )}
          </div>

          <div className="slx-admin-tabs">
            {TABS.map((t) => (
              <button
                type="button"
                key={t.key}
                className={`slx-admin-tab ${tab === t.key ? 'slx-admin-tab--active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>

          {/* Overview */}
          {tab === 'overview' && stats && (
            <div className="slx-admin-grid">
              <div className="slx-admin-stat">
                <div className="slx-admin-stat-value">{stats.totalUsers}</div>
                <div className="slx-admin-stat-label">Total Users</div>
              </div>
              <div className="slx-admin-stat">
                <div className="slx-admin-stat-value">
                  {activeSessions.length}
                </div>
                <div className="slx-admin-stat-label">Active Sessions</div>
              </div>
              <div className="slx-admin-stat">
                <div className="slx-admin-stat-value">{keys.length}</div>
                <div className="slx-admin-stat-label">API Keys</div>
              </div>
              <div className="slx-admin-stat">
                <div className="slx-admin-stat-value">
                  {stats.verifiedUsers}
                </div>
                <div className="slx-admin-stat-label">Verified Users</div>
              </div>
              <div className="slx-admin-stat">
                <div className="slx-admin-stat-value">{stats.blockedUsers}</div>
                <div className="slx-admin-stat-label">Blocked Users</div>
              </div>
              <div className="slx-admin-stat">
                <div className="slx-admin-stat-value">{secretKeys.length}</div>
                <div className="slx-admin-stat-label">Secret Keys</div>
              </div>
            </div>
          )}

          {/* Users */}
          {tab === 'users' && (
            <div className="slx-admin-card">
              <div className="slx-admin-card-title">Users ({users.length})</div>
              {users.length === 0 ? (
                <div className="slx-admin-empty">No users found.</div>
              ) : (
                users.map((u) => (
                  <div key={u.id} className="slx-admin-row">
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 12 }}
                    >
                      <div
                        className="slx-admin-avatar"
                        style={{
                          background: `hsl(${(u.email.charCodeAt(0) * 37) % 360}, 55%, 50%)`,
                        }}
                      >
                        {initials(u)}
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 500,
                            color: 'var(--slx-ink, #16161d)',
                          }}
                        >
                          {displayName(u)}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--slx-muted, #71717a)',
                          }}
                        >
                          {u.email}
                        </div>
                      </div>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      {u.emailVerified ? (
                        <span className="slx-admin-badge slx-admin-badge--green">
                          Verified
                        </span>
                      ) : (
                        <span className="slx-admin-badge slx-admin-badge--yellow">
                          Unverified
                        </span>
                      )}
                      {u.blocked && (
                        <span className="slx-admin-badge slx-admin-badge--red">
                          Blocked
                        </span>
                      )}
                      {u.role === 'admin' && (
                        <span className="slx-admin-badge slx-admin-badge--purple">
                          Admin
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: 11,
                          color: 'var(--slx-muted, #71717a)',
                        }}
                      >
                        {timeAgo(u.createdAt)}
                      </span>
                      {u.blocked ? (
                        <button
                          type="button"
                          className="slx-admin-btn slx-admin-btn--ghost slx-admin-btn--sm"
                          onClick={() =>
                            setConfirmAction({
                              type: 'unblock',
                              id: u.id,
                              label: u.email,
                            })
                          }
                        >
                          Unblock
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="slx-admin-btn slx-admin-btn--warning slx-admin-btn--sm"
                          onClick={() =>
                            setConfirmAction({
                              type: 'block',
                              id: u.id,
                              label: u.email,
                            })
                          }
                        >
                          Block
                        </button>
                      )}
                      <button
                        type="button"
                        className="slx-admin-btn slx-admin-btn--ghost slx-admin-btn--sm"
                        onClick={() =>
                          setConfirmAction({
                            type: 'revokeAllSessions',
                            id: u.id,
                            label: displayName(u),
                          })
                        }
                      >
                        Revoke Sessions
                      </button>
                      <button
                        type="button"
                        className="slx-admin-btn slx-admin-btn--danger slx-admin-btn--sm"
                        onClick={() =>
                          setConfirmAction({
                            type: 'delete',
                            id: u.id,
                            label: u.email,
                          })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Sessions */}
          {tab === 'sessions' && (
            <div className="slx-admin-card">
              <div className="slx-admin-card-title">
                Sessions ({activeSessions.length} active)
              </div>
              {activeSessions.length === 0 ? (
                <div className="slx-admin-empty">No active sessions.</div>
              ) : (
                activeSessions.map((s) => {
                  const u = users.find((u) => u.id === s.userId);
                  return (
                    <div key={s.id} className="slx-admin-row">
                      <div>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 500,
                            color: 'var(--slx-ink, #16161d)',
                          }}
                        >
                          {u ? displayName(u) : `${s.userId.slice(0, 8)}...`}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--slx-muted, #71717a)',
                          }}
                        >
                          {s.userAgent
                            ? s.userAgent.slice(0, 50) +
                              (s.userAgent.length > 50 ? '...' : '')
                            : 'No user agent'}
                        </div>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <div style={{ textAlign: 'right' }}>
                          <div
                            style={{
                              fontSize: 12,
                              color: 'var(--slx-muted, #71717a)',
                            }}
                          >
                            Expires {timeAgo(s.expiresAt)}
                          </div>
                          {s.ipAddress && (
                            <div
                              style={{
                                fontSize: 11,
                                color: 'var(--slx-muted, #a1a1aa)',
                              }}
                            >
                              {s.ipAddress}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          className="slx-admin-btn slx-admin-btn--danger slx-admin-btn--sm"
                          onClick={() => handleRevokeSession(s.id)}
                        >
                          Revoke
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Keys */}
          {tab === 'keys' && (
            <div className="slx-admin-card">
              <div className="slx-admin-card-title">
                API Keys ({keys.length})
              </div>
              <div className="slx-admin-create-form">
                <div
                  className="slx-admin-create-field"
                  style={{ flex: 2, minWidth: 160 }}
                >
                  <label
                    className="slx-admin-create-label"
                    htmlFor="slx-admin-key-name"
                  >
                    Name
                  </label>
                  <input
                    id="slx-admin-key-name"
                    className="slx-admin-input"
                    placeholder="e.g. Production Key"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateKey()}
                  />
                </div>
                <div
                  className="slx-admin-create-field"
                  style={{ minWidth: 120 }}
                >
                  <label
                    className="slx-admin-create-label"
                    htmlFor="slx-admin-key-type"
                  >
                    Type
                  </label>
                  <select
                    id="slx-admin-key-type"
                    className="slx-admin-select"
                    value={newKeyType}
                    onChange={(e) =>
                      setNewKeyType(e.target.value as 'publishable' | 'secret')
                    }
                  >
                    <option value="secret">Secret (sk)</option>
                    <option value="publishable">Publishable (pk)</option>
                  </select>
                </div>
                <div
                  className="slx-admin-create-field"
                  style={{ minWidth: 180 }}
                >
                  <span className="slx-admin-create-label">
                    Project environment
                  </span>
                  <span className="slx-admin-hint">
                    Keys use the project&apos;s current test/live mode.
                  </span>
                </div>
                <button
                  type="button"
                  className="slx-admin-btn slx-admin-btn--primary"
                  onClick={handleCreateKey}
                  disabled={creatingKey || !newKeyName.trim()}
                  style={{ alignSelf: 'end' }}
                >
                  {creatingKey ? 'Creating...' : 'Create Key'}
                </button>
              </div>

              {createdKeyValue && (
                <div
                  className="slx-admin-key-display"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>{createdKeyValue}</span>
                  <button
                    type="button"
                    className="slx-admin-btn slx-admin-btn--ghost slx-admin-btn--sm"
                    style={{ flexShrink: 0, marginLeft: 12 }}
                    onClick={() => {
                      navigator.clipboard.writeText(createdKeyValue);
                    }}
                  >
                    Copy
                  </button>
                </div>
              )}

              {keys.length === 0 ? (
                <div className="slx-admin-empty">
                  No API keys. Create one above.
                </div>
              ) : (
                keys.map((k) => (
                  <div key={k.id} className="slx-admin-row">
                    <div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          color: 'var(--slx-ink, #16161d)',
                        }}
                      >
                        {k.name}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--slx-muted, #71717a)',
                          fontFamily: 'var(--slx-mono, monospace)',
                        }}
                      >
                        {k.prefix}...
                      </div>
                    </div>
                    <div
                      style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                    >
                      <span
                        className={`slx-admin-badge ${k.type === 'secret' ? 'slx-admin-badge--red' : 'slx-admin-badge--blue'}`}
                      >
                        {k.type}
                      </span>
                      <span className="slx-admin-badge slx-admin-badge--gray">
                        project?.environment ?? 'test'
                      </span>
                      {k.lastUsedAt && (
                        <span
                          style={{
                            fontSize: 11,
                            color: 'var(--slx-muted, #71717a)',
                          }}
                        >
                          Used {timeAgo(k.lastUsedAt)}
                        </span>
                      )}
                      <button
                        type="button"
                        className="slx-admin-btn slx-admin-btn--danger slx-admin-btn--sm"
                        onClick={() => handleRevokeKey(k.id)}
                      >
                        Revoke
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Audit Log */}
          {tab === 'audit' && (
            <div className="slx-admin-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16,
                }}
              >
                <div className="slx-admin-card-title" style={{ margin: 0 }}>
                  Audit Log ({auditTotal} entries)
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    className="slx-admin-select"
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    style={{ fontSize: 13, padding: '6px 10px' }}
                  >
                    <option value="">All actions</option>
                    {AUDIT_ACTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="slx-admin-btn slx-admin-btn--ghost slx-admin-btn--sm"
                    onClick={loadAuditLogs}
                  >
                    Refresh
                  </button>
                </div>
              </div>
              {auditLogs.length === 0 ? (
                <div className="slx-admin-empty">No audit logs found.</div>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="slx-admin-row"
                    style={{ alignItems: 'flex-start' }}
                  >
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          alignItems: 'center',
                          marginBottom: 4,
                        }}
                      >
                        <span
                          className="slx-admin-audit-action"
                          style={{
                            background: log.action.includes('blocked')
                              ? 'rgba(239,68,68,0.12)'
                              : log.action.includes('signed_in')
                                ? 'rgba(34,197,94,0.12)'
                                : log.action.includes('created')
                                  ? 'rgba(59,130,246,0.12)'
                                  : log.action.includes('revoked')
                                    ? 'rgba(234,179,8,0.12)'
                                    : 'rgba(113,113,122,0.12)',
                            color: log.action.includes('blocked')
                              ? '#dc2626'
                              : log.action.includes('signed_in')
                                ? '#16a34a'
                                : log.action.includes('created')
                                  ? '#2563eb'
                                  : log.action.includes('revoked')
                                    ? '#ca8a04'
                                    : '#71717a',
                          }}
                        >
                          {log.action}
                        </span>
                        {log.userId && (
                          <span
                            style={{
                              fontSize: 11,
                              color: 'var(--slx-muted, #a1a1aa)',
                            }}
                          >
                            by {log.userId.slice(0, 8)}...
                          </span>
                        )}
                      </div>
                      {log.metadata && (
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--slx-muted, #71717a)',
                            fontFamily: 'var(--slx-mono, monospace)',
                          }}
                        >
                          {JSON.stringify(log.metadata)}
                        </div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--slx-muted, #71717a)',
                        }}
                      >
                        {timeAgo(log.createdAt)}
                      </div>
                      {log.ipAddress && (
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--slx-muted, #a1a1aa)',
                          }}
                        >
                          {log.ipAddress}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
