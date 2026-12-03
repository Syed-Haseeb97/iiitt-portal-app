export const APP_VERSION = '1.6.1';
export const APP_VERSION_CODE = 8;

export type VersionCheckResult = {
  ok: boolean;
  latestVersion: string;
  latestVersionCode: number;
  minSupportedCode: number;
  apkUrl: string;
  releaseNotes?: string;
};
