"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, Pause, Play, Subtitles, Volume2, VolumeX } from "lucide-react";
import type { AspectFormat } from "@/data/projects";
import styles from "./VideoPlayer.module.css";

interface VideoPlayerProps {
  src: string;
  poster: string;
  captionsUrl?: string;
  title: string;
  aspectRatio?: AspectFormat;
  initialSeekSeconds?: number;
  autoPlayMuted?: boolean;
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VideoPlayer({
  src,
  poster,
  captionsUrl,
  title,
  aspectRatio = "16:9",
  initialSeekSeconds = 0,
  autoPlayMuted = false,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [currentTime, setCurrentTime] = useState(initialSeekSeconds);
  const [duration, setDuration] = useState(0);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleLoaded = () => {
      setDuration(video.duration || 0);
      if (initialSeekSeconds > 0 && initialSeekSeconds < (video.duration || 999)) {
        video.currentTime = initialSeekSeconds;
      }
      if (autoPlayMuted) {
        video.muted = true;
        video
          .play()
          .then(() => setPlaying(true))
          .catch(() => setPlaying(false));
      }
    };

    const handleTimeUpdate = () => setCurrentTime(video.currentTime);
    const handlePlay = () => setPlaying(true);
    const handlePause = () => setPlaying(false);
    const handleEnded = () => setPlaying(false);
    const handleError = () => setMediaError(true);

    video.addEventListener("loadedmetadata", handleLoaded);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("error", handleError);

    return () => {
      video.removeEventListener("loadedmetadata", handleLoaded);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("error", handleError);
    };
  }, [initialSeekSeconds, autoPlayMuted, src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks || video.textTracks.length === 0) return;
    video.textTracks[0].mode = captionsOn ? "showing" : "hidden";
  }, [captionsOn]);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }

  function handleSeek(nextTime: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  }

  const ratioClass =
    aspectRatio === "9:16"
      ? styles.ratio916
      : aspectRatio === "4:5"
        ? styles.ratio45
        : styles.ratio169;

  const playerWidthClass =
    aspectRatio === "9:16"
      ? styles.playerPortrait
      : aspectRatio === "4:5"
        ? styles.playerProduct
        : "";

  return (
    <div ref={containerRef} className={`${styles.player} ${playerWidthClass}`}>
      <div className={`${styles.mediaWrap} ${ratioClass}`}>
        {mediaError ? (
          <div className={styles.errorBox}>
            <img
              src={poster}
              alt={title}
              style={{ maxHeight: "320px", marginInline: "auto", marginBottom: "16px" }}
            />
            <p className="type-mono">Video stream unavailable. Poster frame preserved cleanly.</p>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              src={src}
              poster={poster}
              muted={muted}
              playsInline
              preload="metadata"
              aria-label={title}
              className={styles.video}
              onClick={togglePlay}
            >
              {captionsUrl && (
                <track
                  kind="captions"
                  src={captionsUrl}
                  srcLang="en"
                  label="English captions"
                  default
                />
              )}
            </video>
            {!playing && (
              <button
                type="button"
                className={styles.centerOverlayBtn}
                onClick={togglePlay}
                aria-label={`Play ${title}`}
              >
                <span className={styles.playBadge}>
                  <Play size={16} fill="currentColor" aria-hidden="true" />
                  <span>Play cut</span>
                </span>
              </button>
            )}
          </>
        )}
      </div>

      <div className={styles.controlsBar} role="group" aria-label={`Media controls for ${title}`}>
        <input
          type="range"
          min={0}
          max={duration || 12}
          step={0.1}
          value={currentTime}
          onChange={(e) => handleSeek(Number(e.target.value))}
          aria-label="Seek timeline position"
          className={styles.scrubber}
        />

        <div className={styles.controlsLeft}>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={togglePlay}
            aria-label={playing ? "Pause video" : "Play video"}
          >
            {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
          </button>

          <span className={`type-mono ${styles.timeReadout}`}>
            {formatTimecode(currentTime)} / {formatTimecode(duration)}
          </span>
        </div>

        <div className={styles.controlsRight}>
          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={toggleMute}
            aria-label={muted ? "Unmute audio" : "Mute audio"}
          >
            {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>

          {captionsUrl && (
            <button
              type="button"
              className={`${styles.ctrlBtn} ${captionsOn ? styles.ctrlBtnActive : ""}`}
              onClick={() => setCaptionsOn((prev) => !prev)}
              aria-label={captionsOn ? "Disable captions" : "Enable captions"}
              aria-pressed={captionsOn}
            >
              <Subtitles size={18} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className={styles.ctrlBtn}
            onClick={toggleFullscreen}
            aria-label="Toggle fullscreen playback"
          >
            <Maximize2 size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
