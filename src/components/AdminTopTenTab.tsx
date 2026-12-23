import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Search, Trash2, Trophy } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Narrator, SiteSettings, TitleItem } from '../types/cinema';
import { resolvePosterImageSrc } from '../utils/videoUrl';

interface AdminTopTenTabProps {
  titles: TitleItem[];
  narrators: Narrator[];
  settings: SiteSettings;
  onSaved: (message: string) => Promise<void>;
  onError: (message: string) => void;
}

export const AdminTopTenTab: React.FC<AdminTopTenTabProps> = ({
  titles,
  narrators,
  settings,
  onSaved,
  onError,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    Array.isArray(settings.topTenTitleIds) ? settings.topTenTitleIds.slice(0, 10) : []
  );
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const byId = useMemo(() => new Map(titles.map((t) => [t.id, t])), [titles]);
  const selectedTitles = useMemo(
    () =>
      selectedIds
        .map((id) => byId.get(id))
        .filter((t): t is TitleItem => Boolean(t)),
    [selectedIds, byId]
  );

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return titles
      .filter((t) => t.isPublished !== false && !selectedIds.includes(t.id))
      .filter((t) => {
        if (!q) return true;
        const nar = narrators.find((n) => n.id === t.narratorId)?.name || '';
        return (
          (t.title || '').toLowerCase().includes(q) ||
          nar.toLowerCase().includes(q) ||
          (t.genres || []).some((g) => g.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 30);
  }, [titles, narrators, selectedIds, query]);

  const addTitle = (id: string) => {
    if (selectedIds.includes(id) || selectedIds.length >= 10) return;
    setSelectedIds((prev) => [...prev, id]);
  };

  const removeTitle = (id: string) => {
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const move = (idx: number, dir: -1 | 1) => {
    setSelectedIds((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const saveList = async (idsToSave: string[]) => {
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...settings,
          topTenTitleIds: idsToSave.slice(0, 10),
        }),
      });
      await onSaved(
        idsToSave.length > 0
          ? `Top ${idsToSave.length} curated list saved and live on homepage!`
          : 'Top 10 reset to automatic popularity ranking.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save Top 10 list.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Curated #1 - #10 List */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Top 10 mu Rwanda ({selectedTitles.length}/10)
              </h2>
              <p className="text-xs text-slate-500">
                Pick &amp; order which movies appear in Top 10 on the homepage.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setSelectedIds([]);
                  void saveList([]);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Auto</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveList(selectedIds)}
              className="h-9 rounded-lg bg-[#E50914] px-4 text-xs font-bold text-white hover:bg-[#c80812] cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Top 10'}
            </button>
          </div>
        </div>

        {selectedTitles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-1">
            <p className="text-sm font-semibold text-slate-700">Currently using Auto-Ranking</p>
            <p className="text-xs text-slate-500">
              Select up to 10 titles from the right panel to manually control your homepage Top 10.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {selectedTitles.map((item, idx) => {
              const poster = resolvePosterImageSrc(item.posterUrl);
              const nar = narrators.find((n) => n.id === item.narratorId);
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 font-display text-sm font-extrabold text-amber-400 tabular-nums">
                    {idx + 1}
                  </span>
                  {poster ? (
                    <img
                      src={poster}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-12 w-8 shrink-0 rounded object-cover bg-slate-200"
                    />
                  ) : (
                    <div className="h-12 w-8 shrink-0 rounded bg-slate-200" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">{item.title}</p>
                    <p className="truncate text-xs text-slate-500">
                      {item.year} · {item.type === 'series' ? 'Series' : 'Movie'}
                      {nar ? ` · ${nar.name}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      aria-label="Move up"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedTitles.length - 1}
                      onClick={() => move(idx, 1)}
                      aria-label="Move down"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTitle(item.id)}
                      aria-label="Remove from Top 10"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Search & Add Titles */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-slate-900">Add Movies &amp; Series</h3>
          <p className="text-xs text-slate-500">
            Search your catalog and click Add to place a title into Top 10.
          </p>
        </div>

        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, genre, or interpreter..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-[#E50914] focus:outline-none focus:ring-2 focus:ring-[#E50914]/15"
          />
        </div>

        <div className="max-h-[460px] overflow-y-auto space-y-2 pr-1">
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No matching titles available.</p>
          ) : (
            candidates.map((item) => {
              const poster = resolvePosterImageSrc(item.posterUrl);
              const nar = narrators.find((n) => n.id === item.narratorId);
              const full = selectedIds.length >= 10;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5 hover:bg-slate-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {poster ? (
                      <img
                        src={poster}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-11 w-8 shrink-0 rounded object-cover bg-slate-200"
                      />
                    ) : (
                      <div className="h-11 w-8 shrink-0 rounded bg-slate-200" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {item.year} · {item.views || 0} views
                        {nar ? ` · ${nar.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={full}
                    onClick={() => addTitle(item.id)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-900 hover:text-white hover:border-slate-900 disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
