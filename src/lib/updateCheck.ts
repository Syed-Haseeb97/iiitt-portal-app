import { apiFetch } from './api'
import {
  getDismissedUpdateCode,
  getInstalledVersionCode,
  setDismissedUpdateCode,
  type VersionCheckResult,
} from './version'

/** Returns update info if a newer APK is available and not dismissed; otherwise null. */
export async function checkForAppUpdate(): Promise<VersionCheckResult | null> {
  const installedCode = await getInstalledVersionCode()
  const dismissedCode = getDismissedUpdateCode()
  try {
    const res = await apiFetch<VersionCheckResult>('/api/version')
    if (
      res.ok &&
      res.latestVersionCode > installedCode &&
      res.latestVersionCode > dismissedCode
    ) {
      return res
    }
  } catch {
    // offline / version endpoint unavailable
  }
  return null
}

export function dismissAppUpdate(latestVersionCode: number) {
  setDismissedUpdateCode(latestVersionCode)
}
