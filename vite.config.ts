import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import basicSsl from '@vitejs/plugin-basic-ssl'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // `npm run dev:https`: a self-signed https address so phones can use MIDI out.
    ...(mode === 'https' ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Chord Pad',
        short_name: 'Chord Pad',
        description: 'Play whole chords with one tap to accompany songs.',
        theme_color: '#17181a',
        background_color: '#17181a',
        display: 'fullscreen',
        orientation: 'any',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Keep the app and all piano samples on the phone so it works offline.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,ico,mp3}'] },
    }),
  ],
  // host: true lets a phone on the same Wi-Fi open the dev server.
  server: { host: true },
}))
