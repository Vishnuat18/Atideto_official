import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

function backendServerPlugin() {
  return {
    name: 'backend-server-plugin',
    configureServer() {
      import('http').then(http => {
        const req = http.get('http://localhost:5000/api/health', () => {});
        req.on('error', () => {
          import('child_process').then(({ spawn }) => {
            console.log('[Vite] Launching Atideto MySQL backend server on port 5000...');
            const child = spawn('node', ['server/server.cjs'], {
              stdio: 'inherit',
              shell: true
            });
            child.unref();
          });
        });
      });
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  root: __dirname,
  server: {
    host: "::",
    port: 5173,
    cors: true,
    watch: {
      ignored: ['**/studio/**', '**/server/**', '**/dist/**', '**/.git/**'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  plugins: [
    react(),
    backendServerPlugin(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: [
      'react',
      'react-dom',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-router-dom',
      'react-router',
      '@remix-run/router',
      '@tanstack/react-query',
      'framer-motion',
      'react-helmet-async',
      'lucide-react',
      'sonner',
      'next-themes',
    ],
  },
  optimizeDeps: {
    entries: ['index.html', 'src/**/*.{ts,tsx}'],
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-router-dom',
      'react-router',
      '@remix-run/router',
      '@tanstack/react-query',
      '@radix-ui/react-accordion',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-aspect-ratio',
      '@radix-ui/react-avatar',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-collapsible',
      '@radix-ui/react-context-menu',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-hover-card',
      '@radix-ui/react-label',
      '@radix-ui/react-menubar',
      '@radix-ui/react-navigation-menu',
      '@radix-ui/react-popover',
      '@radix-ui/react-progress',
      '@radix-ui/react-radio-group',
      '@radix-ui/react-scroll-area',
      '@radix-ui/react-select',
      '@radix-ui/react-separator',
      '@radix-ui/react-slider',
      '@radix-ui/react-slot',
      '@radix-ui/react-switch',
      '@radix-ui/react-tabs',
      '@radix-ui/react-toast',
      '@radix-ui/react-toggle',
      '@radix-ui/react-toggle-group',
      '@radix-ui/react-tooltip',
      'class-variance-authority',
      'clsx',
      'cmdk',
      'embla-carousel-react',
      'tailwind-merge',
      'lucide-react',
      'react-icons/fa6',
      'react-icons/si',
      'react-icons/tb',
      'sonner',
      'vaul',
      'input-otp',
      'next-themes',
      'react-day-picker',
      'react-dropzone',
      'react-helmet-async',
      'react-hook-form',
      'react-resizable-panels',
      'framer-motion',
      'gsap',
      'gsap/ScrollTrigger',
      'three',
      '@react-three/fiber',
      '@react-three/drei',
      '@react-three/postprocessing',
      'recharts',
      'chart.js',
      'firebase/app',
      'firebase/auth',
      'firebase/database',
      'firebase/firestore',
      'firebase/storage',
      'firebase/analytics',
      'html2canvas',
      'jspdf',
      'dompurify',
      'canvg',
      'rgbcolor',
      'raf',
      'stackblur-canvas',
      'core-js',
      'hls.js',
      '@mediapipe/tasks-vision',
      'jszip',
      'qrcode',
      'jsqr',
      'date-fns',
    ],
  },
  build: {
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'animation-vendor': ['framer-motion'],
          'ui-vendor': [
            '@radix-ui/react-accordion',
            '@radix-ui/react-dialog',
            '@radix-ui/react-slot',
            '@radix-ui/react-tabs',
            '@radix-ui/react-toast'
          ]
        }
      }
    }
  }
});
