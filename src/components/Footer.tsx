import Link from 'next/link';

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-row">
          <div>
            <strong>BWB Repair</strong> — 100% browser-based local video recovery.
          </div>
          <div className="footer-links">
            <Link href="/guides">Guides</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
        <div>
          Not affiliated with Sony, GoPro, DJI, Canon, Apple, or any camera or recorder manufacturer.
        </div>
      </div>
    </footer>
  );
}
