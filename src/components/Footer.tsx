import React from 'react';
import type { SiteSettings } from '../types/cinema';
import type { AppView } from './Navbar';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  settings: SiteSettings;
  categories: string[];
  onSelectCategory: (cat: string) => void;
  onNavigate: (view: AppView) => void;
}

export const Footer: React.FC<FooterProps> = ({
  settings,
  categories,
  onSelectCategory,
  onNavigate,
}) => {
  return (
    <footer className="mt-16 border-t border-white/[0.08] bg-[#060608] pb-20 md:pb-12 pt-12">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <div className="font-display text-xl font-extrabold tracking-tight text-white">
              KEGA<span className="text-[#E50914]">FILMS</span>
            </div>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#D6B46A] uppercase">
              The Home of Agasobanuye
            </p>
            <p className="max-w-sm text-sm text-zinc-400 leading-relaxed">
              {settings?.tagline || 'Movies & Series in Kinyarwanda'} — Stream curated films, multi-season series, and Rwanda’s top Kinyarwanda film interpreters.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {settings?.whatsappUrl && (
                <a
                  href={settings.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                >
                  WhatsApp Support
                </a>
              )}
              {settings?.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center rounded-lg border border-pink-500/30 bg-pink-500/10 px-4 text-xs font-semibold text-pink-300 hover:bg-pink-500/20 transition-colors"
                >
                  Instagram @kega_update
                </a>
              )}
              <PWAInstallButton compact />
            </div>
          </div>

          <div className="space-y-3 md:col-span-4">
            <h3 className="text-xs font-semibold tracking-wider text-zinc-300 uppercase">
              Browse Categories
            </h3>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-400">
              {categories.filter((c) => c !== 'All').map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-zinc-300 uppercase">
              Platform
            </h3>
            <div className="flex flex-col items-start gap-2 text-sm text-zinc-400">
              <button type="button" onClick={() => onNavigate('movies')} className="hover:text-white cursor-pointer">
                Movies Catalog
              </button>
              <button type="button" onClick={() => onNavigate('series')} className="hover:text-white cursor-pointer">
                TV Series & Seasons
              </button>
              <button type="button" onClick={() => onNavigate('interpreters')} className="hover:text-white cursor-pointer">
                Abasobanuzi Profiles
              </button>
              <button type="button" onClick={() => onNavigate('community')} className="hover:text-white cursor-pointer">
                Community & Requests
              </button>
              <button type="button" onClick={() => onNavigate('account')} className="hover:text-white cursor-pointer">
                MY KEGA & VIP
              </button>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-t border-white/[0.06] pt-6 text-xs text-zinc-500">
          <span>© {new Date().getFullYear()} {settings?.siteName || 'KEGAFILMS.NET'}. All rights reserved.</span>
          <span>Movies & Series in Kinyarwanda</span>
        </div>
      </div>
    </footer>
  );
};
