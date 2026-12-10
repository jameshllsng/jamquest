import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { distributionConfig } from './src/distributions/faceres/config.ts'

// `vite build` makes the PWA served by Netlify.
// `vite build --mode native` makes the bundle packed in the Android app and
// shipped as live updates: no service worker, relative paths.
export default defineConfig(({ mode }) => {
  if (mode === 'native') {
    return {
      base: './',
      build: { outDir: 'dist-native', emptyOutDir: true },
    }
  }

  return {
    plugins: [
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: distributionConfig.productName,
          short_name: distributionConfig.productName,
          description: distributionConfig.pwa.description,
          lang: 'pt-BR',
          theme_color: distributionConfig.theme.primary,
          background_color: '#fff8f5',
          display: 'fullscreen',
          start_url: '/',
          icons: [
            {
              src: distributionConfig.pwa.icon,
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg}'],
          // The Android app's update files are not part of the PWA.
          globIgnores: ['app-update/**'],
        },
      }),
    ],
  }
})
