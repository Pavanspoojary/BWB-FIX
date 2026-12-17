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
            Your browser computes a SHA-256 fingerprint from the file size and hashes of all its chunks.
            We send the fingerprint to Dodo Payments for single repairs. For each export our server checks
            your fingerprint and license or unlock token, then verifies the purchase with Dodo Payments.
            No filenames, video frames or audio samples are uploaded.
          </p>
          <p>
            Your browser may store the original video, reference clip, filenames and short preview locally
            to restore your work after checkout. Full exports are rebuilt on demand.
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
