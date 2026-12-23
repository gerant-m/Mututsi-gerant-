import React, { useState } from 'react';
import { Coffee, X } from 'lucide-react';
import type { SiteSettings } from '../types/cinema';

interface MomoSupportBarProps {
  settings: SiteSettings;
  onOpenSupport: () => void;
  compact?: boolean;
}

const DISMISS_SESSION_KEY = 'kegafilms_coffee_banner_dismissed_v1';

export const MomoSupportBar: React.FC<MomoSupportBarProps> = ({
  settings,
  onOpenSupport,
  compact = false,
}) => {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (compact || typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (settings.supportEnabled === false || dismissed) return null;

  const siteLabel = (settings.siteName || 'KEGAFILMS').replace(/\.NET$/i, '');
  const customHeadline = (settings.supportTitle || '').trim();
  const useDefaultHeadline =
    !customHeadline || customHeadline.toLowerCase().includes('welcome to kegafilms');

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  };

  return (
    <section
      aria-label="Buy Me a Coffee Mobile Money Support"
      className={
        compact
          ? 'w-full h-full'
          : 'mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-2.5 pb-1'
      }
    >
      <div
        className={`relative flex flex-col items-center justify-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#141C2A]/95 shadow-sm ${
          compact
            ? 'h-full min-h-[58px] px-4 py-3 sm:flex-row sm:justify-between sm:text-left'
            : 'px-4 sm:px-9 py-3.5 text-center'
        }`}
      >
        {!compact && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close support banner"
            className="absolute right-2 top-2 sm:top-1/2 sm:-translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        <p
          className={`max-w-full text-xs sm:text-[13px] font-semibold text-slate-100 leading-snug ${
            compact ? 'text-center sm:text-left min-w-0' : 'px-6 sm:px-0'
          }`}
        >
          {useDefaultHeadline ? (
            <>
              Welcome to <span className="font-extrabold text-[#F5C518]">{siteLabel}</span> — Your
              support keeps us going!
            </>
          ) : (
            customHeadline
          )}
        </p>

        <button
          type="button"
          onClick={onOpenSupport}
          className="inline-flex min-h-[38px] shrink-0 max-w-full items-center justify-center gap-2 rounded-lg bg-[#F5C518] px-3.5 sm:px-4 py-2 text-center text-xs sm:text-[13px] font-extrabold leading-tight text-[#090E16] shadow-[0_6px_18px_rgba(245,197,24,0.25)] transition-all hover:bg-[#ffd23f] active:scale-[0.99] cursor-pointer"
        >
          <Coffee className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Buy Me a Coffee | With Mobile Money</span>
        </button>
      </div>
    </section>
  );
};
