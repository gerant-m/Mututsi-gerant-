import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-2 rounded-lg font-semibold transition-colors cursor-pointer ${
          compact
            ? 'h-10 border border-white/15 bg-white/[0.06] px-4 text-xs text-white hover:bg-white/15'
            : 'h-11 bg-[#22C3E6] px-5 text-sm font-extrabold text-[#090E16] hover:bg-[#3ad1f2]'
        }`}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>Install KEGAFILMS App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 text-xs font-semibold text-zinc-200 hover:bg-white/15 cursor-pointer"
        >
          <Smartphone className="h-4 w-4 text-[#F5C518]" aria-hidden="true" />
          <span>Install on iPhone / iPad</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#141C2A] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-white">
                  Install KEGAFILMS on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close"
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-zinc-300 list-decimal list-inside">
                <li>
                  Tap the <strong className="text-white">Share</strong> button in Safari at the bottom of your screen.
                </li>
                <li>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-white">Add</strong> — KEGAFILMS will open as a full-screen app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-10 w-full rounded-lg bg-[#22C3E6] text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
