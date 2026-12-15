import React from 'react';
import { Code2, Layers } from 'lucide-react';
import projectCertBgImage from '@/assets/certificates/projectbg1.png';
import msmeLogoImg from '@/assets/certificates/msme-logo.webp';
import atidetoSealImg from '@/assets/certificates/atideto-seal.webp';
import { CertificateBrandLockup } from './CertificateBrandLockup';
import { formatDurationLabel } from '@/constants/registrationOptions';

export interface ProjectCompletionCanvasContentProps {
  id?: string;
  containerRef?: React.Ref<HTMLDivElement>;
  scale: number;
  studentName: string;
  collegeName: string;
  registerNo: string;
  domainName: string;
  projectTitle: string;
  formattedStartDate: string;
  formattedEndDate: string;
  duration: string;
  formattedIssueDate: string;
  certId: string;
  resolvedQrSrc: string;
  nameFont: string;
  nameColor: string;
  signatoryTitle: string;
  supportEmail?: string;
  website?: string;
  udyamId: string;
  effLogoHeight: number;
  effCertTitleSize: number;
  effNameSize: number;
  effDomainFontSize: number;
  effDomainMarginTop: number;
  effDomainMarginBottom: number;
  effBodyFontSize: number;
  effQrSize: number;
  effMetaFontSize: number;
  effFooterFontSize: number;
  effSealSize: number;
}

/**
 * Calibrated 1414x1000 Project Completion Certificate layout using projectbg1.png.
 * Matches the reference layout with top-center Atideto mark, top-right MSME header,
 * centered title, royal blue recipient name, internship + project narrative paragraph,
 * dual Project Title | Internship Domain highlight columns, and bottom-left metadata,
 * bottom-center official seal, and bottom-right Founder signature.
 */
export const ProjectCompletionCanvasContent: React.FC<ProjectCompletionCanvasContentProps> = ({
  id = 'official-authentic-certificate',
  containerRef,
  scale,
  studentName,
  collegeName,
  registerNo,
  domainName,
  projectTitle,
  duration,
  formattedIssueDate,
  certId,
  nameColor,
  signatoryTitle,
  udyamId,
  effLogoHeight,
  effCertTitleSize,
  effNameSize,
  effDomainFontSize,
  effBodyFontSize,
  effMetaFontSize,
  effSealSize,
}) => {
  const resolvedProjectTitle = (projectTitle || '').trim() || domainName || 'Industrial Capstone Project';

  // Typography harmonized with 1414x1000 reference proportions & deterministic html2canvas metrics
  const topLogoHeight = Math.min(106, Math.max(66, Math.round(effLogoHeight)));
  const heroTitleSize = Math.min(68, Math.max(46, Math.round(effCertTitleSize * 1.44)));
  const recipientSize = Math.min(54, Math.max(34, Math.round(effNameSize * 0.92)));
  const recipientColor = !nameColor || nameColor === '#12539c' ? '#0e5fd8' : nameColor;
  const narrativeSize = Math.min(20.5, Math.max(15, Number((effBodyFontSize * 1.02).toFixed(1))));
  const highlightValSize = Math.min(22, Math.max(15.5, Math.round(effDomainFontSize * 1.24)));
  const metaSize = Math.min(16, Math.max(12.5, Number((effMetaFontSize * 1.06).toFixed(1))));
  const sealDiameter = Math.min(118, Math.max(82, Math.round(effSealSize * 0.98)));

  // Split "Founder, ATIDETO Technologies" onto two crisp lines when comma-separated
  const signatoryParts = (signatoryTitle || 'Founder, ATIDETO Technologies')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const sigRole = signatoryParts[0] || 'Founder';
  const sigOrg = signatoryParts.slice(1).join(', ') || 'ATIDETO Technologies';

  return (
    <div
      ref={containerRef}
      id={id}
      data-printable="certificate"
      data-certificate-variant="project"
      style={{
        width: '1414px',
        height: '1000px',
        transform: scale !== 1 ? `scale(${scale})` : undefined,
        transformOrigin: 'top left',
        position: scale !== 1 ? 'absolute' : 'relative',
        top: 0,
        left: 0,
        backgroundColor: '#ffffff',
        overflow: 'hidden',
        fontFamily: "'Inter', 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
        color: '#0a1f44',
        userSelect: 'none',
      }}
    >
      {/* Background Artwork (projectbg1.png) */}
      <img
        src={projectCertBgImage}
        alt="Project Completion Certificate Background"
        crossOrigin="anonymous"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '1414px',
          height: '1000px',
          objectFit: 'cover',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      />

      {/* FULL-WIDTH TOP HEADER BAR: Avoids CSS translateX(-50%) drift in html2canvas and aligns MSME midline */}
      <div
        style={{
          position: 'absolute',
          top: '32px',
          left: '68px',
          right: '68px',
          height: `${Math.max(122, Math.round(topLogoHeight * 1.24))}px`,
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Top-Center Company Lockup (Zyrflow | Atideto) */}
        <CertificateBrandLockup height={topLogoHeight} />

        {/* Top-Right Corner: Ashoka MSME Logo + UDYAM ID pinned to shared header vertical center */}
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <img
            src={msmeLogoImg}
            alt="MSME Registered"
            crossOrigin="anonymous"
            style={{
              height: `${Math.round(topLogoHeight * 1.06)}px`,
              width: 'auto',
              maxHeight: `${Math.round(topLogoHeight * 1.06)}px`,
              maxWidth: `${Math.round(topLogoHeight * 1.95)}px`,
              objectFit: 'contain',
              display: 'block',
            }}
          />
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: `${Math.max(11, Math.round(topLogoHeight * 0.138))}px`,
              fontWeight: 700,
              color: '#000000',
              letterSpacing: '0.3px',
              marginTop: '4px',
              lineHeight: 1.2,
              textAlign: 'center',
            }}
          >
            {udyamId}
          </span>
        </div>
      </div>

      {/* CENTRAL CERTIFICATE CONTENT STAGE (Generous line-heights & flexShrink: 0 for 1:1 html2canvas parity) */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          padding: '166px 130px 230px 130px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          boxSizing: 'border-box',
        }}
      >
        {/* Eyebrow Title */}
        <p
          style={{
            margin: '0 0 8px 0',
            fontSize: '21px',
            fontWeight: 600,
            letterSpacing: '0.30em',
            lineHeight: 1.3,
            color: '#0f172a',
            textTransform: 'uppercase',
            flexShrink: 0,
          }}
        >
          Project Completion
        </p>

        {/* Main Hero Title — lineHeight >= 1.24 prevents uppercase glyphs overflowing onto accent bar in html2canvas */}
        <h1
          style={{
            margin: '0 0 12px 0',
            padding: '0 0 2px 0',
            fontSize: `${heroTitleSize}px`,
            fontWeight: 800,
            letterSpacing: '0.07em',
            lineHeight: 1.24,
            color: '#0a1f44',
            textTransform: 'uppercase',
            flexShrink: 0,
          }}
        >
          Certificate
        </h1>

        {/* Clean Gradient Accent Bar */}
        <div
          style={{
            width: '134px',
            height: '5px',
            borderRadius: '9999px',
            background: 'linear-gradient(90deg, #38bdf8 0%, #0284c7 48%, #0a2558 100%)',
            margin: '0 auto 24px auto',
            flexShrink: 0,
          }}
        />

        {/* Presentation Line */}
        <p
          style={{
            margin: '0 0 12px 0',
            fontSize: '15px',
            fontWeight: 600,
            letterSpacing: '0.34em',
            lineHeight: 1.3,
            color: '#1e293b',
            textTransform: 'uppercase',
            flexShrink: 0,
          }}
        >
          Presented To
        </p>

        {/* Recipient Name in Crisp Royal Blue */}
        <h2
          style={{
            margin: '0 0 18px 0',
            fontSize: `${recipientSize}px`,
            fontWeight: 800,
            lineHeight: 1.24,
            color: recipientColor,
            letterSpacing: '-0.01em',
            textTransform: 'uppercase',
            flexShrink: 0,
          }}
        >
          {studentName}
        </h2>

        {/* Centered Narrative Mentioning Internship & Delivered Project */}
        <p
          style={{
            margin: '0 auto 34px auto',
            maxWidth: '900px',
            fontSize: `${narrativeSize}px`,
            lineHeight: 1.56,
            color: '#1e293b',
            fontWeight: 450,
            flexShrink: 0,
          }}
        >
          For successfully completing the{' '}
          <strong style={{ color: '#0a1f44', fontWeight: 700 }}>{domainName}</strong> internship and delivering
          the project{' '}
          <strong style={{ color: '#0a1f44', fontWeight: 700 }}>&ldquo;{resolvedProjectTitle}&rdquo;</strong> at{' '}
          <strong style={{ color: '#0a1f44', fontWeight: 700 }}>ATIDETO Technologies</strong>, with Register No.{' '}
          <strong style={{ color: '#0a1f44', fontWeight: 700 }}>{registerNo}</strong> from{' '}
          <strong style={{ color: '#0a1f44', fontWeight: 700 }}>{collegeName}</strong>.
        </p>

        {/* DUAL HIGHLIGHT STRIP: PROJECT TITLE | INTERNSHIP DOMAIN */}
        <div
          data-certificate-domain-row="true"
          style={{
            width: '100%',
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div
            data-certificate-domain-box="true"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '34px',
              maxWidth: '1060px',
            }}
          >
            {/* Left Highlight: Project Title */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '18px', textAlign: 'left' }}>
              <Layers size={34} strokeWidth={1.7} color="#0f4c81" style={{ flexShrink: 0 }} />
              <div style={{ width: '1px', height: '46px', backgroundColor: '#cbd5e1', flexShrink: 0 }} />
              <div style={{ maxWidth: '350px' }}>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.18em',
                    color: '#475569',
                    textTransform: 'uppercase',
                    marginBottom: '4px',
                  }}
                >
                  Project Title
                </div>
                <div
                  style={{
                    fontSize: `${highlightValSize}px`,
                    fontWeight: 800,
                    lineHeight: 1.2,
                    color: '#0a1f44',
                    wordBreak: 'break-word',
                  }}
                >
                  {resolvedProjectTitle}
                </div>
              </div>
            </div>

            {/* Center Vertical Hairline */}
            <div style={{ width: '1px', height: '54px', backgroundColor: '#cbd5e1', flexShrink: 0 }} />

            {/* Right Highlight: Internship Domain */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '18px', textAlign: 'left' }}>
              <Code2 size={34} strokeWidth={1.85} color="#0f4c81" style={{ flexShrink: 0 }} />
              <div style={{ width: '1px', height: '46px', backgroundColor: '#cbd5e1', flexShrink: 0 }} />
              <div style={{ maxWidth: '360px' }}>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.18em',
                    color: '#475569',
                    textTransform: 'uppercase',
                    marginBottom: '4px',
                  }}
                >
                  Internship Domain
                </div>
                <div
                  style={{
                    fontSize: `${highlightValSize}px`,
                    fontWeight: 800,
                    lineHeight: 1.2,
                    color: '#0a1f44',
                    wordBreak: 'break-word',
                  }}
                >
                  {domainName}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BAR: Generous left margin, metadata on left, divider, Official Seal in right slot */}
      <div
        style={{
          position: 'absolute',
          left: '210px',
          right: '310px',
          bottom: '64px',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '48px',
        }}
      >
        {/* Bottom-Left: Certificate No., Issue Date & Duration */}
        <div
          data-certificate-meta="true"
          style={{
            display: 'grid',
            gridTemplateColumns: '126px 18px max-content',
            rowGap: '11px',
            alignItems: 'center',
            fontSize: `${metaSize}px`,
            color: '#1e293b',
            textAlign: 'left',
          }}
        >
          <span style={{ fontWeight: 500, color: '#334155', whiteSpace: 'nowrap' }}>Certificate No.</span>
          <span style={{ fontWeight: 600, color: '#64748b' }}>:</span>
          <strong style={{ fontWeight: 800, color: '#0a1f44', letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>{certId}</strong>

          <span style={{ fontWeight: 500, color: '#334155', whiteSpace: 'nowrap' }}>Issue Date</span>
          <span style={{ fontWeight: 600, color: '#64748b' }}>:</span>
          <strong style={{ fontWeight: 800, color: '#0a1f44', whiteSpace: 'nowrap' }}>{formattedIssueDate}</strong>

          <span style={{ fontWeight: 500, color: '#334155', whiteSpace: 'nowrap' }}>Duration</span>
          <span style={{ fontWeight: 600, color: '#64748b' }}>:</span>
          <strong style={{ fontWeight: 800, color: '#0a1f44', whiteSpace: 'nowrap' }}>{formatDurationLabel(duration, '30 Days')}</strong>
        </div>

        {/* Center Vertical Hairline Divider */}
        <div
          style={{
            width: '1px',
            height: '92px',
            backgroundColor: '#cbd5e1',
            flexShrink: 0,
          }}
        />

        {/* Bottom-Right (Replacing signature): Official Seal + Founder Title */}
        <div
          style={{
            width: '248px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            flexShrink: 0,
          }}
        >
          <img
            src={atidetoSealImg}
            alt="ATIDETO Official Seal"
            crossOrigin="anonymous"
            style={{
              width: `${sealDiameter}px`,
              height: `${sealDiameter}px`,
              objectFit: 'contain',
              mixBlendMode: 'multiply',
              marginBottom: '6px',
            }}
          />
          <div
            style={{
              width: '236px',
              height: '1.5px',
              backgroundColor: 'rgba(11, 37, 69, 0.78)',
              marginBottom: '7px',
            }}
          />
          <div
            style={{
              fontSize: `${Math.max(14, Math.round(metaSize * 0.98))}px`,
              fontWeight: 800,
              color: '#0a1f44',
              lineHeight: 1.25,
            }}
          >
            {sigRole}, {sigOrg}
          </div>
        </div>
      </div>
    </div>
  );
};
