import { BookOpen } from 'lucide-react';
import { Suspense, lazy, useEffect } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
} from 'react-router-dom';
import { AdminLayout } from './components/AdminLayout';
import { Logo } from './components/marketing';
const CheckoutSuccess = lazy(() => import('./pages/CheckoutSuccess'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
import About from './pages/About';
import Landing from './pages/Landing';
const Login = lazy(() => import('./pages/Login'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Projects = lazy(() => import('./pages/Projects'));
const UiKit = lazy(() => import('./pages/UiKit'));
import { useAuth } from './store/auth';

const AuthDesigns = lazy(() => import('./pages/AuthDesigns'));

const Docs = lazy(() => import('./pages/Docs'));
const DocPage = lazy(() => import('./pages/DocPage'));

function RequireAuth() {
  const { user, ready, error, hydrate } = useAuth();

  useEffect(() => {
    if (!ready) void hydrate();
  }, [ready, hydrate]);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="size-8 rounded-full border-2 border-[#e4e6eb] border-t-black animate-spin" />
      </div>
    );
  }
  if (error)
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-semibold">Unable to verify your session</h1>
        <p role="alert" className="max-w-md text-sm text-[#65766d]">
          {error}
        </p>
        <button
          type="button"
          className="rounded-lg bg-[#20583e] px-5 py-3 text-white"
          onClick={() => void hydrate()}
        >
          Retry connection
        </button>
        <Link to="/login">Back to sign in</Link>
      </main>
    );
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function NotFound() {
  return (
    <div className="min-h-screen bg-[#0b0b10] text-white flex flex-col items-center justify-center gap-3 px-4 text-center overflow-x-clip">
      <div className="font-mono text-[12px] font-bold uppercase tracking-[0.2em] text-white/40">
        404 — lost in the stack
      </div>
      <div className="font-display text-[72px] sm:text-[120px] font-extrabold leading-none tracking-tight">
        4<span className="text-gradient">0</span>4
      </div>
      <p className="max-w-[380px] text-[13.5px] leading-relaxed text-white/55">
        This page does not exist. The admin panel and docs are one click away.
      </p>
      <div className="mt-2 flex gap-2">
        <a
          href="/admin"
          className="rounded-full bg-white px-5 py-2.5 text-[13px] font-bold text-[#0b0b10] hover:bg-white/85"
        >
          Go to admin
        </a>
        <a
          href="/docs"
          className="rounded-full border border-white/20 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-white/10"
        >
          Docs
        </a>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<output className="p-8">Loading page…</output>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/about" element={<About />} />
          <Route path="/login" element={<Login />} />
          <Route path="/checkout/success" element={<CheckoutSuccess />} />
          <Route path="/pay" element={<CheckoutPage />} />
          <Route path="/pay/" element={<CheckoutPage />} />
          <Route path="/docs" element={<DocsStandalone />} />
          <Route path="/docs/:slug" element={<DocStandalone />} />
          <Route path="/ui" element={<UiKit />} />
          <Route path="/ui/designs" element={<AuthDesigns />} />
          <Route element={<RequireAuth />}>
            <Route element={<AdminLayout />}>
              <Route path="/admin" element={<Projects />} />
              <Route path="/admin/projects/:id" element={<ProjectDetail />} />
              <Route path="/admin/docs" element={<Docs />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

/** Public docs shell — same content, minimal topbar, no auth required. */
function DocsStandalone() {
  return (
    <div className="min-h-screen bg-[#fafafa]">
      <div className="sticky top-0 z-30 border-b border-[#e4e6eb] bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 py-3 flex items-center gap-2">
          <Link to="/" className="flex items-center gap-2">
            <Logo size={32} />
            <span className="text-[14px] font-bold">SlyxUp Docs</span>
          </Link>
          <Link
            to="/admin"
            className="ml-auto flex items-center gap-1.5 rounded-full bg-black text-white px-4 py-2 text-[12.5px] font-semibold"
          >
            <BookOpen className="size-3.5" /> Open admin
          </Link>
          <Link
            to="/ui"
            className="flex items-center gap-1.5 rounded-full border border-[#e4e6eb] px-4 py-2 text-[12.5px] font-semibold"
          >
            UI Kit
          </Link>
        </div>
      </div>
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8 py-6 sm:py-8">
        <Docs />
      </div>
    </div>
  );
}

/** Single doc page shell — breadcrumb + sidebar + TOC live inside DocPage. */
function DocStandalone() {
  return (
    <div className="min-h-screen bg-[#fafafa]">
      <div className="sticky top-0 z-30 border-b border-[#e4e6eb] bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8 py-3 flex items-center gap-2">
          <Link to="/" className="flex items-center gap-2">
            <Logo size={32} />
            <span className="text-[14px] font-bold">SlyxUp Docs</span>
          </Link>
          <Link
            reloadDocument
            to="/docs"
            className="ml-auto rounded-full border border-[#e4e6eb] px-4 py-2 text-[12.5px] font-semibold"
          >
            All docs
          </Link>
          <Link
            to="/ui"
            className="flex items-center gap-1.5 rounded-full border border-[#e4e6eb] px-4 py-2 text-[12.5px] font-semibold"
          >
            UI Kit
          </Link>
        </div>
      </div>
      <DocPage />
    </div>
  );
}
