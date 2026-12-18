import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Info, Play, Plus, X } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { formatDuration } from '../utils/formatters';
import { parseVideoUrl, resolvePosterImageSrc } from '../utils/videoUrl';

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
  const [trailerOpen, setTrailerOpen] = useState(false);

  const heroList = featuredTitles.length > 0 ? featuredTitles : allTitles.slice(0, 5);
  const safeIndex = heroList.length > 0 ? activeIndex % heroList.length : 0;
  const activeTitle = heroList[safeIndex] || null;

  if (!activeTitle) {
    return (
      <section className="relative flex min-h-[54vh] items-center justify-center bg-gradient-to-b from-[#130C0E] via-[#0B0B0F] to-[#070709] pt-24 pb-14 px-4 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-2xl text-center space-y-3">
          <p className="text-[11px] font-semibold tracking-[0.26em] text-[#DFB76C] uppercase">
            KEGAFILMS.NET
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
            Inzu y’Agasobanuye
          </h1>
          <p className="mx-auto max-w-md text-sm text-zinc-400 leading-relaxed">
            Filime na series nshya ziri hafi kugeraho. Injira muri Admin Studio ushyireho izambere.
          </p>
        </div>
      </section>
    );
  }

  const narrator = narrators.find((n) => n.id === activeTitle.narratorId);
  const isSaved = myList.includes(activeTitle.id);
  const backdropUrl = resolvePosterImageSrc(activeTitle.backdropUrl || activeTitle.posterUrl);
  const parsedTrailer = activeTitle.trailerUrl ? parseVideoUrl(activeTitle.trailerUrl) : null;
  const hasPlayableTrailer =
    parsedTrailer !== null && parsedTrailer.kind !== 'unavailable';
  const runtimeLabel =
    activeTitle.type === 'series'
      ? `${activeTitle.seasons?.length || 1} Season${(activeTitle.seasons?.length || 1) > 1 ? 's' : ''}`
      : formatDuration(activeTitle.durationMinutes);

  return (
    <section className="group/hero relative flex min-h-[480px] sm:min-h-[560px] lg:min-h-[620px] items-end overflow-hidden bg-[#070709] pt-24 pb-8 sm:pb-12">
      {/* Full-Bleed Obsidian Cinema Backdrop */}
      {backdropUrl ? (
        <div className="pointer-events-none absolute inset-0">
          <img
            src={backdropUrl}
            alt={activeTitle.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top sm:object-center opacity-85 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070709] via-[#070709]/65 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070709] via-[#070709]/35 to-[#070709]/50" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_24%,rgba(229,9,20,0.2),transparent_52%),radial-gradient(circle_at_12%_18%,rgba(223,183,108,0.12),transparent_44%)]" />
      )}

      {/* Subtle Desktop Slide Controls */}
      {heroList.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev - 1 + heroList.length) % heroList.length)}
            aria-label="Previous featured title"
            className="hidden md:flex absolute left-5 top-1/2 z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white/90 opacity-0 backdrop-blur-md transition-opacity group-hover/hero:opacity-100 hover:bg-[#E50914] cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev + 1) % heroList.length)}
            aria-label="Next featured title"
            className="hidden md:flex absolute right-5 top-1/2 z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white/90 opacity-0 backdrop-blur-md transition-opacity group-hover/hero:opacity-100 hover:bg-[#E50914] cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="max-w-xl space-y-3.5">
          {/* Clean Unboxed Metadata Line (Zero Pill Clutter) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-zinc-300 tabular-nums">
            <span className="font-semibold tracking-wider text-[#DFB76C] uppercase">
              {activeTitle.type === 'series' ? 'Series' : 'Filime'}
            </span>
            {activeTitle.year && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>{activeTitle.year}</span>
              </>
            )}
            {runtimeLabel && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>{runtimeLabel}</span>
              </>
            )}
            {Array.isArray(activeTitle.genres) && activeTitle.genres[0] && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>{activeTitle.genres[0]}</span>
              </>
            )}
            {narrator && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <button
                  type="button"
                  onClick={() => onSelectInterpreter(narrator.id)}
                  className="text-white hover:text-[#DFB76C] transition-colors cursor-pointer"
                >
                  {narrator.name}
                </button>
              </>
            )}
            {activeTitle.accessTier === 'vip' && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-semibold text-[#DFB76C]">VIP</span>
              </>
            )}
          </div>

          {/* Signature Display Title */}
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold tracking-tight text-white leading-[1.04] text-balance">
            {activeTitle.title}
          </h1>

          {/* Concise Synopsis */}
          <p className="max-w-lg text-sm text-zinc-300/90 leading-relaxed line-clamp-2">
            {activeTitle.synopsis ||
              'Kurikira iyi filime yasobanuwe mu Kinyarwanda muri HD kuri KEGAFILMS.'}
          </p>

          {/* Calm Action Hierarchy */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
            <button
              type="button"
              onClick={() => onPlayTitle(activeTitle)}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#E50914] px-6 sm:px-7 text-xs sm:text-sm font-bold tracking-wide text-white shadow-[0_10px_28px_rgba(229,9,20,0.4)] hover:bg-[#c80812] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Reba Nonaha</span>
            </button>

            {hasPlayableTrailer ? (
              <button
                type="button"
                onClick={() => setTrailerOpen(true)}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-5 text-xs sm:text-sm font-medium text-white backdrop-blur-md hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Trailer</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onInspectTitle(activeTitle)}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-5 text-xs sm:text-sm font-medium text-white backdrop-blur-md hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Info className="h-4 w-4" aria-hidden="true" />
                <span>Amakuru</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleMyList(activeTitle.id)}
              aria-label={isSaved ? 'Remove from My List' : 'Save to My List'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur-md hover:bg-white/15 transition-colors shrink-0 cursor-pointer"
            >
              {isSaved ? (
                <Check className="h-4 w-4 text-[#DFB76C]" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Minimal Slide Dashes */}
        {heroList.length > 1 && (
          <div className="mt-7 flex items-center justify-start sm:justify-end gap-1.5">
            {heroList.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show ${item.title}`}
                className={`h-[3px] rounded-full transition-all cursor-pointer ${
                  idx === safeIndex
                    ? 'w-8 bg-[#DFB76C]'
                    : 'w-4 bg-white/25 hover:bg-white/50'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Inline Trailer Modal */}
      {trailerOpen && parsedTrailer && parsedTrailer.kind !== 'unavailable' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeTitle.title} trailer`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setTrailerOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#070709] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <p className="font-display text-sm font-bold text-white truncate">
                {activeTitle.title} — Trailer
              </p>
              <button
                type="button"
                onClick={() => setTrailerOpen(false)}
                aria-label="Close trailer"
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              {parsedTrailer.kind === 'iframe' ? (
                <iframe
                  src={parsedTrailer.embedUrl}
                  title={`${activeTitle.title} trailer`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <video
                  src={parsedTrailer.streamUrl}
                  controls
                  autoPlay
                  playsInline
                  className="h-full w-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
