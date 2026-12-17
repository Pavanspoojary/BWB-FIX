import { paymentsEnabled } from '@/lib/licensing';
import { PricingSection } from '@/components/PricingSection';
import { FaqAccordion } from '@/components/FaqAccordion';
import { FAQ_ITEMS } from '@/lib/siteContent';

export default function PricingPage() {
  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head">
          <h1>Simple pricing</h1>
          <p className="section-sub">
            Diagnosis and preview are free. Pay $2.99 per recovered video or $39 once for Lifetime Unlimited.
          </p>
        </div>
        <PricingSection salesEnabled={paymentsEnabled()} />

        <div style={{ marginTop: 64 }}>
          <h2>Billing questions</h2>
          <div style={{ marginTop: 20 }}>
            <FaqAccordion items={FAQ_ITEMS.filter((_, idx) => idx === 1 || idx === 4 || idx === 5)} />
          </div>
        </div>
      </div>
    </section>
  );
}
