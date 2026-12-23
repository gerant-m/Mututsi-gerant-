import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, getAuthToken, resolveApiUrl } from '../lib/api';

export type UploadJobStatus = 'uploading' | 'completed' | 'failed' | 'interrupted';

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
  dismissJob: (id: string) => void;
  clearFinishedJobs: () => void;
}

const STORAGE_KEY = 'kegafilms_upload_jobs_v1';
const MAX_PERSISTED_JOBS = 12;

const UploadManagerContext = createContext<UploadManagerValue | null>(null);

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
              statsText: 'Stopped when browser closed',
              error: 'Browser tab was closed or killed before upload completed. Please start this upload again.',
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
        // Ensure SW registration exists when VitePWA hasn't registered yet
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

  // Fallback for desktop browsers only (Android Chrome requires ServiceWorkerRegistration)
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

function waitForOnline(maxWaitMs = 20_000): Promise<void> {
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

function uploadBinaryWithProgress(
  url: string,
  body: Blob,
  headers: Record<string, string>,
  onProgress: (loadedBytes: number) => void
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.timeout = 180_000;
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) onProgress(ev.loaded);
    };
    xhr.onload = () => {
      onProgress(body.size);
      resolve({ status: xhr.status, text: xhr.responseText || '' });
    };
    xhr.onerror = () => reject(new Error('Network connection interrupted during upload.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Check your internet speed and retry.'));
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

  // Re-acquire wake lock and refresh notification permission when returning to Chrome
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

  // Warn before closing tab while uploading
  useEffect(() => {
    if (!isUploading) return;
    const warnBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Upload is still running. Leaving now will stop it.';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isUploading]);

  const requestNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      showToast('info', 'Browser yawe ntiyemera phone notifications.');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        const sent = await sendOsNotification(
          'KEGAFILMS Upload Alerts ON',
          'Uzajya ubona notification hejuru ya telefone upload iri gukora n’iyo irangiye.',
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
      showToast('error', 'Ntibyakunze gufungura notifications muri iyi browser.');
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

  const startUpload = useCallback(
    async (file: File, options: StartUploadOptions) => {
      const jobId = `upl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const sizeMb = Math.max(1, Math.round(file.size / (1024 * 1024)));
      const totalMbText = (file.size / (1024 * 1024)).toFixed(1);
      const startedAt = Date.now();
      let lastNotifiedMilestone = 0;

      const initialJob: UploadJob = {
        id: jobId,
        fileName: file.name,
        labelPrefix: options.labelPrefix,
        uploadKey: options.uploadKey,
        sizeBytes: file.size,
        uploadedBytes: 0,
        percent: 0,
        statsText: `0.0 / ${totalMbText} MB`,
        status: 'uploading',
        startedAt,
      };

      setJobs((prev) => [initialJob, ...prev].slice(0, MAX_PERSISTED_JOBS));
      activeCountRef.current += 1;
      void acquireWakeLock();

      void sendOsNotification(
        `KEGAFILMS — Upload Yatangiye`,
        `${options.labelPrefix}: ${file.name} (${totalMbText} MB). Siga Chrome ifunguye.`,
        `kega-upload-${jobId}`
      );
      showToast('info', `Upload yatangiye: ${file.name} (${totalMbText} MB)`);

      let lastUiTick = 0;
      const updateByteProgress = (uploadedBytes: number, capPct = 97) => {
        const now = Date.now();
        if (uploadedBytes < file.size && now - lastUiTick < 150) return;
        lastUiTick = now;
        const clamped = Math.min(file.size, Math.max(0, uploadedBytes));
        const pct = file.size > 0 ? Math.min(capPct, Math.round((clamped / file.size) * capPct)) : 0;
        const elapsedSec = Math.max(0.2, (now - startedAt) / 1000);
        const speedMbps = clamped / (1024 * 1024) / elapsedSec;
        const doneMb = (clamped / (1024 * 1024)).toFixed(1);

        updateJob(jobId, {
          uploadedBytes: clamped,
          percent: pct,
          statsText: `${doneMb} / ${totalMbText} MB · ${speedMbps.toFixed(1)} MB/s`,
        });

        const milestone = pct >= 75 ? 75 : pct >= 50 ? 50 : pct >= 25 ? 25 : 0;
        if (milestone > lastNotifiedMilestone && pct < 98) {
          lastNotifiedMilestone = milestone;
          void sendOsNotification(
            `KEGAFILMS — Uploading ${pct}%`,
            `${options.labelPrefix}: ${file.name} (${doneMb} / ${totalMbText} MB)`,
            `kega-upload-${jobId}`
          );
        }
      };

      try {
        // 5 MiB exact minimum required by Cloudflare R2 multipart upload
        const chunkSize = 5 * 1024 * 1024;
        const token = getAuthToken();
        let resultUrl = '';

        if (file.size <= chunkSize) {
          const headers: Record<string, string> = {
            'Content-Type': file.type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(file.name),
            'X-Requested-With': 'KEGAFILMS',
          };
          if (token) headers.Authorization = `Bearer ${token}`;

          let lastErr: Error | null = null;
          for (let attempt = 1; attempt <= 3; attempt++) {
            try {
              await waitForOnline();
              const res = await uploadBinaryWithProgress(
                resolveApiUrl('/api/admin/upload'),
                file,
                headers,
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
              lastErr = err instanceof Error ? err : new Error('Upload failed.');
              if (attempt < 3) {
                await new Promise((r) => setTimeout(r, 1200 * attempt));
              }
            }
          }
          if (!resultUrl) {
            throw lastErr || new Error('Upload failed after multiple retries.');
          }
        } else {
          const init = await apiRequest<{ uploadId: string }>('/api/admin/upload/init', {
            method: 'POST',
            body: JSON.stringify({ mimeType: file.type || 'video/mp4', fileName: file.name }),
          });

          const totalChunks = Math.ceil(file.size / chunkSize);
          const chunkLoaded = new Array<number>(totalChunks).fill(0);
          const recalcProgress = () => {
            let sum = 0;
            for (let k = 0; k < totalChunks; k++) sum += chunkLoaded[k];
            updateByteProgress(sum, 96);
          };

          const uploadOneChunk = async (chunkIndex: number) => {
            const slice = file.slice(chunkIndex * chunkSize, (chunkIndex + 1) * chunkSize);
            const chunkHeaders: Record<string, string> = {
              'Content-Type': 'application/octet-stream',
              'X-Upload-Id': init.uploadId,
              'X-Chunk-Index': String(chunkIndex),
              'X-Requested-With': 'KEGAFILMS',
            };
            if (token) chunkHeaders.Authorization = `Bearer ${token}`;

            let lastErr: Error | null = null;
            for (let attempt = 1; attempt <= 5; attempt++) {
              try {
                await waitForOnline();
                chunkLoaded[chunkIndex] = 0;
                const res = await uploadBinaryWithProgress(
                  resolveApiUrl('/api/admin/upload/chunk'),
                  slice,
                  chunkHeaders,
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
                    // keep default message
                  }
                  throw new Error(errMsg);
                }
                chunkLoaded[chunkIndex] = slice.size;
                recalcProgress();
                return;
              } catch (err) {
                lastErr = err instanceof Error ? err : new Error('Chunk upload failed.');
                if (attempt < 5) {
                  await new Promise((r) => setTimeout(r, 1000 * attempt));
                }
              }
            }
            throw lastErr || new Error(`Chunk ${chunkIndex + 1} failed after 5 attempts.`);
          };

          // Upload up to 3 chunks in parallel for faster speed on mobile/broadband
          const concurrency = Math.min(3, totalChunks);
          let nextIdx = 0;
          const worker = async () => {
            while (nextIdx < totalChunks) {
              const idx = nextIdx++;
              await uploadOneChunk(idx);
            }
          };
          await Promise.all(Array.from({ length: concurrency }, () => worker()));

          updateJob(jobId, {
            percent: 98,
            statsText: 'Finalizing video on R2...',
          });

          const done = await apiRequest<{ url: string }>('/api/admin/upload/complete', {
            method: 'POST',
            body: JSON.stringify({
              uploadId: init.uploadId,
              totalChunks,
              fileName: file.name,
              mimeType: file.type || 'video/mp4',
            }),
          });
          resultUrl = done.url;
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
          'KEGAFILMS — Upload Yarangiye!',
          `${options.labelPrefix}: ${file.name} (${totalMbText} MB) yagiye kuri Cloudflare R2.`,
          `kega-upload-${jobId}`
        );
        showToast('success', `Upload yarangiye: ${file.name} (${totalMbText} MB)`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Media upload failed.';
        updateJob(jobId, {
          status: 'failed',
          statsText: 'Upload failed',
          error: message,
          finishedAt: Date.now(),
        });
        options.onError?.(message);

        void sendOsNotification(
          'KEGAFILMS — Upload Yahagaze',
          `${file.name}: ${message}`,
          `kega-upload-${jobId}`
        );
        showToast('error', `Upload yahagaze: ${message}`);
      } finally {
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
