export const APP_VERSION = '1.4.0';
export const APP_VERSION_CODE = 5;

export type VersionCheckResult = {
  ok: boolean;
  latestVersion: string;
  latestVersionCode: number;
  minSupportedCode: number;
  apkUrl: string;
  releaseNotes?: string;
};
