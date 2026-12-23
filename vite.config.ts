import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Name des GitHub-Repositorys. Wenn du das Repo anders nennst, NUR hier anpassen.
const REPO = 'hantelhub'

export default defineConfig({
  base: `/${REPO}/`,
  server: { port: 5173 },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'HomeGym – Hanteltraining',
        short_name: 'HomeGym',
        description: 'Trainingspläne, Satz-Tracking und Fortschritt für das Home-Gym',
        lang: 'de',
        theme_color: '#7B1E2B',
        background_color: '#FAF7F5',
        display: 'standalone',
        orientation: 'portrait',
        start_url: `/${REPO}/`,
        scope: `/${REPO}/`,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        cleanupOutdatedCaches: true
      }
    })
  ]
})
