import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

/**
 * Responsive mobile-first bottom sheet (centered modal on sm+ viewports)
 * Keeps primary actions sticky at bottom above virtual keyboard cleanly and
 * honors 44px minimum touch targets + prefers-reduced-motion.
 */
export function MobileBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'sm:max-w-lg',
}: MobileBottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#17202D]/50 transition-opacity motion-reduce:transition-none"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[88dvh] flex flex-col bg-white border border-[#E5E7EB] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden`}
      >
        {/* Mobile grabber indicator */}
        <div className="sm:hidden pt-2 pb-0.5 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Sticky header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#E5E7EB] shrink-0 bg-white">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[#17202D] leading-snug truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#667085] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-w-[44px] min-h-[44px] -mr-2 -my-1.5 inline-flex items-center justify-center rounded-lg text-[#667085] hover:text-[#17202D] hover:bg-[#F7F8FA] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
          {children}
        </div>

        {/* Sticky footer stays reachable with mobile virtual keyboard */}
        {footer && (
          <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#E5E7EB] bg-[#F7F8FA] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
