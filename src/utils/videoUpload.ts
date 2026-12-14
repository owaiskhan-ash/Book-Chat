import { MAX_VIDEO_DATA_URL_LENGTH, VIDEO_DATA_URL_PATTERN } from '../shared/dropEngine';

const MAX_RAW_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB raw pick limit before compression
const TARGET_MAX_DATA_URL_CHARS = Math.min(860_000, MAX_VIDEO_DATA_URL_LENGTH - 20_000);
const MAX_COMPRESSED_WIDTH = 420;
const MAX_CLIP_SECONDS = 12;

export type VideoUploadResult =
  | { ok: true; dataUrl: string; sizeKB: number; wasCompressed: boolean }
  | { ok: false; error: string };

function normalizeVideoDataUrl(rawDataUrl: string): string {
  // Normalize MIME parameters like "data:video/webm;codecs=vp8;base64,..." to strict blueprint format
  const match = rawDataUrl.match(/^data:video\/(mp4|webm|quicktime)(?:;[^,]*)?;base64,(.+)$/i);
  if (!match) return rawDataUrl;
  const subtype = match[1].toLowerCase() === 'webm' ? 'webm' : 'mp4';
  return `data:video/${subtype};base64,${match[2]}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read video data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected video.'));
    reader.readAsDataURL(blob);
  });
}

function pickRecorderMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

async function compressVideoClip(file: File): Promise<VideoUploadResult> {
  const mimeType = pickRecorderMimeType();
  if (!mimeType) {
    return {
      ok: false,
      error:
        'This video is too large for direct upload (max ~650 KB). Paste a YouTube, Instagram, Google Drive, or MP4 link instead.',
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not decode the selected video.'));
    });

    const sourceW = video.videoWidth || 480;
    const sourceH = video.videoHeight || 640;
    const scale = Math.min(1, MAX_COMPRESSED_WIDTH / Math.max(sourceW, sourceH));
    const width = Math.max(160, Math.round((sourceW * scale) / 2) * 2);
    const height = Math.max(160, Math.round((sourceH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      return {
        ok: false,
        error:
          'Direct video compression is not supported on this browser. Paste a YouTube, Instagram, Google Drive, or MP4 link instead.',
      };
    }

    const stream = canvas.captureStream(16);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 320_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    const recordedBlob = await new Promise<Blob>((resolve, reject) => {
      let stopped = false;
      let rafId = 0;

      const finish = () => {
        if (stopped) return;
        stopped = true;
        window.cancelAnimationFrame(rafId);
        video.pause();
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };

      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType.startsWith('video/mp4') ? 'video/mp4' : 'video/webm' }));
      };
      recorder.onerror = () => {
        finish();
        reject(new Error('Video compression failed.'));
      };

      const maxDuration = Number.isFinite(video.duration) && video.duration > 0
        ? Math.min(video.duration, MAX_CLIP_SECONDS)
        : MAX_CLIP_SECONDS;

      const drawFrame = () => {
        if (stopped) return;
        ctx.drawImage(video, 0, 0, width, height);
        if (video.ended || video.currentTime >= maxDuration) {
          finish();
          return;
        }
        rafId = window.requestAnimationFrame(drawFrame);
      };

      video.onended = () => finish();

      recorder.start(250);
      video
        .play()
        .then(() => {
          rafId = window.requestAnimationFrame(drawFrame);
        })
        .catch(() => {
          finish();
          reject(new Error('Could not play video for compression.'));
        });

      window.setTimeout(() => finish(), (maxDuration + 1.5) * 1000);
    });

    const rawDataUrl = await blobToDataUrl(recordedBlob);
    const normalized = normalizeVideoDataUrl(rawDataUrl);
    if (
      normalized.length <= TARGET_MAX_DATA_URL_CHARS &&
      VIDEO_DATA_URL_PATTERN.test(normalized)
    ) {
      return {
        ok: true,
        dataUrl: normalized,
        sizeKB: Math.max(1, Math.round((normalized.length * 0.75) / 1024)),
        wasCompressed: true,
      };
    }

    return {
      ok: false,
      error:
        'Video clip is still too large after compression. Try a shorter 5 to 10 second clip, or paste a Google Drive, YouTube, or Instagram video link.',
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `${err.message} You can also paste a YouTube, Instagram, Google Drive, or MP4 link.`
          : 'Could not process video. Try pasting a video link instead.',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processBookVideoFile(file: File): Promise<VideoUploadResult> {
  if (!file.type.startsWith('video/')) {
    return { ok: false, error: 'Please select a video file (MP4, WebM, or MOV).' };
  }
  if (file.size > MAX_RAW_VIDEO_BYTES) {
    return {
      ok: false,
      error:
        'Video is over 50 MB. Upload a shorter clip or paste a Google Drive, YouTube, or Instagram link.',
    };
  }

  // Fast path: already compact MP4/WebM that fits directly inside Firestore
  const isDirectlySupported =
    file.type === 'video/mp4' || file.type === 'video/webm';
  if (isDirectlySupported && file.size * 1.38 <= TARGET_MAX_DATA_URL_CHARS) {
    try {
      const rawDataUrl = await blobToDataUrl(file);
      const normalized = normalizeVideoDataUrl(rawDataUrl);
      if (
        normalized.length <= TARGET_MAX_DATA_URL_CHARS &&
        VIDEO_DATA_URL_PATTERN.test(normalized)
      ) {
        return {
          ok: true,
          dataUrl: normalized,
          sizeKB: Math.max(1, Math.round((normalized.length * 0.75) / 1024)),
          wasCompressed: false,
        };
      }
    } catch {
      // Fall through to compression
    }
  }

  return compressVideoClip(file);
}
