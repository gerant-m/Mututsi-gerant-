import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface InterpretersSectionProps {
  narrators: Narrator[];
  titles: TitleItem[];
  onSelectInterpreter: (narratorId: string) => void;
  compact?: boolean;
}

export const InterpretersSection: React.FC<InterpretersSectionProps> = ({
  narrators,
  titles,
  onSelectInterpreter,
  compact = false,
}) => {
  const [failedAvatarIds, setFailedAvatarIds] = useState<Record<string, boolean>>({});
  if (narrators.length === 0) return null;

  const list = compact ? narrators.slice(0, 6) : narrators;

  return (
    <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 py-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white">
            Abasobanuzi · Featured Interpreters
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-zinc-400">
            Explore curated Agasobanuye movie & series collections by voice talent.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((nar, idx) => {
          const count = titles.filter((t) => t.narratorId === nar.id).length;
          const avatarUrl = resolvePosterImageSrc(nar.avatarUrl);
          const showImg = Boolean(avatarUrl && !failedAvatarIds[nar.id]);
          const isGold = idx === 0 || idx === 3;
          return (
            <button
              key={nar.id}
              type="button"
              onClick={() => onSelectInterpreter(nar.id)}
              className="group flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#141C2A] p-4 text-left transition-all duration-200 hover:border-[#22C3E6]/50 hover:bg-[#1A2436] cursor-pointer"
            >
              <div
                className={`h-16 w-16 shrink-0 overflow-hidden rounded-full bg-[#1A2436] ${
                  isGold ? 'kega-ring-gold' : 'kega-ring-cyan'
                }`}
              >
                {showImg ? (
                  <img
                    src={avatarUrl}
                    alt={nar.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedAvatarIds((prev) => ({ ...prev, [nar.id]: true }))
                    }
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center font-display text-lg font-bold text-white"
                    style={{ backgroundColor: nar.accentColor || '#1A2436' }}
                  >
                    {(nar.name || 'KA')
                      .split(' ')
                      .filter(Boolean)
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-white group-hover:text-[#22C3E6] transition-colors truncate">
                    {nar.name}
                  </h3>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#22C3E6]" />
                </div>
                <p className="text-xs text-slate-400 truncate">
                  {nar.handle} · <span className="tabular-nums">{count} {count === 1 ? 'Title' : 'Titles'}</span>
                </p>
                <p className="text-xs text-slate-500 line-clamp-1">
                  {(Array.isArray(nar.specialtyGenres) ? nar.specialtyGenres : []).join(' / ')}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
