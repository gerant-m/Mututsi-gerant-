import React from 'react';
import { Bookmark, Check, Heart, Lock, Play, Star } from 'lucide-react';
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
    typeof title.views === 'number' && title.views > 0
      ? title.views >= 1000
        ? `${(title.views / 1000).toFixed(1)}k`
        : String(title.views)
      : null;

  const badgeText =
    typeof title.averageRating === 'number' && (title.ratingCount || 0) > 0
      ? title.averageRating.toFixed(1)
      : viewsFormatted || (title.type === 'series' ? `${title.seasons?.length || 1}S` : 'HD');

  return (
    <article
      className={`group relative flex flex-col shrink-0 ${
        rank ? 'w-[185px] sm:w-[215px]' : 'w-full'
      }`}
    >
      <div className="relative flex items-end">
        {typeof rank === 'number' && (
          <span
            aria-hidden="true"
            className="font-display -mr-3 select-none text-[5.5rem] sm:text-[6.5rem] font-extrabold leading-none tracking-tighter text-zinc-800 transition-colors group-hover:text-[#E50914]/70 tabular-nums"
          >
            {rank}
          </span>
        )}

        <div
          onClick={() => onSelect(title)}
          className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-white/[0.06] bg-[#121216] transition-transform duration-200 ease-out group-hover:-translate-y-1 group-hover:border-white/25 cursor-pointer shadow-lg"
        >
          <PosterArtwork
            src={title.posterUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />

          {title.accessTier === 'vip' && (
            <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded bg-[#D6B46A] px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-black shadow">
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
              <span>Play</span>
            </button>

            {onToggleMyList && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMyList(title.id);
                }}
                aria-label={inMyList ? 'Remove from My List' : 'Add to My List'}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white hover:bg-white/20 cursor-pointer"
              >
                {inMyList ? <Check className="h-3.5 w-3.5 text-[#D6B46A]" /> : <Bookmark className="h-3.5 w-3.5" />}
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

      {/* Clean Reference-Style Compact Metadata Below Poster */}
      <div className="mt-2 space-y-1 px-0.5">
        <button
          type="button"
          onClick={() => onSelect(title)}
          className="w-full text-left font-display text-[13px] sm:text-sm font-semibold text-white group-hover:text-[#E50914] transition-colors truncate cursor-pointer"
        >
          {title.title}
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
          <span className="truncate">
            {title.year}
            {narrator ? ` · ${narrator.name}` : ''}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleMyList && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMyList(title.id);
                }}
                aria-label={inMyList ? `Remove ${title.title} from My List` : `Save ${title.title} to My List`}
                className="inline-flex items-center gap-0.5 text-zinc-500 hover:text-[#E50914] transition-colors cursor-pointer"
              >
                <Heart
                  className={`h-3 w-3 ${inMyList ? 'fill-[#E50914] text-[#E50914]' : ''}`}
                />
                {typeof title.likesCount === 'number' && title.likesCount > 0 && (
                  <span className="text-[10px] text-zinc-400">{title.likesCount}</span>
                )}
              </button>
            )}
            <span className="inline-flex items-center gap-0.5 font-semibold text-amber-400">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span>{badgeText}</span>
            </span>
          </div>
        </div>
      </div>
    </article>
  );
};
