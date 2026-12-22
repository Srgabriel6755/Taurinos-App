import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/Taurinos-App/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'widgets/rebanho-widget.json'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/(server\.arcgisonline\.com|mt1\.google\.com|tile\.openstreetmap\.org)\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'taurinos-satelite-cache',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 30
              }
            }
          }
        ]
      },
      manifest: {
        name: 'Taurinos · Gestão Pecuária',
        short_name: 'Taurinos',
        description: 'Gestão de rebanho, pastagens e mapeamento por satélite HD',
        theme_color: '#1b4332',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/Taurinos-App/',
        scope: '/Taurinos-App/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ],
        shortcuts: [
          {
            name: 'Novo Registro',
            short_name: 'Novo',
            url: '/Taurinos-App/?acao=novo',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }]
          },
          {
            name: 'Mapa Satélite HD',
            short_name: 'Mapa',
            url: '/Taurinos-App/?aba=mapa',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }]
          }
        ],
        widgets: [
          {
            name: 'Resumo do Rebanho',
            short_name: 'Rebanho',
            description: 'Bovinos ativos, carga animal em UA e atalho rápido',
            tag: 'taurinos-rebanho',
            template: 'rebanho-card',
            ms_ac_template: 'widgets/rebanho-widget.json',
            data: 'widgets/rebanho-widget.json',
            type: 'application/json',
            screenshots: [
              {
                src: 'icons/icon-512.png',
                sizes: '512x512',
                label: 'Resumo do Rebanho Taurinos'
              }
            ],
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }],
            backgrounds: [{ src: 'icons/icon-512.png', sizes: '512x512' }]
          }
        ]
      }
    })
  ]
});
