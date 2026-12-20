import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import App from './App.tsx'
import './index.css'
import { clearChunkReloadGuard, triggerChunkReloadIfSafe } from './utils/lazyWithRetry'

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerChunkReloadIfSafe();
  });
  window.setTimeout(() => {
    clearChunkReloadGuard();
  }, 8000);
}

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);
