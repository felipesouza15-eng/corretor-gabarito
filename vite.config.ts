import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH: "/" (Vercel, domínio próprio) ou "/<repositório>/" (GitHub Pages).
// O workflow de deploy define automaticamente.
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  base,
  build: { target: 'es2020', sourcemap: true },
  worker: { format: 'es' },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg', 'exemplo.jpg'],
      manifest: {
        id: base,
        name: 'Corretor de Gabarito',
        short_name: 'Gabarito',
        description: 'Corrija cartões-resposta com a câmera do celular: nota na hora, sem internet.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f5f1',
        theme_color: '#f6f5f1',
        categories: ['education', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Corrigir', url: base + '#scan', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Resultados', url: base + '#res', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2,webmanifest}'],
        navigateFallback: base + 'index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
