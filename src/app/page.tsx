import { paymentsEnabled } from '@/lib/licensing';
import Link from 'next/link';
import { RepairWorkbench } from '@/components/RepairWorkbench';
import { PricingSection } from '@/components/PricingSection';
import { FaqAccordion } from '@/components/FaqAccordion';
import { FAQ_ITEMS } from '@/lib/siteContent';

export default function HomePage() {
  return (
    <>
      {/* Minimal Centered Hero + Workbench (BuiltWhileBroke style) */}
      <section id="fix" className="hero-minimal">
        <div className="wrap">
          <h1>Repair videos in your browser</h1>
          <p className="hero-sub">
            Your files stay on your device. Free diagnosis and a preview of up to 20 seconds.
          </p>
          <div style={{ textAlign: 'left' }}>
            <RepairWorkbench salesEnabled={paymentsEnabled()} />
          </div>
        </div>
      </section>

      {/* Supported Formats */}
      <section className="section">
        <div className="wrap">
          <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
            <h2>Supported video formats</h2>
            <span className="section-sub">Zero uploads · Original quality</span>
          </div>

          <p>For single-segment H.264 or H.265 recordings with optional AAC audio.
            Recovery depends on which frames survived. Missing footage cannot be recreated.</p>
          <div className="grid-3">
            <div className="card">
              <div className="format-icon">MP4</div>
              <h3>Action cams &amp; drones</h3>
              <p>GoPro, DJI, Insta360, and dashcam recordings cut short by battery drops.</p>
            </div>
            <div className="card">
              <div className="format-icon">MOV</div>
              <h3>iPhone &amp; macOS</h3>
              <p>iOS MOV, OBS, and Photo Booth recordings with missing moov atoms.</p>
            </div>
            <div className="card">
              <div className="format-icon">M4V</div>
              <h3>Mirrorless &amp; DSLR</h3>
              <p>H.264 / H.265 + AAC clips paired with a healthy reference clip when needed.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="section">
        <div className="wrap">
          <div className="section-head">
            <h2>Simple pricing</h2>
            <p className="section-sub">
              Pay $2.99 only after successful preview, or unlock unlimited repairs for $39 one-time.
            </p>
          </div>
          <PricingSection salesEnabled={paymentsEnabled()} />
        </div>
      </section>

      {/* Minimal FAQ */}
      <section className="section">
        <div className="wrap">
          <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
            <h2>Questions</h2>
            <Link href="/faq" style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '0.92rem' }}>
              All FAQs
            </Link>
          </div>
          <FaqAccordion items={FAQ_ITEMS.slice(0, 4)} />
        </div>
      </section>
    </>
  );
}
