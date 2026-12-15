import React from 'react';
import { Mail, Globe } from 'lucide-react';
import offerLetterBgImage from '@/assets/certificates/background.webp';
import atidetoSealImg from '@/assets/certificates/atideto-seal.webp';
import zyrflowSealImg from '@/assets/certificates/zyrflow-seal.webp';
import { CertificateBrandLockup } from './CertificateBrandLockup';
import { formatDurationLabel } from '@/constants/registrationOptions';

export interface AuthenticOfferLetterData {
  studentName: string;
  collegeName: string;
  studentEmail: string;
  studentPhone: string;
  domain: string;
  duration: string;
  startDate: string;
  endDate: string;
  offerLetterNo: string;
  issueDate: string;
  mode?: string;
  salutation?: string;
}

export interface AuthenticOfferLetterCanvasProps {
  data: AuthenticOfferLetterData;
  containerRef?: React.Ref<HTMLDivElement>;
  scale?: number;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function formatOfferLetterDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (y && m && d && m >= 1 && m <= 12) {
      return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`;
    }
  }
  return isoDate;
}

export const AuthenticOfferLetterCanvas: React.FC<AuthenticOfferLetterCanvasProps> = ({
  data,
  containerRef,
  scale = 1,
  id = 'official-authentic-offer-letter',
  className = '',
  style = {}
}) => {
  const salutation = data.salutation || 'Mr.';
  const mode = data.mode || 'Offline';
  const formattedDuration = formatDurationLabel(data.duration, '30 Days');

  const offerDetailRows = [
    { label: 'Internship Domain', value: data.domain },
    { label: 'Duration', value: formattedDuration },
    { label: 'Start Date', value: formatOfferLetterDate(data.startDate) },
    { label: 'End Date', value: formatOfferLetterDate(data.endDate) },
    { label: 'Mode', value: mode },
  ];

  return (
    <div
      ref={containerRef}
      id={id}
      data-printable="offer-letter"
      style={{
        width: '850px',
        height: '1202px',
        transform: scale !== 1 ? `scale(${scale})` : undefined,
        transformOrigin: 'top left',
        position: scale !== 1 ? 'absolute' : 'relative',
        top: 0,
        left: 0,
        fontFamily: "'Inter', sans-serif",
        ...style
      }}
      className={`relative bg-white text-slate-900 overflow-hidden select-none shrink-0 ${className}`}
    >
      {/* Official Letterhead Background Graphic */}
      <img
        src={offerLetterBgImage}
        alt="Offer Letter Background"
        crossOrigin="anonymous"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '850px',
          height: '1202px',
          objectFit: 'fill',
          zIndex: 0,
          pointerEvents: 'none'
        }}
        className="absolute inset-0 w-full h-full object-fill z-0 pointer-events-none"
      />

      {/* Inner Content Layer */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between p-[48px_64px_34px_64px]">
        
        {/* Upper Body Section */}
        <div className="space-y-4">
          
          {/* Top Centered Brand Lockup (Zyrflow | Atideto) */}
          <div 
            className="flex items-center justify-center pt-1" 
            style={{ width: '100%', minHeight: '85px', height: '85px' }}
          >
            <CertificateBrandLockup height={84} />
          </div>

          {/* Document Title */}
          <div className="text-center pt-2 pb-1">
            <h1
              style={{
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                fontStyle: 'normal',
                lineHeight: 1.25,
              }}
              className="font-extrabold text-[27px] tracking-[0.03em] text-[#0f2e6b] uppercase m-0"
            >
              INTERNSHIP OFFER LETTER
            </h1>
          </div>

          {/* Reference Meta Line */}
          <div className="flex items-center justify-between gap-4 text-[12.5px] pt-1 text-slate-800">
            <div className="whitespace-nowrap">
              <span className="font-semibold text-slate-700">Offer Letter No. : </span>
              <strong className="font-mono text-slate-900">{data.offerLetterNo}</strong>
            </div>
            <div className="whitespace-nowrap">
              <span className="font-semibold text-slate-700">Date : </span>
              <strong className="text-slate-900">{formatOfferLetterDate(data.issueDate)}</strong>
            </div>
          </div>

          {/* Candidate Addressee Block */}
          <div className="space-y-1 text-[13px] leading-[1.48] pt-1">
            <p className="font-bold text-slate-900 m-0">To,</p>
            <p className="font-bold text-slate-900 m-0">
              {salutation}{' '}
              <span className="text-[#1e40af] font-extrabold">{data.studentName}</span>
            </p>
            <p className="text-slate-700 m-0">{data.collegeName}</p>
            <p className="text-slate-600 m-0">{data.studentEmail}</p>
            <p className="text-slate-600 font-mono m-0">{data.studentPhone}</p>
          </div>

          {/* Greeting */}
          <div className="pt-2 text-[13px]">
            <p className="text-slate-900 m-0">
              <span className="font-bold">Dear </span>
              <span className="font-bold text-[#1e40af]">{data.studentName}</span>,
            </p>
          </div>

          {/* Body Paragraph 1 */}
          <div className="text-[13px] leading-[1.66] text-slate-700">
            <p className="m-0">
              We are pleased to offer you an internship opportunity. This internship is designed to provide practical industry exposure, hands-on learning, and real-world project experience while helping you strengthen your technical and professional skills.
            </p>
          </div>

          {/* Section: Internship Details */}
          <div className="pt-1.5">
            <h3 className="text-[14px] font-extrabold text-[#1e40af] mb-2">
              Internship Details
            </h3>

            {/* Details Box — explicit grid-center row geometry keeps labels, colons, and values centered in PNG/PDF */}
            <div className="border border-blue-200/75 rounded-xl bg-blue-50/20 overflow-hidden divide-y divide-blue-200/50">
              {offerDetailRows.map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '170px 18px 1fr',
                    alignItems: 'center',
                    minHeight: '39px',
                    padding: '8px 18px',
                    fontSize: '12.5px',
                    lineHeight: 1.35,
                  }}
                >
                  <span className="font-bold text-[#1e40af] whitespace-nowrap">{row.label}</span>
                  <span className="font-bold text-slate-400 text-center">:</span>
                  <span className="font-medium text-slate-800">{row.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Body Paragraph 2 */}
          <div className="text-[12.5px] leading-[1.66] text-slate-700 pt-1.5">
            <p className="m-0">
              This internship offer letter is issued by Zyrflow Technologies Pvt. Ltd., under the internship program conducted and managed by Atideto Technologies. Upon successful completion of the program requirements, the intern will be eligible to receive a completion certificate issued by Zyrflow Technologies Pvt. Ltd., subject to the applicable certification requirements.
            </p>
          </div>

        </div>

        {/* Signatures & Seals Block - Balanced Bottom Spacing */}
        <div className="mt-auto pt-4 pb-2">
          <p className="text-[13px] font-bold text-slate-900 mb-2">
            Sincerely,
          </p>

          <div className="grid grid-cols-2 gap-8 pt-1 items-end">
            
            {/* Left Column: Atideto Technologies */}
            <div className="space-y-1">
              <p className="text-[12.5px] font-bold text-slate-900">
                For Atideto Technologies
              </p>
              <div className="py-1">
                <img
                  src={atidetoSealImg}
                  alt="Atideto Official Seal"
                  crossOrigin="anonymous"
                  className="w-[100px] h-[100px] object-contain drop-shadow-xs"
                  style={{ width: '100px', height: '100px' }}
                />
              </div>
              <p className="text-[11.5px] text-slate-600 font-medium">
                Coimbatore • Salem
              </p>
            </div>

            {/* Right Column: Zyrflow Technologies Pvt. Ltd. - Aligned to Right Side Corner */}
            <div className="space-y-1 flex flex-col items-end text-right ml-auto">
              <p className="text-[12.5px] font-bold text-slate-900">
                For Zyrflow Technologies Pvt. Ltd.
              </p>
              <div className="py-1 flex justify-end w-full">
                <img
                  src={zyrflowSealImg}
                  alt="Zyrflow Official Seal"
                  crossOrigin="anonymous"
                  className="w-[100px] h-[100px] object-contain drop-shadow-xs"
                  style={{ width: '100px', height: '100px' }}
                />
              </div>
              <p className="text-[11.5px] text-slate-600 font-medium">
                Sikarajapuram, Vellore – 632515
              </p>
            </div>

          </div>
        </div>

        {/* Footer Contact Strip */}
        <div className="pt-4 border-t border-slate-200/70 text-[10.5px] text-slate-600 flex items-center justify-center gap-3" style={{ lineHeight: 1.25 }}>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Mail size={12} className="text-blue-600 shrink-0" />
            <span className="select-none">internships@zyrflow.com</span>
          </span>
          <span className="text-slate-400">•</span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Globe size={12} className="text-blue-600 shrink-0" />
            <span className="select-none">zyrflow.com</span>
          </span>
          <span className="text-slate-400">•</span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Globe size={12} className="text-blue-600 shrink-0" />
            <span className="select-none">atideto.in</span>
          </span>
          <span className="text-slate-400">•</span>
          <span className="font-medium text-slate-700 select-none whitespace-nowrap">Training Partner: Atideto Technologies</span>
        </div>

      </div>
    </div>
  );
};
