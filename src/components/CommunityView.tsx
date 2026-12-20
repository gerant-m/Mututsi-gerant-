import React, { useMemo, useState } from 'react';
import { Award, Bell, Calendar, Check, Film, Mic, Send, ThumbsUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AwardCycle,
  MovieRequestItem,
  Narrator,
  NarratorVotesSummary,
  PremiereItem,
  PublicUser,
  RedCarpetPost,
} from '../types/cinema';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface CommunityViewProps {
  user: PublicUser | null;
  narrators: Narrator[];
  narratorVotes: NarratorVotesSummary | null;
  awards: AwardCycle[];
  premieres: PremiereItem[];
  redCarpetPosts: RedCarpetPost[];
  movieRequests: MovieRequestItem[];
  onRefreshCommunity: () => Promise<void>;
  onOpenAccount: () => void;
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  user,
  narrators,
  narratorVotes,
  awards,
  premieres,
  redCarpetPosts,
  movieRequests,
  onRefreshCommunity,
  onOpenAccount,
}) => {
  const [reqTitle, setReqTitle] = useState('');
  const [reqType, setReqType] = useState<'movie' | 'series'>('movie');
  const [reqInterpreter, setReqInterpreter] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAccount();
      return;
    }
    if (!reqTitle.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          title: reqTitle.trim(),
          type: reqType,
          interpreterHint: reqInterpreter.trim() || null,
          notes: reqNotes.trim() || null,
        }),
      });
      setReqTitle('');
      setReqInterpreter('');
      setReqNotes('');
      setFeedback('Your movie request has been submitted.');
      await onRefreshCommunity();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  const voteRequest = async (id: string) => {
    if (!user) {
      onOpenAccount();
      return;
    }
    await apiRequest(`/api/requests/${id}/vote`, { method: 'POST' });
    await onRefreshCommunity();
  };

  const remindPremiere = async (id: string) => {
    if (!user) {
      onOpenAccount();
      return;
    }
    await apiRequest(`/api/premieres/${id}/remind`, { method: 'POST' });
    await onRefreshCommunity();
  };

  const castVote = async (categoryId: string, nomineeId: string) => {
    if (!user) {
      onOpenAccount();
      return;
    }
    await apiRequest('/api/awards/vote', {
      method: 'POST',
      body: JSON.stringify({ categoryId, nomineeId }),
    });
    await onRefreshCommunity();
  };

  const [votingNarratorId, setVotingNarratorId] = useState<string | null>(null);

  const narratorLeaderboard = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const c of narratorVotes?.counts || []) {
      countMap.set(c.narratorId, c.voteCount || 0);
    }
    const list = narrators.map((n) => ({
      narrator: n,
      voteCount: countMap.get(n.id) || 0,
    }));
    list.sort((a, b) => b.voteCount - a.voteCount);
    const totalVotes = list.reduce((sum, item) => sum + item.voteCount, 0);
    return { list, totalVotes };
  }, [narrators, narratorVotes]);

  const voteForNarrator = async (narratorId: string) => {
    if (!user) {
      onOpenAccount();
      return;
    }
    setVotingNarratorId(narratorId);
    try {
      await apiRequest(`/api/narrators/${encodeURIComponent(narratorId)}/vote`, {
        method: 'POST',
      });
      await onRefreshCommunity();
    } finally {
      setVotingNarratorId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#080808] pt-24 pb-24">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-12">
        <header className="space-y-2 border-b border-white/[0.08] pb-6">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#D6B46A] uppercase">
            KEGAFILMS Community
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
            Movie Requests, Premieres & KEGA Voices
          </h1>
          <p className="max-w-2xl text-sm text-zinc-400">
            Request your next Agasobanuye film, vote on community picks, set premiere reminders, and follow KEGA Voices news.
          </p>
        </header>

        {/* Tora Umusobanuzi w'Ukwezi */}
        {narratorLeaderboard.list.length > 0 && (
          <section className="space-y-5 rounded-2xl border border-[#D6B46A]/20 bg-[#121216] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#D6B46A]">
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    Amatora y&apos;Ukwezi {narratorVotes?.monthKey ? `(${narratorVotes.monthKey})` : ''}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  Tora Umusobanuzi w&apos;Ukwezi
                </h2>
              </div>
              <span className="text-xs font-medium text-zinc-400 tabular-nums">
                Amajwi yose: {narratorLeaderboard.totalVotes}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {narratorLeaderboard.list.map(({ narrator, voteCount }, idx) => {
                const voted = narratorVotes?.userVotedNarratorId === narrator.id;
                const pct =
                  narratorLeaderboard.totalVotes > 0
                    ? Math.round((voteCount / narratorLeaderboard.totalVotes) * 100)
                    : 0;
                const avatarSrc = resolvePosterImageSrc(narrator.avatarUrl);
                return (
                  <div
                    key={narrator.id}
                    className={`rounded-xl border p-4 space-y-3 transition-colors ${
                      voted
                        ? 'border-[#E50914] bg-[#E50914]/10'
                        : 'border-white/[0.08] bg-[#0A0A0D]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-xs font-bold text-[#D6B46A] tabular-nums">
                          #{idx + 1}
                        </span>
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt={narrator.name}
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 shrink-0 rounded-full object-cover border border-white/10"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-xs font-bold text-white">
                            {(narrator.name || 'KA').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-white truncate">
                            {narrator.name}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {narrator.handle}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={votingNarratorId === narrator.id}
                        onClick={() => void voteForNarrator(narrator.id)}
                        className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                          voted
                            ? 'bg-[#E50914] text-white'
                            : 'border border-white/15 bg-white/[0.05] text-zinc-200 hover:bg-white/10'
                        }`}
                      >
                        {voted && <Check className="h-3.5 w-3.5" />}
                        <span>{voted ? 'Watoye' : 'Tora'}</span>
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full bg-[#E50914] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                        <span>{voteCount} amajwi</span>
                        <span>{pct}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Request an Agasobanuye Title */}
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={(e) => void submitRequest(e)}
            className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 lg:col-span-5"
          >
            <div className="flex items-center gap-2">
              <Film className="h-5 w-5 text-[#E50914]" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-white">Request a Movie or Series</h2>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Title Name</label>
                <input
                  type="text"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="e.g. Drishyam 2, John Wick..."
                  required
                  className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white placeholder-zinc-500 focus:border-[#E50914] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Format</label>
                  <select
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value as 'movie' | 'series')}
                    className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
                  >
                    <option value="movie">Movie</option>
                    <option value="series">Series</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Preferred Interpreter</label>
                  <input
                    type="text"
                    value={reqInterpreter}
                    onChange={(e) => setReqInterpreter(e.target.value)}
                    placeholder="Rocky, Junior Giti..."
                    className="h-11 w-full rounded-lg border border-white/10 bg-[#0A0A0D] px-3.5 text-sm text-white placeholder-zinc-500 focus:border-[#E50914] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Notes (Optional)</label>
                <textarea
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  rows={2}
                  placeholder="Any release year or season details..."
                  className="w-full rounded-lg border border-white/10 bg-[#0A0A0D] p-3 text-sm text-white placeholder-zinc-500 focus:border-[#E50914] focus:outline-none"
                />
              </div>
            </div>

            {feedback && <p className="text-xs text-[#D6B46A]">{feedback}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E50914] px-5 text-sm font-semibold text-white hover:bg-[#c80812] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>{user ? 'Submit Request' : 'Sign In to Submit'}</span>
            </button>
          </form>

          {/* Community Requests List */}
          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-display text-xl font-bold text-white">
              Community Requests ({movieRequests.length})
            </h2>

            {movieRequests.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-8 text-center text-sm text-zinc-400">
                No movie requests yet. Be the first to request an Agasobanuye title.
              </div>
            ) : (
              <div className="space-y-3">
                {movieRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#121216] p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        <span className="font-semibold text-white">{req.title}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{req.type}</span>
                        {req.interpreterHint && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#D6B46A]">{req.interpreterHint}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{req.status}</span>
                      </div>
                      <p className="text-xs text-zinc-500">Requested by {req.userName}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void voteRequest(req.id)}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tabular-nums cursor-pointer ${
                        req.hasVoted
                          ? 'border-[#E50914] bg-[#E50914]/15 text-white'
                          : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>{req.voteCount}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Premieres & Coming Soon */}
        {premieres.length > 0 && (
          <section className="space-y-5 border-t border-white/[0.08] pt-8">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#D6B46A]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-bold text-white">Upcoming Premieres</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {premieres.map((p) => (
                <article
                  key={p.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#D6B46A] tabular-nums">
                      <span>{p.releaseDate}</span>
                      <span className="uppercase">{p.type}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-white">{p.title}</h3>
                    <p className="text-xs sm:text-sm text-zinc-400 line-clamp-3">{p.synopsis}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void remindPremiere(p.id)}
                    className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                      p.hasReminder
                        ? 'border-[#D6B46A] bg-[#D6B46A]/15 text-[#D6B46A]'
                        : 'border-white/15 bg-white/[0.04] text-white hover:bg-white/10'
                    }`}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>
                      {p.hasReminder ? 'Reminder Set' : 'Remind Me'} ({p.reminderCount || 0})
                    </span>
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* KEGA Voices / Red Carpet */}
        {redCarpetPosts.length > 0 && (
          <section className="space-y-5 border-t border-white/[0.08] pt-8">
            <h2 className="font-display text-2xl font-bold text-white">KEGA Voices · Red Carpet</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {redCarpetPosts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-2"
                >
                  <p className="text-xs font-semibold text-[#D6B46A]">
                    {post.category} · {new Date(post.publishedAt).toLocaleDateString()}
                  </p>
                  <h3 className="font-display text-xl font-bold text-white">{post.title}</h3>
                  <p className="text-sm text-zinc-300">{post.summary}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* KEGA Awards Voting */}
        {awards.length > 0 && (
          <section className="space-y-6 border-t border-white/[0.08] pt-8">
            {awards.map((cycle) => (
              <div key={cycle.id} className="space-y-4">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-[#D6B46A]" aria-hidden="true" />
                  <h2 className="font-display text-2xl font-bold text-white">{cycle.title}</h2>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {cycle.categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-3"
                    >
                      <h3 className="font-display text-base font-bold text-white">{cat.name}</h3>
                      <div className="space-y-2">
                        {cat.nominees.map((nom) => {
                          const voted = cat.userVotedNomineeId === nom.id;
                          return (
                            <button
                              key={nom.id}
                              type="button"
                              onClick={() => void castVote(cat.id, nom.id)}
                              className={`flex w-full items-center justify-between rounded-lg border px-4 py-2.5 text-left text-sm cursor-pointer ${
                                voted
                                  ? 'border-[#E50914] bg-[#E50914]/15 text-white'
                                  : 'border-white/10 bg-[#0A0A0D] text-zinc-300 hover:border-white/25'
                              }`}
                            >
                              <span className="font-medium">{nom.name}</span>
                              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                                {nom.voteCount} votes
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
};
