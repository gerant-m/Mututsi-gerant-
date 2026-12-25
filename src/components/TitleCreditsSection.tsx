import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, User } from 'lucide-react';
import type { CastMember, CrewMember, Narrator, TitleItem } from '../types/cinema';
import { formatDuration } from '../utils/formatters';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface TitleCreditsSectionProps {
  title: TitleItem;
  narrator?: Narrator;
}

const PersonAvatar: React.FC<{ name: string; photoUrl?: string }> = ({ name, photoUrl }) => {
  const safeSrc = resolvePosterImageSrc(photoUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const showImage = Boolean(safeSrc && !failed);

  return (
    <div className="mx-auto flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center overflow-hidden rounded-full bg-[#1A2436] ring-2 ring-[#22C3E6]/35">
      {showImage ? (
        <img
          src={safeSrc}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <User className="h-8 w-8 text-sky-400/80" aria-hidden="true" />
      )}
    </div>
  );
};

export const TitleCreditsSection: React.FC<TitleCreditsSectionProps> = ({ title, narrator }) => {
  const [showAllCast, setShowAllCast] = useState(false);

  const castList: CastMember[] = Array.isArray(title.cast)
    ? title.cast.filter((c) => c && c.name && c.name.trim())
    : [];
  const crewList: CrewMember[] = Array.isArray(title.crew)
    ? title.crew.filter((c) => c && c.name && c.name.trim())
    : [];

  const derivedDirector =
    title.director?.trim() ||
    crewList.find((c) => (c.role || '').toLowerCase().includes('director'))?.name ||
    '';

  const visibleCast = showAllCast ? castList : castList.slice(0, 6);
  const hasMoreCast = castList.length > 6;
  const castNamesPreview = castList.map((c) => c.name).join(', ');

  return (
    <section className="space-y-8">
      {/* Structured Movie Info Card (Year, Runtime, Director, Cast) */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#141C2A] p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
            {title.title}
            {narrator ? <span className="text-slate-400 font-semibold"> — {narrator.name}</span> : null}
          </h2>
          {narrator && (
            <p className="text-xs sm:text-sm text-slate-400">Interpreted by {narrator.name}</p>
          )}
        </div>

        {title.synopsis && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold tracking-wide text-[#F5C518]">Synopsis</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-4xl">
              {title.synopsis}
            </p>
          </div>
        )}

        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-3.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 font-display text-xs font-bold text-indigo-300">
              Y
            </span>
            <div>
              <p className="text-[11px] text-zinc-400 leading-none">Year</p>
              <p className="mt-1 text-sm font-bold text-white tabular-nums">{title.year}</p>
            </div>
          </div>

          {title.addedAt && !Number.isNaN(new Date(title.addedAt).getTime()) && (
            <div className="flex items-center gap-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 font-display text-xs font-bold text-[#22C3E6]">
                R
              </span>
              <div>
                <p className="text-[11px] text-zinc-400 leading-none">Date Added</p>
                <p className="mt-1 text-sm font-bold text-white tabular-nums">
                  {new Date(title.addedAt).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
              </div>
            </div>
          )}

          {(title.durationMinutes || 0) > 0 && (
            <div className="flex items-center gap-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 font-display text-xs font-bold text-emerald-300">
                T
              </span>
              <div>
                <p className="text-[11px] text-zinc-400 leading-none">Runtime</p>
                <p className="mt-1 text-sm font-bold text-white tabular-nums">
                  {formatDuration(title.durationMinutes)}
                </p>
              </div>
            </div>
          )}

          {derivedDirector && (
            <div className="flex items-center gap-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 font-display text-xs font-bold text-rose-300">
                D
              </span>
              <div>
                <p className="text-[11px] text-zinc-400 leading-none">Director</p>
                <p className="mt-1 text-sm font-bold text-white">{derivedDirector}</p>
              </div>
            </div>
          )}

          {castList.length > 0 && (
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 font-display text-xs font-bold text-violet-300">
                C
              </span>
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-400 leading-none">Cast</p>
                <p className="mt-1 text-sm font-bold text-white truncate">{castNamesPreview}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cast Circular Portraits Row + View More */}
      {castList.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-[#F5C518]" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white">
              Cast <span className="text-sm font-medium text-slate-400 tabular-nums">({castList.length})</span>
            </h2>
          </div>

          <div
            className={
              showAllCast
                ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-x-3 gap-y-5'
                : 'flex gap-4 overflow-x-auto pb-2 no-scrollbar sm:grid sm:grid-cols-6 sm:overflow-visible'
            }
          >
            {visibleCast.map((member, idx) => (
              <div
                key={`${member.name}-${idx}`}
                className="w-[88px] shrink-0 text-center sm:w-auto space-y-2"
              >
                <PersonAvatar name={member.name} photoUrl={member.photoUrl} />
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-white leading-tight line-clamp-2">
                    {member.name}
                  </p>
                  {member.character && (
                    <p className="text-[11px] text-slate-400 leading-tight truncate">
                      {member.character}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {hasMoreCast && (
            <button
              type="button"
              onClick={() => setShowAllCast((v) => !v)}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#141C2A] text-xs font-semibold text-slate-200 transition-colors hover:border-[#22C3E6]/40 hover:text-white cursor-pointer"
            >
              <span>{showAllCast ? 'Show Less' : 'View More'}</span>
              {showAllCast ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      )}

      {/* Crew Circular Portraits Row */}
      {crewList.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-[#22C3E6]" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white">
              Crew <span className="text-sm font-medium text-slate-400 tabular-nums">({crewList.length})</span>
            </h2>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar sm:grid sm:grid-cols-6 sm:overflow-visible">
            {crewList.map((member, idx) => (
              <div
                key={`${member.name}-${member.role || idx}-${idx}`}
                className="w-[88px] shrink-0 text-center sm:w-auto space-y-2"
              >
                <PersonAvatar name={member.name} photoUrl={member.photoUrl} />
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-white leading-tight line-clamp-2">
                    {member.name}
                  </p>
                  {member.role && (
                    <p className="text-[11px] text-zinc-400 leading-tight truncate">
                      {member.role}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
