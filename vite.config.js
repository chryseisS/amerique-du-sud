import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/amerique-du-sud/' : '/',
  build: {
    outDir: 'docs',
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Vanicuña',
        short_name: 'Vanicuña',
        display: 'standalone',
        start_url: '/amerique-du-sud/',
        background_color: '#fdf8f0',
        theme_color: '#fdf8f0',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,jpg,jpeg,webp,svg,json}'],
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        // Tuiles de la carte du voyage : gardées une fois vues, pour
        // rester visibles hors ligne. Plafonné pour ne pas grignoter
        // l'espace des photos du journal.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tuiles-carte',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 180 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
}))