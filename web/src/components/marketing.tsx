import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className="shrink-0"
      style={{ imageRendering: 'pixelated', display: 'block' }}
    >
      <g fill="#DC2626">
        <rect x={8} y={8} width={6} height={6} />
        <rect x={50} y={8} width={6} height={6} />
        <rect x={8} y={14} width={6} height={6} />
        <rect x={14} y={14} width={6} height={6} />
        <rect x={44} y={14} width={6} height={6} />
        <rect x={50} y={14} width={6} height={6} />
        <rect x={8} y={20} width={6} height={6} />
        <rect x={14} y={20} width={6} height={6} />
        <rect x={20} y={20} width={6} height={6} />
        <rect x={26} y={20} width={6} height={6} />
        <rect x={32} y={20} width={6} height={6} />
        <rect x={38} y={20} width={6} height={6} />
        <rect x={44} y={20} width={6} height={6} />
        <rect x={50} y={20} width={6} height={6} />
        <rect x={8} y={26} width={6} height={6} />
        <rect x={14} y={26} width={6} height={6} />
        <rect x={26} y={26} width={6} height={6} />
        <rect x={32} y={26} width={6} height={6} />
        <rect x={44} y={26} width={6} height={6} />
        <rect x={50} y={26} width={6} height={6} />
        <rect x={8} y={32} width={6} height={6} />
        <rect x={14} y={32} width={6} height={6} />
        <rect x={20} y={32} width={6} height={6} />
        <rect x={38} y={32} width={6} height={6} />
        <rect x={44} y={32} width={6} height={6} />
        <rect x={50} y={32} width={6} height={6} />
        <rect x={14} y={38} width={6} height={6} />
        <rect x={20} y={38} width={6} height={6} />
        <rect x={38} y={38} width={6} height={6} />
        <rect x={44} y={38} width={6} height={6} />
        <rect x={20} y={44} width={6} height={6} />
        <rect x={26} y={44} width={6} height={6} />
        <rect x={32} y={44} width={6} height={6} />
        <rect x={38} y={44} width={6} height={6} />
      </g>
      <g fill="#7F1D1D">
        <rect x={20} y={26} width={6} height={6} />
        <rect x={38} y={26} width={6} height={6} />
        <rect x={26} y={38} width={6} height={6} />
        <rect x={32} y={38} width={6} height={6} />
      </g>
    </svg>
  );
}

export function PublicNav({ active }: { active?: 'ui' | 'docs' }) {
  const link = (to: string, label: string, isActive?: boolean) => (
    <Link
      key={to}
      to={to}
      className={`rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
        isActive ? 'text-white bg-white/10' : 'text-white/55 hover:text-white'
      }`}
    >
      {label}
    </Link>
  );
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050505]/85 backdrop-blur">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-8 py-3 flex items-center gap-2.5 min-w-0">
        <Link to="/" className="flex items-center gap-2.5 min-w-0">
          <Logo size={28} />
          <span className="text-[14px] font-semibold text-white truncate">
            SlyxUp
          </span>
        </Link>
        <nav className="ml-auto flex items-center gap-0.5 shrink-0">
          {link('/ui', 'UI Kit', active === 'ui')}
          {link('/docs', 'Docs', active === 'docs')}
          <Link
            to="/login"
            className="ml-1.5 rounded-md bg-white text-black px-4 py-2 text-[13px] font-semibold hover:bg-white/85 transition-colors"
          >
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SectionHead({
  eyebrow,
  title,
  desc,
}: { eyebrow: string; title: ReactNode; desc?: string }) {
  return (
    <div className="mx-auto max-w-[640px] text-center min-w-0">
      <div className="inline-block rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">
        {eyebrow}
      </div>
      <h2 className="font-display mt-4 text-[26px] sm:text-[36px] font-bold leading-[1.05] text-white text-balance">
        {title}
      </h2>
      {desc && (
        <p className="mt-3 text-[13.5px] sm:text-[15px] leading-relaxed text-white/55">
          {desc}
        </p>
      )}
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.08]">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-8 py-10 min-w-0">
        <div className="flex flex-col md:flex-row gap-8 min-w-0">
          <div className="min-w-0 md:max-w-[300px]">
            <div className="flex items-center gap-2.5">
              <Logo size={28} />
              <span className="text-[14px] font-semibold text-white">
                SlyxUp
              </span>
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-white/45">
              Open-source auth & billing on Cloudflare. MIT licensed.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 md:ml-auto min-w-0">
            <FooterCol
              title="Product"
              links={[
                ['Admin panel', '/admin'],
                ['UI Kit', '/ui'],
                ['Sign in', '/login'],
                ['About Yasir', '/about'],
              ]}
            />
            <FooterCol
              title="Developers"
              links={[
                ['Documentation', '/docs'],
                ['API reference', '/docs/api-reference'],
                ['Paddle setup', '/docs/paddle-setup'],
              ]}
            />
            <FooterCol
              title="Open source"
              links={[
                ['GitHub', 'https://github.com/ysr-hameed/stack'],
                ['MIT License', 'https://github.com/ysr-hameed/stack'],
              ]}
              external
            />
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.08] pt-5 text-[12px] text-white/35 min-w-0">
          <span>© {new Date().getFullYear()} SlyxUp Stack</span>
          <span className="sm:ml-auto">
            Built by Yasir Hameed · auth + billing for modern products.
          </span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({
  title,
  links,
  external,
}: { title: string; links: Array<[string, string]>; external?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/35">
        {title}
      </div>
      <div className="mt-3 space-y-2.5">
        {links.map(([label, to]) =>
          external ? (
            <a
              key={label}
              href={to}
              target="_blank"
              rel="noreferrer"
              className="block text-[13px] text-white/60 hover:text-white transition-colors"
            >
              {label}
            </a>
          ) : (
            <Link
              key={label}
              to={to}
              className="block text-[13px] text-white/60 hover:text-white transition-colors"
            >
              {label}
            </Link>
          )
        )}
      </div>
    </div>
  );
}
