import React from 'react';
import { Bookmark, Check, Download, Lock, Play, Star } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { PosterArtwork } from './PosterArtwork';

interface TitleCardProps {
  title: TitleItem;
  narrator?: Narrator;
  rank?: number;
  progressPercent?: number;
  inMyList?: boolean;
  variant?: 'poster' | 'landscape' | 'continue' | 'trending';
  showDataSaverBadge?: boolean;
  onSelect: (title: TitleItem) => void;
  onPlay: (title: TitleItem) => void;
  onToggleMyList?: (titleId: string) => void;
}

function formatRelativeTime(isoDate?: string): string {
  if (!isoDate) return '';
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMs = Date.now() - ts;
  if (diffMs < 0) return 'New';
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return diffMin <= 1 ? 'Just now' : `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks === 1) return '1 week ago';
  if (diffWeeks < 5) return `${diffWeeks} weeks ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths <= 1) return '1 mo ago';
  if (diffMonths < 12) return `${diffMonths} mos ago`;
  const diffYears = Math.floor(diffDays / 365);
  return diffYears <= 1 ? '1 yr ago' : `${diffYears} yrs ago`;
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

  const sizeInfo = (() => {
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
    if (sizes.length === 0) return { min: null, max: null };
    return { min: Math.min(...sizes), max: Math.max(...sizes) };
  })();

  const lowestSizeMb = sizeInfo.min;
  const highestSizeMb = sizeInfo.max;

  const latestEpLabel = (() => {
    if (title.type !== 'series') return null;
    const seasons = title.seasons || [];
    const totalEps = seasons.reduce((sum, s) => sum + (s.episodes?.length || 0), 0);
    return totalEps > 0 ? `Ep ${totalEps}` : null;
  })();

  const totalEpisodesCount = (() => {
    if (title.type !== 'series') return 0;
    return (title.seasons || []).reduce((sum, s) => sum + (s.episodes?.length || 0), 0);
  })();

  // ==============================================================
  // VARIANT: TRENDING POSTER (Matches user screenshot in Navy/Cyan/Gold)
  // ==============================================================
  if (variant === 'trending') {
    const primaryGenre = Array.isArray(title.genres) && title.genres[0] ? title.genres[0] : null;
    const relativeAdded = formatRelativeTime(title.addedAt);
    const isSeries = title.type === 'series';
    const moviePartsCount = !isSeries && Array.isArray(title.videoSources) ? title.videoSources.length : 0;
    const insidePillLabel = isSeries
      ? totalEpisodesCount > 0
        ? `${totalEpisodesCount} ${totalEpisodesCount === 1 ? 'Episode' : 'Episodes'}`
        : null
      : moviePartsCount > 1
        ? `${moviePartsCount} Parts`
        : lowestSizeMb
          ? `${lowestSizeMb} MB`
          : null;

    return (
      <article className="group flex flex-col w-full shrink-0">
        <div
          onClick={() => onSelect(title)}
          className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#141C2A] ring-1 ring-white/[0.1] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:ring-[#22C3E6]/70 group-hover:shadow-[0_12px_28px_rgba(34,195,230,0.18)] cursor-pointer"
        >
          <PosterArtwork
            src={title.posterUrl || title.backdropUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090E16]/85 via-transparent to-[#090E16]/25" />

          {/* Top-left Cyan genre badge (replaces red in screenshot!) */}
          {primaryGenre && (
            <span className="absolute top-2 left-2 z-10 max-w-[56%] truncate rounded bg-[#22C3E6] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[#090E16] shadow">
              {primaryGenre}
            </span>
          )}

          {/* Top-right SEASON (gold) and/or VIP badge */}
          {(isSeries || title.accessTier === 'vip') && (
            <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-1">
              {isSeries && (
                <span className="rounded bg-[#F5C518] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#090E16] shadow">
                  SEASON
                </span>
              )}
              {title.accessTier === 'vip' && (
                <span className="inline-flex items-center gap-0.5 rounded bg-[#090E16]/85 border border-[#F5C518]/70 px-1.5 py-0.5 text-[8.5px] font-extrabold tracking-wide text-[#F5C518] shadow backdrop-blur-sm">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  VIP
                </span>
              )}
            </div>
          )}

          {/* Bottom-center dark pill matching "2 Parts" / "8 Episodes" in screenshots */}
          {insidePillLabel && (
            <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex justify-center px-2">
              <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#090E16]/82 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm shadow">
                <Download className="h-2.5 w-2.5 text-[#22C3E6]" aria-hidden="true" />
                {insidePillLabel}
              </span>
            </div>
          )}

          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/15">
              <div
                className="h-full bg-[#22C3E6]"
                style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
              />
            </div>
          )}
        </div>

        {/* Clean 2-line caption matching screenshot */}
        <div className="mt-2 space-y-0.5 px-0.5">
          <button
            type="button"
            onClick={() => onSelect(title)}
            className="w-full text-left font-display text-[13px] sm:text-sm font-bold text-white leading-snug line-clamp-2 group-hover:text-[#22C3E6] transition-colors cursor-pointer"
          >
            {title.title}
          </button>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="truncate">{narrator ? narrator.name : title.year}</span>
            {relativeAdded && (
              <span className="shrink-0 whitespace-nowrap text-[10px] text-slate-500">
                {relativeAdded}
              </span>
            )}
          </div>
        </div>
      </article>
    );
  }

  // ==============================================================
  // VARIANT: CONTINUE WATCHING (Compact 16:9 card matching Mockup 1)
  // ==============================================================
  if (variant === 'continue') {
    const pct = typeof progressPercent === 'number' && progressPercent > 0 ? Math.min(100, Math.max(4, progressPercent)) : 0;
    const minutesLeft =
      title.durationMinutes && pct > 0
        ? Math.max(1, Math.round(title.durationMinutes * (1 - pct / 100)))
        : null;

    return (
      <article className="group relative flex flex-col shrink-0 w-full">
        <div
          onClick={() => onPlay(title)}
          className="relative aspect-[16/9] w-full overflow-hidden rounded-lg bg-[#141C2A] ring-1 ring-white/[0.1] transition-all duration-200 group-hover:ring-[#22C3E6]/70 group-hover:shadow-[0_8px_24px_rgba(34,195,230,0.16)] cursor-pointer"
        >
          <PosterArtwork
            src={title.backdropUrl || title.posterUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090E16]/90 via-[#090E16]/25 to-[#090E16]/15" />

          {/* Top-right Bookmark */}
          {onToggleMyList && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMyList(title.id);
              }}
              aria-label={inMyList ? 'Remove from Watchlist' : 'Add to Watchlist'}
              className="absolute top-1.5 right-1.5 z-10 flex h-6 w-6 items-center justify-center rounded bg-[#090E16]/55 text-white backdrop-blur-sm hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors cursor-pointer"
            >
              <Bookmark className={`h-3.5 w-3.5 ${inMyList ? 'fill-[#F5C518] text-[#F5C518]' : 'fill-white/90 text-white'}`} />
            </button>
          )}

          {/* Centered Translucent Play Circle */}
          <span className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-[#090E16]/55 text-white backdrop-blur-sm transition-transform group-hover:scale-110 group-hover:bg-[#22C3E6] group-hover:text-[#090E16] group-hover:border-[#22C3E6]">
            <Play className="h-4 w-4 fill-current ml-0.5" />
          </span>

          {/* Bottom inline metadata */}
          <div className="absolute inset-x-2.5 bottom-2 z-10 flex items-center justify-between gap-2 text-[11px] font-medium text-white drop-shadow">
            <span className="truncate">
              <strong className="font-bold">{latestEpLabel || title.title}</strong>
              <span className="text-slate-300 font-normal">
                {minutesLeft ? ` · ${minutesLeft} min left` : pct > 0 ? ` · ${Math.round(pct)}%` : ''}
              </span>
            </span>
          </div>

          {/* Electric Cyan progress line */}
          {pct > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
              <div className="h-full bg-[#22C3E6]" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      </article>
    );
  }

  // ==============================================================
  // VARIANT: LANDSCAPE (Trending & New card matching Mockup 1 EXACTLY)
  // ==============================================================
  if (variant === 'landscape') {
    const isCompleted = title.type === 'series' ? title.seriesStatus === 'completed' : true;
    const isOngoing = title.type === 'series' && title.seriesStatus === 'ongoing';
    const hasStatusBadge = title.type === 'series' && Boolean(title.seriesStatus);

    return (
      <article className="group relative flex flex-col shrink-0 w-full">
        <div
          onClick={() => onSelect(title)}
          className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#141C2A] ring-1 ring-white/[0.1] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:ring-[#22C3E6]/65 group-hover:shadow-[0_12px_28px_rgba(34,195,230,0.16)] cursor-pointer"
        >
          <PosterArtwork
            src={title.backdropUrl || title.posterUrl}
            title={title.title}
            artStyle={title.posterArtStyle}
            subtitle={narrator?.name}
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090E16]/95 via-[#090E16]/30 to-[#090E16]/20" />

          {/* Top-left Bookmark */}
          {onToggleMyList && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMyList(title.id);
              }}
              aria-label={inMyList ? 'Remove from Watchlist' : 'Add to Watchlist'}
              className="absolute top-2 left-2 z-10 flex h-7 w-7 items-center justify-center rounded-md bg-[#090E16]/60 text-white backdrop-blur-sm hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors cursor-pointer"
            >
              {inMyList ? (
                <Check className="h-3.5 w-3.5 text-[#F5C518]" />
              ) : (
                <Bookmark className="h-3.5 w-3.5 fill-white/85 text-white" />
              )}
            </button>
          )}

          {/* Top-right solid Green COMPLETED / Orange ONGOING badge */}
          <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
            {hasStatusBadge && (
              <span
                className={`rounded px-2 py-0.5 text-[9.5px] font-extrabold tracking-wide uppercase shadow ${
                  isCompleted
                    ? 'bg-[#22C55E] text-[#052e16]'
                    : 'bg-[#F97316] text-white'
                }`}
              >
                {isOngoing ? `ONGOING${latestEpLabel ? ` · ${latestEpLabel}` : ''}` : 'COMPLETED'}
              </span>
            )}
            {title.accessTier === 'vip' && (
              <span className="inline-flex items-center gap-0.5 rounded bg-[#F5C518] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-[#090E16] shadow">
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                VIP
              </span>
            )}
          </div>

          {/* Center play icon on hover */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay(title);
            }}
            aria-label={`Play ${title.title}`}
            className="absolute left-1/2 top-[44%] z-10 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#22C3E6]/90 text-[#090E16] opacity-0 shadow-lg transition-all duration-200 group-hover:opacity-100 hover:scale-105 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current ml-0.5" />
          </button>

          {/* Bottom Card Metadata matching Mockup 1 */}
          <div className="absolute inset-x-0 bottom-0 z-10">
            <div className="px-2.5 pb-1.5 space-y-0.5">
              <p className="font-display text-xs sm:text-[13px] font-bold text-white drop-shadow truncate">
                {title.title}
              </p>
              <div className="flex items-center gap-2 text-[10px] text-slate-300 tabular-nums">
                {highestSizeMb ? (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-200">
                    <Download className="h-2.5 w-2.5 text-slate-300" aria-hidden="true" />
                    {highestSizeMb} MB
                  </span>
                ) : (
                  <span>{title.year}</span>
                )}
                {narrator && (
                  <>
                    <span className="text-slate-500">·</span>
                    <span className="truncate font-semibold text-slate-200">{narrator.name}</span>
                  </>
                )}
              </div>
            </div>

            {showDataSaverBadge && lowestSizeMb ? (
              <div className="flex items-center justify-between gap-2 border-t border-[#22C3E6]/35 bg-[#0C2538]/90 px-2.5 py-1 text-[9.5px] font-bold tracking-wide text-[#7DE4F8] backdrop-blur-sm">
                <span className="inline-flex items-center gap-1 truncate">
                  <Download className="h-2.5 w-2.5 text-[#22C3E6] shrink-0" aria-hidden="true" />
                  DATA SAVER · {lowestSizeMb} MB
                </span>
              </div>
            ) : null}
          </div>

          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <div className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-white/15">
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

  // ==============================================================
  // VARIANT: POSTER (Used for Top 10 & Full Catalog Grid)
  // ==============================================================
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
              className={`absolute top-2 left-2 rounded px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide uppercase shadow ${
                title.seriesStatus === 'completed'
                  ? 'bg-[#22C55E] text-[#052e16]'
                  : 'bg-[#F97316] text-white'
              }`}
            >
              {title.seriesStatus === 'completed' ? 'Completed' : 'Ongoing'}
            </span>
          )}

          {title.accessTier === 'vip' && (
            <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded bg-[#F5C518] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-[#090E16] shadow">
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
              <span>Watch</span>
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
