import React, { useMemo, useState } from 'react';
import { Bell, Calendar, Check } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Narrator, PremiereItem, PublicUser } from '../types/cinema';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface ComingSoonRailProps {
  premieres: PremiereItem[];
  narrators: Narrator[];
  user: PublicUser | null;
  onRefreshCommunity: () => Promise<void>;
  onOpenAccount: () => void;
}

function formatPremiereCountdown(dateStr: string): string {
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return dateStr || 'Vuba';

  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((startTarget - startToday) / 86_400_000);

  if (diffDays === 0) return 'Uyu munsi';
  if (diffDays === 1) return 'Ejo';
  if (diffDays > 1 && diffDays <= 7) return `Mu minsi ${diffDays}`;
  if (diffDays < 0) return 'Yasohotse';
  return target.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export const ComingSoonRail: React.FC<ComingSoonRailProps> = ({
  premieres,
  narrators,
  user,
  onRefreshCommunity,
  onOpenAccount,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  const upcoming = useMemo(() => {
    if (!Array.isArray(premieres) || premieres.length === 0) return [];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return [...premieres]
      .sort((a, b) => (a.releaseDate || '').localeCompare(b.releaseDate || ''))
      .slice(0, 10);
  }, [premieres]);

  if (upcoming.length === 0) return null;

  const handleToggleReminder = async (item: PremiereItem) => {
    if (!user) {
      onOpenAccount();
      return;
    }
    setBusyId(item.id);
    try {
      await apiRequest(`/api/premieres/${item.id}/remind`, { method: 'POST' });
      await onRefreshCommunity();
    } catch {
      // ignore transient error
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-label="Coming Soon Schedule"
      className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-8"
    >
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-white/[0.08] pb-3">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[#F5C518]" aria-hidden="true" />
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
            Biri Hafi Gusohoka
          </h2>
        </div>
        <span className="text-[11px] sm:text-xs text-slate-400">Gahunda y&apos;izi minsi</span>
      </div>

      <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-1 snap-x">
        {upcoming.map((item) => {
          const poster = resolvePosterImageSrc(item.posterUrl || undefined);
          const narrator = item.narratorId
            ? narrators.find((n) => n.id === item.narratorId)
            : undefined;
          const dateLabel = formatPremiereCountdown(item.releaseDate);
          const reminded = Boolean(item.hasReminder);

          return (
            <article
              key={item.id}
              className="flex w-[250px] sm:w-[275px] shrink-0 snap-start items-center gap-3 rounded-xl border border-white/[0.08] bg-[#141C2A] p-2.5 transition-colors hover:border-[#22C3E6]/50"
            >
              <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-[#1A2436] ring-1 ring-white/[0.08]">
                {poster ? (
                  <img
                    src={poster}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#22C3E6]/25 to-[#0D131D] text-[10px] font-bold text-[#F5C518]">
                    KF
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#F5C518] tabular-nums">
                  {dateLabel}
                </p>
                <h3 className="font-display text-xs sm:text-[13px] font-semibold text-white truncate">
                  {item.title}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {item.type === 'series' ? 'Series' : 'Filime'}
                  {narrator ? ` · ${narrator.name}` : ''}
                </p>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void handleToggleReminder(item)}
                  className={`inline-flex h-6 items-center gap-1 rounded-md px-2 text-[10px] font-semibold transition-colors cursor-pointer ${
                    reminded
                      ? 'bg-[#F5C518]/20 text-[#F5C518]'
                      : 'bg-[#22C3E6]/15 text-[#7DE4F8] hover:bg-[#22C3E6]/25'
                  }`}
                >
                  {reminded ? <Check className="h-3 w-3" /> : <Bell className="h-3 w-3" />}
                  <span>{reminded ? 'Biteguwe' : 'Nyibutsa'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
