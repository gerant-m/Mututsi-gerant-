import React from 'react';
import { Bookmark, Check, Lock, Play, Star } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { PosterArtwork } from './PosterArtwork';

interface TitleCardProps {
  title: TitleItem;
  narrator?: Narrator;
  rank?: number;
  progressPercent?: number;
  inMyList?: boolean;
  variant?: 'poster' | 'landscape';
  showDataSaverBadge?: boolean;
  onSelect: (title: TitleItem) => void;
  onPlay: (title: TitleItem) => void;
  onToggleMyList?: (titleId: string) => void;
}

export const TitleCard: React.FC<TitleCardProps> = ({
  title,
  narrator,
  rank,
  progressPercent,
  inMyList,
  variant = 'poster',
  showDataSaverBadge = false,
  onSelect,
  onPlay,
  onToggleMyList,
}) => {
  const viewsFormatted =
    typeof title.views === 'number' && Number.isFinite(title.views) && title.views > 0
      ? title.views >= 1000
        ? `${(title.views / 1000).toFixed(1)}k`
        : String(Math.floor(title.views))
      : null;

  const metricText =
    typeof title.averageRating === 'number' &&
    Number.isFinite(title.averageRating) &&
    (title.ratingCount || 0) > 0
      ? title.averageRating.toFixed(1)
      : viewsFormatted;

  const lowestSizeMb = (() => {
    const sizes: number[] = [];
    for (const s of title.videoSources || []) {
      if (typeof s.sizeMb === 'number' && s.sizeMb > 0) sizes.push(s.sizeMb);
    }
    if (title.type === 'series') {
      for (const season of title.seasons || []) {
        for (const ep of season.episodes || []) {
          for (const s of ep.videoSources || []) {
            if (typeof s.sizeMb === 'number' && s.sizeMb > 0) sizes.push(s.sizeMb);
          }
        }
      }
    }
    return sizes.length > 0 ? Math.min(...sizes) : null;
  })();

  if (variant === 'landscape') {
    const isContinue = typeof progressPercent === 'number' && progressPercent > 0;
    return (
      <article className="group relative flex flex-col shrink-0 w-full">
        <div
          onClick={() => (isContinue ? onPlay(title) : onSelect(title))}
          className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#141C2A] ring-1 ring-white/[0.08] transition-all duration-200 ease-out group-hover:-translate-y-0.5 group-hover:ring-[#22C3E6]/60 group-hover:shadow-[0_10px_28px_rgba(34,195,230,0.14)] cursor-pointer"
        >
          <PosterArtwork
            src={title.backdropUrl || title.posterUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090E16]/90 via-[#090E16]/25 to-[#090E16]/15" />

          {/* Top-left bookmark / save action */}
          {onToggleMyList && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMyList(title.id);
              }}
              aria-label={inMyList ? 'Remove from Watchlist' : 'Add to Watchlist'}
              className="absolute top-2 left-2 z-10 flex h-7 w-7 items-center justify-center rounded-md bg-[#090E16]/75 text-white backdrop-blur-md hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors cursor-pointer"
            >
              {inMyList ? (
                <Check className="h-3.5 w-3.5 text-[#F5C518]" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {/* Top-right status / VIP */}
          <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
            {title.type === 'series' && title.seriesStatus && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide uppercase shadow ${
                  title.seriesStatus === 'completed'
                    ? 'bg-[#22C55E] text-[#052e16]'
                    : 'bg-[#F97316] text-white'
                }`}
              >
                {title.seriesStatus === 'completed' ? 'Completed' : 'Ongoing'}
              </span>
            )}
            {title.accessTier === 'vip' && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-[#F5C518] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-[#090E16] shadow">
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                VIP
              </span>
            )}
          </div>

          {/* Center play button for Continue Watching or hover */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay(title);
            }}
            aria-label={`Play ${title.title}`}
            className={`absolute left-1/2 top-1/2 z-10 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-[#090E16]/70 text-white backdrop-blur-md transition-all hover:scale-105 hover:bg-[#22C3E6] hover:text-[#090E16] hover:border-[#22C3E6] cursor-pointer ${
              isContinue ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Play className="h-4 w-4 fill-current ml-0.5" />
          </button>

          {/* Bottom overlay metadata inside landscape card */}
          <div className="absolute inset-x-2.5 bottom-2 z-10 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="font-display text-xs sm:text-[13px] font-bold text-white drop-shadow truncate">
                {title.title}
              </p>
              <p className="text-[10px] text-slate-300 truncate tabular-nums">
                {isContinue
                  ? `Komeza · ${Math.round(progressPercent)}%`
                  : `${title.year}${narrator ? ` · ${narrator.name}` : ''}`}
              </p>
            </div>
            {showDataSaverBadge && lowestSizeMb && (
              <span className="shrink-0 rounded bg-[#22C3E6]/20 border border-[#22C3E6]/40 px-1.5 py-0.5 text-[9px] font-bold text-[#7DE4F8] tabular-nums backdrop-blur-sm">
                {lowestSizeMb} MB
              </span>
            )}
          </div>

          {isContinue && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
              <div
                className="h-full bg-[#22C3E6]"
                style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
              />
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group relative flex flex-col shrink-0 ${
        rank ? 'w-[180px] sm:w-[215px]' : 'w-full'
      }`}
    >
      <div className="relative flex items-end">
        {typeof rank === 'number' && (
          <span
            aria-hidden="true"
            className="kega-rank-num font-display -mr-3.5 select-none text-[5.25rem] sm:text-[6.25rem] font-extrabold leading-none tracking-tighter tabular-nums"
          >
            {rank}
          </span>
        )}

        <div
          onClick={() => onSelect(title)}
          className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#141C2A] ring-1 ring-white/[0.08] transition-all duration-200 ease-out group-hover:-translate-y-1 group-hover:ring-[#22C3E6]/55 group-hover:shadow-[0_10px_28px_rgba(34,195,230,0.12)] cursor-pointer"
        >
          <PosterArtwork
            src={title.posterUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090E16]/85 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />

          {title.type === 'series' && title.seriesStatus && (
            <span
              className={`absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide uppercase shadow ${
                title.seriesStatus === 'completed'
                  ? 'bg-[#22C55E] text-[#052e16]'
                  : 'bg-[#F97316] text-white'
              }`}
            >
              {title.seriesStatus === 'completed' ? 'Completed' : 'Ongoing'}
            </span>
          )}

          {title.accessTier === 'vip' && (
            <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-md bg-[#F5C518] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-[#090E16] shadow">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              VIP
            </span>
          )}

          {/* Hover Play + Save Action */}
          <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlay(title);
              }}
              aria-label={`Play ${title.title}`}
              className="flex h-8 items-center gap-1 rounded-full bg-[#22C3E6] px-3 text-[11px] font-extrabold text-[#090E16] shadow-lg hover:bg-[#3ad1f2] cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Reba</span>
            </button>

            {onToggleMyList && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMyList(title.id);
                }}
                aria-label={inMyList ? 'Remove from My List' : 'Add to My List'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#090E16]/80 text-white backdrop-blur-md hover:bg-white/20 cursor-pointer"
              >
                {inMyList ? (
                  <Check className="h-3.5 w-3.5 text-[#F5C518]" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
              <div
                className="h-full bg-[#22C3E6]"
                style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Ultra-Clean 2-Line Editorial Caption */}
      <div className="mt-2.5 space-y-0.5 px-0.5">
        <button
          type="button"
          onClick={() => onSelect(title)}
          className="w-full text-left font-display text-[13px] sm:text-sm font-semibold text-slate-100 group-hover:text-[#22C3E6] transition-colors truncate cursor-pointer"
        >
          {title.title}
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
          <span className="truncate">
            {title.year}
            {narrator ? ` · ${narrator.name}` : ''}
          </span>

          {lowestSizeMb && showDataSaverBadge ? (
            <span className="text-[10px] font-semibold text-[#22C3E6] shrink-0">
              {lowestSizeMb}MB
            </span>
          ) : metricText ? (
            <span className="inline-flex items-center gap-0.5 text-[#F5C518] shrink-0">
              <Star className="h-2.5 w-2.5 fill-[#F5C518] text-[#F5C518]" aria-hidden="true" />
              <span>{metricText}</span>
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
};
