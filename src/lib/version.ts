export const APP_VERSION = '1.7.2';
export const APP_VERSION_CODE = 12;

export type VersionCheckResult = {
  ok: boolean;
  latestVersion: string;
  latestVersionCode: number;
  minSupportedCode: number;
  apkUrl: string;
  releaseNotes?: string;
};
