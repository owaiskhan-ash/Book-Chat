import { MAX_PHOTO_DATA_URL_LENGTH, PHOTO_DATA_URL_PATTERN } from '../shared/dropEngine';

const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024; // 12 MB raw upload limit
const TARGET_MAX_DATA_URL_CHARS = Math.min(165_000, MAX_PHOTO_DATA_URL_LENGTH - 5000);
const MAX_DIMENSION_PX = 800;

export type ImageCompressResult =
  | { ok: true; dataUrl: string; sizeKB: number }
  | { ok: false; error: string };

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image.'));
    img.src = url;
  });
}

export async function compressImageFile(file: File): Promise<ImageCompressResult> {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'Please select an image file (JPG, PNG, or WebP).' };
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    return { ok: false, error: 'Image is too large. Choose a photo under 12 MB.' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      return { ok: false, error: 'Selected image could not be decoded.' };
    }

    const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(naturalW, naturalH));
    let width = Math.max(1, Math.round(naturalW * scale));
    let height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Browser canvas is unavailable for photo upload.' };
    }

    const qualities = [0.78, 0.68, 0.56, 0.44];
    for (let pass = 0; pass < 2; pass += 1) {
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (
          dataUrl.length <= TARGET_MAX_DATA_URL_CHARS &&
          PHOTO_DATA_URL_PATTERN.test(dataUrl)
        ) {
          return {
            ok: true,
            dataUrl,
            sizeKB: Math.max(1, Math.round((dataUrl.length * 0.75) / 1024)),
          };
        }
      }

      // Reduce dimensions once more for very detailed high-entropy photos
      width = Math.max(240, Math.round(width * 0.72));
      height = Math.max(240, Math.round(height * 0.72));
    }

    return {
      ok: false,
      error: 'Photo could not be compressed small enough. Try a simpler image or paste a URL.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to process image.',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
