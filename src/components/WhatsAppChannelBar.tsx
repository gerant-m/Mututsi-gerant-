import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { SiteSettings } from '../types/cinema';

interface WhatsAppChannelBarProps {
  settings: SiteSettings;
  compact?: boolean;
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

export const WhatsAppChannelBar: React.FC<WhatsAppChannelBarProps> = ({
  settings,
  compact = false,
}) => {
  const href = getSafeWhatsAppHref(settings);
  if (!href) return null;

  const message =
    settings.whatsappChannelText?.trim() ||
    'Follow us on WhatsApp for the latest movie updates';

  return (
    <section
      aria-label="WhatsApp Channel"
      className={
        compact
          ? 'w-full h-full'
          : 'mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 pt-8 pb-2'
      }
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`group flex w-full items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-[#0EA96B] via-[#12B976] to-[#0FA568] px-4 sm:px-6 text-white shadow-[0_10px_28px_rgba(16,185,129,0.22)] transition-all duration-200 hover:brightness-110 active:scale-[0.995] ${
          compact ? 'h-full min-h-[54px] py-3' : 'min-h-[54px] py-3.5'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/18 text-white">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4.5 w-4.5"
              aria-hidden="true"
            >
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              <path d="M9.5 9.5c.3 1.4 1.6 3.1 3.6 3.9" />
            </svg>
          </span>
          <p className="text-xs sm:text-sm font-semibold text-white leading-snug line-clamp-2 sm:truncate">
            {message}
          </p>
        </div>

        <ArrowRight
          className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-white transition-transform duration-200 group-hover:translate-x-1"
          aria-hidden="true"
        />
      </a>
    </section>
  );
};
