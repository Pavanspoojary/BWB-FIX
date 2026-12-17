'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exportVideo, DiagnosisResult, RepairResult, VideoRepairClient } from '@/engine/repairClient';
import { computeFileFingerprint } from '@/lib/fingerprint';
import { clearPendingRecovery, loadPendingRecovery, savePendingRecovery } from '@/lib/recoveryStore';

type Stage = 'idle' | 'diagnosing' | 'needs_reference' | 'repairing' | 'recovered' | 'failed';

const LIFETIME_STORAGE_KEY = 'bwb.lifetimeKey';
const SINGLE_TOKEN_PREFIX = 'bwb.unlock.';

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function RepairWorkbench({ salesEnabled }: { salesEnabled: boolean }) {
  const clientRef = useRef<VideoRepairClient | null>(null);
  const brokenInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);

  const [stage, setStage] = useState<Stage>('idle');
  const [dragOver, setDragOver] = useState(false);
  const [brokenFile, setBrokenFile] = useState<File | null>(null);
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [fingerprint, setFingerprint] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null);
  const [progress, setProgress] = useState({ fraction: 0, detail: 'Waiting for file' });
  const [repairResult, setRepairResult] = useState<RepairResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const [unlocked, setUnlocked] = useState(false);
  const [unlockNotice, setUnlockNotice] = useState<string>('');
  const [lifetimeKeyInput, setLifetimeKeyInput] = useState('');
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const previewUrl = useMemo(() => {
    if (!repairResult?.blob) return '';
    return URL.createObjectURL(repairResult.blob);
  }, [repairResult]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      clientRef.current?.terminate();
    };
  }, []);

  const getClient = useCallback(() => {
    if (!clientRef.current) clientRef.current = new VideoRepairClient();
    return clientRef.current;
  }, []);

  const checkStoredUnlock = useCallback(async (fp: string) => {
    const savedKey = localStorage.getItem(LIFETIME_STORAGE_KEY);
    if (savedKey) {
      const res = await fetch('/api/verify-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: savedKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error("License verification unavailable.");
      if (data.valid) {
        setUnlocked(true);
        setUnlockNotice(`Lifetime Unlimited active (${savedKey})`);
        return true;
      }
      localStorage.removeItem(LIFETIME_STORAGE_KEY);
      window.dispatchEvent(new Event('bwb:license-updated'));
    }

    if (fp) {
      const savedToken = localStorage.getItem(`${SINGLE_TOKEN_PREFIX}${fp}`);
      if (savedToken) {
        const res = await fetch('/api/verify-license', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: savedToken, fingerprint: fp }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error("License verification unavailable.");
        if (data.valid) {
          setUnlocked(true);
          setUnlockNotice('Single Repair unlocked for this file');
          return true;
        }
        localStorage.removeItem(`${SINGLE_TOKEN_PREFIX}${fp}`);
      }
    }

    setUnlocked(false);
    return false;
  }, []);

  // Restore pending recovery from IndexedDB, handle Dodo Checkout return, and sync Lifetime keys
  useEffect(() => {
    let active = true;

    async function hydrate() {
      const saved = await loadPendingRecovery();
      if (!active) return;
      const activeFp = saved?.fingerprint || '';
      if (saved?.result?.blob && saved.file) {
        setBrokenFile(saved.file);
        setReferenceFile(saved.reference);
        setFingerprint(activeFp);
        setRepairResult(saved.result);
        setStage('recovered');
      }
      if (salesEnabled) await checkStoredUnlock(activeFp);
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      if (params.has('canceled')) {
        setErrorMessage('Checkout canceled. Your repair is still available if saved in this browser.');
        window.history.replaceState({}, '', '/#fix');
      }
      const checkout = params.get('checkout');
      if (!checkout) return;
      const r = await fetch(`/api/unlock?checkout=${encodeURIComponent(checkout)}`, { cache: 'no-store' });
      const data = await r.json();
      if (!active) return;
      if (!r.ok) {
        setErrorMessage(data.error || 'Refresh to retry payment verification.');
        return;
      }
      if (data.plan === 'lifetime' && data.licenseKey) {
        localStorage.setItem(LIFETIME_STORAGE_KEY, data.licenseKey);
        setUnlocked(true);
        setUnlockNotice(`Lifetime Unlimited unlocked. Save your key: ${data.licenseKey}`);
        window.dispatchEvent(new Event('bwb:license-updated'));
      } else if (data.plan === 'single' && data.token && data.fingerprint) {
        localStorage.setItem(`${SINGLE_TOKEN_PREFIX}${data.fingerprint}`, data.token);
        if (data.fingerprint === activeFp) {
          setUnlocked(true);
          setUnlockNotice('Payment confirmed. Your browser will rebuild the full file when you download.');
        } else {
          setUnlockNotice('Payment confirmed. Select the original video again to restore your repair.');
        }
      }
      window.history.replaceState({}, '', '/#fix');
    }

    hydrate().catch(() => {
      if (active) setErrorMessage('Could not restore your purchase. Check browser storage and refresh before paying again.');
    }).finally(() => {
      if (active) setRestoring(false);
    });
    return () => { active = false; };
  }, [checkStoredUnlock, salesEnabled]);

  useEffect(() => {
    const onLicenseUpdated = () => {
      checkStoredUnlock(fingerprint).catch(() => setErrorMessage('Refresh to verify your license.'));
    };
    window.addEventListener('bwb:license-updated', onLicenseUpdated);

    return () => {
      window.removeEventListener('bwb:license-updated', onLicenseUpdated);
    };
  }, [checkStoredUnlock, fingerprint]);

  const runRepair = useCallback(
    async (file: File, refFile: File | null, fp: string) => {
      setStage('repairing');
      setErrorMessage('');
      setProgress({ fraction: 0.08, detail: 'Scanning media frames in browser...' });

      try {
        const result = await getClient().repair(file, {
          reference: refFile,
          onProgress: (u) => {
            setProgress({
              fraction: Math.max(0.08, Math.min(1, u.fraction)),
              detail: u.detail || u.stage,
            });
          },
        });
        const failure = result.findings.find(item => item.level === 'error');
        if (failure || !result.videoFrames) throw new Error(failure?.message || 'No video frames recovered.');
        setRepairResult(result);
        setStage('recovered');
        await savePendingRecovery({
          fingerprint: fp,
          file,
          reference: refFile,
          result,
          savedAt: Date.now(),
        });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to rebuild this video container.');
        setStage('failed');
      }
    },
    [getClient]
  );

  const handleBrokenFile = useCallback(
    async (file: File) => {
      if (exporting || restoring || stage === 'diagnosing' || stage === 'repairing' || checkoutBusy) return;
      setUnlocked(false);
      setBrokenFile(file);
      setReferenceFile(null);
      setPreviewReady(false);
      setRepairResult(null);
      setErrorMessage('');
      setUnlockNotice('');
      setStage('diagnosing');
      setProgress({ fraction: 0.1, detail: 'Inspecting container structure...' });

      try {
        await clearPendingRecovery();
        const [diag, fp] = await Promise.all([
          getClient().diagnose(file),
          computeFileFingerprint(file),
        ]);
        setDiagnosis(diag);
        setFingerprint(fp);
        if (salesEnabled) await checkStoredUnlock(fp);

        if (!diag.repairable) {
          setErrorMessage(diag.detail || 'No recoverable media stream found in this file.');
          setStage('failed');
          return;
        }

        if (diag.needsReference) {
          setStage('needs_reference');
          return;
        }

        await runRepair(file, null, fp);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Diagnosis failed.');
        setStage('failed');
      }
    },
    [checkStoredUnlock, getClient, runRepair, stage, checkoutBusy, restoring, exporting, salesEnabled]
  );

  const handleReferenceFile = async (refFile: File) => {
    setReferenceFile(refFile);
    if (brokenFile) {
      await runRepair(brokenFile, refFile, fingerprint);
    }
  };

  const handleCheckout = async (plan: 'single' | 'lifetime') => {
    setCheckoutBusy(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          fingerprint: plan === 'single' ? fingerprint : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Checkout failed');
      }

      if (data.mode === 'dodo' && data.url) {
        if (repairResult && fingerprint && brokenFile) {
          const saved = await savePendingRecovery({
            fingerprint,
            file: brokenFile,
            reference: referenceFile,
            result: repairResult,
            savedAt: Date.now(),
          });
          if (!saved && !window.confirm('Browser storage is full or unavailable. You will need to select the same files again after payment. Continue?')) return;
        }
        window.location.href = data.url;
        return;
      }

      throw new Error('Checkout unavailable.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleActivateKey = async () => {
    const trimmed = lifetimeKeyInput.trim();
    if (!trimmed) return;
    const res = await fetch('/api/verify-license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey: trimmed }),
    });
    if (!res.ok) throw new Error('License verification unavailable.');
    const data = await res.json();
    if (data.valid) {
      localStorage.setItem(LIFETIME_STORAGE_KEY, trimmed.toUpperCase());
      setUnlocked(true);
      setUnlockNotice(`Lifetime Unlimited active (${trimmed.toUpperCase()})`);
      setErrorMessage('');
      setShowKeyBox(false);
      window.dispatchEvent(new Event('bwb:license-updated'));
    } else {
      setErrorMessage('Invalid Lifetime Unlimited license key.');
    }
  };

  const handleDownloadFull = async () => {
    if (!repairResult || !brokenFile || !unlocked || exporting) return;
    setExporting(true);
    setErrorMessage('');
    try {
      const key = localStorage.getItem(LIFETIME_STORAGE_KEY);
      const credentials = key ? { licenseKey: key } : { token: localStorage.getItem(SINGLE_TOKEN_PREFIX + fingerprint) };
      // File pickers require a fresh user gesture, before the network check and scan.
      const handle = brokenFile.size > 512 * 1024 * 1024 ? await chooseDestination(repairResult.name) : null;
      const blob = await exportVideo(brokenFile, referenceFile, fingerprint, credentials);
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      } else {
        saveDownload(blob, repairResult.name);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(err instanceof Error ? err.message : 'Could not export. Please retry.');
    } finally {
      setExporting(false);
    }
  };

  const chooseDestination = async (name: string) => {
    const win = window as Window & {
      showSaveFilePicker?: (opts: {
        suggestedName: string;
        types: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<FileSystemFileHandle>;
    };

    return win.showSaveFilePicker?.({
      suggestedName: name,
      types: [{ description: 'Repaired Video', accept: { 'video/quicktime': ['.mov'] } }],
    });
  };

  const saveDownload = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const toggleFullscreen = () => {
    const el = playerContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div className="workbench-shell">
      {/* Step 1: Select corrupted video */}
      <div className="wb-card">
        <div className="wb-header">
          <h3>BWB Repair</h3>
          <p>Recover your videos. Privately.</p>
        </div>

        <input
          ref={brokenInputRef}
          type="file"
          accept=".mp4,.mov,.m4v,video/mp4,video/quicktime"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) handleBrokenFile(f);
          }}
        />

        <div
          role="button"
          tabIndex={0}
          className={`dropzone${dragOver ? ' over' : ''}`}
          onClick={() => brokenInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              brokenInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleBrokenFile(f);
          }}
        >
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="M3 9h18M8 4l2 5M14 4l2 5" />
          </svg>
          <div className="dropzone-title">
            {brokenFile ? `${brokenFile.name} (${formatBytes(brokenFile.size)})` : 'Select corrupted video'}
          </div>
          <div className="dropzone-formats">MP4 · MOV · M4V</div>
          <div className="dropzone-privacy">Your files never leave your device.</div>
        </div>

        {stage === 'needs_reference' && (
          <div className="alert alert-ok" style={{ marginTop: 16 }}>
            <strong>Reference clip needed:</strong> {diagnosis?.detail}
            <div style={{ marginTop: 10 }}>
              <input
                ref={refInputRef}
                type="file"
                accept=".mp4,.mov,.m4v,video/mp4,video/quicktime"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleReferenceFile(f);
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => refInputRef.current?.click()}
              >
                {referenceFile ? `Reference: ${referenceFile.name}` : 'Select healthy reference video'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="wb-connector" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M12 5v14M6 13l6 6 6-6" />
        </svg>
      </div>

      {/* Step 2: Free analysis & repair */}
      <div className="wb-card wb-status-card">
        <div className="wb-status-title">Free analysis &amp; repair</div>
        <div className="wb-status-sub">
          {stage === 'repairing' || stage === 'diagnosing'
            ? progress.detail
            : 'Runs entirely inside the browser'}
        </div>
        {(stage === 'diagnosing' || stage === 'repairing') && (
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
          </div>
        )}
        {stage === 'failed' && errorMessage && (
          <div className="alert alert-err" style={{ textAlign: 'left' }}>
            <strong>Repair unsuccessful — No charge ($0):</strong> {errorMessage}
          </div>
        )}
      </div>

      <div className="wb-connector" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M12 5v14M6 13l6 6 6-6" />
        </svg>
      </div>

      {/* Step 3: Video recovered + preview + unlock */}
      <div className="wb-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: '1.08rem' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={stage === 'recovered' ? 'var(--ok)' : 'var(--muted)'} strokeWidth="2.4" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M8.5 12.5l2.3 2.3 4.7-5" />
            </svg>
            <span>{stage === 'recovered' ? 'Video recovered' : 'Recovered video preview'}</span>
          </div>
          {stage === 'recovered' && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={toggleFullscreen}>
              Fullscreen
            </button>
          )}
        </div>

        <div ref={playerContainerRef} className="preview-stage">
          {stage === 'recovered' && previewUrl ? (
            <>
              <video
                src={previewUrl}
                controls
                playsInline
                controlsList="nodownload"
                onContextMenu={(e) => e.preventDefault()}
                onPlaying={() => setPreviewReady(true)}
                onError={() => {
                  setPreviewReady(false);
                  setErrorMessage('Preview unavailable. Try another browser with support for this video codec.');
                }}
              />
              {!unlocked && <div className="preview-watermark">BWB REPAIR PREVIEW</div>}
              <div className="preview-pill">Preview · {repairResult?.previewDuration.toFixed(1)}s</div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: 24, color: '#c9bfd6' }}>
              <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="rgba(255,255,255,0.16)" />
                <path d="M10 8.5l6 3.5-6 3.5v-7z" />
              </svg>
              <div style={{ marginTop: 8, fontSize: '0.94rem', fontWeight: 600 }}>
                Recovered video preview appears here
              </div>
            </div>
          )}
        </div>

        {repairResult && (
          <div className="meta-strip">
            <div className="meta-item">
              <div className="meta-label">Duration</div>
              <div className="meta-value">{formatDuration(repairResult.duration)}</div>
            </div>
            <div className="meta-item">
              <div className="meta-label">Resolution</div>
              <div className="meta-value">
                {repairResult.width > 0 ? `${repairResult.width}x${repairResult.height}` : 'Audio only'}
              </div>
            </div>
            <div className="meta-item">
              <div className="meta-label">Video frames</div>
              <div className="meta-value">{repairResult.videoFrames.toLocaleString()}</div>
            </div>
            <div className="meta-item">
              <div className="meta-label">Preview size</div>
              <div className="meta-value">{formatBytes(repairResult.blob.size)}</div>
            </div>
          </div>
        )}

        <div className="wb-footer-row">
          <span style={{ color: 'var(--muted)' }}>Repair unsuccessful?</span>
          <strong>No charge</strong>
        </div>

        {!salesEnabled && <p role="status">Free previews are available. Purchases and full downloads are currently unavailable.</p>}
        {restoring && <p role="status">Checking saved repairs and purchases…</p>}
        {stage !== 'failed' && errorMessage && <div role="alert" className="alert alert-err">{errorMessage}</div>}
        {repairResult && (diagnosis?.truncated || repairResult.damage.length > 0 || repairResult.droppedAudioFrames > 0 || !repairResult.audioFrames) && (
          <p role="status">
            {diagnosis?.truncated ? 'Source file was cut off on disk; all surviving frames were recovered. ' : ''}
            {!repairResult.audioFrames ? 'No audio recovered. ' : ''}
            {repairResult.damage.length > 0 || repairResult.droppedAudioFrames > 0 ? 'Some media could not be recovered. ' : ''}
            Check playback before paying.
          </p>
        )}
        {repairResult && <button type="button" className="btn btn-ghost btn-sm" onClick={async () => {
          await clearPendingRecovery();
          window.history.replaceState({}, '', '/#fix');
          window.location.reload();
        }}>Remove saved video</button>}

        {unlockNotice && (
          <div className="alert alert-ok" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ overflowWrap: "anywhere" }}>{unlockNotice}</span>
            {unlocked && (
              <button
                type="button"
                style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontWeight: 700, fontSize: '0.84rem' }}
                onClick={() => {
                  if (localStorage.getItem(LIFETIME_STORAGE_KEY)) localStorage.removeItem(LIFETIME_STORAGE_KEY);
                  else if (fingerprint) localStorage.removeItem(`${SINGLE_TOKEN_PREFIX}${fingerprint}`);
                  setUnlocked(false);
                  setUnlockNotice('');
                  window.dispatchEvent(new Event('bwb:license-updated'));
                }}
              >
                Clear license
              </button>
            )}
          </div>
        )}

        <div className="unlock-bar">
          {unlocked ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!repairResult || !brokenFile || exporting || restoring}
              onClick={handleDownloadFull}
            >
              {exporting ? 'Verifying payment and rebuilding locally…' : repairResult
                ? `Download full video — ${repairResult.name}`
                : 'Select a corrupted video above to repair & download'}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!salesEnabled || stage !== 'recovered' || !previewReady || restoring || checkoutBusy}
                onClick={() => handleCheckout('single')}
              >
                {checkoutBusy ? 'Starting checkout...' : repairResult && !previewReady ? 'Play the preview before unlocking' : 'Unlock & download — $2.99'}
              </button>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={!salesEnabled || restoring || checkoutBusy}
                  onClick={() => handleCheckout('lifetime')}
                >
                  Or get Lifetime Unlimited — $39 (was $99)
                </button>
                <button
                  type="button"
                  style={{ background: 'none', border: 0, color: 'var(--muted)', cursor: 'pointer', fontWeight: 700, fontSize: '0.88rem' }}
                  onClick={() => setShowKeyBox((v) => !v)}
                >
                  {showKeyBox ? 'Hide license key' : 'Have a Lifetime key?'}
                </button>
              </div>
            </>
          )}
        </div>

        {showKeyBox && !unlocked && (
          <div className="license-box">
            <input
              type="text"
              className="input"
              placeholder="BWB-LIFE-…"
              value={lifetimeKeyInput}
              onChange={(e) => setLifetimeKeyInput(e.target.value)}
            />
            <button type="button" className="btn btn-dark btn-sm" onClick={() => handleActivateKey().catch(() => setErrorMessage('Could not verify your key. Try again.'))}>
              Activate key
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
