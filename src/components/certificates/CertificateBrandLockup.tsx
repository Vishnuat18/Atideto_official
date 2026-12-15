import React from 'react';
import zyrflowLogoImg from '@/assets/certificates/zyrflow-logo.png';
import atidetoNewLogoImg from '@/assets/certificates/atideto_new.png';

export interface CertificateBrandLockupProps {
  /** Base header logo scale height in px (matches certificate studio controls). */
  height?: number;
  className?: string;
}

/**
 * Shared header brand lockup rendering Zyrflow paired with the official
 * Atideto Technologies emblem/wordmark across all certificate canvases.
 */
export const CertificateBrandLockup: React.FC<CertificateBrandLockupProps> = ({
  height = 84,
  className = '',
}) => {
  const safeHeight = Math.max(32, Math.round(height));
  // zyrflow-logo.png (395x120) includes the descender on 'y' (x-height 'o' = 54/120 = 45.0% of height,
  // ascender-to-baseline = 86/120 = 71.7%, baseline at y = 90/120 = 75.0%).
  // atideto_new.png (1373x340) has no descender (x-height 'o' = 204/340 = 60.0% of height,
  // 'A' emblem = 325/340 = 95.6%, baseline at y = 328/340 = 96.5%).
  // Scaling Atideto to 0.75x (0.45 / 0.60) matches both the 'o' x-height and the 'A'-to-ascender height
  // exactly, and aligning via marginTop keeps live preview and html2canvas exports pixel-identical.
  const zyrflowHeight = Math.max(28, Math.round(safeHeight * 0.62));
  const atidetoHeight = Number((zyrflowHeight * 0.75).toFixed(2));
  const atidetoTopOffset = Number(
    (zyrflowHeight * (90 / 120) - atidetoHeight * (328 / 340)).toFixed(2)
  );
  const dividerHeight = Math.max(24, Math.round(zyrflowHeight * 0.8));
  const dividerTopOffset = Number((zyrflowHeight * (4 / 120)).toFixed(2));
  const dividerGap = Math.max(12, Math.round(safeHeight * 0.18));

  return (
    <div
      className={`inline-flex items-center select-none ${className}`}
      style={{
        height: `${safeHeight}px`,
        display: 'inline-flex',
        alignItems: 'center',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          height: `${zyrflowHeight}px`,
          display: 'inline-flex',
          alignItems: 'flex-start',
          flexShrink: 0,
        }}
      >
        <img
          src={zyrflowLogoImg}
          alt="Zyrflow"
          crossOrigin="anonymous"
          style={{
            height: `${zyrflowHeight}px`,
            width: 'auto',
            maxHeight: `${zyrflowHeight}px`,
            objectFit: 'contain',
            display: 'block',
            flexShrink: 0,
            marginRight: `${dividerGap}px`,
          }}
        />
        <span
          aria-hidden="true"
          style={{
            width: '1.5px',
            height: `${dividerHeight}px`,
            marginTop: `${dividerTopOffset}px`,
            backgroundColor: '#94a3b8',
            display: 'block',
            flexShrink: 0,
            marginRight: `${dividerGap}px`,
          }}
        />
        <img
          src={atidetoNewLogoImg}
          alt="Atideto"
          crossOrigin="anonymous"
          style={{
            height: `${atidetoHeight}px`,
            width: 'auto',
            maxHeight: `${atidetoHeight}px`,
            marginTop: `${atidetoTopOffset}px`,
            objectFit: 'contain',
            display: 'block',
            flexShrink: 0,
          }}
        />
      </div>
    </div>
  );
};
