export default function TermsPage() {
  return (
    <section className="section">
      <div className="wrap" style={{ maxWidth: 780 }}>
        <h1>Terms of Service</h1>
        <div className="card" style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p>
            <strong>Single Repair ($2.99 / video):</strong> Grants a 7-day re-download unlock token for the
            exact file fingerprint verified during your free preview. If diagnosis or preview fails, no charge
            is made.
          </p>
          <p>
            <strong>Lifetime Unlimited ($39 one-time):</strong> Grants a personal-use license for unlimited
            local video repairs across supported formats and future engine updates.
          </p>
          <p>
            BWB Repair never modifies your original file. Always verify your recovered preview before unlocking.
          </p>
        </div>
      </div>
    </section>
  );
}
