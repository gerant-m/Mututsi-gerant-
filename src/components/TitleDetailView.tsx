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
    `Watch "${freshTitle.title}"${epShareSuffix} (${freshTitle.year})${narShareSuffix} on KEGAFILMS: ${sharePageUrl}`
  )}`;

  const resumeEntry = (watchHistory.length > 0 ? watchHistory : user?.watchHistory || []).find(
    (h) => h.titleId === freshTitle.id && (h.episodeId || '') === (activeEpisode?.id || '')
  );
  const resumeSeconds = resumeEntry?.progressSeconds || 0;

  const relatedTitles = useMemo(() => {
    const baseGenres = Array.isArray(freshTitle.genres) ? freshTitle.genres : [];
    const candidates = allTitles.filter((t) => t.id !== freshTitle.id);
    const score = (t: TitleItem) => {
      let s = 0;
      if (t.type === freshTitle.type) s += 10;
      if (t.narratorId && t.narratorId === freshTitle.narratorId) s += 5;
      if ((Array.isArray(t.genres) ? t.genres : []).some((g) => baseGenres.includes(g))) s += 3;
      return s;
    };
    return [...candidates]
      .sort((a, b) => score(b) - score(a) || (b.addedAt || '').localeCompare(a.addedAt || ''))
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

  const getLowestMb = (item: TitleItem): number | null => {
    const sizes: number[] = [];
    for (const s of item.videoSources || []) {
      if (typeof s.sizeMb === 'number' && s.sizeMb > 0) sizes.push(s.sizeMb);
    }
    if (item.type === 'series') {
      for (const s of item.seasons || []) {
        for (const ep of s.episodes || []) {
          for (const src of ep.videoSources || []) {
            if (typeof src.sizeMb === 'number' && src.sizeMb > 0) sizes.push(src.sizeMb);
          }
        }
      }
    }
    return sizes.length > 0 ? Math.min(...sizes) : null;
  };

  const partStripItems = useMemo(() => {
    const pool = [freshTitle, ...relatedTitles.filter((r) => r.id !== freshTitle.id)];
    return pool.slice(0, 5);
  }, [freshTitle, relatedTitles]);

  return (
    <div className="min-h-screen bg-[#0D131D] pt-18 sm:pt-20 pb-24">
      <div className={`mx-auto ${watchMode ? 'max-w-[1280px]' : 'max-w-[1440px]'} px-4 sm:px-6 lg:px-10 space-y-6 sm:space-y-8`}>
        {/* Details mode back button (Watch mode uses circular Back arrow right beside logo in Navbar!) */}
        {!watchMode && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#141C2A] px-4 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#22C3E6]/50 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </button>
          </div>
        )}

        {/* =======================================================
            MODE A: DEDICATED WATCH PAGE — EXACT MOCKUP 2 LAYOUT!
           ======================================================= */}
        {watchMode ? (
          <>
            {/* 1. Edge-Clean Video Player Frame */}
            <section className="space-y-3">
              {isLocked ? (
                <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-[#F5C518]/35 bg-[#141C2A] p-8 text-center">
                  <Lock className="h-10 w-10 text-[#F5C518]" aria-hidden="true" />
                  <h2 className="mt-3 font-display text-2xl font-bold text-white">
                    VIP Membership Required
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-slate-300">
                    This title / episode is reserved for KEGAFILMS VIP members. Unlock VIP to stream in HD.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenVipUpgrade}
                    className="mt-5 h-11 rounded-lg bg-[#F5C518] px-6 text-sm font-extrabold text-[#090E16] hover:bg-[#ffd23f] cursor-pointer"
                  >
                    Get VIP Now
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
            </section>

            {/* 2. Exact Mockup 2 Row: LEFT Title/Interpreter/Actions | RIGHT Gukuramo / Download Card */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT COLUMN */}
              <div className="lg:col-span-7 space-y-4">
                <div className="space-y-3">
                  <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
                    {freshTitle.title}
                    {freshTitle.type === 'series' && activeEpisode ? (
                      <span className="text-slate-400 font-semibold text-xl sm:text-2xl">
                        {' '}— Ep {activeEpisode.episodeNumber}
                      </span>
                    ) : null}
                  </h1>

                  {/* Interpreter gold-ring pill + Green/Orange Status badge directly beside it */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {narrator && (
                      <button
                        type="button"
                        onClick={() => onSelectInterpreter(narrator.id)}
                        className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-[#141C2A] pr-3.5 pl-1 py-1 text-left group hover:border-[#F5C518]/60 transition-colors cursor-pointer"
                      >
                        <div
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1B263B] text-[10px] font-bold text-[#F5C518] overflow-hidden ring-2 ring-[#F5C518]"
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
                        <span className="text-xs font-medium text-slate-300">
                          Translated by{' '}
                          <strong className="font-bold text-white group-hover:text-[#F5C518] transition-colors">
                            {narrator.name}
                          </strong>
                        </span>
                      </button>
                    )}

                    {freshTitle.type === 'series' && freshTitle.seriesStatus && (
                      <span
                        className={`rounded-md px-2.5 py-1 text-[11px] font-extrabold tracking-wide uppercase shadow ${
                          freshTitle.seriesStatus === 'completed'
                            ? 'bg-[#22C55E] text-[#052e16]'
                            : 'bg-[#F97316] text-white'
                        }`}
                      >
                        {freshTitle.seriesStatus === 'completed' ? 'COMPLETED' : 'ONGOING'}
                      </span>
                    )}

                    {freshTitle.accessTier === 'vip' && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#F5C518] px-2.5 py-1 text-[11px] font-extrabold text-[#090E16]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        VIP
                      </span>
                    )}

                    {narrator && <FollowInterpreterButton narrator={narrator} user={user} compact />}
                  </div>
                </div>

                {/* Action buttons matching Mockup 2: Save to Watchlist + Share (Saba) + extras */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleMyList(freshTitle.id)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#1A2436] px-4 text-xs sm:text-sm font-semibold text-white hover:border-[#22C3E6]/50 hover:bg-[#212E45] transition-colors cursor-pointer"
                  >
                    <Heart
                      className={`h-4 w-4 ${inMyList ? 'fill-rose-500 text-rose-500' : 'fill-rose-400 text-rose-400'}`}
                    />
                    <span>{inMyList ? 'Saved in Watchlist' : 'Save to Watchlist'}</span>
                  </button>

                  <a
                    href={whatsappShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#1A2436] px-4 text-xs sm:text-sm font-semibold text-slate-100 hover:border-[#22C55E]/50 hover:bg-[#212E45] transition-colors"
                  >
                    <Share2 className="h-4 w-4 text-slate-300" />
                    <span>Share</span>
                  </a>

                  <button
                    type="button"
                    disabled={engagementBusy}
                    onClick={() => void handleToggleLike()}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                      freshTitle.userLiked
                        ? 'border-[#22C3E6] bg-[#22C3E6]/15 text-[#7DE4F8]'
                        : 'border-white/10 bg-[#141C2A] text-slate-300 hover:text-white'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${freshTitle.userLiked ? 'fill-[#22C3E6] text-[#22C3E6]' : ''}`}
                    />
                    <span>{freshTitle.likesCount ?? 0}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWatchLater(freshTitle.id)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-[#141C2A] px-3.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Clock className={`h-3.5 w-3.5 ${inWatchLater ? 'text-[#F5C518]' : ''}`} />
                    <span>Later</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!sharePageUrl) return;
                      void navigator.clipboard?.writeText(sharePageUrl).then(() => {
                        setCopiedLink(true);
                        window.setTimeout(() => setCopiedLink(false), 2000);
                      });
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-[#141C2A] px-3.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-[#22C55E]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>

                  {!isLocked && resumeSeconds > 15 && (
                    <button
                      type="button"
                      onClick={() => setRestartSignal((s) => s + 1)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-[#141C2A] px-3 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                      title={`Resume saved at ${formatTimeClock(resumeSeconds)}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>0:00</span>
                    </button>
                  )}
                </div>

                {/* Prev / Next quick episode controls when watching a series */}
                {freshTitle.type === 'series' && (prevEpisode || nextEpisode) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {prevEpisode && (
                      <button
                        type="button"
                        onClick={() => openEpisodeWatchPage(prevEpisode, selectedSeasonIdx)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#141C2A] px-3 text-xs font-semibold text-slate-200 hover:border-[#22C3E6]/40 cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>Ep {prevEpisode.episodeNumber}</span>
                      </button>
                    )}
                    {nextEpisode && (
                      <button
                        type="button"
                        onClick={() => openEpisodeWatchPage(nextEpisode, selectedSeasonIdx)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#22C3E6]/15 border border-[#22C3E6]/45 px-3 text-xs font-bold text-[#7DE4F8] hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors cursor-pointer"
                      >
                        <span>Next: Ep {nextEpisode.episodeNumber}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: GUKURAMO / DOWNLOAD (Data Saver) Card — Exact Mockup 2 */}
              <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#141C2A] p-4 sm:p-5 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  DOWNLOAD <span className="text-slate-400 font-semibold">(Data Saver)</span>
                </p>

                {!isLocked && downloadTiers.low ? (
                  <div className="space-y-2.5">
                    <a
                      href={downloadTiers.low.url}
                      download
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#22C3E6] px-4 text-xs sm:text-sm font-extrabold text-[#090E16] shadow-[0_6px_20px_rgba(34,195,230,0.3)] hover:bg-[#3ad1f2] transition-colors"
                    >
                      <Download className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        Download {downloadTiers.low.quality}
                        {downloadTiers.low.sizeMb ? ` · ${downloadTiers.low.sizeMb} MB` : ''} (Data Saver)
                      </span>
                    </a>

                    {downloadTiers.hd && downloadTiers.hd.url !== downloadTiers.low.url && (
                      <a
                        href={downloadTiers.hd.url}
                        download
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#F5C518] px-4 text-xs sm:text-sm font-extrabold text-[#090E16] shadow-[0_6px_20px_rgba(245,197,24,0.24)] hover:bg-[#ffd23f] transition-colors"
                      >
                        <Download className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          Download {downloadTiers.hd.quality}
                          {downloadTiers.hd.sizeMb ? ` · ${downloadTiers.hd.sizeMb} MB` : ''} (HD Quality)
                        </span>
                      </a>
                    )}
                  </div>
                ) : isLocked ? (
                  <button
                    type="button"
                    onClick={onOpenVipUpgrade}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#F5C518] px-4 text-xs sm:text-sm font-extrabold text-[#090E16] hover:bg-[#ffd23f] cursor-pointer"
                  >
                    <Lock className="h-4 w-4" />
                    <span>Get VIP to Download</span>
                  </button>
                ) : (
                  <p className="rounded-lg border border-white/[0.06] bg-[#0D131D]/60 p-3 text-xs text-slate-400">
                    No download link available yet.
                  </p>
                )}
              </div>
            </section>

            {/* 3. Signature Mockup 2 Bottom 2-Column Thumbnails Row:
                  LEFT = Ibice Bikurikirana (Related Parts / Sequels) with Glowing Cyan Active Border
                  RIGHT = Ibice bye Series (Episodes) Thumbnail Grid! */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Ibice Bikurikirana (Related Parts / Sequels) */}
              <div className="lg:col-span-7 space-y-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Related Parts &amp; Sequels
                </h2>

                <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1 snap-x">
                  {partStripItems.map((item) => {
                    const isActivePart = item.id === freshTitle.id;
                    const mb = getLowestMb(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!isActivePart) onPlayTitle(item);
                        }}
                        className={`group relative w-[180px] sm:w-[205px] shrink-0 snap-start aspect-[16/10] overflow-hidden rounded-lg text-left transition-all cursor-pointer ${
                          isActivePart
                            ? 'border-2 border-[#22C3E6] shadow-[0_0_22px_rgba(34,195,230,0.32)]'
                            : 'border border-white/10 hover:border-[#22C3E6]/50'
                        }`}
                      >
                        <PosterArtwork
                          src={item.backdropUrl || item.posterUrl}
                          title={item.title}
                          artStyle={item.posterArtStyle}
                          imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090E16]/95 via-[#090E16]/30 to-transparent" />
                        <div className="absolute inset-x-2.5 bottom-2">
                          <p className="font-display text-xs font-bold text-white leading-snug line-clamp-1">
                            {item.title}
                          </p>
                          <p className="text-[10px] font-medium text-slate-300 tabular-nums">
                            {isActivePart ? (
                              <span className="text-[#22C3E6] font-bold">Watching</span>
                            ) : (
                              <span>{item.year}</span>
                            )}
                            {mb ? ` · ${mb} MB` : ''}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT: Ibice bye Series (Episodes) Thumbnails Card (or Star Rating box for single Movies) */}
              <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#141C2A] p-4 space-y-3">
                {freshTitle.type === 'series' && currentSeason ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm sm:text-base font-bold text-white">
                        Episodes
                      </h2>
                      {seasons.length > 1 && (
                        <div className="flex items-center gap-1">
                          {seasons.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSelectedSeasonIdx(idx);
                                setActiveEpisode(s.episodes[0] || null);
                              }}
                              className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                                idx === selectedSeasonIdx
                                  ? 'bg-[#22C3E6] text-[#090E16]'
                                  : 'bg-[#0D131D] text-slate-400 hover:text-white'
                              }`}
                            >
                              S{s.seasonNumber}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[210px] overflow-y-auto pr-0.5">
                      {currentSeason.episodes.map((ep) => {
                        const selected = activeEpisode?.id === ep.id;
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => openEpisodeWatchPage(ep, selectedSeasonIdx)}
                            className={`group relative aspect-[16/10] overflow-hidden rounded-lg text-left transition-all cursor-pointer ${
                              selected
                                ? 'border-2 border-[#22C3E6] shadow-[0_0_16px_rgba(34,195,230,0.28)]'
                                : 'border border-white/10 hover:border-[#22C3E6]/50'
                            }`}
                          >
                            <PosterArtwork
                              src={ep.thumbnailUrl || freshTitle.backdropUrl || freshTitle.posterUrl}
                              title={`Ep ${ep.episodeNumber}`}
                              artStyle={freshTitle.posterArtStyle}
                              imgClassName="h-full w-full object-cover"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090E16]/90 via-transparent to-transparent" />
                            <span
                              className={`absolute left-1.5 bottom-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                selected
                                  ? 'bg-[#22C3E6] text-[#090E16]'
                                  : 'bg-[#090E16]/75 text-white'
                              }`}
                            >
                              Ep {ep.episodeNumber}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-bold text-white uppercase tracking-wider">Rate This Title</span>
                      <span className="tabular-nums text-[#F5C518] font-semibold">
                        {(freshTitle.ratingCount ?? 0) > 0
                          ? `${(freshTitle.averageRating || 0).toFixed(1)} / 5 (${freshTitle.ratingCount})`
                          : 'No ratings yet'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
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
                            className="p-1.5 rounded-lg bg-[#0D131D]/70 hover:scale-110 transition-transform cursor-pointer"
                          >
                            <Star
                              className={`h-5 w-5 ${
                                active ? 'fill-[#F5C518] text-[#F5C518]' : 'text-slate-600 hover:text-slate-300'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                    {freshTitle.synopsis && (
                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                        {freshTitle.synopsis}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Watch Party Panel (preserved right below main Watch Area!) */}
            <WatchPartyPanel
              titleId={freshTitle.id}
              titleName={freshTitle.title}
              episodeId={activeEpisode?.id || null}
              user={user}
              initialPartyCode={initialPartyCode}
              hostPlaybackRef={hostPlaybackRef}
              onJumpToTime={(secs) => setExternalSeekSeconds(secs + Math.random() * 0.001)}
            />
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
                    {freshTitle.seriesStatus === 'completed' ? 'Completed' : 'Ongoing'}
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
                    <p className="text-xs text-slate-400">Interpreter</p>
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
                      ? `Watch S${currentSeason?.seasonNumber || 1} E${activeEpisode.episodeNumber}`
                      : 'Watch Now'}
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
                  <span>Like ({freshTitle.likesCount ?? 0})</span>
                </button>
              </div>

              {/* 1-5 Star Rating Bar */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-xs font-medium text-slate-400">Rate:</span>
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
                    : 'No ratings yet'}
                  {freshTitle.userRating ? ` · Your rating: ${freshTitle.userRating}/5` : ''}
                </span>
              </div>
            </div>
          </section>
        )}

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
                  Episodes
                </h2>
                <p className="text-xs text-slate-400">
                  Choose a season and episode to watch instantly.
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

        {/* Other Series & Movies (shown right below what is playing!) */}
        {relatedTitles.length > 0 && (
          <section className="space-y-4 border-t border-white/[0.08] pt-8">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              {freshTitle.type === 'series' ? 'Other Series & Related' : 'Related on KEGAFILMS'}
            </h2>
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

        {/* Structured Movie Info (Year, Date Added, Runtime, Director, Cast) + Cast & Crew Portraits */}
        <div className="border-t border-white/[0.08] pt-8">
          <TitleCreditsSection title={freshTitle} narrator={narrator} />
        </div>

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
                placeholder="Share your thoughts or ask about this title..."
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
                Sign in to your account to post a comment on this title.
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
                No comments yet. Be the first to comment!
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
                        <span>Reply</span>
                      </button>
                      {replies.length > 0 && (
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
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
                          placeholder={`Reply to ${c.userName}...`}
                          className="h-9 flex-1 rounded-lg border border-white/10 bg-[#090E16] px-3 text-xs text-white placeholder-slate-500 focus:border-[#22C3E6] focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={submittingComment}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#22C3E6] px-3.5 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                            <span>Send</span>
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
      </div>
    </div>
  );
};
