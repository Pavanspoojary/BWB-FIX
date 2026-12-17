'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" strokeWidth="2.4" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.3 2.3 4.7-5" />
    </svg>
  );
}

export function PricingSection() {
  const [busy, setBusy] = useState(false);
  const [issuedKey, setIssuedKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const sync = () => setIssuedKey(localStorage.getItem('bwb.lifetimeKey') || '');
    sync();
    window.addEventListener('bwb:license-updated', sync);
    return () => window.removeEventListener('bwb:license-updated', sync);
  }, []);

  const handleBuyLifetime = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'lifetime' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Checkout failed');
      if (data.mode === 'dodo' && data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.mode === 'demo' && data.licenseKey) {
        localStorage.setItem('bwb.lifetimeKey', data.licenseKey);
        setIssuedKey(data.licenseKey);
        window.dispatchEvent(new Event('bwb:license-updated'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="pricing-grid">
        {/* Single Repair */}
        <div className="price-card">
          <div>
            <span className="badge badge-neutral">Pay per file</span>
            <h3 style={{ marginTop: 12 }}>Single Repair</h3>
            <div className="price-tag">
              <span className="price-amount">$2.99</span>
              <span className="price-unit">/ video</span>
            </div>
            <p style={{ color: 'var(--muted)', margin: 0 }}>
              Verify your footage plays cleanly before paying a cent.
            </p>
            <ul className="check-list">
              <li><CheckIcon /> Free diagnosis and preview</li>
              <li><CheckIcon /> No file uploads</li>
              <li><CheckIcon /> Original-quality recovery</li>
              <li><CheckIcon /> No subscription</li>
              <li><CheckIcon /> Pay only after successful recovery</li>
            </ul>
          </div>

          <Link href="/#fix" className="btn btn-ghost" style={{ width: '100%' }}>
            Repair a video free first
          </Link>
        </div>

        {/* Lifetime Unlimited */}
        <div className="price-card price-card-featured">
          <div>
            <span className="badge badge-warn">Launch offer</span>
            <h3 style={{ marginTop: 12 }}>Lifetime Unlimited</h3>
            <div className="price-tag">
              <span className="price-strike">$99</span>
              <span className="price-amount">$39</span>
              <span className="price-unit">/ one-time</span>
            </div>
            <p style={{ color: 'var(--muted)', margin: 0 }}>
              One-time pass for creators, editors, and studios.
            </p>
            <ul className="check-list">
              <li><CheckIcon /> Unlimited video repairs</li>
              <li><CheckIcon /> All supported video formats</li>
              <li><CheckIcon /> Future video repair engine updates</li>
              <li><CheckIcon /> No subscriptions</li>
              <li><CheckIcon /> Personal use license</li>
            </ul>
          </div>

          <div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={busy || !!issuedKey}
              onClick={handleBuyLifetime}
            >
              {busy ? 'Starting checkout...' : 'Get Lifetime Unlimited — $39'}
            </button>
            {issuedKey && (
              <div className="alert alert-ok">
                Lifetime key activated in this browser: <strong>{issuedKey}</strong>
              </div>
            )}
            {error && <div className="alert alert-err">{error}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
