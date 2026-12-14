import Link from 'next/link';

export function Header() {
  return (
    <header className="top-pill-wrap">
      <nav className="top-pill" aria-label="Primary">
        <Link href="/" className="brand-pill">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="M10 9l5 3-5 3V9z" fill="currentColor" stroke="none" />
          </svg>
          <span>BWB</span>
        </Link>
        <Link href="/#fix" className="pill-link">
          Repair
        </Link>
        <Link href="/pricing" className="pill-link">
          Pricing
        </Link>
        <Link href="/guides" className="pill-link">
          Guides
        </Link>
        <Link href="/faq" className="pill-link">
          FAQ
        </Link>
      </nav>
    </header>
  );
}
