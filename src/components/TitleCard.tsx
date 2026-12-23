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
          className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#0E0E12] ring-1 ring-white/[0.06] transition-transform duration-200 ease-out group-hover:-translate-y-1 group-hover:ring-[#DFB76C]/40 cursor-pointer"
        >
          <PosterArtwork
            src={title.posterUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />

          {title.type === 'series' && title.seriesStatus && (
            <span
              className={`absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide uppercase shadow ${
                title.seriesStatus === 'completed'
                  ? 'bg-emerald-500/90 text-black'
                  : 'bg-amber-400/90 text-black'
              }`}
            >
              {title.seriesStatus === 'completed' ? 'Completed' : 'Ongoing'}
            </span>
          )}

          {title.accessTier === 'vip' && (
            <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-md bg-[#DFB76C] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-black shadow">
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
              className="flex h-8 items-center gap-1 rounded-full bg-[#E50914] px-3 text-[11px] font-bold text-white shadow-lg hover:bg-[#c80812] cursor-pointer"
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
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-md hover:bg-white/20 cursor-pointer"
              >
                {inMyList ? (
                  <Check className="h-3.5 w-3.5 text-[#DFB76C]" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
              <div
                className="h-full bg-[#E50914]"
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
          className="w-full text-left font-display text-[13px] sm:text-sm font-semibold text-zinc-100 group-hover:text-[#DFB76C] transition-colors truncate cursor-pointer"
        >
          {title.title}
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 tabular-nums">
          <span className="truncate">
            {title.year}
            {narrator ? ` · ${narrator.name}` : ''}
          </span>

          {metricText && (
            <span className="inline-flex items-center gap-0.5 text-[#DFB76C] shrink-0">
              <Star className="h-2.5 w-2.5 fill-[#DFB76C] text-[#DFB76C]" aria-hidden="true" />
              <span>{metricText}</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
