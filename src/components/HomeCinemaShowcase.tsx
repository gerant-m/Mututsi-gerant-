import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Film, Info, Play, X } from 'lucide-react';
import type { Narrator, SiteSettings, TitleItem } from '../types/cinema';
import { resolvePosterImageSrc } from '../utils/videoUrl';
import { PosterArtwork } from './PosterArtwork';
import { TitleCard } from './TitleCard';

interface HomeCinemaShowcaseProps {
  titles: TitleItem[];
  narrators: Narrator[];
  settings?: SiteSettings;
  myList: string[];
  progressMap?: Map<string, number>;
  continueWatchingTitles: TitleItem[];
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onToggleMyList: (titleId: string) => void;
  onSelectInterpreter: (narratorId: string) => void;
  onViewMoreRecent?: () => void;
  onViewMoreSeries?: () => void;
  onViewMoreGenre?: (genre: string) => void;
}

const PREFERRED_GENRE_ORDER = [
  'Action',
  'Romance',
  'Horror',
  'Indian',
  'Drama',
  'Comedy',
  'Sci-Fi',
  'Thriller',
  'Crime',
  'Adventure',
  'Animation',
  'Fantasy',
  'Mystery',
  'Korean',
  'War',
];

function getTrailerEmbedInfo(rawUrl?: string): { kind: 'youtube' | 'video'; src: string } | null {
  const url = (rawUrl || '').trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtu.be')) {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (id) return { kind: 'youtube', src: `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` };
    }
    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return { kind: 'youtube', src: `https://www.youtube.com/embed/${v}?autoplay=1&rel=0` };
      const parts = parsed.pathname.split('/').filter(Boolean);
      const embedIdx = parts.indexOf('embed');
      if (embedIdx >= 0 && parts[embedIdx + 1]) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${parts[embedIdx + 1]}?autoplay=1&rel=0` };
      }
      const shortsIdx = parts.indexOf('shorts');
      if (shortsIdx >= 0 && parts[shortsIdx + 1]) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${parts[shortsIdx + 1]}?autoplay=1&rel=0` };
      }
    }
    return { kind: 'video', src: parsed.toString() };
  } catch {
    return null;
  }
}

interface PosterRailSectionProps {
  title: string;
  items: TitleItem[];
  narrators: Narrator[];
  myList: string[];
  progressMap?: Map<string, number>;
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onToggleMyList: (titleId: string) => void;
  onViewMore?: () => void;
  underlineWidthClass?: string;
}

const PosterRailSection: React.FC<PosterRailSectionProps> = ({
  title,
  items,
  narrators,
  myList,
  progressMap,
  onSelectTitle,
  onPlayTitle,
  onToggleMyList,
  onViewMore,
  underlineWidthClass = 'w-14',
}) => {
  const railRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  const scrollRail = (dir: 'left' | 'right') => {
    const el = railRef.current;
    if (!el) return;
    const offset = Math.max(260, el.clientWidth * 0.78);
    el.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
      <div className="mb-4 flex items-end justify-between gap-3">
        <h2 className="relative pb-1.5 font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
          {title}
          <span
            className={`absolute left-0 bottom-0 h-[2.5px] ${underlineWidthClass} rounded-full bg-[#22C3E6]`}
          />
        </h2>

        {onViewMore && (
          <button
            type="button"
            onClick={onViewMore}
            className="inline-flex shrink-0 items-center gap-1 pb-1 text-xs sm:text-sm font-semibold text-[#22C3E6] hover:text-[#6ae0f9] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>View More</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="relative group/rail">
        <button
          type="button"
          onClick={() => scrollRail('left')}
          aria-label={`Scroll ${title} left`}
          className="hidden md:flex absolute -left-3 top-[38%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div
          ref={railRef}
          className="no-scrollbar flex gap-3 sm:gap-4 overflow-x-auto pb-1 snap-x"
        >
          {items.map((item) => (
            <div
              key={item.id}
              className="w-[126px] sm:w-[158px] lg:w-[182px] shrink-0 snap-start"
            >
              <TitleCard
                title={item}
                variant="trending"
                narrator={narrators.find((n) => n.id === item.narratorId)}
                inMyList={myList.includes(item.id)}
                progressPercent={progressMap?.get(item.id)}
                onSelect={onSelectTitle}
                onPlay={onPlayTitle}
                onToggleMyList={onToggleMyList}
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollRail('right')}
          aria-label={`Scroll ${title} right`}
          className="hidden md:flex absolute -right-3 top-[38%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
};

export const HomeCinemaShowcase: React.FC<HomeCinemaShowcaseProps> = ({
  titles,
  narrators,
  settings,
  myList,
  progressMap,
  continueWatchingTitles,
  onSelectTitle,
  onPlayTitle,
  onToggleMyList,
  onSelectInterpreter,
  onViewMoreRecent,
  onViewMoreSeries,
  onViewMoreGenre,
}) => {
  const interpretersRailRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [heroIdx, setHeroIdx] = useState(0);
  const [trailerTitle, setTrailerTitle] = useState<TitleItem | null>(null);
  const [failedHeroAvatarIds, setFailedHeroAvatarIds] = useState<Record<string, boolean>>({});
  const [failedAvatarIds, setFailedAvatarIds] = useState<Record<string, boolean>>({});

  // =================================================================
  // HERO DECK
  // =================================================================
  const featuredDeck = useMemo(() => {
    if (titles.length === 0) return [];
    const prioritized = [...titles].sort(
      (a, b) =>
        Number(Boolean(b.isSpotlight)) - Number(Boolean(a.isSpotlight)) ||
        Number(Boolean(b.isTrending)) - Number(Boolean(a.isTrending)) ||
        (b.addedAt || '').localeCompare(a.addedAt || '')
    );
    return prioritized.slice(0, Math.min(7, prioritized.length));
  }, [titles]);

  const deckLen = featuredDeck.length;
  const activeHeroIdx = deckLen > 0 ? ((heroIdx % deckLen) + deckLen) % deckLen : 0;
  const activeHero = deckLen > 0 ? featuredDeck[activeHeroIdx] : null;
  const prevHero = deckLen > 1 ? featuredDeck[(activeHeroIdx - 1 + deckLen) % deckLen] : null;
  const nextHero = deckLen > 1 ? featuredDeck[(activeHeroIdx + 1) % deckLen] : null;

  const activeHeroNarrator = activeHero?.narratorId
    ? narrators.find((n) => n.id === activeHero.narratorId) || null
    : null;
  const activeHeroNarratorAvatar = activeHeroNarrator
    ? resolvePosterImageSrc(activeHeroNarrator.avatarUrl)
    : '';
  const activeHeroBackdrop = activeHero
    ? resolvePosterImageSrc(activeHero.posterUrl || activeHero.backdropUrl)
    : '';
  const activeHeroGenre =
    activeHero && Array.isArray(activeHero.genres) && activeHero.genres[0]
      ? activeHero.genres[0]
      : null;
  const activeTrailerInfo = activeHero ? getTrailerEmbedInfo(activeHero.trailerUrl) : null;
  const modalTrailerInfo = trailerTitle ? getTrailerEmbedInfo(trailerTitle.trailerUrl) : null;

  const stepHero = (delta: number) => {
    if (deckLen <= 1) return;
    setHeroIdx((prev) => (prev + delta + deckLen) % deckLen);
  };

  // =================================================================
  // SECTION RAILS (Exact order matching user's 4 screenshots!)
  // 1. Trending
  // 2. Recent
  // 3. Top 10 Movies Everyone Is Watching This Week
  // 4. Series
  // 5. Interpreters (large circles + cyan "N movies" pill)
  // 6. Genre rails (Action, Romance, Horror, Indian, + any others)
  // =================================================================
  const trendingTitles = useMemo(() => {
    return [...titles]
      .sort(
        (a, b) =>
          Number(Boolean(b.isTrending)) - Number(Boolean(a.isTrending)) ||
          (b.views || 0) - (a.views || 0) ||
          (b.addedAt || '').localeCompare(a.addedAt || '')
      )
      .slice(0, 14);
  }, [titles]);

  const recentTitles = useMemo(() => {
    return [...titles]
      .sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''))
      .slice(0, 14);
  }, [titles]);

  const topTenTitles = useMemo(() => {
    const curatedIds = Array.isArray(settings?.topTenTitleIds)
      ? settings.topTenTitleIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];
    if (curatedIds.length > 0) {
      const byId = new Map(titles.map((t) => [t.id, t]));
      const curated = curatedIds.map((id) => byId.get(id)).filter((t): t is TitleItem => Boolean(t));
      if (curated.length > 0) return curated.slice(0, 10);
    }
    const score = (t: TitleItem) =>
      (t.views || 0) + (t.likesCount || 0) * 5 + (t.averageRating || 0) * 10;
    return [...titles].sort((a, b) => score(b) - score(a)).slice(0, 10);
  }, [titles, settings?.topTenTitleIds]);

  const seriesTitles = useMemo(() => {
    return titles
      .filter((t) => t.type === 'series')
      .sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''))
      .slice(0, 14);
  }, [titles]);

  const interpretersWithCounts = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const item of titles) {
      if (!item.narratorId) continue;
      countMap.set(item.narratorId, (countMap.get(item.narratorId) || 0) + 1);
    }
    return narrators
      .map((narrator) => ({
        narrator,
        movieCount: countMap.get(narrator.id) || 0,
      }))
      .sort((a, b) => b.movieCount - a.movieCount);
  }, [narrators, titles]);

  const genreRails = useMemo(() => {
    const buckets = new Map<string, { label: string; items: TitleItem[] }>();
    for (const item of titles) {
      const rawGenres = Array.isArray(item.genres) ? item.genres : [];
      for (const g of rawGenres) {
        const clean = typeof g === 'string' ? g.trim() : '';
        if (!clean || clean.toLowerCase() === 'all') continue;
        const key = clean.toLowerCase();
        const existing = buckets.get(key);
        if (existing) {
          if (!existing.items.some((x) => x.id === item.id)) {
            existing.items.push(item);
          }
        } else {
          buckets.set(key, { label: clean, items: [item] });
        }
      }
    }

    const preferredIdx = (label: string) => {
      const idx = PREFERRED_GENRE_ORDER.findIndex(
        (p) => p.toLowerCase() === label.toLowerCase()
      );
      return idx === -1 ? 999 : idx;
    };

    return Array.from(buckets.values())
      .filter((b) => b.items.length > 0)
      .sort(
        (a, b) =>
          preferredIdx(a.label) - preferredIdx(b.label) ||
          b.items.length - a.items.length ||
          a.label.localeCompare(b.label)
      )
      .map((b) => ({
        label: b.label,
        items: [...b.items]
          .sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''))
          .slice(0, 14),
      }));
  }, [titles]);

  const scrollInterpreters = (dir: 'left' | 'right') => {
    const el = interpretersRailRef.current;
    if (!el) return;
    const offset = Math.max(240, el.clientWidth * 0.72);
    el.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
  };

  return (
    <div className="pb-4 bg-[#0D131D]">
      {/* =================================================================
          1. FANNED-POSTER FEATURED HERO (Navy / Electric Cyan / Warm Gold)
         ================================================================= */}
      {activeHero && (
        <section
          aria-label="Featured Movie"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null || deckLen <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const delta = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(delta) > 42) {
              stepHero(delta < 0 ? 1 : -1);
            }
          }}
          className="relative overflow-hidden pt-16 sm:pt-20 pb-8 sm:pb-12"
        >
          {/* Dynamic Ambient Poster Blur fading into Midnight Navy #0D131D */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {activeHeroBackdrop && (
              <img
                key={activeHero.id}
                src={activeHeroBackdrop}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-full w-full scale-125 object-cover object-center opacity-45 blur-3xl transition-all duration-700"
              />
            )}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_26%,rgba(34,195,230,0.16),transparent_55%),radial-gradient(circle_at_80%_20%,rgba(245,197,24,0.12),transparent_45%)]" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0D131D]/55 via-[#0D131D]/45 to-[#0D131D]" />
            <div className="hidden lg:block absolute inset-0 bg-gradient-to-r from-[#0D131D]/90 via-[#0D131D]/35 to-[#0D131D]/65" />
          </div>

          <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
            <div className="flex flex-col lg:flex-row-reverse lg:items-center lg:justify-between gap-6 lg:gap-12 pt-3 sm:pt-5">
              {/* Fanned 3-Poster Card Deck */}
              <div className="flex flex-col items-center lg:w-[46%] shrink-0">
                <div className="relative flex h-[270px] sm:h-[320px] lg:h-[365px] w-full max-w-[360px] sm:max-w-[440px] items-center justify-center">
                  {/* Left Peek Poster */}
                  {prevHero && (
                    <button
                      type="button"
                      onClick={() => stepHero(-1)}
                      aria-label={`Show previous: ${prevHero.title}`}
                      className="absolute left-1/2 top-1/2 z-10 aspect-[2/3] h-[205px] sm:h-[245px] lg:h-[278px] -translate-x-[102%] -translate-y-1/2 -rotate-[8deg] overflow-hidden rounded-xl border border-white/15 bg-[#141C2A] opacity-70 shadow-xl transition-all duration-300 hover:opacity-95 hover:-rotate-[5deg] cursor-pointer"
                    >
                      <PosterArtwork
                        src={prevHero.posterUrl || prevHero.backdropUrl}
                        title={prevHero.title}
                        artStyle={prevHero.posterArtStyle}
                        imgClassName="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-[#090E16]/35" />
                    </button>
                  )}

                  {/* Right Peek Poster */}
                  {nextHero && nextHero.id !== prevHero?.id && (
                    <button
                      type="button"
                      onClick={() => stepHero(1)}
                      aria-label={`Show next: ${nextHero.title}`}
                      className="absolute left-1/2 top-1/2 z-10 aspect-[2/3] h-[205px] sm:h-[245px] lg:h-[278px] translate-x-[2%] -translate-y-1/2 rotate-[8deg] overflow-hidden rounded-xl border border-white/15 bg-[#141C2A] opacity-70 shadow-xl transition-all duration-300 hover:opacity-95 hover:rotate-[5deg] cursor-pointer"
                    >
                      <PosterArtwork
                        src={nextHero.posterUrl || nextHero.backdropUrl}
                        title={nextHero.title}
                        artStyle={nextHero.posterArtStyle}
                        imgClassName="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-[#090E16]/35" />
                    </button>
                  )}

                  {/* Active Center Poster */}
                  <button
                    type="button"
                    onClick={() => onSelectTitle(activeHero)}
                    aria-label={`Open ${activeHero.title}`}
                    className="group relative z-20 aspect-[2/3] h-[248px] sm:h-[296px] lg:h-[336px] overflow-hidden rounded-2xl border border-white/25 bg-[#141C2A] shadow-[0_24px_55px_rgba(0,0,0,0.68),0_0_32px_rgba(34,195,230,0.16)] transition-transform duration-300 hover:scale-[1.03] cursor-pointer"
                  >
                    <PosterArtwork
                      src={activeHero.posterUrl || activeHero.backdropUrl}
                      title={activeHero.title}
                      artStyle={activeHero.posterArtStyle}
                      imgClassName="h-full w-full object-cover"
                    />
                  </button>
                </div>

                {/* Subtle Carousel Dots */}
                {deckLen > 1 && (
                  <div className="mt-2 flex items-center gap-1.5" aria-label="Featured slides">
                    {featuredDeck.map((item, idx) => {
                      const active = idx === activeHeroIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setHeroIdx(idx)}
                          aria-label={`Go to ${item.title}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            active
                              ? 'w-5 bg-[#22C3E6]'
                              : 'w-1.5 bg-white/30 hover:bg-white/60'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Left/Bottom Metadata Block */}
              <div className="lg:w-[54%] max-w-2xl space-y-3.5 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#22C3E6] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#090E16] shadow">
                    FEATURED
                  </span>
                  {activeHeroGenre && (
                    <span className="rounded border border-white/15 bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-100 backdrop-blur-sm">
                      {activeHeroGenre}
                    </span>
                  )}
                  {activeHero.accessTier === 'vip' && (
                    <span className="rounded bg-[#F5C518] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#090E16]">
                      VIP
                    </span>
                  )}
                </div>

                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-[1.08] drop-shadow">
                  {activeHero.title}
                </h1>

                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-slate-300">
                  <span>{activeHero.type === 'series' ? 'Series' : 'Movie'}</span>
                  {activeHero.year ? (
                    <>
                      <span className="text-slate-500">·</span>
                      <span className="tabular-nums">{activeHero.year}</span>
                    </>
                  ) : null}
                  {activeHero.type === 'series' && activeHero.seriesStatus && (
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        activeHero.seriesStatus === 'completed'
                          ? 'bg-[#22C55E] text-[#052e16]'
                          : 'bg-[#F97316] text-white'
                      }`}
                    >
                      {activeHero.seriesStatus === 'completed' ? 'Completed' : 'Ongoing'}
                    </span>
                  )}
                </div>

                {/* Circular Interpreter Avatar Pill */}
                {activeHeroNarrator && (
                  <button
                    type="button"
                    onClick={() => onSelectInterpreter(activeHeroNarrator.id)}
                    className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-[#141C2A]/75 pl-1 pr-4 py-1 text-left backdrop-blur-md transition-colors hover:border-[#F5C518]/60 hover:bg-[#1A2436] cursor-pointer"
                  >
                    <div
                      className="h-7 w-7 shrink-0 overflow-hidden rounded-full ring-2 ring-[#F5C518] bg-[#1B263B] flex items-center justify-center"
                      style={
                        !activeHeroNarratorAvatar || failedHeroAvatarIds[activeHeroNarrator.id]
                          ? { backgroundColor: activeHeroNarrator.accentColor || '#1A2436' }
                          : undefined
                      }
                    >
                      {activeHeroNarratorAvatar && !failedHeroAvatarIds[activeHeroNarrator.id] ? (
                        <img
                          src={activeHeroNarratorAvatar}
                          alt={activeHeroNarrator.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedHeroAvatarIds((prev) => ({
                              ...prev,
                              [activeHeroNarrator.id]: true,
                            }))
                          }
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <span className="text-[10px] font-extrabold text-white">
                          {(activeHeroNarrator.name || 'KA').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="text-xs sm:text-[13px] font-semibold text-white">
                      {activeHeroNarrator.name}
                    </span>
                  </button>
                )}

                {activeHero.synopsis && (
                  <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed line-clamp-3 max-w-xl">
                    {activeHero.synopsis}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1.5">
                  <button
                    type="button"
                    onClick={() => onPlayTitle(activeHero)}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#22C3E6] px-6 text-sm font-extrabold text-[#090E16] shadow-[0_8px_24px_rgba(34,195,230,0.34)] hover:bg-[#3ad1f2] active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Watch Now</span>
                  </button>

                  {activeTrailerInfo ? (
                    <button
                      type="button"
                      onClick={() => setTrailerTitle(activeHero)}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.06] px-5 text-sm font-semibold text-white backdrop-blur-sm hover:border-[#22C3E6]/60 hover:bg-white/[0.12] transition-colors cursor-pointer"
                    >
                      <span>Trailer</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectTitle(activeHero)}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/[0.06] px-5 text-sm font-semibold text-white backdrop-blur-sm hover:border-[#22C3E6]/60 hover:bg-white/[0.12] transition-colors cursor-pointer"
                    >
                      <Info className="h-4 w-4" aria-hidden="true" />
                      <span>Details</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className={`space-y-9 sm:space-y-11 ${activeHero ? 'pt-2' : 'pt-[72px] sm:pt-20'}`}>
        {/* Continue Watching (only visible when user has watch progress) */}
        {continueWatchingTitles.length > 0 && (
          <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
            <h2 className="relative mb-4 inline-block pb-1.5 font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
              Continue Watching
              <span className="absolute left-0 bottom-0 h-[2.5px] w-16 rounded-full bg-[#22C3E6]" />
            </h2>
            <div className="no-scrollbar flex gap-3 sm:gap-3.5 overflow-x-auto pb-1 snap-x">
              {continueWatchingTitles.map((item) => (
                <div key={item.id} className="w-[205px] sm:w-[238px] lg:w-[252px] shrink-0 snap-start">
                  <TitleCard
                    title={item}
                    variant="continue"
                    narrator={narrators.find((n) => n.id === item.narratorId)}
                    inMyList={myList.includes(item.id)}
                    progressPercent={progressMap?.get(item.id)}
                    onSelect={onSelectTitle}
                    onPlay={onPlayTitle}
                    onToggleMyList={onToggleMyList}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 2. TRENDING */}
        <PosterRailSection
          title="Trending"
          items={trendingTitles}
          narrators={narrators}
          myList={myList}
          progressMap={progressMap}
          onSelectTitle={onSelectTitle}
          onPlayTitle={onPlayTitle}
          onToggleMyList={onToggleMyList}
          underlineWidthClass="w-16"
        />

        {/* 3. RECENT */}
        <PosterRailSection
          title="Recent"
          items={recentTitles}
          narrators={narrators}
          myList={myList}
          progressMap={progressMap}
          onSelectTitle={onSelectTitle}
          onPlayTitle={onPlayTitle}
          onToggleMyList={onToggleMyList}
          onViewMore={onViewMoreRecent}
          underlineWidthClass="w-14"
        />

        {/* 4. TOP 10 MOVIES EVERYONE IS WATCHING THIS WEEK */}
        <PosterRailSection
          title="Top 10 Movies Everyone Is Watching This Week"
          items={topTenTitles}
          narrators={narrators}
          myList={myList}
          progressMap={progressMap}
          onSelectTitle={onSelectTitle}
          onPlayTitle={onPlayTitle}
          onToggleMyList={onToggleMyList}
          underlineWidthClass="w-20"
        />

        {/* 5. SERIES (Shows gold SEASON badge & Episodes count pill) */}
        <PosterRailSection
          title="Series"
          items={seriesTitles}
          narrators={narrators}
          myList={myList}
          progressMap={progressMap}
          onSelectTitle={onSelectTitle}
          onPlayTitle={onPlayTitle}
          onToggleMyList={onToggleMyList}
          onViewMore={onViewMoreSeries}
          underlineWidthClass="w-12"
        />

        {/* 6. INTERPRETERS — Large circular portraits + Electric Cyan "N movies" pill */}
        {interpretersWithCounts.length > 0 && (
          <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
            <div className="mb-5 flex items-end justify-between gap-3">
              <h2 className="relative pb-1.5 font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
                Interpreters
                <span className="absolute left-0 bottom-0 h-[2.5px] w-16 rounded-full bg-[#22C3E6]" />
              </h2>
            </div>

            <div className="relative group/interp">
              <button
                type="button"
                onClick={() => scrollInterpreters('left')}
                aria-label="Scroll Interpreters left"
                className="hidden md:flex absolute -left-3 top-[38%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/interp:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div
                ref={interpretersRailRef}
                className="no-scrollbar flex items-start gap-5 sm:gap-7 lg:gap-9 overflow-x-auto px-1 pb-2 snap-x"
              >
                {interpretersWithCounts.map(({ narrator: nar, movieCount }) => {
                  const avatar = resolvePosterImageSrc(nar.avatarUrl);
                  return (
                    <button
                      key={nar.id}
                      type="button"
                      onClick={() => onSelectInterpreter(nar.id)}
                      className="group flex w-[96px] sm:w-[116px] lg:w-[128px] shrink-0 snap-start flex-col items-center gap-2.5 text-center cursor-pointer"
                    >
                      <div className="h-[92px] w-[92px] sm:h-[112px] sm:w-[112px] lg:h-[124px] lg:w-[124px] overflow-hidden rounded-full bg-[#141C2A] ring-2 ring-white/25 transition-all duration-200 group-hover:scale-[1.04] group-hover:ring-[#22C3E6] group-hover:shadow-[0_0_24px_rgba(34,195,230,0.3)]">
                        {avatar && !failedAvatarIds[nar.id] ? (
                          <img
                            src={avatar}
                            alt={nar.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedAvatarIds((prev) => ({ ...prev, [nar.id]: true }))
                            }
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div
                            className="flex h-full w-full items-center justify-center font-display text-2xl font-extrabold text-white"
                            style={{ backgroundColor: nar.accentColor || '#1A2436' }}
                          >
                            {(nar.name || 'KA').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>

                      <p className="w-full text-xs sm:text-sm font-bold text-white leading-tight line-clamp-2 group-hover:text-[#22C3E6] transition-colors">
                        {nar.name}
                      </p>

                      <span className="inline-flex items-center gap-1 rounded-full bg-[#22C3E6] px-2.5 py-0.5 text-[10px] sm:text-[10.5px] font-extrabold text-[#090E16] tabular-nums shadow">
                        <Film className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        <span>
                          {movieCount.toLocaleString()} {movieCount === 1 ? 'movie' : 'movies'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => scrollInterpreters('right')}
                aria-label="Scroll Interpreters right"
                className="hidden md:flex absolute -right-3 top-[38%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/interp:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* 7. GENRE RAILS (Action, Romance, Horror, Indian, + any other populated genres) */}
        {genreRails.map((rail) => (
          <PosterRailSection
            key={rail.label}
            title={rail.label}
            items={rail.items}
            narrators={narrators}
            myList={myList}
            progressMap={progressMap}
            onSelectTitle={onSelectTitle}
            onPlayTitle={onPlayTitle}
            onToggleMyList={onToggleMyList}
            onViewMore={onViewMoreGenre ? () => onViewMoreGenre(rail.label) : undefined}
            underlineWidthClass="w-12"
          />
        ))}
      </div>

      {/* Real In-App Trailer Modal (only opens when title has trailerUrl) */}
      {trailerTitle && modalTrailerInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${trailerTitle.title} trailer`}
          onClick={() => setTrailerTitle(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090E16]/88 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#141C2A] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
              <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {trailerTitle.title} — Trailer
              </h3>
              <button
                type="button"
                onClick={() => setTrailerTitle(null)}
                aria-label="Close trailer"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-slate-200 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              {modalTrailerInfo.kind === 'youtube' ? (
                <iframe
                  src={modalTrailerInfo.src}
                  title={`${trailerTitle.title} trailer`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <video
                  src={modalTrailerInfo.src}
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
    </div>
  );
};
