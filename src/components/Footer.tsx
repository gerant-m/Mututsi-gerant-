import React from 'react';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import kegaIconUrl from '../assets/images/kega_films_icon_1797616508324.jpg';
import type { SiteSettings } from '../types/cinema';
import type { AppView } from './Navbar';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  settings: SiteSettings;
  categories: string[];
  onSelectCategory: (cat: string) => void;
  onNavigate: (view: AppView) => void;
}

function getSafeExternalUrl(raw?: string): string | null {
  const candidate = (raw || '').trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const Footer: React.FC<FooterProps> = ({
  settings,
  categories,
  onSelectCategory,
  onNavigate,
}) => {
  const youtubeHref = getSafeExternalUrl(settings?.youtubeUrl);
  const instagramHref = getSafeExternalUrl(settings?.instagramUrl);
  const tiktokHref = getSafeExternalUrl(settings?.tiktokUrl);
  const whatsappHref = getSafeExternalUrl(settings?.whatsappChannelUrl || settings?.whatsappUrl);
  const phoneDisplay = (settings?.contactPhone || '+250 794 186 614').trim();
  const phoneDigits = phoneDisplay.replace(/[^\d+]/g, '');
  const emailDisplay = (settings?.contactEmail || 'info@kegafilms.net').trim();

  return (
    <footer className="mt-16 border-t border-white/[0.08] bg-[#090E16] pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-12 pt-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-4">
            <div className="inline-flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-white">
              <img
                src={kegaIconUrl}
                alt="KEGA FILMS logo"
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-lg object-cover ring-1 ring-[#22C3E6]/35"
              />
              <span>
                <span className="text-[#22C3E6]">KEGA</span>
                <span className="text-[#F5C518]">FILMS</span>
              </span>
            </div>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#F5C518] uppercase">
              The Home of Agasobanuye
            </p>
            <p className="max-w-sm text-sm text-slate-400 leading-relaxed">
              {settings?.tagline || 'Movies & Series in Kinyarwanda'} — Reba Agasobanuye aho waba uri hose ku buntu no muri VIP. Abasobanuzi: Rocky Kimomo, Junior Giti, Sankara, Savimbi, PK, Gaheza n&apos;abandi.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <PWAInstallButton compact />
            </div>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase border-b border-[#22C3E6]/70 pb-1.5 inline-block">
              Quick Links
            </h3>
            <div className="flex flex-col items-start gap-2 text-sm text-slate-400">
              <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#22C3E6] cursor-pointer">
                About Us
              </button>
              <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#22C3E6] cursor-pointer">
                Privacy Policy
              </button>
              <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#22C3E6] cursor-pointer">
                Terms &amp; Conditions
              </button>
              <button type="button" onClick={() => onNavigate('interpreters')} className="hover:text-[#22C3E6] cursor-pointer">
                Abasobanuzi Profiles
              </button>
              <button type="button" onClick={() => onNavigate('community')} className="hover:text-[#22C3E6] cursor-pointer">
                Community &amp; Requests
              </button>
              <button type="button" onClick={() => onNavigate('coffee')} className="text-[#F5C518] hover:text-amber-300 cursor-pointer">
                Buy Me a Coffee
              </button>
            </div>
          </div>

          <div className="space-y-3 md:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase border-b border-[#22C3E6]/70 pb-1.5 inline-block">
              Follow Us
            </h3>
            <div className="flex flex-col items-start gap-2 text-sm text-slate-400">
              {youtubeHref && (
                <a
                  href={youtubeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  YouTube
                </a>
              )}
              {instagramHref && (
                <a
                  href={instagramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  Instagram
                </a>
              )}
              {tiktokHref && (
                <a
                  href={tiktokHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  TikTok
                </a>
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#22C55E] hover:text-emerald-300 transition-colors"
                >
                  WhatsApp Channel
                </a>
              )}
            </div>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase border-b border-[#22C3E6]/70 pb-1.5 inline-block">
              Contact &amp; Genres
            </h3>
            <div className="flex flex-col items-start gap-2 text-sm text-slate-400">
              {phoneDigits && (
                <a href={`tel:${phoneDigits}`} className="inline-flex items-center gap-2 hover:text-white">
                  <Phone className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                  <span>{phoneDisplay}</span>
                </a>
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>WhatsApp Support</span>
                </a>
              )}
              {emailDisplay && (
                <a href={`mailto:${emailDisplay}`} className="inline-flex items-center gap-2 hover:text-white">
                  <Mail className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                  <span>{emailDisplay}</span>
                </a>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-2 text-xs text-zinc-500">
              {categories.filter((c) => c !== 'All').slice(0, 6).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className="hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-t border-white/[0.06] pt-6 text-xs text-zinc-500">
          <span>
            Copyright © {new Date().getFullYear()} {settings?.siteName || 'KEGAFILMS.NET'}. All Rights Reserved.
          </span>
          <span>Movies &amp; Series in Kinyarwanda</span>
        </div>
      </div>
    </footer>
  );
};
