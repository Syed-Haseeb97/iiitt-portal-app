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

export function resizeImageToAvatar(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
