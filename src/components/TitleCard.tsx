import React from 'react';
import { Bookmark, Check, Lock, Play } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { formatDuration } from '../utils/formatters';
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
  const durationLabel =
    title.type === 'series'
      ? `${title.seasons?.length || 1}S`
      : formatDuration(title.durationMinutes);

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
          className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#121216] transition-transform duration-200 ease-out group-hover:-translate-y-1 group-hover:border-white/25 cursor-pointer"
        >
          <PosterArtwork
            src={title.posterUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent opacity-80 transition-opacity group-hover:opacity-95" />

          {/* Hover Play + Save Action */}
          <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlay(title);
              }}
              aria-label={`Play ${title.title}`}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#E50914] px-3 text-xs font-semibold text-white shadow-lg hover:bg-[#c80812] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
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
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-black/70 text-white hover:bg-white/20 cursor-pointer"
              >
                {inMyList ? <Check className="h-4 w-4 text-[#D6B46A]" /> : <Bookmark className="h-4 w-4" />}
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

      {/* Unboxed Clean Typography Metadata */}
      <div className="mt-2.5 space-y-1 px-0.5">
        <button
          type="button"
          onClick={() => onSelect(title)}
          className="w-full text-left font-display text-sm font-semibold text-white group-hover:text-[#E50914] transition-colors truncate cursor-pointer"
        >
          {title.title}
        </button>

        <div className="flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums truncate">
          <span>{title.year}</span>
          {durationLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{durationLabel}</span>
            </>
          )}
          {narrator && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-300 truncate">{narrator.name}</span>
            </>
          )}
          {title.accessTier === 'vip' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-[#D6B46A]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                VIP
              </span>
            </>
          )}
        </div>
      </div>
    </article>
  );
};
