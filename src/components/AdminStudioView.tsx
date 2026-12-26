import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  Film,
  HardDrive,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Trash2,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { AdminTopTenTab } from './AdminTopTenTab';
import { useUploadManager } from '../context/UploadManagerContext';
import { apiRequest, getAuthToken, resolveApiUrl } from '../lib/api';
import type {
  MediaFileRecord,
  Narrator,
  PublicUser,
  Season,
  SiteSettings,
  TitleItem,
  VipRequestItem,
} from '../types/cinema';
import { formatBytes } from '../utils/formatters';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface MediaFireStatusSummary {
  configured: boolean;
  connected: boolean;
  email?: string;
  displayName?: string;
  usedStorageBytes?: number;
  storageLimitBytes?: number;
  isPremium?: boolean;
  error?: string;
}

interface MediaFireRemoteFileItem {
  quickKey: string;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  createdAt?: string;
  normalDownloadUrl: string;
}

interface MediaFireUploadResult {
  ok: boolean;
  id: string;
  quickKey: string;
  url: string;
  streamUrl: string | null;
  directStreamingSupported: boolean;
  downloadUrl: string;
  normalDownloadUrl: string;
  record: MediaFileRecord;
}

type UploadAttachTarget =
  | 'poster'
  | 'backdrop'
  | 'video'
  | 'avatar'
  | 'standalone'
  | { kind: 'episode'; seasonIdx: number; epIdx: number }
  | { kind: 'cast'; idx: number }
  | { kind: 'crew'; idx: number };

interface AdminOverviewResponse {
  titles: TitleItem[];
  narrators: Narrator[];
  users: PublicUser[];
  vipRequests: VipRequestItem[];
  mediaFiles: MediaFileRecord[];
  settings: SiteSettings;
  cloudStatus: {
    configured: boolean;
    connected: boolean;
    bucket?: string;
    objectCount?: number;
    totalBytes?: number;
    error?: string;
  };
  mediafireStatus?: MediaFireStatusSummary;
}

interface AdminStudioViewProps {
  onBackToSite: () => void;
  onCatalogMutated: () => Promise<void>;
}

const EMPTY_TITLE: Partial<TitleItem> = {
  title: '',
  slug: '',
  type: 'movie',
  year: new Date().getFullYear(),
  country: 'Rwanda',
  durationMinutes: 110,
  maturityRating: '16+',
  genres: ['Action'],
  audioType: 'Agasobanuye',
  narratorId: '',
  director: '',
  cast: [],
  crew: [],
  synopsis: '',
  posterUrl: '',
  backdropUrl: '',
  posterArtStyle: 'noir-crimson',
  videoSources: [{ quality: '1080p HD', url: '' }],
  bunnyPlayerUrl: '',
  downloadUrl: '',
  seasons: [],
  accessTier: 'public',
  isPublished: true,
  isSpotlight: false,
  isTrending: true,
  isLatest: true,
  isPopular: false,
  skipIntroSeconds: 0,
  skipRecapSeconds: 0,
  seoTitle: '',
  seoDescription: '',
};

export const AdminStudioView: React.FC<AdminStudioViewProps> = ({
  onBackToSite,
  onCatalogMutated,
}) => {
  const [tab, setTab] = useState<'catalog' | 'topten' | 'interpreters' | 'uploads' | 'users' | 'settings'>('catalog');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Title Form State
  const [editingTitle, setEditingTitle] = useState<Partial<TitleItem>>(EMPTY_TITLE);
  const [genresText, setGenresText] = useState('Action');
  const [savingTitle, setSavingTitle] = useState(false);
  const [posterPreviewFailed, setPosterPreviewFailed] = useState(false);
  const [backdropPreviewFailed, setBackdropPreviewFailed] = useState(false);

  // Narrator Form State
  const [editingNarrator, setEditingNarrator] = useState<Narrator | null>(null);
  const [narName, setNarName] = useState('');
  const [narHandle, setNarHandle] = useState('');
  const [narBio, setNarBio] = useState('');
  const [narGenres, setNarGenres] = useState('Action, Drama');
  const [narAvatarUrl, setNarAvatarUrl] = useState('');
  const [narAvatarPreviewFailed, setNarAvatarPreviewFailed] = useState(false);
  const [failedNarAvatarIds, setFailedNarAvatarIds] = useState<Record<string, boolean>>({});
  const [failedCreditThumbs, setFailedCreditThumbs] = useState<Record<string, boolean>>({});

  // Settings & Migration State
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);
  const [importJsonText, setImportJsonText] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailTestMsg, setEmailTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Global Background Upload Manager State (persists across tabs/pages)
  const {
    jobs: uploadJobs,
    activeJob,
    isUploading: r2Uploading,
    notificationPermission,
    requestNotificationPermission,
    startUpload,
    clearFinishedJobs,
  } = useUploadManager();
  const [mfUploading, setMfUploading] = useState(false);
  const [mfProgress, setMfProgress] = useState(0);
  const [mfLabel, setMfLabel] = useState('');
  const uploadingFile = r2Uploading || mfUploading;
  const uploadProgress = activeJob ? activeJob.percent : mfProgress;
  const uploadTargetLabel = activeJob
    ? `Uploading ${activeJob.labelPrefix}: ${activeJob.fileName}`
    : mfLabel;
  const uploadStatsText = activeJob?.statsText ?? '';
  const activeUploadKey = activeJob?.uploadKey ?? null;
  const [copiedUploadId, setCopiedUploadId] = useState<string | null>(null);

  // MediaFire Management State
  const [remoteMediaFireFiles, setRemoteMediaFireFiles] = useState<MediaFireRemoteFileItem[]>([]);
  const [mediafireDetailStatus, setMediafireDetailStatus] = useState<MediaFireStatusSummary | null>(null);
  const [loadingMediaFire, setLoadingMediaFire] = useState(false);
  const [lastMediaFireUpload, setLastMediaFireUpload] = useState<MediaFireUploadResult | null>(null);
  const [refreshingQuickKey, setRefreshingQuickKey] = useState<string | null>(null);
  const [pendingDeleteQuickKey, setPendingDeleteQuickKey] = useState<string | null>(null);
  const [deletingQuickKey, setDeletingQuickKey] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<AdminOverviewResponse>('/api/admin/overview');
      setData({
        ...res,
        titles: Array.isArray(res.titles) ? res.titles : [],
        narrators: Array.isArray(res.narrators) ? res.narrators : [],
        users: Array.isArray(res.users) ? res.users : [],
        vipRequests: Array.isArray(res.vipRequests) ? res.vipRequests : [],
        mediaFiles: Array.isArray(res.mediaFiles) ? res.mediaFiles : [],
      });
      setSettingsDraft(res.settings);
      if (res.mediafireStatus) {
        setMediafireDetailStatus(res.mediafireStatus);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Admin Studio.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMediaFireStatus = useCallback(async () => {
    setLoadingMediaFire(true);
    try {
      const res = await apiRequest<
        MediaFireStatusSummary & { remoteFiles?: MediaFireRemoteFileItem[] }
      >('/api/admin/mediafire/status');
      setMediafireDetailStatus({
        configured: res.configured,
        connected: res.connected,
        email: res.email,
        displayName: res.displayName,
        usedStorageBytes: res.usedStorageBytes,
        storageLimitBytes: res.storageLimitBytes,
        isPremium: res.isPremium,
        error: res.error,
      });
      setRemoteMediaFireFiles(Array.isArray(res.remoteFiles) ? res.remoteFiles : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check MediaFire status.');
    } finally {
      setLoadingMediaFire(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'uploads') {
      void loadMediaFireStatus();
    }
  }, [tab, loadMediaFireStatus]);

  useEffect(() => {
    setPosterPreviewFailed(false);
  }, [editingTitle.posterUrl]);

  useEffect(() => {
    setBackdropPreviewFailed(false);
  }, [editingTitle.backdropUrl]);

  useEffect(() => {
    setNarAvatarPreviewFailed(false);
  }, [narAvatarUrl]);

  const startEditTitle = (t: TitleItem) => {
    setEditingTitle({
      ...t,
      director: t.director || '',
      cast: Array.isArray(t.cast) ? t.cast.map((c) => ({ ...c })) : [],
      crew: Array.isArray(t.crew) ? t.crew.map((c) => ({ ...c })) : [],
      videoSources: Array.isArray(t.videoSources)
        ? t.videoSources.map((vs) => ({ ...vs }))
        : [{ quality: '1080p HD', url: '' }],
      seasons: Array.isArray(t.seasons)
        ? t.seasons.map((s) => ({
            ...s,
            episodes: Array.isArray(s.episodes)
              ? s.episodes.map((ep) => ({
                  ...ep,
                  videoSources: Array.isArray(ep.videoSources)
                    ? ep.videoSources.map((vs) => ({ ...vs }))
                    : [{ quality: '1080p HD', url: '' }],
                }))
              : [],
          }))
        : [],
    });
    setGenresText((t.genres || []).join(', '));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTitle(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const genres = genresText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        ...editingTitle,
        genres: genres.length > 0 ? genres : ['Action'],
      };
      if (editingTitle.id) {
        await apiRequest(`/api/admin/titles/${editingTitle.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/admin/titles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setEditingTitle(EMPTY_TITLE);
      setGenresText('Action');
      setStatusMsg('Title saved to KEGAFILMS database.');
      await Promise.all([loadOverview(), onCatalogMutated()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save title.');
    } finally {
      setSavingTitle(false);
    }
  };

  const handleDeleteTitle = async (id: string) => {
    if (!window.confirm('Delete this title permanently?')) return;
    await apiRequest(`/api/admin/titles/${id}`, { method: 'DELETE' });
    setStatusMsg('Title deleted.');
    await Promise.all([loadOverview(), onCatalogMutated()]);
  };

  const handleUploadMedia = async (file: File, attachTo?: UploadAttachTarget) => {
    const isEpisodeTarget = typeof attachTo === 'object' && attachTo !== null && attachTo.kind === 'episode';
    const isCastTarget = typeof attachTo === 'object' && attachTo !== null && attachTo.kind === 'cast';
    const isCrewTarget = typeof attachTo === 'object' && attachTo !== null && attachTo.kind === 'crew';
    const uploadKey: string = isEpisodeTarget
      ? `ep-${attachTo.seasonIdx}-${attachTo.epIdx}`
      : isCastTarget
        ? `cast-${attachTo.idx}`
        : isCrewTarget
          ? `crew-${attachTo.idx}`
          : typeof attachTo === 'string'
            ? attachTo
            : 'standalone';
    const labelPrefix = isEpisodeTarget
      ? `S${attachTo.seasonIdx + 1}·E${attachTo.epIdx + 1}`
      : isCastTarget
        ? `Cast #${attachTo.idx + 1}`
        : isCrewTarget
          ? `Crew #${attachTo.idx + 1}`
          : attachTo === 'video'
            ? 'Movie'
            : attachTo === 'poster'
              ? 'Poster'
              : attachTo === 'backdrop'
                ? 'Banner'
                : 'Media';

    setErrorMsg(null);
    setStatusMsg(null);

    await startUpload(file, {
      uploadKey,
      labelPrefix,
      onSuccess: ({ url: resultUrl, sizeMb, fileName }) => {
        if (attachTo === 'poster') {
          setEditingTitle((prev) => ({ ...prev, posterUrl: resultUrl }));
        } else if (attachTo === 'backdrop') {
          setEditingTitle((prev) => ({ ...prev, backdropUrl: resultUrl }));
        } else if (attachTo === 'video') {
          setEditingTitle((prev) => ({
            ...prev,
            videoSources: [{ quality: '1080p HD', url: resultUrl, sizeMb }],
          }));
        } else if (typeof attachTo === 'object' && attachTo.kind === 'episode') {
          setEditingTitle((prev) => {
            const seasons = [...(prev.seasons || [])];
            const season = seasons[attachTo.seasonIdx];
            if (!season) return prev;
            const episodes = [...season.episodes];
            const ep = episodes[attachTo.epIdx];
            if (!ep) return prev;
            episodes[attachTo.epIdx] = {
              ...ep,
              videoSources: [{ quality: '1080p HD', url: resultUrl, sizeMb }],
            };
            seasons[attachTo.seasonIdx] = { ...season, episodes };
            return { ...prev, seasons };
          });
        } else if (attachTo === 'avatar') {
          setNarAvatarUrl(resultUrl);
        } else if (typeof attachTo === 'object' && attachTo.kind === 'cast') {
          setEditingTitle((prev) => ({
            ...prev,
            cast: (prev.cast || []).map((c, i) =>
              i === attachTo.idx ? { ...c, photoUrl: resultUrl } : c
            ),
          }));
          setFailedCreditThumbs((prev) => ({ ...prev, [`cast-${attachTo.idx}`]: false }));
        } else if (typeof attachTo === 'object' && attachTo.kind === 'crew') {
          setEditingTitle((prev) => ({
            ...prev,
            crew: (prev.crew || []).map((c, i) =>
              i === attachTo.idx ? { ...c, photoUrl: resultUrl } : c
            ),
          }));
          setFailedCreditThumbs((prev) => ({ ...prev, [`crew-${attachTo.idx}`]: false }));
        }

        setStatusMsg(`Uploaded ${labelPrefix}: ${fileName} -> ${resultUrl}`);
        void loadOverview();
      },
      onError: (message) => {
        setErrorMsg(message);
      },
    });
  };

  const inferSupportedMimeType = (file: File): string | null => {
    const type = (file.type || '').toLowerCase();
    const allowed = new Set([
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ]);
    if (allowed.has(type)) return type;
    const name = file.name.toLowerCase();
    if (name.endsWith('.mp4')) return 'video/mp4';
    if (name.endsWith('.webm')) return 'video/webm';
    if (name.endsWith('.mov')) return 'video/quicktime';
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
    if (name.endsWith('.png')) return 'image/png';
    if (name.endsWith('.webp')) return 'image/webp';
    return null;
  };

  const handleUploadToMediaFire = async (
    file: File,
    attachTo: UploadAttachTarget = 'standalone'
  ) => {
    const mimeType = inferSupportedMimeType(file);
    if (!mimeType) {
      setErrorMsg(
        'Unsupported MediaFire upload format. Allowed: MP4, WebM, MOV, JPG, PNG, or WebP.'
      );
      return;
    }
    const maxBytes = 250 * 1024 * 1024;
    if (file.size === 0 || file.size > maxBytes) {
      setErrorMsg('MediaFire relay uploads must be between 1 byte and 250 MB.');
      return;
    }

    setMfUploading(true);
    setMfProgress(0);
    setMfLabel(`Uploading ${file.name} to MediaFire...`);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const token = getAuthToken();
      const result = await new Promise<MediaFireUploadResult>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', resolveApiUrl('/api/admin/mediafire/upload'), true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-Type', mimeType);
        xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
        xhr.setRequestHeader('X-Requested-With', 'KEGAFILMS');
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 92));
            setMfProgress(pct);
            if (pct >= 92) {
              setMfLabel(`Finalizing ${file.name} on MediaFire...`);
            }
          }
        };

        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}') as MediaFireUploadResult & {
              error?: string;
            };
            if (xhr.status >= 200 && xhr.status < 300 && parsed.ok) {
              resolve(parsed);
            } else {
              reject(new Error(parsed.error || `MediaFire upload failed (${xhr.status}).`));
            }
          } catch {
            reject(new Error(`MediaFire upload failed (${xhr.status}).`));
          }
        };

        xhr.onerror = () => reject(new Error('Network error while uploading to MediaFire.'));
        xhr.send(file);
      });

      setMfProgress(100);
      setLastMediaFireUpload(result);

      const resolvedPlayUrl = result.streamUrl || result.url || result.normalDownloadUrl;
      if (attachTo === 'poster') {
        setEditingTitle((prev) => ({
          ...prev,
          posterUrl: result.streamUrl || result.url || prev.posterUrl,
        }));
      } else if (attachTo === 'backdrop') {
        setEditingTitle((prev) => ({
          ...prev,
          backdropUrl: result.streamUrl || result.url || prev.backdropUrl,
        }));
      } else if (attachTo === 'video') {
        setEditingTitle((prev) => ({
          ...prev,
          videoSources: [{ quality: '1080p HD', url: resolvedPlayUrl }],
          downloadUrl: result.downloadUrl,
        }));
      } else if (attachTo === 'avatar') {
        setNarAvatarUrl(result.streamUrl || result.url);
      } else if (typeof attachTo === 'object' && attachTo.kind === 'cast') {
        setEditingTitle((prev) => ({
          ...prev,
          cast: (prev.cast || []).map((c, i) =>
            i === attachTo.idx ? { ...c, photoUrl: result.streamUrl || result.url } : c
          ),
        }));
      } else if (typeof attachTo === 'object' && attachTo.kind === 'crew') {
        setEditingTitle((prev) => ({
          ...prev,
          crew: (prev.crew || []).map((c, i) =>
            i === attachTo.idx ? { ...c, photoUrl: result.streamUrl || result.url } : c
          ),
        }));
      } else if (typeof attachTo === 'object' && attachTo.kind === 'episode') {
        setEditingTitle((prev) => {
          const seasons = [...(prev.seasons || [])];
          const season = seasons[attachTo.seasonIdx];
          if (!season) return prev;
          const episodes = [...season.episodes];
          const ep = episodes[attachTo.epIdx];
          if (!ep) return prev;
          episodes[attachTo.epIdx] = {
            ...ep,
            videoSources: [{ quality: '1080p HD', url: resolvedPlayUrl }],
            downloadUrl: result.downloadUrl,
          };
          seasons[attachTo.seasonIdx] = { ...season, episodes };
          return { ...prev, seasons };
        });
      }

      if (result.directStreamingSupported) {
        setStatusMsg(
          `Uploaded ${file.name} to MediaFire (${result.quickKey}). Stream & download URLs saved.`
        );
      } else {
        setStatusMsg(
          `Uploaded ${file.name} to MediaFire (${result.quickKey}). Download URL is ready, but MediaFire did not return a direct_download streaming URL for this file.`
        );
      }

      await Promise.all([loadOverview(), loadMediaFireStatus()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'MediaFire upload failed.');
    } finally {
      setMfUploading(false);
      setMfLabel('');
    }
  };

  const handleRefreshMediaFireLinks = async (quickKey: string) => {
    setRefreshingQuickKey(quickKey);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        streamUrl: string | null;
        downloadUrl: string;
        info: { filename: string; directDownloadUrl?: string | null };
      }>(`/api/admin/mediafire/files/${encodeURIComponent(quickKey)}/refresh`, {
        method: 'POST',
      });
      setStatusMsg(
        res.streamUrl
          ? `Refreshed links for ${res.info.filename} (${quickKey}). Direct streaming & download ready.`
          : `Refreshed ${res.info.filename} (${quickKey}). Download link updated; MediaFire did not provide a direct streaming link.`
      );
      await Promise.all([loadOverview(), loadMediaFireStatus()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to refresh MediaFire streaming/download links.'
      );
    } finally {
      setRefreshingQuickKey(null);
    }
  };

  const handleConfirmDeleteMediaFire = async (quickKey: string) => {
    setDeletingQuickKey(quickKey);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/api/admin/mediafire/files/${encodeURIComponent(quickKey)}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm: true }),
      });
      setPendingDeleteQuickKey(null);
      setStatusMsg(`Deleted remote MediaFire file ${quickKey}.`);
      await Promise.all([loadOverview(), loadMediaFireStatus()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to delete remote MediaFire file.'
      );
    } finally {
      setDeletingQuickKey(null);
    }
  };

  const applyMediaRecordToEditingTitle = (m: MediaFileRecord) => {
    const isImage = m.mimeType.startsWith('image/');
    const resolvedStream =
      m.streamUrl || (m.storageProvider === 'mediafire' && m.remoteId ? `/api/mediafire/stream/${m.remoteId}` : `/api/media/${m.id}`);
    const resolvedDownload =
      m.downloadUrl || (m.storageProvider === 'mediafire' && m.remoteId ? `/api/mediafire/download/${m.remoteId}` : '');

    if (isImage) {
      setEditingTitle((prev) => ({ ...prev, posterUrl: resolvedStream }));
      setStatusMsg(`Attached ${m.originalName} as poster image in Catalog editor.`);
    } else {
      setEditingTitle((prev) => ({
        ...prev,
        videoSources: [{ quality: '1080p HD', url: resolvedStream }],
        downloadUrl: resolvedDownload || prev.downloadUrl,
      }));
      setStatusMsg(`Attached ${m.originalName} as movie video & download link in Catalog editor.`);
    }
    setTab('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addSeasonToEditing = () => {
    setEditingTitle((prev) => {
      const existing = prev.seasons || [];
      const maxNum = existing.reduce((m, s) => Math.max(m, s.seasonNumber || 0), 0);
      const nextNum = Math.max(existing.length + 1, maxNum + 1);
      const nextSeason: Season = {
        id: `ssn_${Date.now()}_${nextNum}`,
        seasonNumber: nextNum,
        title: `Season ${nextNum}`,
        episodes: [
          {
            id: `ep_${Date.now()}_1`,
            episodeNumber: 1,
            title: 'Episode 1',
            durationMinutes: 45,
            videoSources: [{ quality: '1080p HD', url: '' }],
            downloadUrl: '',
          },
        ],
      };
      return { ...prev, seasons: [...existing, nextSeason] };
    });
  };

  const startEditNarrator = (n: Narrator) => {
    setEditingNarrator(n);
    setNarName(n.name || '');
    setNarHandle(n.handle || '');
    setNarBio(n.bio || '');
    setNarGenres((Array.isArray(n.specialtyGenres) ? n.specialtyGenres : []).join(', '));
    setNarAvatarUrl(n.avatarUrl || '');
    setNarAvatarPreviewFailed(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditNarrator = () => {
    setEditingNarrator(null);
    setNarName('');
    setNarHandle('');
    setNarBio('');
    setNarGenres('Action, Drama');
    setNarAvatarUrl('');
    setNarAvatarPreviewFailed(false);
  };

  const handleSaveNarrator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!narName.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const normalizedAvatar = narAvatarUrl.trim()
        ? resolvePosterImageSrc(narAvatarUrl.trim()) || narAvatarUrl.trim()
        : undefined;
      await apiRequest('/api/admin/narrators', {
        method: 'POST',
        body: JSON.stringify({
          id: editingNarrator?.id,
          name: narName.trim(),
          handle: narHandle.trim() || undefined,
          bio: narBio.trim() || undefined,
          tagline: editingNarrator?.tagline,
          featuredQuote: editingNarrator?.featuredQuote,
          accentColor: editingNarrator?.accentColor,
          avatarPreset: editingNarrator?.avatarPreset,
          followersCount: editingNarrator?.followersCount,
          specialtyGenres: narGenres
            .split(',')
            .map((g) => g.trim())
            .filter(Boolean),
          avatarUrl: normalizedAvatar,
        }),
      });
      const wasEditing = Boolean(editingNarrator);
      cancelEditNarrator();
      setStatusMsg(wasEditing ? 'Interpreter updated.' : 'Interpreter saved.');
      await Promise.all([loadOverview(), onCatalogMutated()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save interpreter.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    await apiRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settingsDraft),
    });
    setStatusMsg('Platform settings saved.');
    await Promise.all([loadOverview(), onCatalogMutated()]);
  };

  const handleExportJson = async () => {
    const backup = await apiRequest<Record<string, unknown>>('/api/admin/export');
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kegafilms-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleImportJson = async () => {
    try {
      const parsed = JSON.parse(importJsonText);
      const res = await apiRequest<{ importedTitles: number; importedNarrators: number }>(
        '/api/admin/import',
        { method: 'POST', body: JSON.stringify(parsed) }
      );
      setImportJsonText('');
      setStatusMsg(`Imported ${res.importedTitles} titles and ${res.importedNarrators} interpreters.`);
      await Promise.all([loadOverview(), onCatalogMutated()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid JSON payload.');
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 pt-24 pb-24 px-4 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1440px] rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600 shadow-xs">
          {errorMsg || 'Loading KEGAFILMS Admin Studio...'}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pt-24 pb-24">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#E50914] uppercase">
              KEGAFILMS.NET Studio
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              Admin Control Center
            </h1>
          </div>

          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs sm:text-sm font-medium text-slate-800 hover:bg-slate-100 cursor-pointer shadow-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Website</span>
          </button>
        </header>

        {/* Sub-nav Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'catalog', label: `Catalog (${data.titles.length})`, icon: Film },
            { id: 'topten', label: 'Top 10', icon: Trophy },
            { id: 'interpreters', label: `Interpreters (${data.narrators.length})`, icon: Users },
            { id: 'uploads', label: `Media & Cloud (${data.mediaFiles.length})`, icon: Upload },
            { id: 'users', label: `Users & VIP (${data.vipRequests.length})`, icon: Shield },
            { id: 'settings', label: 'Settings & Migration', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#E50914] text-white shadow-xs'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs sm:text-sm font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {/* TAB 1: CATALOG MANAGER */}
        {tab === 'catalog' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={(e) => void handleSaveTitle(e)}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {editingTitle.id ? `Edit: ${editingTitle.title}` : 'Publish Movie or Series'}
                </h2>
                {editingTitle.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTitle(EMPTY_TITLE);
                      setGenresText('Action');
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    + New Title
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Title</label>
                  <input
                    type="text"
                    required
                    value={editingTitle.title || ''}
                    onChange={(e) => setEditingTitle((p) => ({ ...p, title: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Type</label>
                  <select
                    value={editingTitle.type || 'movie'}
                    onChange={(e) => {
                      const nextType = e.target.value as 'movie' | 'series';
                      setEditingTitle((p) => {
                        if (nextType === 'series' && (!p.seasons || p.seasons.length === 0)) {
                          return {
                            ...p,
                            type: nextType,
                            seasons: [
                              {
                                id: `ssn_${Date.now()}_1`,
                                seasonNumber: 1,
                                title: 'Season 1',
                                episodes: [
                                  {
                                    id: `ep_${Date.now()}_1`,
                                    episodeNumber: 1,
                                    title: 'Episode 1',
                                    durationMinutes: 45,
                                    videoSources: [{ quality: '1080p HD', url: '' }],
                                    downloadUrl: '',
                                    bunnyPlayerUrl: '',
                                  },
                                ],
                              },
                            ],
                          };
                        }
                        return { ...p, type: nextType };
                      });
                    }}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  >
                    <option value="movie">Movie</option>
                    <option value="series">TV Series</option>
                  </select>
                </div>
              </div>

              {editingTitle.type === 'series' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Series Status (Ongoing / Completed)
                  </label>
                  <select
                    value={editingTitle.seriesStatus || 'ongoing'}
                    onChange={(e) =>
                      setEditingTitle((p) => ({
                        ...p,
                        seriesStatus: e.target.value as 'ongoing' | 'completed',
                      }))
                    }
                    className="h-10 w-full sm:w-56 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  >
                    <option value="ongoing">Ongoing (Iracakomeza)</option>
                    <option value="completed">Completed (Yarangiye)</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Year</label>
                  <input
                    type="number"
                    value={editingTitle.year || 2026}
                    onChange={(e) => setEditingTitle((p) => ({ ...p, year: Number(e.target.value) }))}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Minutes</label>
                  <input
                    type="number"
                    value={editingTitle.durationMinutes || ''}
                    onChange={(e) =>
                      setEditingTitle((p) => ({ ...p, durationMinutes: Number(e.target.value) }))
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Interpreter</label>
                  <select
                    value={editingTitle.narratorId || ''}
                    onChange={(e) => setEditingTitle((p) => ({ ...p, narratorId: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  >
                    <option value="">Select Interpreter</option>
                    {data.narrators.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Access Tier</label>
                  <select
                    value={editingTitle.accessTier || 'public'}
                    onChange={(e) =>
                      setEditingTitle((p) => ({ ...p, accessTier: e.target.value as 'public' | 'vip' }))
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  >
                    <option value="public">Public (Free)</option>
                    <option value="vip">VIP Only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Categories / Genres (comma-separated: Action, Romance, Horror, Indian, Cartoon, Drama)
                </label>
                <input
                  type="text"
                  value={genresText}
                  onChange={(e) => setGenresText(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Synopsis</label>
                <textarea
                  rows={3}
                  value={editingTitle.synopsis || ''}
                  onChange={(e) => setEditingTitle((p) => ({ ...p, synopsis: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>

              {/* Movie Profile (Poster) & Banner (Backdrop) Visual Uploader */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Card 1: Profile ya Filime (Poster / Vertical Cover) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-white flex items-center justify-center">
                      {editingTitle.posterUrl?.trim() &&
                      !posterPreviewFailed &&
                      resolvePosterImageSrc(editingTitle.posterUrl) ? (
                        <img
                          src={resolvePosterImageSrc(editingTitle.posterUrl)}
                          alt="Movie profile preview"
                          referrerPolicy="no-referrer"
                          onError={() => setPosterPreviewFailed(true)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="px-1 text-center text-[10px] font-semibold text-slate-400">
                          {editingTitle.posterUrl?.trim() ? 'ERR' : '2:3'}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Profile ya Filime (Poster / Ifoto y&apos;imbere)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Garagaza ifoto ihagaze (2:3) muri Home, Filime, na Top 10.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <label className="inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-800 cursor-pointer hover:bg-slate-100">
                          Upload Local
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadMedia(f, 'poster');
                            }}
                          />
                        </label>
                        <label className="inline-flex h-8 items-center rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-[11px] font-semibold text-sky-800 cursor-pointer hover:bg-sky-100">
                          MediaFire
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadToMediaFire(f, 'poster');
                            }}
                          />
                        </label>
                        {editingTitle.posterUrl?.trim() && (
                          <button
                            type="button"
                            onClick={() => setEditingTitle((p) => ({ ...p, posterUrl: '' }))}
                            className="inline-flex h-8 items-center rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={editingTitle.posterUrl || ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const cleaned =
                        /google\.[^/]+\/(?:imgres|url)/i.test(raw)
                          ? resolvePosterImageSrc(raw) || raw
                          : raw;
                      setEditingTitle((p) => ({ ...p, posterUrl: cleaned }));
                    }}
                    placeholder="Cyangwa shyiramo link y'ifoto: https://..."
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                  {editingTitle.posterUrl?.trim() && (
                    <p
                      className={`text-[11px] font-medium ${
                        posterPreviewFailed || !resolvePosterImageSrc(editingTitle.posterUrl)
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {posterPreviewFailed || !resolvePosterImageSrc(editingTitle.posterUrl)
                        ? "Link y'ifoto ntiyabashije gufunguka. Koresha 'Upload Local' cyangwa i.ibb.co / Google Drive."
                        : 'Profile ya filime imeze neza.'}
                    </p>
                  )}
                </div>

                {/* Card 2: Banner / Cover ya Filime (Backdrop / Wide Hero Photo) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="h-24 w-32 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-white flex items-center justify-center">
                      {editingTitle.backdropUrl?.trim() &&
                      !backdropPreviewFailed &&
                      resolvePosterImageSrc(editingTitle.backdropUrl) ? (
                        <img
                          src={resolvePosterImageSrc(editingTitle.backdropUrl)}
                          alt="Movie banner preview"
                          referrerPolicy="no-referrer"
                          onError={() => setBackdropPreviewFailed(true)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="px-1 text-center text-[10px] font-semibold text-slate-400">
                          {editingTitle.backdropUrl?.trim() ? 'ERR' : '16:9 Banner'}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Banner / Cover (Ifoto y&apos;inyuma)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Ifoto irambuye (16:9) igaragara hejuru kuri Hero no kuri details.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <label className="inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-800 cursor-pointer hover:bg-slate-100">
                          Upload Local
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadMedia(f, 'backdrop');
                            }}
                          />
                        </label>
                        <label className="inline-flex h-8 items-center rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-[11px] font-semibold text-sky-800 cursor-pointer hover:bg-sky-100">
                          MediaFire
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadToMediaFire(f, 'backdrop');
                            }}
                          />
                        </label>
                        {editingTitle.backdropUrl?.trim() && (
                          <button
                            type="button"
                            onClick={() => setEditingTitle((p) => ({ ...p, backdropUrl: '' }))}
                            className="inline-flex h-8 items-center rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={editingTitle.backdropUrl || ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const cleaned =
                        /google\.[^/]+\/(?:imgres|url)/i.test(raw)
                          ? resolvePosterImageSrc(raw) || raw
                          : raw;
                      setEditingTitle((p) => ({ ...p, backdropUrl: cleaned }));
                    }}
                    placeholder="Cyangwa shyiramo link ya Banner: https://... (optional)"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                  {editingTitle.backdropUrl?.trim() && (
                    <p
                      className={`text-[11px] font-medium ${
                        backdropPreviewFailed || !resolvePosterImageSrc(editingTitle.backdropUrl)
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {backdropPreviewFailed || !resolvePosterImageSrc(editingTitle.backdropUrl)
                        ? "Link ya banner ntiyabashije gufunguka."
                        : 'Banner imeze neza.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Video URL (MP4, HLS .m3u8, MediaFire, Google Drive, YouTube) or Upload
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={editingTitle.videoSources?.[0]?.url || ''}
                      onChange={(e) =>
                        setEditingTitle((p) => ({
                          ...p,
                          videoSources: [
                            {
                              ...(p.videoSources?.[0] || { quality: '1080p HD', url: '' }),
                              url: e.target.value,
                            },
                          ],
                        }))
                      }
                      placeholder="https://... or /api/mediafire/stream/..."
                      className="h-10 min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                    />
                    <input
                      type="number"
                      min={1}
                      value={editingTitle.videoSources?.[0]?.sizeMb ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const num = raw ? Number(raw) : undefined;
                        setEditingTitle((p) => ({
                          ...p,
                          videoSources: [
                            {
                              ...(p.videoSources?.[0] || { quality: '1080p HD', url: '' }),
                              sizeMb: num && Number.isFinite(num) && num > 0 ? Math.round(num) : undefined,
                            },
                          ],
                        }));
                      }}
                      placeholder="MB"
                      title="File size in MB (Data Saver)"
                      className="h-10 w-20 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none"
                    />
                    <label className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E50914]/30 bg-red-50 px-3.5 text-xs font-semibold text-[#E50914] cursor-pointer hover:bg-red-100 whitespace-nowrap">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{data.cloudStatus.connected ? 'Upload Local (R2)' : 'Local MP4'}</span>
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        disabled={uploadingFile}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) void handleUploadMedia(f, 'video');
                        }}
                      />
                    </label>
                    {data.mediafireStatus?.configured && (
                      <label className="inline-flex h-10 items-center rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-800 cursor-pointer hover:bg-sky-100 whitespace-nowrap">
                        MediaFire
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          disabled={uploadingFile}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) void handleUploadToMediaFire(f, 'video');
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Movie Download URL (For TV Series, use Episode Download URL below)
                </label>
                <input
                  type="text"
                  value={editingTitle.downloadUrl || ''}
                  onChange={(e) => setEditingTitle((p) => ({ ...p, downloadUrl: e.target.value }))}
                  placeholder="https://www.mediafire.com/file/... or https://..."
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>

              {uploadingFile && !activeUploadKey?.startsWith('ep-') && (
                <div className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-900">
                    <span className="truncate">{uploadTargetLabel || 'Uploading media...'}</span>
                    <span className="font-mono font-semibold text-[#E50914] tabular-nums shrink-0">
                      {uploadProgress}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-red-200">
                    <div
                      className="h-full bg-[#E50914] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  {uploadStatsText && (
                    <p className="font-mono text-[11px] text-slate-600 tabular-nums">{uploadStatsText}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-200/80 pt-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                      <Bell className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                      {notificationPermission === 'granted'
                        ? 'Phone alerts ON — you will see progress & completion alerts.'
                        : notificationPermission === 'denied'
                          ? 'Notifications blocked in browser settings (Chrome → Site Settings → Notifications).'
                          : notificationPermission === 'unsupported'
                            ? 'This browser does not support phone notifications.'
                            : 'Turn on phone alerts to track this upload when you switch apps.'}
                    </span>
                    {notificationPermission === 'default' && (
                      <button
                        type="button"
                        onClick={() => void requestNotificationPermission()}
                        className="h-7 shrink-0 rounded-md bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Enable Alerts
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Series Seasons Builder */}
              {editingTitle.type === 'series' && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-800 uppercase">
                      Seasons & Episodes ({editingTitle.seasons?.length || 0})
                    </h3>
                    <button
                      type="button"
                      onClick={addSeasonToEditing}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Season</span>
                    </button>
                  </div>

                  {(editingTitle.seasons || []).map((season, sIdx) => (
                    <div key={season.id} className="space-y-2 border-t border-slate-200 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Season {season.seasonNumber} ({season.episodes.length} episodes)
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTitle((prev) => {
                                const seasons = [...(prev.seasons || [])];
                                const target = seasons[sIdx];
                                if (!target) return prev;
                                const maxEpNum = target.episodes.reduce(
                                  (m, ep) => Math.max(m, ep.episodeNumber || 0),
                                  0
                                );
                                const epNum = Math.max(target.episodes.length + 1, maxEpNum + 1);
                                seasons[sIdx] = {
                                  ...target,
                                  episodes: [
                                    ...target.episodes,
                                    {
                                      id: `ep_${Date.now()}_${epNum}`,
                                      episodeNumber: epNum,
                                      title: `Episode ${epNum}`,
                                      durationMinutes: 45,
                                      videoSources: [{ quality: '1080p HD', url: '' }],
                                      downloadUrl: '',
                                    },
                                  ],
                                };
                                return { ...prev, seasons };
                              });
                            }}
                            className="text-xs font-semibold text-[#E50914] hover:underline cursor-pointer"
                          >
                            + Add Episode
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTitle((prev) => ({
                                ...prev,
                                seasons: (prev.seasons || []).filter((_, idx) => idx !== sIdx),
                              }));
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove Season</span>
                          </button>
                        </div>
                      </div>

                      {season.episodes.map((ep, eIdx) => {
                        const hasEpisodeVideo = Boolean(ep.videoSources?.[0]?.url?.trim() || ep.bunnyPlayerUrl?.trim());
                        const epUploadKey = `ep-${sIdx}-${eIdx}`;
                        const isUploadingThisEp = uploadingFile && activeUploadKey === epUploadKey;
                        return (
                          <div key={ep.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-900 tabular-nums">
                                  S{season.seasonNumber} · E{ep.episodeNumber}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span
                                  className={`font-semibold ${
                                    hasEpisodeVideo ? 'text-emerald-700' : 'text-amber-600'
                                  }`}
                                >
                                  {hasEpisodeVideo ? 'Video Ready' : 'Needs Video / Link'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTitle((prev) => {
                                    const seasons = (prev.seasons || []).map((s, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...s,
                                            episodes: s.episodes
                                              .filter((_, epi) => epi !== eIdx)
                                              .map((item, epi) => ({
                                                ...item,
                                                episodeNumber: epi + 1,
                                              })),
                                          }
                                        : s
                                    );
                                    return { ...prev, seasons };
                                  });
                                }}
                                aria-label={`Delete Episode ${ep.episodeNumber}`}
                                className="inline-flex items-center gap-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>

                            {/* Row 1: Episode Title & Size (MB) */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <input
                                type="text"
                                value={ep.title}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditingTitle((prev) => ({
                                    ...prev,
                                    seasons: (prev.seasons || []).map((s, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...s,
                                            episodes: s.episodes.map((item, epi) =>
                                              epi === eIdx ? { ...item, title: val } : item
                                            ),
                                          }
                                        : s
                                    ),
                                  }));
                                }}
                                placeholder={`Episode ${ep.episodeNumber} title`}
                                className="h-9 sm:col-span-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none"
                              />
                              <input
                                type="number"
                                min={1}
                                value={ep.videoSources?.[0]?.sizeMb ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  const num = raw ? Number(raw) : undefined;
                                  setEditingTitle((prev) => ({
                                    ...prev,
                                    seasons: (prev.seasons || []).map((s, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...s,
                                            episodes: s.episodes.map((item, epi) =>
                                              epi === eIdx
                                                ? {
                                                    ...item,
                                                    videoSources: [
                                                      {
                                                        ...(item.videoSources?.[0] || {
                                                          quality: '1080p HD',
                                                          url: '',
                                                        }),
                                                        sizeMb:
                                                          num && Number.isFinite(num) && num > 0
                                                            ? Math.round(num)
                                                            : undefined,
                                                      },
                                                    ],
                                                  }
                                                : item
                                            ),
                                          }
                                        : s
                                    ),
                                  }));
                                }}
                                placeholder="Size (MB)"
                                title="Episode size in MB (Data Saver)"
                                className="h-9 sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-[#E50914] focus:outline-none"
                              />
                            </div>

                            {/* Row 2: Video Link URL + Direct Local Video (R2) Upload */}
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={ep.videoSources?.[0]?.url || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditingTitle((prev) => ({
                                    ...prev,
                                    seasons: (prev.seasons || []).map((s, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...s,
                                            episodes: s.episodes.map((item, epi) =>
                                              epi === eIdx
                                                ? {
                                                    ...item,
                                                    videoSources: [
                                                      {
                                                        ...(item.videoSources?.[0] || {
                                                          quality: '1080p HD',
                                                          url: '',
                                                        }),
                                                        url: val,
                                                      },
                                                    ],
                                                  }
                                                : item
                                            ),
                                          }
                                        : s
                                    ),
                                  }));
                                }}
                                placeholder="Video Link (MP4, HLS, YouTube, Drive, R2...)"
                                className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none"
                              />
                              <label className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#E50914] px-3.5 text-xs font-semibold text-white cursor-pointer hover:bg-[#c80812] whitespace-nowrap">
                                <Upload className="h-3.5 w-3.5" />
                                <span>{data.cloudStatus.connected ? 'Upload Local (R2)' : 'Upload Local Video'}</span>
                                <input
                                  type="file"
                                  accept="video/*"
                                  className="hidden"
                                  disabled={uploadingFile}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (f) {
                                      void handleUploadMedia(f, {
                                        kind: 'episode',
                                        seasonIdx: sIdx,
                                        epIdx: eIdx,
                                      });
                                    }
                                  }}
                                />
                              </label>
                              {data.mediafireStatus?.configured && (
                                <label className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-800 cursor-pointer hover:bg-sky-100 whitespace-nowrap">
                                  MediaFire
                                  <input
                                    type="file"
                                    accept="video/*"
                                    className="hidden"
                                    disabled={uploadingFile}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      if (f) {
                                        void handleUploadToMediaFire(f, {
                                          kind: 'episode',
                                          seasonIdx: sIdx,
                                          epIdx: eIdx,
                                        });
                                      }
                                    }}
                                  />
                                </label>
                              )}
                            </div>

                            {isUploadingThisEp && (
                              <div className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-2.5">
                                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-900">
                                  <span className="truncate">{uploadTargetLabel}</span>
                                  <span className="font-mono font-semibold text-[#E50914] tabular-nums shrink-0">
                                    {uploadProgress}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-red-200">
                                  <div
                                    className="h-full bg-[#E50914] transition-all duration-150"
                                    style={{ width: `${uploadProgress}%` }}
                                  />
                                </div>
                                {uploadStatsText && (
                                  <p className="font-mono text-[10px] text-slate-600 tabular-nums">
                                    {uploadStatsText}
                                  </p>
                                )}
                                {notificationPermission !== 'granted' &&
                                  notificationPermission !== 'unsupported' && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-200/80 pt-1.5">
                                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-700">
                                        <Bell className="h-3 w-3 text-amber-600 shrink-0" aria-hidden="true" />
                                        {notificationPermission === 'denied'
                                          ? 'Alerts blocked in Chrome Site Settings.'
                                          : 'Enable phone alerts for this upload.'}
                                      </span>
                                      {notificationPermission === 'default' && (
                                        <button
                                          type="button"
                                          onClick={() => void requestNotificationPermission()}
                                          className="h-6 shrink-0 rounded-md bg-slate-900 px-2 text-[10px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                                        >
                                          Enable Alerts
                                        </button>
                                      )}
                                    </div>
                                  )}
                              </div>
                            )}

                            {/* Row 3: Optional Bunny Player URL & Download Link */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={ep.bunnyPlayerUrl || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditingTitle((prev) => ({
                                    ...prev,
                                    seasons: (prev.seasons || []).map((s, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...s,
                                            episodes: s.episodes.map((item, epi) =>
                                              epi === eIdx ? { ...item, bunnyPlayerUrl: val } : item
                                            ),
                                          }
                                        : s
                                    ),
                                  }));
                                }}
                                placeholder="Bunny Player URL (optional embed)"
                                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none"
                              />
                              <input
                                type="text"
                                value={ep.downloadUrl || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditingTitle((prev) => ({
                                    ...prev,
                                    seasons: (prev.seasons || []).map((s, idx) =>
                                      idx === sIdx
                                        ? {
                                            ...s,
                                            episodes: s.episodes.map((item, epi) =>
                                              epi === eIdx ? { ...item, downloadUrl: val } : item
                                            ),
                                          }
                                        : s
                                    ),
                                  }));
                                }}
                                placeholder="Download URL (optional link)"
                                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  {(!editingTitle.seasons || editingTitle.seasons.length === 0) && (
                    <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-4 text-center text-xs text-slate-600">
                      Nta season irimo. Kanda <strong>+ Add Season</strong> hejuru kugira ngo ushyiremo Episodes.
                    </p>
                  )}
                </div>
              )}

              {/* Director, Cast & Crew */}
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <h3 className="text-xs font-bold text-slate-800 uppercase">
                    Director, Cast &amp; Crew (Optional)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Agaragara kuri paji ya Watch Movie (nka Cast, Crew, Director, Runtime, Year).
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Director
                  </label>
                  <input
                    type="text"
                    value={editingTitle.director || ''}
                    onChange={(e) => setEditingTitle((p) => ({ ...p, director: e.target.value }))}
                    placeholder="e.g. Oriol Paulo"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none"
                  />
                </div>

                {/* Cast List */}
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Cast ({editingTitle.cast?.length || 0})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTitle((p) => ({
                          ...p,
                          cast: [...(p.cast || []), { name: '', character: '', photoUrl: '' }],
                        }))
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Cast</span>
                    </button>
                  </div>
                  {(editingTitle.cast || []).map((member, idx) => {
                    const thumbKey = `cast-${idx}`;
                    const resolvedPhoto = resolvePosterImageSrc(member.photoUrl);
                    const hasValidThumb = Boolean(resolvedPhoto && !failedCreditThumbs[thumbKey]);
                    return (
                      <div key={thumbKey} className="rounded-lg border border-slate-200 bg-white p-2 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={member.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditingTitle((p) => ({
                                ...p,
                                cast: (p.cast || []).map((c, i) => (i === idx ? { ...c, name: val } : c)),
                              }));
                            }}
                            placeholder="Actor name"
                            className="h-8 sm:col-span-6 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                          />
                          <input
                            type="text"
                            value={member.character || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditingTitle((p) => ({
                                ...p,
                                cast: (p.cast || []).map((c, i) => (i === idx ? { ...c, character: val } : c)),
                              }));
                            }}
                            placeholder="Character / role"
                            className="h-8 sm:col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                          />
                          <button
                            type="button"
                            aria-label="Remove cast member"
                            onClick={() =>
                              setEditingTitle((p) => ({
                                ...p,
                                cast: (p.cast || []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="inline-flex h-8 sm:col-span-1 items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-400">
                            {hasValidThumb ? (
                              <img
                                src={resolvedPhoto}
                                alt={member.name || 'Cast'}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedCreditThumbs((prev) => ({ ...prev, [thumbKey]: true }))
                                }
                                className="h-full w-full object-cover object-top"
                              />
                            ) : member.photoUrl?.trim() ? (
                              <span className="text-red-500">ERR</span>
                            ) : (
                              (member.name || '?').slice(0, 1).toUpperCase()
                            )}
                          </div>
                          <input
                            type="text"
                            value={member.photoUrl || ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const resolved = resolvePosterImageSrc(raw);
                              const val = resolved && raw.includes('google.') ? resolved : raw;
                              setFailedCreditThumbs((prev) => ({ ...prev, [thumbKey]: false }));
                              setEditingTitle((p) => ({
                                ...p,
                                cast: (p.cast || []).map((c, i) => (i === idx ? { ...c, photoUrl: val } : c)),
                              }));
                            }}
                            placeholder="Photo URL or upload from device"
                            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                          />
                          <label className="inline-flex h-8 shrink-0 items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer">
                            Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                if (f) void handleUploadMedia(f, { kind: 'cast', idx });
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Crew List */}
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Crew ({editingTitle.crew?.length || 0})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTitle((p) => ({
                          ...p,
                          crew: [...(p.crew || []), { name: '', role: '', photoUrl: '' }],
                        }))
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Crew</span>
                    </button>
                  </div>
                  {(editingTitle.crew || []).map((member, idx) => {
                    const thumbKey = `crew-${idx}`;
                    const resolvedPhoto = resolvePosterImageSrc(member.photoUrl);
                    const hasValidThumb = Boolean(resolvedPhoto && !failedCreditThumbs[thumbKey]);
                    return (
                      <div key={thumbKey} className="rounded-lg border border-slate-200 bg-white p-2 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={member.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditingTitle((p) => ({
                                ...p,
                                crew: (p.crew || []).map((c, i) => (i === idx ? { ...c, name: val } : c)),
                              }));
                            }}
                            placeholder="Name"
                            className="h-8 sm:col-span-6 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                          />
                          <input
                            type="text"
                            value={member.role || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditingTitle((p) => ({
                                ...p,
                                crew: (p.crew || []).map((c, i) => (i === idx ? { ...c, role: val } : c)),
                              }));
                            }}
                            placeholder="Job (Director, Writer...)"
                            className="h-8 sm:col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                          />
                          <button
                            type="button"
                            aria-label="Remove crew member"
                            onClick={() =>
                              setEditingTitle((p) => ({
                                ...p,
                                crew: (p.crew || []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="inline-flex h-8 sm:col-span-1 items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-400">
                            {hasValidThumb ? (
                              <img
                                src={resolvedPhoto}
                                alt={member.name || 'Crew'}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedCreditThumbs((prev) => ({ ...prev, [thumbKey]: true }))
                                }
                                className="h-full w-full object-cover object-top"
                              />
                            ) : member.photoUrl?.trim() ? (
                              <span className="text-red-500">ERR</span>
                            ) : (
                              (member.name || '?').slice(0, 1).toUpperCase()
                            )}
                          </div>
                          <input
                            type="text"
                            value={member.photoUrl || ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const resolved = resolvePosterImageSrc(raw);
                              const val = resolved && raw.includes('google.') ? resolved : raw;
                              setFailedCreditThumbs((prev) => ({ ...prev, [thumbKey]: false }));
                              setEditingTitle((p) => ({
                                ...p,
                                crew: (p.crew || []).map((c, i) => (i === idx ? { ...c, photoUrl: val } : c)),
                              }));
                            }}
                            placeholder="Photo URL or upload from device"
                            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                          />
                          <label className="inline-flex h-8 shrink-0 items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer">
                            Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                if (f) void handleUploadMedia(f, { kind: 'crew', idx });
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SEO URL & Player Skip Timings */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-800">
                  SEO URL & Player Skip Timings (Optional)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">URL Slug</label>
                    <input
                      type="text"
                      value={editingTitle.slug || ''}
                      onChange={(e) => setEditingTitle((p) => ({ ...p, slug: e.target.value }))}
                      placeholder="e.g. kigali-shadow"
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">Skip Recap (s)</label>
                    <input
                      type="number"
                      value={editingTitle.skipRecapSeconds || 0}
                      onChange={(e) =>
                        setEditingTitle((p) => ({ ...p, skipRecapSeconds: Number(e.target.value) }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">Skip Intro (s)</label>
                    <input
                      type="number"
                      value={editingTitle.skipIntroSeconds || 0}
                      onChange={(e) =>
                        setEditingTitle((p) => ({ ...p, skipIntroSeconds: Number(e.target.value) }))
                      }
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Placement Flags */}
              <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
                {[
                  { key: 'isPublished', label: 'Published' },
                  { key: 'isSpotlight', label: 'Hero Spotlight' },
                  { key: 'isTrending', label: 'Trending' },
                  { key: 'isLatest', label: 'Latest' },
                  { key: 'isPopular', label: 'Popular' },
                ].map((flag) => (
                  <label key={flag.key} className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingTitle[flag.key as keyof TitleItem])}
                      onChange={(e) =>
                        setEditingTitle((p) => ({ ...p, [flag.key]: e.target.checked }))
                      }
                      className="accent-[#E50914]"
                    />
                    <span>{flag.label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={savingTitle}
                className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white hover:bg-[#c80812] disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {savingTitle ? 'Saving...' : editingTitle.id ? 'Update Title' : 'Publish Title'}
              </button>
            </form>

            {/* Existing Titles Table */}
            <div className="space-y-3 lg:col-span-5">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Existing Catalog ({data.titles.length})
              </h2>
              <div className="space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
                {data.titles.map((t) => {
                  const hasPlaceholder = (t.videoSources || []).some((s) =>
                    (s.url || '').trim().startsWith('kega://')
                  );
                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-display text-sm font-bold text-slate-900 truncate">{t.title}</p>
                          {hasPlaceholder && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Preview URL
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {t.type} · {t.year} · {(t.accessTier || 'public').toUpperCase()} · {t.views ?? 0} views
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditTitle(t)}
                        className="h-8 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTitle(t.id)}
                        aria-label={`Delete ${t.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: INTERPRETERS */}
        {tab === 'interpreters' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={(e) => void handleSaveNarrator(e)}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {editingNarrator ? `Edit: ${editingNarrator.name}` : 'Add / Update Interpreter'}
                </h2>
                {editingNarrator && (
                  <button
                    type="button"
                    onClick={cancelEditNarrator}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                placeholder="Interpreter Name (e.g. Rocky Kimomo)"
                value={narName}
                onChange={(e) => setNarName(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
              />
              <input
                type="text"
                placeholder="Handle (e.g. @rocky)"
                value={narHandle}
                onChange={(e) => setNarHandle(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
              />
              <input
                type="text"
                placeholder="Specialty Genres (e.g. Action, Sci-Fi)"
                value={narGenres}
                onChange={(e) => setNarGenres(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
              />
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Avatar Photo URL (direct image, Google Images, or Google Drive)"
                    value={narAvatarUrl}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const resolved = resolvePosterImageSrc(raw);
                      setNarAvatarUrl(resolved && raw.includes('google.') ? resolved : raw);
                    }}
                    className="h-10 min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                  <label className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 cursor-pointer hover:bg-slate-100">
                    Local
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleUploadMedia(f, 'avatar');
                      }}
                    />
                  </label>
                  <label className="inline-flex h-10 items-center rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-800 cursor-pointer hover:bg-sky-100">
                    MediaFire
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleUploadToMediaFire(f, 'avatar');
                      }}
                    />
                  </label>
                </div>

                {narAvatarUrl.trim() && (
                  <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-200">
                      {!narAvatarPreviewFailed ? (
                        <img
                          src={resolvePosterImageSrc(narAvatarUrl) || narAvatarUrl}
                          alt="Interpreter avatar preview"
                          referrerPolicy="no-referrer"
                          onError={() => setNarAvatarPreviewFailed(true)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-red-600">
                          ERR
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-slate-700">
                        {narAvatarPreviewFailed
                          ? 'Photo failed to load — upload from device or paste a direct image URL'
                          : 'Photo preview ready'}
                      </p>
                      <p className="truncate text-[10px] text-slate-500">
                        {resolvePosterImageSrc(narAvatarUrl) || narAvatarUrl}
                      </p>
                    </div>
                  </div>
                )}
              </div>
              <textarea
                rows={3}
                placeholder="Description / Short bio..."
                value={narBio}
                onChange={(e) => setNarBio(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
              />
              <button
                type="submit"
                className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white hover:bg-[#c80812] cursor-pointer shadow-xs"
              >
                {editingNarrator ? 'Update Interpreter' : 'Save Interpreter'}
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Interpreters ({data.narrators.length})
              </h2>
              {data.narrators.map((n) => {
                const thumbUrl = resolvePosterImageSrc(n.avatarUrl);
                return (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                        {thumbUrl && !failedNarAvatarIds[n.id] ? (
                          <img
                            src={thumbUrl}
                            alt={n.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedNarAvatarIds((prev) => ({ ...prev, [n.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-full w-full items-center justify-center text-xs font-bold text-white"
                            style={{ backgroundColor: n.accentColor || '#E50914' }}
                          >
                            {(n.name || 'KA').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-slate-900 truncate">
                          {n.name} <span className="text-xs font-normal text-slate-500">{n.handle}</span>
                        </p>
                        <p className="text-xs text-slate-600 truncate">
                          {(Array.isArray(n.specialtyGenres) ? n.specialtyGenres : []).join(' · ')}
                        </p>
                        {n.bio && (
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{n.bio}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditNarrator(n)}
                        className="h-8 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm(`Delete interpreter "${n.name}"?`)) return;
                          void apiRequest(`/api/admin/narrators/${n.id}`, { method: 'DELETE' }).then(() => {
                            if (editingNarrator?.id === n.id) cancelEditNarrator();
                            return Promise.all([loadOverview(), onCatalogMutated()]);
                          });
                        }}
                        className="h-8 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: MEDIA & CLOUD STORAGE */}
        {tab === 'uploads' && (
          <div className="space-y-6">
            {/* Primary: Cloudflare R2 Direct Upload */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Cloud className="h-5 w-5 text-[#E50914]" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Cloudflare R2 Direct Upload
                    </h2>
                    <p className="text-xs text-slate-600">
                      Upload movies, episodes, posters, and banners directly to Cloudflare R2 — ready to stream immediately.
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                    data.cloudStatus.connected
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 bg-slate-50 text-slate-700'
                  }`}
                >
                  {data.cloudStatus.connected
                    ? `Connected: ${data.cloudStatus.bucket}`
                    : 'Local Server Storage (data/uploads)'}
                </span>
              </div>

              {data.cloudStatus.error && (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {data.cloudStatus.error}
                </p>
              )}

              <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-red-300 bg-red-50/40 p-8 text-center hover:border-[#E50914] transition-colors cursor-pointer">
                <Upload className="h-7 w-7 text-[#E50914]" />
                <span className="mt-2 text-sm font-semibold text-slate-900">
                  Click to upload MP4 movie, Episode, or Poster directly to R2
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  Large MP4 files split into 8 MB chunks automatically and play immediately after upload.
                </span>
                <input
                  type="file"
                  accept="video/*,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadMedia(f);
                  }}
                />
              </label>

              {uploadingFile && (
                <div className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-900">
                    <span className="truncate">{uploadTargetLabel || 'Uploading to R2...'}</span>
                    <span className="font-mono font-semibold text-[#E50914] tabular-nums shrink-0">
                      {uploadProgress}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-red-200">
                    <div
                      className="h-full bg-[#E50914] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  {uploadStatsText && (
                    <p className="font-mono text-[11px] text-slate-600 tabular-nums">{uploadStatsText}</p>
                  )}
                </div>
              )}

              {/* Phone Notification Alert Toggle & Persistent Upload Queue */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-700 min-w-0">
                  <Bell className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                  <span className="font-medium">
                    {notificationPermission === 'granted'
                      ? 'Phone alerts ON — you will get notified when uploads finish.'
                      : notificationPermission === 'denied'
                        ? 'Phone notifications are blocked in browser settings.'
                        : 'Enable phone notifications to see upload progress when you switch apps.'}
                  </span>
                </div>
                {notificationPermission === 'default' && (
                  <button
                    type="button"
                    onClick={() => void requestNotificationPermission()}
                    className="h-8 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Enable Alerts
                  </button>
                )}
              </div>

              {uploadJobs.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 uppercase">
                      Background &amp; Recent Uploads ({uploadJobs.length})
                    </p>
                    {uploadJobs.some((j) => j.status !== 'uploading') && (
                      <button
                        type="button"
                        onClick={clearFinishedJobs}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        Clear Done
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {uploadJobs.map((job) => (
                      <div
                        key={job.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-900 truncate">
                            {job.labelPrefix}: {job.fileName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {job.status === 'uploading'
                              ? `${job.percent}% · ${job.statsText}`
                              : job.status === 'completed'
                                ? `Completed · ${job.statsText}`
                                : job.error || job.statsText}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                              job.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : job.status === 'uploading'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {job.status}
                          </span>
                          {job.status === 'completed' && job.url && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(job.url!).catch(() => {});
                                setCopiedUploadId(job.id);
                                window.setTimeout(
                                  () => setCopiedUploadId((p) => (p === job.id ? null : p)),
                                  1800
                                );
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {copiedUploadId === job.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  <span>Copy Link</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Optional MediaFire Panel (shown only when configured) */}
            {(mediafireDetailStatus || data.mediafireStatus)?.configured && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <HardDrive className="h-5 w-5 text-sky-600" />
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        MediaFire Cloud Storage (API v1.5)
                      </h2>
                      <p className="text-xs text-slate-600">
                        Server-side authenticated uploads, direct stream resolver, and download links.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {(() => {
                      const mf = mediafireDetailStatus || data.mediafireStatus;
                      if (mf?.connected) {
                        return (
                          <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                            Connected: {mf.email}
                          </span>
                        );
                      }
                      return (
                        <span className="rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                          Auth Failed
                        </span>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => void loadMediaFireStatus()}
                      disabled={loadingMediaFire}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingMediaFire ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {(() => {
                  const mf = mediafireDetailStatus || data.mediafireStatus;
                  if (mf?.error) {
                    return (
                      <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800">
                        MediaFire API error: {mf.error}
                      </div>
                    );
                  }
                  if (mf?.connected) {
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                        <div>
                          <p className="text-slate-500">Account</p>
                          <p className="font-semibold text-slate-900">{mf.displayName || mf.email}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">Storage Used</p>
                          <p className="font-semibold text-slate-900 tabular-nums">
                            {formatBytes(mf.usedStorageBytes || 0)}
                            {mf.storageLimitBytes ? ` / ${formatBytes(mf.storageLimitBytes)}` : ''}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Plan Tier</p>
                          <p className="font-semibold text-slate-900">
                            {mf.isPremium ? 'Premium (Direct Links Enabled)' : 'Standard Account'}
                          </p>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sky-300 bg-sky-50/60 p-6 text-center hover:border-sky-500 cursor-pointer">
                  <Upload className="h-6 w-6 text-sky-600" />
                  <span className="mt-2 text-sm font-semibold text-slate-900">
                    Upload Movie, Episode, or Poster to MediaFire
                  </span>
                  <span className="mt-1 text-xs text-slate-600">
                    MP4, WebM, MOV, JPG, PNG, WebP (up to 250 MB). Automatically extracts QuickKey &
                    links.
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadToMediaFire(f, 'standalone');
                    }}
                  />
                </label>

                {lastMediaFireUpload && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs space-y-1.5">
                    <p className="font-semibold text-emerald-900">
                      Uploaded to MediaFire: {lastMediaFireUpload.record.originalName} (
                      {formatBytes(lastMediaFireUpload.record.sizeBytes)})
                    </p>
                    <p className="font-mono text-slate-700">
                      QuickKey: {lastMediaFireUpload.quickKey} · Status:{' '}
                      {lastMediaFireUpload.directStreamingSupported
                        ? 'Direct Stream + Download Ready'
                        : 'Download Link Only (Direct Stream Unavailable on Account/Link)'}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => applyMediaRecordToEditingTitle(lastMediaFireUpload.record)}
                        className="h-8 rounded-lg bg-[#E50914] px-3 text-xs font-semibold text-white cursor-pointer hover:bg-[#c80812]"
                      >
                        Attach to Catalog Editor
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MediaFire Remote Folder Contents */}
            {remoteMediaFireFiles.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Remote MediaFire Account Files ({remoteMediaFireFiles.length})
                </h3>
                {remoteMediaFireFiles.map((rf) => (
                  <div
                    key={rf.quickKey}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{rf.filename}</p>
                      <p className="font-mono text-xs text-slate-600">
                        QuickKey: {rf.quickKey} · {formatBytes(rf.sizeBytes)} · {rf.mimeType}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRefreshMediaFireLinks(rf.quickKey)}
                        disabled={refreshingQuickKey === rf.quickKey}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-medium text-sky-800 hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            refreshingQuickKey === rf.quickKey ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Sync / Refresh Links</span>
                      </button>
                      {pendingDeleteQuickKey === rf.quickKey ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleConfirmDeleteMediaFire(rf.quickKey)}
                            disabled={deletingQuickKey === rf.quickKey}
                            className="h-8 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            {deletingQuickKey === rf.quickKey ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteQuickKey(null)}
                            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteQuickKey(rf.quickKey)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Remote</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Database Media Registry */}
            <div className="space-y-2.5">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Media Registry ({data.mediaFiles.length})
              </h3>
              {data.mediaFiles.map((m) => {
                const isMf = m.storageProvider === 'mediafire' && m.remoteId;
                const displayUrl = isMf
                  ? m.streamUrl || m.downloadUrl || `/api/mediafire/download/${m.remoteId}`
                  : `/api/media/${m.id}`;

                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">{m.originalName}</p>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-700">
                          {m.storageProvider || 'local'}
                        </span>
                        {(m.storageProvider || 'local') === 'local' && m.availableOnDisk === false && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-800">
                            Missing on Disk
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-xs text-slate-600 break-all">
                        {displayUrl} · {formatBytes(m.sizeBytes)} · {m.mimeType}
                        {isMf ? ` · QuickKey: ${m.remoteId}` : ''}
                      </p>
                      {isMf && !m.streamUrl && (
                        <p className="text-[11px] text-amber-800">
                          Direct streaming link not active — use Refresh Links or Download URL.
                        </p>
                      )}
                      {(m.storageProvider || 'local') === 'local' && m.availableOnDisk === false && (
                        <p className="text-[11px] text-amber-800">
                          File binary not found in server uploads directory (record preserved; re-upload or migrate to MediaFire/R2).
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => applyMediaRecordToEditingTitle(m)}
                        className="h-8 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        {m.mimeType.startsWith('image/') ? 'Use as Poster' : 'Use as Movie Video'}
                      </button>

                      {isMf && m.remoteId && (
                        <>
                          {m.downloadUrl && (
                            <a
                              href={resolveApiUrl(m.downloadUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-100"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Download</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRefreshMediaFireLinks(m.remoteId!)}
                            disabled={refreshingQuickKey === m.remoteId}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-xs font-medium text-sky-800 hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${
                                refreshingQuickKey === m.remoteId ? 'animate-spin' : ''
                              }`}
                            />
                            <span>Refresh</span>
                          </button>

                          {pendingDeleteQuickKey === m.remoteId ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleConfirmDeleteMediaFire(m.remoteId!)}
                                disabled={deletingQuickKey === m.remoteId}
                                className="h-8 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                              >
                                {deletingQuickKey === m.remoteId ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteQuickKey(null)}
                                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteQuickKey(m.remoteId!)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-medium text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete Remote</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: USERS & VIP REQUESTS */}
        {tab === 'users' && (() => {
          const activeVipCount = data.users.filter((u) => u.vipStatus === 'active').length;
          const pendingRequestsCount = data.vipRequests.filter((r) => r.status === 'pending').length;
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <p className="text-xs font-medium text-slate-500">Total Members</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                    {data.users.length}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-5 shadow-xs">
                  <p className="text-xs font-medium text-amber-800">Active VIP Members</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-amber-950 tabular-nums">
                    {activeVipCount}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/60 p-5 shadow-xs">
                  <p className="text-xs font-medium text-red-700">Pending VIP Requests</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#E50914] tabular-nums">
                    {pendingRequestsCount}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                <div className="space-y-3">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    VIP Requests ({data.vipRequests.length})
                  </h2>
                  {data.vipRequests.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-xs">
                      No pending VIP requests.
                    </p>
                  ) : (
                    data.vipRequests.map((vr) => (
                      <div
                        key={vr.id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {vr.userName} · <span className="capitalize">{vr.plan}</span>
                          </p>
                          <p className="text-xs text-slate-600 font-mono tabular-nums break-all">
                            Ref: {vr.paymentReference} · Status: {vr.status}
                          </p>
                        </div>
                        {vr.status === 'pending' && (
                          <div className="flex gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void apiRequest(`/api/admin/vip-requests/${vr.id}/resolve`, {
                                  method: 'POST',
                                  body: JSON.stringify({ action: 'approve' }),
                                }).then(() => loadOverview())
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void apiRequest(`/api/admin/vip-requests/${vr.id}/resolve`, {
                                  method: 'POST',
                                  body: JSON.stringify({ action: 'reject' }),
                                }).then(() => loadOverview())
                              }
                              className="inline-flex h-8 items-center rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-3">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Registered Accounts ({data.users.length})
                  </h2>
                  {data.users.map((u) => (
                    <div
                      key={u.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{u.name}</p>
                        <p className="text-xs text-slate-600 break-all">
                          {u.email} · {u.role} · VIP: {u.vipStatus} · {u.status}
                        </p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void apiRequest(`/api/admin/users/${u.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                vipStatus: u.vipStatus === 'active' ? 'none' : 'active',
                              }),
                            }).then(() => loadOverview())
                          }
                          className={`h-8 rounded-lg px-3 text-xs font-semibold cursor-pointer transition-colors ${
                            u.vipStatus === 'active'
                              ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                              : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          {u.vipStatus === 'active' ? 'Remove VIP' : 'Grant VIP'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 5: SETTINGS & CATALOG MIGRATION */}
        {tab === 'topten' && (
          <AdminTopTenTab
            titles={data.titles}
            narrators={data.narrators}
            settings={data.settings}
            onSaved={async (msg) => {
              setStatusMsg(msg);
              setErrorMsg(null);
              await Promise.all([loadOverview(), onCatalogMutated()]);
            }}
            onError={(msg) => setErrorMsg(msg)}
          />
        )}

        {tab === 'settings' && settingsDraft && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={(e) => void handleSaveSettings(e)}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-6"
            >
              <h2 className="font-display text-xl font-bold text-slate-900">Platform Settings</h2>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Site Name</label>
                <input
                  type="text"
                  value={settingsDraft.siteName}
                  onChange={(e) => setSettingsDraft((s) => (s ? { ...s, siteName: e.target.value } : s))}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">WhatsApp Support URL</label>
                <input
                  type="text"
                  value={settingsDraft.whatsappUrl || ''}
                  onChange={(e) => setSettingsDraft((s) => (s ? { ...s, whatsappUrl: e.target.value } : s))}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  WhatsApp Channel URL (Banner Strip Below Hero)
                </label>
                <input
                  type="text"
                  value={settingsDraft.whatsappChannelUrl || ''}
                  onChange={(e) =>
                    setSettingsDraft((s) => (s ? { ...s, whatsappChannelUrl: e.target.value } : s))
                  }
                  placeholder="https://whatsapp.com/channel/..."
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  WhatsApp Channel Banner Text
                </label>
                <input
                  type="text"
                  value={settingsDraft.whatsappChannelText || ''}
                  onChange={(e) =>
                    setSettingsDraft((s) => (s ? { ...s, whatsappChannelText: e.target.value } : s))
                  }
                  placeholder="Kurikira WhatsApp Channel yacu umenye filime nshya zikimara kugera ku rubuga"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Instagram URL</label>
                <input
                  type="text"
                  value={settingsDraft.instagramUrl || ''}
                  onChange={(e) => setSettingsDraft((s) => (s ? { ...s, instagramUrl: e.target.value } : s))}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">YouTube URL</label>
                  <input
                    type="text"
                    value={settingsDraft.youtubeUrl || ''}
                    onChange={(e) => setSettingsDraft((s) => (s ? { ...s, youtubeUrl: e.target.value } : s))}
                    placeholder="https://youtube.com/@..."
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">TikTok URL</label>
                  <input
                    type="text"
                    value={settingsDraft.tiktokUrl || ''}
                    onChange={(e) => setSettingsDraft((s) => (s ? { ...s, tiktokUrl: e.target.value } : s))}
                    placeholder="https://tiktok.com/@..."
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Contact Phone</label>
                  <input
                    type="text"
                    value={settingsDraft.contactPhone || ''}
                    onChange={(e) => setSettingsDraft((s) => (s ? { ...s, contactPhone: e.target.value } : s))}
                    placeholder="+250 794 186 614"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Contact Email</label>
                  <input
                    type="email"
                    value={settingsDraft.contactEmail || ''}
                    onChange={(e) => setSettingsDraft((s) => (s ? { ...s, contactEmail: e.target.value } : s))}
                    placeholder="info@kegafilms.net"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900">Signup Email Alerts Test (Brevo / Resend)</p>
                  <p className="text-[11px] text-slate-600">
                    Test whether your Cloudflare <span className="font-mono">BREVO_API_KEY</span> or <span className="font-mono">RESEND_API_KEY</span> and admin email are working live.
                  </p>
                  {emailTestMsg && (
                    <p
                      className={`text-[11px] font-medium pt-1 break-words ${
                        emailTestMsg.ok ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {emailTestMsg.text}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={async () => {
                    setTestingEmail(true);
                    setEmailTestMsg(null);
                    try {
                      const res = await apiRequest<{
                        ok: boolean;
                        provider?: string;
                        sentTo?: string;
                        from?: string;
                        error?: string;
                      }>('/api/admin/email/test', { method: 'POST' });
                      setEmailTestMsg({
                        ok: true,
                        text: `Sent via ${res.provider || 'email'}! Check ${res.sentTo} (and Spam folder). From: ${res.from}`,
                      });
                    } catch (err) {
                      setEmailTestMsg({
                        ok: false,
                        text: err instanceof Error ? err.message : 'Test email failed.',
                      });
                    } finally {
                      setTestingEmail(false);
                    }
                  }}
                  className="h-9 shrink-0 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {testingEmail ? 'Testing...' : 'Send Test Email'}
                </button>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-xs font-bold text-slate-900 uppercase">
                    VIP Pricing & MoMo Pay
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Shown to members on the Upgrade to VIP page before they send payment.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Monthly VIP Price
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.vipMonthlyPrice || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, vipMonthlyPrice: e.target.value } : s))
                      }
                      placeholder="e.g. 2,000 RWF"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Annual VIP Price
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.vipAnnualPrice || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, vipAnnualPrice: e.target.value } : s))
                      }
                      placeholder="e.g. 15,000 RWF"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      MoMo Pay Code or Phone Number
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.vipMomoCode || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, vipMomoCode: e.target.value } : s))
                      }
                      placeholder="e.g. *182*8*1*123456# or 078..."
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      MoMo Account Name
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.vipMomoName || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, vipMomoName: e.target.value } : s))
                      }
                      placeholder="e.g. KEGAFILMS"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    VIP Notice / Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={settingsDraft.vipNoticeText || ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => (s ? { ...s, vipNoticeText: e.target.value } : s))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900"
                  />
                </div>
              </div>
              <div className="space-y-3 rounded-xl border border-amber-300/70 bg-amber-50/70 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900 uppercase">
                      Buy Me a Coffee (MTN MoMo &amp; Airtel Money)
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Shows the support banner and opens the /coffee Mobile Money page. Works directly via MTN/Airtel SIM USSD today, or via live PawaPay push when server secret <span className="font-mono">PAWAPAY_API_TOKEN</span> is configured.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={settingsDraft.supportEnabled !== false}
                      onChange={(e) =>
                        setSettingsDraft((s) =>
                          s ? { ...s, supportEnabled: e.target.checked } : s
                        )
                      }
                      className="h-4 w-4 rounded border-slate-300 accent-amber-500"
                    />
                    Enabled
                  </label>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Banner Headline
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.supportTitle || ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => (s ? { ...s, supportTitle: e.target.value } : s))
                    }
                    placeholder="Welcome to KEGAFILMS — Your support keeps us going!"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      MTN MoMo Number / Code
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.supportMomoNumber || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) =>
                          s ? { ...s, supportMomoNumber: e.target.value } : s
                        )
                      }
                      placeholder="e.g. 0788123456"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Airtel Money Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.supportAirtelNumber || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) =>
                          s ? { ...s, supportAirtelNumber: e.target.value } : s
                        )
                      }
                      placeholder="e.g. 073xxxxxxx"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Account / SIM Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.supportMomoName || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, supportMomoName: e.target.value } : s))
                      }
                      placeholder="e.g. KEGAFILMS"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900 uppercase">
                      Google AdSense & ads.txt
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Banners display only when enabled and paired with real AdSense ad unit slot IDs.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={Boolean(settingsDraft.adsEnabled)}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, adsEnabled: e.target.checked } : s))
                      }
                      className="accent-[#E50914]"
                    />
                    <span>Ads Enabled</span>
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">AdSense Client ID</label>
                  <input
                    type="text"
                    value={settingsDraft.adsenseClientId}
                    onChange={(e) =>
                      setSettingsDraft((s) => (s ? { ...s, adsenseClientId: e.target.value } : s))
                    }
                    placeholder="ca-pub-..."
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      AdSense Banner Slot ID
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.bannerSlotId || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, bannerSlotId: e.target.value } : s))
                      }
                      placeholder="Paste real AdSense slot ID (blank = hidden)"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      AdSense Inline Slot ID
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.inlineSlotId || ''}
                      onChange={(e) =>
                        setSettingsDraft((s) => (s ? { ...s, inlineSlotId: e.target.value } : s))
                      }
                      placeholder="Paste optional inline slot ID"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">ads.txt Content</label>
                  <input
                    type="text"
                    value={settingsDraft.adsTxtContent || ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => (s ? { ...s, adsTxtContent: e.target.value } : s))
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="h-11 w-full rounded-lg bg-[#E50914] text-sm font-semibold text-white hover:bg-[#c80812] cursor-pointer shadow-xs"
              >
                Save Settings
              </button>
            </form>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-6">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-[#E50914]" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Base44 / Catalog Migration & Backup
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#E50914] px-4 text-xs font-semibold text-white hover:bg-[#c80812] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Export Catalog JSON</span>
              </button>
              <textarea
                rows={6}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder='{"titles": [...], "narrators": [...]}'
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => void handleImportJson()}
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                Import Catalog JSON
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
