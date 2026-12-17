import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Info, Play, Plus, Star } from 'lucide-react';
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

  const heroList = featuredTitles.length > 0 ? featuredTitles : allTitles.slice(0, 4);
  const safeIndex = heroList.length > 0 ? activeIndex % heroList.length : 0;
  const activeTitle = heroList[safeIndex] || null;

  if (!activeTitle) {
    return (
      <section className="relative flex min-h-[58vh] items-center justify-center border-b border-white/[0.06] bg-gradient-to-b from-[#14090B] via-[#0B0B0E] to-[#080808] pt-24 pb-14 px-4 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-3xl text-center space-y-4">
          <p className="text-xs font-semibold tracking-[0.22em] text-[#D6B46A] uppercase">
            KEGAFILMS.NET · The Home of Agasobanuye
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
            Curated Kinyarwanda Cinema & Multi-Season Series
          </h1>
          <p className="mx-auto max-w-xl text-sm sm:text-base text-zinc-300 leading-relaxed">
            No published titles are visible yet. Sign in to your KEGAFILMS Admin Studio in MY KEGA to publish or upload movies and series.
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
    <section className="group/hero relative flex min-h-[520px] sm:min-h-[600px] lg:min-h-[650px] items-end overflow-hidden bg-[#080808] pt-24 pb-10 sm:pb-14">
      {/* Full-Bleed Atmospheric Backdrop */}
      {backdropUrl ? (
        <div className="pointer-events-none absolute inset-0">
          <img
            src={backdropUrl}
            alt={activeTitle.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top sm:object-center opacity-80 transition-transform duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080808] via-[#080808]/65 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/40 to-black/55" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_25%,rgba(229,9,20,0.22),transparent_55%),radial-gradient(circle_at_15%_20%,rgba(214,180,106,0.12),transparent_45%)]" />
      )}

      {/* Subtle Desktop Left/Right Arrows */}
      {heroList.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev - 1 + heroList.length) % heroList.length)}
            aria-label="Previous featured title"
            className="hidden md:flex absolute left-4 top-1/2 z-20 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/hero:opacity-100 hover:bg-[#E50914] hover:border-[#E50914] cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev + 1) % heroList.length)}
            aria-label="Next featured title"
            className="hidden md:flex absolute right-4 top-1/2 z-20 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/hero:opacity-100 hover:bg-[#E50914] hover:border-[#E50914] cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="max-w-xl space-y-4">
          {/* Quiet Duration & Year Line */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300 tabular-nums">
            {runtimeLabel && <span>Duration: {runtimeLabel}</span>}
            {activeTitle.year && (
              <>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span>{activeTitle.year}</span>
              </>
            )}
            {activeTitle.accessTier === 'vip' && (
              <>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="font-semibold text-[#D6B46A]">VIP Exclusive</span>
              </>
            )}
          </div>

          {/* Star / Genres / Interpreter Line */}
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-zinc-200">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-400 tabular-nums">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span>{activeTitle.type === 'series' ? 'Series' : 'Movie'}</span>
            </span>
            {Array.isArray(activeTitle.genres) && activeTitle.genres.length > 0 && (
              <>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="text-zinc-300">{activeTitle.genres.slice(0, 3).join(' · ')}</span>
              </>
            )}
            {narrator && (
              <>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <button
                  type="button"
                  onClick={() => onSelectInterpreter(narrator.id)}
                  className="font-medium text-[#D6B46A] hover:underline cursor-pointer"
                >
                  Agasobanuye by {narrator.name}
                </button>
              </>
            )}
          </div>

          {/* Bold Editorial Headline */}
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold tracking-tight text-white leading-[1.06] text-balance">
            {activeTitle.title}
          </h1>

          {/* Synopsis */}
          <p className="max-w-lg text-sm sm:text-base text-zinc-300 leading-relaxed line-clamp-3">
            {activeTitle.synopsis ||
              'Stream this curated Kinyarwanda Agasobanuye feature in HD on KEGAFILMS.NET.'}
          </p>

          {/* Rounded-Full Cinema Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onPlayTitle(activeTitle)}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#E50914] px-7 text-xs sm:text-sm font-bold tracking-wider text-white uppercase shadow-[0_10px_28px_rgba(229,9,20,0.42)] hover:bg-[#cc0812] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Watch</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleMyList(activeTitle.id)}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-6 text-xs sm:text-sm font-semibold tracking-wide text-white uppercase backdrop-blur-md hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSaved ? (
                <>
                  <Check className="h-4 w-4 text-[#D6B46A]" aria-hidden="true" />
                  <span>In List</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add List</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onInspectTitle(activeTitle)}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-4 text-xs sm:text-sm font-medium text-zinc-200 backdrop-blur-md hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>{activeTitle.type === 'series' ? 'Episodes' : 'Details'}</span>
            </button>
          </div>
        </div>

        {/* Bottom Centered Progress Dash Indicators */}
        {heroList.length > 1 && (
          <div className="mt-8 flex items-center justify-center gap-2">
            {heroList.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show ${item.title}`}
                className={`h-1 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex ? 'w-9 bg-white' : 'w-6 bg-white/30 hover:bg-white/55'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
