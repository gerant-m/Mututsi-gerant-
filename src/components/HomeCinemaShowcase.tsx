import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Narrator, SiteSettings, TitleItem } from '../types/cinema';
import { DEFAULT_CATEGORIES } from '../utils/formatters';
import { resolvePosterImageSrc } from '../utils/videoUrl';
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
}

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
}) => {
  const trendsRailRef = useRef<HTMLDivElement>(null);
  const topTenRailRef = useRef<HTMLDivElement>(null);

  const [trendsTab, setTrendsTab] = useState<'popular' | 'premieres' | 'recent'>('popular');
  const [catalogScope, setCatalogScope] = useState<'all' | 'movie' | 'series'>('all');
  const [seriesFilter, setSeriesFilter] = useState<'all' | 'completed' | 'ongoing'>('all');
  const [catalogGenre, setCatalogGenre] = useState<string>('All');
  const [catalogSort, setCatalogSort] = useState<'latest' | 'popular' | 'year' | 'alpha'>('latest');
  const [catalogNarratorId, setCatalogNarratorId] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(18);
  const [failedAvatarIds, setFailedAvatarIds] = useState<Record<string, boolean>>({});

  const genreOptions = useMemo(() => {
    const merged = Array.from(
      new Set([
        ...DEFAULT_CATEGORIES,
        ...titles.flatMap((t) => (Array.isArray(t.genres) ? t.genres : [])),
      ])
    );
    return merged;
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

  const trendsItems = useMemo(() => {
    const list = [...titles];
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
  }, [titles, trendsTab]);

  const catalogItems = useMemo(() => {
    const list = titles.filter((item) => {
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
  }, [titles, catalogScope, seriesFilter, catalogGenre, catalogSort, catalogNarratorId]);

  const visibleCatalog = catalogItems.slice(0, visibleCount);
  const hasMore = catalogItems.length > visibleCount;

  const scrollRail = (ref: React.RefObject<HTMLDivElement | null>, dir: 'left' | 'right') => {
    const el = ref.current;
    if (!el) return;
    const offset = Math.max(260, el.clientWidth * 0.78);
    el.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
  };

  return (
    <div className="space-y-12 sm:space-y-14 pb-10 pt-4">
      {/* 1. Continue Watching (only when user has watch history) */}
      {continueWatchingTitles.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
          <h2 className="mb-4 font-display text-lg sm:text-xl font-bold tracking-tight text-white">
            Komeza Kureba
          </h2>
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-1 snap-x">
            {continueWatchingTitles.map((item) => (
              <div key={item.id} className="w-[148px] sm:w-[178px] shrink-0 snap-start">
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

      {/* 2. Top 10 mu Rwanda — Signature Outlined Numerals */}
      {topTenTitles.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
          <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-white/[0.06] pb-3">
            <h2 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white">
              Top 10 mu Rwanda
            </h2>
            <span className="text-[11px] sm:text-xs text-zinc-500">Izirebwa cyane</span>
          </div>

          <div className="relative group/top10">
            <button
              type="button"
              onClick={() => scrollRail(topTenRailRef, 'left')}
              aria-label="Scroll Top 10 left"
              className="hidden md:flex absolute -left-3 top-[39%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/75 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/top10:opacity-100 hover:bg-[#E50914] cursor-pointer"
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
              className="hidden md:flex absolute -right-3 top-[39%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/75 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/top10:opacity-100 hover:bg-[#E50914] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* 3. Izikunzwe & Nshya — Clean Single Underline Tab Row */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-3">
          <h2 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white">
            Izikunzwe & Nshya
          </h2>

          <div className="flex items-center gap-6 text-xs sm:text-sm">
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
                  className={`relative pb-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'text-[#DFB76C]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[13px] h-[2px] rounded-full bg-[#DFB76C]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative group/rail">
          <button
            type="button"
            onClick={() => scrollRail(trendsRailRef, 'left')}
            aria-label="Scroll left"
            className="hidden md:flex absolute -left-3 top-[39%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/75 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#E50914] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div
            ref={trendsRailRef}
            className="no-scrollbar flex gap-4 overflow-x-auto pb-1 snap-x"
          >
            {trendsItems.map((item) => (
              <div
                key={item.id}
                className="w-[144px] sm:w-[172px] lg:w-[192px] shrink-0 snap-start"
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
            onClick={() => scrollRail(trendsRailRef, 'right')}
            aria-label="Scroll right"
            className="hidden md:flex absolute -right-3 top-[39%] z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/75 text-white opacity-0 backdrop-blur-md transition-opacity group-hover/rail:opacity-100 hover:bg-[#E50914] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* 4. Abasobanuzi — Minimal Circular Portrait Strip (Zero Pill Clutter) */}
      {narrators.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
          <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-white/[0.06] pb-3">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              Abasobanuzi
            </h2>
            <span className="text-[11px] sm:text-xs text-zinc-500">Kanda urebe filime ze</span>
          </div>

          <div className="no-scrollbar flex items-start gap-5 sm:gap-7 overflow-x-auto pb-1">
            {narrators.map((nar) => {
              const avatar = resolvePosterImageSrc(nar.avatarUrl);
              const titleCount = titles.filter((t) => t.narratorId === nar.id).length;
              return (
                <button
                  key={nar.id}
                  type="button"
                  onClick={() => onSelectInterpreter(nar.id)}
                  className="group flex w-16 sm:w-20 shrink-0 flex-col items-center gap-2 text-center cursor-pointer"
                >
                  <div className="h-14 w-14 sm:h-16 sm:w-16 overflow-hidden rounded-full bg-[#131318] ring-1 ring-white/10 transition-all group-hover:ring-2 group-hover:ring-[#DFB76C]">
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
                        className="flex h-full w-full items-center justify-center font-display text-sm font-bold text-white"
                        style={{ backgroundColor: nar.accentColor || '#1C1C22' }}
                      >
                        {(nar.name || 'KA').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="w-full min-w-0">
                    <p className="text-xs font-medium text-zinc-200 group-hover:text-[#DFB76C] transition-colors truncate">
                      {nar.name}
                    </p>
                    <p className="text-[10px] text-zinc-500 tabular-nums">
                      {titleCount} {titleCount === 1 ? 'film' : 'films'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Explore Full Catalog — Clean Single Toolbar + 6-Column Grid */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-3">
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
                    active ? 'text-white' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[13px] h-[2px] rounded-full bg-[#E50914]" />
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
              className="h-8 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-2.5 text-xs text-zinc-300 focus:border-[#DFB76C] focus:outline-none cursor-pointer"
            >
              {genreOptions.map((cat) => (
                <option key={cat} value={cat} className="bg-[#0E0E12]">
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
              className="h-8 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-2.5 text-xs text-zinc-300 focus:border-[#DFB76C] focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#0E0E12]">
                Abasobanuzi bose
              </option>
              {narrators.map((n) => (
                <option key={n.id} value={n.id} className="bg-[#0E0E12]">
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
              className="h-8 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-2.5 text-xs text-zinc-300 focus:border-[#DFB76C] focus:outline-none cursor-pointer"
            >
              <option value="latest" className="bg-[#0E0E12]">
                Nshya
              </option>
              <option value="popular" className="bg-[#0E0E12]">
                Izirebwa cyane
              </option>
              <option value="year" className="bg-[#0E0E12]">
                Umwaka
              </option>
              <option value="alpha" className="bg-[#0E0E12]">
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
                className="h-8 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-2.5 text-xs text-zinc-300 focus:border-[#DFB76C] focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-[#0E0E12]">
                  Series zose
                </option>
                <option value="completed" className="bg-[#0E0E12]">
                  Zarangiye (Completed)
                </option>
                <option value="ongoing" className="bg-[#0E0E12]">
                  Ziracyakomeza (Ongoing)
                </option>
              </select>
            )}
          </div>
        </div>

        {visibleCatalog.length === 0 ? (
          <div className="rounded-xl border border-white/[0.06] bg-[#0E0E12] p-10 text-center space-y-1.5">
            <p className="font-display text-base font-semibold text-white">Nta filime ibonetse</p>
            <p className="text-xs text-zinc-500">Gerageza guhindura ubwoko cyangwa umusobanuzi.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 sm:gap-5">
            {visibleCatalog.map((item) => (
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

        {hasMore && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 18)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-[#0E0E12] px-6 text-xs font-semibold text-zinc-200 hover:border-[#DFB76C]/60 hover:text-white transition-colors cursor-pointer"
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
