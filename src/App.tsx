import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AdBanner } from './components/AdBanner';
import { AccountView } from './components/AccountView';
import { AdminStudioView } from './components/AdminStudioView';
import { AppInstallPrompt } from './components/AppInstallPrompt';
import { CategoryBrowseBar } from './components/CategoryBrowseBar';
import { ComingSoonRail } from './components/ComingSoonRail';
import { Footer } from './components/Footer';
import { GlobalUploadDock } from './components/GlobalUploadDock';
import { HomeCinemaShowcase } from './components/HomeCinemaShowcase';
import { BuyMeCoffeeView } from './components/BuyMeCoffeeView';
import { CommunityView } from './components/CommunityView';
import { InterpreterDetailView } from './components/InterpreterDetailView';
import { InterpretersSection } from './components/InterpretersSection';
import { Navbar, type AppView } from './components/Navbar';
import { NewReleaseBanner } from './components/NewReleaseBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PolicyInfoView, type PolicySection } from './components/PolicyInfoView';
import { TitleCard } from './components/TitleCard';
import { TitleDetailView } from './components/TitleDetailView';
import { WhatsAppChannelBar } from './components/WhatsAppChannelBar';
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
    narratorVotes,
    notifications,
    user,
    watchHistory,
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
  const [initialEpisodeId, setInitialEpisodeId] = useState<string | null>(null);
  const [inspectInterpreterId, setInspectInterpreterId] = useState<string | null>(null);
  const [vipFocused, setVipFocused] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeTick, setRouteTick] = useState(0);
  const routeTimerRef = useRef<number | null>(null);
  const deepLinkAppliedRef = useRef(false);
  const titlesRef = useRef<TitleItem[]>(titles);
  useEffect(() => {
    titlesRef.current = titles;
  }, [titles]);

  const buildTitlePath = (
    title?: TitleItem | null,
    watchMode = false,
    episodeId?: string | null
  ): string => {
    if (!title) return '/';
    const slug = encodeURIComponent(title.slug || title.id);
    if (watchMode) {
      const qs = episodeId ? `?ep=${encodeURIComponent(episodeId)}` : '';
      return `/watch/${slug}${qs}`;
    }
    return `/movie/${slug}`;
  };

  const viewToPath = (view: AppView): string => {
    if (view === 'home') return '/';
    if (view === 'movies') return '/movies';
    if (view === 'series') return '/series';
    if (view === 'interpreters') return '/interpreters';
    if (view === 'community') return '/community';
    if (view === 'coffee') return '/coffee';
    if (view === 'account') return '/account';
    if (view === 'admin') return '/admin';
    if (view === 'about') return '/about';
    if (view === 'privacy') return '/privacy';
    if (view === 'terms') return '/terms';
    return '/';
  };

  const pushRouteUrl = (nextUrl: string, replace = false) => {
    if (typeof window === 'undefined') return;
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === nextUrl) return;
    if (replace) {
      window.history.replaceState({}, '', nextUrl);
    } else {
      window.history.pushState({}, '', nextUrl);
    }
  };

  const syncTitleQueryUrl = (
    title?: TitleItem | null,
    watchMode = false,
    episodeId?: string | null,
    replace = false
  ) => {
    pushRouteUrl(buildTitlePath(title, watchMode, episodeId), replace);
  };

  const runWithRouteLoader = (applyState: () => void, durationMs = 260) => {
    if (routeTimerRef.current) {
      window.clearTimeout(routeTimerRef.current);
      routeTimerRef.current = null;
    }
    setRouteTick((t) => t + 1);
    setRouteLoading(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
    routeTimerRef.current = window.setTimeout(() => {
      applyState();
      setRouteLoading(false);
      routeTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (routeTimerRef.current) {
        window.clearTimeout(routeTimerRef.current);
      }
    };
  }, []);

  const applyLocationToState = (catalogTitles: TitleItem[]) => {
    if (typeof window === 'undefined') return;
    const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
    const params = new URLSearchParams(window.location.search);

    const page = params.get('page')?.trim();
    if (page === 'about' || page === 'privacy' || page === 'terms') {
      setActiveView(page);
      setSelectedTitle(null);
      setInspectInterpreterId(null);
      return;
    }
    if (pathname === '/about' || pathname === '/privacy' || pathname === '/terms') {
      setActiveView(pathname.slice(1) as AppView);
      setSelectedTitle(null);
      setInspectInterpreterId(null);
      return;
    }
    if (pathname === '/admin' || pathname === '/dashboard' || params.get('admin') === '1') {
      setActiveView('account');
      setSelectedTitle(null);
      setInspectInterpreterId(null);
      return;
    }
    if (pathname === '/vip') {
      setActiveView('account');
      setVipFocused(true);
      setSelectedTitle(null);
      setInspectInterpreterId(null);
      return;
    }
    if (pathname === '/coffee' || pathname === '/support') {
      setActiveView('coffee');
      setSelectedTitle(null);
      setInspectInterpreterId(null);
      setVipFocused(false);
      return;
    }
    if (
      pathname === '/movies' ||
      pathname === '/series' ||
      pathname === '/interpreters' ||
      pathname === '/community' ||
      pathname === '/account'
    ) {
      setActiveView(pathname.slice(1) as AppView);
      setSelectedTitle(null);
      setInspectInterpreterId(null);
      setVipFocused(false);
      return;
    }
    if (pathname.startsWith('/interpreters/')) {
      let id = pathname.slice('/interpreters/'.length);
      try {
        id = decodeURIComponent(id);
      } catch {
        // keep raw segment on malformed URI escape
      }
      setActiveView('interpreters');
      setSelectedTitle(null);
      setInspectInterpreterId(id || null);
      return;
    }
    if (pathname.startsWith('/watch/') || pathname.startsWith('/movie/')) {
      const isWatch = pathname.startsWith('/watch/');
      let rawKey = pathname.slice(isWatch ? '/watch/'.length : '/movie/'.length);
      try {
        rawKey = decodeURIComponent(rawKey);
      } catch {
        // keep raw segment on malformed URI escape
      }
      const key = rawKey.trim().toLowerCase();
      const found = catalogTitles.find(
        (t) =>
          (t.slug || '').toLowerCase() === key ||
          (t.id || '').toLowerCase() === key
      );
      if (found) {
        setSelectedTitle(found);
        setAutoPlayDetail(isWatch);
        setInitialEpisodeId(params.get('ep')?.trim() || null);
        setInspectInterpreterId(null);
      }
      return;
    }
    const legacyKey = params.get('title')?.trim();
    if (legacyKey && catalogTitles.length > 0) {
      const found = catalogTitles.find((t) => t.id === legacyKey || t.slug === legacyKey);
      if (found) {
        setSelectedTitle(found);
        setAutoPlayDetail(params.get('watch') === '1');
        setInitialEpisodeId(params.get('ep')?.trim() || null);
        setInspectInterpreterId(null);
        return;
      }
    }
    setActiveView('home');
    setSelectedTitle(null);
    setAutoPlayDetail(false);
    setInitialEpisodeId(null);
    setInspectInterpreterId(null);
    setVipFocused(false);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    applyLocationToState(titlesRef.current);
    const onPopState = () => {
      runWithRouteLoader(() => applyLocationToState(titlesRef.current), 180);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (deepLinkAppliedRef.current || titles.length === 0 || typeof window === 'undefined') return;
    applyLocationToState(titles);
    deepLinkAppliedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titles]);

  const inspectedInterpreter = inspectInterpreterId
    ? narrators.find((n) => n.id === inspectInterpreterId) || null
    : null;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (selectedTitle) {
      document.title = `${selectedTitle.title} (${selectedTitle.year}) — KEGAFILMS.NET`;
    } else if (inspectedInterpreter) {
      document.title = `${inspectedInterpreter.name} · Interpreters — KEGAFILMS.NET`;
    } else if (activeView === 'about') {
      document.title = 'About Us — KEGAFILMS.NET';
    } else if (activeView === 'privacy') {
      document.title = 'Privacy Policy — KEGAFILMS.NET';
    } else if (activeView === 'terms') {
      document.title = 'Terms & Conditions — KEGAFILMS.NET';
    } else {
      document.title = settings?.seoDefaultTitle || 'KEGAFILMS — Movies & Series Streaming';
    }
  }, [selectedTitle, inspectedInterpreter, activeView, settings?.seoDefaultTitle]);

  const handleNavigate = (view: AppView) => {
    pushRouteUrl(viewToPath(view));
    runWithRouteLoader(() => {
      setActiveView(view);
      setSelectedTitle(null);
      setAutoPlayDetail(false);
      setInitialEpisodeId(null);
      setInspectInterpreterId(null);
      setVipFocused(false);
    });
  };

  const handleOpenVip = () => {
    pushRouteUrl('/vip');
    runWithRouteLoader(() => {
      setActiveView('account');
      setSelectedTitle(null);
      setAutoPlayDetail(false);
      setInitialEpisodeId(null);
      setInspectInterpreterId(null);
      setVipFocused(true);
      window.setTimeout(() => {
        const el = document.getElementById('vip-upgrade');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    });
  };

  const handleOpenInterpreter = (narratorId: string) => {
    pushRouteUrl(`/interpreters/${encodeURIComponent(narratorId)}`);
    runWithRouteLoader(() => {
      setSelectedTitle(null);
      setAutoPlayDetail(false);
      setInitialEpisodeId(null);
      setActiveView('interpreters');
      setInspectInterpreterId(narratorId);
    });
  };

  const handleOpenTitle = (title: TitleItem, playImmediately = false, episodeId?: string | null) => {
    syncTitleQueryUrl(title, playImmediately, episodeId || null);
    runWithRouteLoader(() => {
      setSelectedTitle(title);
      setAutoPlayDetail(playImmediately);
      setInitialEpisodeId(episodeId || null);
    });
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
    for (const h of watchHistory || []) {
      if (h.durationSeconds && h.durationSeconds > 0) {
        map.set(h.titleId, Math.round((h.progressSeconds / h.durationSeconds) * 100));
      }
    }
    return map;
  }, [watchHistory]);

  const continueWatchingTitles = useMemo(() => {
    if (!watchHistory || watchHistory.length === 0) return [];
    const seen = new Set<string>();
    const list: TitleItem[] = [];
    for (const item of watchHistory) {
      if (seen.has(item.titleId)) continue;
      const found = titles.find((t) => t.id === item.titleId);
      if (found) {
        seen.add(item.titleId);
        list.push(found);
      }
    }
    return list;
  }, [watchHistory, titles]);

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
        const statusText =
          item.type === 'series'
            ? item.seriesStatus === 'completed'
              ? 'completed yarangiye irangiye finished'
              : item.seriesStatus === 'ongoing'
                ? 'ongoing iracyakomeza ikomeza'
                : ''
            : '';
        const haystack = `${item.title || ''} ${item.type} ${item.year} ${narName} ${genres.join(' ')} ${statusText}`.toLowerCase();
        const tokens = q
          .split(/\s+/)
          .filter((tok) => tok && !['ya', 'za', 'by', 'mu', 'na', 'wa', 'iri', 'seri', 'series', 'filime', 'film', 'movie'].includes(tok));
        const effectiveTokens = tokens.length > 0 ? tokens : [q];
        const matchesAll = effectiveTokens.every((tok) => haystack.includes(tok));
        if (!matchesAll) return false;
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

  const myListIds = Array.isArray(user?.myList) ? user.myList : [];

  return (
      <div className="min-h-screen bg-[#0D131D] text-slate-100 flex flex-col">
        {routeLoading && (
          <div
            key={routeTick}
            className="kega-route-progress fixed top-0 inset-x-0 z-[70] h-[3px] pointer-events-none"
            aria-hidden="true"
          />
        )}
        <Navbar
          activeView={activeView}
          onNavigate={handleNavigate}
          onSelectCategory={(cat) => {
            setSelectedCategory(cat);
            handleNavigate('movies');
          }}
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
          isDetailPage={Boolean(selectedTitle || inspectedInterpreter)}
          onBackFromDetail={() => {
            if (selectedTitle && autoPlayDetail) {
              syncTitleQueryUrl(selectedTitle, false, initialEpisodeId);
              setAutoPlayDetail(false);
            } else if (selectedTitle) {
              handleNavigate('home');
            } else if (inspectedInterpreter) {
              handleNavigate('interpreters');
            }
          }}
        />

        <main className="flex-1">
          {routeLoading ? (
            <div className="min-h-[75vh] bg-[#0D131D] pt-20" aria-busy="true" aria-label="Loading page">
              <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 py-8 space-y-6">
                <div className="flex items-center gap-3">
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#22C3E6] border-t-transparent" />
                  <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">
                    Loading...
                  </span>
                </div>
                <div className="h-52 sm:h-64 w-full rounded-2xl kega-shimmer" />
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="aspect-[2/3] w-full rounded-xl kega-shimmer" />
                      <div className="h-3 w-3/4 rounded kega-shimmer" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : loading && titles.length === 0 ? (
            <div className="min-h-[75vh] bg-[#0D131D] pt-20 pb-12" aria-busy="true" aria-label="Loading catalog">
              <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 space-y-7">
                <div className="space-y-3">
                  <div className="h-6 w-48 rounded-md kega-shimmer" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="aspect-[16/10] w-full rounded-lg kega-shimmer" />
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="h-14 w-full rounded-xl kega-shimmer" />
                  <div className="h-14 w-full rounded-xl kega-shimmer" />
                </div>
                <div className="flex items-center gap-5 sm:gap-8 overflow-hidden">
                  {Array.from({ length: 7 }).map((_, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-2 shrink-0">
                      <div className="h-[68px] w-[68px] sm:h-[102px] sm:w-[102px] rounded-full kega-shimmer" />
                      <div className="h-3 w-14 rounded kega-shimmer" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : error && titles.length === 0 ? (
            <div className="mx-auto max-w-xl px-4 pt-32 pb-20 text-center space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Unable to Load Catalog</h1>
              <p className="text-sm text-slate-400">{error}</p>
              <button
                type="button"
                onClick={() => void refreshAll()}
                className="h-10 rounded-lg bg-[#22C3E6] px-5 text-sm font-bold text-[#090E16] cursor-pointer"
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
              settings={settings}
              watchHistory={watchHistory}
              watchMode={autoPlayDetail}
              initialEpisodeId={initialEpisodeId}
              onWatchModeChange={(watch, episodeId) => {
                syncTitleQueryUrl(selectedTitle, watch, episodeId || null);
                runWithRouteLoader(() => {
                  setAutoPlayDetail(watch);
                  setInitialEpisodeId(episodeId || null);
                }, 220);
              }}
              onClose={() => {
                handleNavigate('home');
              }}
              onSelectTitle={(t) => handleOpenTitle(t, false)}
              onPlayTitle={(t) => handleOpenTitle(t, true)}
              onSelectInterpreter={(id) => handleOpenInterpreter(id)}
              onToggleMyList={(id) => void handleToggleMyList(id)}
              onToggleWatchLater={(id) => void handleToggleWatchLater(id)}
              onRecordView={recordView}
              onRecordProgress={recordWatchProgress}
              onOpenVipUpgrade={handleOpenVip}
              onOpenAccount={() => handleNavigate('account')}
              onOpenSupport={() => handleNavigate('coffee')}
            />
          ) : inspectedInterpreter ? (
            <InterpreterDetailView
              narrator={inspectedInterpreter}
              titles={titles}
              myList={myListIds}
              user={user}
              onBack={() => handleNavigate('interpreters')}
              onSelectTitle={(t) => handleOpenTitle(t, false)}
              onPlayTitle={(t) => handleOpenTitle(t, true)}
              onToggleMyList={(id) => void handleToggleMyList(id)}
            />
          ) : activeView === 'admin' && user?.role === 'admin' ? (
            <AdminStudioView
              onBackToSite={() => handleNavigate('home')}
              onCatalogMutated={refreshCatalog}
            />
          ) : activeView === 'about' || activeView === 'privacy' || activeView === 'terms' ? (
            <PolicyInfoView
              section={activeView as PolicySection}
              settings={settings}
              onSelectSection={(sec) => handleNavigate(sec)}
              onBack={() => handleNavigate('home')}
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
              onBack={() => handleNavigate('home')}
              vipFocused={vipFocused}
            />
          ) : activeView === 'coffee' ? (
            <div className="pt-16">
              <BuyMeCoffeeView
                settings={settings}
                onBack={() => handleNavigate('home')}
              />
            </div>
          ) : activeView === 'community' ? (
            <CommunityView
              user={user}
              narrators={narrators}
              narratorVotes={narratorVotes}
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
                onSelectInterpreter={(id) => handleOpenInterpreter(id)}
              />
            </div>
          ) : activeView === 'movies' || activeView === 'series' ? (
            <div className="pt-20 pb-12">
              <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-4">
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                  {activeView === 'movies' ? 'Movies in Kinyarwanda' : 'Multi-Season TV Series'}
                </h1>
                <p className="mt-1 text-sm text-slate-400">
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
                  <div className="rounded-2xl border border-white/[0.08] bg-[#141C2A] p-12 text-center space-y-2">
                    <p className="font-display text-lg font-bold text-white">No matching titles found</p>
                    <p className="text-sm text-slate-400">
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
            /* HOME VIEW — EXACT MOCKUP 1 STRUCTURE (All existing sections preserved below!) */
            <>
              {isFiltering ? (
                <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 pt-24 pb-10 space-y-5">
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
                      className="text-xs font-semibold text-[#22C3E6] hover:underline cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  </div>
                  {filteredCatalog.length === 0 ? (
                    <div className="rounded-2xl border border-white/[0.08] bg-[#141C2A] p-10 text-center text-sm text-slate-400">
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
                  <HomeCinemaShowcase
                    titles={titles}
                    narrators={narrators}
                    settings={settings}
                    myList={myListIds}
                    progressMap={progressMap}
                    continueWatchingTitles={continueWatchingTitles}
                    onSelectTitle={(t) => handleOpenTitle(t, false)}
                    onPlayTitle={(t) => handleOpenTitle(t, true)}
                    onToggleMyList={(id) => void handleToggleMyList(id)}
                    onSelectInterpreter={(id) => handleOpenInterpreter(id)}
                    onViewMoreRecent={() => {
                      setSelectedCategory('All');
                      setSelectedNarratorId('all');
                      setSortBy('latest');
                      handleNavigate('movies');
                    }}
                    onViewMoreSeries={() => {
                      setSelectedCategory('All');
                      setSelectedNarratorId('all');
                      handleNavigate('series');
                    }}
                    onViewMoreGenre={(genre) => {
                      setSelectedCategory(genre);
                      setSelectedNarratorId('all');
                      handleNavigate('movies');
                    }}
                  />

                  <ComingSoonRail
                    premieres={premieres}
                    narrators={narrators}
                    user={user}
                    onRefreshCommunity={refreshCommunity}
                    onOpenAccount={() => handleNavigate('account')}
                  />

                  <NewReleaseBanner
                    titles={titles}
                    onWatch={(t, epId) => handleOpenTitle(t, true, epId || null)}
                  />

                  <AdBanner settings={settings} />

                  <WhatsAppChannelBar settings={settings} />
                </>
              )}
            </>
          )}
        </main>

        {activeView !== 'coffee' && (
          <Footer
            settings={settings}
            categories={[...DEFAULT_CATEGORIES]}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              handleNavigate('movies');
            }}
            onNavigate={handleNavigate}
          />
        )}
        <GlobalUploadDock
          onOpenAdmin={() => handleNavigate('admin')}
          isAdminView={activeView === 'admin'}
        />
        <AppInstallPrompt />
        <OfflineIndicator />
      </div>
  );
}

export default App;
