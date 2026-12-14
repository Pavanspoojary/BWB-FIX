import Link from 'next/link';
import { GUIDES } from '@/lib/siteContent';

export default function GuidesPage() {
  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head">
          <h1>Video recovery guides</h1>
          <p className="section-sub">
            Learn why recordings break when power cuts out and how BWB Repair restores unfinalized containers.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {GUIDES.map((g) => (
            <article key={g.slug} id={g.slug} className="card">
              <span className="badge badge-neutral" style={{ marginBottom: 12 }}>
                {g.tag}
              </span>
              <h2>{g.title}</h2>
              <p style={{ marginBottom: 18 }}>{g.summary}</p>
              <Link href="/#fix" className="btn btn-primary btn-sm">
                Open BWB Repair
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
