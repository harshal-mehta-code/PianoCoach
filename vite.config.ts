import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'mic-worklet.js', 'piano/*.mp3'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,svg,png,mp3}'], globIgnores: ['**/*cyrillic*', '**/*latin-ext*'] },
      manifest: {
        name: 'PianoCoach', short_name: 'PianoCoach', description: 'Learn piano from scratch, with a coach that listens.',
        display: 'standalone', background_color: '#0E2429', theme_color: '#0E2429', start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // The listening tests analyze simulated audio, which can take over 5 seconds on a slow machine.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
})
