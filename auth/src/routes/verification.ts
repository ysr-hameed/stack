import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import {
  forgotPasswordSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../schemas/auth';
import { EMAIL_SHELL } from '../services/email.service';
import { verifyApiKey } from '../services/project.service';
import * as TokenService from '../services/token.service';

const tokens = new Hono<{ Bindings: { DB: D1Database } }>();

async function resolveProject(
  env: { DB: D1Database },
  key: string | undefined
) {
  if (!key) return null;
  const info = await verifyApiKey(env, key);
  return info?.type === 'publishable' ? info.projectId : false;
}

// Tokens must never enter shared caches or leak in Referer headers.
tokens.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
});

/** GET is safe for mail scanners: consume the token only after a user action. */
tokens.get('/confirm', (c) => {
  const token = JSON.stringify(c.req.query('token') ?? '').replace(
    /</g,
    '\\u003c'
  );
  return c.html(
    EMAIL_SHELL(
      'Verify your email',
      `
    <p class="eyebrow">Email verification</p>
    <h1>Confirm your email</h1>
    <p>Confirm the email address for your account, then return to your app.</p>
    <form id="verify"><button type="submit">Verify email</button></form>
    <p id="result" role="status" aria-live="polite"></p>
    <script>
      const token = ${token};
      history.replaceState(null, '', location.pathname);
      document.getElementById('verify').addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = event.currentTarget.querySelector('button');
        const result = document.getElementById('result');
        button.disabled = true;
        result.textContent = 'Verifying…';
        try {
          const response = await fetch('/v1/verification/verify', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token })
          });
          const data = await response.json();
          if (!response.ok || !data.ok) throw new Error(data.error || 'Verification failed');
          result.textContent = 'Email verified. Return to your app to sign in.';
          button.hidden = true;
        } catch (error) {
          result.textContent = error.message || 'Unable to verify. Request a new link from your app.';
          button.disabled = false;
        }
      });
    </script>
  `
    )
  );
});

/** Email link target — hosted password-reset form. */
tokens.get('/reset', async (c) => {
  const token = c.req.query('token') ?? '';
  return c.html(
    EMAIL_SHELL(
      'Choose a new password',
      `<p class="eyebrow">Password reset</p>
       <h1>Choose a new password</h1>
       <p>Pick something strong (min 8 characters) you haven't used before. This link works once and expires in 1 hour.</p>
       <form id="f">
         <input id="p1" type="password" placeholder="New password" minlength="8" autocomplete="new-password" required>
         <input id="p2" type="password" placeholder="Confirm password" minlength="8" autocomplete="new-password" required>
         <button type="submit">Update password</button>
       </form>
       <p id="msg" class="msg" style="display:none;margin-top:14px;"></p>
       <script>
       document.getElementById('f').addEventListener('submit', async (e) => {
         e.preventDefault();
         const p1 = document.getElementById('p1').value;
         const p2 = document.getElementById('p2').value;
         const msg = document.getElementById('msg');
          if (p1.length < 8) { msg.style.display='block'; msg.className='msg err'; msg.textContent='Use at least 8 characters'; return; }
          if (p1 !== p2) { msg.style.display='block'; msg.className='msg err'; msg.textContent='Passwords do not match'; return; }
         const res = await fetch('/v1/verification/password/reset', {
           method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({ token: ${JSON.stringify(token).replace(/</g, '\\u003c')}, password: p1 })
         });
         const data = await res.json().catch(() => ({}));
          if (res.ok && data.ok) {
            msg.style.display='block'; msg.className='msg ok'; msg.textContent='Password updated. You can sign in now.';
            document.getElementById('f').style.display='none';
          } else {
            msg.style.display='block'; msg.className='msg err'; msg.textContent = data.error || 'Reset failed';
          }
       });
       </script>`
    )
  );
});

tokens.post('/verify', zValidator('json', verifyEmailSchema), async (c) => {
  const { token } = c.req.valid('json');
  try {
    const result = await TokenService.verifyEmail(c.env, token);
    return c.json({ ok: true, email: result.email });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed';
    return c.json({ ok: false, error: msg }, 400);
  }
});

tokens.post(
  '/resend',
  zValidator('json', resendVerificationSchema),
  async (c) => {
    const { email } = c.req.valid('json');
    const project = await resolveProject(
      c.env,
      c.req.header('X-Publishable-Key')
    );
    if (project === false)
      return c.json({ ok: false, error: 'Invalid publishable key' }, 401);
    await TokenService.resendVerification(c.env, email, project);
    // Always ok — do not reveal user existence
    return c.json({ ok: true });
  }
);

tokens.post(
  '/password/forgot',
  zValidator('json', forgotPasswordSchema),
  async (c) => {
    const { email } = c.req.valid('json');
    const project = await resolveProject(
      c.env,
      c.req.header('X-Publishable-Key')
    );
    if (project === false)
      return c.json({ ok: false, error: 'Invalid publishable key' }, 401);
    await TokenService.forgotPassword(c.env, email, project);
    return c.json({ ok: true });
  }
);

tokens.post(
  '/password/reset',
  zValidator('json', resetPasswordSchema),
  async (c) => {
    const { token, password } = c.req.valid('json');
    try {
      const result = await TokenService.resetPassword(c.env, token, password);
      return c.json({ ok: true, email: result.email });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return c.json({ ok: false, error: msg }, 400);
    }
  }
);

export default tokens;
