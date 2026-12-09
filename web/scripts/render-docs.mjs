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
    'ui-kit': '../../packages/ui/README.md',
    'integration-guide': '../../INTEGRATION_GUIDE.md',
    'self-hosting': '../../ENV_GUIDE.md',
  };
  const css = `*{box-sizing:border-box}body{margin:0;background:#fafafa;color:#172033;font:16px/1.75 system-ui,sans-serif}a{color:#254fc2;text-underline-offset:3px}header{border-bottom:1px solid #e2e5eb;padding:20px 5vw;background:white}header a{margin-right:24px;color:inherit;font-weight:650}main{display:grid;grid-template-columns:240px minmax(0,850px);gap:48px;max-width:1200px;margin:auto;padding:40px 24px}aside{font-size:14px}aside a{display:block;padding:6px 0}article{min-width:0}h1{font-size:clamp(30px,5vw,44px);line-height:1.2;letter-spacing:-.035em}h2{margin-top:40px;line-height:1.3}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#111827;color:#e5e7eb;padding:20px;border-radius:12px;font:13px/1.8 ui-monospace,monospace}code{font-family:ui-monospace,monospace}table{display:block;overflow:auto;border-collapse:collapse}td,th{padding:10px;border:1px solid #d9dee7;text-align:left}svg,button{display:none}.reference{white-space:pre-wrap;background:white;color:inherit;border:1px solid #e2e5eb}nav{display:flex;gap:20px;flex-wrap:wrap}a:focus-visible{outline:2px solid #254fc2;outline-offset:4px}@media(max-width:760px){main{display:block;padding:24px 18px}aside{margin-bottom:32px;max-height:200px;overflow:auto}}`;
  const nav = DOC_PAGES.map(p => `<a href="/docs/${p.slug}">${escape(p.title)}</a>`).join('');
  const shell = (title, body, slug = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · SlyxUp Docs</title><link rel="canonical" href="https://stack.slyxup.com/docs${slug ? `/${slug}` : ''}"><style>${css}</style></head><body><header><a href="/">SlyxUp Stack</a><a href="/docs">Documentation</a><a href="/ui">UI playground</a><a href="/admin">Admin</a></header><main><aside aria-label="Documentation navigation">${nav}</aside><article>${body}</article></main></body></html>`;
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
      html += `<h2>Complete reference</h2><pre class="reference">${escape(reference)}</pre>`;
    }
    if (page.slug === 'core-sdk' || page.slug === 'ui-kit') {
      const packageName = page.slug === 'core-sdk' ? 'core' : 'ui';
      const directory = new URL(`../../packages/${packageName}/dist/`, import.meta.url);
      const declarations = (await readdir(directory, { recursive: true })).filter(name => name.endsWith('.d.ts')).sort();
      for (const name of declarations) {
        const declaration = await readFile(new URL(name, directory), 'utf8');
        md += `\n### Type reference: ${name}\n\n\`\`\`ts\n${declaration}\n\`\`\`\n`;
        html += `<h3>Type reference: ${escape(name)}</h3><pre>${escape(declaration)}</pre>`;
      }
    }
    const body = `<h1>${escape(page.title)}</h1><p>${escape(page.excerpt)}</p><nav><a href="/docs/${page.slug}.md">Read Markdown</a><a href="/llms-full.txt">All guides as text</a></nav>${html}`;
    await writeFile(`dist/readable/${page.slug}.html`, shell(page.title, body, page.slug));
    await writeFile(`dist/readable/${page.slug}.md`, md);
    full.push(md);
  }
  await writeFile('dist/readable/index.html', shell('Documentation', `<h1>Build with SlyxUp Stack</h1><p>Complete auth and billing guides. Read directly in your browser, with curl, or with an agent—no JavaScript required.</p><p><a href="/llms-full.txt">Complete Markdown reference</a></p>${DOC_PAGES.map(p => `<h2><a href="/docs/${p.slug}">${escape(p.title)}</a></h2><p>${escape(p.excerpt)}</p>`).join('')}`));
  await writeFile('dist/llms-full.txt', full.join('\n\n---\n\n'));
  await writeFile('dist/llms.txt', `# SlyxUp Stack\n\nComplete documentation: https://stack.slyxup.com/llms-full.txt\n\n${DOC_PAGES.map(p => `- [${p.title}](https://stack.slyxup.com/docs/${p.slug}.md): ${p.excerpt}`).join('\n')}\n`);
  console.log(`Rendered ${DOC_PAGES.length} complete HTML and Markdown guides.`);
} finally { await server.close(); }
