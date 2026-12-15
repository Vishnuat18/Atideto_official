"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "@/motion/tokens";
import styles from "./ScrollPlayheadRail.module.css";

gsap.registerPlugin(ScrollTrigger);

export function ScrollPlayheadRail() {
  const fillRef = useRef<HTMLDivElement>(null);
  const [timecode, setTimecode] = useState("00:00:00:00");

  useEffect(() => {
    const fill = fillRef.current;
    if (!fill || prefersReducedMotion()) return;

    const trigger = ScrollTrigger.create({
      start: 0,
      end: () => Math.max(document.documentElement.scrollHeight - window.innerHeight, 1),
      onUpdate: (self) => {
        const p = self.progress;
        gsap.set(fill, { scaleX: p });
        const totalFrames = Math.round(p * 720); // 30s @ 24fps reel metaphor
        const secs = Math.floor(totalFrames / 24);
        const frames = totalFrames % 24;
        setTimecode(`00:00:${String(secs).padStart(2, "0")}:${String(frames).padStart(2, "0")}`);
      },
    });

    return () => {
      trigger.kill();
    };
  }, []);

  return (
    <>
      <div className={styles.railWrap} aria-hidden="true">
        <div ref={fillRef} className={styles.railFill} />
      </div>
      <div className={`type-mono ${styles.hudTimecode}`} aria-hidden="true">
        <span className={styles.dot} />
        <span>PLAYHEAD {timecode}</span>
      </div>
    </>
  );
}
