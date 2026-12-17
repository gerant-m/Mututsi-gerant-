import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Clock,
  Download,
  Lock,
  MessageSquare,
  Play,
  Send,
  Share2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CommentItem, Episode, Narrator, PublicUser, TitleItem } from '../types/cinema';
import { formatDuration } from '../utils/formatters';
import { deriveMediaFireDownloadUrl, sanitizeMediaUrl } from '../utils/videoUrl';
import { PosterArtwork } from './PosterArtwork';
import { TitleCard } from './TitleCard';
import { VideoPlayer } from './VideoPlayer';

interface TitleDetailViewProps {
  title: TitleItem;
  allTitles: TitleItem[];
  narrators: Narrator[];
  user: PublicUser | null;
  autoPlay?: boolean;
  onClose: () => void;
  onSelectTitle: (title: TitleItem) => void;
  onSelectInterpreter: (narratorId: string) => void;
  onToggleMyList: (titleId: string) => void;
  onToggleWatchLater: (titleId: string) => void;
  onRecordView: (titleId: string) => void;
  onRecordProgress: (titleId: string, progressSeconds: number, durationSeconds?: number, episodeId?: string) => void;
  onOpenVipUpgrade: () => void;
}

export const TitleDetailView: React.FC<TitleDetailViewProps> = ({
  title,
  allTitles,
  narrators,
  user,
  autoPlay = false,
  onClose,
  onSelectTitle,
  onSelectInterpreter,
  onToggleMyList,
  onToggleWatchLater,
  onRecordView,
  onRecordProgress,
  onOpenVipUpgrade,
}) => {
  const [freshTitle, setFreshTitle] = useState<TitleItem>(title);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);

  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(0);
  const [activeEpisode, setActiveEpisode] = useState<Episode | null>(null);
  const [playerActive, setPlayerActive] = useState(autoPlay);

  useEffect(() => {
    setFreshTitle(title);
    setSelectedSeasonIdx(0);
    setPlayerActive(autoPlay);
    const firstEp = title.seasons?.[0]?.episodes?.[0] || null;
    setActiveEpisode(firstEp);
    void onRecordView(title.id);

    let cancelled = false;
    apiRequest<{ title: TitleItem; comments: CommentItem[] }>(`/api/titles/${title.id}`)
      .then((res) => {
        if (cancelled) return;
        setFreshTitle(res.title);
        setComments(res.comments);
        if (res.title.type === 'series' && res.title.seasons?.[0]?.episodes?.[0]) {
          setActiveEpisode(res.title.seasons[0].episodes[0]);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [title.id, autoPlay, onRecordView]);

  const narrator = narrators.find((n) => n.id === freshTitle.narratorId);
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
  const activeDownloadUrl = explicitDownload || derivedDownload;

  const sharePageUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?title=${encodeURIComponent(freshTitle.slug || freshTitle.id)}`
      : '';
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Reba "${freshTitle.title}" (${freshTitle.year}) mu Kinyarwanda kuri KEGAFILMS: ${sharePageUrl}`
  )}`;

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

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSubmittingComment(true);
    setCommentError(null);
    try {
      const res = await apiRequest<{ comment: CommentItem }>(`/api/titles/${freshTitle.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentText.trim() }),
      });
      setComments((prev) => [res.comment, ...prev]);
      setCommentText('');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080808] pt-20 pb-24">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-10">
        {/* Back Button */}
        <div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#121216] px-4 text-xs sm:text-sm font-medium text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Catalog</span>
          </button>
        </div>

        {/* Player Section (when active) */}
        {playerActive && (
          <section className="space-y-4">
            {isLocked ? (
              <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-[#D6B46A]/30 bg-[#121216] p-8 text-center">
                <Lock className="h-10 w-10 text-[#D6B46A]" aria-hidden="true" />
                <h2 className="mt-3 font-display text-2xl font-bold text-white">
                  VIP Membership Required
                </h2>
                <p className="mt-2 max-w-md text-sm text-zinc-300">
                  This Agasobanuye premiere is reserved for KEGAFILMS VIP members. Unlock instant HD streaming and Data Saver downloads.
                </p>
                <button
                  type="button"
                  onClick={onOpenVipUpgrade}
                  className="mt-5 h-11 rounded-lg bg-[#D6B46A] px-6 text-sm font-bold text-black hover:bg-[#c5a155] cursor-pointer"
                >
                  Unlock VIP Access
                </button>
              </div>
            ) : (
              <VideoPlayer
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
                onProgress={(curr, dur) =>
                  void onRecordProgress(freshTitle.id, curr, dur, activeEpisode?.id)
                }
              />
            )}
          </section>
        )}

        {/* Cinematic Details Header */}
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-3">
            <div className="aspect-[2/3] w-full max-w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-[#121216] shadow-2xl">
              <PosterArtwork
                src={freshTitle.posterUrl}
                title={freshTitle.title}
                artStyle={freshTitle.posterArtStyle}
                subtitle={narrator?.name}
              />
            </div>
          </div>

          <div className="space-y-5 lg:col-span-9">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-zinc-400 tabular-nums">
              <span className="text-[#D6B46A] font-semibold">
                {freshTitle.type === 'series' ? 'TV Series' : 'Movie'}
              </span>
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
                  <span className="font-semibold text-[#D6B46A]">VIP</span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
              {freshTitle.title}
            </h1>

            <p className="text-sm text-zinc-400">
              {(Array.isArray(freshTitle.genres) ? freshTitle.genres : []).join(' · ')}
            </p>

            {narrator && (
              <button
                type="button"
                onClick={() => onSelectInterpreter(narrator.id)}
                className="inline-flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#121216] px-4 py-2.5 text-left hover:border-white/25 cursor-pointer"
              >
                <div>
                  <p className="text-xs text-zinc-400">Interpreted by</p>
                  <p className="font-display text-sm font-bold text-white">
                    {narrator.name} <span className="font-normal text-zinc-400">{narrator.handle}</span>
                  </p>
                </div>
              </button>
            )}

            <p className="max-w-3xl text-sm sm:text-base text-zinc-300 leading-relaxed">
              {freshTitle.synopsis || 'No synopsis added yet.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPlayerActive(true)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#E50914] px-6 text-sm font-semibold text-white hover:bg-[#c80812] cursor-pointer"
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
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#121216] px-4 text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                {inMyList ? <Check className="h-4 w-4 text-[#D6B46A]" /> : <Bookmark className="h-4 w-4" />}
                <span>{inMyList ? 'In My List' : 'My List'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleWatchLater(freshTitle.id)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#121216] px-4 text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Clock className={`h-4 w-4 ${inWatchLater ? 'text-[#D6B46A]' : ''}`} />
                <span>{inWatchLater ? 'Saved Watch Later' : 'Watch Later'}</span>
              </button>

              {!isLocked && activeDownloadUrl ? (
                <a
                  href={activeDownloadUrl}
                  download
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#121216] px-4 text-sm font-medium text-zinc-200 hover:bg-white/10"
                >
                  <Download className="h-4 w-4" />
                  <span>Download</span>
                </a>
              ) : !isLocked ? (
                <span className="text-xs text-zinc-500">Download link unavailable</span>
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
            </div>
          </div>
        </section>

        {/* Series Seasons & Episode Navigation */}
        {freshTitle.type === 'series' && (
          <section className="space-y-5 border-t border-white/[0.08] pt-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Seasons & Episodes</h2>
                <p className="text-xs text-zinc-400">
                  Select a season and pick an episode to stream immediately.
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
                        if (s.episodes[0]) setActiveEpisode(s.episodes[0]);
                      }}
                      className={`h-9 rounded-lg px-4 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        idx === selectedSeasonIdx
                          ? 'bg-[#E50914] text-white'
                          : 'border border-white/10 bg-[#121216] text-zinc-300 hover:text-white'
                      }`}
                    >
                      Season {s.seasonNumber}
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
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => {
                        setActiveEpisode(ep);
                        setPlayerActive(true);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`flex items-center justify-between gap-4 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#E50914] bg-[#E50914]/10'
                          : 'border-white/[0.08] bg-[#121216] hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                          <span className="font-mono font-semibold text-white">
                            E{String(ep.episodeNumber).padStart(2, '0')}
                          </span>
                          {ep.durationMinutes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{ep.durationMinutes}m</span>
                            </>
                          )}
                          {epLocked && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#D6B46A] font-semibold">VIP</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                          {ep.title}
                        </h3>
                        {ep.synopsis && (
                          <p className="text-xs text-zinc-400 line-clamp-2">{ep.synopsis}</p>
                        )}
                      </div>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white">
                        {epLocked ? <Lock className="h-4 w-4 text-[#D6B46A]" /> : <Play className="h-4 w-4 fill-current" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl border border-white/[0.08] bg-[#121216] p-6 text-sm text-zinc-400">
                No episodes have been added to this season yet.
              </p>
            )}
          </section>
        )}

        {/* Discussion / Comments */}
        <section className="space-y-4 border-t border-white/[0.08] pt-8">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-[#E50914]" aria-hidden="true" />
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
                placeholder="Share your thoughts on this Agasobanuye release..."
                className="h-11 flex-1 rounded-lg border border-white/10 bg-[#121216] px-4 text-sm text-white placeholder-zinc-500 focus:border-[#E50914] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submittingComment}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#E50914] px-5 text-sm font-semibold text-white hover:bg-[#c80812] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>Post</span>
              </button>
            </form>
          ) : (
            <p className="text-xs sm:text-sm text-zinc-400">
              Sign in via MY KEGA to join the discussion.
            </p>
          )}
          {commentError && <p className="text-xs text-red-400">{commentError}</p>}

          <div className="space-y-3">
            {comments.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-white/[0.06] bg-[#121216] p-4 space-y-1"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="font-semibold text-white">{c.userName}</span>
                  <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="text-sm text-zinc-300">{c.body}</p>
              </div>
            ))}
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
                  onPlay={onSelectTitle}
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
