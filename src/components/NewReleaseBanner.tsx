import React, { useMemo, useState } from 'react';
import { Bell, Play, X } from 'lucide-react';
import type { Episode, TitleItem } from '../types/cinema';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface NewReleaseBannerProps {
  titles: TitleItem[];
  onWatch: (title: TitleItem, episodeId?: string | null) => void;
}

const DISMISS_STORAGE_KEY = 'kegafilms_dismissed_banner_id';

interface LatestBannerEntry {
  key: string;
  badgeText: string;
  messageText: string;
  title: TitleItem;
  episode?: Episode;
}

function readDismissedId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export const NewReleaseBanner: React.FC<NewReleaseBannerProps> = ({ titles, onWatch }) => {
  const [dismissedId, setDismissedId] = useState<string>(() => readDismissedId());

  const latestEntry = useMemo<LatestBannerEntry | null>(() => {
    if (!Array.isArray(titles) || titles.length === 0) return null;

    const sorted = [...titles].sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));

    // Prefer the most recently added series that has at least one episode
    const latestSeries = sorted.find(
      (t) =>
        t.type === 'series' &&
        Array.isArray(t.seasons) &&
        t.seasons.some((s) => Array.isArray(s.episodes) && s.episodes.length > 0)
    );

    if (latestSeries) {
      const seasonsWithEps = (latestSeries.seasons || []).filter(
        (s) => Array.isArray(s.episodes) && s.episodes.length > 0
      );
      const lastSeason = seasonsWithEps[seasonsWithEps.length - 1];
      const lastEp = lastSeason?.episodes[lastSeason.episodes.length - 1];
      if (lastEp) {
        const epNum = lastEp.episodeNumber || lastSeason.episodes.length;
        return {
          key: `${latestSeries.id}:${lastEp.id}`,
          badgeText: 'New Episode Added!',
          messageText: `${latestSeries.title} — Episode ${epNum} is now available.`,
          title: latestSeries,
          episode: lastEp,
        };
      }
    }

    const latestMovie = sorted[0];
    if (!latestMovie) return null;
    return {
      key: `${latestMovie.id}:${latestMovie.addedAt || ''}`,
      badgeText: 'New Release Added!',
      messageText: `${latestMovie.title} (${latestMovie.year}) is now available to stream.`,
      title: latestMovie,
    };
  }, [titles]);

  if (!latestEntry || dismissedId === latestEntry.key) return null;

  const thumbUrl = resolvePosterImageSrc(latestEntry.title.posterUrl || latestEntry.title.backdropUrl);

  const handleDismiss = () => {
    setDismissedId(latestEntry.key);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, latestEntry.key);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <section
      aria-label="Latest release update"
      className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-3 pb-1"
    >
      <div className="relative flex items-center gap-3.5 sm:gap-4 overflow-hidden rounded-2xl border border-[#22C3E6]/25 bg-gradient-to-r from-[#141C2A] via-[#111927] to-[#0D131D] p-3 sm:p-3.5 shadow-xl">
        <div
          onClick={() => onWatch(latestEntry.title, latestEntry.episode?.id || null)}
          className="h-18 w-14 sm:h-20 sm:w-16 shrink-0 overflow-hidden rounded-xl bg-[#1A2436] ring-1 ring-[#22C3E6]/25 cursor-pointer"
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={latestEntry.title.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#22C3E6]/30 to-[#090E16] text-xs font-bold text-[#F5C518]">
              KF
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5 pr-6">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
            <Bell className="h-4 w-4 text-[#F5C518] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {latestEntry.badgeText.replace(/^(New )/, '') && (
                <>
                  New{' '}
                  <span className="text-[#F5C518]">
                    {latestEntry.badgeText.replace(/^New /, '')}
                  </span>
                </>
              )}
            </span>
          </div>

          <p className="text-[11px] sm:text-xs text-slate-300 leading-snug line-clamp-2">
            {latestEntry.messageText}
          </p>

          <button
            type="button"
            onClick={() => onWatch(latestEntry.title, latestEntry.episode?.id || null)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#22C3E6] px-3.5 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] transition-colors cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Watch Now</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss new release notification"
          className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
};
