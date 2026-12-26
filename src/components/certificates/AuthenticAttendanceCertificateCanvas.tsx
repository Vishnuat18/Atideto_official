import React from 'react';
import background2Img from '@/assets/certificates/background2.webp';
import atidetoSealImg from '@/assets/certificates/atideto-seal.webp';
import { CertificateBrandLockup } from './CertificateBrandLockup';
import { formatDurationLabel } from '@/constants/registrationOptions';
import { resolveStudentWorkingDays, formatPctLabel } from '@/lib/attendanceWorkingDays';

export interface AuthenticAttendanceData {
  studentName: string;
  collegeName: string;
  department?: string;
  registerNo: string;
  domain: string;
  startDate: string;
  endDate: string;
  duration?: string;
  totalDays?: number;
  totalWorkingDays?: number;
  presentDays?: number;
  attendancePct?: number | string;
  holidayCalendar?: string;
  customWorkingDays?: boolean;
  certId: string;
  issueDate: string;
}

export interface AuthenticAttendanceCertificateCanvasProps {
  data: AuthenticAttendanceData;
  containerRef?: React.Ref<HTMLDivElement>;
  scale?: number;
  sealSize?: number;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function formatAttendanceDate(isoDate: string): string {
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

export const AuthenticAttendanceCertificateCanvas: React.FC<AuthenticAttendanceCertificateCanvasProps> = ({
  data,
  containerRef,
  scale = 1,
  sealSize = 96,
  id = 'official-authentic-attendance-certificate',
  className = '',
  style = {}
}) => {
  const effSealSize = sealSize;
  const department = data.department || 'B.E Computer Science & Engineering';
  const formattedDuration = formatDurationLabel(data.duration, '30 Days');
  const explicitTotal =
    data.totalWorkingDays !== undefined && data.totalWorkingDays > 0
      ? data.totalWorkingDays
      : data.totalDays !== undefined && data.totalDays > 0
      ? data.totalDays
      : undefined;
  const resolvedCalc = resolveStudentWorkingDays({
    startDate: data.startDate,
    endDate: data.endDate,
    duration: data.duration,
    collegeName: data.collegeName,
    attendancePct: data.attendancePct,
    totalWorkingDays: explicitTotal,
    presentDays: data.presentDays,
    holidayCalendar: data.holidayCalendar ?? (explicitTotal !== undefined ? 'CUSTOM' : undefined),
    customWorkingDays: data.customWorkingDays ?? explicitTotal !== undefined,
  });
  const totalWorkingDays = resolvedCalc.totalWorkingDays;
  const presentDays = resolvedCalc.presentDays;
  const attendancePct =
    data.attendancePct !== undefined && data.attendancePct !== ''
      ? typeof data.attendancePct === 'string' && data.attendancePct.endsWith('%')
        ? data.attendancePct
        : `${data.attendancePct}%`
      : formatPctLabel(totalWorkingDays > 0 ? (presentDays / totalWorkingDays) * 100 : 0);
  const effectiveEndDate = data.endDate || resolvedCalc.endDate || data.startDate;

  return (
    <div
      ref={containerRef}
      id={id}
      data-printable="attendance-certificate"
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
      {/* Official Certificate Background Graphic */}
      <img
        src={background2Img}
        alt="Attendance Certificate Background"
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
      <div className="relative z-10 w-full h-full flex flex-col justify-between p-[56px_72px_124px_72px]">
        
        {/* Top Header Row with Centered Official Brand Lockup */}
        <div 
          className="flex items-center justify-center pt-1" 
          style={{ width: '100%', minHeight: '88px', height: '88px' }}
        >
          <CertificateBrandLockup height={84} />
        </div>

        {/* Center Content Section */}
        <div className="flex-1 flex flex-col justify-center space-y-5 text-center py-4">
          
          {/* Main Title Block - Single Line */}
          <div>
            <h1
              style={{
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                fontStyle: 'normal',
                lineHeight: 1.2,
              }}
              className="text-[34px] font-extrabold text-[#0052cc] tracking-[0.04em] uppercase whitespace-nowrap m-0"
            >
              CERTIFICATE OF ATTENDANCE
            </h1>
            <div className="w-24 h-1 bg-[#0052cc] mx-auto rounded-full mt-4 mb-3" />
          </div>

          {/* Subheading */}
          <div>
            <p className="text-[15px] text-slate-600 font-medium m-0">
              This is to certify that
            </p>
          </div>

          {/* Recipient Student Name */}
          <div className="py-1">
            <h2
              style={{
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                fontStyle: 'normal',
                lineHeight: 1.2,
              }}
              className="text-[42px] font-extrabold text-[#0b2545] tracking-[0.01em] uppercase m-0"
            >
              {data.studentName}
            </h2>
          </div>

          {/* Paragraph 1 */}
          <div className="max-w-[706px] mx-auto text-[14.5px] leading-[1.82] text-slate-700 pt-1">
            <p className="m-0">
              bearing <strong className="text-slate-900">Register Number / Roll Number {data.registerNo}</strong>, a student of the <strong className="text-slate-900">{department}</strong> at <strong className="text-slate-900">{data.collegeName}</strong>, has attended the internship conducted by <strong className="text-[#0052cc]">ATIDETO Technologies</strong> in the domain of <strong className="text-slate-900">{data.domain}</strong>.
            </p>
          </div>

          {/* Paragraph 2 */}
          <div className="max-w-[706px] mx-auto text-[14.5px] leading-[1.82] text-slate-700">
            <p className="m-0">
              The internship was undertaken from <strong className="text-slate-900">{formatAttendanceDate(data.startDate)}</strong> to <strong className="text-slate-900">{formatAttendanceDate(effectiveEndDate)}</strong>, for a total duration of <strong className="text-slate-900">{formattedDuration}</strong>, with a recorded attendance of <strong className="text-slate-900">{presentDays} out of {totalWorkingDays} working days ({attendancePct})</strong>.
            </p>
          </div>

          {/* Paragraph 3 */}
          <div className="max-w-[690px] mx-auto text-[13.5px] leading-[1.75] text-slate-600 pt-2">
            <p className="m-0">
              This certificate is issued upon request for academic records, institutional documentation, and internship attendance verification.
            </p>
          </div>

        </div>

        {/* Bottom Section: Single-Line Certificate ID & Date on Left | Seal & Founder on Right */}
        <div className="flex items-end justify-between gap-6 pt-4 pb-2">
          
          {/* Left Column: Metadata — locked to one line per row so Certificate ID never wraps */}
          <div
            data-certificate-meta="true"
            style={{
              display: 'grid',
              gridTemplateColumns: '108px 14px max-content',
              rowGap: '10px',
              alignItems: 'center',
              fontSize: '13px',
              lineHeight: 1.35,
            }}
            className="text-slate-700 font-medium shrink-0"
          >
            <span className="text-slate-600 whitespace-nowrap">Certificate ID</span>
            <span className="text-slate-400 text-center">:</span>
            <strong className="font-mono text-slate-900 font-bold whitespace-nowrap">{data.certId}</strong>

            <span className="text-slate-600 whitespace-nowrap">Date of Issue</span>
            <span className="text-slate-400 text-center">:</span>
            <strong className="text-slate-900 font-semibold whitespace-nowrap">{formatAttendanceDate(data.issueDate)}</strong>
          </div>

          {/* Right Column: Signature Space (Founder and Atideto Technologies centered directly with the blue line) */}
          <div className="flex flex-col items-center ml-auto w-56 text-center shrink-0 pr-2">
            <div className="flex justify-center items-center mb-1.5">
              <img
                src={atidetoSealImg}
                alt="Atideto Official Seal"
                crossOrigin="anonymous"
                style={{
                  width: `${effSealSize}px`,
                  height: `${effSealSize}px`,
                  objectFit: 'contain',
                  display: 'block'
                }}
                className="object-contain drop-shadow-xs"
              />
            </div>
            <div className="w-full border-b-2 border-[#0052cc]/60 mb-2" />
            <p className="font-sans text-[14px] font-bold text-[#0b2545] m-0">
              Founder
            </p>
            <p className="font-sans text-[12.5px] text-slate-600 font-medium m-0 mt-0.5">
              Atideto Technologies
            </p>
          </div>

        </div>

      </div>
    </div>
  );
};
