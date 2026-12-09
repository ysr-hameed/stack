/** Every selector is scoped to AuthPage; no application typography or body styles. */
export const AUTH_PAGE_CSS = `
.slx-auth-page { width:100%; --slx-page-paper:#f5f7f4; --slx-page-ink:#162c26; --slx-page-accent:#1b5d48; }
.slx-auth-page .slx-page-layout { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); min-height:740px; background:var(--slx-bg,#fff); border:1px solid var(--slx-border,#dde4df); border-radius:24px; overflow:hidden; }
.slx-auth-page .slx-page-story { position:relative; display:flex; flex-direction:column; padding:44px; overflow:hidden; isolation:isolate; background:var(--slx-page-paper); color:var(--slx-page-ink); }
.slx-auth-page .slx-page-brand { display:flex; align-items:center; gap:12px; font-size:17px; font-weight:700; letter-spacing:-.5px; }
.slx-auth-page .slx-page-mark { display:grid; place-items:center; width:34px; height:34px; font-size:30px; color:var(--slx-page-accent); }
.slx-auth-page .slx-page-copy { margin:80px 0 24px; max-width:440px; position:relative; z-index:1; }
.slx-auth-page .slx-page-eyebrow { font-size:11px; font-weight:650; letter-spacing:2px; text-transform:uppercase; margin:0 0 22px; }
.slx-auth-page .slx-page-copy h2 { font-size:clamp(38px,4.8vw,68px); line-height:1.04; font-family:var(--slx-display,inherit); font-weight:500; letter-spacing:-3px; margin:0 0 24px; text-wrap:balance; }
.slx-auth-page .slx-page-description { font-size:16px; line-height:1.7; max-width:300px; margin:0; opacity:.8; }
.slx-auth-page .slx-page-art { display:flex; align-items:center; justify-content:center; gap:9px; height:200px; margin:24px 0; transform:rotate(-15deg); }
.slx-auth-page .slx-page-art span { width:36px; height:140px; border:1px solid #84a798; border-radius:100%; background:#dce8dc; }
.slx-auth-page .slx-page-art span:nth-child(2n) { height:190px; background:#bfd3c1; }
.slx-auth-page .slx-page-art span:nth-child(3n) { background:#254f3e; border-color:#254f3e; }
.slx-auth-page .slx-page-story-footer { margin-top:auto; font-size:12px; line-height:1.6; position:relative; z-index:1; }
.slx-auth-page .slx-page-form { display:flex; align-items:center; justify-content:center; padding:48px 32px; min-width:0; }
.slx-auth-page .slx-page-form-inner { width:100%; max-width:400px; }
.slx-auth-page .slx-page-form .slx-card { width:100%; max-width:none; border:0; box-shadow:none; padding:0; background:transparent; }
.slx-auth-page .slx-page-form input { font-size:16px; }
.slx-auth-page [data-page-design=atelier] { grid-template-columns:1.15fr 1fr; border-radius:0; }
.slx-auth-page [data-page-design=atelier] .slx-page-story { background:#3545d3; color:#fffde8; padding:48px; }
.slx-auth-page [data-page-design=atelier] .slx-page-mark { color:#e5fc87; }
.slx-auth-page [data-page-design=atelier] .slx-page-copy { margin-top:70px; }
.slx-auth-page [data-page-design=atelier] .slx-page-copy h2 { font-family:Georgia,serif; font-size:clamp(42px,5.5vw,80px); font-style:italic; letter-spacing:-3px; }
.slx-auth-page [data-page-design=atelier] .slx-page-art { justify-content:flex-start; height:190px; transform:none; gap:0; }
.slx-auth-page [data-page-design=atelier] .slx-page-art span { width:65px; height:180px; background:#e5fc87; border:1px solid #3545d3; border-radius:100% 0 100% 0; margin-right:-15px; transform:rotate(25deg); }
.slx-auth-page [data-page-design=terminal] { grid-template-columns:1fr 1.15fr; border-radius:12px; }
.slx-auth-page [data-page-design=terminal] .slx-page-story { order:2; background:#132422; color:#d9eee4; font-family:ui-monospace,monospace; background-image:linear-gradient(#ffffff06 1px,transparent 1px),linear-gradient(90deg,#ffffff06 1px,transparent 1px); background-size:32px 32px; }
.slx-auth-page [data-page-design=terminal] .slx-page-mark { color:#b5f3cf; }
.slx-auth-page [data-page-design=terminal] .slx-page-copy h2 { font-family:inherit; font-size:clamp(32px,3.5vw,50px); letter-spacing:-2px; }
.slx-auth-page [data-page-design=terminal] .slx-page-eyebrow::before { content:'> '; color:#9ee8b6; }
.slx-auth-page [data-page-design=terminal] .slx-page-art { transform:none; justify-content:flex-start; align-items:flex-end; gap:12px; height:150px; }
.slx-auth-page [data-page-design=terminal] .slx-page-art span { border-radius:2px; width:34px; height:45%; background:#77c79d; border:0; }
.slx-auth-page [data-page-design=terminal] .slx-page-art span:nth-child(2n) { height:75%; background:#c9e7ab; }
.slx-auth-page [data-page-design=terminal] .slx-page-art span:nth-child(3n) { height:100%; background:#345e50; }
@media(max-width:700px) {
.slx-auth-page .slx-page-layout,.slx-auth-page [data-page-design] { grid-template-columns:1fr; min-height:0; border-radius:0; border:0; box-shadow:none; }
.slx-auth-page .slx-page-story,.slx-auth-page [data-page-design=atelier] .slx-page-story { padding:24px; }
.slx-auth-page .slx-page-copy,.slx-auth-page [data-page-design=atelier] .slx-page-copy { margin:18px 0 0; }
.slx-auth-page .slx-page-copy h2 { font-size:28px; letter-spacing:-1px; }
.slx-auth-page .slx-page-art,.slx-auth-page .slx-page-description,.slx-auth-page .slx-page-story-footer { display:none; }
.slx-auth-page .slx-page-story-footer:not(:empty) { margin-top:24px; }
.slx-auth-page .slx-page-form { padding:36px 24px; }
.slx-auth-page [data-page-design=terminal] .slx-page-story { order:0; }
}
`;
