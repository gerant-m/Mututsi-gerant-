import React, { useEffect, useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Narrator, PublicUser } from '../types/cinema';

const GUEST_FOLLOWS_KEY = 'kegafilms_followed_narrators_v1';

function readGuestFollows(): string[] {
  try {
    const raw = window.localStorage.getItem(GUEST_FOLLOWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeGuestFollows(ids: string[]): void {
  try {
    window.localStorage.setItem(GUEST_FOLLOWS_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

interface FollowInterpreterButtonProps {
  narrator: Narrator;
  user: PublicUser | null;
  compact?: boolean;
}

export const FollowInterpreterButton: React.FC<FollowInterpreterButtonProps> = ({
  narrator,
  user,
  compact = false,
}) => {
  const [following, setFollowing] = useState<boolean>(() =>
    user ? Boolean(narrator.isFollowedByUser) : readGuestFollows().includes(narrator.id)
  );
  const [count, setCount] = useState<number>(narrator.followersCount || 0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFollowing(
      user ? Boolean(narrator.isFollowedByUser) : readGuestFollows().includes(narrator.id)
    );
    setCount(narrator.followersCount || 0);
  }, [narrator.id, narrator.isFollowedByUser, narrator.followersCount, user]);

  const handleToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      if (user) {
        const res = await apiRequest<{ following: boolean; followersCount: number }>(
          `/api/narrators/${encodeURIComponent(narrator.id)}/follow`,
          { method: 'POST' }
        );
        setFollowing(res.following);
        setCount(res.followersCount);
      } else {
        const current = readGuestFollows();
        const exists = current.includes(narrator.id);
        const next = exists
          ? current.filter((id) => id !== narrator.id)
          : [...current, narrator.id];
        writeGuestFollows(next);
        setFollowing(!exists);
        setCount((c) => Math.max(0, c + (exists ? -1 : 1)));
      }
    } catch {
      // keep previous state silently
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => void handleToggle(e)}
      disabled={busy}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
        compact ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3.5 text-xs'
      } ${
        following
          ? 'border border-[#DFB76C]/50 bg-[#DFB76C]/15 text-[#DFB76C] hover:bg-[#DFB76C]/25'
          : 'border border-white/15 bg-white/[0.06] text-white hover:bg-white/15'
      }`}
    >
      {following ? (
        <BellRing className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      ) : (
        <Bell className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      )}
      <span>{following ? 'Following' : 'Follow'}</span>
      {count > 0 && <span className="tabular-nums opacity-80">· {count}</span>}
    </button>
  );
};
