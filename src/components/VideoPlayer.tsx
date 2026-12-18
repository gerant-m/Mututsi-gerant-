import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  Download,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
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
  nextEpisodeLabel?: string;
  onAutoNextEpisode?: () => void;
  onProgress?: (currentSeconds: number, durationSeconds: number) => void;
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
  nextEpisodeLabel,
  onAutoNextEpisode,
  onProgress,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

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

  const activeSource = availableSources[selectedIndex] || availableSources[0];
  const parsed = useMemo(() => parseVideoUrl(activeSource?.url), [activeSource?.url]);
  const derivedMfDownload = useMemo(
    () => deriveMediaFireDownloadUrl([activeSource?.url, bunnyPlayerUrl, downloadUrl]),
    [activeSource?.url, bunnyPlayerUrl, downloadUrl]
  );
  const safeDownload = sanitizeMediaUrl(
    downloadUrl || derivedMfDownload || (parsed.kind === 'video' ? parsed.streamUrl : '')
  );

  useEffect(() => {
    setSelectedIndex(0);
    setPlaybackError(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAutoNextCountdown(null);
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

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {
        setPlaybackError('Unable to start playback for this video source.');
      });
    } else {
      video.pause();
    }
  };

  const seekBy = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
  };

  const cycleRate = () => {
    const rates = [1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  if (parsed.kind === 'unavailable') {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0D0D11] p-6 text-center">
        <AlertTriangle className="h-9 w-9 text-[#D6B46A]" aria-hidden="true" />
        <p className="mt-3 font-display text-lg font-bold text-white">Video Source Unavailable</p>
        <p className="mt-1 max-w-md text-xs sm:text-sm text-zinc-400">{parsed.reason}</p>
      </div>
    );
  }

  if (parsed.kind === 'iframe') {
    return (
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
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
          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.08] bg-[#121216] px-4 py-2.5">
            <span className="text-xs text-zinc-400">Source:</span>
            {availableSources.map((src, idx) => (
              <button
                key={`${src.quality}-${idx}`}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  idx === selectedIndex
                    ? 'bg-[#E50914] text-white'
                    : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'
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

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-black"
    >
      <div className="relative aspect-video w-full bg-black">
        <video
          ref={videoRef}
          poster={resolvePosterImageSrc(posterUrl) || undefined}
          playsInline
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setDuration(v.duration || 0);
            if (initialTimeSeconds > 2 && initialTimeSeconds < (v.duration || 0) - 5) {
              v.currentTime = initialTimeSeconds;
            }
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setCurrentTime(v.currentTime);
            if (onProgress && Math.floor(v.currentTime) % 10 === 0) {
              onProgress(v.currentTime, v.duration || 0);
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            setAutoNextCountdown(null);
          }}
          onPause={() => {
            setIsPlaying(false);
            if (videoRef.current && onProgress) {
              onProgress(videoRef.current.currentTime, videoRef.current.duration || 0);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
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
          onClick={togglePlay}
          className="h-full w-full object-contain cursor-pointer"
        />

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
              }}
              className="absolute right-4 bottom-20 rounded-lg border border-white/25 bg-black/80 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
            >
              {skipRecapSeconds > 0 && currentTime < skipRecapSeconds ? 'Skip Recap' : 'Skip Intro'}
            </button>
          )}

        {/* Netflix-style Auto-Next Episode Countdown */}
        {!playbackError && autoNextCountdown !== null && onAutoNextEpisode && (
          <div className="absolute right-4 bottom-16 z-20 w-[min(320px,calc(100%-2rem))] rounded-xl border border-white/15 bg-[#0D0D11]/95 p-4 shadow-2xl backdrop-blur-md space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6B46A]">
              Episode ikurikira mu masegonda {autoNextCountdown}...
            </p>
            {nextEpisodeLabel && (
              <p className="text-xs sm:text-sm font-bold text-white truncate">
                {nextEpisodeLabel}
              </p>
            )}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setAutoNextCountdown(null);
                  onAutoNextEpisode();
                }}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E50914] px-3 text-xs font-semibold text-white hover:bg-[#c80812] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Reba Ubu</span>
              </button>
              <button
                type="button"
                onClick={() => setAutoNextCountdown(null)}
                className="h-8 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-zinc-200 hover:bg-white/10 cursor-pointer"
              >
                Hagarika
              </button>
            </div>
          </div>
        )}

        {/* Error / Retry Overlay */}
        {playbackError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#09090B]/95 p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400" aria-hidden="true" />
            <h3 className="mt-3 font-display text-lg font-bold text-white">
              Unable to play this video source.
            </h3>
            <p className="mt-1.5 max-w-md text-xs sm:text-sm text-zinc-400">{playbackError}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPlaybackError(null);
                  setRetryKey((k) => k + 1);
                }}
                className="h-10 rounded-lg bg-[#E50914] px-5 text-xs sm:text-sm font-semibold text-white hover:bg-[#c80812] cursor-pointer"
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
      </div>

      {/* Custom Dark Cinema Player Controls */}
      <div className="space-y-2 border-t border-white/[0.08] bg-[#0B0B0F] px-3 sm:px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
            {formatTimeClock(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => {
              const t = Number(e.target.value);
              setCurrentTime(t);
              if (videoRef.current) videoRef.current.currentTime = t;
            }}
            aria-label="Seek timeline"
            className="h-1.5 flex-1 cursor-pointer accent-[#E50914]"
          />
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
            {formatTimeClock(duration)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E50914] text-white hover:bg-[#c80812] cursor-pointer"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              className="flex h-9 items-center gap-1 rounded-lg px-2 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>10s</span>
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              className="flex h-9 items-center gap-1 rounded-lg px-2 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-white cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>10s</span>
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
                className="text-zinc-300 hover:text-white cursor-pointer"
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
                className="w-20 cursor-pointer accent-[#E50914]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {typeof activeSource?.sizeMb === 'number' && activeSource.sizeMb > 0 && (
              <span className="hidden sm:inline-flex h-8 items-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 text-[11px] font-medium text-emerald-300 tabular-nums">
                Data Saver · {activeSource.sizeMb} MB
              </span>
            )}

            <button
              type="button"
              onClick={cycleRate}
              className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 font-mono text-xs text-zinc-200 hover:bg-white/10 cursor-pointer tabular-nums"
            >
              {playbackRate}x
            </button>

            {availableSources.length > 0 && (
              <select
                value={selectedIndex}
                onChange={(e) => setSelectedIndex(Number(e.target.value))}
                aria-label="Select quality"
                className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-2 text-xs text-zinc-200 focus:outline-none"
              >
                {availableSources.map((src, idx) => (
                  <option key={`${src.quality}-${idx}`} value={idx} className="bg-[#121216]">
                    {src.quality}
                    {typeof src.sizeMb === 'number' && src.sizeMb > 0 ? ` · ${src.sizeMb} MB` : ''}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label="Toggle fullscreen"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
