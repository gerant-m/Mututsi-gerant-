import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Narrator, TitleItem } from '../types/cinema';
import { TitleCard } from './TitleCard';

interface CinemaShelfProps {
  title: string;
  subtitle?: string;
  items: TitleItem[];
  narrators: Narrator[];
  ranked?: boolean;
  myList: string[];
  progressMap?: Map<string, number>;
  onSelectTitle: (title: TitleItem) => void;
  onPlayTitle: (title: TitleItem) => void;
  onToggleMyList?: (titleId: string) => void;
  onViewAll?: () => void;
}

export const CinemaShelf: React.FC<CinemaShelfProps> = ({
  title,
  subtitle,
  items,
  narrators,
  ranked = false,
  myList,
  progressMap,
  onSelectTitle,
  onPlayTitle,
  onToggleMyList,
  onViewAll,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  const scroll = (dir: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const offset = Math.max(280, el.clientWidth * 0.78);
    el.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 py-6">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white truncate">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs sm:text-sm text-zinc-400">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="mr-1 text-xs sm:text-sm font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Browse All
            </button>
          )}
          <button
            type="button"
            onClick={() => scroll('left')}
            aria-label={`Scroll ${title} left`}
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#141C2A] text-slate-300 hover:border-[#22C3E6]/40 hover:bg-[#1A2436] hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scroll('right')}
            aria-label={`Scroll ${title} right`}
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#141C2A] text-slate-300 hover:border-[#22C3E6]/40 hover:bg-[#1A2436] hover:text-white transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {ranked ? (
        <div
          ref={scrollRef}
          className="no-scrollbar flex gap-5 overflow-x-auto pb-2 snap-x"
        >
          {items.map((item, idx) => (
            <div key={item.id} className="snap-start shrink-0">
              <TitleCard
                title={item}
                rank={idx + 1}
                narrator={narrators.find((n) => n.id === item.narratorId)}
                inMyList={myList.includes(item.id)}
                progressPercent={progressMap?.get(item.id)}
                onSelect={onSelectTitle}
                onPlay={onPlayTitle}
                onToggleMyList={onToggleMyList}
              />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="no-scrollbar flex gap-4 sm:gap-5 overflow-x-auto pb-2 snap-x"
        >
          {items.map((item) => (
            <div
              key={item.id}
              className="w-[155px] sm:w-[190px] lg:w-[210px] shrink-0 snap-start"
            >
              <TitleCard
                title={item}
                narrator={narrators.find((n) => n.id === item.narratorId)}
                inMyList={myList.includes(item.id)}
                progressPercent={progressMap?.get(item.id)}
                onSelect={onSelectTitle}
                onPlay={onPlayTitle}
                onToggleMyList={onToggleMyList}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
