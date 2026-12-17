import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Privacidade: o service worker guarda só a casca do app (JS, CSS, fontes, ícones).
// Nenhuma resposta de /api é armazenada no aparelho.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon-v2.png', 'apple-touch-icon-v2.png', 'robots.txt'],
      manifest: {
        id: '/',
        name: 'ALN Gym',
        short_name: 'ALN Gym',
        description: 'Treino, saúde e dieta com liberações individuais.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f1f3f2',
        theme_color: '#090b0c',
        categories: ['health', 'fitness', 'lifestyle'],
        icons: [
          { src: '/icons/icon-192-v2.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Treino de hoje', short_name: 'Hoje', url: '/', icons: [{ src: '/icons/icon-192-v2.png', sizes: '192x192' }] },
          { name: 'Semana de treino', short_name: 'Semana', url: '/semana', icons: [{ src: '/icons/icon-192-v2.png', sizes: '192x192' }] },
          { name: 'Dieta do dia', short_name: 'Dieta', url: '/saude', icons: [{ src: '/icons/icon-192-v2.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,webmanifest}', 'icons/*.png', 'brand/*.webp', 'favicon-v2.png', 'apple-touch-icon-v2.png'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } },
  },
  preview: {
    port: 4173,
    proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } },
  },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 1200 },
})
