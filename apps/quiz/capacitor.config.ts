import type { CapacitorConfig } from '@capacitor/cli'
import { distributionConfig } from './src/distributions/faceres/config.ts'

const config: CapacitorConfig = {
  appId: 'com.jamsoftwares.jamquest.faceres',
  appName: distributionConfig.productName,
  // Built by `pnpm build:native` (no service worker, relative paths).
  webDir: 'dist-native',
  server: {
    // Questions and rounds live in IndexedDB on this origin
    // (https://localhost): never change it, or the tablet would start empty.
    androidScheme: 'https',
  },
  plugins: {
    CapacitorUpdater: {
      // Updates are checked and applied by src/native/updater.ts, from our
      // own manifest on Netlify. Nothing is sent to Capgo's servers.
      autoUpdate: false,
      statsUrl: '',
      channelUrl: '',
      updateUrl: '',
      // Roll back to the previous bundle if a new one fails to start.
      appReadyTimeout: 15000,
      // A newer APK discards bundles downloaded by the older one.
      resetWhenUpdate: true,
    },
  },
}

export default config
