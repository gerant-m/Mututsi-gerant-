import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  Check,
  Download,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type { VideoSource } from '../types/cinema';
import { formatTimeClock } from '../utils/formatters';
import {
  deriveMediaFireDownloadUrl,
  parseVideoUrl,
  resolvePosterImageSrc,
  sanitizeMediaUrl,
} from '../utils/videoUrl';

interface VideoPlayerProps {
  title: string;
  sources: VideoSource[];
  bunnyPlayerUrl?: string;
  downloadUrl?: string;
  posterUrl?: string;
  skipIntroSeconds?: number;
  skipRecapSeconds?: number;
  initialTimeSeconds?: number;
  restartSignal?: number;
  nextEpisodeLabel?: string;
  externalSeekSeconds?: number | null;
  onAutoNextEpisode?: () => void;
  onProgress?: (currentSeconds: number, durationSeconds: number) => void;
  onPlaybackSync?: (currentSeconds: number, isPlaying: boolean) => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  title,
  sources,
  bunnyPlayerUrl,
  downloadUrl,
  posterUrl,
  skipIntroSeconds = 0,
  skipRecapSeconds = 0,
  initialTimeSeconds = 0,
  restartSignal = 0,
  nextEpisodeLabel,
  externalSeekSeconds = null,
  onAutoNextEpisode,
  onProgress,
  onPlaybackSync,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const availableSources = useMemo(() => {
    const list: VideoSource[] = [...(sources || [])];
    if (bunnyPlayerUrl && !list.some((s) => s.url === bunnyPlayerUrl)) {
      list.unshift({ quality: 'Stream', url: bunnyPlayerUrl });
    }
    return list;
  }, [sources, bunnyPlayerUrl]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<{ side: 'left' | 'right'; key: number } | null>(
    null
  );
  const lastTapRef = useRef<{ time: number; x: number } | null>(null);
  const seekFeedbackTimerRef = useRef<number | null>(null);
  const [dataSaver, setDataSaver] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('kegafilms_data_saver_v1') === '1';
    } catch {
      return false;
    }
  });
  const [resumeNotice, setResumeNotice] = useState<number | null>(null);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const resumeTimerRef = useRef<number | null>(null);

  const pickLowestSourceIndex = useCallback((list: VideoSource[]): number => {
    if (list.length <= 1) return 0;
    const rank = (s: VideoSource) => {
      if (typeof s.sizeMb === 'number' && s.sizeMb > 0) return s.sizeMb;
      const q = (s.quality || '').toLowerCase();
      if (q.includes('240')) return 240;
      if (q.includes('360')) return 360;
      if (q.includes('480') || q.includes('saver')) return 480;
      if (q.includes('720')) return 720;
      if (q.includes('1080') || q.includes('hd')) return 1080;
      return 900;
    };
    let bestIdx = 0;
    let bestScore = rank(list[0]);
    for (let i = 1; i < list.length; i++) {
      const sc = rank(list[i]);
      if (sc < bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, []);

  const toggleDataSaver = useCallback(() => {
    setDataSaver((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('kegafilms_data_saver_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (next && availableSources.length > 1) {
        setSelectedIndex(pickLowestSourceIndex(availableSources));
      }
      return next;
    });
  }, [availableSources, pickLowestSourceIndex]);

  useEffect(() => {
    setSelectedIndex(dataSaver && availableSources.length > 1 ? pickLowestSourceIndex(availableSources) : 0);
  }, [title, dataSaver, availableSources, pickLowestSourceIndex]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const activeSource = availableSources[selectedIndex] || availableSources[0];
  const parsed = useMemo(() => parseVideoUrl(activeSource?.url), [activeSource?.url]);
  const derivedMfDownload = useMemo(
    () => deriveMediaFireDownloadUrl([activeSource?.url, bunnyPlayerUrl, downloadUrl]),
    [activeSource?.url, bunnyPlayerUrl, downloadUrl]
  );
  const safeDownload = sanitizeMediaUrl(
    downloadUrl || derivedMfDownload || (parsed.kind === 'video' ? parsed.streamUrl : '')
  );

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (!isPlaying || isScrubbing) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  }, [isPlaying, isScrubbing]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    if (!isPlaying || isScrubbing) {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setControlsVisible(true);
    } else {
      scheduleHideControls();
    }
    return () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [isPlaying, isScrubbing, scheduleHideControls]);

  useEffect(() => {
    if (externalSeekSeconds === null || !Number.isFinite(externalSeekSeconds) || !videoRef.current) return;
    const target = Math.max(0, externalSeekSeconds);
    videoRef.current.currentTime = target;
    setCurrentTime(target);
    revealControls();
  }, [externalSeekSeconds, revealControls]);

  useEffect(() => {
    setPlaybackError(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAutoNextCountdown(null);
    setControlsVisible(true);
  }, [title, activeSource?.url]);

  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) {
      setAutoNextCountdown(null);
      onAutoNextEpisode?.();
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoNextCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoNextCountdown, onAutoNextEpisode]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || (parsed.kind !== 'video' && parsed.kind !== 'hls')) return;

    setPlaybackError(null);
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (parsed.kind === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls();
        hls.loadSource(parsed.streamUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            setPlaybackError('The HLS stream returned an error or was blocked.');
          }
        });
        hlsRef.current = hls;
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = parsed.streamUrl;
      } else {
        setPlaybackError('This browser cannot play HLS streams directly.');
      }
    } else {
      video.src = parsed.streamUrl;
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [parsed, retryKey]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!restartSignal || !videoRef.current) return;
    videoRef.current.currentTime = 0;
    setCurrentTime(0);
    setAutoNextCountdown(null);
    revealControls();
    void videoRef.current.play().catch(() => {});
  }, [restartSignal, revealControls]);

  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (!videoRef.current || parsed.kind === 'iframe' || parsed.kind === 'unavailable') return;
    if (e.key === ' ' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seekBy(-10);
      triggerSeekFeedback('left');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seekBy(10);
      triggerSeekFeedback('right');
    } else if (e.key.toLowerCase() === 'm') {
      const next = !isMuted;
      setIsMuted(next);
      videoRef.current.muted = next;
      revealControls();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      void toggleFullscreen();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    revealControls();
    if (video.paused) {
      void video.play().catch(() => {
        setPlaybackError('Unable to start playback for this video source.');
      });
    } else {
      video.pause();
    }
  };

  const triggerSeekFeedback = (side: 'left' | 'right') => {
    if (seekFeedbackTimerRef.current) {
      window.clearTimeout(seekFeedbackTimerRef.current);
    }
    setSeekFeedback({ side, key: Date.now() });
    seekFeedbackTimerRef.current = window.setTimeout(() => {
      setSeekFeedback(null);
      seekFeedbackTimerRef.current = null;
    }, 650);
  };

  useEffect(() => {
    return () => {
      if (seekFeedbackTimerRef.current) {
        window.clearTimeout(seekFeedbackTimerRef.current);
      }
    };
  }, []);

  const handleVideoSurfaceClick = (e: React.MouseEvent<HTMLVideoElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
    const now = Date.now();
    const prev = lastTapRef.current;

    if (prev && now - prev.time < 300) {
      lastTapRef.current = null;
      if (relX < 0.35) {
        seekBy(-10);
        triggerSeekFeedback('left');
        return;
      }
      if (relX > 0.65) {
        seekBy(10);
        triggerSeekFeedback('right');
        return;
      }
    }

    lastTapRef.current = { time: now, x: relX };
    if (isPlaying && !controlsVisible) {
      revealControls();
      return;
    }
    togglePlay();
  };

  const seekBy = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const rawDur = video.duration;
    const safeDur = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 0;
    const next = Math.max(
      0,
      safeDur > 0 ? Math.min(safeDur, video.currentTime + delta) : video.currentTime + delta
    );
    if (!Number.isFinite(next)) return;
    video.currentTime = next;
    setCurrentTime(next);
    revealControls();
  };

  const cycleRate = () => {
    const rates = [1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
    revealControls();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        if (typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
        } else if (video && typeof video.webkitEnterFullscreen === 'function') {
          video.webkitEnterFullscreen();
        }
      } else if (typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
    } catch {
      // ignore rejected fullscreen request on restricted mobile webviews
    }
  };

  const canUsePip =
    typeof document !== 'undefined' &&
    Boolean((document as Document & { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled);

  const togglePictureInPicture = async () => {
    const video = videoRef.current;
    if (!video || !canUsePip) return;
    try {
      const doc = document as Document & {
        pictureInPictureElement?: Element | null;
        exitPictureInPicture?: () => Promise<void>;
      };
      if (doc.pictureInPictureElement) {
        await doc.exitPictureInPicture?.();
      } else if ('requestPictureInPicture' in video) {
        await video.requestPictureInPicture();
      }
    } catch {
      // ignore unsupported PiP error
    }
  };

  if (parsed.kind === 'unavailable') {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#141C2A] p-6 text-center">
        <AlertTriangle className="h-9 w-9 text-[#F5C518]" aria-hidden="true" />
        <p className="mt-3 font-display text-lg font-bold text-white">Video Source Unavailable</p>
        <p className="mt-1 max-w-md text-xs sm:text-sm text-slate-400">{parsed.reason}</p>
      </div>
    );
  }

  if (parsed.kind === 'iframe') {
    return (
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#090E16] shadow-2xl">
        <div className="relative aspect-video w-full">
          <iframe
            key={parsed.embedUrl}
            src={parsed.embedUrl}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>
        {availableSources.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.08] bg-[#141C2A] px-4 py-2">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">Server:</span>
            {availableSources.map((src, idx) => (
              <button
                key={`${src.quality}-${idx}`}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                  idx === selectedIndex
                    ? 'bg-[#22C3E6] text-[#090E16]'
                    : 'bg-white/[0.06] text-slate-200 hover:bg-white/10'
                }`}
              >
                {src.quality}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const maxDuration = duration > 0 ? duration : 100;
  const clampedTime = Math.min(currentTime, maxDuration);
  const progressPct = maxDuration > 0 ? (clampedTime / maxDuration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => {
        if (isPlaying && !isScrubbing) setControlsVisible(false);
      }}
      className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#090E16] shadow-2xl select-none"
    >
      {/* Top In-Frame Title & Floating Resume Pill */}
      {!playbackError && (
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-[#090E16]/85 via-[#090E16]/35 to-transparent px-4 pt-3 pb-8 transition-opacity duration-200 ${
            controlsVisible || resumeNotice !== null ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {resumeNotice !== null ? (
              <div className="rounded-lg border border-[#22C3E6]/35 bg-[#0D1626]/85 px-3 py-2 backdrop-blur-md shadow-xl">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Play className="h-3.5 w-3.5 fill-[#22C3E6] text-[#22C3E6]" aria-hidden="true" />
                  <span>Resume from {formatTimeClock(resumeNotice)}</span>
                </div>
                <div className="mt-1.5 h-[3px] w-32 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-[#22C3E6]"
                    style={{
                      width: `${duration > 0 ? Math.min(100, Math.max(8, (resumeNotice / duration) * 100)) : 28}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <p className="truncate font-display text-xs sm:text-sm font-semibold text-white/95 drop-shadow">
                {title}
              </p>
            )}
            {resumeNotice !== null && (
              <p className="hidden sm:block truncate font-display text-xs font-medium text-slate-200/90 drop-shadow">
                {title}
              </p>
            )}
          </div>
        </div>
      )}
      <video
        ref={videoRef}
        poster={resolvePosterImageSrc(posterUrl) || undefined}
        playsInline
        preload={dataSaver ? 'none' : 'metadata'}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          const safeDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
          setDuration(safeDur);
          if (initialTimeSeconds > 2 && safeDur > 0 && initialTimeSeconds < safeDur - 5) {
            v.currentTime = initialTimeSeconds;
            setResumeNotice(initialTimeSeconds);
            if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
            resumeTimerRef.current = window.setTimeout(() => setResumeNotice(null), 4500);
          }
        }}
        onTimeUpdate={(e) => {
          if (isScrubbing) return;
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (onProgress && Math.floor(v.currentTime) % 10 === 0) {
            onProgress(v.currentTime, v.duration || 0);
          }
          if (onPlaybackSync && Math.floor(v.currentTime) % 5 === 0) {
            onPlaybackSync(v.currentTime, !v.paused);
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
          setAutoNextCountdown(null);
          scheduleHideControls();
          if (videoRef.current && onPlaybackSync) {
            onPlaybackSync(videoRef.current.currentTime, true);
          }
        }}
        onPause={() => {
          setIsPlaying(false);
          setControlsVisible(true);
          if (videoRef.current && onProgress) {
            onProgress(videoRef.current.currentTime, videoRef.current.duration || 0);
          }
          if (videoRef.current && onPlaybackSync) {
            onPlaybackSync(videoRef.current.currentTime, false);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setControlsVisible(true);
          if (videoRef.current && onProgress) {
            onProgress(videoRef.current.duration || 0, videoRef.current.duration || 0);
          }
          if (onAutoNextEpisode) {
            setAutoNextCountdown(5);
          }
        }}
        onError={() => {
          if (parsed.kind === 'video' && parsed.provider === 'mediafire') {
            fetch(parsed.streamUrl, {
              headers: { Range: 'bytes=0-1' },
              credentials: 'include',
            })
              .then(async (res) => {
                if (!res.ok) {
                  const ct = res.headers.get('content-type') || '';
                  if (ct.includes('application/json')) {
                    const json = (await res.json()) as { error?: string };
                    if (json?.error) {
                      setPlaybackError(json.error);
                      return;
                    }
                  }
                }
                setPlaybackError(
                  'MediaFire direct stream is unavailable or expired. Use the Download button below to open the file.'
                );
              })
              .catch(() => {
                setPlaybackError(
                  'MediaFire stream returned an error or expired. Use the Download button below.'
                );
              });
            return;
          }
          setPlaybackError(
            'The stream returned an error, was blocked by the remote host, or uses an unsupported format.'
          );
        }}
        onClick={handleVideoSurfaceClick}
        className="h-full w-full object-contain cursor-pointer"
      />

      {/* Double-Tap Seek Feedback Indicator */}
      {seekFeedback && !playbackError && (
        <div
          key={seekFeedback.key}
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 z-20 flex h-16 w-16 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md shadow-xl transition-opacity ${
            seekFeedback.side === 'left' ? 'left-[14%]' : 'right-[14%]'
          }`}
        >
          {seekFeedback.side === 'left' ? (
            <RotateCcw className="h-5 w-5" />
          ) : (
            <RotateCw className="h-5 w-5" />
          )}
          <span className="mt-0.5 font-mono text-[10px] font-bold">
            {seekFeedback.side === 'left' ? '-10s' : '+10s'}
          </span>
        </div>
      )}

      {/* Centered Play Cue when Paused */}
      {!playbackError && !isPlaying && autoNextCountdown === null && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute left-1/2 top-1/2 z-10 flex h-14 w-14 sm:h-16 sm:w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#22C3E6]/60 bg-[#22C3E6]/90 text-[#090E16] shadow-[0_14px_38px_rgba(34,195,230,0.45)] backdrop-blur-md transition-transform hover:scale-105 cursor-pointer"
        >
          <Play className="h-6 w-6 sm:h-7 sm:w-7 fill-current ml-0.5" />
        </button>
      )}

      {/* Skip Recap / Intro Action */}
      {!playbackError &&
        ((skipRecapSeconds > 0 && currentTime < skipRecapSeconds) ||
          (skipIntroSeconds > 0 && currentTime < skipIntroSeconds)) && (
          <button
            type="button"
            onClick={() => {
              if (!videoRef.current) return;
              const target =
                skipRecapSeconds > 0 && currentTime < skipRecapSeconds
                  ? skipRecapSeconds
                  : skipIntroSeconds;
              videoRef.current.currentTime = target;
              setCurrentTime(target);
            }}
            className={`absolute right-4 z-20 rounded-lg border border-white/25 bg-black/75 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-all hover:bg-white/20 cursor-pointer ${
              controlsVisible ? 'bottom-20 sm:bottom-24' : 'bottom-4'
            }`}
          >
            {skipRecapSeconds > 0 && currentTime < skipRecapSeconds ? 'Skip Recap' : 'Skip Intro'}
          </button>
        )}

      {/* Netflix-style Auto-Next Episode Countdown */}
      {!playbackError && autoNextCountdown !== null && onAutoNextEpisode && (
        <div className="absolute right-4 bottom-20 z-30 w-[min(320px,calc(100%-2rem))] rounded-xl border border-[#22C3E6]/35 bg-[#101826]/95 p-4 shadow-2xl backdrop-blur-md space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F5C518]">
            Episode ikurikira mu masegonda {autoNextCountdown}...
          </p>
          {nextEpisodeLabel && (
            <p className="text-xs sm:text-sm font-bold text-white truncate">{nextEpisodeLabel}</p>
          )}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setAutoNextCountdown(null);
                onAutoNextEpisode();
              }}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#22C3E6] px-3 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Reba Ubu</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoNextCountdown(null)}
              className="h-8 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              Hagarika
            </button>
          </div>
        </div>
      )}

      {/* Error / Retry Overlay */}
      {playbackError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#090E16]/95 p-6 text-center">
          <AlertTriangle className="h-10 w-10 text-[#F5C518]" aria-hidden="true" />
          <h3 className="mt-3 font-display text-lg font-bold text-white">
            Unable to play this video source.
          </h3>
          <p className="mt-1.5 max-w-md text-xs sm:text-sm text-slate-400">{playbackError}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setPlaybackError(null);
                setRetryKey((k) => k + 1);
              }}
              className="h-10 rounded-lg bg-[#22C3E6] px-5 text-xs sm:text-sm font-extrabold text-[#090E16] hover:bg-[#3ad1f2] cursor-pointer"
            >
              Retry Playback
            </button>
            {safeDownload && (
              <a
                href={safeDownload}
                download
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 text-xs sm:text-sm font-medium text-white hover:bg-white/15"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  Download File
                  {typeof activeSource?.sizeMb === 'number' && activeSource.sizeMb > 0
                    ? ` (${activeSource.sizeMb} MB)`
                    : ''}
                </span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* In-Frame Bottom Glass Overlay Scrubber & Controls */}
      {!playbackError && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/65 to-transparent px-3 pt-10 pb-2.5 sm:px-4 sm:pb-3 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          {/* Timeline Scrubber Directly at the Bottom Edge Inside the Video */}
          <div className="flex items-center gap-2.5 pb-1.5">
            <span className="font-mono text-[10px] sm:text-[11px] font-medium text-white/90 tabular-nums shrink-0">
              {formatTimeClock(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={maxDuration}
              step={0.1}
              value={clampedTime}
              onPointerDown={() => {
                setIsScrubbing(true);
                setControlsVisible(true);
              }}
              onPointerUp={() => {
                setIsScrubbing(false);
                scheduleHideControls();
              }}
              onMouseUp={() => {
                setIsScrubbing(false);
                scheduleHideControls();
              }}
              onTouchEnd={() => {
                setIsScrubbing(false);
                scheduleHideControls();
              }}
              onChange={(e) => {
                const t = Number(e.target.value);
                setCurrentTime(t);
                if (videoRef.current) videoRef.current.currentTime = t;
              }}
              aria-label="Seek timeline"
              style={{
                background: `linear-gradient(to right, #22C3E6 ${progressPct}%, rgba(255,255,255,0.28) ${progressPct}%)`,
              }}
              className="kega-range flex-1"
            />
            <span className="font-mono text-[10px] sm:text-[11px] text-white/70 tabular-nums shrink-0">
              {formatTimeClock(duration)}
            </span>
          </div>

          {/* Minimal Control Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md hover:bg-[#22C3E6] hover:text-[#090E16] transition-colors cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                ) : (
                  <Play className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => seekBy(-10)}
                aria-label="Rewind 10 seconds"
                className="flex h-8 items-center gap-0.5 rounded-full px-1.5 text-[11px] font-medium text-white/90 hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden xs:inline">10</span>
              </button>

              <button
                type="button"
                onClick={() => seekBy(10)}
                aria-label="Forward 10 seconds"
                className="flex h-8 items-center gap-0.5 rounded-full px-1.5 text-[11px] font-medium text-white/90 hover:bg-white/10 cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden xs:inline">10</span>
              </button>

              <div className="hidden sm:flex items-center gap-2 pl-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !isMuted;
                    setIsMuted(next);
                    if (videoRef.current) videoRef.current.muted = next;
                  }}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="text-white/90 hover:text-white cursor-pointer"
                >
                  {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    setIsMuted(v === 0);
                    if (videoRef.current) {
                      videoRef.current.volume = v;
                      videoRef.current.muted = v === 0;
                    }
                  }}
                  aria-label="Volume"
                  style={{
                    background: `linear-gradient(to right, #ffffff ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.28) ${(isMuted ? 0 : volume) * 100}%)`,
                  }}
                  className="kega-range w-16"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={toggleDataSaver}
                title="Data Saver Mode — saves mobile MB"
                aria-label={dataSaver ? 'Turn off Data Saver' : 'Turn on Data Saver'}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[10px] sm:text-[11px] font-semibold backdrop-blur-md cursor-pointer transition-colors ${
                  dataSaver
                    ? 'bg-[#22C3E6]/25 border border-[#22C3E6]/50 text-[#7DE4F8]'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                <Wifi className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  {typeof activeSource?.sizeMb === 'number' && activeSource.sizeMb > 0
                    ? `${activeSource.sizeMb} MB`
                    : dataSaver
                      ? 'Save MB'
                      : 'HD'}
                </span>
              </button>

              <button
                type="button"
                onClick={cycleRate}
                aria-label="Playback speed"
                className="h-7 rounded-md bg-white/10 px-2 font-mono text-[11px] text-white backdrop-blur-md hover:bg-white/20 cursor-pointer tabular-nums"
              >
                {playbackRate}x
              </button>

              {availableSources.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setQualityMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={qualityMenuOpen}
                    aria-label="Select quality"
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-bold backdrop-blur-md cursor-pointer transition-colors ${
                      qualityMenuOpen
                        ? 'border-[#22C3E6] bg-[#22C3E6]/25 text-white'
                        : 'border-[#22C3E6]/45 bg-[#0F1B2E]/90 text-[#7DE4F8] hover:border-[#22C3E6]'
                    }`}
                  >
                    <span>{activeSource?.quality || 'HD'}</span>
                  </button>

                  {qualityMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 bottom-9 z-40 min-w-[132px] overflow-hidden rounded-lg border border-white/15 bg-[#0E1726]/95 p-1 shadow-2xl backdrop-blur-xl"
                    >
                      {availableSources.map((src, idx) => {
                        const active = idx === selectedIndex;
                        return (
                          <button
                            key={`${src.quality}-${idx}`}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setSelectedIndex(idx);
                              setQualityMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#22C3E6]/20 text-[#22C3E6]'
                                : 'text-slate-200 hover:bg-white/[0.08] hover:text-white'
                            }`}
                          >
                            <span className="truncate">
                              {src.quality}
                              {typeof src.sizeMb === 'number' && src.sizeMb > 0 ? ` · ${src.sizeMb}M` : ''}
                            </span>
                            {active && <Check className="h-3 w-3 shrink-0 text-[#22C3E6]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {canUsePip && (
                <button
                  type="button"
                  onClick={() => void togglePictureInPicture()}
                  aria-label="Picture in Picture"
                  title="Picture in Picture"
                  className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md hover:bg-white/20 cursor-pointer"
                >
                  <PictureInPicture2 className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label="Toggle fullscreen"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md hover:bg-white/20 cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                ) : (
                  <Maximize className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
