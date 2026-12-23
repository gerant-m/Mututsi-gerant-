import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Info, Play, Plus, Shuffle } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { formatDuration } from '../utils/formatters';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface HeroBannerProps {
  featuredTitles: TitleItem[];
  allTitles: TitleItem[];
  narrators: Narrator[];
  myList: string[];
  onPlayTitle: (title: TitleItem) => void;
  onInspectTitle: (title: TitleItem) => void;
  onToggleMyList: (titleId: string) => void;
  onSelectInterpreter: (narratorId: string) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  featuredTitles,
  allTitles,
  narrators,
  myList,
  onPlayTitle,
  onInspectTitle,
  onToggleMyList,
  onSelectInterpreter,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  const heroList = featuredTitles.length > 0 ? featuredTitles : allTitles.slice(0, 5);
  const safeIndex = heroList.length > 0 ? activeIndex % heroList.length : 0;
  const activeTitle = heroList[safeIndex] || null;

  const handleSurpriseMe = () => {
    const pool = allTitles.length > 0 ? allTitles : heroList;
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) onInspectTitle(pick);
  };

  if (!activeTitle) {
    return (
      <section className="relative flex min-h-[44vh] items-center justify-center bg-gradient-to-b from-[#111C2D] via-[#0D131D] to-[#0D131D] pt-24 pb-12 px-4 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-2xl text-center space-y-3">
          <p className="text-[11px] font-semibold tracking-[0.26em] text-[#F5C518] uppercase">
            KEGAFILMS.NET
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
            Inzu y’Agasobanuye
          </h1>
          <p className="mx-auto max-w-md text-sm text-slate-400 leading-relaxed">
            Filime na series nshya ziri hafi kugeraho. Injira muri Admin Studio ushyireho izambere.
          </p>
        </div>
      </section>
    );
  }

  const narrator = narrators.find((n) => n.id === activeTitle.narratorId);
  const isSaved = myList.includes(activeTitle.id);
  const backdropUrl = resolvePosterImageSrc(activeTitle.backdropUrl || activeTitle.posterUrl);
  const runtimeLabel =
    activeTitle.type === 'series'
      ? `${activeTitle.seasons?.length || 1} Season${(activeTitle.seasons?.length || 1) > 1 ? 's' : ''}`
      : formatDuration(activeTitle.durationMinutes);

  return (
    <section className="group/hero relative flex min-h-[400px] sm:min-h-[440px] lg:min-h-[480px] items-end overflow-hidden bg-[#0D131D] pt-24 pb-8 sm:pb-10">
      {/* Full-Bleed Navy-Slate Cinema Backdrop */}
      {backdropUrl ? (
        <div className="pointer-events-none absolute inset-0">
          <img
            src={backdropUrl}
            alt={activeTitle.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top sm:object-center opacity-80 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0D131D] via-[#0D131D]/70 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D131D] via-[#0D131D]/35 to-[#090E16]/60" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_24%,rgba(34,195,230,0.18),transparent_52%),radial-gradient(circle_at_12%_18%,rgba(245,197,24,0.12),transparent_44%)]" />
      )}

      {/* Subtle Desktop Slide Controls */}
      {heroList.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev - 1 + heroList.length) % heroList.length)}
            aria-label="Previous featured title"
            className="hidden md:flex absolute left-5 top-1/2 z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/60 text-white/90 opacity-0 backdrop-blur-md transition-opacity group-hover/hero:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev + 1) % heroList.length)}
            aria-label="Next featured title"
            className="hidden md:flex absolute right-5 top-1/2 z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/60 text-white/90 opacity-0 backdrop-blur-md transition-opacity group-hover/hero:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="max-w-xl space-y-3">
          {/* Clean Unboxed Metadata Line */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-300 tabular-nums">
            <span className="font-semibold tracking-wider text-[#22C3E6] uppercase">
              {activeTitle.type === 'series' ? 'Series' : 'Filime'}
            </span>
            {activeTitle.type === 'series' && activeTitle.seriesStatus && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span
                  className={
                    activeTitle.seriesStatus === 'completed'
                      ? 'font-semibold text-[#22C55E]'
                      : 'font-semibold text-[#F97316]'
                  }
                >
                  {activeTitle.seriesStatus === 'completed' ? 'Yarangiye' : 'Irakomeza'}
                </span>
              </>
            )}
            {activeTitle.year && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{activeTitle.year}</span>
              </>
            )}
            {runtimeLabel && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{runtimeLabel}</span>
              </>
            )}
            {Array.isArray(activeTitle.genres) && activeTitle.genres[0] && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{activeTitle.genres[0]}</span>
              </>
            )}
            {narrator && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => onSelectInterpreter(narrator.id)}
                  className="text-white hover:text-[#F5C518] transition-colors cursor-pointer"
                >
                  {narrator.name}
                </button>
              </>
            )}
            {activeTitle.accessTier === 'vip' && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-semibold text-[#F5C518]">VIP</span>
              </>
            )}
          </div>

          {/* Signature Display Title */}
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.06] text-balance">
            {activeTitle.title}
          </h1>

          {/* Concise Synopsis */}
          <p className="max-w-lg text-sm text-slate-300/90 leading-relaxed line-clamp-2">
            {activeTitle.synopsis ||
              'Kurikira iyi filime yasobanuwe mu Kinyarwanda muri HD kuri KEGAFILMS.'}
          </p>

          {/* Cyan Primary CTA + Gold Surprise Me CTA */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
            <button
              type="button"
              onClick={() => onPlayTitle(activeTitle)}
              className="inline-flex h-10 sm:h-11 items-center gap-2 rounded-lg bg-[#22C3E6] px-5 sm:px-6 text-xs sm:text-sm font-extrabold tracking-wide text-[#090E16] shadow-[0_8px_24px_rgba(34,195,230,0.3)] hover:bg-[#3ad1f2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Reba Nonaha</span>
            </button>

            <button
              type="button"
              onClick={handleSurpriseMe}
              className="inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-lg bg-[#F5C518] px-4 sm:px-5 text-xs sm:text-sm font-bold text-[#090E16] shadow-[0_8px_22px_rgba(245,197,24,0.22)] hover:bg-[#e5b613] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              <span>Mpitiramo</span>
            </button>

            <button
              type="button"
              onClick={() => onInspectTitle(activeTitle)}
              className="inline-flex h-10 sm:h-11 items-center gap-1.5 rounded-lg border border-white/15 bg-[#141C2A]/75 px-4 text-xs sm:text-sm font-medium text-white backdrop-blur-md hover:bg-[#1E2A3F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>Amakuru</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleMyList(activeTitle.id)}
              aria-label={isSaved ? 'Remove from My List' : 'Save to My List'}
              className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-lg border border-white/15 bg-[#141C2A]/75 text-white backdrop-blur-md hover:bg-[#1E2A3F] transition-colors shrink-0 cursor-pointer"
            >
              {isSaved ? (
                <Check className="h-4 w-4 text-[#F5C518]" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Minimal Slide Dashes */}
        {heroList.length > 1 && (
          <div className="mt-6 flex items-center justify-start sm:justify-end gap-1.5">
            {heroList.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show ${item.title}`}
                className={`h-[3px] rounded-full transition-all cursor-pointer ${
                  idx === safeIndex
                    ? 'w-8 bg-[#22C3E6]'
                    : 'w-4 bg-white/25 hover:bg-white/50'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
