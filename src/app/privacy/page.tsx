export default function PrivacyPage() {
  return (
    <section className="section">
      <div className="wrap" style={{ maxWidth: 780 }}>
        <h1>Privacy Policy</h1>
        <div className="card" style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p>
            <strong>Your videos never leave your device.</strong> All container inspection, frame scanning,
            preview generation, and final file assembly run 100% locally inside your web browser.
          </p>
          <p>
            When you unlock a single video ($2.99), only a one-way SHA-256 fingerprint of the file header and
            byte size is sent to verify your unlock token. No video or audio frames are ever transmitted.
          </p>
          <p>
            Your browser stores the most recent repaired video and its name locally to restore it after checkout.
            Choose “Remove saved video” to delete it. The app also clears it when you choose a new file or
            reopen the tool more than 24 hours after saving. Unlock tokens and keys stay in browser storage
            until cleared or found invalid.
          </p>
          <p>
            Payments are processed securely via Dodo Payments. BWB Repair does not store card numbers on its servers.
          </p>
        </div>
      </div>
    </section>
  );
}
