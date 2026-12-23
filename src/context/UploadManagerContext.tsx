import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, getAuthToken, resolveApiUrl } from '../lib/api';

export type UploadJobStatus = 'uploading' | 'completed' | 'failed' | 'interrupted' | 'cancelled';

export interface UploadJob {
  id: string;
  fileName: string;
  labelPrefix: string;
  uploadKey: string;
  sizeBytes: number;
  uploadedBytes: number;
  percent: number;
  statsText: string;
  status: UploadJobStatus;
  url?: string;
  sizeMb?: number;
  error?: string;
  startedAt: number;
  finishedAt?: number;
}

export interface StartUploadOptions {
  uploadKey: string;
  labelPrefix: string;
  onSuccess?: (result: { url: string; sizeMb: number; fileName: string }) => void;
  onError?: (errorMessage: string) => void;
}

export interface UploadToast {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
}

interface UploadManagerValue {
  jobs: UploadJob[];
  activeJob: UploadJob | null;
  isUploading: boolean;
  toast: UploadToast | null;
  clearToast: () => void;
  notificationPermission: NotificationPermission | 'unsupported';
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  startUpload: (file: File, options: StartUploadOptions) => Promise<void>;
  cancelJob: (id: string) => void;
  dismissJob: (id: string) => void;
  clearFinishedJobs: () => void;
}

interface ResumeEntry {
  uploadId: string;
  chunkSize: number;
  totalChunks: number;
  updatedAt: number;
}

interface ActiveUploadHandle {
  cancelled: boolean;
  uploadId?: string;
  xhrs: Set<XMLHttpRequest>;
  wakeAbort: () => void;
}

const STORAGE_KEY = 'kegafilms_upload_jobs_v1';
const RESUME_KEY = 'kegafilms_upload_resume_v1';
const MAX_PERSISTED_JOBS = 12;
const RESUME_TTL_MS = 24 * 60 * 60 * 1000;
const SINGLE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024; // 20 MiB direct request (zero chunk overhead)
const STALL_TIMEOUT_MS = 45_000; // Abort only if 0 bytes move for 45s
const HARD_REQUEST_CAP_MS = 15 * 60_000; // Safety ceiling for a single chunk

const UploadManagerContext = createContext<UploadManagerValue | null>(null);

function fileSignature(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function readResumeMap(): Record<string, ResumeEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(RESUME_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ResumeEntry>;
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const clean: Record<string, ResumeEntry> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.uploadId === 'string' && now - (v.updatedAt || 0) < RESUME_TTL_MS) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveResumeEntry(sig: string, entry: ResumeEntry | null): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readResumeMap();
    if (entry) {
      map[sig] = entry;
    } else {
      delete map[sig];
    }
    window.localStorage.setItem(RESUME_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `~${Math.max(1, Math.round(seconds))}s left`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins < 60) return `~${mins}m ${secs.toString().padStart(2, '0')}s left`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `~${hrs}h ${remMins.toString().padStart(2, '0')}m left`;
}

function readPersistedJobs(): UploadJob[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is UploadJob => Boolean(item && typeof item === 'object' && typeof (item as UploadJob).id === 'string'))
      .slice(0, MAX_PERSISTED_JOBS)
      .map((job) =>
        job.status === 'uploading'
          ? {
              ...job,
              status: 'interrupted' as const,
              statsText: 'Paused — re-select file to resume',
              error: 'Tab closed before upload finished. Re-select the same file to resume from where it stopped.',
            }
          : job
      );
  } catch {
    return [];
  }
}

function writePersistedJobs(jobs: UploadJob[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs.slice(0, MAX_PERSISTED_JOBS)));
  } catch {
    // ignore storage quota failures
  }
}

function getInitialNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

async function sendOsNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const opts = {
    body,
    tag,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    renotify: false,
    silent: false,
  } as NotificationOptions;

  if ('serviceWorker' in navigator) {
    try {
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register('/sw.js').catch(() => undefined);
      }
      if (!reg || !reg.active) {
        reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<undefined>((r) => window.setTimeout(() => r(undefined), 2500)),
        ]);
      }
      if (reg?.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, opts);
        return true;
      }
    } catch {
      // fall through
    }
  }

  try {
    new Notification(title, {
      body,
      tag,
      icon: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}

function waitForOnline(maxWaitMs = 30_000): Promise<void> {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('online', onOnline);
      resolve();
    }, maxWaitMs);
    const onOnline = () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      resolve();
    };
    window.addEventListener('online', onOnline, { once: true });
  });
}

function uploadBinaryWithStallGuard(
  url: string,
  body: Blob,
  headers: Record<string, string>,
  handle: ActiveUploadHandle,
  onProgress: (loadedBytes: number) => void
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    if (handle.cancelled) {
      reject(new Error('Upload cancelled.'));
      return;
    }

    const xhr = new XMLHttpRequest();
    handle.xhrs.add(xhr);

    let lastLoaded = 0;
    let settled = false;
    let stallTimer: number | null = null;
    let hardTimer: number | null = null;

    const cleanup = () => {
      if (stallTimer !== null) window.clearTimeout(stallTimer);
      if (hardTimer !== null) window.clearTimeout(hardTimer);
      handle.xhrs.delete(xhr);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const resetStallTimer = () => {
      if (stallTimer !== null) window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => {
        try {
          xhr.abort();
        } catch {
          // ignore
        }
        fail(new Error('Connection stalled with no progress for 45 seconds.'));
      }, STALL_TIMEOUT_MS);
    };

    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        if (ev.loaded > lastLoaded) {
          lastLoaded = ev.loaded;
          resetStallTimer();
        }
        onProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      cleanup();
      onProgress(body.size);
      resolve({ status: xhr.status, text: xhr.responseText || '' });
    };

    xhr.onerror = () => fail(new Error('Network connection interrupted during upload.'));
    xhr.onabort = () =>
      fail(new Error(handle.cancelled ? 'Upload cancelled.' : 'Upload chunk aborted.'));

    resetStallTimer();
    hardTimer = window.setTimeout(() => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      fail(new Error('Chunk exceeded maximum time limit.'));
    }, HARD_REQUEST_CAP_MS);

    xhr.send(body);
  });
}

export const UploadManagerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [jobs, setJobs] = useState<UploadJob[]>(() => readPersistedJobs());
  const [toast, setToast] = useState<UploadToast | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getInitialNotificationPermission());

  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const activeCountRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const handlesRef = useRef<Map<string, ActiveUploadHandle>>(new Map());

  const showToast = useCallback((kind: UploadToast['kind'], message: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = `t-${Date.now()}`;
    setToast({ id, kind, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    writePersistedJobs(jobs);
  }, [jobs]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.status === 'uploading') || null,
    [jobs]
  );
  const isUploading = Boolean(activeJob);

  useEffect(() => {
    activeCountRef.current = jobs.filter((j) => j.status === 'uploading').length;
  }, [jobs]);

  const acquireWakeLock = useCallback(async () => {
    if (activeCountRef.current <= 0 || wakeLockRef.current) return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock?.request && document.visibilityState === 'visible') {
        const sentinel = await nav.wakeLock.request('screen');
        wakeLockRef.current = sentinel;
      }
    } catch {
      // wake lock optional
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (activeCountRef.current > 0) return;
    const current = wakeLockRef.current;
    wakeLockRef.current = null;
    if (current) {
      await current.release().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          setNotificationPermission(Notification.permission);
        }
        if (activeCountRef.current > 0) {
          wakeLockRef.current = null;
          void acquireWakeLock();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [acquireWakeLock]);

  useEffect(() => {
    if (!isUploading) return;
    const warnBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Upload is still running. Leaving now will pause it.';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isUploading]);

  const requestNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      showToast('info', 'Your browser does not support phone notifications.');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        const sent = await sendOsNotification(
          'KEGAFILMS Upload Alerts ON',
          'You will receive notifications while uploads run and when they finish.',
          'kega-upload-enabled'
        );
        showToast(
          'success',
          sent
            ? 'Phone notifications enabled! Check your notification shade.'
            : 'Alerts enabled! Open the live site in Chrome to receive phone notifications.'
        );
      } else if (result === 'denied') {
        showToast(
          'error',
          'Notifications are blocked by your browser. Enable them in Chrome Settings → Site Settings → Notifications.'
        );
      } else {
        showToast(
          'info',
          'If you are in preview mode, open the live website in Chrome to allow notifications.'
        );
      }
      return result;
    } catch {
      const fallback = Notification.permission;
      setNotificationPermission(fallback);
      showToast('error', 'Could not enable notifications in this browser.');
      return fallback;
    }
  }, [showToast]);

  const updateJob = useCallback((id: string, patch: Partial<UploadJob>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }, []);

  const dismissJob = useCallback((id: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== id));
  }, []);

  const clearFinishedJobs = useCallback(() => {
    setJobs((prev) => prev.filter((j) => j.status === 'uploading'));
  }, []);

  const cancelJob = useCallback(
    (id: string) => {
      const handle = handlesRef.current.get(id);
      if (!handle) return;
      handle.cancelled = true;
      handle.wakeAbort();
      for (const xhr of Array.from(handle.xhrs)) {
        try {
          xhr.abort();
        } catch {
          // ignore
        }
      }
      if (handle.uploadId) {
        void apiRequest('/api/admin/upload/abort', {
          method: 'POST',
          body: JSON.stringify({ uploadId: handle.uploadId }),
        }).catch(() => undefined);
      }
      updateJob(id, {
        status: 'cancelled',
        statsText: 'Cancelled by user',
        error: 'Upload was cancelled.',
        finishedAt: Date.now(),
      });
      showToast('info', 'Upload cancelled.');
    },
    [showToast, updateJob]
  );

  const startUpload = useCallback(
    async (file: File, options: StartUploadOptions) => {
      const jobId = `upl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const sizeMb = Math.max(1, Math.round(file.size / (1024 * 1024)));
      const totalMbText = (file.size / (1024 * 1024)).toFixed(1);
      const startedAt = Date.now();
      let lastNotifiedMilestone = 0;

      const handle: ActiveUploadHandle = {
        cancelled: false,
        xhrs: new Set(),
        wakeAbort: () => {},
      };
      handlesRef.current.set(jobId, handle);

      const initialJob: UploadJob = {
        id: jobId,
        fileName: file.name,
        labelPrefix: options.labelPrefix,
        uploadKey: options.uploadKey,
        sizeBytes: file.size,
        uploadedBytes: 0,
        percent: 0,
        statsText: `0.0 / ${totalMbText} MB · Starting...`,
        status: 'uploading',
        startedAt,
      };

      setJobs((prev) => [initialJob, ...prev].slice(0, MAX_PERSISTED_JOBS));
      activeCountRef.current += 1;
      void acquireWakeLock();

      void sendOsNotification(
        'KEGAFILMS — Upload Started',
        `${options.labelPrefix}: ${file.name} (${totalMbText} MB). Keep Chrome open.`,
        `kega-upload-${jobId}`
      );
      showToast('info', `Upload started: ${file.name} (${totalMbText} MB)`);

      // Sliding-window speed tracker for accurate speed & ETA (unaffected by pauses/retries)
      const speedSamples: Array<{ t: number; bytes: number }> = [];
      let smoothedSpeedBps = 0;
      let lastUiTick = 0;
      const sig = fileSignature(file);

      const updateByteProgress = (uploadedBytes: number, capPct = 97, note?: string) => {
        const now = Date.now();
        if (!note && uploadedBytes < file.size && now - lastUiTick < 180) return;
        lastUiTick = now;

        const clamped = Math.min(file.size, Math.max(0, uploadedBytes));
        speedSamples.push({ t: now, bytes: clamped });
        while (speedSamples.length > 2 && now - speedSamples[0].t > 8000) {
          speedSamples.shift();
        }
        if (speedSamples.length >= 2) {
          const first = speedSamples[0];
          const dt = (now - first.t) / 1000;
          const db = clamped - first.bytes;
          if (dt > 0.3 && db >= 0) {
            const instant = db / dt;
            smoothedSpeedBps =
              smoothedSpeedBps === 0 ? instant : smoothedSpeedBps * 0.65 + instant * 0.35;
          }
        }

        const pct = file.size > 0 ? Math.min(capPct, Math.round((clamped / file.size) * capPct)) : 0;
        const speedMbps = smoothedSpeedBps / (1024 * 1024);
        const doneMb = (clamped / (1024 * 1024)).toFixed(1);
        const remainingBytes = Math.max(0, file.size - clamped);
        const etaText =
          smoothedSpeedBps > 16_384 ? formatEta(remainingBytes / smoothedSpeedBps) : '';

        const statsParts = [`${doneMb} / ${totalMbText} MB`];
        if (speedMbps >= 0.05) statsParts.push(`${speedMbps.toFixed(1)} MB/s`);
        if (etaText) statsParts.push(etaText);
        if (note) statsParts.push(note);

        updateJob(jobId, {
          uploadedBytes: clamped,
          percent: pct,
          statsText: statsParts.join(' · '),
        });

        const milestone = pct >= 75 ? 75 : pct >= 50 ? 50 : pct >= 25 ? 25 : 0;
        if (milestone > lastNotifiedMilestone && pct < 98) {
          lastNotifiedMilestone = milestone;
          void sendOsNotification(
            `KEGAFILMS — Uploading ${pct}%`,
            `${options.labelPrefix}: ${file.name} (${doneMb} / ${totalMbText} MB${etaText ? ` · ${etaText}` : ''})`,
            `kega-upload-${jobId}`
          );
        }
      };

      try {
        const token = getAuthToken();
        let resultUrl = '';

        if (file.size <= SINGLE_UPLOAD_MAX_BYTES) {
          const headers: Record<string, string> = {
            'Content-Type': file.type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(file.name),
            'X-Requested-With': 'KEGAFILMS',
          };
          if (token) headers.Authorization = `Bearer ${token}`;

          let lastErr: Error | null = null;
          for (let attempt = 1; attempt <= 3; attempt++) {
            if (handle.cancelled) throw new Error('Upload cancelled.');
            try {
              await waitForOnline();
              const res = await uploadBinaryWithStallGuard(
                resolveApiUrl('/api/admin/upload'),
                file,
                headers,
                handle,
                (loaded) => updateByteProgress(loaded, 98)
              );
              let json: { url?: string; error?: string } = {};
              try {
                json = JSON.parse(res.text || '{}') as { url?: string; error?: string };
              } catch {
                json = {};
              }
              if (res.status < 200 || res.status >= 300 || !json.url) {
                throw new Error(json.error || `Upload failed (${res.status}).`);
              }
              resultUrl = json.url;
              break;
            } catch (err) {
              if (handle.cancelled) throw err;
              lastErr = err instanceof Error ? err : new Error('Upload failed.');
              if (attempt < 3) {
                updateByteProgress(0, 98, `Retrying (${attempt + 1}/3)...`);
                await new Promise((r) => setTimeout(r, 1200 * attempt));
              }
            }
          }
          if (!resultUrl) {
            throw lastErr || new Error('Upload failed after multiple retries.');
          }
        } else {
          // 8 MiB chunks for movies >= 50 MB (cuts HTTP round-trips & D1 writes by 38%),
          // 5 MiB exact R2 minimum for smaller videos (20-50 MB).
          const defaultChunkSize = file.size >= 50 * 1024 * 1024 ? 8 * 1024 * 1024 : 5 * 1024 * 1024;
          let uploadId = '';
          let chunkSize = defaultChunkSize;
          let totalChunks = Math.ceil(file.size / chunkSize);
          const alreadyDone = new Set<number>();

          // Attempt to resume a previous interrupted upload of the exact same file
          const existing = readResumeMap()[sig];
          if (existing) {
            try {
              const status = await apiRequest<{ ok: boolean; exists?: boolean; uploadedChunks?: number[] }>(
                `/api/admin/upload/status?uploadId=${encodeURIComponent(existing.uploadId)}`
              );
              if (status?.exists && Array.isArray(status.uploadedChunks)) {
                uploadId = existing.uploadId;
                chunkSize = existing.chunkSize;
                totalChunks = existing.totalChunks;
                for (const idx of status.uploadedChunks) {
                  if (idx >= 0 && idx < totalChunks) alreadyDone.add(idx);
                }
              } else {
                saveResumeEntry(sig, null);
              }
            } catch {
              saveResumeEntry(sig, null);
            }
          }

          if (!uploadId) {
            const init = await apiRequest<{ uploadId: string }>('/api/admin/upload/init', {
              method: 'POST',
              body: JSON.stringify({ mimeType: file.type || 'video/mp4', fileName: file.name }),
            });
            uploadId = init.uploadId;
            chunkSize = defaultChunkSize;
            totalChunks = Math.ceil(file.size / chunkSize);
            saveResumeEntry(sig, { uploadId, chunkSize, totalChunks, updatedAt: Date.now() });
          }

          handle.uploadId = uploadId;

          const chunkLoaded = new Array<number>(totalChunks).fill(0);
          const pendingIndices: number[] = [];
          let initialDoneBytes = 0;

          for (let i = 0; i < totalChunks; i++) {
            const start = i * chunkSize;
            const end = Math.min(file.size, start + chunkSize);
            if (alreadyDone.has(i)) {
              chunkLoaded[i] = end - start;
              initialDoneBytes += end - start;
            } else {
              pendingIndices.push(i);
            }
          }

          if (alreadyDone.size > 0) {
            showToast(
              'info',
              `Resuming upload from ${Math.round((initialDoneBytes / file.size) * 100)}% (${alreadyDone.size}/${totalChunks} chunks already saved).`
            );
            speedSamples.push({ t: Date.now(), bytes: initialDoneBytes });
            updateByteProgress(initialDoneBytes, 96, 'Resumed');
          }

          const recalcProgress = (note?: string) => {
            let sum = 0;
            for (let k = 0; k < totalChunks; k++) sum += chunkLoaded[k];
            updateByteProgress(sum, 96, note);
          };

          let fatalErr: Error | null = null;
          let activeWorkers = 0;
          let cursor = 0;

          // Adaptive concurrency: prevents choking slow mobile connections AND maximizes Wi-Fi/fiber speed
          const desiredConcurrency = () => {
            if (pendingIndices.length <= 1) return 1;
            if (smoothedSpeedBps === 0) return 2; // probe with 2 parallel chunks
            const mbps = smoothedSpeedBps / (1024 * 1024);
            if (mbps >= 3.0) return 4;
            if (mbps >= 0.7) return 2;
            return 1; // slow mobile uplink: sequential prevents timeouts & retries!
          };

          const uploadOneChunk = async (chunkIndex: number) => {
            const start = chunkIndex * chunkSize;
            const end = Math.min(file.size, start + chunkSize);
            const slice = file.slice(start, end);
            const chunkHeaders: Record<string, string> = {
              'Content-Type': 'application/octet-stream',
              'X-Upload-Id': uploadId,
              'X-Chunk-Index': String(chunkIndex),
              'X-Requested-With': 'KEGAFILMS',
            };
            if (token) chunkHeaders.Authorization = `Bearer ${token}`;

            let lastErr: Error | null = null;
            for (let attempt = 1; attempt <= 5; attempt++) {
              if (handle.cancelled || fatalErr) {
                throw new Error(handle.cancelled ? 'Upload cancelled.' : fatalErr!.message);
              }
              try {
                await waitForOnline();
                chunkLoaded[chunkIndex] = 0;
                const res = await uploadBinaryWithStallGuard(
                  resolveApiUrl('/api/admin/upload/chunk'),
                  slice,
                  chunkHeaders,
                  handle,
                  (loaded) => {
                    chunkLoaded[chunkIndex] = Math.min(slice.size, loaded);
                    recalcProgress();
                  }
                );
                if (res.status < 200 || res.status >= 300) {
                  let errMsg = `Chunk ${chunkIndex + 1}/${totalChunks} failed (${res.status}).`;
                  try {
                    const parsed = JSON.parse(res.text || '{}') as { error?: string };
                    if (parsed?.error) errMsg = parsed.error;
                  } catch {
                    // keep default
                  }
                  throw new Error(errMsg);
                }
                chunkLoaded[chunkIndex] = slice.size;
                saveResumeEntry(sig, { uploadId, chunkSize, totalChunks, updatedAt: Date.now() });
                recalcProgress();
                return;
              } catch (err) {
                if (handle.cancelled || fatalErr) throw err;
                lastErr = err instanceof Error ? err : new Error('Chunk upload failed.');
                if (attempt < 5) {
                  recalcProgress(`Retrying part ${chunkIndex + 1}/${totalChunks}...`);
                  const backoff = Math.min(8000, 1000 * attempt) + Math.round(Math.random() * 400);
                  await new Promise((r) => setTimeout(r, backoff));
                }
              }
            }
            throw lastErr || new Error(`Chunk ${chunkIndex + 1} failed after 5 attempts.`);
          };

          await new Promise<void>((resolve, reject) => {
            handle.wakeAbort = () => reject(new Error('Upload cancelled.'));

            const pump = () => {
              if (handle.cancelled) {
                reject(new Error('Upload cancelled.'));
                return;
              }
              if (fatalErr) {
                if (activeWorkers === 0) reject(fatalErr);
                return;
              }
              if (cursor >= pendingIndices.length && activeWorkers === 0) {
                resolve();
                return;
              }
              const limit = desiredConcurrency();
              while (activeWorkers < limit && cursor < pendingIndices.length && !fatalErr && !handle.cancelled) {
                const chunkIndex = pendingIndices[cursor++];
                activeWorkers++;
                void uploadOneChunk(chunkIndex)
                  .catch((err) => {
                    if (!fatalErr && !handle.cancelled) {
                      fatalErr = err instanceof Error ? err : new Error('Upload failed.');
                      for (const xhr of Array.from(handle.xhrs)) {
                        try {
                          xhr.abort();
                        } catch {
                          // ignore
                        }
                      }
                    }
                  })
                  .finally(() => {
                    activeWorkers--;
                    pump();
                  });
              }
            };

            pump();
          });

          if (handle.cancelled) throw new Error('Upload cancelled.');

          updateJob(jobId, {
            percent: 98,
            statsText: `${totalMbText} / ${totalMbText} MB · Finalizing on R2...`,
          });

          const done = await apiRequest<{ url: string }>('/api/admin/upload/complete', {
            method: 'POST',
            body: JSON.stringify({
              uploadId,
              totalChunks,
              fileName: file.name,
              mimeType: file.type || 'video/mp4',
            }),
          });
          resultUrl = done.url;
          saveResumeEntry(sig, null);
        }

        updateJob(jobId, {
          status: 'completed',
          uploadedBytes: file.size,
          percent: 100,
          statsText: `${totalMbText} / ${totalMbText} MB · Done`,
          url: resultUrl,
          sizeMb,
          finishedAt: Date.now(),
        });

        options.onSuccess?.({ url: resultUrl, sizeMb, fileName: file.name });

        void sendOsNotification(
          'KEGAFILMS — Upload Complete!',
          `${options.labelPrefix}: ${file.name} (${totalMbText} MB) is live on Cloudflare R2.`,
          `kega-upload-${jobId}`
        );
        showToast('success', `Upload complete: ${file.name} (${totalMbText} MB)`);
      } catch (err) {
        if (handle.cancelled) return;
        const message = err instanceof Error ? err.message : 'Media upload failed.';
        updateJob(jobId, {
          status: 'failed',
          statsText: 'Paused — re-select file to resume',
          error: message,
          finishedAt: Date.now(),
        });
        options.onError?.(message);

        void sendOsNotification(
          'KEGAFILMS — Upload Stopped',
          `${file.name}: ${message}`,
          `kega-upload-${jobId}`
        );
        showToast('error', `Upload stopped: ${message}`);
      } finally {
        handlesRef.current.delete(jobId);
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);
        void releaseWakeLock();
      }
    },
    [acquireWakeLock, releaseWakeLock, showToast, updateJob]
  );

  const value = useMemo<UploadManagerValue>(
    () => ({
      jobs,
      activeJob,
      isUploading,
      toast,
      clearToast,
      notificationPermission,
      requestNotificationPermission,
      startUpload,
      cancelJob,
      dismissJob,
      clearFinishedJobs,
    }),
    [
      jobs,
      activeJob,
      isUploading,
      toast,
      clearToast,
      notificationPermission,
      requestNotificationPermission,
      startUpload,
      cancelJob,
      dismissJob,
      clearFinishedJobs,
    ]
  );

  return (
    <UploadManagerContext.Provider value={value}>{children}</UploadManagerContext.Provider>
  );
};

export function useUploadManager(): UploadManagerValue {
  const ctx = useContext(UploadManagerContext);
  if (!ctx) {
    throw new Error('useUploadManager must be used inside UploadManagerProvider');
  }
  return ctx;
}
