export const APP_VERSION = '1.3.0';
export const APP_VERSION_CODE = 4;

export type VersionCheckResult = {
  ok: boolean;
  latestVersion: string;
  latestVersionCode: number;
  minSupportedCode: number;
  apkUrl: string;
  releaseNotes?: string;
};
