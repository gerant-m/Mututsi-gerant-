import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Heart,
  Lock,
  MessageSquare,
  Play,
  Reply,
  RotateCcw,
  Send,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CommentItem, Episode, Narrator, PublicUser, SiteSettings, TitleItem } from '../types/cinema';
import { formatDuration, formatTimeClock } from '../utils/formatters';
import {
  deriveMediaFireDownloadUrl,
  parseVideoUrl,
  resolvePosterImageSrc,
  sanitizeMediaUrl,
} from '../utils/videoUrl';
import { FollowInterpreterButton } from './FollowInterpreterButton';
import { MomoSupportBar } from './MomoSupportBar';
import { PosterArtwork } from './PosterArtwork';
import { TitleCard } from './TitleCard';
import { TitleCreditsSection } from './TitleCreditsSection';
import { VideoPlayer } from './VideoPlayer';
import { WatchPartyPanel } from './WatchPartyPanel';

interface TitleDetailViewProps {
  title: TitleItem;
  allTitles: TitleItem[];
  narrators: Narrator[];
  user: PublicUser | null;
  settings?: SiteSettings;
  watchHistory?: Array<{ titleId: string; episodeId?: string; progressSeconds: number; durationSeconds?: number; updatedAt: string }>;
  watchMode?: boolean;
  initialEpisodeId?: string | null;
  onWatchModeChange: (watch: boolean, episodeId?: string | null) => void;
  onClose: () => void;
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onSelectInterpreter: (narratorId: string) => void;
  onToggleMyList: (titleId: string) => void;
  onToggleWatchLater: (titleId: string) => void;
  onRecordView: (titleId: string) => void;
  onRecordProgress: (titleId: string, progressSeconds: number, durationSeconds?: number, episodeId?: string) => void;
  onOpenVipUpgrade: () => void;
  onOpenAccount: () => void;
  onOpenSupport?: () => void;
}

export const TitleDetailView: React.FC<TitleDetailViewProps> = ({
  title,
  allTitles,
  narrators,
  user,
  settings,
  watchHistory = [],
  watchMode = false,
  initialEpisodeId = null,
  onWatchModeChange,
  onClose,
  onSelectTitle,
  onPlayTitle,
  onSelectInterpreter,
  onToggleMyList,
  onToggleWatchLater,
  onRecordView,
  onRecordProgress,
  onOpenVipUpgrade,
  onOpenAccount,
  onOpenSupport,
}) => {
  const [freshTitle, setFreshTitle] = useState<TitleItem>(title);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [engagementBusy, setEngagementBusy] = useState(false);

  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(0);
  const [activeEpisode, setActiveEpisode] = useState<Episode | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [restartSignal, setRestartSignal] = useState(0);
  const [narratorAvatarFailed, setNarratorAvatarFailed] = useState(false);
  const [externalSeekSeconds, setExternalSeekSeconds] = useState<number | null>(null);
  const hostPlaybackRef = useRef<{ seconds: number; isPlaying: boolean }>({
    seconds: 0,
    isPlaying: false,
  });
  const initialPartyCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const code = new URLSearchParams(window.location.search).get('party');
      return code ? code.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  }, []);

  const onRecordViewRef = useRef(onRecordView);
  onRecordViewRef.current = onRecordView;
  const initialEpRef = useRef(initialEpisodeId);
  initialEpRef.current = initialEpisodeId;

  const findSeasonAndEpisode = (
    seasonsList: NonNullable<TitleItem['seasons']>,
    targetEpId?: string | null
  ): { seasonIdx: number; episode: Episode | null } => {
    if (targetEpId) {
      for (let sIdx = 0; sIdx < seasonsList.length; sIdx++) {
        const match = (seasonsList[sIdx].episodes || []).find((ep) => ep.id === targetEpId);
        if (match) return { seasonIdx: sIdx, episode: match };
      }
    }
    return { seasonIdx: 0, episode: seasonsList[0]?.episodes?.[0] || null };
  };

  useEffect(() => {
    setFreshTitle(title);
    const initialSeasons = Array.isArray(title.seasons) ? title.seasons : [];
    const { seasonIdx, episode } = findSeasonAndEpisode(initialSeasons, initialEpRef.current);
    setSelectedSeasonIdx(seasonIdx);
    setActiveEpisode(episode);
    void onRecordViewRef.current(title.id);

    let cancelled = false;
    apiRequest<{ title: TitleItem; comments: CommentItem[] }>(`/api/titles/${title.id}`)
      .then((res) => {
        if (cancelled) return;
        const normalizedSeasons = Array.isArray(res.title.seasons)
          ? res.title.seasons.map((s) => ({
              ...s,
              episodes: Array.isArray(s.episodes)
                ? s.episodes.map((ep) => ({
                    ...ep,
                    videoSources: Array.isArray(ep.videoSources) ? ep.videoSources : [],
                  }))
                : [],
            }))
          : [];
        const normalizedTitle: TitleItem = { ...res.title, seasons: normalizedSeasons };
        setFreshTitle(normalizedTitle);
        setComments(Array.isArray(res.comments) ? res.comments : []);
        if (normalizedTitle.type === 'series') {
          setActiveEpisode((current) => {
            const preferredId = initialEpRef.current || current?.id || null;
            const resolved = findSeasonAndEpisode(normalizedSeasons, preferredId);
            setSelectedSeasonIdx(resolved.seasonIdx);
            return resolved.episode;
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // Only reset viewer state when navigating to a different title ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title.id]);

  useEffect(() => {
    if (!initialEpisodeId || !freshTitle.seasons?.length) return;
    const resolved = findSeasonAndEpisode(freshTitle.seasons, initialEpisodeId);
    if (resolved.episode && resolved.episode.id !== activeEpisode?.id) {
      setSelectedSeasonIdx(resolved.seasonIdx);
      setActiveEpisode(resolved.episode);
    }
  }, [initialEpisodeId, freshTitle.seasons, activeEpisode?.id]);

  const narrator = narrators.find((n) => n.id === freshTitle.narratorId);
  const narratorAvatarSrc = resolvePosterImageSrc(narrator?.avatarUrl);

  useEffect(() => {
    setNarratorAvatarFailed(false);
  }, [narrator?.id, narratorAvatarSrc]);
  const isUserVip =
    Boolean(user && (user.role === 'admin' || user.vipStatus === 'active'));
  const seasons = freshTitle.seasons || [];
  const currentSeason = seasons[selectedSeasonIdx];

  const isLocked =
    freshTitle.type === 'series'
      ? (activeEpisode?.accessTier || freshTitle.accessTier) === 'vip' && !isUserVip
      : freshTitle.accessTier === 'vip' && !isUserVip;

  const activeSources =
    freshTitle.type === 'series' && activeEpisode
      ? activeEpisode.videoSources || []
      : freshTitle.videoSources || [];

  const activeBunnyUrl =
    freshTitle.type === 'series' && activeEpisode
      ? activeEpisode.bunnyPlayerUrl
      : freshTitle.bunnyPlayerUrl;

  const explicitDownload = sanitizeMediaUrl(
    freshTitle.type === 'series' && activeEpisode
      ? activeEpisode.downloadUrl
      : freshTitle.downloadUrl
  );
  const derivedDownload = deriveMediaFireDownloadUrl([
    ...activeSources.map((s) => s.url),
    activeBunnyUrl,
  ]);
  const directStreamDownload = (() => {
    for (const src of activeSources) {
      const parsedSrc = parseVideoUrl(src?.url);
      if (parsedSrc.kind === 'video') {
        return sanitizeMediaUrl(parsedSrc.streamUrl);
      }
    }
    return '';
  })();
  const activeDownloadUrl = explicitDownload || derivedDownload || directStreamDownload;
  const activeSizeMb =
    activeSources.find((s) => typeof s.sizeMb === 'number' && s.sizeMb > 0)?.sizeMb || null;

  const downloadTiers = useMemo(() => {
    const playable = activeSources
      .map((s) => {
        const parsed = parseVideoUrl(s?.url);
        const mf = deriveMediaFireDownloadUrl([s?.url]);
        const url = sanitizeMediaUrl(mf || (parsed.kind === 'video' ? parsed.streamUrl : ''));
        return { quality: s.quality || 'Stream', sizeMb: s.sizeMb, url };
      })
      .filter((x) => Boolean(x.url));

    if (playable.length >= 2) {
      const sorted = [...playable].sort((a, b) => {
        const sa = typeof a.sizeMb === 'number' && a.sizeMb > 0 ? a.sizeMb : 9999;
        const sb = typeof b.sizeMb === 'number' && b.sizeMb > 0 ? b.sizeMb : 9999;
        return sa - sb;
      });
      return { low: sorted[0], hd: sorted[sorted.length - 1] };
    }
    return {
      low: activeDownloadUrl
        ? { quality: playable[0]?.quality || 'Data Saver', sizeMb: activeSizeMb, url: activeDownloadUrl }
        : null,
      hd: null as { quality: string; sizeMb?: number | null; url: string } | null,
    };
  }, [activeSources, activeDownloadUrl, activeSizeMb]);

  const sharePageUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/${watchMode ? 'watch' : 'movie'}/${encodeURIComponent(
          freshTitle.slug || freshTitle.id
        )}${watchMode && activeEpisode ? `?ep=${encodeURIComponent(activeEpisode.id)}` : ''}`
      : '';
  const epShareSuffix =
    watchMode && activeEpisode ? ` — Episode ${activeEpisode.episodeNumber}` : '';
  const narShareSuffix = narrator ? ` (Agasobanuye na ${narrator.name})` : '';
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Reba "${freshTitle.title}"${epShareSuffix} (${freshTitle.year})${narShareSuffix} kuri KEGAFILMS: ${sharePageUrl}`
  )}`;

  const resumeEntry = (watchHistory.length > 0 ? watchHistory : user?.watchHistory || []).find(
    (h) => h.titleId === freshTitle.id && (h.episodeId || '') === (activeEpisode?.id || '')
  );
  const resumeSeconds = resumeEntry?.progressSeconds || 0;

  const relatedTitles = useMemo(() => {
    const baseGenres = Array.isArray(freshTitle.genres) ? freshTitle.genres : [];
    return allTitles
      .filter(
        (t) =>
          t.id !== freshTitle.id &&
          (t.narratorId === freshTitle.narratorId ||
            (Array.isArray(t.genres) ? t.genres : []).some((g) => baseGenres.includes(g)))
      )
      .slice(0, 6);
  }, [allTitles, freshTitle]);

  const inMyList = Boolean(user?.myList?.includes(freshTitle.id));
  const inWatchLater = Boolean(user?.watchLater?.includes(freshTitle.id));

  const handleToggleLike = async () => {
    if (!user) {
      onOpenAccount();
      return;
    }
    if (engagementBusy) return;
    setEngagementBusy(true);
    try {
      const res = await apiRequest<{ likesCount: number; userLiked: boolean }>(
        `/api/titles/${freshTitle.id}/like`,
        { method: 'POST' }
      );
      setFreshTitle((prev) => ({
        ...prev,
        likesCount: res.likesCount,
        userLiked: res.userLiked,
      }));
    } catch {
      // Ignore transient error
    } finally {
      setEngagementBusy(false);
    }
  };

  const handleRateTitle = async (rating: number) => {
    if (!user) {
      onOpenAccount();
      return;
    }
    if (engagementBusy) return;
    setEngagementBusy(true);
    try {
      const res = await apiRequest<{
        averageRating: number;
        ratingCount: number;
        userRating: number;
      }>(`/api/titles/${freshTitle.id}/rate`, {
        method: 'POST',
        body: JSON.stringify({ rating }),
      });
      setFreshTitle((prev) => ({
        ...prev,
        averageRating: res.averageRating,
        ratingCount: res.ratingCount,
        userRating: res.userRating,
      }));
    } catch {
      // Ignore transient error
    } finally {
      setEngagementBusy(false);
    }
  };

  const submitComment = async (e: React.FormEvent, parentId?: string | null) => {
    e.preventDefault();
    const bodyText = parentId ? replyText.trim() : commentText.trim();
    if (!bodyText) return;
    setSubmittingComment(true);
    setCommentError(null);
    try {
      const res = await apiRequest<{ comment: CommentItem }>(`/api/titles/${freshTitle.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: bodyText, parentId: parentId || null }),
      });
      setComments((prev) => [res.comment, ...prev]);
      if (parentId) {
        setReplyText('');
        setReplyingToId(null);
      } else {
        setCommentText('');
      }
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await apiRequest(`/api/admin/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
      });
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parentId !== commentId));
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to delete comment.');
    }
  };

  const { topLevelComments, repliesByParentId } = useMemo(() => {
    const top: CommentItem[] = [];
    const map = new Map<string, CommentItem[]>();
    for (const c of comments) {
      if (c.parentId) {
        const list = map.get(c.parentId) || [];
        list.push(c);
        map.set(c.parentId, list);
      } else {
        top.push(c);
      }
    }
    for (const [k, list] of map.entries()) {
      map.set(
        k,
        [...list].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
      );
    }
    return { topLevelComments: top, repliesByParentId: map };
  }, [comments]);

  const currentEpisodes = currentSeason?.episodes || [];
  const activeEpisodeIndex = activeEpisode
    ? currentEpisodes.findIndex((ep) => ep.id === activeEpisode.id)
    : -1;
  const prevEpisode = activeEpisodeIndex > 0 ? currentEpisodes[activeEpisodeIndex - 1] : null;
  const nextEpisode =
    activeEpisodeIndex >= 0 && activeEpisodeIndex < currentEpisodes.length - 1
      ? currentEpisodes[activeEpisodeIndex + 1]
      : null;

  const nextPlayableTarget = useMemo(() => {
    if (freshTitle.type !== 'series' || !activeEpisode) return null;
    if (activeEpisodeIndex >= 0 && activeEpisodeIndex < currentEpisodes.length - 1) {
      return {
        seasonIdx: selectedSeasonIdx,
        seasonNumber: currentSeason?.seasonNumber || selectedSeasonIdx + 1,
        episode: currentEpisodes[activeEpisodeIndex + 1],
      };
    }
    for (let sIdx = selectedSeasonIdx + 1; sIdx < seasons.length; sIdx++) {
      const nextSeason = seasons[sIdx];
      if (nextSeason?.episodes?.length > 0) {
        return {
          seasonIdx: sIdx,
          seasonNumber: nextSeason.seasonNumber,
          episode: nextSeason.episodes[0],
        };
      }
    }
    return null;
  }, [
    freshTitle.type,
    activeEpisode,
    activeEpisodeIndex,
    currentEpisodes,
    selectedSeasonIdx,
    currentSeason?.seasonNumber,
    seasons,
  ]);

  const openEpisodeWatchPage = (ep: Episode, seasonIdx = selectedSeasonIdx) => {
    setSelectedSeasonIdx(seasonIdx);
    setActiveEpisode(ep);
    onWatchModeChange(true, ep.id);
  };

  return (
    <div className="min-h-screen bg-[#0D131D] pt-20 pb-24">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-8">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {watchMode ? (
              <button
                type="button"
                onClick={() => onWatchModeChange(false, activeEpisode?.id || null)}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#141C2A] px-4 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#22C3E6]/50 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Subira ku Makuru</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#141C2A] px-4 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#22C3E6]/50 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Subira Inyuma</span>
              </button>
            )}
          </div>

          {watchMode && (
            <div className="text-xs text-slate-400 truncate max-w-full">
              <span className="font-semibold text-white">{freshTitle.title}</span>
              {freshTitle.type === 'series' && activeEpisode && (
                <span className="ml-2 font-mono text-[#F5C518]">
                  S{currentSeason?.seasonNumber || 1} · E{activeEpisode.episodeNumber}
                </span>
              )}
            </div>
          )}
        </div>

        {/* =======================================================
            MODE A: DEDICATED WATCH PAGE (Theater Player Only!)
           ======================================================= */}
        {watchMode ? (
          <>
            <section className="space-y-4">
              {isLocked ? (
                <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-[#F5C518]/35 bg-[#141C2A] p-8 text-center">
                  <Lock className="h-10 w-10 text-[#F5C518]" aria-hidden="true" />
                  <h2 className="mt-3 font-display text-2xl font-bold text-white">
                    VIP Membership Required
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-slate-300">
                    Iyi filime / episode igenewe abanyamuryango ba KEGAFILMS VIP. Fungura VIP urebe muri HD.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenVipUpgrade}
                    className="mt-5 h-11 rounded-lg bg-[#F5C518] px-6 text-sm font-bold text-[#090E16] hover:bg-[#e3b512] cursor-pointer"
                  >
                    Gura VIP Nonaha
                  </button>
                </div>
              ) : (
                <VideoPlayer
                  key={`${freshTitle.id}:${activeEpisode?.id || 'movie'}`}
                  title={
                    activeEpisode
                      ? `${freshTitle.title} — E${activeEpisode.episodeNumber}: ${activeEpisode.title}`
                      : freshTitle.title
                  }
                  sources={activeSources}
                  bunnyPlayerUrl={activeBunnyUrl}
                  downloadUrl={activeDownloadUrl}
                  posterUrl={activeEpisode?.thumbnailUrl || freshTitle.backdropUrl || freshTitle.posterUrl}
                  skipIntroSeconds={activeEpisode?.skipIntroSeconds ?? freshTitle.skipIntroSeconds}
                  skipRecapSeconds={activeEpisode?.skipRecapSeconds ?? freshTitle.skipRecapSeconds}
                  initialTimeSeconds={resumeSeconds}
                  restartSignal={restartSignal}
                  nextEpisodeLabel={
                    nextPlayableTarget
                      ? `S${nextPlayableTarget.seasonNumber} E${nextPlayableTarget.episode.episodeNumber} · ${nextPlayableTarget.episode.title}`
                      : undefined
                  }
                  onAutoNextEpisode={
                    nextPlayableTarget
                      ? () => openEpisodeWatchPage(nextPlayableTarget.episode, nextPlayableTarget.seasonIdx)
                      : undefined
                  }
                  onProgress={(curr, dur) =>
                    void onRecordProgress(freshTitle.id, curr, dur, activeEpisode?.id)
                  }
                  externalSeekSeconds={externalSeekSeconds}
                  onPlaybackSync={(secs, isPlaying) => {
                    hostPlaybackRef.current = { seconds: secs, isPlaying };
                  }}
                />
              )}

              <WatchPartyPanel
                titleId={freshTitle.id}
                titleName={freshTitle.title}
                episodeId={activeEpisode?.id || null}
                user={user}
                initialPartyCode={initialPartyCode}
                hostPlaybackRef={hostPlaybackRef}
                onJumpToTime={(secs) => setExternalSeekSeconds(secs + Math.random() * 0.001)}
              />

              {freshTitle.type === 'series' && (prevEpisode || nextEpisode) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#141C2A] px-4 py-2.5">
                  <span className="text-xs text-slate-400">
                    {activeEpisode
                      ? `Irakina: S${currentSeason?.seasonNumber || 1} · Episode ${activeEpisode.episodeNumber}`
                      : 'Episode Controls'}
                  </span>
                  <div className="flex items-center gap-2">
                    {prevEpisode && (
                      <button
                        type="button"
                        onClick={() => openEpisodeWatchPage(prevEpisode, selectedSeasonIdx)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>Ep {prevEpisode.episodeNumber}</span>
                      </button>
                    )}
                    {nextEpisode && (
                      <button
                        type="button"
                        onClick={() => openEpisodeWatchPage(nextEpisode, selectedSeasonIdx)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#22C3E6] px-3.5 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] cursor-pointer"
                      >
                        <span>Ikurikira: Ep {nextEpisode.episodeNumber}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Watch Page 2-Column Info & Data Saver Download Box */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-white/[0.08] bg-[#141C2A] p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="hidden sm:block w-16 shrink-0 aspect-[2/3] overflow-hidden rounded-lg border border-white/10 bg-[#0D131D]">
                    <PosterArtwork
                      src={freshTitle.posterUrl}
                      title={freshTitle.title}
                      artStyle={freshTitle.posterArtStyle}
                      subtitle={narrator?.name}
                    />
                  </div>
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span className="font-semibold text-[#22C3E6]">
                        {freshTitle.type === 'series' ? 'TV Series' : 'Movie'}
                      </span>
                      {freshTitle.type === 'series' && freshTitle.seriesStatus && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            freshTitle.seriesStatus === 'completed'
                              ? 'bg-[#22C55E] text-[#052e16]'
                              : 'bg-[#F97316] text-white'
                          }`}
                        >
                          {freshTitle.seriesStatus === 'completed' ? 'Yarangiye' : 'Irakomeza'}
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{freshTitle.year}</span>
                      {freshTitle.durationMinutes && freshTitle.type === 'movie' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{formatDuration(freshTitle.durationMinutes)}</span>
                        </>
                      )}
                      {freshTitle.maturityRating && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{freshTitle.maturityRating}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{(freshTitle.views ?? 0).toLocaleString()} views</span>
                      {freshTitle.accessTier === 'vip' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#F5C518]">VIP</span>
                        </>
                      )}
                    </div>
                    <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                      {freshTitle.title}
                      {freshTitle.type === 'series' && activeEpisode ? (
                        <span className="text-slate-400 font-semibold text-lg sm:text-xl">
                          {' '}— E{activeEpisode.episodeNumber}: {activeEpisode.title}
                        </span>
                      ) : null}
                    </h1>
                    {Array.isArray(freshTitle.genres) && freshTitle.genres.length > 0 && (
                      <p className="text-xs text-slate-400">
                        {freshTitle.genres.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                {/* All Watch Action Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={engagementBusy}
                    onClick={() => void handleToggleLike()}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                      freshTitle.userLiked
                        ? 'border-[#22C3E6] bg-[#22C3E6]/15 text-[#7DE4F8]'
                        : 'border-white/10 bg-[#0D131D]/60 text-slate-200 hover:border-[#22C3E6]/40 hover:text-white'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${freshTitle.userLiked ? 'fill-[#22C3E6] text-[#22C3E6]' : ''}`}
                    />
                    <span>Kunda ({freshTitle.likesCount ?? 0})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleMyList(freshTitle.id)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D131D]/60 px-3.5 text-xs font-semibold text-slate-200 hover:border-[#F5C518]/40 hover:text-white cursor-pointer"
                  >
                    {inMyList ? <Check className="h-3.5 w-3.5 text-[#F5C518]" /> : <Bookmark className="h-3.5 w-3.5 text-rose-400" />}
                    <span>{inMyList ? 'Saved' : 'Save to Watchlist'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWatchLater(freshTitle.id)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D131D]/60 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white cursor-pointer"
                  >
                    <Clock className={`h-3.5 w-3.5 ${inWatchLater ? 'text-[#F5C518]' : ''}`} />
                    <span>{inWatchLater ? 'Watch Later' : 'Later'}</span>
                  </button>

                  <a
                    href={whatsappShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/15 px-3.5 text-xs font-semibold text-[#86EFAC] hover:bg-[#22C55E]/25"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share (Saba)</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      if (!sharePageUrl) return;
                      void navigator.clipboard?.writeText(sharePageUrl).then(() => {
                        setCopiedLink(true);
                        window.setTimeout(() => setCopiedLink(false), 2000);
                      });
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D131D]/60 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#22C55E]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  {!isLocked && resumeSeconds > 15 && (
                    <button
                      type="button"
                      onClick={() => setRestartSignal((s) => s + 1)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D131D]/60 px-3.5 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                      title={`Resume saved at ${formatTimeClock(resumeSeconds)}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>0:00</span>
                    </button>
                  )}
                </div>

                {freshTitle.synopsis && (
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-4xl">
                    {freshTitle.synopsis}
                  </p>
                )}
              </div>

              {/* Right Column: Gukuramo / Download (Data Saver vs HD) */}
              <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-white/[0.08] bg-[#141C2A] p-5 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Gukuramo / Download <span className="text-[#22C3E6]">(Data Saver)</span>
                </p>

                {!isLocked && downloadTiers.low ? (
                  <div className="space-y-2.5">
                    <a
                      href={downloadTiers.low.url}
                      download
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#22C3E6] px-4 text-xs sm:text-sm font-extrabold text-[#090E16] shadow-[0_6px_18px_rgba(34,195,230,0.25)] hover:bg-[#3ad1f2] transition-colors"
                    >
                      <Download className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        Download {downloadTiers.low.quality}
                        {downloadTiers.low.sizeMb ? ` · ${downloadTiers.low.sizeMb} MB` : ' (Data Saver)'}
                      </span>
                    </a>

                    {downloadTiers.hd && downloadTiers.hd.url !== downloadTiers.low.url && (
                      <a
                        href={downloadTiers.hd.url}
                        download
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C518] px-4 text-xs sm:text-sm font-extrabold text-[#090E16] shadow-[0_6px_18px_rgba(245,197,24,0.2)] hover:bg-[#e5b613] transition-colors"
                      >
                        <Download className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          Download {downloadTiers.hd.quality}
                          {downloadTiers.hd.sizeMb ? ` · ${downloadTiers.hd.sizeMb} MB` : ' (HD Quality)'}
                        </span>
                      </a>
                    )}
                  </div>
                ) : isLocked ? (
                  <button
                    type="button"
                    onClick={onOpenVipUpgrade}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C518] px-4 text-xs sm:text-sm font-extrabold text-[#090E16] hover:bg-[#e5b613] cursor-pointer"
                  >
                    <Lock className="h-4 w-4" />
                    <span>Gura VIP uguremo</span>
                  </button>
                ) : (
                  <p className="rounded-xl border border-white/[0.06] bg-[#0D131D]/60 p-3 text-xs text-slate-400">
                    Link yo gukuramo iyi filime ntirashyirwaho.
                  </p>
                )}
              </div>
            </section>

            {/* Interpreter Bar + Star Rating */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#141C2A] p-4 sm:p-5">

              {/* Interpreter Card + Star Rating */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {narrator ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectInterpreter(narrator.id)}
                      className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-[#0D131D]/70 pr-4 pl-1.5 py-1.5 text-left group hover:border-[#F5C518]/50 transition-colors cursor-pointer"
                    >
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#141C2A] font-display text-xs font-bold text-[#F5C518] overflow-hidden kega-ring-gold"
                        style={
                          !narratorAvatarSrc || narratorAvatarFailed
                            ? { backgroundColor: narrator.accentColor || '#1A2436' }
                            : undefined
                        }
                      >
                        {narratorAvatarSrc && !narratorAvatarFailed ? (
                          <img
                            src={narratorAvatarSrc}
                            alt={narrator.name}
                            referrerPolicy="no-referrer"
                            onError={() => setNarratorAvatarFailed(true)}
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <span className="text-white">
                            {(narrator.name || 'KA').slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-400">Translated by</p>
                        <p className="text-xs sm:text-sm font-bold text-white group-hover:text-[#F5C518] transition-colors truncate">
                          {narrator.name}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-white transition-colors" />
                    </button>
                    <FollowInterpreterButton narrator={narrator} user={user} compact />
                  </div>
                ) : (
                  <div />
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-400">Tanga Inyenyeri:</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active =
                        (freshTitle.userRating ?? Math.round(freshTitle.averageRating || 0)) >= star;
                      return (
                        <button
                          key={star}
                          type="button"
                          disabled={engagementBusy}
                          onClick={() => void handleRateTitle(star)}
                          aria-label={`Rate ${star} stars`}
                          className="p-1 text-slate-500 hover:scale-110 transition-transform cursor-pointer"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              active ? 'fill-[#F5C518] text-[#F5C518]' : 'text-slate-600 hover:text-slate-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {(freshTitle.ratingCount ?? 0) > 0
                      ? `${(freshTitle.averageRating || 0).toFixed(1)} / 5 (${freshTitle.ratingCount})`
                      : 'Nta nyenyeri ziratangwa'}
                    {freshTitle.userRating ? ` · Watoye ${freshTitle.userRating}/5` : ''}
                  </span>
                </div>
              </div>
            </section>
          </>
        ) : (
          /* =======================================================
             MODE B: DETAILS / INFO PAGE (No video above the poster!)
             ======================================================= */
          <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-3">
              <div className="aspect-[2/3] w-full max-w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-[#141C2A] shadow-2xl">
                <PosterArtwork
                  src={freshTitle.posterUrl}
                  title={freshTitle.title}
                  artStyle={freshTitle.posterArtStyle}
                  subtitle={narrator?.name}
                />
              </div>
            </div>

            <div className="space-y-5 lg:col-span-9">
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-slate-400 tabular-nums">
                <span className="text-[#22C3E6] font-semibold">
                  {freshTitle.type === 'series' ? 'TV Series' : 'Movie'}
                </span>
                {freshTitle.type === 'series' && freshTitle.seriesStatus && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      freshTitle.seriesStatus === 'completed'
                        ? 'bg-[#22C55E] text-[#090E16]'
                        : 'bg-[#F97316] text-white'
                    }`}
                  >
                    {freshTitle.seriesStatus === 'completed' ? 'Yarangiye' : 'Irakomeza'}
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span>{freshTitle.year}</span>
                {freshTitle.durationMinutes && freshTitle.type === 'movie' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(freshTitle.durationMinutes)}</span>
                  </>
                )}
                {freshTitle.maturityRating && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{freshTitle.maturityRating}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{(freshTitle.views ?? 0).toLocaleString()} views</span>
                {freshTitle.accessTier === 'vip' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#F5C518]">VIP</span>
                  </>
                )}
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
                {freshTitle.title}
              </h1>

              <p className="text-sm text-slate-400">
                {(Array.isArray(freshTitle.genres) ? freshTitle.genres : []).join(' · ')}
              </p>

              {narrator && (
                <button
                  type="button"
                  onClick={() => onSelectInterpreter(narrator.id)}
                  className="inline-flex items-center gap-3 rounded-xl border border-[#F5C518]/35 bg-[#141C2A] px-4 py-2.5 text-left hover:border-[#F5C518]/65 transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-xs text-slate-400">Umusobanuzi</p>
                    <p className="font-display text-sm font-bold text-white">
                      {narrator.name} <span className="font-normal text-slate-400">{narrator.handle}</span>
                    </p>
                  </div>
                </button>
              )}

              <p className="max-w-3xl text-sm sm:text-base text-slate-300 leading-relaxed">
                {freshTitle.synopsis || 'No synopsis added yet.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onWatchModeChange(true, activeEpisode?.id || null)}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#22C3E6] px-6 text-sm font-extrabold text-[#090E16] hover:bg-[#3ad1f2] shadow-[0_6px_20px_rgba(34,195,230,0.3)] transition-colors cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {freshTitle.type === 'series' && activeEpisode
                      ? `Reba S${currentSeason?.seasonNumber || 1} E${activeEpisode.episodeNumber}`
                      : 'Reba Nonaha'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleMyList(freshTitle.id)}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#141C2A] px-4 text-sm font-medium text-white hover:border-[#22C3E6]/50 hover:bg-[#1A2436] cursor-pointer"
                >
                  {inMyList ? <Check className="h-4 w-4 text-[#22C3E6]" /> : <Bookmark className="h-4 w-4" />}
                  <span>{inMyList ? 'In My List' : 'My List'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWatchLater(freshTitle.id)}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#141C2A] px-4 text-sm font-medium text-white hover:border-[#22C3E6]/50 hover:bg-[#1A2436] cursor-pointer"
                >
                  <Clock className={`h-4 w-4 ${inWatchLater ? 'text-[#F5C518]' : ''}`} />
                  <span>{inWatchLater ? 'Saved Watch Later' : 'Watch Later'}</span>
                </button>

                {!isLocked && activeDownloadUrl ? (
                  <a
                    href={activeDownloadUrl}
                    download
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#22C3E6]/40 bg-[#22C3E6]/10 px-4 text-sm font-semibold text-[#7DE4F8] hover:bg-[#22C3E6]/20"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download{activeSizeMb ? ` (~${activeSizeMb} MB)` : ''}</span>
                  </a>
                ) : !isLocked ? (
                  <span className="text-xs text-slate-500">Download link unavailable</span>
                ) : null}

                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 text-sm font-medium text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Share WhatsApp</span>
                </a>

                <button
                  type="button"
                  disabled={engagementBusy}
                  onClick={() => void handleToggleLike()}
                  className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors cursor-pointer tabular-nums ${
                    freshTitle.userLiked
                      ? 'border-[#22C3E6] bg-[#22C3E6]/15 text-white'
                      : 'border-white/15 bg-[#141C2A] text-slate-200 hover:bg-[#1A2436]'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${freshTitle.userLiked ? 'fill-[#22C3E6] text-[#22C3E6]' : ''}`}
                  />
                  <span>Kunda ({freshTitle.likesCount ?? 0})</span>
                </button>
              </div>

              {/* 1-5 Star Rating Bar */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-xs font-medium text-slate-400">Tanga Inyenyeri:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active =
                      (freshTitle.userRating ?? Math.round(freshTitle.averageRating || 0)) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        disabled={engagementBusy}
                        onClick={() => void handleRateTitle(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-1 text-slate-500 hover:scale-110 transition-transform cursor-pointer"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            active ? 'fill-[#F5C518] text-[#F5C518]' : 'text-slate-600 hover:text-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {(freshTitle.ratingCount ?? 0) > 0
                    ? `${(freshTitle.averageRating || 0).toFixed(1)} / 5 (${freshTitle.ratingCount})`
                    : 'Nta nyenyeri ziratangwa'}
                  {freshTitle.userRating ? ` · Watoye ${freshTitle.userRating}/5` : ''}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Structured Movie Info (Year, Runtime, Director, Cast) + Cast & Crew Portraits */}
        <TitleCreditsSection title={freshTitle} narrator={narrator} />

        {/* MTN MoMo Support / Buy Me a Coffee Card */}
        {settings && onOpenSupport && (
          <MomoSupportBar settings={settings} onOpenSupport={onOpenSupport} compact />
        )}

        {/* Series Seasons & Episode Navigation */}
        {freshTitle.type === 'series' && (
          <section className="space-y-5 border-t border-white/[0.08] pt-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  Ibice bye Series <span className="font-normal text-slate-400 text-sm">(Episodes)</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Hitamo season na episode ushaka kureba ako kanya.
                </p>
              </div>

              {seasons.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {seasons.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedSeasonIdx(idx);
                        setActiveEpisode(s.episodes[0] || null);
                      }}
                      className={`h-9 rounded-lg px-4 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        idx === selectedSeasonIdx
                          ? 'bg-[#22C3E6] text-[#090E16]'
                          : 'border border-white/10 bg-[#141C2A] text-slate-300 hover:text-white'
                      }`}
                    >
                      Season {s.seasonNumber} ({s.episodes.length})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {currentSeason && currentSeason.episodes.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {currentSeason.episodes.map((ep) => {
                  const selected = activeEpisode?.id === ep.id;
                  const epLocked = (ep.accessTier || freshTitle.accessTier) === 'vip' && !isUserVip;
                  const hasStream = Boolean(
                    ep.bunnyPlayerUrl?.trim() ||
                      (ep.videoSources || []).some((src) => Boolean(src?.url?.trim()))
                  );
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => openEpisodeWatchPage(ep, selectedSeasonIdx)}
                      className={`flex items-center justify-between gap-4 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#22C3E6] bg-[#22C3E6]/10 shadow-[0_0_20px_rgba(34,195,230,0.12)]'
                          : 'border-white/[0.08] bg-[#141C2A] hover:border-[#22C3E6]/40'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                          <span className="font-mono font-bold text-[#22C3E6]">
                            E{String(ep.episodeNumber).padStart(2, '0')}
                          </span>
                          {ep.durationMinutes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{ep.durationMinutes}m</span>
                            </>
                          )}
                          {(() => {
                            const epSizeMb = (ep.videoSources || []).find(
                              (s) => typeof s.sizeMb === 'number' && s.sizeMb > 0
                            )?.sizeMb;
                            return epSizeMb ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#7DE4F8]">{epSizeMb} MB</span>
                              </>
                            ) : null;
                          })()}
                          {epLocked && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#F5C518] font-semibold">VIP</span>
                            </>
                          )}
                          {selected && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#22C3E6] font-semibold">Active</span>
                            </>
                          )}
                          {!hasStream && !epLocked && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#F97316]">No Stream Yet</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                          {ep.title}
                        </h3>
                        {ep.synopsis && (
                          <p className="text-xs text-slate-400 line-clamp-2">{ep.synopsis}</p>
                        )}
                      </div>
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                          selected
                            ? 'bg-[#22C3E6] text-[#090E16]'
                            : 'bg-white/[0.06] text-white'
                        }`}
                      >
                        {epLocked ? <Lock className="h-4 w-4 text-[#F5C518]" /> : <Play className="h-4 w-4 fill-current" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl border border-white/[0.08] bg-[#141C2A] p-6 text-sm text-slate-400">
                No episodes have been added to this season yet.
              </p>
            )}
          </section>
        )}

        {/* Discussion / Comments */}
        <section className="space-y-4 border-t border-white/[0.08] pt-8">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-[#22C3E6]" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white">
              Viewer Comments ({comments.length})
            </h2>
          </div>

          {user ? (
            <form onSubmit={(e) => void submitComment(e)} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Tanga igitekerezo cyangwa ubaze kuri iyi film / episode..."
                className="h-11 flex-1 rounded-lg border border-white/10 bg-[#141C2A] px-4 text-sm text-white placeholder-slate-400 focus:border-[#22C3E6] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submittingComment}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#22C3E6] px-5 text-sm font-extrabold text-[#090E16] hover:bg-[#3ad1f2] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>Post</span>
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#141C2A] px-4 py-3">
              <p className="text-xs sm:text-sm text-slate-300">
                Injira muri konti yawe ya MY KEGA kugira ngo utange igitekerezo kuri iyi film.
              </p>
              <button
                type="button"
                onClick={onOpenAccount}
                className="h-9 rounded-lg bg-[#22C3E6] px-4 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] whitespace-nowrap cursor-pointer"
              >
                Sign in to Comment
              </button>
            </div>
          )}
          {commentError && <p className="text-xs text-red-400">{commentError}</p>}

          <div className="space-y-3">
            {topLevelComments.length === 0 ? (
              <p className="rounded-xl border border-white/[0.08] bg-[#141C2A] p-5 text-xs sm:text-sm text-slate-400">
                Nta gitekerezo kirandikwa kuri iyi film. Ba uwa mbere!
              </p>
            ) : (
              topLevelComments.map((c) => {
                const replies = repliesByParentId.get(c.id) || [];
                const isReplyingHere = replyingToId === c.id;
                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-white/[0.08] bg-[#141C2A] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                      <span className="font-semibold text-white">{c.userName}</span>
                      <div className="flex items-center gap-3">
                        <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                        {user?.role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(c.id)}
                            aria-label="Delete comment"
                            className="text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-slate-200">{c.body}</p>

                    <div className="flex items-center gap-4 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            onOpenAccount();
                            return;
                          }
                          setReplyingToId(isReplyingHere ? null : c.id);
                          setReplyText('');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-[#22C3E6] cursor-pointer"
                      >
                        <Reply className="h-3.5 w-3.5" />
                        <span>Subiza</span>
                      </button>
                      {replies.length > 0 && (
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {replies.length} {replies.length === 1 ? 'igisubizo' : 'ibisubizo'}
                        </span>
                      )}
                    </div>

                    {isReplyingHere && (
                      <form
                        onSubmit={(e) => void submitComment(e, c.id)}
                        className="flex flex-col sm:flex-row gap-2 pt-1 pl-3 border-l-2 border-[#22C3E6]/60"
                      >
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Subiza ${c.userName}...`}
                          className="h-9 flex-1 rounded-lg border border-white/10 bg-[#090E16] px-3 text-xs text-white placeholder-slate-500 focus:border-[#22C3E6] focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={submittingComment}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#22C3E6] px-3.5 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                            <span>Ohereza</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyingToId(null)}
                            className="h-9 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs text-slate-300 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {replies.length > 0 && (
                      <div className="space-y-2 border-l-2 border-[#22C3E6]/25 pl-3.5 pt-1">
                        {replies.map((rep) => (
                          <div
                            key={rep.id}
                            className="rounded-lg border border-white/[0.06] bg-[#0D131D] p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span className="font-semibold text-slate-100">{rep.userName}</span>
                              <div className="flex items-center gap-2">
                                <span>{new Date(rep.createdAt).toLocaleDateString()}</span>
                                {user?.role === 'admin' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteComment(rep.id)}
                                    aria-label="Delete reply"
                                    className="text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-300">{rep.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Related Movies & Series */}
        {relatedTitles.length > 0 && (
          <section className="space-y-4 border-t border-white/[0.08] pt-8">
            <h2 className="font-display text-2xl font-bold text-white">Related on KEGAFILMS</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {relatedTitles.map((rel) => (
                <TitleCard
                  key={rel.id}
                  title={rel}
                  narrator={narrators.find((n) => n.id === rel.narratorId)}
                  inMyList={Boolean(user?.myList?.includes(rel.id))}
                  onSelect={onSelectTitle}
                  onPlay={onPlayTitle}
                  onToggleMyList={onToggleMyList}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
