import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  MessageSquare,
  Radio,
  Send,
  Share2,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { PublicUser, WatchPartyMessage, WatchPartyRoom } from '../types/cinema';
import { formatTimeClock } from '../utils/formatters';

interface WatchPartyPanelProps {
  titleId: string;
  titleName: string;
  episodeId?: string | null;
  user: PublicUser | null;
  initialPartyCode?: string | null;
  hostPlaybackRef?: React.MutableRefObject<{ seconds: number; isPlaying: boolean }>;
  onJumpToTime?: (seconds: number) => void;
  onPartyCodeChange?: (code: string | null) => void;
}

export const WatchPartyPanel: React.FC<WatchPartyPanelProps> = ({
  titleId,
  titleName,
  episodeId = null,
  user,
  initialPartyCode = null,
  hostPlaybackRef,
  onJumpToTime,
  onPartyCodeChange,
}) => {
  const [open, setOpen] = useState(Boolean(initialPartyCode));
  const [room, setRoom] = useState<WatchPartyRoom | null>(null);
  const [joinCode, setJoinCode] = useState(initialPartyCode || '');
  const [messages, setMessages] = useState<WatchPartyMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [guestName, setGuestName] = useState(() => {
    try {
      return window.localStorage.getItem('kegafilms_wp_name') || '';
    } catch {
      return '';
    }
  });
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isHost = Boolean(
    room &&
      ((room.hostUserId && user?.id === room.hostUserId) ||
        (!room.hostUserId && window.sessionStorage?.getItem(`kega_wp_host_${room.code}`) === '1'))
  );

  const fetchRoom = useCallback(async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    try {
      const res = await apiRequest<{ party: WatchPartyRoom }>(
        `/api/watch-parties/${encodeURIComponent(clean)}`
      );
      setRoom(res.party);
      setMessages(Array.isArray(res.party.messages) ? res.party.messages : []);
      setError(null);
      return res.party;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Room ntibonetse.');
      return null;
    }
  }, []);

  // Auto-join when opened via ?party=CODE link
  useEffect(() => {
    if (!initialPartyCode) return;
    setOpen(true);
    setJoinCode(initialPartyCode.toUpperCase());
    void fetchRoom(initialPartyCode);
  }, [initialPartyCode, fetchRoom]);

  // Poll room state & live chat every 3s while inside a room
  useEffect(() => {
    if (!room?.code || !open) return;
    const timer = window.setInterval(() => {
      void fetchRoom(room.code);
      if (isHost && hostPlaybackRef?.current) {
        const { seconds, isPlaying } = hostPlaybackRef.current;
        void apiRequest(`/api/watch-parties/${encodeURIComponent(room.code)}/sync`, {
          method: 'POST',
          body: JSON.stringify({ currentSeconds: seconds, isPlaying }),
        }).catch(() => {});
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [room?.code, open, isHost, fetchRoom, hostPlaybackRef]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleCreateRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      const chosenName = (user?.name || guestName.trim() || 'Host').slice(0, 40);
      const res = await apiRequest<{ party: WatchPartyRoom }>('/api/watch-parties', {
        method: 'POST',
        body: JSON.stringify({
          titleId,
          episodeId,
          hostName: chosenName,
          currentSeconds: hostPlaybackRef?.current?.seconds || 0,
          isPlaying: Boolean(hostPlaybackRef?.current?.isPlaying),
        }),
      });
      setRoom(res.party);
      setMessages([]);
      setJoinCode(res.party.code);
      try {
        window.sessionStorage.setItem(`kega_wp_host_${res.party.code}`, '1');
      } catch {
        // ignore storage failures
      }
      onPartyCodeChange?.(res.party.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ntibyakunze gufungura Watch Party.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusy(true);
    const joined = await fetchRoom(joinCode);
    if (joined) {
      onPartyCodeChange?.(joined.code);
    }
    setBusy(false);
  };

  const handleLeave = () => {
    setRoom(null);
    setMessages([]);
    setError(null);
    onPartyCodeChange?.(null);
  };

  const getShareUrl = () => {
    if (!room) return window.location.href;
    const url = new URL(window.location.href);
    url.searchParams.set('party', room.code);
    return url.toString();
  };

  const handleCopyLink = () => {
    const link = getShareUrl();
    navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    const link = getShareUrl();
    const text = `Rebere hamwe natwe "${titleName}" kuri KEGAFILMS Watch Party! Code: ${room?.code}\n${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !chatText.trim() || sending) return;
    const sender = (user?.name || guestName.trim() || 'Umushyitsi').slice(0, 40);
    if (!user && guestName.trim()) {
      try {
        window.localStorage.setItem('kegafilms_wp_name', guestName.trim());
      } catch {
        // ignore storage errors
      }
    }
    setSending(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: WatchPartyMessage }>(
        `/api/watch-parties/${encodeURIComponent(room.code)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ senderName: sender, body: chatText.trim() }),
        }
      );
      setMessages((prev) => [...prev, res.message]);
      setChatText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ubutumwa ntibwagiye.');
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#22C3E6]/35 bg-[#22C3E6]/10 px-3 text-xs font-semibold text-[#7DE4F8] hover:bg-[#22C3E6]/20 transition-colors cursor-pointer"
      >
        <Users className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Watch Party</span>
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-[#22C3E6]/25 bg-[#141C2A] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className={`h-4 w-4 ${room ? 'text-[#22C55E] animate-pulse' : 'text-[#22C3E6]'}`} />
          <h3 className="font-display text-sm font-bold text-white">
            Watch Party {room ? `· Room ${room.code}` : '— Reba hamwe n’inshuti'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Hide Watch Party"
          className="text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">
          {error}
        </p>
      )}

      {!room ? (
        <div className="space-y-3">
          {!user && (
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Izina ryawe (urugero: Kevin)"
              maxLength={40}
              className="h-9 w-full rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateRoom()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#22C3E6] px-4 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] disabled:opacity-60 cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              <span>{busy ? 'Opening...' : 'Fungura Room Nshya'}</span>
            </button>

            <form onSubmit={(e) => void handleJoinRoom(e)} className="flex items-center gap-1.5 flex-1 min-w-[180px]">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Injiza Code (nka ABC123)"
                maxLength={10}
                className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 font-mono text-xs uppercase text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-9 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                Injira
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Share & Sync Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-black/30 p-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-300">
              <span className="font-mono font-bold text-emerald-300">{room.code}</span>
              <span aria-hidden="true">·</span>
              <span>Host: {room.hostName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-indigo-300">
                {formatTimeClock(room.currentSeconds || 0)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!isHost && onJumpToTime && (
                <button
                  type="button"
                  onClick={() => onJumpToTime(room.currentSeconds || 0)}
                  className="h-7 rounded-md bg-emerald-500/20 border border-emerald-400/30 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                >
                  Sync na Host
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-[#25D366]/20 border border-[#25D366]/40 px-2.5 text-[11px] font-semibold text-[#6ee7a0] hover:bg-[#25D366]/30 cursor-pointer"
              >
                <Share2 className="h-3 w-3" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={handleLeave}
                className="h-7 rounded-md px-2 text-[11px] font-medium text-zinc-400 hover:text-white cursor-pointer"
              >
                Sohoka
              </button>
            </div>
          </div>

          {/* Live Chat Feed */}
          <div className="max-h-44 overflow-y-auto rounded-xl border border-white/[0.06] bg-black/35 p-2.5 space-y-1.5">
            {messages.length === 0 ? (
              <p className="flex items-center gap-1.5 text-[11px] text-zinc-500 py-2">
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Nta butumwa burajyamo. Tangira kuganira n’inshuti zawe!</span>
              </p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="text-xs leading-snug">
                  <span className="font-bold text-indigo-300">{m.senderName}: </span>
                  <span className="text-zinc-200">{m.body}</span>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={(e) => void handleSendMessage(e)} className="flex items-center gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Andika ubutumwa..."
              maxLength={280}
              className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !chatText.trim()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#22C3E6] text-[#090E16] hover:bg-[#3ad1f2] disabled:opacity-50 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
