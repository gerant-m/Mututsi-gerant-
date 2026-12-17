import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AdBanner } from './components/AdBanner';
import { AccountView } from './components/AccountView';
import { AdminStudioView } from './components/AdminStudioView';
import { CategoryBrowseBar } from './components/CategoryBrowseBar';
import { CinemaShelf } from './components/CinemaShelf';
import { CommunityView } from './components/CommunityView';
import { Footer } from './components/Footer';
import { HeroBanner } from './components/HeroBanner';
import { InterpreterDetailView } from './components/InterpreterDetailView';
import { InterpretersSection } from './components/InterpretersSection';
import { Navbar, type AppView } from './components/Navbar';
import { TitleCard } from './components/TitleCard';
import { TitleDetailView } from './components/TitleDetailView';
import { useCatalogStore } from './hooks/useCatalogStore';
import type { TitleItem } from './types/cinema';
import { DEFAULT_CATEGORIES } from './utils/formatters';

export function App() {
  const {
    titles,
    narrators,
    settings,
    awards,
    redCarpetPosts,
    premieres,
    movieRequests,
    notifications,
    user,
    adminSetupRequired,
    passcodeLoginEnabled,
    loading,
    error,
    refreshAll,
    refreshCatalog,
    refreshCommunity,
    applyAuthenticatedUser,
    logout,
    toggleMyList,
    toggleWatchLater,
    recordWatchProgress,
    recordView,
    markNotificationAsRead,
  } = useCatalogStore();

  const [activeView, setActiveView] = useState<AppView>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedNarratorId, setSelectedNarratorId] = useState('all');
  const [sortBy, setSortBy] = useState<'latest' | 'popular' | 'alpha'>('latest');

  const [selectedTitle, setSelectedTitle] = useState<TitleItem | null>(null);
  const [autoPlayDetail, setAutoPlayDetail] = useState(false);
  const [inspectInterpreterId, setInspectInterpreterId] = useState<string | null>(null);
  const [vipFocused, setVipFocused] = useState(false);
  const deepLinkAppliedRef = useRef(false);

  const syncTitleQueryUrl = (title?: TitleItem | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (title) {
      url.searchParams.set('title', title.slug || title.id);
    } else {
      url.searchParams.delete('title');
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  };

  useEffect(() => {
    if (deepLinkAppliedRef.current || titles.length === 0 || typeof window === 'undefined') return;
    const key = new URLSearchParams(window.location.search).get('title')?.trim();
    if (!key) {
      deepLinkAppliedRef.current = true;
      return;
    }
    const found = titles.find((t) => t.id === key || t.slug === key);
    if (found) {
      setSelectedTitle(found);
      setAutoPlayDetail(false);
    }
    deepLinkAppliedRef.current = true;
  }, [titles]);

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    setSelectedTitle(null);
    setInspectInterpreterId(null);
    setVipFocused(false);
    syncTitleQueryUrl(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenVip = () => {
    setActiveView('account');
    setSelectedTitle(null);
    setInspectInterpreterId(null);
    setVipFocused(true);
    syncTitleQueryUrl(null);
    window.setTimeout(() => {
      const el = document.getElementById('vip-upgrade');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  };

  const handleOpenTitle = (title: TitleItem, playImmediately = false) => {
    setSelectedTitle(title);
    setAutoPlayDetail(playImmediately);
    syncTitleQueryUrl(title);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleMyList = async (titleId: string) => {
    const ok = await toggleMyList(titleId);
    if (!ok) {
      handleNavigate('account');
    }
  };

  const handleToggleWatchLater = async (titleId: string) => {
    const ok = await toggleWatchLater(titleId);
    if (!ok) {
      handleNavigate('account');
    }
  };

  const progressMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!user) return map;
    for (const h of user.watchHistory || []) {
      if (h.durationSeconds && h.durationSeconds > 0) {
        map.set(h.titleId, Math.round((h.progressSeconds / h.durationSeconds) * 100));
      }
    }
    return map;
  }, [user]);

  const continueWatchingTitles = useMemo(() => {
    const history = user?.watchHistory || [];
    if (!user || history.length === 0) return [];
    const seen = new Set<string>();
    const list: TitleItem[] = [];
    for (const item of history) {
      if (seen.has(item.titleId)) continue;
      const found = titles.find((t) => t.id === item.titleId);
      if (found) {
        seen.add(item.titleId);
        list.push(found);
      }
    }
    return list;
  }, [user, titles]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = titles.filter((item) => {
      if (activeView === 'movies' && item.type !== 'movie') return false;
      if (activeView === 'series' && item.type !== 'series') return false;
      const genres = Array.isArray(item.genres) ? item.genres : [];
      if (
        selectedCategory !== 'All' &&
        !genres.some((g) => g.toLowerCase() === selectedCategory.toLowerCase())
      ) {
        return false;
      }
      if (selectedNarratorId !== 'all' && item.narratorId !== selectedNarratorId) {
        return false;
      }
      if (q) {
        const narName = (narrators.find((n) => n.id === item.narratorId)?.name || '').toLowerCase();
        const matchesTitle = (item.title || '').toLowerCase().includes(q);
        const matchesNar = narName.includes(q);
        const matchesGenre = genres.some((g) => g.toLowerCase().includes(q));
        if (!matchesTitle && !matchesNar && !matchesGenre) return false;
      }
      return true;
    });

    if (sortBy === 'popular') {
      return [...list].sort((a, b) => (b.views || 0) - (a.views || 0));
    }
    if (sortBy === 'alpha') {
      return [...list].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return [...list].sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
  }, [titles, narrators, activeView, selectedCategory, selectedNarratorId, searchQuery, sortBy]);

  const isFiltering =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'All' ||
    selectedNarratorId !== 'all';

  const featuredTitles = useMemo(
    () => titles.filter((t) => t.isSpotlight || t.isTrending).slice(0, 6),
    [titles]
  );

  const trendingTitles = useMemo(
    () => titles.filter((t) => t.isTrending || (t.views || 0) > 0).sort((a, b) => (b.views || 0) - (a.views || 0)),
    [titles]
  );

  const latestTitles = useMemo(
    () => [...titles].sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || '')),
    [titles]
  );

  const popularMovies = useMemo(
    () => titles.filter((t) => t.type === 'movie').sort((a, b) => (b.views || 0) - (a.views || 0)),
    [titles]
  );

  const top10Movies = useMemo(
    () =>
      titles
        .filter((t) => t.type === 'movie')
        .sort((a, b) => (b.views || 0) - (a.views || 0) || Number(Boolean(b.isTrending)) - Number(Boolean(a.isTrending)))
        .slice(0, 10),
    [titles]
  );

  const popularSeries = useMemo(
    () => titles.filter((t) => t.type === 'series').sort((a, b) => (b.views || 0) - (a.views || 0)),
    [titles]
  );

  const inspectedInterpreter = inspectInterpreterId
    ? narrators.find((n) => n.id === inspectInterpreterId) || null
    : null;

  const myListIds = Array.isArray(user?.myList) ? user.myList : [];

  return (
      <div className="min-h-screen bg-[#080808] text-zinc-100 flex flex-col">
        <Navbar
          activeView={activeView}
          onNavigate={handleNavigate}
          onOpenVip={handleOpenVip}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (selectedTitle) setSelectedTitle(null);
            if (inspectInterpreterId) setInspectInterpreterId(null);
          }}
          user={user}
          notifications={notifications}
          onMarkNotificationRead={(id) => void markNotificationAsRead(id)}
          onSelectNotificationTitle={(id) => {
            const found = titles.find((t) => t.id === id);
            if (found) handleOpenTitle(found, false);
          }}
        />

        <main className="flex-1">
          {loading ? (
            <div className="flex min-h-[70vh] items-center justify-center pt-20">
              <div className="space-y-3 text-center">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#E50914] border-t-transparent" />
                <p className="text-xs tracking-wider text-zinc-400 uppercase">Loading KEGAFILMS</p>
              </div>
            </div>
          ) : error ? (
            <div className="mx-auto max-w-xl px-4 pt-32 pb-20 text-center space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Unable to Load Catalog</h1>
              <p className="text-sm text-zinc-400">{error}</p>
              <button
                type="button"
                onClick={() => void refreshAll()}
                className="h-10 rounded-lg bg-[#E50914] px-5 text-sm font-semibold text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : selectedTitle ? (
            <TitleDetailView
              title={selectedTitle}
              allTitles={titles}
              narrators={narrators}
              user={user}
              autoPlay={autoPlayDetail}
              onClose={() => {
                setSelectedTitle(null);
                syncTitleQueryUrl(null);
              }}
              onSelectTitle={(t) => handleOpenTitle(t, false)}
              onSelectInterpreter={(id) => {
                setSelectedTitle(null);
                syncTitleQueryUrl(null);
                setInspectInterpreterId(id);
              }}
              onToggleMyList={(id) => void handleToggleMyList(id)}
              onToggleWatchLater={(id) => void handleToggleWatchLater(id)}
              onRecordView={(id) => void recordView(id)}
              onRecordProgress={(id, sec, dur, epId) => void recordWatchProgress(id, sec, dur, epId)}
              onOpenVipUpgrade={handleOpenVip}
            />
          ) : inspectedInterpreter ? (
            <InterpreterDetailView
              narrator={inspectedInterpreter}
              titles={titles}
              myList={myListIds}
              onBack={() => setInspectInterpreterId(null)}
              onSelectTitle={(t) => handleOpenTitle(t, false)}
              onPlayTitle={(t) => handleOpenTitle(t, true)}
              onToggleMyList={(id) => void handleToggleMyList(id)}
            />
          ) : activeView === 'admin' && user?.role === 'admin' ? (
            <AdminStudioView
              onBackToSite={() => handleNavigate('home')}
              onCatalogMutated={refreshCatalog}
            />
          ) : activeView === 'account' ? (
            <AccountView
              user={user}
              adminSetupRequired={adminSetupRequired}
              passcodeLoginEnabled={passcodeLoginEnabled}
              settings={settings}
              titles={titles}
              narrators={narrators}
              onAuthenticated={applyAuthenticatedUser}
              onLogout={logout}
              onOpenAdminStudio={() => handleNavigate('admin')}
              onSelectTitle={(t) => handleOpenTitle(t, false)}
              onPlayTitle={(t) => handleOpenTitle(t, true)}
              onToggleMyList={(id) => void handleToggleMyList(id)}
              vipFocused={vipFocused}
            />
          ) : activeView === 'community' ? (
            <CommunityView
              user={user}
              awards={awards}
              premieres={premieres}
              redCarpetPosts={redCarpetPosts}
              movieRequests={movieRequests}
              onRefreshCommunity={refreshCommunity}
              onOpenAccount={() => handleNavigate('account')}
            />
          ) : activeView === 'interpreters' ? (
            <div className="pt-20 pb-12">
              <InterpretersSection
                narrators={narrators}
                titles={titles}
                onSelectInterpreter={(id) => setInspectInterpreterId(id)}
              />
            </div>
          ) : activeView === 'movies' || activeView === 'series' ? (
            <div className="pt-20 pb-12">
              <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-4">
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                  {activeView === 'movies' ? 'Movies in Kinyarwanda' : 'Multi-Season TV Series'}
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Browse real titles stored in KEGAFILMS by genre, interpreter, or release date.
                </p>
              </div>

              <CategoryBrowseBar
                titles={titles}
                narrators={narrators}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                selectedNarratorId={selectedNarratorId}
                onSelectNarratorId={setSelectedNarratorId}
                sortBy={sortBy}
                onSortChange={setSortBy}
                showVisualCards
              />

              <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 py-4">
                {filteredCatalog.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-12 text-center space-y-2">
                    <p className="font-display text-lg font-bold text-white">No matching titles found</p>
                    <p className="text-sm text-zinc-400">
                      Try clearing a category filter or add new {activeView} in Admin Studio.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {filteredCatalog.map((item) => (
                      <TitleCard
                        key={item.id}
                        title={item}
                        narrator={narrators.find((n) => n.id === item.narratorId)}
                        inMyList={myListIds.includes(item.id)}
                        onSelect={(t) => handleOpenTitle(t, false)}
                        onPlay={(t) => handleOpenTitle(t, true)}
                        onToggleMyList={(id) => void handleToggleMyList(id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* HOME VIEW */
            <>
              <HeroBanner
                featuredTitles={featuredTitles}
                allTitles={titles}
                narrators={narrators}
                myList={myListIds}
                onPlayTitle={(t) => handleOpenTitle(t, true)}
                onInspectTitle={(t) => handleOpenTitle(t, false)}
                onToggleMyList={(id) => void handleToggleMyList(id)}
                onSelectInterpreter={(id) => setInspectInterpreterId(id)}
              />

              <CategoryBrowseBar
                titles={titles}
                narrators={narrators}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                selectedNarratorId={selectedNarratorId}
                onSelectNarratorId={setSelectedNarratorId}
                sortBy={sortBy}
                onSortChange={setSortBy}
                showVisualCards
              />

              {isFiltering ? (
                <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 py-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-bold text-white">
                      Filtered Results ({filteredCatalog.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('All');
                        setSelectedNarratorId('all');
                      }}
                      className="text-xs font-semibold text-[#E50914] hover:underline cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  </div>
                  {filteredCatalog.length === 0 ? (
                    <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-10 text-center text-sm text-zinc-400">
                      No published movies or series match your filter criteria.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {filteredCatalog.map((item) => (
                        <TitleCard
                          key={item.id}
                          title={item}
                          narrator={narrators.find((n) => n.id === item.narratorId)}
                          inMyList={myListIds.includes(item.id)}
                          onSelect={(t) => handleOpenTitle(t, false)}
                          onPlay={(t) => handleOpenTitle(t, true)}
                          onToggleMyList={(id) => void handleToggleMyList(id)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ) : (
                <>
                  {continueWatchingTitles.length > 0 && (
                    <CinemaShelf
                      title="Continue Watching"
                      items={continueWatchingTitles}
                      narrators={narrators}
                      myList={myListIds}
                      progressMap={progressMap}
                      onSelectTitle={(t) => handleOpenTitle(t, false)}
                      onPlayTitle={(t) => handleOpenTitle(t, true)}
                      onToggleMyList={(id) => void handleToggleMyList(id)}
                    />
                  )}

                  <CinemaShelf
                    title="Trending Movies"
                    subtitle="Most talked-about Agasobanuye releases this week"
                    items={trendingTitles}
                    narrators={narrators}
                    myList={myListIds}
                    onSelectTitle={(t) => handleOpenTitle(t, false)}
                    onPlayTitle={(t) => handleOpenTitle(t, true)}
                    onToggleMyList={(id) => void handleToggleMyList(id)}
                    onViewAll={() => handleNavigate('movies')}
                  />

                  <CinemaShelf
                    title="Latest Movies"
                    subtitle="Fresh Kinyarwanda translations added to KEGAFILMS"
                    items={latestTitles}
                    narrators={narrators}
                    myList={myListIds}
                    onSelectTitle={(t) => handleOpenTitle(t, false)}
                    onPlayTitle={(t) => handleOpenTitle(t, true)}
                    onToggleMyList={(id) => void handleToggleMyList(id)}
                    onViewAll={() => handleNavigate('movies')}
                  />

                  <AdBanner settings={settings} />

                  <CinemaShelf
                    title="Top 10 Movies on KEGAFILMS"
                    subtitle="Ranked by real viewer streams across the platform"
                    items={top10Movies}
                    narrators={narrators}
                    ranked
                    myList={myListIds}
                    onSelectTitle={(t) => handleOpenTitle(t, false)}
                    onPlayTitle={(t) => handleOpenTitle(t, true)}
                    onToggleMyList={(id) => void handleToggleMyList(id)}
                  />

                  <CinemaShelf
                    title="Popular Movies"
                    items={popularMovies}
                    narrators={narrators}
                    myList={myListIds}
                    onSelectTitle={(t) => handleOpenTitle(t, false)}
                    onPlayTitle={(t) => handleOpenTitle(t, true)}
                    onToggleMyList={(id) => void handleToggleMyList(id)}
                    onViewAll={() => handleNavigate('movies')}
                  />

                  <CinemaShelf
                    title="Popular Series"
                    subtitle="Multi-season Kinyarwanda series with episode guides"
                    items={popularSeries}
                    narrators={narrators}
                    myList={myListIds}
                    onSelectTitle={(t) => handleOpenTitle(t, false)}
                    onPlayTitle={(t) => handleOpenTitle(t, true)}
                    onToggleMyList={(id) => void handleToggleMyList(id)}
                    onViewAll={() => handleNavigate('series')}
                  />

                  <InterpretersSection
                    narrators={narrators}
                    titles={titles}
                    onSelectInterpreter={(id) => setInspectInterpreterId(id)}
                    compact
                  />
                </>
              )}
            </>
          )}
        </main>

        <Footer
          settings={settings}
          categories={[...DEFAULT_CATEGORIES]}
          onSelectCategory={(cat) => {
            setSelectedCategory(cat);
            handleNavigate('movies');
          }}
          onNavigate={handleNavigate}
        />
      </div>
  );
}

export default App;
