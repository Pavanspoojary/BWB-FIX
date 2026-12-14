import Link from 'next/link';

export function Header() {
  return (
    <header className="top">
      <div className="wrap top-inner">
        <Link href="/" className="brand">
          <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect x="4" y="7" width="20" height="18" rx="5" fill="var(--peach)" opacity="0.85" />
            <rect x="8" y="5" width="20" height="20" rx="5" fill="var(--violet)" />
            <path d="M15.5 11.2L22 15L15.5 18.8V11.2Z" fill="var(--on-violet)" />
          </svg>
          <span>BWB Repair</span>
        </Link>

        <nav className="nav" aria-label="Primary">
          <Link href="/guides" className="nav-link">
            Guides
          </Link>
          <Link href="/pricing" className="nav-link">
            Pricing
          </Link>
          <Link href="/faq" className="nav-link">
            FAQ
          </Link>
          <Link href="/#fix" className="btn btn-primary btn-sm">
            Repair a file
          </Link>
        </nav>
      </div>
    </header>
  );
}
