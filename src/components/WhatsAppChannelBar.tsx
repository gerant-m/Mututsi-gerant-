import React from 'react';
import type { SiteSettings } from '../types/cinema';

interface WhatsAppChannelBarProps {
  settings: SiteSettings;
}

function getSafeWhatsAppHref(settings: SiteSettings): string | null {
  const candidate = (settings.whatsappChannelUrl || settings.whatsappUrl || '').trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const WhatsAppChannelBar: React.FC<WhatsAppChannelBarProps> = ({ settings }) => {
  const href = getSafeWhatsAppHref(settings);
  if (!href) return null;

  const message =
    settings.whatsappChannelText?.trim() ||
    'Kurikira WhatsApp Channel yacu umenye filime nshya zikimara kugera ku rubuga';

  return (
    <section
      aria-label="WhatsApp Channel"
      className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-2 pb-4"
    >
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-[#0D1411] px-4 py-3.5 shadow-lg">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              <path d="M9.5 9.5c.3 1.4 1.6 3.1 3.6 3.9" />
            </svg>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-white leading-snug">
            {message}
          </p>
        </div>

        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
        >
          <span>+ Dukurikire</span>
        </a>
      </div>
    </section>
  );
};
