import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Narrator, PublicUser, TitleItem } from '../types/cinema';
import { resolvePosterImageSrc } from '../utils/videoUrl';
import { FollowInterpreterButton } from './FollowInterpreterButton';
import { TitleCard } from './TitleCard';

interface InterpreterDetailViewProps {
  narrator: Narrator;
  titles: TitleItem[];
  myList: string[];
  user?: PublicUser | null;
  onBack: () => void;
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onToggleMyList: (titleId: string) => void;
}

export const InterpreterDetailView: React.FC<InterpreterDetailViewProps> = ({
  narrator,
  titles,
  myList,
  user = null,
  onBack,
  onSelectTitle,
  onPlayTitle,
  onToggleMyList,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [narrator.id, narrator.avatarUrl]);

  const catalog = titles.filter((t) => t.narratorId === narrator.id);
  const avatarUrl = resolvePosterImageSrc(narrator.avatarUrl);

  return (
    <div className="min-h-screen bg-[#080808] pt-24 pb-24">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-10">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#121216] px-4 text-xs sm:text-sm font-medium text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>All Interpreters</span>
        </button>

        <section className="flex flex-col sm:flex-row items-start sm:items-center gap-6 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 sm:p-8">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border border-white/15 bg-zinc-900">
            {avatarUrl && !imgFailed ? (
              <img
                src={avatarUrl}
                alt={narrator.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center font-display text-2xl font-bold text-white"
                style={{ backgroundColor: narrator.accentColor || '#E50914' }}
              >
                {(narrator.name || 'KA').slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="font-semibold text-[#D6B46A]">Abasobanuzi Profile</span>
              <span aria-hidden="true">·</span>
              <span>{narrator.handle}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{catalog.length} {catalog.length === 1 ? 'Release' : 'Releases'}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              {narrator.name}
            </h1>
            <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">{narrator.bio}</p>
            {narrator.featuredQuote && (
              <blockquote className="text-xs sm:text-sm italic text-[#D6B46A]">
                “{narrator.featuredQuote}”
              </blockquote>
            )}
            <p className="text-xs text-zinc-400">
              Specialties: {(Array.isArray(narrator.specialtyGenres) ? narrator.specialtyGenres : []).join(' · ')}
            </p>
            <div className="pt-1">
              <FollowInterpreterButton narrator={narrator} user={user} />
            </div>
          </div>
        </section>

        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-white">
            {narrator.name} Collection
          </h2>
          {catalog.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-8 text-center text-sm text-zinc-400">
              No movies or series assigned to {narrator.name} yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {catalog.map((item) => (
                <TitleCard
                  key={item.id}
                  title={item}
                  narrator={narrator}
                  inMyList={myList.includes(item.id)}
                  onSelect={onSelectTitle}
                  onPlay={onPlayTitle}
                  onToggleMyList={onToggleMyList}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
