import type { DistributionConfig } from '@jamquest/core'

export const distributionConfig: DistributionConfig = {
  id: 'faceres',
  productName: 'FACERES Quiz',
  institution: 'FACERES',
  platformName: 'JamQuest',
  poweredBy: 'Jam',
  version: '1.1.0',
  storage: {
    databaseName: 'faceres-quiz',
  },
  theme: {
    primary: '#c51d37',
    primaryDark: '#861126',
    primarySoft: '#fff0f3',
    accent: '#ffc52f',
  },
  nativeApp: {
    updateManifestUrl: 'https://jamquest.netlify.app/app-update/manifest.json',
  },
  pwa: {
    description: 'Quiz de gincana da FACERES para uso em sala.',
    icon: 'faceres-quiz-icon.svg',
  },
}
