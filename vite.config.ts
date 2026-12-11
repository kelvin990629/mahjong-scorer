import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.GITHUB_ACTIONS ? '/mahjong-scorer/' : '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
      ],
      manifest: {
        name: '麻雀計番記分神器｜港麻・港式台麻',
        short_name: '麻雀計番',
        description:
          '港麻（舊章 13 張）與港式台麻（16 張）影相計番、圖解番種參考表、拉／踢半牌桌帳本及 4 人 P2P 共編 PWA',
        theme_color: '#0B1F17',
        background_color: '#0B1F17',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: base,
        scope: base,
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/]react/,
              priority: 30,
            },
            {
              name: 'vendor-dexie',
              test: /node_modules[\\/]dexie/,
              priority: 25,
            },
            {
              name: 'vendor-genai',
              test: /node_modules[\\/]@google[\\/]genai/,
              priority: 22,
            },
            {
              name: 'vendor-p2p',
              test: /node_modules[\\/]@trystero-p2p/,
              priority: 21,
            },
            {
              name: 'vendor-icons',
              test: /node_modules[\\/]lucide-react/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
