/**
 * Isolated Document Printing Utility
 * Ensures ONLY the exact certificate or offer letter is printed without any extra page UI,
 * headers, footers, sidebars, or margins, with pixel-perfect A4 portrait sizing.
 * - Internship certificate is vertically placed (centered vertically) and properly fitted in A4 sheet.
 * - Attendance certificate and offer letter fill standard vertical A4 layout without distortion.
 */

import { toast } from 'sonner';
import { captureElementToCanvas, DEFAULT_EXPORT_SCALE, resolveCanonicalSize } from './exportPdfDocument';

export interface PrintDocumentOptions {
  orientation?: 'landscape' | 'portrait';
  title?: string;
  onComplete?: () => void;
}

/**
 * Builds the standalone A4 print HTML shell used inside the isolated print iframe.
 * Uses named ISO `A4 landscape` / `A4 portrait` @page sizing and fluid `100vw` × `100vh`
 * framing so every document fills A4 edge-to-edge on one sheet and stays cleanly
 * centered if a printer driver falls back to another paper size (such as Letter).
 */
export function buildOfficialPrintHtml(
  imageUrl: string,
  title: string,
  isLandscape: boolean
): string {
  const safeTitle = title.replace(/[<>&"]/g, '');
  const pageRule = isLandscape ? 'A4 landscape' : 'A4 portrait';
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
    <style>
      @page {
        size: ${pageRule};
        margin: 0 !important;
      }
      *, *::before, *::after {
        box-sizing: border-box !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: 100% !important;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
        overflow: hidden !important;
      }
      .a4-print-sheet {
        width: 100vw !important;
        height: 100vh !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        overflow: hidden !important;
        page-break-after: avoid !important;
        page-break-inside: avoid !important;
        break-after: avoid !important;
        break-inside: avoid !important;
      }
      .print-doc-img {
        width: 100vw !important;
        height: 100vh !important;
        max-width: 100vw !important;
        max-height: 100vh !important;
        object-fit: contain !important;
        display: block !important;
        margin: 0 !important;
      }
    </style>
  </head>
  <body>
    <div class="a4-print-sheet">
      <img id="printDocumentImg" src="${imageUrl}" class="print-doc-img" alt="${safeTitle}" />
    </div>
  </body>
</html>`;
}

export async function printOfficialDocument(
  sourceElement: HTMLElement | null,
  options: PrintDocumentOptions = {}
): Promise<boolean> {
  if (!sourceElement) {
    console.error('printOfficialDocument: No source element provided');
    toast.error('Unable to find document element to print.');
    return false;
  }

  const {
    orientation,
    title = 'Official Document',
    onComplete
  } = options;

  const { canonicalWidth, canonicalHeight, isLandscape } = resolveCanonicalSize(sourceElement, {
    orientation
  });

  const toastId = toast.loading('Preparing official A4 print document...');

  let imageUrl = '';

  try {
    // 1. High-fidelity capture matching preview 100% (reuses the export raster cache)
    const canvas = await captureElementToCanvas(sourceElement, canonicalWidth, canonicalHeight, DEFAULT_EXPORT_SCALE);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('Failed to encode print image'))),
        'image/jpeg',
        0.95
      );
    });
    imageUrl = URL.createObjectURL(blob);

    // 2. Create isolated hidden print iframe
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      toast.dismiss(toastId);
      toast.error('Print window could not be initialized.');
      return false;
    }

    doc.open();
    doc.write(buildOfficialPrintHtml(imageUrl, title, isLandscape));
    doc.close();

    const printImg = doc.getElementById('printDocumentImg') as HTMLImageElement;
    const triggerPrint = () => {
      toast.dismiss(toastId);
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (err) {
          console.error('Print invocation failed:', err);
          toast.error('Print dialog could not open.');
        } finally {
          if (onComplete) onComplete();
          setTimeout(() => {
            if (iframe.parentNode) {
              document.body.removeChild(iframe);
            }
            if (imageUrl) URL.revokeObjectURL(imageUrl);
          }, 2000);
        }
      }, 250);
    };

    if (printImg && !printImg.complete) {
      printImg.onload = triggerPrint;
      printImg.onerror = triggerPrint;
    } else {
      triggerPrint();
    }

    return true;
  } catch (err) {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    console.error('printOfficialDocument error:', err);
    toast.dismiss(toastId);
    toast.error('Failed to prepare print document.');
    return false;
  }
}


