const avatarKey = (roll: string) => `iiitt_avatar_${roll.trim().toUpperCase()}`;

export function getLocalAvatar(roll?: string | null): string | null {
  if (!roll) return null;
  try {
    return localStorage.getItem(avatarKey(roll));
  } catch {
    return null;
  }
}

export function setLocalAvatar(roll: string, dataUrl: string | null) {
  try {
    if (dataUrl) localStorage.setItem(avatarKey(roll), dataUrl);
    else localStorage.removeItem(avatarKey(roll));
  } catch {
    // ignore storage errors
  }
}

export function readImageDataUrl(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => resolve({ dataUrl, width: img.width, height: img.height });
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Renders an Instagram-style square crop from a source image dataUrl.
 * `zoom` >= 1; `panX` and `panY` are normalized offsets in [-1, 1] relative to the extra pan room.
 */
export function renderCroppedAvatar(
  dataUrl: string,
  zoom: number,
  panX: number,
  panY: number,
  outSize = 256,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Invalid image'));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = outSize;
      canvas.height = outSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      const baseScale = Math.max(outSize / img.width, outSize / img.height);
      const scale = baseScale * Math.max(1, zoom);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const maxOffsetX = Math.max(0, (drawW - outSize) / 2);
      const maxOffsetY = Math.max(0, (drawH - outSize) / 2);
      const dx = (outSize - drawW) / 2 + panX * maxOffsetX;
      const dy = (outSize - drawH) / 2 + panY * maxOffsetY;
      ctx.fillStyle = '#0A0A0A';
      ctx.fillRect(0, 0, outSize, outSize);
      ctx.drawImage(img, dx, dy, drawW, drawH);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.src = dataUrl;
  });
}
