"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { SHOWREEL_MEDIA } from "@/data/projects";
import { VideoPlayer } from "./VideoPlayer";
import styles from "./ShowreelModal.module.css";

interface ShowreelModalProps {
  open: boolean;
  initialSeekSeconds?: number;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
}

export function ShowreelModal({
  open,
  initialSeekSeconds = 0,
  onClose,
  restoreFocusTo,
}: ShowreelModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        restoreFocusTo?.focus();
      }
    };

    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose, restoreFocusTo]);

  if (!open) return null;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="showreel-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
          restoreFocusTo?.focus();
        }
      }}
    >
      <div className={styles.dialog}>
        <div className={styles.topBar}>
          <div className={styles.meta}>
            <span id="showreel-modal-title" className="type-h3">
              {SHOWREEL_MEDIA.title}
            </span>
            <span className={`type-mono ${styles.statusBadge}`}>{SHOWREEL_MEDIA.status}</span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className={styles.closeBtn}
            onClick={() => {
              onClose();
              restoreFocusTo?.focus();
            }}
            aria-label="Close showreel player"
          >
            <X size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span className={`type-mono ${styles.closeLabelMobile}`}>CLOSE</span>
            <span className={`type-mono ${styles.closeLabelDesktop}`}>ESC</span>
          </button>
        </div>

        <VideoPlayer
          src={SHOWREEL_MEDIA.fullVideo}
          poster={SHOWREEL_MEDIA.poster}
          captionsUrl={SHOWREEL_MEDIA.captionsUrl}
          title={SHOWREEL_MEDIA.title}
          initialSeekSeconds={initialSeekSeconds}
          autoPlayMuted={true}
        />
      </div>
    </div>
  );
}
