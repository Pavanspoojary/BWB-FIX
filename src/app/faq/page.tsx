import { FaqAccordion } from '@/components/FaqAccordion';
import { FAQ_ITEMS } from '@/lib/siteContent';

export default function FaqPage() {
  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head">
          <h1>Frequently asked questions</h1>
          <p className="section-sub">
            How BWB Repair recovers corrupted MP4, MOV, and M4V files inside your browser without uploading footage.
          </p>
        </div>
        <FaqAccordion items={FAQ_ITEMS} />
      </div>
    </section>
  );
}
