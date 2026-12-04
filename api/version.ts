import type { VercelRequest, VercelResponse } from '@vercel/node';
import { setCors } from './_lib/auth.js';

export const LATEST_APP_VERSION = '1.8.0';
export const LATEST_VERSION_CODE = 14;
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
    releaseNotes: 'Backend security & data integrity hardening, offline SWR cache (no forced logouts on Wi-Fi drops), branch-specific targeting, and Android notification channel fixes.',
  });
}
