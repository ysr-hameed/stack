import {
  ArrowUpRight,
  Blocks,
  BookOpen,
  DatabaseBackup,
  FolderKanban,
  KeyRound,
  LogOut,
  Menu,
} from 'lucide-react';
import { type ComponentType, type FormEvent, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { changePassword } from '../lib/api';
import { useAuth } from '../store/auth';
import { Logo } from './marketing';
import { Alert, Button, Dialog, Input, Label } from './ui';

function SideLink({
  to,
  end,
  icon: Icon,
  label,
  onNavigate,
}: {
  to: string;
  end?: boolean;
  icon: ComponentType<{ className?: string }>;
  label: string;
  onNavigate?: () => void;
}) {
  return (
    <NavLink
      to={to}
      reloadDocument={to.startsWith('/docs')}
      onClick={onNavigate}
      end={end}
      className="nav-item"
      style={({ isActive }) =>
        isActive
          ? {
              background: '#e9eef5',
              color: '#254467',
              fontWeight: 600,
            }
          : undefined
      }
    >
      <Icon className="size-4" /> {label}
    </NavLink>
  );
}

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);

  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const out = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    const result = await logout();
    setLoggingOut(false);
    if (!result.ok) {
      setLogoutError(result.error || 'Sign-out failed. Please retry.');
      return;
    }
    navigate('/login', { replace: true });
  };

  const openPasswordDialog = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setPasswordSuccess(false);
    setPasswordOpen(true);
  };

  const closePasswordDialog = () => {
    if (passwordBusy) return;
    setPasswordOpen(false);
  };

  const submitPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    setPasswordBusy(true);
    const result = await changePassword(currentPassword, newPassword);
    setPasswordBusy(false);
    if (!result.ok) {
      setPasswordError(result.error || 'Unable to change password.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordSuccess(true);
  };

  const navigation = (
    <>
      <p className="px-3 pt-5 pb-2 text-[10px] font-semibold uppercase tracking-[.16em] text-[#637080]">
        Workspace
      </p>
      <SideLink
        onNavigate={() => setMenuOpen(false)}
        to="/admin"
        end
        icon={FolderKanban}
        label="Projects"
      />
      <a
        className="nav-item"
        href="https://github.com/ysr-hameed/stack/actions/workflows/backups.yml"
        target="_blank"
        rel="noopener noreferrer"
        title="Open GitHub Actions, then choose Run workflow. Repository write access required."
      >
        <DatabaseBackup className="size-4" /> Run manual backup
        <ArrowUpRight className="ml-auto size-3" />
      </a>
      <p className="px-3 pt-7 pb-2 text-[10px] font-semibold uppercase tracking-[.16em] text-[#637080]">
        Build with SlyxUp
      </p>
      <SideLink
        onNavigate={() => setMenuOpen(false)}
        to="/docs"
        icon={BookOpen}
        label="Documentation"
      />
      <SideLink
        onNavigate={() => setMenuOpen(false)}
        to="/ui"
        end
        icon={Blocks}
        label="Components"
      />
      <SideLink
        onNavigate={() => setMenuOpen(false)}
        to="/ui/designs"
        icon={ArrowUpRight}
        label="Auth design studio"
      />
    </>
  );
  const account = (
    <div className="rounded-xl border border-[#dfe5eb] bg-white p-3">
      <div className="flex items-center gap-3 min-w-0 mb-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#314b67] text-sm font-semibold text-white">
          {(user?.name || user?.email || '?')[0]?.toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {user?.name || 'Your account'}
          </p>
          <p className="truncate text-xs text-[#637080]">{user?.email}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setMenuOpen(false);
          openPasswordDialog();
        }}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-3 text-xs text-[#4d6075] hover:bg-[#f4f6f9]"
      >
        <KeyRound className="size-4" />
        Change password
      </button>
      <button
        type="button"
        disabled={loggingOut}
        onClick={() => void out()}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-3 text-xs text-[#4d6075] hover:bg-[#f4f6f9]"
      >
        <LogOut className="size-4" />
        {loggingOut ? 'Signing out…' : 'Sign out'}
      </button>
      {logoutError && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {logoutError}
        </p>
      )}
    </div>
  );
  return (
    <div className="console-shell min-h-screen bg-[#f4f6f9] text-[#202c39] lg:flex">
      <aside className="hidden lg:flex w-[216px] shrink-0 flex-col border-r border-[#dfe5eb] bg-white sticky top-0 h-screen">
        <div className="flex items-center gap-3 px-6 py-7">
          <Logo size={34} />
          <div>
            <p className="text-base font-semibold tracking-tight">SlyxUp</p>
            <p className="text-[11px] text-[#637080]">Platform console</p>
          </div>
        </div>
        <nav aria-label="Workspace navigation" className="px-3">
          {navigation}
        </nav>
        <div className="mt-auto p-4">{account}</div>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#dfe5eb] bg-white/95 px-5 sm:px-8 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="lg:hidden rounded-lg border border-[#dfe5eb] bg-white p-3"
            >
              <Menu className="size-4" />
            </button>
            <span className="text-xs text-[#637080]">
              Workspace <span className="px-2 text-[#a2afa6]">/</span>{' '}
              <span className="font-medium text-[#202c39]">Console</span>
            </span>
          </div>
          <NavLink
            reloadDocument
            to="/docs/quickstart"
            className="flex items-center gap-2 text-xs font-medium text-[#4d6075]"
          >
            Integration guide
            <ArrowUpRight className="size-3.5" />
          </NavLink>
        </header>
        <main className="mx-auto max-w-[1600px] px-4 sm:px-7 py-6 sm:py-8">
          <Outlet />
        </main>
      </div>
      <Dialog
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Your workspace"
      >
        <nav aria-label="Mobile workspace navigation">{navigation}</nav>
        <div className="mt-6">{account}</div>
      </Dialog>
      <Dialog
        open={passwordOpen}
        onClose={closePasswordDialog}
        title="Change password"
        desc="Use your current password, then choose a new password with at least 8 characters."
      >
        <form onSubmit={submitPasswordChange} className="space-y-4">
          <div>
            <Label htmlFor="current-admin-password">Current password</Label>
            <Input
              id="current-admin-password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="new-admin-password">New password</Label>
            <Input
              id="new-admin-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="confirm-admin-password">Confirm new password</Label>
            <Input
              id="confirm-admin-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </div>
          {passwordError && <Alert>{passwordError}</Alert>}
          {passwordSuccess && (
            <Alert tone="green">
              Password changed. Your current session remains active.
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={closePasswordDialog}
              disabled={passwordBusy}
            >
              Close
            </Button>
            <Button type="submit" disabled={passwordBusy}>
              {passwordBusy ? 'Updating…' : 'Update password'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
