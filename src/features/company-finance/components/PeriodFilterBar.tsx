import React from 'react';
import { Calendar } from 'lucide-react';
import { PERIOD_PRESET_OPTIONS, type FinancePeriodPreset } from '../types/finance';
import { getPeriodDisplayLabel } from '../utilities/formatters';

interface PeriodFilterBarProps {
  period: FinancePeriodPreset;
  onPeriodChange: (next: FinancePeriodPreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
}

const MOBILE_LABELS: Record<FinancePeriodPreset, string> = {
  today: 'Today',
  this_week: 'Week',
  this_month: 'Month',
  this_year: 'Year',
  all_time: 'All Time',
  custom: 'Custom',
};

export function PeriodFilterBar({
  period,
  onPeriodChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
}: PeriodFilterBarProps) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5">
        {PERIOD_PRESET_OPTIONS.map((opt) => {
          const active = period === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onPeriodChange(opt.value)}
              className={`min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3.5 rounded-lg text-xs font-medium cursor-pointer border text-center ${
                active
                  ? 'bg-[#17202D] text-white border-[#17202D]'
                  : 'bg-white text-[#667085] border-[#E5E7EB] hover:text-[#17202D] hover:bg-slate-50'
              }`}
            >
              <span className="sm:hidden">{MOBILE_LABELS[opt.value]}</span>
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {period === 'custom' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-white border border-[#E5E7EB]">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[#667085]">From (IST)</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => onCustomStartChange(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[#667085]">To (IST)</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => onCustomEndChange(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </label>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-[11px] text-[#667085]">
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{getPeriodDisplayLabel(period, customStart, customEnd)}</span>
      </div>
    </div>
  );
}
