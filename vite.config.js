import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Separa las dependencias pesadas en chunks propios: cambian poco y el navegador
// (y el precaché de la PWA) los reutiliza entre despliegues de la aplicación.
const grupoDeVendor = (id) => {
  if (!id.includes('node_modules')) return undefined
  if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase'
  if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/react-router') || id.includes('/scheduler/')) return 'vendor-react'
  return undefined
}

export default defineConfig({
  base: '/app-fixent/',
  build: {
    // vendor-firebase (Auth + Firestore + Functions) pesa ~620 kB (184 kB gzip) por naturaleza del SDK.
    chunkSizeWarningLimit: 700,
    rollupOptions: { output: { manualChunks: grupoDeVendor } },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Agregamos offline.html a la lista de activos protegidos
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg', 'offline.html'], 
      manifest: {
        name: 'Fixent',
        short_name: 'Fixent',
        description: 'Plataforma Integral de Gestión Operativa Cooperativa',
        theme_color: '#020617',
        background_color: '#F8FAFC',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Fallback SPA explícito: las rutas internas offline las sirve el shell precacheado.
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      }
    })
  ],
})
