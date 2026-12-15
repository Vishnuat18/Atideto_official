import background1 from '@/assets/certificates/background1.webp';
import background2 from '@/assets/certificates/background2.webp';
import background from '@/assets/certificates/background.webp';
import projectBg from '@/assets/certificates/projectbg.png';
import projectBg1 from '@/assets/certificates/projectbg1.png';
import atidetoIconLogo from '@/assets/atideto/logo.png';
import atidetoLogo from '@/assets/certificates/atideto-logo.webp';
import zyrflowLogo from '@/assets/certificates/zyrflow-logo.png';
import atidetoNewLogo from '@/assets/certificates/atideto_new.png';
import atidetoSeal from '@/assets/certificates/atideto-seal.webp';
import zyrflowSeal from '@/assets/certificates/zyrflow-seal.webp';
import msmeLogo from '@/assets/certificates/msme-logo.webp';

const CERTIFICATE_ASSETS = [
  background1,
  background2,
  background,
  projectBg,
  projectBg1,
  atidetoIconLogo,
  atidetoLogo,
  zyrflowLogo,
  atidetoNewLogo,
  atidetoSeal,
  zyrflowSeal,
  msmeLogo,
];

let preloadPromise: Promise<void> | null = null;

/**
 * Warms the HTTP cache for the certificate artwork as soon as the certificates
 * view is opened, so the first preview/export does not wait on ~300 KB of images.
 */
export function preloadCertificateAssets(): Promise<void> {
  if (preloadPromise) return preloadPromise;

  preloadPromise = Promise.all(
    CERTIFICATE_ASSETS.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = src;
        })
    )
  ).then(() => undefined);

  return preloadPromise;
}
