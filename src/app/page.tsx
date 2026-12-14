import Link from 'next/link';
import { RepairWorkbench } from '@/components/RepairWorkbench';
import { PricingSection } from '@/components/PricingSection';
import { FaqAccordion } from '@/components/FaqAccordion';
import { FAQ_ITEMS, GUIDES } from '@/lib/siteContent';

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <div className="status-pill">
              <span className="status-dot" aria-hidden="true" />
              <span>MP4 · MOV · M4V repair is live</span>
            </div>
            <h1>Lost your best take? Get it back in a minute.</h1>
            <p className="lede">
              Battery died, card pulled out, camera crashed. The file will not open, but the
              recording is still inside. BWB Repair puts it back together, right in your browser.
            </p>
            <div className="cta-row">
              <Link href="/#fix" className="btn btn-primary">
                Repair a video
              </Link>
              <Link href="/pricing" className="btn btn-ghost">
                View pricing
              </Link>
            </div>
            <div className="privacy-note">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="4" y="11" width="16" height="9" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
              <span>Runs in your browser. Nothing is uploaded.</span>
            </div>
          </div>

          <div className="demo" aria-hidden="true">
            <div className="demo-card">
              <div className="demo-thumb thumb-lilac">MP4</div>
              <div className="demo-meta">
                <div className="demo-name">GX010244.MP4</div>
                <div className="demo-sub">4K60 · H.265 · 1.84 GB</div>
              </div>
              <span className="badge badge-ok">Repaired</span>
            </div>

            <div className="demo-card">
              <div className="demo-thumb thumb-peach">MOV</div>
              <div className="demo-meta">
                <div className="demo-name">CAM_A_0042.MOV</div>
                <div className="demo-sub">1080p · H.264 + AAC</div>
              </div>
              <span className="badge badge-ok">Repaired</span>
            </div>

            <div className="demo-card">
              <div className="demo-thumb thumb-mint">M4V</div>
              <div className="demo-meta">
                <div className="demo-name">SCREEN_REC_19.M4V</div>
                <div className="demo-sub">moov rebuilt · 0 frames lost</div>
              </div>
              <span className="badge badge-ok">Preview ready</span>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Workbench */}
      <section id="fix" className="section">
        <div className="wrap">
          <div className="section-head" style={{ textAlign: 'center' }}>
            <h2>Repair your corrupted video</h2>
            <p className="section-sub" style={{ margin: '0 auto' }}>
              Free diagnosis and 20-second watermarked preview. Pay $2.99 only after your footage plays cleanly.
            </p>
          </div>
          <RepairWorkbench />
        </div>
      </section>

      {/* Why BWB Repair */}
      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <h2>Why people use BWB Repair</h2>
            <p className="section-sub">
              Built for creators, editors, and field shooters who cannot afford to lose a shoot or wait for risky uploads.
            </p>
          </div>

          <div className="grid-3">
            <div className="card">
              <h3>You pay only when you see it</h3>
              <p>Run diagnosis and watch a free preview up to 20 seconds before unlocking the full download.</p>
            </div>
            <div className="card">
              <h3>Nothing is uploaded</h3>
              <p>All frame scanning and container rebuilding happens inside a browser Web Worker on your machine.</p>
            </div>
            <div className="card">
              <h3>Original-quality recovery</h3>
              <p>Zero re-encoding. Your H.264/H.265 video and AAC audio bytes are copied bit-for-bit.</p>
            </div>
            <div className="card">
              <h3>Made for huge files</h3>
              <p>Slices and indexes multi-gigabyte recordings directly from disk without loading everything into RAM.</p>
            </div>
            <div className="card">
              <h3>Your original stays untouched</h3>
              <p>BWB Repair never modifies your source file. It always writes a brand-new playable copy.</p>
            </div>
            <div className="card">
              <h3>Clear answer when it cannot</h3>
              <p>If the media stream itself is missing or overwritten, you get a plain-language reason and pay $0.</p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <h2>You pay only when you see your footage</h2>
            <p className="section-sub">Four simple steps from broken file to playable video.</p>
          </div>

          <div className="grid-4">
            <div className="card">
              <div className="step-num step-mint">1</div>
              <h3>Drop your file</h3>
              <p>Select your corrupted MP4, MOV, or M4V. Read locally with zero uploads.</p>
            </div>
            <div className="card">
              <div className="step-num step-peach">2</div>
              <h3>Free diagnosis &amp; preview</h3>
              <p>Watch up to 20 seconds of your recovered clip with a preview watermark.</p>
            </div>
            <div className="card">
              <div className="step-num step-lilac">3</div>
              <h3>Unlock for $2.99</h3>
              <p>Pay $2.99 for one file or $39 once for Lifetime Unlimited repairs.</p>
            </div>
            <div className="card">
              <div className="step-num step-mint">4</div>
              <h3>Save full quality</h3>
              <p>Download the complete, unwatermarked recording straight to your disk.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Formats */}
      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <h2>What it fixes</h2>
            <p className="section-sub">Built for unfinalized recordings where the media is intact but the moov index is missing.</p>
          </div>

          <div className="grid-3">
            <div className="card">
              <span className="badge badge-ok" style={{ marginBottom: 12 }}>Live now</span>
              <h3>Action cams &amp; drones</h3>
              <p>GoPro, DJI, Insta360, and dashcam MP4/MOV clips interrupted by battery drops or card ejects.</p>
            </div>
            <div className="card">
              <span className="badge badge-ok" style={{ marginBottom: 12 }}>Live now</span>
              <h3>iPhone &amp; screen recordings</h3>
              <p>iOS MOV, M4V, OBS, and macOS Photo Booth recordings cut short by full storage or app crashes.</p>
            </div>
            <div className="card">
              <span className="badge badge-ok" style={{ marginBottom: 12 }}>Live now</span>
              <h3>Mirrorless &amp; DSLR</h3>
              <p>Canon, Panasonic, Nikon, Fujifilm, and Sony H.264/H.265 clips paired with a healthy reference clip.</p>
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
              No subscriptions. Pay per video after a successful preview, or grab the Lifetime Unlimited launch offer.
            </p>
          </div>
          <PricingSection />
        </div>
      </section>

      {/* Guides Preview */}
      <section className="section">
        <div className="wrap">
          <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <h2>Recovery guides</h2>
              <p className="section-sub">Practical troubleshooting for broken camera and screen recordings.</p>
            </div>
            <Link href="/guides" className="btn btn-ghost btn-sm">
              All guides
            </Link>
          </div>

          <div className="grid-2">
            {GUIDES.map((g) => (
              <Link key={g.slug} href={`/guides#${g.slug}`} className="card" style={{ display: 'block' }}>
                <span className="badge badge-neutral" style={{ marginBottom: 12 }}>{g.tag}</span>
                <h3>{g.title}</h3>
                <p>{g.summary}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="section">
        <div className="wrap">
          <div className="section-head">
            <h2>Questions</h2>
            <p className="section-sub">Everything about privacy, browser support, and how recovery works.</p>
          </div>
          <FaqAccordion items={FAQ_ITEMS.slice(0, 4)} />
          <div style={{ marginTop: 18 }}>
            <Link href="/faq" className="btn btn-ghost btn-sm">
              Read all FAQs
            </Link>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="section">
        <div className="wrap">
          <div className="wait">
            <div>
              <h2>Got a broken video right now?</h2>
              <p>
                Test your file in seconds with zero uploads and a free 20-second preview before you pay.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <Link href="/#fix" className="btn btn-dark">
                Repair a video free
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
