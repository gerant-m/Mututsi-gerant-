import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useUploadManager } from '../context/UploadManagerContext';

interface GlobalUploadDockProps {
  onOpenAdmin: () => void;
  isAdminView: boolean;
}

export const GlobalUploadDock: React.FC<GlobalUploadDockProps> = ({
  onOpenAdmin,
  isAdminView,
}) => {
  const {
    jobs,
    activeJob,
    toast,
    clearToast,
    notificationPermission,
    requestNotificationPermission,
    cancelJob,
    dismissJob,
    clearFinishedJobs,
  } = useUploadManager();
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const headlineJob = activeJob || jobs[0];
  const hasFinished = jobs.some((j) => j.status !== 'uploading');

  const handleCopy = (id: string, url: string) => {
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1800);
  };

  return (
    <>
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-20 inset-x-3 sm:left-auto sm:right-5 sm:w-[390px] z-50 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-2xl backdrop-blur-xl ${
            toast.kind === 'success'
              ? 'border-[#22C55E]/40 bg-[#0A1F16]/95 text-emerald-100'
              : toast.kind === 'error'
                ? 'border-[#F97316]/45 bg-[#23140A]/95 text-orange-100'
                : 'border-[#22C3E6]/40 bg-[#0E1A2A]/95 text-cyan-100'
          }`}
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#22C55E]" aria-hidden="true" />
          ) : toast.kind === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#F97316]" aria-hidden="true" />
          ) : (
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#22C3E6]" aria-hidden="true" />
          )}
          <p className="text-xs font-medium leading-snug flex-1">{toast.message}</p>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Close notification"
            className="text-white/60 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {jobs.length > 0 && (
        <aside
          aria-label="Background uploads"
          className="fixed z-40 left-3 right-3 sm:left-auto sm:right-5 sm:w-[380px] bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5"
        >
          <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0D131D]/95 text-slate-100 shadow-2xl backdrop-blur-xl">
            <div
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 cursor-pointer hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {activeJob ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#22C3E6]" aria-hidden="true" />
                ) : headlineJob.status === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#F5C518]" aria-hidden="true" />
                )}

                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {activeJob
                      ? `${activeJob.labelPrefix}: ${activeJob.fileName}`
                      : headlineJob.status === 'completed'
                        ? `Uploaded: ${headlineJob.fileName}`
                        : headlineJob.status === 'cancelled'
                          ? `Cancelled: ${headlineJob.fileName}`
                          : `Stopped: ${headlineJob.fileName}`}
                  </p>
                  <p className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
                    {headlineJob.statsText}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeJob && (
                  <span className="font-mono text-xs font-bold text-[#22C3E6] tabular-nums">
                    {activeJob.percent}%
                  </span>
                )}
                {expanded ? (
                  <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
                )}
              </div>
            </div>

            {activeJob && notificationPermission === 'default' && !expanded && (
              <div className="border-t border-white/[0.08] bg-[#F5C518]/10 px-3 py-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-amber-200 truncate">
                  Get upload alerts on your phone
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void requestNotificationPermission();
                  }}
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-[#F5C518] px-2 text-[10px] font-extrabold text-[#090E16] hover:bg-amber-300 cursor-pointer"
                >
                  <Bell className="h-3 w-3" aria-hidden="true" />
                  <span>Enable</span>
                </button>
              </div>
            )}

            {activeJob && (
              <div className="h-1 w-full bg-white/10">
                <div
                  className="h-full bg-[#22C3E6] transition-all duration-150"
                  style={{ width: `${activeJob.percent}%` }}
                />
              </div>
            )}

            {expanded && (
              <div className="border-t border-white/[0.08] p-3 space-y-2.5 max-h-64 overflow-y-auto">
                {notificationPermission === 'default' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void requestNotificationPermission();
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#F5C518]/30 bg-[#F5C518]/10 px-3 py-2 text-[11px] font-bold text-[#F5C518] hover:bg-[#F5C518]/20 cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Turn on phone notifications</span>
                  </button>
                )}

                <div className="space-y-2">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      className="rounded-xl border border-white/[0.08] bg-[#141C2A] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-white">
                            {job.labelPrefix}: {job.fileName}
                          </p>
                          <p className="font-mono text-[10px] text-slate-400 tabular-nums">
                            {job.statsText}
                          </p>
                          {job.error && (
                            <p className="text-[10px] text-amber-300 leading-snug mt-0.5">{job.error}</p>
                          )}
                        </div>
                        {job.status === 'uploading' ? (
                          <button
                            type="button"
                            onClick={() => cancelJob(job.id)}
                            aria-label="Cancel upload"
                            className="shrink-0 rounded-md border border-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:border-[#F97316] hover:text-[#F97316] cursor-pointer"
                          >
                            Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => dismissJob(job.id)}
                            aria-label="Dismiss upload"
                            className="text-slate-500 hover:text-white cursor-pointer shrink-0"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {job.status === 'uploading' && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full bg-[#22C3E6] transition-all duration-150"
                            style={{ width: `${job.percent}%` }}
                          />
                        </div>
                      )}

                      {job.status === 'completed' && job.url && (
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(job.id, job.url!)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 text-[10px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                          >
                            {copiedId === job.id ? (
                              <>
                                <Check className="h-3 w-3 text-[#22C55E]" aria-hidden="true" />
                                <span className="text-[#22C55E]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Copy Video URL</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                  {!isAdminView ? (
                    <button
                      type="button"
                      onClick={() => {
                        setExpanded(false);
                        onOpenAdmin();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#22C3E6] hover:underline cursor-pointer"
                    >
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      <span>Open Admin Studio</span>
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-500">
                      Interruptions auto-resume when re-selecting the file
                    </span>
                  )}

                  {hasFinished && (
                    <button
                      type="button"
                      onClick={clearFinishedJobs}
                      className="text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear done
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
};
