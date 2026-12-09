import { marked } from 'marked';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { Window } from 'happy-dom';
import react from '@vitejs/plugin-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

// Render the actual React guides at build time: agents and browsers receive
// complete content, with no UA heuristics and no runtime React dependency.
const server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true }, appType: 'custom' });
try {
  const { DOC_PAGES } = await server.ssrLoadModule('/src/docs/manifest.ts');
  const { DocBody } = await server.ssrLoadModule('/src/docs/sections.tsx');
  const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const refs = {
    'core-sdk': '../../packages/core/README.md',
    'billing-management': '../../INTEGRATION_GUIDE.md',
    'backups': '../../ENV_GUIDE.md',
    'ui-kit': '../../packages/ui/README.md',
    'integration-guide': '../../INTEGRATION_GUIDE.md',
    'self-hosting': '../../ENV_GUIDE.md',
  };
  const css = `@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600&display=swap');*{box-sizing:border-box}body{margin:0;background:#f4f6f9;color:#202c39;font:15px/1.8 'DM Sans',sans-serif}a{color:#345b84;text-underline-offset:4px}header{border-bottom:1px solid #dfe5eb;padding:18px 3vw;background:white;display:flex;align-items:center;gap:24px;flex-wrap:wrap}header a{color:inherit;font-size:12px;text-decoration:none}header a:first-child{font-weight:700;margin-right:auto;display:flex;align-items:center;gap:12px}header img{width:30px;height:30px}main{display:grid;grid-template-columns:220px minmax(0,850px);gap:56px;max-width:1240px;margin:auto;padding:40px 24px}aside{font-size:12px;position:sticky;top:24px;max-height:calc(100vh - 48px);overflow:auto;align-self:start}aside a{display:block;padding:7px 12px;color:#637080;text-decoration:none;border-radius:6px}aside a:hover,aside a[aria-current]{background:#e4ebf4;color:#254467}article{min-width:0;background:white;border:1px solid #dfe5eb;border-radius:12px;padding:32px 40px}h1,h2,h3{font-family:'Space Grotesk',sans-serif;font-weight:500}h1{font-size:clamp(30px,5vw,42px);line-height:1.18;letter-spacing:-.04em;margin:0 0 16px}h2{margin-top:40px;font-size:25px;line-height:1.3;letter-spacing:-.02em}h3{font-size:19px;margin-top:28px}p{color:#4b5c70}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#1d2b3d;color:#e6edf7;padding:20px;border-radius:8px;font:12px/1.85 ui-monospace,monospace}code{font-family:ui-monospace,monospace;font-size:.88em}table{display:block;overflow:auto;border-collapse:collapse;font-size:12px}td,th{padding:12px;border-bottom:1px solid #dfe5eb;text-align:left}svg,button{display:none}.reference{border-top:1px solid #dfe5eb;margin-top:40px}nav{display:flex;gap:16px;flex-wrap:wrap;border-block:1px solid #e4e9ef;padding:16px 0;margin:24px 0;font-size:12px}a:focus-visible{outline:2px solid #345b84;outline-offset:4px}details{border-block:1px solid #dfe5eb;padding:12px 0;margin:16px 0}summary{cursor:pointer;font-size:12px;font-weight:600}blockquote{margin:20px 0;border-left:3px solid #e2b35f;padding:6px 20px;background:#f8fafc}article>h2>a{text-decoration:none}.docs-index{display:grid;grid-template-columns:1fr 1fr;gap:16px}.docs-index>a{padding:20px;border:1px solid #dfe5eb;border-radius:8px;text-decoration:none}.docs-index h2{font-size:18px;margin:0}.docs-index p{font-size:12px;margin-bottom:0}@media(max-width:760px){main{display:block;padding:24px 16px}aside{position:static;max-height:180px;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid #dfe5eb}article{padding:24px 18px;border:0;border-radius:0}header{padding:16px;gap:16px}.docs-index{grid-template-columns:1fr}body{background:white}}`;

  const nav = DOC_PAGES.map(p => `<a href="/docs/${p.slug}">${escape(p.title)}</a>`).join('');
  const shell = (title, body, slug = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.svg"><meta name="description" content="${escape(title)} — SlyxUp authentication and billing documentation, examples and API reference."><title>${escape(title)} · SlyxUp Docs</title><link rel="canonical" href="https://stack.slyxup.com/docs${slug ? `/${slug}` : ''}"><style>${css}</style></head><body><header><a href="/"><img src="/slyxup-fox.svg" alt="">SlyxUp / Docs</a><a href="/docs">Documentation</a><a href="/ui">Component studio</a><a href="/admin">Admin</a></header><main><aside aria-label="Documentation navigation">${nav.replace(`href="/docs/${slug}"`, `href="/docs/${slug}" aria-current="page"`)}</aside><article>${body}</article></main></body></html>`;
  const window = new Window();
  function markdown(html) {
    const root = window.document.createElement('div'); root.innerHTML = html;
    root.querySelectorAll('button,svg').forEach(n => n.remove());
    function walk(n) {
      if (n.nodeType === 3) return n.textContent;
      const text = [...n.childNodes].map(walk).join('');
      const tag = n.tagName?.toLowerCase();
      if (tag === 'pre') return `\n\n\`\`\`\n${n.textContent}\n\`\`\`\n\n`;
      if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(Number(tag[1]))} ${text}\n\n`;
      if (tag === 'li') return `\n- ${text}`;
      if (tag === 'a') return `[${text}](${n.getAttribute('href')})`;
      if (tag === 'code') return `\`${text}\``;
      if (['p','div','section','ul','ol','tr'].includes(tag)) return `\n${text}\n`;
      if (['td','th'].includes(tag)) return `${text} | `;
      return text;
    }
    return walk(root).replace(/\n{3,}/g, '\n\n').trim();
  }
  await mkdir('dist/readable', { recursive: true });
  const full = ['# SlyxUp Stack — complete documentation\n'];
  for (const page of DOC_PAGES) {
    let html = renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(DocBody, { slug: page.slug })));
    let md = `# ${page.title}\n\n${markdown(html)}\n`;
    if (refs[page.slug]) {
      const reference = await readFile(new URL(refs[page.slug], import.meta.url), 'utf8');
      md += `\n## Complete reference\n\n${reference}\n`;
      html += `<section class="reference"><h2>Complete reference</h2>${marked.parse(reference)}</section>`;
    }
    if (page.slug === 'core-sdk' || page.slug === 'ui-kit') {
      const packageName = page.slug === 'core-sdk' ? 'core' : 'ui';
      const directory = new URL(`../../packages/${packageName}/dist/`, import.meta.url);
      const declarations = (await readdir(directory, { recursive: true })).filter(name => name.endsWith('.d.ts')).sort();
      for (const name of declarations) {
        const declaration = await readFile(new URL(name, directory), 'utf8');
        md += `\n### Type reference: ${name}\n\n\`\`\`ts\n${declaration}\n\`\`\`\n`;
        html += `<details><summary>Type reference: ${escape(name)}</summary><pre>${escape(declaration)}</pre></details>`;
      }
    }
    const body = `<h1>${escape(page.title)}</h1><p>${escape(page.excerpt)}</p><nav><a href="/docs/${page.slug}.md">Read Markdown</a><a href="/llms-full.txt">All guides as text</a></nav>${html}`;
    await writeFile(`dist/readable/${page.slug}.html`, shell(page.title, body, page.slug));
    await writeFile(`dist/readable/${page.slug}.md`, md);
    full.push(md);
  }
  await writeFile('dist/readable/index.html', shell('Documentation', `<h1>Build with SlyxUp Stack</h1><p>Complete auth and billing guides. Read directly in your browser, with curl, or with an agent—no JavaScript required.</p><p><a href="/llms-full.txt">Complete Markdown reference</a></p><div class="docs-index">${DOC_PAGES.map(p => `<a href="/docs/${p.slug}"><h2>${escape(p.title)} ↗</h2><p>${escape(p.excerpt)}</p></a>`).join('')}</div>`));
  await writeFile('dist/llms-full.txt', full.join('\n\n---\n\n'));
  await writeFile('dist/llms.txt', `# SlyxUp Stack\n\nComplete documentation: https://stack.slyxup.com/llms-full.txt\n\n${DOC_PAGES.map(p => `- [${p.title}](https://stack.slyxup.com/docs/${p.slug}.md): ${p.excerpt}`).join('\n')}\n`);
  console.log(`Rendered ${DOC_PAGES.length} complete HTML and Markdown guides.`);
} finally { await server.close(); }
