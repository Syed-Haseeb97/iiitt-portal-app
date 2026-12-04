import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.8.0';
export const APP_VERSION_CODE = 14;

export type VersionCheckResult = {
  ok: boolean;
  latestVersion: string;
  latestVersionCode: number;
  minSupportedCode: number;
  apkUrl: string;
  releaseNotes?: string;
};

/** Prefer native Android versionCode when available so update prompts match the installed APK. */
export async function getInstalledVersionCode(): Promise<number> {
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await App.getInfo();
      const code = Number(info.build);
      if (Number.isFinite(code) && code > 0) return code;
    } catch {
      // fall through to JS constant
    }
  }
  return APP_VERSION_CODE;
}

const DISMISS_KEY = 'iiitt_update_dismissed_code';

export function getDismissedUpdateCode(): number {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function setDismissedUpdateCode(code: number) {
  try {
    localStorage.setItem(DISMISS_KEY, String(code));
  } catch {
    // ignore quota errors
  }
}
