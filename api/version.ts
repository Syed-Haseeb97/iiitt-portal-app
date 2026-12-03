import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from './_lib/auth.js';

export const LATEST_APP_VERSION = '1.5.0';
export const LATEST_VERSION_CODE = 6;
export const MIN_SUPPORTED_CODE = 1;
export const APK_DOWNLOAD_URL = 'https://github.com/Syed-Haseeb97/iiitt-portal-app/releases/latest/download/IIITT-Student-Portal.apk';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  return res.status(200).json({
    ok: true,
    latestVersion: LATEST_APP_VERSION,
    latestVersionCode: LATEST_VERSION_CODE,
    minSupportedCode: MIN_SUPPORTED_CODE,
    apkUrl: APK_DOWNLOAD_URL,
    releaseNotes: 'Instagram-style profile photo crop & zoom, colored in-app Timetable PDF preview before download, Deadline-to-Notice auto-publish, and auto-cleanup after deadline.',
  });
}
