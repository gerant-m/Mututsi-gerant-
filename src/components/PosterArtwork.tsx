import React, { useEffect, useState } from 'react';
import { Film } from 'lucide-react';
import { getPosterGradient } from '../utils/formatters';
import { sanitizeMediaUrl } from '../utils/videoUrl';

interface PosterArtworkProps {
  src?: string | null;
  title: string;
  artStyle?: string;
  subtitle?: string;
  className?: string;
  imgClassName?: string;
}

function resolvePosterImageSrc(raw?: string | null): string {
  const safe = sanitizeMediaUrl(raw);
  if (!safe) return '';
  try {
    const u = new URL(safe, window.location.origin);
    const host = u.hostname.toLowerCase();
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const fileMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
      const id = fileMatch?.[1] || u.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1000`;
      }
    }
  } catch {
    return safe;
  }
  return safe;
}

export const PosterArtwork: React.FC<PosterArtworkProps> = ({
  src,
  title,
  artStyle,
  subtitle,
  className = '',
  imgClassName = 'h-full w-full object-cover',
}) => {
  const safeSrc = resolvePosterImageSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        className={`relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br ${getPosterGradient(artStyle)} p-4 select-none ${className}`}
      >
        <div className="flex items-center justify-between text-[11px] font-medium tracking-wider text-white/40 uppercase">
          <span>KEGAFILMS</span>
          <Film className="h-3.5 w-3.5 text-[#E50914]/80" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <p className="font-display text-base font-bold leading-snug text-white text-balance line-clamp-3">
            {title}
          </p>
          {subtitle && <p className="text-xs text-zinc-400 truncate">{subtitle}</p>}
        </div>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${imgClassName} ${className}`}
      loading="lazy"
    />
  );
};
