export interface DistributionConfig {
  id: string
  productName: string
  institution: string
  platformName: string
  poweredBy: string
  version: string
  storage: {
    databaseName: string
  }
  theme: {
    primary: string
    primaryDark: string
    primarySoft: string
    accent: string
  }
  /**
   * Where the app downloads the questions published in the panel. Both
   * values are public; the per-distribution access code is typed on the
   * device and never shipped with the app.
   */
  publishedQuestions: {
    supabaseUrl: string
    publishableKey: string
  }
  /** Android app (Capacitor): where it looks for live updates. */
  nativeApp: {
    updateManifestUrl: string
  }
  pwa: {
    description: string
    icon: string
  }
}
