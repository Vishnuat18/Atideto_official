"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { prefersReducedMotion } from "@/motion/tokens";

interface ViewportVideoProps {
  src: string;
  poster: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  style?: CSSProperties;
  priorityPoster?: boolean;
}

export function ViewportVideo({
  src,
  poster,
  alt,
  width,
  height,
  className = "",
  style,
  priorityPoster = false,
}: ViewportVideoProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const syncPreference = () => setReduced(prefersReducedMotion());
    syncPreference();
    window.addEventListener("atideto:motion-change", syncPreference);
    return () => window.removeEventListener("atideto:motion-change", syncPreference);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const wrap = wrapRef.current;
    if (!video || !wrap) return;

    if (reduced) {
      video.pause();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && !document.hidden) {
          video.muted = true;
          video.play().catch(() => undefined);
        } else {
          video.pause();
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(wrap);

    const onVis = () => {
      if (document.hidden) {
        video.pause();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [reduced, src]);

  return (
    <div
      ref={wrapRef}
      style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}
    >
      <img
        src={poster}
        alt={alt}
        width={width}
        height={height}
        fetchPriority={priorityPoster ? "high" : "auto"}
        className={className}
        style={{
          ...style,
          position: "relative",
          zIndex: 1,
          width: "100%",
          height: "100%",
          objectFit: "cover",
        }}
      />
      {!reduced && (
        <video
          ref={videoRef}
          src={src}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          onCanPlay={() => setVideoReady(true)}
          className={className}
          style={{
            ...style,
            position: "absolute",
            inset: 0,
            zIndex: 2,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: videoReady ? 1 : 0,
            transition: "opacity 420ms ease",
            pointerEvents: "none",
          }}
        />
      )}
    </div>
  );
}
