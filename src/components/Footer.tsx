import Link from 'next/link';

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-row">
          <strong>BuiltWhileBroke · BWB Repair</strong>
          <div className="footer-links">
            <Link href="/pricing">Pricing</Link>
            <Link href="/guides">Guides</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <a href="/argano-license.txt">Argano MIT license</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
