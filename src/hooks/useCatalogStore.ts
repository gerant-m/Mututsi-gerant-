import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type {
  AwardCycle,
  CollectionItem,
  MovieRequestItem,
  Narrator,
  NotificationItem,
  PremiereItem,
  PublicUser,
  RedCarpetPost,
  SiteSettings,
  SpotlightSelection,
  TitleItem,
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
}

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'KEGAFILMS.NET',
  tagline: 'Movies & Series in Kinyarwanda',
  adsEnabled: true,
  adsenseClientId: 'ca-pub-7019914801167413',
  homepageSections: [],
};

export function useCatalogStore() {
  const [titles, setTitles] = useState<TitleItem[]>([]);
  const [narrators, setNarrators] = useState<Narrator[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [spotlightSelections, setSpotlightSelections] = useState<SpotlightSelection[]>([]);
  const [redCarpetPosts, setRedCarpetPosts] = useState<RedCarpetPost[]>([]);
  const [premieres, setPremieres] = useState<PremiereItem[]>([]);
  const [awards, setAwards] = useState<AwardCycle[]>([]);
  const [movieRequests, setMovieRequests] = useState<MovieRequestItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);
  const [passcodeLoginEnabled, setPasscodeLoginEnabled] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshCatalog = useCallback(async () => {
    const data = await apiRequest<CatalogResponse>('/api/catalog');
    setTitles(data.titles);
    setNarrators(data.narrators);
    setSettings(data.settings);
    setCollections(data.collections);
    setSpotlightSelections(data.spotlightSelections);
    setRedCarpetPosts(data.redCarpetPosts);
    setPremieres(data.premieres);
  }, []);

  const refreshCommunity = useCallback(async () => {
    const data = await apiRequest<CommunityResponse>('/api/community');
    setAwards(data.awards);
    setRedCarpetPosts(data.redCarpetPosts);
    setPremieres(data.premieres);
    setCollections(data.collections);
    setMovieRequests(data.movieRequests);
  }, []);

  const refreshNotifications = useCallback(async (activeUser: PublicUser | null) => {
    if (!activeUser) {
      setNotifications([]);
      return;
    }
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      setNotifications([]);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sessionData, catalogData, communityData] = await Promise.all([
        apiRequest<SessionResponse>('/api/auth/session'),
        apiRequest<CatalogResponse>('/api/catalog'),
        apiRequest<CommunityResponse>('/api/community'),
      ]);
      setUser(sessionData.user);
      setAdminSetupRequired(sessionData.adminSetupRequired);
      setPasscodeLoginEnabled(sessionData.passcodeLoginEnabled);
      setTitles(catalogData.titles);
      setNarrators(catalogData.narrators);
      setSettings(catalogData.settings);
      setCollections(catalogData.collections);
      setSpotlightSelections(catalogData.spotlightSelections);
      setRedCarpetPosts(catalogData.redCarpetPosts);
      setPremieres(catalogData.premieres);
      setAwards(communityData.awards);
      setMovieRequests(communityData.movieRequests);
      await refreshNotifications(sessionData.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load KEGAFILMS catalog.');
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const applyAuthenticatedUser = useCallback(
    async (nextUser: PublicUser, token?: string) => {
      if (token) setAuthToken(token);
      setUser(nextUser);
      setAdminSetupRequired(false);
      await Promise.all([refreshCatalog(), refreshCommunity(), refreshNotifications(nextUser)]);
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
      const exists = user.myList.includes(titleId);
      const nextList = exists ? user.myList.filter((id) => id !== titleId) : [...user.myList, titleId];
      const res = await apiRequest<{ user: PublicUser }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ myList: nextList }),
      });
      setUser(res.user);
      return true;
    },
    [user]
  );

  const toggleWatchLater = useCallback(
    async (titleId: string): Promise<boolean> => {
      if (!user) return false;
      const exists = user.watchLater.includes(titleId);
      const nextList = exists
        ? user.watchLater.filter((id) => id !== titleId)
        : [...user.watchLater, titleId];
      const res = await apiRequest<{ user: PublicUser }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ watchLater: nextList }),
      });
      setUser(res.user);
      return true;
    },
    [user]
  );

  const recordWatchProgress = useCallback(
    async (titleId: string, progressSeconds: number, durationSeconds?: number, episodeId?: string) => {
      if (!user) return;
      const filtered = user.watchHistory.filter(
        (h) => !(h.titleId === titleId && (h.episodeId || '') === (episodeId || ''))
      );
      const nextHistory = [
        {
          titleId,
          episodeId,
          progressSeconds: Math.floor(progressSeconds),
          durationSeconds: durationSeconds ? Math.floor(durationSeconds) : undefined,
          updatedAt: new Date().toISOString(),
        },
        ...filtered,
      ].slice(0, 40);
      try {
        const res = await apiRequest<{ user: PublicUser }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ watchHistory: nextHistory }),
        });
        setUser(res.user);
      } catch {
        // ignore transient progress sync errors
      }
    },
    [user]
  );

  const recordView = useCallback(async (titleId: string) => {
    try {
      const res = await apiRequest<{ ok: boolean; views: number }>(`/api/titles/${titleId}/view`, {
        method: 'POST',
      });
      setTitles((prev) => prev.map((t) => (t.id === titleId ? { ...t, views: res.views } : t)));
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
    notifications,
    user,
    setUser,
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
