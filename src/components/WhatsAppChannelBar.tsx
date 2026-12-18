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
      className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-3 pb-1"
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-center justify-between gap-3 rounded-xl border border-emerald-500/15 bg-[#0B120F]/90 px-4 py-2.5 transition-colors hover:border-emerald-500/35 hover:bg-[#0E1813]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              <path d="M9.5 9.5c.3 1.4 1.6 3.1 3.6 3.9" />
            </svg>
          </div>
          <p className="text-xs sm:text-[13px] font-medium text-zinc-200 truncate">{message}</p>
        </div>

        <span className="shrink-0 text-xs font-bold text-emerald-400 group-hover:text-emerald-300 whitespace-nowrap">
          + Dukurikire
        </span>
      </a>
    </section>
  );
};
