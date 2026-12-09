import { SlyxupClient } from '@slyxup/core';
import {
  AuthContext,
  AuthPage,
  type AuthPageDesign,
  FONTS,
  PlanCard,
  SettingsRow,
  SettingsSection,
  SignIn,
  SignUp,
} from '@slyxup/ui';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

/** Presentation-only gallery: no credentials are sent and no session is hydrated. */
export default function AuthDesigns() {
  const [design, setDesign] = useState<AuthPageDesign>('canvas');
  const [font, setFont] = useState('jakarta');
  const [updates, setUpdates] = useState(true);
  const [brand, setBrand] = useState('Forma');
  const [signup, setSignup] = useState(false);
  const client = useMemo(
    () =>
      new SlyxupClient({
        apiUrl: 'https://preview.invalid',
        publishableKey: 'pk_preview',
      }),
    []
  );
  return (
    <main
      style={{
        background: '#eaece8',
        padding: 'clamp(16px, 3vw, 48px)',
        minHeight: '100vh',
        color: '#182d26',
      }}
    >
      <header
        style={{
          maxWidth: 1200,
          margin: '0 auto 28px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 20,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <Link to="/ui" style={{ fontSize: 12 }}>
            SlyxUp / Component library
          </Link>
          <h1 style={{ margin: '8px 0', fontSize: 26, letterSpacing: '-1px' }}>
            Auth design studio
          </h1>
          <p style={{ fontSize: 13 }}>
            Design preview · Forms are disabled; no credentials are sent.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <label style={{ fontSize: 12 }}>
            Design
            <select
              aria-label="Design"
              value={design}
              onChange={(e) => setDesign(e.target.value as AuthPageDesign)}
              style={{
                display: 'block',
                padding: 10,
                background: 'white',
                border: '1px solid #cbd4cc',
                borderRadius: 6,
              }}
            >
              <option value="canvas">Canvas</option>
              <option value="atelier">Atelier</option>
              <option value="terminal">Terminal</option>
            </select>
          </label>
          <label style={{ fontSize: 12 }}>
            Font
            <select
              aria-label="Font"
              value={font}
              onChange={(e) => setFont(e.target.value)}
              style={{
                display: 'block',
                padding: 10,
                background: 'white',
                border: '1px solid #cbd4cc',
                borderRadius: 6,
                maxWidth: 180,
              }}
            >
              {Object.entries(FONTS).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: 12 }}>
            Brand
            <input
              aria-label="Brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              style={{
                display: 'block',
                padding: 10,
                maxWidth: 130,
                background: 'white',
                border: '1px solid #cbd4cc',
                borderRadius: 6,
              }}
            />
          </label>
          <label style={{ fontSize: 12 }}>
            Form
            <select
              aria-label="Form"
              value={signup ? 'signup' : 'signin'}
              onChange={(e) => setSignup(e.target.value === 'signup')}
              style={{
                display: 'block',
                padding: 10,
                background: 'white',
                border: '1px solid #cbd4cc',
                borderRadius: 6,
              }}
            >
              <option value="signin">Sign in</option>
              <option value="signup">Sign up</option>
            </select>
          </label>
        </div>
      </header>
      <div style={{ maxWidth: 1200, margin: 'auto' }}>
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
          <AuthPage
            design={design}
            brand={brand}
            eyebrow={
              design === 'terminal'
                ? 'Workspace access'
                : 'A little space. A lot of possibility.'
            }
            heading={
              design === 'atelier'
                ? 'Your next chapter starts here.'
                : design === 'terminal'
                  ? 'Build something worth signing in for.'
                  : 'Good things start with a little space.'
            }
            description="Your people, your projects, your next big idea. All together."
            footer="Designed to feel like your product. Built with SlyxUp."
            theme={{ mode: 'light', font }}
          >
            <fieldset
              disabled
              aria-label="Non-interactive form preview"
              style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
            >
              {signup ? (
                <SignUp
                  title="Make yourself at home"
                  subtitle={`Create your ${brand} account.`}
                />
              ) : (
                <SignIn
                  title="Welcome back."
                  subtitle={`A fresh start, right where you left off. Sign in to ${brand}.`}
                />
              )}
            </fieldset>
          </AuthPage>
          <section style={{ marginTop: 40 }}>
            <h2 style={{ fontSize: 24, marginBottom: 20 }}>
              Compose the rest of your product
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                gap: 24,
              }}
            >
              <PlanCard
                theme={{ mode: 'light', font }}
                plan={{
                  id: 'preview',
                  name: 'Studio',
                  amount: 1900,
                  currency: 'USD',
                  interval: 'month',
                  trialDays: null,
                  features: [
                    'Your team’s workspace',
                    'Project access',
                    'Account settings',
                  ],
                  isPopular: false,
                }}
                description="An editable pricing component. Demo data only."
                ctaLabel="Preview plan"
                footer="Connect your checkout handler to activate."
              />
              <SettingsSection
                title="Workspace preferences"
                description="Your controls. Your persistence."
                theme={{ mode: 'light', font }}
              >
                <SettingsRow
                  title="Product updates"
                  htmlFor="preview-updates"
                  description="Keep up with what’s new."
                >
                  <input
                    id="preview-updates"
                    type="checkbox"
                    checked={updates}
                    onChange={(e) => setUpdates(e.target.checked)}
                  />
                </SettingsRow>
                <SettingsRow
                  title="Typography"
                  description="Preview a typeface across these components."
                >
                  <select
                    aria-label="Settings font"
                    value={font}
                    onChange={(e) => setFont(e.target.value)}
                  >
                    {Object.entries(FONTS).map(([key, value]) => (
                      <option key={key} value={key}>
                        {value.label}
                      </option>
                    ))}
                  </select>
                </SettingsRow>
              </SettingsSection>
            </div>
          </section>
        </AuthContext.Provider>
      </div>
    </main>
  );
}
