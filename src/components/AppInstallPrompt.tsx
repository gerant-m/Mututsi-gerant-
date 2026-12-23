import React, { useEffect, useState } from 'react';
import { MonitorPlay, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const DISMISS_KEY = 'kegafilms_app_prompt_dismissed_v1';

export const AppInstallPrompt: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DISMISS_KEY);
      setDismissed(saved === '1');
    } catch {
      setDismissed(false);
    }
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage failure
    }
  };

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  return (
    <>
      <aside
        aria-label="Install app"
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-6 sm:w-[400px] z-30 rounded-2xl border border-[#22C3E6]/25 bg-[#141C2A]/95 p-3.5 shadow-2xl backdrop-blur-md space-y-3"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#22C3E6] text-[#090E16]">
            {isIOS ? (
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            ) : (
              <MonitorPlay className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-bold text-white">
              Watch Faster with the App
            </p>
            <p className="text-xs text-slate-400 leading-snug">
              Install KEGAFILMS on your phone or TV for quick HD streaming.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close app prompt"
            className="text-zinc-500 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (isInstallable) {
                void install().then((accepted) => {
                  if (accepted) handleDismiss();
                });
              } else if (isIOS) {
                setShowIOSGuide(true);
              }
            }}
            className="h-9 rounded-lg bg-[#22C3E6] text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] transition-colors cursor-pointer"
          >
            Download App
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="h-9 rounded-lg border border-white/10 bg-white/[0.06] text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
          >
            Not Now
          </button>
        </div>
      </aside>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#141C2A] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Install KEGAFILMS on iOS
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close"
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside">
              <li>
                Tap <strong className="text-white">Share</strong> at the bottom of Safari.
              </li>
              <li>
                Select <strong className="text-white">Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong className="text-white">Add</strong> — the app will appear on your home screen.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => {
                setShowIOSGuide(false);
                handleDismiss();
              }}
              className="h-10 w-full rounded-lg bg-[#22C3E6] text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
