import React, { useMemo, useState } from 'react';
import { Bookmark, Check, ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { formatDuration } from '../utils/formatters';
import { resolvePosterImageSrc, sanitizeMediaUrl } from '../utils/videoUrl';
import { PosterArtwork } from './PosterArtwork';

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

  const flankingPosters = useMemo(() => {
    if (!activeTitle) return [];
    const others = allTitles.filter((t) => t.id !== activeTitle.id);
    const left = others[0] || activeTitle;
    const right = others[1] || others[0] || activeTitle;
    return [left, activeTitle, right];
  }, [activeTitle, allTitles]);

  if (!activeTitle) {
    return (
      <section className="relative flex min-h-[58vh] items-center justify-center border-b border-white/[0.06] bg-gradient-to-b from-[#14090B] via-[#0B0B0E] to-[#080808] pt-20 pb-14 px-4 sm:px-8 lg:px-12">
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
    <section className="relative overflow-hidden border-b border-white/[0.06] bg-[#080808] pt-24 pb-12 sm:pt-28 sm:pb-16">
      {/* Atmospheric Backdrop & Measured Gradient Scrim */}
      {backdropUrl ? (
        <div className="pointer-events-none absolute inset-0">
          <img
            src={backdropUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-30 blur-sm scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080808] via-[#080808]/85 to-[#080808]/60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-transparent to-[#080808]/85" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_30%,rgba(229,9,20,0.16),transparent_52%),radial-gradient(circle_at_20%_25%,rgba(214,180,106,0.08),transparent_45%)]" />
      )}

      <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Editorial Hierarchy (Left) */}
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium tracking-wide text-[#D6B46A]">
              <span>{activeTitle.isSpotlight ? 'KEGA Spotlight' : 'Featured Release'}</span>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-300">
                {activeTitle.type === 'series' ? 'Series' : 'Movie'}
              </span>
              {activeTitle.accessTier === 'vip' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#D6B46A]">VIP Exclusive</span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-white leading-[1.08] text-balance">
              {activeTitle.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-zinc-300 tabular-nums">
              <span>{activeTitle.year}</span>
              {runtimeLabel && (
                <>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span>{runtimeLabel}</span>
                </>
              )}
              {activeTitle.maturityRating && (
                <>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span>{activeTitle.maturityRating}</span>
                </>
              )}
              {Array.isArray(activeTitle.genres) && activeTitle.genres.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="text-zinc-400">{activeTitle.genres.slice(0, 3).join(' / ')}</span>
                </>
              )}
            </div>

            {narrator && (
              <button
                type="button"
                onClick={() => onSelectInterpreter(narrator.id)}
                className="inline-flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-left hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <div className="h-8 w-8 overflow-hidden rounded-full bg-zinc-800 shrink-0">
                  {sanitizeMediaUrl(narrator.avatarUrl) ? (
                    <img
                      src={sanitizeMediaUrl(narrator.avatarUrl)}
                      alt={narrator.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center text-xs font-bold text-white"
                      style={{ backgroundColor: narrator.accentColor || '#E50914' }}
                    >
                      {(narrator.name || 'KA').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    Agasobanuye by {narrator.name}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">{narrator.handle}</p>
                </div>
              </button>
            )}

            <p className="max-w-2xl text-sm sm:text-base text-zinc-300 leading-relaxed line-clamp-3">
              {activeTitle.synopsis || 'Stream this curated Kinyarwanda Agasobanuye feature on KEGAFILMS.NET.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onPlayTitle(activeTitle)}
                className="inline-flex h-11 items-center gap-2.5 rounded-lg bg-[#E50914] px-6 text-sm font-semibold text-white hover:bg-[#c80812] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Watch Now</span>
              </button>

              <button
                type="button"
                onClick={() => onInspectTitle(activeTitle)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-5 text-sm font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Info className="h-4 w-4" aria-hidden="true" />
                <span>{activeTitle.type === 'series' ? 'Seasons & Episodes' : 'More Info'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleMyList(activeTitle.id)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/10 bg-transparent px-4 text-sm font-medium text-zinc-200 hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSaved ? (
                  <>
                    <Check className="h-4 w-4 text-[#D6B46A]" aria-hidden="true" />
                    <span>In My List</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                    <span>My List</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Oshakur-Inspired Layered 3-Poster Showcase (Right) */}
          <div className="relative flex items-center justify-center py-4 lg:col-span-5">
            <div className="relative flex h-[300px] sm:h-[370px] w-full max-w-[420px] items-center justify-center">
              {/* Left Flanking Poster */}
              {flankingPosters[0] && (
                <div
                  onClick={() => onInspectTitle(flankingPosters[0])}
                  className="absolute left-3 sm:left-5 h-[220px] sm:h-[275px] w-[150px] sm:w-[190px] -rotate-6 overflow-hidden rounded-xl border border-white/10 bg-[#121216] opacity-70 shadow-2xl transition-transform duration-200 hover:-translate-y-1 hover:opacity-90 cursor-pointer"
                >
                  <PosterArtwork
                    src={flankingPosters[0].posterUrl}
                    title={flankingPosters[0].title}
                    artStyle={flankingPosters[0].posterArtStyle}
                  />
                </div>
              )}

              {/* Right Flanking Poster */}
              {flankingPosters[2] && (
                <div
                  onClick={() => onInspectTitle(flankingPosters[2])}
                  className="absolute right-3 sm:right-5 h-[220px] sm:h-[275px] w-[150px] sm:w-[190px] rotate-6 overflow-hidden rounded-xl border border-white/10 bg-[#121216] opacity-70 shadow-2xl transition-transform duration-200 hover:-translate-y-1 hover:opacity-90 cursor-pointer"
                >
                  <PosterArtwork
                    src={flankingPosters[2].posterUrl}
                    title={flankingPosters[2].title}
                    artStyle={flankingPosters[2].posterArtStyle}
                  />
                </div>
              )}

              {/* Center Featured Poster */}
              <button
                type="button"
                onClick={() => onPlayTitle(activeTitle)}
                className="group relative z-10 h-[270px] sm:h-[340px] w-[185px] sm:w-[235px] overflow-hidden rounded-2xl border border-white/20 bg-[#121216] shadow-[0_24px_60px_rgba(0,0,0,0.85)] transition-transform duration-200 hover:scale-[1.03] cursor-pointer"
              >
                <PosterArtwork
                  src={activeTitle.posterUrl}
                  title={activeTitle.title}
                  artStyle={activeTitle.posterArtStyle}
                  subtitle={narrator?.name}
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-opacity duration-200 group-hover:bg-black/35 group-hover:opacity-100">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E50914] text-white shadow-lg">
                    <Play className="h-5 w-5 fill-current ml-0.5" />
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Hero Switcher Controls */}
        {heroList.length > 1 && (
          <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-4">
            <div className="flex items-center gap-2">
              {heroList.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show ${item.title}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === safeIndex ? 'w-8 bg-[#E50914]' : 'w-2.5 bg-white/25 hover:bg-white/45'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev - 1 + heroList.length) % heroList.length)}
                aria-label="Previous featured title"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % heroList.length)}
                aria-label="Next featured title"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
