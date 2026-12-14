export function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return '';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatTimeClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function getPosterGradient(styleKey?: string): string {
  switch (styleKey) {
    case 'emerald-ridge':
      return 'from-emerald-950 via-zinc-950 to-black';
    case 'indigo-street':
      return 'from-indigo-950 via-zinc-950 to-black';
    case 'ember-horror':
      return 'from-red-950 via-stone-950 to-black';
    case 'midnight-steel':
      return 'from-slate-900 via-zinc-950 to-black';
    case 'golden-savanna':
      return 'from-amber-950/90 via-zinc-950 to-black';
    case 'noir-crimson':
    default:
      return 'from-rose-950/90 via-zinc-950 to-black';
  }
}

export const DEFAULT_CATEGORIES = [
  'All',
  'Action',
  'Romance',
  'Horror',
  'Indian',
  'Cartoon',
  'Drama',
  'Sci-Fi',
  'Thriller',
  'Comedy',
] as const;
