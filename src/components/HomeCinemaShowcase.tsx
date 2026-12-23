import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, Play, Plus, Shuffle } from 'lucide-react';
import type { Narrator, SiteSettings, TitleItem } from '../types/cinema';
import { DEFAULT_CATEGORIES } from '../utils/formatters';
import { resolvePosterImageSrc } from '../utils/videoUrl';
import { TitleCard } from './TitleCard';

interface HomeCinemaShowcaseProps {
  titles: TitleItem[];
  featuredTitles: TitleItem[];
  narrators: Narrator[];
  settings?: SiteSettings;
  myList: string[];
  progressMap?: Map<string, number>;
  continueWatchingTitles: TitleItem[];
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onToggleMyList: (titleId: string) => void;
  onSelectInterpreter: (narratorId: string) => void;
}

type TopFilterScope = 'all' | 'watchlist' | 'series' | 'agasobanuye';

export const HomeCinemaShowcase: React.FC<HomeCinemaShowcaseProps> = ({
  titles,
  featuredTitles,
  narrators,
  settings,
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

  const [topFilter, setTopFilter] = useState<TopFilterScope>('all');
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [trendsTab, setTrendsTab] = useState<'popular' | 'premieres' | 'recent'>('popular');
  const [catalogScope, setCatalogScope] = useState<'all' | 'movie' | 'series'>('all');
  const [seriesFilter, setSeriesFilter] = useState<'all' | 'completed' | 'ongoing'>('all');
  const [catalogGenre, setCatalogGenre] = useState<string>('All');
  const [catalogSort, setCatalogSort] = useState<'latest' | 'popular' | 'year' | 'alpha'>('latest');
  const [catalogNarratorId, setCatalogNarratorId] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(18);
  const [failedAvatarIds, setFailedAvatarIds] = useState<Record<string, boolean>>({});

  const heroPool = useMemo(
    () => (featuredTitles.length > 0 ? featuredTitles : titles.slice(0, 6)),
    [featuredTitles, titles]
  );
  const safeHeroIdx = heroPool.length > 0 ? spotlightIdx % heroPool.length : 0;
  const activeHero = heroPool[safeHeroIdx] || null;
  const activeHeroBackdrop = activeHero
    ? resolvePosterImageSrc(activeHero.backdropUrl || activeHero.posterUrl)
    : '';

  const handleSurpriseMe = () => {
    if (titles.length === 0) return;
    const pick = titles[Math.floor(Math.random() * titles.length)];
    if (pick) onSelectTitle(pick);
  };

  const applyTopFilter = (scope: TopFilterScope) => {
    setTopFilter(scope);
    if (scope === 'series') {
      setCatalogScope('series');
    } else if (scope === 'all' || scope === 'agasobanuye') {
      setCatalogScope('all');
    }
    setVisibleCount(18);
  };

  const genreOptions = useMemo(() => {
    return Array.from(
      new Set([
        ...DEFAULT_CATEGORIES,
        ...titles.flatMap((t) => (Array.isArray(t.genres) ? t.genres : [])),
      ])
    );
  }, [titles]);

  const scopedBaseTitles = useMemo(() => {
    if (topFilter === 'watchlist') return titles.filter((t) => myList.includes(t.id));
    if (topFilter === 'series') return titles.filter((t) => t.type === 'series');
    return titles;
  }, [titles, topFilter, myList]);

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

  const trendsItems = useMemo(() => {
    const list = [...scopedBaseTitles];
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
    return list.slice(0, 14);
  }, [scopedBaseTitles, trendsTab]);

  const catalogItems = useMemo(() => {
    const list = scopedBaseTitles.filter((item) => {
      if (catalogScope === 'movie' && item.type !== 'movie') return false;
      if (catalogScope === 'series' && item.type !== 'series') return false;
      if (seriesFilter !== 'all') {
        if (item.type !== 'series' || item.seriesStatus !== seriesFilter) return false;
      }
      if (catalogNarratorId !== 'all' && item.narratorId !== catalogNarratorId) return false;
      if (catalogGenre !== 'All') {
        const genres = Array.isArray(item.genres) ? item.genres : [];
        if (!genres.some((g) => typeof g === 'string' && g.toLowerCase() === catalogGenre.toLowerCase())) return false;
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
  }, [scopedBaseTitles, catalogScope, seriesFilter, catalogGenre, catalogSort, catalogNarratorId]);

  const visibleCatalog = catalogItems.slice(0, visibleCount);
  const hasMore = catalogItems.length > visibleCount;

  const scrollRail = (ref: React.RefObject<HTMLDivElement | null>, dir: 'left' | 'right') => {
    const el = ref.current;
    if (!el) return;
    const offset = Math.max(260, el.clientWidth * 0.78);
    el.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
  };

  return (
    <div className="pt-[72px] sm:pt-20 pb-8 space-y-6 sm:space-y-8 bg-[#0D131D]">
      {/* =================================================================
          1. ABASOBANUZI (INTERPRETERS) — RIGHT BELOW NAVBAR (Exact Mockup 1)
         ================================================================= */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
            Abasobanuzi{' '}
            <span className="font-normal text-slate-400 text-sm">(Interpreters)</span>
          </h1>

          {/* Top-right compact filter pills matching Mockup 1 */}
          <div className="hidden sm:flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#141C2A]/80 p-1">
            {[
              { id: 'all' as const, label: 'All Movies' },
              { id: 'watchlist' as const, label: 'My Watchlist' },
              { id: 'series' as const, label: 'Series' },
              { id: 'agasobanuye' as const, label: 'Agasobanuye' },
            ].map((pill) => {
              const active = topFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => applyTopFilter(pill.id)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#223047] text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {narrators.length > 0 && (
          <div className="no-scrollbar flex items-start gap-4 sm:gap-7 lg:gap-9 overflow-x-auto px-1 py-2">
            {narrators.map((nar, idx) => {
              const avatar = resolvePosterImageSrc(nar.avatarUrl);
              const isGoldRing = idx === 0 || idx === 3;
              return (
                <button
                  key={nar.id}
                  type="button"
                  onClick={() => onSelectInterpreter(nar.id)}
                  className="group flex w-[74px] sm:w-[114px] lg:w-[130px] shrink-0 flex-col items-center gap-2 sm:gap-2.5 text-center cursor-pointer"
                >
                  <div
                    className={`h-[68px] w-[68px] sm:h-[108px] sm:w-[108px] lg:h-[124px] lg:w-[124px] overflow-hidden rounded-full bg-[#141C2A] transition-transform duration-200 group-hover:scale-[1.05] ${
                      isGoldRing ? 'kega-ring-gold' : 'kega-ring-cyan'
                    }`}
                  >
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
                        className="flex h-full w-full items-center justify-center font-display text-lg sm:text-2xl font-extrabold text-white"
                        style={{ backgroundColor: nar.accentColor || '#1A2436' }}
                      >
                        {(nar.name || 'KA').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <p
                    className={`w-full text-xs sm:text-sm font-semibold transition-colors truncate ${
                      isGoldRing
                        ? 'text-white group-hover:text-[#F5C518]'
                        : 'text-slate-100 group-hover:text-[#22C3E6]'
                    }`}
                  >
                    {nar.name}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* =================================================================
          2. COMPACT FEATURED + SURPRISE ME STRIP (Exact Mockup 1 Desktop & Mobile!)
         ================================================================= */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Mobile full-width gold Surprise Me button matching iPhone mockup */}
        <button
          type="button"
          onClick={handleSurpriseMe}
          className="flex sm:hidden h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C518] px-5 text-sm font-extrabold text-[#090E16] shadow-[0_8px_22px_rgba(245,197,24,0.28)] active:scale-[0.99] transition-transform cursor-pointer"
        >
          <Shuffle className="h-4 w-4" aria-hidden="true" />
          <span>Surprise Me (Mpitiramo)</span>
        </button>

        {/* Desktop compact cinematic banner strip matching Monitor mockup */}
        <div className="group/banner relative hidden sm:flex min-h-[128px] lg:min-h-[148px] items-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#131C2B]">
          {activeHeroBackdrop ? (
            <div className="pointer-events-none absolute inset-0">
              <img
                src={activeHeroBackdrop}
                alt={activeHero?.title || 'Featured'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center opacity-55 transition-opacity duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0D131D] via-[#0D131D]/85 to-[#0D131D]/20" />
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_50%,rgba(245,197,24,0.16),transparent_55%),radial-gradient(circle_at_15%_50%,rgba(34,195,230,0.12),transparent_48%)]" />
          )}

          <div className="relative z-10 flex w-full items-center justify-between gap-6 px-6 lg:px-8 py-5">
            <div className="min-w-0 max-w-2xl space-y-3">
              <h2 className="font-display text-2xl lg:text-3xl font-extrabold tracking-tight text-white truncate">
                {activeHero ? activeHero.title : 'KEGAFILMS Cinema'}{' '}
                <span className="font-bold text-[#F5C518] text-lg lg:text-xl">(Mpitiramo)</span>
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                {activeHero && (
                  <button
                    type="button"
                    onClick={() => onPlayTitle(activeHero)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#22C3E6] px-6 text-sm font-extrabold text-[#090E16] shadow-[0_6px_20px_rgba(34,195,230,0.32)] hover:bg-[#3ad1f2] transition-colors cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Watch Now</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSurpriseMe}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#F5C518] px-5 text-sm font-extrabold text-[#090E16] shadow-[0_6px_20px_rgba(245,197,24,0.28)] hover:bg-[#ffd23f] transition-colors cursor-pointer"
                >
                  <Shuffle className="h-4 w-4" aria-hidden="true" />
                  <span>Surprise Me (Mpitiramo)</span>
                </button>

                {activeHero && (
                  <button
                    type="button"
                    onClick={() => onSelectTitle(activeHero)}
                    aria-label="Title info"
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D131D]/65 px-3.5 text-xs font-semibold text-slate-200 backdrop-blur-sm hover:border-[#22C3E6]/50 hover:text-white transition-colors cursor-pointer"
                  >
                    <Info className="h-4 w-4" aria-hidden="true" />
                    <span>Amakuru</span>
                  </button>
                )}
              </div>
            </div>

            {heroPool.length > 1 && (
              <div className="flex items-center gap-2 shrink-0 opacity-0 group-hover/banner:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => setSpotlightIdx((i) => (i - 1 + heroPool.length) % heroPool.length)}
                  aria-label="Previous spotlight"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#090E16]/75 text-white hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightIdx((i) => (i + 1) % heroPool.length)}
                  aria-label="Next spotlight"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#090E16]/75 text-white hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =================================================================
          3. CONTINUE WATCHING (Komeza aho wari ugeze) — Exact Mockup 1
         ================================================================= */}
      {continueWatchingTitles.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <h2 className="mb-3 font-display text-base sm:text-xl font-bold tracking-tight text-white">
            Continue Watching{' '}
            <span className="font-normal text-slate-400 text-xs sm:text-sm">
              (Komeza aho wari ugeze)
            </span>
          </h2>
          <div className="no-scrollbar flex gap-3 sm:gap-3.5 overflow-x-auto pb-1 snap-x">
            {continueWatchingTitles.map((item) => (
              <div key={item.id} className="w-[200px] sm:w-[235px] lg:w-[248px] shrink-0 snap-start">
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

      {/* =================================================================
          4. TRENDING & NEW (Filime Nshya) — Exact Mockup 1 Landscape Cards
         ================================================================= */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base sm:text-xl font-bold tracking-tight text-white">
            Trending &amp; New{' '}
            <span className="font-normal text-slate-400 text-xs sm:text-sm">(Filime Nshya)</span>
          </h2>

          <div className="flex items-center gap-4 text-xs sm:text-sm">
            {[
              { id: 'popular' as const, label: 'Izikunzwe' },
              { id: 'premieres' as const, label: 'Premieres' },
              { id: 'recent' as const, label: 'Nshya' },
            ].map((tab) => {
              const active = trendsTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTrendsTab(tab.id)}
                  className={`relative pb-1 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'text-[#22C3E6]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#22C3E6]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {trendsItems.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#141C2A] p-8 text-center text-sm text-slate-400">
            {topFilter === 'watchlist'
              ? 'Nta filime urabika muri My Watchlist. Kanda bookmark kuri filime ukunda!'
              : 'Nta filime ziraboneka.'}
          </div>
        ) : (
          <div className="relative group/rail">
            <button
              type="button"
              onClick={() => scrollRail(trendsRailRef, 'left')}
              aria-label="Scroll left"
              className="hidden md:flex absolute -left-3 top-1/2 z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div
              ref={trendsRailRef}
              className="no-scrollbar flex gap-3.5 sm:gap-4 overflow-x-auto pb-1 snap-x"
            >
              {trendsItems.map((item) => (
                <div
                  key={item.id}
                  className="w-[240px] sm:w-[270px] lg:w-[285px] shrink-0 snap-start"
                >
                  <TitleCard
                    title={item}
                    variant="landscape"
                    showDataSaverBadge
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
              onClick={() => scrollRail(trendsRailRef, 'right')}
              aria-label="Scroll right"
              className="hidden md:flex absolute -right-3 top-1/2 z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      {/* =================================================================
          5. TOP 10 MU RWANDA (Admin Curated — Preserved below Mockup Fold)
         ================================================================= */}
      {topTenTitles.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 pt-2">
          <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-white/[0.08] pb-2.5">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              Top 10 mu Rwanda
            </h2>
            <span className="text-[11px] sm:text-xs font-semibold text-[#F5C518]">Izirebwa cyane</span>
          </div>

          <div className="relative group/top10">
            <button
              type="button"
              onClick={() => scrollRail(topTenRailRef, 'left')}
              aria-label="Scroll Top 10 left"
              className="hidden md:flex absolute -left-3 top-[39%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/top10:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div
              ref={topTenRailRef}
              className="no-scrollbar flex gap-4 sm:gap-6 overflow-x-auto pb-1 snap-x"
            >
              {topTenTitles.map((item, idx) => (
                <div key={item.id} className="shrink-0 snap-start">
                  <TitleCard
                    title={item}
                    rank={idx + 1}
                    showDataSaverBadge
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
              className="hidden md:flex absolute -right-3 top-[39%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#090E16]/85 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/top10:opacity-100 hover:bg-[#22C3E6] hover:text-[#090E16] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* =================================================================
          6. EXPLORE FULL CATALOG (All filters preserved below!)
         ================================================================= */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 space-y-5 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-6 text-xs sm:text-sm">
            {[
              { id: 'all' as const, label: 'Zose' },
              { id: 'movie' as const, label: 'Filime' },
              { id: 'series' as const, label: 'Series' },
            ].map((tab) => {
              const active = catalogScope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCatalogScope(tab.id);
                    setVisibleCount(18);
                  }}
                  className={`relative pb-1 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'text-[#22C3E6]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[13px] h-[2px] rounded-full bg-[#22C3E6]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={catalogGenre}
              onChange={(e) => {
                setCatalogGenre(e.target.value);
                setVisibleCount(18);
              }}
              aria-label="Filter by genre"
              className="h-8 rounded-lg border border-white/10 bg-[#141C2A] px-2.5 text-xs text-slate-200 focus:border-[#22C3E6] focus:outline-none cursor-pointer"
            >
              {genreOptions.map((cat) => (
                <option key={cat} value={cat} className="bg-[#141C2A]">
                  {cat === 'All' ? 'Ubwoko bwose' : cat}
                </option>
              ))}
            </select>

            <select
              value={catalogNarratorId}
              onChange={(e) => {
                setCatalogNarratorId(e.target.value);
                setVisibleCount(18);
              }}
              aria-label="Filter by interpreter"
              className="h-8 rounded-lg border border-white/10 bg-[#141C2A] px-2.5 text-xs text-slate-200 focus:border-[#22C3E6] focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#141C2A]">
                Abasobanuzi bose
              </option>
              {narrators.map((n) => (
                <option key={n.id} value={n.id} className="bg-[#141C2A]">
                  {n.name}
                </option>
              ))}
            </select>

            <select
              value={catalogSort}
              onChange={(e) =>
                setCatalogSort(e.target.value as 'latest' | 'popular' | 'year' | 'alpha')
              }
              aria-label="Sort catalog"
              className="h-8 rounded-lg border border-white/10 bg-[#141C2A] px-2.5 text-xs text-slate-200 focus:border-[#22C3E6] focus:outline-none cursor-pointer"
            >
              <option value="latest" className="bg-[#141C2A]">
                Nshya
              </option>
              <option value="popular" className="bg-[#141C2A]">
                Izirebwa cyane
              </option>
              <option value="year" className="bg-[#141C2A]">
                Umwaka
              </option>
              <option value="alpha" className="bg-[#141C2A]">
                A–Z
              </option>
            </select>

            {(catalogScope === 'series' || catalogScope === 'all') && (
              <select
                value={seriesFilter}
                onChange={(e) => {
                  setSeriesFilter(e.target.value as 'all' | 'completed' | 'ongoing');
                  setVisibleCount(18);
                }}
                aria-label="Filter series status"
                className="h-8 rounded-lg border border-white/10 bg-[#141C2A] px-2.5 text-xs text-slate-200 focus:border-[#22C3E6] focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-[#141C2A]">
                  Series zose
                </option>
                <option value="completed" className="bg-[#141C2A]">
                  Zarangiye (Completed)
                </option>
                <option value="ongoing" className="bg-[#141C2A]">
                  Ziracyakomeza (Ongoing)
                </option>
              </select>
            )}
          </div>
        </div>

        {visibleCatalog.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#141C2A] p-10 text-center space-y-1.5">
            <p className="font-display text-base font-semibold text-white">Nta filime ibonetse</p>
            <p className="text-xs text-slate-400">Gerageza guhindura ubwoko cyangwa umusobanuzi.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 sm:gap-5">
            {visibleCatalog.map((item) => (
              <TitleCard
                key={item.id}
                title={item}
                showDataSaverBadge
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

        {hasMore && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 18)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#22C3E6]/40 bg-[#141C2A] px-6 text-xs font-semibold text-[#22C3E6] hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Reba izindi</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
