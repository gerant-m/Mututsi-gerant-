import React from 'react';
import { DEFAULT_CATEGORIES } from '../utils/formatters';
import type { Narrator, TitleItem } from '../types/cinema';

interface CategoryBrowseBarProps {
  titles: TitleItem[];
  narrators: Narrator[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  selectedNarratorId: string;
  onSelectNarratorId: (id: string) => void;
  sortBy: 'latest' | 'popular' | 'alpha';
  onSortChange: (sort: 'latest' | 'popular' | 'alpha') => void;
  showVisualCards?: boolean;
}

const CATEGORY_ACCENTS: Record<string, string> = {
  Action: 'from-cyan-950/75 via-[#162032] to-[#141C2A]',
  Romance: 'from-pink-950/70 via-[#162032] to-[#141C2A]',
  Horror: 'from-red-950/75 via-[#162032] to-[#141C2A]',
  Indian: 'from-amber-950/75 via-[#162032] to-[#141C2A]',
  Cartoon: 'from-sky-950/75 via-[#162032] to-[#141C2A]',
  Drama: 'from-emerald-950/70 via-[#162032] to-[#141C2A]',
  'Sci-Fi': 'from-indigo-950/75 via-[#162032] to-[#141C2A]',
  Thriller: 'from-slate-800/80 via-[#162032] to-[#141C2A]',
  Comedy: 'from-yellow-950/70 via-[#162032] to-[#141C2A]',
};

export const CategoryBrowseBar: React.FC<CategoryBrowseBarProps> = ({
  titles,
  narrators,
  selectedCategory,
  onSelectCategory,
  selectedNarratorId,
  onSelectNarratorId,
  sortBy,
  onSortChange,
  showVisualCards = false,
}) => {
  const dynamicGenres = Array.from(
    new Set([
      ...DEFAULT_CATEGORIES,
      ...titles.flatMap((t) => t.genres || []),
    ])
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-4 pb-2 space-y-4">
      {/* Filter Controls Row */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          {dynamicGenres.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`h-9 rounded-lg px-3.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#22C3E6] text-[#090E16]'
                    : 'bg-[#141C2A] text-slate-300 border border-white/[0.08] hover:text-white hover:border-[#22C3E6]/40'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={selectedNarratorId}
            onChange={(e) => onSelectNarratorId(e.target.value)}
            aria-label="Filter by interpreter"
            className="h-9 rounded-lg border border-white/10 bg-[#141C2A] px-3 text-xs text-slate-200 focus:outline-none focus:border-[#22C3E6]"
          >
            <option value="all">All Interpreters</option>
            {narrators.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as 'latest' | 'popular' | 'alpha')}
            aria-label="Sort titles"
            className="h-9 rounded-lg border border-white/10 bg-[#141C2A] px-3 text-xs text-slate-200 focus:outline-none focus:border-[#22C3E6]"
          >
            <option value="latest">Latest Releases</option>
            <option value="popular">Most Popular</option>
            <option value="alpha">Title (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Category Grid Showcase */}
      {showVisualCards && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9">
          {DEFAULT_CATEGORIES.filter((c) => c !== 'All').map((cat) => {
            const count = titles.filter((t) =>
              (Array.isArray(t.genres) ? t.genres : []).some(
                (g) => typeof g === 'string' && g.toLowerCase() === cat.toLowerCase()
              )
            ).length;
            const active = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(active ? 'All' : cat)}
                className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer bg-gradient-to-br ${
                  CATEGORY_ACCENTS[cat] || 'from-slate-900 to-[#141C2A]'
                } ${
                  active
                    ? 'border-[#22C3E6] ring-1 ring-[#22C3E6]/50'
                    : 'border-white/[0.08] hover:border-[#22C3E6]/40'
                }`}
              >
                <span className="font-display text-sm font-bold text-white group-hover:text-[#22C3E6] transition-colors">
                  {cat}
                </span>
                <span className="mt-2 text-[11px] text-slate-400 tabular-nums">
                  {count} {count === 1 ? 'Title' : 'Titles'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
