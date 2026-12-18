import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Flame,
  Heart,
  Mic2,
  Play,
  Plus,
  Search,
  TrendingUp,
} from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { DEFAULT_CATEGORIES, formatDuration } from '../utils/formatters';
import { resolvePosterImageSrc } from '../utils/videoUrl';
import { TitleCard } from './TitleCard';

interface HomeCinemaShowcaseProps {
  titles: TitleItem[];
  narrators: Narrator[];
  myList: string[];
  progressMap?: Map<string, number>;
  continueWatchingTitles: TitleItem[];
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onToggleMyList: (titleId: string) => void;
  onSelectInterpreter: (narratorId: string) => void;
}

export const HomeCinemaShowcase: React.FC<HomeCinemaShowcaseProps> = ({
  titles,
  narrators,
  myList,
  progressMap,
  continueWatchingTitles,
  onSelectTitle,
  onPlayTitle,
  onToggleMyList,
  onSelectInterpreter,
}) => {
  const trendsRailRef = useRef<HTMLDivElement>(null);
  const topTenRailRef = useRef<HTMLDivElement>(null);

  // Band 1: Trends Now state
  const [trendsTab, setTrendsTab] = useState<'popular' | 'premieres' | 'recent'>('popular');
  const [trendsGenre, setTrendsGenre] = useState<string>('All');

  // Band 2: Movies / Series Grid state
  const [catalogScope, setCatalogScope] = useState<'all' | 'movie' | 'series'>('all');
  const [catalogGenre, setCatalogGenre] = useState<string>('All');
  const [catalogSort, setCatalogSort] = useState<'latest' | 'popular' | 'year' | 'alpha'>('latest');
  const [catalogNarratorId, setCatalogNarratorId] = useState<string>('all');
  const [inlineQuery, setInlineQuery] = useState<string>('');
  const [visibleExtraCount, setVisibleExtraCount] = useState<number>(12);
  const [failedAvatarIds, setFailedAvatarIds] = useState<Record<string, boolean>>({});

  const genreTabs = useMemo(() => {
    const merged = Array.from(
      new Set([
        ...DEFAULT_CATEGORIES,
        ...titles.flatMap((t) => (Array.isArray(t.genres) ? t.genres : [])),
      ])
    );
    return merged.slice(0, 10);
  }, [titles]);

  const trendsItems = useMemo(() => {
    let list = [...titles];

    if (trendsGenre !== 'All') {
      list = list.filter((t) =>
        (Array.isArray(t.genres) ? t.genres : []).some(
          (g) => g.toLowerCase() === trendsGenre.toLowerCase()
        )
      );
    }

    if (trendsTab === 'popular') {
      list.sort(
        (a, b) =>
          Number(Boolean(b.isTrending)) - Number(Boolean(a.isTrending)) ||
          (b.views || 0) - (a.views || 0)
      );
    } else if (trendsTab === 'premieres') {
      list.sort(
        (a, b) =>
          Number(Boolean(b.isSpotlight)) - Number(Boolean(a.isSpotlight)) ||
          (b.year || 0) - (a.year || 0) ||
          (b.addedAt || '').localeCompare(a.addedAt || '')
      );
    } else {
      list.sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
    }

    return list.slice(0, 16);
  }, [titles, trendsTab, trendsGenre]);

  const catalogItems = useMemo(() => {
    const q = inlineQuery.trim().toLowerCase();
    const list = titles.filter((item) => {
      if (catalogScope === 'movie' && item.type !== 'movie') return false;
      if (catalogScope === 'series' && item.type !== 'series') return false;
      if (catalogNarratorId !== 'all' && item.narratorId !== catalogNarratorId) return false;

      if (catalogGenre !== 'All') {
        const genres = Array.isArray(item.genres) ? item.genres : [];
        if (!genres.some((g) => g.toLowerCase() === catalogGenre.toLowerCase())) return false;
      }

      if (q) {
        const narName = (narrators.find((n) => n.id === item.narratorId)?.name || '').toLowerCase();
        const matchesTitle = (item.title || '').toLowerCase().includes(q);
        const matchesNar = narName.includes(q);
        if (!matchesTitle && !matchesNar) return false;
      }

      return true;
    });

    if (catalogSort === 'popular') {
      return [...list].sort((a, b) => (b.views || 0) - (a.views || 0));
    }
    if (catalogSort === 'year') {
      return [...list].sort((a, b) => (b.year || 0) - (a.year || 0));
    }
    if (catalogSort === 'alpha') {
      return [...list].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return [...list].sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
  }, [titles, narrators, catalogScope, catalogGenre, catalogSort, catalogNarratorId, inlineQuery]);

  // Inline Wide Theater Showcase title (prefer continueWatching or spotlight or top trending)
  const theaterTitle = useMemo(() => {
    return (
      continueWatchingTitles[0] ||
      titles.find((t) => t.isSpotlight && (t.backdropUrl || t.posterUrl)) ||
      titles.find((t) => t.isTrending) ||
      titles[0] ||
      null
    );
  }, [continueWatchingTitles, titles]);

  const theaterNarrator = theaterTitle
    ? narrators.find((n) => n.id === theaterTitle.narratorId)
    : undefined;
  const theaterBackdrop = theaterTitle
    ? resolvePosterImageSrc(theaterTitle.backdropUrl || theaterTitle.posterUrl)
    : '';
  const theaterSaved = theaterTitle ? myList.includes(theaterTitle.id) : false;
  const theaterProgress = theaterTitle ? progressMap?.get(theaterTitle.id) : undefined;

  const firstBatch = catalogItems.slice(0, 12);
  const secondBatch = catalogItems.slice(12, 12 + visibleExtraCount);
  const hasMore = catalogItems.length > 12 + visibleExtraCount;

  const topTenTitles = useMemo(() => {
    const score = (t: TitleItem) =>
      (t.views || 0) + (t.likesCount || 0) * 5 + (t.averageRating || 0) * 10;
    return [...titles].sort((a, b) => score(b) - score(a)).slice(0, 10);
  }, [titles]);

  const scrollRail = (ref: React.RefObject<HTMLDivElement | null>, dir: 'left' | 'right') => {
    const el = ref.current;
    if (!el) return;
    const offset = Math.max(260, el.clientWidth * 0.78);
    el.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
  };

  const scrollTrends = (dir: 'left' | 'right') => scrollRail(trendsRailRef, dir);

  return (
    <div className="space-y-12 pb-6">
      {/* Continue Watching (only when user has active history) */}
      {continueWatchingTitles.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Continue Watching
            </h2>
          </div>
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x">
            {continueWatchingTitles.map((item) => (
              <div key={item.id} className="w-[155px] sm:w-[185px] shrink-0 snap-start">
                <TitleCard
                  title={item}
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

      {/* TOP 10 MU RWANDA */}
      {topTenTitles.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-1">
          <div className="mb-4 flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2.5">
              <Flame className="h-5 w-5 text-[#E50914]" aria-hidden="true" />
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
                Top 10 mu Rwanda
              </h2>
            </div>
            <span className="text-xs text-zinc-400">Izirebwa cyane kuri KEGAFILMS</span>
          </div>

          <div className="relative group/top10">
            <button
              type="button"
              onClick={() => scrollRail(topTenRailRef, 'left')}
              aria-label="Scroll Top 10 left"
              className="hidden md:flex absolute -left-4 top-[42%] z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/80 text-white opacity-0 shadow-xl backdrop-blur-md transition-opacity group-hover/top10:opacity-100 hover:bg-[#E50914] hover:border-[#E50914] cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div
              ref={topTenRailRef}
              className="no-scrollbar flex gap-5 overflow-x-auto pb-2 snap-x"
            >
              {topTenTitles.map((item, idx) => (
                <div key={item.id} className="shrink-0 snap-start">
                  <TitleCard
                    title={item}
                    rank={idx + 1}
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
              onClick={() => scrollRail(topTenRailRef, 'right')}
              aria-label="Scroll Top 10 right"
              className="hidden md:flex absolute -right-4 top-[42%] z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/80 text-white opacity-0 shadow-xl backdrop-blur-md transition-opacity group-hover/top10:opacity-100 hover:bg-[#E50914] hover:border-[#E50914] cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </section>
      )}

      {/* BAND 1: TRENDS NOW */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="h-5 w-5 text-[#E50914]" aria-hidden="true" />
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Trends Now
            </h2>
          </div>

          <div className="flex items-center gap-5 sm:gap-8 text-xs sm:text-sm">
            {[
              { id: 'popular' as const, label: 'Popular' },
              { id: 'premieres' as const, label: 'Premieres' },
              { id: 'recent' as const, label: 'Recently Added' },
            ].map((tab) => {
              const active = trendsTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTrendsTab(tab.id)}
                  className={`relative pb-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[15px] h-0.5 rounded-full bg-[#E50914]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-4">
          {genreTabs.map((cat) => {
            const active = trendsGenre.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setTrendsGenre(cat)}
                className={`h-8 rounded-full px-4 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#E50914] text-white shadow-[0_4px_14px_rgba(229,9,20,0.35)]'
                    : 'border border-white/[0.08] bg-[#141418] text-zinc-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Horizontal Poster Carousel with Edge Arrows */}
        {trendsItems.length === 0 ? (
          <div className="rounded-xl border border-white/[0.06] bg-[#111114] p-8 text-center text-sm text-zinc-400">
            No titles found in {trendsGenre} yet.
          </div>
        ) : (
          <div className="relative group/rail">
            <button
              type="button"
              onClick={() => scrollTrends('left')}
              aria-label="Scroll trends left"
              className="hidden md:flex absolute -left-4 top-[38%] z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/80 text-white opacity-0 shadow-xl backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#E50914] hover:border-[#E50914] cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div
              ref={trendsRailRef}
              className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x"
            >
              {trendsItems.map((item) => (
                <div
                  key={item.id}
                  className="w-[148px] sm:w-[178px] lg:w-[198px] shrink-0 snap-start"
                >
                  <TitleCard
                    title={item}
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
              onClick={() => scrollTrends('right')}
              aria-label="Scroll trends right"
              className="hidden md:flex absolute -right-4 top-[38%] z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/80 text-white opacity-0 shadow-xl backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#E50914] hover:border-[#E50914] cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </section>

      {/* ABASOBANUZI QUICK STRIP */}
      {narrators.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Mic2 className="h-4 w-4 text-[#D6B46A]" aria-hidden="true" />
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Abasobanuzi (Popular VJs)
              </h2>
            </div>
            <span className="text-xs text-zinc-400">Tap interpreter to view all films</span>
          </div>

          <div className="no-scrollbar flex items-center gap-3.5 overflow-x-auto pb-1">
            {narrators.map((nar) => {
              const avatar = resolvePosterImageSrc(nar.avatarUrl);
              const titleCount = titles.filter((t) => t.narratorId === nar.id).length;
              return (
                <button
                  key={nar.id}
                  type="button"
                  onClick={() => onSelectInterpreter(nar.id)}
                  className="group flex shrink-0 items-center gap-3 rounded-full border border-white/[0.08] bg-[#141418] py-1.5 pl-1.5 pr-4 text-left transition-colors hover:border-[#D6B46A]/60 hover:bg-[#19191F] cursor-pointer"
                >
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/15 bg-zinc-900">
                    {avatar && !failedAvatarIds[nar.id] ? (
                      <img
                        src={avatar}
                        alt={nar.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedAvatarIds((prev) => ({ ...prev, [nar.id]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center text-xs font-bold text-white"
                        style={{ backgroundColor: nar.accentColor || '#E50914' }}
                      >
                        {(nar.name || 'KA').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white group-hover:text-[#D6B46A] transition-colors whitespace-nowrap">
                      {nar.name}
                    </p>
                    <p className="text-[11px] text-zinc-400 tabular-nums whitespace-nowrap">
                      {titleCount} {titleCount === 1 ? 'Film' : 'Films'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* BAND 2: MOVIES / SERIES EXPLORER + INLINE THEATER SHOWCASE */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2.5">
            <Clapperboard className="h-5 w-5 text-[#E50914]" aria-hidden="true" />
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              {catalogScope === 'series'
                ? 'Series'
                : catalogScope === 'movie'
                  ? 'Movies'
                  : 'All Releases'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="flex items-center gap-5 text-xs sm:text-sm">
              {[
                { id: 'all' as const, label: 'All' },
                { id: 'movie' as const, label: 'Movies' },
                { id: 'series' as const, label: 'Series' },
              ].map((tab) => {
                const active = catalogScope === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCatalogScope(tab.id);
                      setVisibleExtraCount(12);
                    }}
                    className={`relative pb-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute inset-x-0 -bottom-[15px] h-0.5 rounded-full bg-[#E50914]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={inlineQuery}
                onChange={(e) => setInlineQuery(e.target.value)}
                placeholder="Search film..."
                aria-label="Search catalog grid"
                className="h-8 w-36 sm:w-48 rounded-full border border-white/10 bg-[#141418] pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#E50914] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {genreTabs.map((cat) => {
            const active = catalogGenre.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCatalogGenre(cat);
                  setVisibleExtraCount(12);
                }}
                className={`h-8 rounded-full px-4 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#E50914] text-white shadow-[0_4px_14px_rgba(229,9,20,0.35)]'
                    : 'border border-white/[0.08] bg-[#141418] text-zinc-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Sort & Interpreter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-400 mr-1">Sort by:</span>
            {[
              { id: 'latest' as const, label: 'Latest' },
              { id: 'popular' as const, label: 'Popular' },
              { id: 'year' as const, label: 'Year' },
              { id: 'alpha' as const, label: 'A–Z' },
            ].map((s) => {
              const active = catalogSort === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setCatalogSort(s.id)}
                  className={`h-8 rounded-full px-3.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#E50914] text-white'
                      : 'border border-white/10 bg-[#141418] text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          <select
            value={catalogNarratorId}
            onChange={(e) => setCatalogNarratorId(e.target.value)}
            aria-label="Filter by interpreter"
            className="h-8 rounded-full border border-white/10 bg-[#141418] px-3.5 text-xs text-zinc-200 focus:border-[#E50914] focus:outline-none"
          >
            <option value="all">All Interpreters (Abasobanuzi)</option>
            {narrators.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </div>

        {/* First 6-Column Poster Grid (up to 12 titles = 2 rows on desktop) */}
        {catalogItems.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-10 text-center space-y-2">
            <p className="font-display text-base font-bold text-white">No matching titles found</p>
            <p className="text-xs text-zinc-400">
              Try switching category tabs or clearing the search box.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 sm:gap-5">
            {firstBatch.map((item) => (
              <TitleCard
                key={item.id}
                title={item}
                narrator={narrators.find((n) => n.id === item.narratorId)}
                inMyList={myList.includes(item.id)}
                progressPercent={progressMap?.get(item.id)}
                onSelect={onSelectTitle}
                onPlay={onPlayTitle}
                onToggleMyList={onToggleMyList}
              />
            ))}
          </div>
        )}

        {/* Inline Wide Theater Spotlight Showcase */}
        {theaterTitle && (
          <div className="pt-4 pb-2">
            <div className="group/theater relative overflow-hidden rounded-2xl border border-white/10 bg-[#050507] shadow-2xl">
              <div className="relative aspect-[16/10] sm:aspect-[21/9] max-h-[460px] w-full overflow-hidden">
                {theaterBackdrop ? (
                  <img
                    src={theaterBackdrop}
                    alt={theaterTitle.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center transition-transform duration-500 group-hover/theater:scale-[1.02]"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-rose-950/60 via-zinc-900 to-black" />
                )}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-black/15 to-black/90" />

                {/* Top Theater Overlay */}
                <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4 sm:p-6">
                  <div className="min-w-0">
                    <h3 className="font-display text-lg sm:text-2xl font-bold text-white truncate">
                      {theaterTitle.title}{' '}
                      <span className="font-normal text-zinc-300">({theaterTitle.year})</span>
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                      <span>{continueWatchingTitles[0] ? 'Continue Watching' : 'Featured Screening'}</span>
                      {theaterNarrator && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onSelectInterpreter(theaterNarrator.id)}
                            className="text-[#D6B46A] hover:underline cursor-pointer"
                          >
                            Agasobanuye by {theaterNarrator.name}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleMyList(theaterTitle.id)}
                      aria-label={theaterSaved ? 'Remove from favorites' : 'Save to My List'}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-white/20 cursor-pointer"
                    >
                      <Heart
                        className={`h-4 w-4 ${theaterSaved ? 'fill-[#E50914] text-[#E50914]' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTitle(theaterTitle)}
                      aria-label={`Open ${theaterTitle.title} details`}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md hover:bg-white/20 cursor-pointer"
                    >
                      {theaterSaved ? <Check className="h-4 w-4 text-[#D6B46A]" /> : <Plus className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Center Play Trigger */}
                <button
                  type="button"
                  onClick={() => onPlayTitle(theaterTitle)}
                  aria-label={`Play ${theaterTitle.title}`}
                  className="absolute left-1/2 top-1/2 flex h-14 w-14 sm:h-16 sm:w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#E50914]/95 text-white shadow-[0_12px_36px_rgba(229,9,20,0.5)] transition-transform duration-200 hover:scale-110 cursor-pointer"
                >
                  <Play className="h-6 w-6 fill-current ml-0.5" />
                </button>

                {/* Bottom Player-Style Cinema Bar */}
                <div className="absolute inset-x-0 bottom-0 space-y-2.5 px-4 pb-4 pt-6 sm:px-6 sm:pb-5">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-[#E50914]"
                      style={{ width: `${Math.max(18, Math.min(95, theaterProgress || 32))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 text-xs text-zinc-200">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onPlayTitle(theaterTitle)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#E50914] px-4 text-xs font-bold text-white hover:bg-[#cc0812] cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Watch Now</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTitle(theaterTitle)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>Details & Download</span>
                      </button>
                    </div>
                    <span className="hidden sm:inline text-xs text-zinc-400 tabular-nums">
                      {theaterTitle.type === 'series'
                        ? `${theaterTitle.seasons?.length || 1} Season${(theaterTitle.seasons?.length || 1) > 1 ? 's' : ''}`
                        : formatDuration(theaterTitle.durationMinutes)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Second 6-Column Poster Grid */}
        {secondBatch.length > 0 && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 sm:gap-5 pt-2">
            {secondBatch.map((item) => (
              <TitleCard
                key={item.id}
                title={item}
                narrator={narrators.find((n) => n.id === item.narratorId)}
                inMyList={myList.includes(item.id)}
                progressPercent={progressMap?.get(item.id)}
                onSelect={onSelectTitle}
                onPlay={onPlayTitle}
                onToggleMyList={onToggleMyList}
              />
            ))}
          </div>
        )}

        {/* Centered + Load More button */}
        {hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleExtraCount((c) => c + 12)}
              aria-label="Load more titles"
              className="flex h-10 items-center gap-2 rounded-full border border-white/15 bg-[#141418] px-6 text-xs font-semibold text-zinc-200 hover:border-[#E50914] hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Show More Releases</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
