import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type {
  AwardCycle,
  CollectionItem,
  MovieRequestItem,
  Narrator,
  NarratorVotesSummary,
  NotificationItem,
  PremiereItem,
  PublicUser,
  RedCarpetPost,
  SiteSettings,
  SpotlightSelection,
  TitleItem,
  WatchHistoryItem,
} from '../types/cinema';

interface CatalogResponse {
  titles: TitleItem[];
  narrators: Narrator[];
  settings: SiteSettings;
  collections: CollectionItem[];
  spotlightSelections: SpotlightSelection[];
  redCarpetPosts: RedCarpetPost[];
  premieres: PremiereItem[];
}

interface SessionResponse {
  user: PublicUser | null;
  adminSetupRequired: boolean;
  passcodeLoginEnabled: boolean;
  siteName: string;
}

interface CommunityResponse {
  awards: AwardCycle[];
  redCarpetPosts: RedCarpetPost[];
  premieres: PremiereItem[];
  collections: CollectionItem[];
  movieRequests: MovieRequestItem[];
  narratorVotes?: NarratorVotesSummary;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'KEGAFILMS.NET',
  tagline: 'Movies & Series in Kinyarwanda',
  adsEnabled: true,
  adsenseClientId: 'ca-pub-7019914801167413',
  bannerSlotId: '',
  inlineSlotId: '',
  vipMonthlyPrice: '',
  vipAnnualPrice: '',
  vipMomoCode: '',
  vipMomoName: '',
  supportEnabled: true,
  supportTitle: 'Welcome to KEGAFILMS — Your support keeps us going!',
  supportMomoNumber: '',
  supportMomoName: '',
  supportAirtelNumber: '',
  whatsappChannelUrl: '',
  whatsappChannelText: 'Kurikira WhatsApp Channel yacu umenye filime nshya zikimara kugera ku rubuga',
  youtubeUrl: '',
  tiktokUrl: '',
  contactPhone: '+250 794 186 614',
  contactEmail: 'info@kegafilms.net',
  homepageSections: [],
};

function normalizeTitle(raw: TitleItem): TitleItem {
  const safe = raw && typeof raw === 'object' ? raw : ({} as TitleItem);
  return {
    ...safe,
    genres: Array.isArray(safe.genres)
      ? safe.genres.filter((g): g is string => typeof g === 'string')
      : [],
    videoSources: Array.isArray(safe.videoSources) ? safe.videoSources.filter(Boolean) : [],
    cast: Array.isArray(safe.cast) ? safe.cast.filter((c) => c && typeof c === 'object') : [],
    crew: Array.isArray(safe.crew) ? safe.crew.filter((c) => c && typeof c === 'object') : [],
    seasons: Array.isArray(safe.seasons)
      ? safe.seasons
          .filter((s) => s && typeof s === 'object')
          .map((s) => ({
            ...s,
            episodes: Array.isArray(s.episodes)
              ? s.episodes
                  .filter((ep) => ep && typeof ep === 'object')
                  .map((ep) => ({
                    ...ep,
                    videoSources: Array.isArray(ep.videoSources)
                      ? ep.videoSources.filter(Boolean)
                      : [],
                  }))
              : [],
          }))
      : [],
    views: typeof safe.views === 'number' && Number.isFinite(safe.views) ? safe.views : 0,
    addedAt: typeof safe.addedAt === 'string' ? safe.addedAt : '',
  };
}

function normalizeNarrator(raw: Narrator): Narrator {
  const safe = raw && typeof raw === 'object' ? raw : ({} as Narrator);
  return {
    ...safe,
    name: typeof safe.name === 'string' ? safe.name : 'Interpreter',
    specialtyGenres: Array.isArray(safe.specialtyGenres)
      ? safe.specialtyGenres.filter((g): g is string => typeof g === 'string')
      : [],
  };
}

function normalizeSettings(raw: SiteSettings | null | undefined): SiteSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    topTenTitleIds: Array.isArray(raw.topTenTitleIds)
      ? raw.topTenTitleIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 10)
      : [],
    homepageSections: Array.isArray(raw.homepageSections) ? raw.homepageSections : [],
  };
}

function normalizeUser(raw: PublicUser | null | undefined): PublicUser | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    ...raw,
    myList: Array.isArray(raw.myList) ? raw.myList : [],
    watchLater: Array.isArray(raw.watchLater) ? raw.watchLater : [],
    watchHistory: Array.isArray(raw.watchHistory) ? raw.watchHistory : [],
    preferredGenres: Array.isArray(raw.preferredGenres) ? raw.preferredGenres : [],
    preferredNarratorIds: Array.isArray(raw.preferredNarratorIds) ? raw.preferredNarratorIds : [],
  };
}

const CATALOG_CACHE_KEY = 'kegafilms_catalog_cache_v1';
const GUEST_HISTORY_KEY = 'kegafilms_guest_watch_history_v1';

function readGuestWatchHistory(): WatchHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as WatchHistoryItem[]) : [];
  } catch {
    return [];
  }
}

function writeGuestWatchHistory(items: WatchHistoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function readCatalogCache(): CatalogResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CatalogResponse;
    if (!parsed || !Array.isArray(parsed.titles) || !Array.isArray(parsed.narrators)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCatalogCache(data: CatalogResponse): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function useCatalogStore() {
  const [initialCache] = useState<CatalogResponse | null>(() => readCatalogCache());

  const [titles, setTitles] = useState<TitleItem[]>(() =>
    initialCache
      ? initialCache.titles.filter((t) => t && typeof t === 'object' && t.id).map(normalizeTitle)
      : []
  );
  const [narrators, setNarrators] = useState<Narrator[]>(() =>
    initialCache
      ? initialCache.narrators
          .filter((n) => n && typeof n === 'object' && n.id)
          .map(normalizeNarrator)
      : []
  );
  const [settings, setSettings] = useState<SiteSettings>(() =>
    initialCache ? normalizeSettings(initialCache.settings) : DEFAULT_SETTINGS
  );
  const [collections, setCollections] = useState<CollectionItem[]>(() =>
    initialCache && Array.isArray(initialCache.collections) ? initialCache.collections : []
  );
  const [spotlightSelections, setSpotlightSelections] = useState<SpotlightSelection[]>(() =>
    initialCache && Array.isArray(initialCache.spotlightSelections)
      ? initialCache.spotlightSelections
      : []
  );
  const [redCarpetPosts, setRedCarpetPosts] = useState<RedCarpetPost[]>(() =>
    initialCache && Array.isArray(initialCache.redCarpetPosts) ? initialCache.redCarpetPosts : []
  );
  const [premieres, setPremieres] = useState<PremiereItem[]>(() =>
    initialCache && Array.isArray(initialCache.premieres) ? initialCache.premieres : []
  );
  const [awards, setAwards] = useState<AwardCycle[]>([]);
  const [movieRequests, setMovieRequests] = useState<MovieRequestItem[]>([]);
  const [narratorVotes, setNarratorVotes] = useState<NarratorVotesSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [guestWatchHistory, setGuestWatchHistory] = useState<WatchHistoryItem[]>(() =>
    readGuestWatchHistory()
  );
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);
  const [passcodeLoginEnabled, setPasscodeLoginEnabled] = useState(false);

  const [loading, setLoading] = useState(() => !(initialCache && initialCache.titles.length > 0));
  const [error, setError] = useState<string | null>(null);

  const applyCatalogPayload = useCallback((data: CatalogResponse) => {
    if (!data || typeof data !== 'object' || !Array.isArray(data.titles) || !Array.isArray(data.narrators)) {
      throw new Error('Invalid catalog payload received from KEGAFILMS API.');
    }
    setTitles(data.titles.filter((t) => t && typeof t === 'object' && t.id).map(normalizeTitle));
    setNarrators(
      data.narrators.filter((n) => n && typeof n === 'object' && n.id).map(normalizeNarrator)
    );
    setSettings(normalizeSettings(data.settings));
    setCollections(Array.isArray(data.collections) ? data.collections : []);
    setSpotlightSelections(Array.isArray(data.spotlightSelections) ? data.spotlightSelections : []);
    setRedCarpetPosts(Array.isArray(data.redCarpetPosts) ? data.redCarpetPosts : []);
    setPremieres(Array.isArray(data.premieres) ? data.premieres : []);
    writeCatalogCache(data);
  }, []);

  const applyCommunityPayload = useCallback((data: CommunityResponse) => {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid community payload received from KEGAFILMS API.');
    }
    setAwards(Array.isArray(data.awards) ? data.awards : []);
    setRedCarpetPosts(Array.isArray(data.redCarpetPosts) ? data.redCarpetPosts : []);
    setPremieres(Array.isArray(data.premieres) ? data.premieres : []);
    setCollections(Array.isArray(data.collections) ? data.collections : []);
    setMovieRequests(Array.isArray(data.movieRequests) ? data.movieRequests : []);
    setNarratorVotes(data.narratorVotes || null);
  }, []);

  const refreshCatalog = useCallback(async () => {
    const data = await apiRequest<CatalogResponse>('/api/catalog');
    applyCatalogPayload(data);
  }, [applyCatalogPayload]);

  const refreshCommunity = useCallback(async () => {
    const data = await apiRequest<CommunityResponse>('/api/community');
    applyCommunityPayload(data);
  }, [applyCommunityPayload]);

  const refreshNotifications = useCallback(async (activeUser: PublicUser | null) => {
    if (!activeUser) {
      setNotifications([]);
      return;
    }
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(Array.isArray(res?.notifications) ? res.notifications : []);
    } catch {
      setNotifications([]);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    const hasCached = Boolean(readCatalogCache()?.titles?.length);
    if (!hasCached) {
      setLoading(true);
    }
    setError(null);

    const catalogPromise = apiRequest<CatalogResponse>('/api/catalog')
      .then((catalogData) => {
        applyCatalogPayload(catalogData);
        setLoading(false);
      })
      .catch((err) => {
        if (!hasCached) {
          setError(err instanceof Error ? err.message : 'Unable to load KEGAFILMS catalog.');
        }
        setLoading(false);
      });

    const sessionPromise = apiRequest<SessionResponse>('/api/auth/session')
      .then((sessionData) => {
        if (!sessionData || typeof sessionData !== 'object' || !('adminSetupRequired' in sessionData)) {
          return;
        }
        const normalizedUser = normalizeUser(sessionData.user);
        setUser(normalizedUser);
        setAdminSetupRequired(Boolean(sessionData.adminSetupRequired));
        setPasscodeLoginEnabled(Boolean(sessionData.passcodeLoginEnabled));
        void refreshNotifications(normalizedUser);
      })
      .catch(() => {
        // non-blocking session check
      });

    const communityPromise = apiRequest<CommunityResponse>('/api/community')
      .then((communityData) => {
        applyCommunityPayload(communityData);
      })
      .catch(() => {
        // non-blocking community hydration
      });

    await Promise.all([catalogPromise, sessionPromise, communityPromise]);
  }, [applyCatalogPayload, applyCommunityPayload, refreshNotifications]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const applyAuthenticatedUser = useCallback(
    async (nextUser: PublicUser, token?: string) => {
      if (token) setAuthToken(token);
      const safeUser = normalizeUser(nextUser);
      setUser(safeUser);
      setAdminSetupRequired(false);
      await Promise.all([refreshCatalog(), refreshCommunity(), refreshNotifications(safeUser)]);
    },
    [refreshCatalog, refreshCommunity, refreshNotifications]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
      setUser(null);
      setNotifications([]);
      await Promise.all([refreshCatalog(), refreshCommunity()]);
    }
  }, [refreshCatalog, refreshCommunity]);

  const toggleMyList = useCallback(
    async (titleId: string): Promise<boolean> => {
      if (!user) return false;
      const myList = Array.isArray(user.myList) ? user.myList : [];
      const exists = myList.includes(titleId);
      const nextList = exists ? myList.filter((id) => id !== titleId) : [...myList, titleId];
      const res = await apiRequest<{ user: PublicUser }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ myList: nextList }),
      });
      setUser(normalizeUser(res.user));
      return true;
    },
    [user]
  );

  const toggleWatchLater = useCallback(
    async (titleId: string): Promise<boolean> => {
      if (!user) return false;
      const watchLater = Array.isArray(user.watchLater) ? user.watchLater : [];
      const exists = watchLater.includes(titleId);
      const nextList = exists
        ? watchLater.filter((id) => id !== titleId)
        : [...watchLater, titleId];
      const res = await apiRequest<{ user: PublicUser }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ watchLater: nextList }),
      });
      setUser(normalizeUser(res.user));
      return true;
    },
    [user]
  );

  const recordWatchProgress = useCallback(
    async (titleId: string, progressSeconds: number, durationSeconds?: number, episodeId?: string) => {
      const entry: WatchHistoryItem = {
        titleId,
        episodeId,
        progressSeconds: Math.floor(progressSeconds),
        durationSeconds: durationSeconds ? Math.floor(durationSeconds) : undefined,
        updatedAt: new Date().toISOString(),
      };

      // Always keep a local copy for instant resume & guest Continue Watching
      setGuestWatchHistory((prev) => {
        const filtered = prev.filter(
          (h) => !(h.titleId === titleId && (h.episodeId || '') === (episodeId || ''))
        );
        const next = [entry, ...filtered].slice(0, 40);
        writeGuestWatchHistory(next);
        return next;
      });

      if (!user) return;
      const watchHistory = Array.isArray(user.watchHistory) ? user.watchHistory : [];
      const filtered = watchHistory.filter(
        (h) => !(h.titleId === titleId && (h.episodeId || '') === (episodeId || ''))
      );
      const nextHistory = [entry, ...filtered].slice(0, 40);
      try {
        const res = await apiRequest<{ user: PublicUser }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ watchHistory: nextHistory }),
        });
        setUser(normalizeUser(res.user));
      } catch {
        // ignore transient progress sync errors
      }
    },
    [user]
  );

  const watchHistory = user?.watchHistory?.length ? user.watchHistory : guestWatchHistory;

  const recordView = useCallback(async (titleId: string) => {
    try {
      const res = await apiRequest<{ ok: boolean; views: number }>(`/api/titles/${titleId}/view`, {
        method: 'POST',
      });
      if (typeof res?.views === 'number') {
        setTitles((prev) => prev.map((t) => (t.id === titleId ? { ...t, views: res.views } : t)));
      }
    } catch {
      // ignore view telemetry failure
    }
  }, []);

  const markNotificationAsRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
    } catch {
      // ignore
    }
  }, []);

  return {
    titles,
    narrators,
    settings,
    collections,
    spotlightSelections,
    redCarpetPosts,
    premieres,
    awards,
    movieRequests,
    narratorVotes,
    notifications,
    user,
    setUser,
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
  };
}
