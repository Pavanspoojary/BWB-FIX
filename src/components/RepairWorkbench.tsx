'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DiagnosisResult, RepairResult, VideoRepairClient } from '@/engine/repairClient';
import { computeFileFingerprint } from '@/lib/fingerprint';
import { loadPendingRecovery, savePendingRecovery } from '@/lib/recoveryStore';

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

export function RepairWorkbench() {
  const clientRef = useRef<VideoRepairClient | null>(null);
  const brokenInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);

  const [stage, setStage] = useState<Stage>('idle');
  const [dragOver, setDragOver] = useState(false);
  const [brokenFile, setBrokenFile] = useState<File | null>(null);
  const [brokenSummary, setBrokenSummary] = useState<{ name: string; size: number } | null>(null);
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
      if (data.valid) {
        setUnlocked(true);
        setUnlockNotice(`Lifetime Unlimited active (${savedKey})`);
        return true;
      }
      localStorage.removeItem(LIFETIME_STORAGE_KEY);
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
      let activeFp = fingerprint;
      if (!activeFp) {
        const saved = await loadPendingRecovery();
        if (active && saved?.result?.blob) {
          activeFp = saved.fingerprint;
          setBrokenSummary({ name: saved.brokenName, size: saved.brokenSize });
          setFingerprint(saved.fingerprint);
          setRepairResult(saved.result);
          setStage('recovered');
        }
      }

      if (active) {
        await checkStoredUnlock(activeFp);
      }

      const searchParams = new URLSearchParams(window.location.search);
      const hashQuery = window.location.hash.includes('?')
        ? window.location.hash.slice(window.location.hash.indexOf('?'))
        : '';
      const hashParams = new URLSearchParams(hashQuery);
      const sessionId = searchParams.get('session_id') || hashParams.get('session_id');
      const paymentId = searchParams.get('payment_id') || hashParams.get('payment_id');

      if (sessionId || paymentId) {
        const query = sessionId
          ? `session_id=${encodeURIComponent(sessionId)}`
          : `payment_id=${encodeURIComponent(paymentId || '')}`;
        try {
          const r = await fetch(`/api/unlock?${query}`);
          const data = await r.json();
          if (!active) return;

          if (data.plan === 'lifetime' && data.licenseKey) {
            localStorage.setItem(LIFETIME_STORAGE_KEY, data.licenseKey);
            setUnlocked(true);
            setUnlockNotice(`Lifetime Unlimited unlocked. Save your key: ${data.licenseKey}`);
            window.dispatchEvent(new Event('bwb:license-updated'));
            window.history.replaceState({}, '', '/#fix');
          } else if (data.plan === 'single' && data.token && data.fingerprint) {
            localStorage.setItem(`${SINGLE_TOKEN_PREFIX}${data.fingerprint}`, data.token);
            if (!activeFp || data.fingerprint === activeFp) {
              setUnlocked(true);
            }
            setUnlockNotice('Payment confirmed — full video unlocked and ready to download.');
            window.history.replaceState({}, '', '/#fix');
          }
        } catch {
          // Ignore transient verification errors on mount
        }
      }
    }

    hydrate();

    const onLicenseUpdated = () => {
      checkStoredUnlock(fingerprint);
    };
    window.addEventListener('bwb:license-updated', onLicenseUpdated);

    return () => {
      active = false;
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
        setRepairResult(result);
        setStage('recovered');
        await savePendingRecovery({
          fingerprint: fp,
          brokenName: file.name,
          brokenSize: file.size,
          result,
          savedAt: Date.now(),
        });
        await checkStoredUnlock(fp);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to rebuild this video container.');
        setStage('failed');
      }
    },
    [checkStoredUnlock, getClient]
  );

  const handleBrokenFile = useCallback(
    async (file: File) => {
      setBrokenFile(file);
      setBrokenSummary({ name: file.name, size: file.size });
      setReferenceFile(null);
      setRepairResult(null);
      setErrorMessage('');
      setUnlockNotice('');
      setStage('diagnosing');
      setProgress({ fraction: 0.1, detail: 'Inspecting container structure...' });

      try {
        const [diag, fp] = await Promise.all([
          getClient().diagnose(file),
          computeFileFingerprint(file),
        ]);
        setDiagnosis(diag);
        setFingerprint(fp);
        await checkStoredUnlock(fp);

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
    [checkStoredUnlock, getClient, runRepair]
  );

  const handleReferenceFile = async (refFile: File) => {
    setReferenceFile(refFile);
    if (brokenFile) {
      await runRepair(brokenFile, refFile, fingerprint);
    }
  };

  const previewLimitSeconds = useMemo(() => {
    if (!repairResult?.duration) return 20;
    return Math.max(3, Math.min(20, repairResult.duration / 2));
  }, [repairResult]);

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || unlocked) return;
    if (vid.currentTime >= previewLimitSeconds) {
      vid.pause();
      vid.currentTime = 0;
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
          fingerprint,
          fileName: brokenFile?.name,
          returnPath: '/#fix',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Checkout failed');
      }

      if ((data.mode === 'dodo' || data.mode === 'stripe') && data.url) {
        if (repairResult && fingerprint) {
          await savePendingRecovery({
            fingerprint,
            brokenName: brokenSummary?.name || brokenFile?.name || repairResult.name,
            brokenSize: brokenSummary?.size || brokenFile?.size || repairResult.blob.size,
            result: repairResult,
            savedAt: Date.now(),
          });
        }
        window.location.href = data.url;
        return;
      }

      // Demo / Test Checkout mode
      if (data.mode === 'demo') {
        if (plan === 'single' && data.token) {
          localStorage.setItem(`${SINGLE_TOKEN_PREFIX}${fingerprint}`, data.token);
          setUnlocked(true);
          setUnlockNotice('Demo payment complete — full video unlocked.');
        } else if (plan === 'lifetime' && data.licenseKey) {
          localStorage.setItem(LIFETIME_STORAGE_KEY, data.licenseKey);
          setUnlocked(true);
          setUnlockNotice(`Demo Lifetime Pass active. Your key: ${data.licenseKey}`);
        }
      }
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
    const data = await res.json();
    if (data.valid) {
      localStorage.setItem(LIFETIME_STORAGE_KEY, trimmed.toUpperCase());
      setUnlocked(true);
      setUnlockNotice(`Lifetime Unlimited active (${trimmed.toUpperCase()})`);
      setShowKeyBox(false);
    } else {
      setErrorMessage('Invalid Lifetime Unlimited license key.');
    }
  };

  const handleDownloadFull = async () => {
    if (!repairResult || !unlocked) return;
    const win = window as Window & {
      showSaveFilePicker?: (opts: {
        suggestedName: string;
        types: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<FileSystemFileHandle>;
    };

    if (repairResult.blob.size > 512 * 1024 * 1024 && win.showSaveFilePicker) {
      try {
        const handle = await win.showSaveFilePicker({
          suggestedName: repairResult.name,
          types: [
            {
              description: 'Repaired Video',
              accept: { 'video/quicktime': ['.mov', '.mp4'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(repairResult.blob);
        await writable.close();
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(repairResult.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = repairResult.name;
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
            {brokenSummary ? `${brokenSummary.name} (${formatBytes(brokenSummary.size)})` : 'Select corrupted video'}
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
                ref={videoRef}
                src={previewUrl}
                controls
                playsInline
                controlsList="nodownload"
                onContextMenu={(e) => e.preventDefault()}
                onTimeUpdate={handleTimeUpdate}
              />
              {!unlocked && (
                <>
                  <div className="preview-watermark">BWB REPAIR PREVIEW</div>
                  <div className="preview-pill">
                    Free preview · {Math.round(previewLimitSeconds)}s cap
                  </div>
                </>
              )}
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
              <div className="meta-label">Output size</div>
              <div className="meta-value">{formatBytes(repairResult.blob.size)}</div>
            </div>
          </div>
        )}

        <div className="wb-footer-row">
          <span style={{ color: 'var(--muted)' }}>Repair unsuccessful?</span>
          <strong>No charge</strong>
        </div>

        {unlockNotice && (
          <div className="alert alert-ok" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span>{unlockNotice}</span>
            {unlocked && (
              <button
                type="button"
                style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontWeight: 700, fontSize: '0.84rem' }}
                onClick={() => {
                  localStorage.removeItem(LIFETIME_STORAGE_KEY);
                  if (fingerprint) localStorage.removeItem(`${SINGLE_TOKEN_PREFIX}${fingerprint}`);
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
              disabled={!repairResult}
              onClick={handleDownloadFull}
            >
              {repairResult
                ? `Download full video — ${repairResult.name}`
                : 'Select a corrupted video above to repair & download'}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={stage !== 'recovered' || checkoutBusy}
                onClick={() => handleCheckout('single')}
              >
                {checkoutBusy ? 'Starting checkout...' : 'Unlock & download — $2.99'}
              </button>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={checkoutBusy}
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
              placeholder="BWB-LIFE-XXXXXXXX-XXXXXXXXXXXX"
              value={lifetimeKeyInput}
              onChange={(e) => setLifetimeKeyInput(e.target.value)}
            />
            <button type="button" className="btn btn-dark btn-sm" onClick={handleActivateKey}>
              Activate key
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
