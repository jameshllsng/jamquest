import { Capacitor } from '@capacitor/core'
import { CapacitorUpdater, type BundleInfo } from '@capgo/capacitor-updater'

/**
 * Live updates for the Android app.
 *
 * Netlify publishes the quiz bundle as a zip plus a manifest
 * (scripts/package-update.mjs). When the app opens with internet, it reads
 * the manifest, downloads a newer bundle in the background and switches to
 * it only on the round start screen, never during a round. If the new
 * bundle fails to start, the plugin rolls back to the previous one.
 */

interface UpdateManifest {
  version: string
  url: string
  checksum: string
}

let readyBundle: BundleInfo | null = null
let isStartScreen: () => boolean = () => false

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}

function compareVersions(first: string, second: string): number {
  const a = first.split('.').map(Number)
  const b = second.split('.').map(Number)

  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)

    if (difference !== 0) {
      return difference
    }
  }

  return 0
}

async function findOrDownload(
  manifest: UpdateManifest,
  manifestUrl: string,
): Promise<BundleInfo> {
  const { bundles } = await CapacitorUpdater.list()
  const existing = bundles.find(
    (bundle) =>
      bundle.version === manifest.version &&
      (bundle.status === 'success' || bundle.status === 'pending'),
  )

  if (existing) {
    return existing
  }

  return CapacitorUpdater.download({
    url: new URL(manifest.url, manifestUrl).href,
    version: manifest.version,
    checksum: manifest.checksum,
  })
}

async function checkForUpdate(
  currentVersion: string,
  manifestUrl: string,
): Promise<void> {
  const response = await fetch(manifestUrl, { cache: 'no-store' })

  if (!response.ok) {
    return
  }

  const manifest = (await response.json()) as UpdateManifest

  if (compareVersions(manifest.version, currentVersion) <= 0) {
    return
  }

  const bundle = await findOrDownload(manifest, manifestUrl)
  // Fallback: if the app is closed before reaching the start screen, the
  // plugin installs the bundle on the next launch.
  await CapacitorUpdater.next({ id: bundle.id })
  readyBundle = bundle

  if (isStartScreen()) {
    await applyReadyUpdate()
  }
}

/**
 * Starts the update cycle. Must run on every launch: it also confirms to the
 * plugin that the current bundle started fine, which prevents a rollback.
 */
export function startNativeUpdates(options: {
  currentVersion: string
  manifestUrl: string
  isStartScreen: () => boolean
}): void {
  if (!isNativeApp()) {
    return
  }

  isStartScreen = options.isStartScreen

  void (async () => {
    try {
      await CapacitorUpdater.notifyAppReady()
      await checkForUpdate(options.currentVersion, options.manifestUrl)
    } catch (error: unknown) {
      console.warn('App update check failed.', error)
    }
  })()
}

/** Reloads into the downloaded version, if there is one. */
export async function applyReadyUpdate(): Promise<boolean> {
  if (!readyBundle) {
    return false
  }

  const bundle = readyBundle
  readyBundle = null

  try {
    await CapacitorUpdater.set({ id: bundle.id })
    return true
  } catch (error: unknown) {
    console.warn('Unable to apply the app update.', error)
    return false
  }
}
