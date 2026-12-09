import { SlyxupClient } from '@slyxup/core';
import {
  ACCENTS,
  type AccentName,
  Appearance,
  AuthContext,
  type AuthLayout,
  AuthPage,
  type AuthPageDesign,
  BillingPortal,
  CopyField,
  CouponField,
  type Density,
  type DesignVariant,
  EmailVerification,
  EmptyState,
  FONTS,
  ForgotPassword,
  OtpInput,
  PasswordField,
  PasswordStrength,
  PlanCard,
  PricingTable,
  type PrimaryStyle,
  RefundRequestForm,
  ResetPassword,
  SettingsRow,
  SettingsSection,
  SignIn,
  SignUp,
  SocialButtons,
  type ThemeMode,
  UserButton,
} from '@slyxup/ui';
import { Component, type ReactNode, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CodeBlock } from '../components/CodeBlock';
import { Seo } from '../components/Seo';
import { Logo } from '../components/marketing';
import { Input } from '../components/ui';

const UI_VERSION = '3.4 preview';

const DEMO_PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    amount: 0,
    currency: 'USD',
    interval: 'month' as const,
    trialDays: null,
    features: ['1 project', 'Email + OAuth', 'Community support'],
    isPopular: false,
  },
  {
    id: 'scale',
    name: 'Scale',
    amount: 1900,
    currency: 'USD',
    interval: 'month' as const,
    trialDays: 14,
    features: ['5 projects', 'Billing & webhooks', '100k requests'],
    isPopular: true,
  },
  {
    id: 'pro',
    name: 'Pro',
    amount: 4900,
    currency: 'USD',
    interval: 'month' as const,
    trialDays: null,
    features: ['Unlimited projects', 'Audit history', 'Priority support'],
    isPopular: false,
  },
];

const DEMO_SUB = {
  id: 'sub_demo',
  status: 'active',
  currentPeriodEnd: '2026-10-04',
  cancelAtPeriodEnd: false,
};
const DEMO_INVOICES = [
  {
    id: 'in_1',
    amount: 1900,
    currency: 'USD',
    status: 'paid' as const,
    billedAt: '2026-09-04',
  },
  {
    id: 'in_2',
    amount: 1900,
    currency: 'USD',
    status: 'paid' as const,
    billedAt: '2026-08-04',
  },
];

class DemoBoundary extends Component<
  { children: ReactNode; label: string },
  { failed: boolean; message: string }
> {
  state = { failed: false, message: '' };
  static getDerivedStateFromError(e: unknown) {
    return {
      failed: true,
      message: e instanceof Error ? e.message : String(e),
    };
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="rounded-xl border border-dashed border-red-300 bg-red-50/50 p-6 text-center">
          <div className="text-[12.5px] font-bold text-red-700">
            {this.props.label} failed to render
          </div>
          <div className="mt-1 font-mono text-[11px] text-red-600 break-all">
            {this.state.message}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ── Interactive demos (module level so hooks stay legal) ── */

function PasswordStrengthDemo() {
  const [pw, setPw] = useState('slyxup-2026!');
  return (
    <div className="mx-auto max-w-[360px] space-y-1">
      <Input
        type="password"
        value={pw}
        onChange={(e) => setPw(e.target.value)}
        placeholder="Type a password"
      />
      <PasswordStrength password={pw} />
    </div>
  );
}

function OtpDemo() {
  const [done, setDone] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-[360px]">
      <OtpInput onComplete={(c) => setDone(c)} />
      <div className="mt-3 text-center font-mono text-[12px] text-[#63666f] h-4">
        {done ? `completed: ${done}` : 'fill all 6 boxes'}
      </div>
    </div>
  );
}

function StandalonePasswordDemo() {
  const [pw, setPw] = useState('');
  return (
    <div className="mx-auto max-w-[360px]">
      <PasswordField
        id="demo-pw"
        value={pw}
        onChange={setPw}
        placeholder="••••••••"
      />
    </div>
  );
}

/* ── Registry ── */

interface Item {
  id: string;
  name: string;
  desc: string;
  code: string;
  props: Array<[string, string, string]>;
  demo?: ReactNode;
  demoNote?: string;
  wide?: boolean;
}

const GROUPS: Array<{ label: string; items: Item[] }> = [
  {
    label: 'Auth pages',
    items: [
      {
        id: 'signin',
        name: 'SignIn',
        desc: 'Email/password, optional OAuth and two-factor challenges. This visual preview does not submit credentials.',
        code: 'import { SignIn } from "@slyxup/ui"\n\n<SignIn layout="split" social username\n  onSuccess={() => window.location.assign("/account")} />',
        props: [
          ['social', 'boolean', 'true'],
          ['layout', 'centered | split | minimal', 'centered'],
          ['username', 'boolean', 'false'],
          ['onSuccess', '() => void', '—'],
          ['brandTitle/Sub/Points', 'split panel', 'defaults'],
        ],
        demo: null,
        wide: false,
      },
      {
        id: 'signup',
        name: 'SignUp',
        desc: 'Registration with verification states. The username field is real — passed to signUp when filled.',
        code: 'import { SignUp } from "@slyxup/ui"\n\n<SignUp layout="split" username\n  onSuccess={() => window.location.assign("/verify")} />',
        props: [
          ['social', 'boolean', 'true'],
          ['layout', 'centered | split | minimal', 'centered'],
          ['username', 'boolean', 'true'],
          ['onSuccess / onSignInClick', 'callbacks', '—'],
        ],
        demo: null,
        wide: false,
      },
    ],
  },
  {
    label: 'Password flows',
    items: [
      {
        id: 'forgot',
        name: 'ForgotPassword',
        desc: 'Reset-email request with cooldown handling.',
        code: 'import { ForgotPassword } from "@slyxup/ui"\n\n<ForgotPassword onBackToSignIn={() => window.location.assign("/sign-in")} />',
        props: [
          ['apiUrl?', 'string', 'provider url'],
          ['onSuccess?', '() => void', '—'],
          ['onBackToSignIn?', '() => void', '—'],
        ],
        demo: <ForgotPassword />,
      },
      {
        id: 'reset',
        name: 'ResetPassword',
        desc: 'Token-based reset (token comes from the email link). Demo token shows the validation flow.',
        code: 'import { ResetPassword } from "@slyxup/ui"\n\n<ResetPassword token={searchParams.token} />',
        props: [
          ['token*', 'string', '—'],
          ['apiUrl?', 'string', '—'],
          ['onSuccess?', '() => void', '—'],
        ],
        demo: <ResetPassword token="demo-token" />,
      },
      {
        id: 'verify',
        name: 'EmailVerification',
        desc: 'Without a token it shows the resend form; with ?token it verifies.',
        code: 'import { EmailVerification } from "@slyxup/ui"\n\n<EmailVerification token={searchParams.token} />',
        props: [
          ['token?', 'string', '—'],
          ['apiUrl?', 'string', '—'],
          ['onSuccess?', '() => void', '—'],
        ],
        demo: <EmailVerification />,
      },
    ],
  },
  {
    label: 'Form primitives',
    items: [
      {
        id: 'pwfield',
        name: 'PasswordField',
        desc: 'Password input with reveal toggle. Drop into any custom form.',
        code: 'import { PasswordField } from "@slyxup/ui"\n\n<PasswordField id="pw" value={pw} onChange={setPw}\n  required minLength={8} />',
        props: [
          ['id* / value* / onChange*', 'string', '—'],
          ['showToggle', 'boolean', 'true'],
          [
            'autoComplete / placeholder / required / minLength',
            'input attrs',
            '—',
          ],
        ],
        demo: <StandalonePasswordDemo />,
      },
      {
        id: 'pwstrength',
        name: 'PasswordStrength',
        desc: 'Live meter scored by length + variety. Type above — plus a pure passwordScore() helper for validation.',
        code: 'import { PasswordStrength, passwordScore } from "@slyxup/ui"\n\n<PasswordStrength password={pw} />\nif (passwordScore(pw) < 2) return "Pick something stronger"',
        props: [
          ['password*', 'string', '—'],
          ['showLabel', 'boolean', 'true'],
        ],
        demo: <PasswordStrengthDemo />,
      },
      {
        id: 'otp',
        name: 'OtpInput',
        desc: 'One-time-code boxes with paste + arrow-key navigation. Fill all six to fire onComplete.',
        code: 'import { OtpInput } from "@slyxup/ui"\n\n<OtpInput length={6} onComplete={(code) => verify(code)} />',
        props: [
          ['length', 'number', '6'],
          ['value? / onChange?', 'controlled', '—'],
          ['onComplete?', '(code) => void', '—'],
          ['autoFocus? / disabled? / label?', '—', '—'],
        ],
        demo: <OtpDemo />,
      },
      {
        id: 'copy',
        name: 'CopyField',
        desc: 'Masked value + copy button. Built for API keys, tokens, webhook secrets.',
        code: 'import { CopyField } from "@slyxup/ui"\n\n<CopyField label="Secret key" value="sk_abc123..." />',
        props: [
          ['value*', 'string', '—'],
          ['label?', 'string', '—'],
          ['masked', 'boolean', 'true'],
        ],
        demo: (
          <div className="mx-auto max-w-[360px]">
            <CopyField label="Secret key" value="sk_9f2c7d4a1b5e8f0a3c6d" />
          </div>
        ),
      },
      {
        id: 'empty',
        name: 'EmptyState',
        desc: 'Friendly placeholder for empty lists and results.',
        code: 'import { EmptyState } from "@slyxup/ui"\n\n<EmptyState title="No keys yet"\n  desc="Create one to get started."\n  action={<button>Create key</button>} />',
        props: [
          ['title*', 'string', '—'],
          ['desc?', 'string', '—'],
          ['action? / icon?', 'ReactNode', '—'],
        ],
        demo: (
          <EmptyState title="No keys yet" desc="Create one to get started." />
        ),
      },
    ],
  },
  {
    label: 'Social & billing',
    items: [
      {
        id: 'social',
        name: 'SocialButtons',
        desc: 'Google / GitHub OAuth redirect buttons. Clicking leaves for the OAuth start URL.',
        code: 'import { SocialButtons } from "@slyxup/ui"\n\n<SocialButtons providers={["google", "github"]} />',
        props: [
          ['providers', 'google | github[]', 'both'],
          ['basePath?', 'string', 'provider url'],
        ],
        demo: <SocialButtons />,
      },
      {
        id: 'pricing',
        name: 'PricingTable',
        desc: 'Plans grid with popular badge. Same shape as GET /v1/billing/plans.',
        code: 'import { PricingTable } from "@slyxup/ui"\n\nconst plans = await billing.listPlans(projectId)\n<PricingTable plans={plans} onSelect={(p) => checkout(p.id)} />',
        props: [
          ['plans*', 'Plan[]', '—'],
          ['onSelect?', '(plan) => void', '—'],
          ['loading?', 'boolean', '—'],
        ],
        demo: <PricingTable plans={DEMO_PLANS} />,
        wide: true,
      },
      {
        id: 'portal',
        name: 'BillingPortal',
        desc: 'Current plan + invoices + cancel. Pure props — no session needed.',
        code: 'import { BillingPortal } from "@slyxup/ui"\n\nconst subscription = await billing.getSubscription(projectId)\nconst invoices = await billing.listInvoices()\n<BillingPortal subscription={subscription} invoices={invoices} />',
        props: [
          ['subscription', 'Subscription | null', '—'],
          ['invoices', 'Invoice[]', '—'],
          ['onCancel?', '() => void', '—'],
        ],
        demo: (
          <BillingPortal subscription={DEMO_SUB} invoices={DEMO_INVOICES} />
        ),
        wide: true,
      },
    ],
  },
  {
    label: 'Account & admin',
    items: [
      {
        id: 'userbutton',
        name: 'UserButton',
        desc: 'Avatar + dropdown (profile, sign out). Signed out here, so it shows the fallback initial.',
        code: 'import { UserButton } from "@slyxup/ui"\n\n<UserButton onProfileClick={() => setProfileOpen(true)} />',
        props: [['onProfileClick?', '() => void', '—']],
        demo: (
          <div className="flex justify-center py-4">
            <UserButton />
          </div>
        ),
      },
      {
        id: 'profile',
        name: 'UserProfile',
        desc: 'Full account modal (profile, security, 2FA, billing) — needs a signed-in session, so it renders nothing on this public page. Code below works in any authenticated app.',
        code: 'import { UserProfile } from "@slyxup/ui"\n\n<UserProfile modal={false} onClose={() => setOpen(false)} />',
        props: [
          ['modal', 'boolean', 'true'],
          ['onClose?', '() => void', '—'],
          ['onDeleted?', '() => void', '—'],
        ],
      },
    ],
  },
];

function CouponDemo() {
  const [value, setValue] = useState('WELCOME');
  return <CouponField value={value} onChange={setValue} />;
}
function SettingsDemo() {
  const [enabled, setEnabled] = useState(true);
  return (
    <SettingsSection
      title="Email preferences"
      description="Choose what reaches your inbox."
    >
      <SettingsRow
        title="Product updates"
        description="Release notes and useful improvements."
        htmlFor="preview-updates"
      >
        <input
          id="preview-updates"
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
      </SettingsRow>
    </SettingsSection>
  );
}
GROUPS.push({
  label: 'Compose your product',
  items: [
    {
      id: 'plan-card',
      name: 'PlanCard',
      desc: 'An individual pricing card with your own checkout action.',
      code: '<PlanCard plan={plan} onSelect={() => startCheckout(plan.id)} />',
      props: [
        ['plan', 'PlanCardPlan', 'required'],
        ['theme', 'SlyxUpTheme', 'optional'],
      ],
      demo: <PlanCard plan={DEMO_PLANS[1]} />,
    },
    {
      id: 'coupon',
      name: 'CouponField',
      desc: 'A controlled promo field. Eligibility is checked by your checkout request, not on every keystroke.',
      code: '<CouponField value={code} onChange={setCode} />\n<CheckoutButton planId={plan.id} couponCode={code} />',
      props: [
        ['value', 'string', 'required'],
        ['onChange', '(value) => void', 'required'],
        ['error', 'string', 'optional'],
      ],
      demo: <CouponDemo />,
    },
    {
      id: 'refund',
      name: 'RefundRequestForm',
      desc: 'Ask for a refund review. Submission requires a signed-in customer and their invoice. This preview sends no requests.',
      code: '<RefundRequestForm invoiceId={invoice.id} onRequested={reloadRequests} />',
      props: [
        ['invoiceId', 'string', 'required'],
        ['onRequested', '(refund) => void', 'optional'],
      ],
      demo: <RefundRequestForm invoiceId="preview" />,
    },
    {
      id: 'settings',
      name: 'SettingsSection',
      desc: 'Composable settings rows. Your application owns the values and saves them.',
      code: '<SettingsSection title="Preferences">\n  <SettingsRow title="Updates" htmlFor="updates">\n    <input id="updates" type="checkbox" />\n  </SettingsRow>\n</SettingsSection>',
      props: [
        ['title', 'ReactNode', 'required'],
        ['children', 'ReactNode', 'required'],
      ],
      demo: <SettingsDemo />,
    },
  ],
});

export default function UiKit() {
  const [selected, setSelected] = useState('signin');
  const [mode, setMode] = useState<ThemeMode>('light');
  const [font, setFont] = useState('jakarta');
  const [accent, setAccent] = useState<AccentName>('mono');
  const [radius, setRadius] = useState(12);
  const [density, setDensity] = useState<Density>('comfortable');
  const [primary, setPrimary] = useState<PrimaryStyle>('ink');
  const [design, setDesign] = useState<DesignVariant>('studio');
  const [authDesign, setAuthDesign] = useState<AuthPageDesign>('canvas');
  const [layout, setLayout] = useState<AuthLayout>('minimal');
  const [social, setSocial] = useState(true);
  const [username, setUsername] = useState(false);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'preview' | 'code'>('preview');
  const [mobile, setMobile] = useState(false);
  const client = useMemo(
    () =>
      new SlyxupClient({
        apiUrl: 'https://preview.invalid',
        publishableKey: 'pk_preview',
      }),
    []
  );
  const item =
    GROUPS.flatMap((group) => group.items).find(
      (item) => item.id === selected
    ) ?? GROUPS[0].items[0];
  const isAuth = selected === 'signin' || selected === 'signup';
  const theme = { mode, font, accent, radius, density, primary };
  const themeCode = `import { Appearance, ${isAuth ? 'AuthPage, ' : ''}${item.name} } from "@slyxup/ui"\n\n<Appearance theme={${JSON.stringify(theme, null, 2)}} design="${design}">\n${isAuth ? `  <AuthPage design="${authDesign}" brand="Your product">\n    <${item.name} layout="${layout}" social={${social}} username={${username}} />\n  </AuthPage>` : `  <${item.name} {...props} />`}\n</Appearance>`;
  const demo = isAuth ? (
    <AuthPage
      design={authDesign}
      brand="Forma"
      heading="A space for your next idea."
      description="Your people, projects and possibilities. Together."
      theme={theme}
    >
      {selected === 'signup' ? (
        <SignUp layout={layout} social={social} username={username} />
      ) : (
        <SignIn layout={layout} social={social} username={username} />
      )}
    </AuthPage>
  ) : (
    item.demo
  );
  return (
    <div className="studio-shell">
      <Seo
        title="UI studio — auth, billing and account components"
        description="Explore Canvas, Atelier and Terminal auth pages. Customize typography, color and layout, then copy React components for billing and settings."
        path="/ui"
      />
      <header className="studio-topbar">
        <Link to="/" className="studio-brand">
          <Logo size={30} />
          <strong>SlyxUp</strong>
          <span> / UI studio</span>
        </Link>
        <nav aria-label="Studio links">
          <Link reloadDocument to="/docs/ui-kit">
            Documentation
          </Link>
          <Link to="/admin" className="studio-action">
            Workspace ↗
          </Link>
        </nav>
      </header>
      <div className="studio-heading">
        <div>
          <p className="studio-eyebrow">Component library · {UI_VERSION}</p>
          <h1>Your product. Your expression.</h1>
          <p>Choose a component, make it yours, and take the code.</p>
        </div>
        <Link to="/ui/designs" className="studio-action">
          Explore full auth pages ↗
        </Link>
      </div>
      <div className="studio-workbench">
        <aside className="studio-library">
          <label className="studio-search">
            Find a component
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search library…"
              type="search"
            />
          </label>
          <nav aria-label="Component library">
            {GROUPS.map((group) => (
              <section key={group.label}>
                <h2>{group.label}</h2>
                {group.items
                  .filter((i) =>
                    `${i.name} ${i.desc}`
                      .toLowerCase()
                      .includes(search.toLowerCase())
                  )
                  .map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      aria-current={selected === i.id ? 'true' : undefined}
                      onClick={() => {
                        setSelected(i.id);
                        setView('preview');
                      }}
                    >
                      {i.name}
                      <span>↗</span>
                    </button>
                  ))}
              </section>
            ))}
          </nav>
          <a href="/llms.txt" className="studio-agent-link">
            Building with an agent? ↗
          </a>
        </aside>
        <main className="studio-main">
          <div className="studio-component-title">
            <div>
              <h2>{item.name}</h2>
              <p>{item.desc}</p>
            </div>
            <span className="studio-count">
              {GROUPS.reduce((n, g) => n + g.items.length, 0)} components
            </span>
          </div>
          <div className="studio-preview-toolbar">
            <div>
              {(['preview', 'code'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                >
                  {v === 'preview' ? 'Preview' : 'Implementation'}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={mobile}
              onClick={() => setMobile(!mobile)}
            >
              {mobile ? 'Mobile · 375px' : 'Responsive width'}
            </button>
          </div>
          {view === 'preview' ? (
            <div className="studio-canvas">
              <div
                className="studio-preview"
                style={{
                  maxWidth: mobile ? 375 : isAuth || item.wide ? '100%' : 480,
                }}
              >
                <AuthContext.Provider
                  value={{
                    client,
                    isLoaded: true,
                    isSignedIn: false,
                    user: null,
                    userId: null,
                    sessionId: null,
                    sessionExpiresAt: null,
                    sessionToken: null,
                    reload: async () => {},
                  }}
                >
                  <Appearance theme={theme} design={design}>
                    <DemoBoundary key={selected} label={item.name}>
                      <div
                        onSubmitCapture={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                      >
                        {demo ? (
                          <fieldset
                            disabled={
                              isAuth ||
                              selected === 'refund' ||
                              selected === 'forgot' ||
                              selected === 'reset' ||
                              selected === 'verify' ||
                              selected === 'social'
                            }
                            style={{
                              border: 0,
                              margin: 0,
                              padding: 0,
                              minWidth: 0,
                            }}
                          >
                            {demo}
                          </fieldset>
                        ) : (
                          <div className="studio-no-preview">
                            <h3>Connect this to your account flow</h3>
                            <p>
                              This component needs an authenticated user. Start
                              with the implementation example.
                            </p>
                            <button
                              type="button"
                              onClick={() => setView('code')}
                            >
                              View implementation
                            </button>
                          </div>
                        )}
                      </div>
                    </DemoBoundary>
                  </Appearance>
                </AuthContext.Provider>
              </div>
              <p className="studio-preview-note">
                Preview data only. Authentication and payment submissions are
                disabled.
              </p>
            </div>
          ) : (
            <div className="studio-code">
              <CodeBlock title="appearance.tsx" lang="tsx" code={themeCode} />
              <CodeBlock
                title={`${item.name}.tsx`}
                lang="tsx"
                code={item.code}
              />
            </div>
          )}
          <section className="studio-props">
            <h3>Component interface</h3>
            <dl>
              {item.props.map(([name, type, defaultValue]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{type}</dd>
                  <dd>{defaultValue}</dd>
                </div>
              ))}
            </dl>
            <Link reloadDocument to="/docs/ui-kit">
              Read the complete component guide ↗
            </Link>
          </section>
        </main>
        <aside className="studio-inspector">
          <h2>Make it yours</h2>
          <p>Changes apply to this preview.</p>
          <label>
            Typography
            <select value={font} onChange={(e) => setFont(e.target.value)}>
              {Object.entries(FONTS).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Color mode
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ThemeMode)}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="auto">Match system</option>
            </select>
          </label>
          <label>
            Accent
            <select
              value={accent}
              onChange={(e) => setAccent(e.target.value as AccentName)}
            >
              {Object.entries(ACCENTS).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Surface
            <select
              value={design}
              onChange={(e) => setDesign(e.target.value as DesignVariant)}
            >
              {['studio', 'outline', 'soft'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Corner radius · {radius}px
            <input
              type="range"
              min="0"
              max="20"
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
          </label>
          <label>
            Spacing
            <select
              value={density}
              onChange={(e) => setDensity(e.target.value as Density)}
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </label>
          <label>
            Button color
            <select
              value={primary}
              onChange={(e) => setPrimary(e.target.value as PrimaryStyle)}
            >
              <option value="ink">Ink</option>
              <option value="accent">Accent</option>
            </select>
          </label>
          {isAuth && (
            <>
              <h3>Auth page</h3>
              <label>
                Art direction
                <select
                  value={authDesign}
                  onChange={(e) =>
                    setAuthDesign(e.target.value as AuthPageDesign)
                  }
                >
                  {['canvas', 'atelier', 'terminal'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Form layout
                <select
                  value={layout}
                  onChange={(e) => setLayout(e.target.value as AuthLayout)}
                >
                  {['minimal', 'centered', 'split'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="studio-check">
                <input
                  type="checkbox"
                  checked={social}
                  onChange={(e) => setSocial(e.target.checked)}
                />
                Social sign-in
              </label>
              <label className="studio-check">
                <input
                  type="checkbox"
                  checked={username}
                  onChange={(e) => setUsername(e.target.checked)}
                />
                Username field
              </label>
            </>
          )}
          <button
            type="button"
            className="studio-action"
            onClick={() => setView('code')}
          >
            Get component code ↗
          </button>
        </aside>
      </div>
    </div>
  );
}
