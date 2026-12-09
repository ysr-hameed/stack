import { ArrowRight, Check, ChevronLeft, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Seo } from '../components/Seo';
import { Logo } from '../components/marketing';
import { Alert, Button, Input, Label } from '../components/ui';
import { forgotPassword } from '../lib/api';
import { useAuth } from '../store/auth';

const POINTS = [
  'Projects with isolated data',
  'Keys, domains & billing live',
  'Docs to integrate in minutes',
];

export default function Login() {
  const { user, ready, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [forgotSent, setForgotSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const requestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const r = await forgotPassword(email);
    setBusy(false);
    if (!r.ok) {
      setError(r.error || 'Unable to send reset email');
      return;
    }
    setForgotSent(true);
  };

  if (ready && user) return <Navigate to="/admin" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const r = await login(email, password);
    setBusy(false);
    if (!r.ok) {
      setError(r.error || 'Sign in failed');
      return;
    }
    navigate('/admin', { replace: true });
  };

  return (
    <div className="login-shell min-h-screen bg-white text-[#202c39] flex flex-col lg:grid lg:grid-cols-[1fr_1.05fr] overflow-x-clip">
      <Seo
        title="Sign in"
        description="Sign in to the SlyxUp admin panel to manage projects, users, keys, domains and billing."
        path="/login"
        robots="noindex, follow"
      />
      <aside className="login-brand-panel">
        <Link to="/" className="login-wordmark">
          <Logo size={36} />
          <span>SlyxUp / Workspace</span>
        </Link>
        <div className="login-intro">
          <span className="login-eyebrow">Your platform, in focus</span>
          <h1>
            A clear view.
            <br />A little more control.
          </h1>
          <p>
            One workspace for your products, the people using them, and the
            business you’re building.
          </p>
          <div className="login-feature-list">
            {POINTS.map((point) => (
              <div key={point}>
                <Check className="size-4" />
                {point}
              </div>
            ))}
          </div>
        </div>
        <div className="login-bottom">
          <span>Built for people who build.</span>
          <Link reloadDocument to="/docs">
            Explore the docs ↗
          </Link>
        </div>
      </aside>

      {/* Form panel */}
      <div className="relative flex items-center justify-center bg-[#fafafa] px-4 sm:px-8 py-10 lg:py-0 min-w-0">
        <div className="w-full max-w-[380px] min-w-0 rise rise-2">
          <h2 className="font-display text-[24px] font-bold">
            {mode === 'login' ? 'Welcome back' : 'Set a password'}
          </h2>
          <p className="mt-1 text-[13.5px] text-[#71717a]">
            {mode === 'login' ? (
              <>
                Sign in to open your projects.{' '}
                <Link
                  reloadDocument
                  to="/docs"
                  className="font-medium text-black underline underline-offset-4"
                >
                  New here? Read the docs
                </Link>
              </>
            ) : (
              'If you signed up with Google or GitHub, use this form to create an email password.'
            )}
          </p>
          {mode === 'forgot' && forgotSent ? (
            <div className="mt-6 rounded-xl border border-black/[0.08] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
              <p className="text-[14px] leading-relaxed text-[#3f3f46]">
                If an account exists for <strong>{email}</strong>, a password
                reset link is on its way. The link lets an OAuth-only account
                create a password.
              </p>
              <button
                type="button"
                className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold underline underline-offset-4"
                onClick={() => {
                  setMode('login');
                  setForgotSent(false);
                }}
              >
                <ChevronLeft className="size-4" /> Back to sign in
              </button>
            </div>
          ) : (
            <form
              onSubmit={mode === 'login' ? submit : requestPasswordReset}
              className="mt-6 rounded-xl border border-black/[0.08] bg-white p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] min-w-0"
            >
              <div className="min-w-0">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {mode === 'login' && (
                <div className="min-w-0">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}
              {error && <Alert>{error}</Alert>}
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={busy}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <>
                    {mode === 'login' ? 'Continue' : 'Send reset link'}
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
              {mode === 'login' ? (
                <button
                  type="button"
                  className="w-full text-center text-[12.5px] font-medium text-[#52525b] underline underline-offset-4"
                  onClick={() => {
                    setError(null);
                    setForgotSent(false);
                    setMode('forgot');
                  }}
                >
                  Forgot password or signed up with Google/GitHub?
                </button>
              ) : (
                <button
                  type="button"
                  className="w-full text-center text-[12.5px] font-medium text-[#52525b] underline underline-offset-4"
                  onClick={() => {
                    setError(null);
                    setMode('login');
                  }}
                >
                  Back to sign in
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
