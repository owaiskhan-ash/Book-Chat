import type { RoomState } from '../shared/dropEngine';

const CACHE_KEY = 'aire_ephemeral_room_v2';
const IDENTITY_KEY = 'aire_ephemeral_identity_v1';

export interface CachedIdentity {
  clientId: string;
  adminName: string;
  buyerName: string;
}

function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev_${crypto.randomUUID()}`;
  }
  return `dev_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function loadCachedIdentity(): CachedIdentity {
  try {
    const raw = window.sessionStorage.getItem(IDENTITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CachedIdentity>;
      if (parsed && typeof parsed.clientId === 'string') {
        return {
          clientId: parsed.clientId,
          adminName: typeof parsed.adminName === 'string' && parsed.adminName.trim() ? parsed.adminName : 'Host',
          buyerName: typeof parsed.buyerName === 'string' ? parsed.buyerName : '',
        };
      }
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }

  const fresh: CachedIdentity = {
    clientId: createClientId(),
    adminName: 'Host',
    buyerName: '',
  };
  saveCachedIdentity(fresh);
  return fresh;
}

export function saveCachedIdentity(identity: CachedIdentity): void {
  try {
    window.sessionStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedRoomState(): RoomState | null {
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomState;
    if (parsed && typeof parsed.sessionId === 'string' && Array.isArray(parsed.items)) {
      return parsed;
    }
  } catch {
    // Ignore corrupted cache
  }
  return null;
}

export function saveCachedRoomState(state: RoomState): void {
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch {
    // If large images exceed sessionStorage quota, store text/metadata without oversized data URLs
    try {
      const lightState: RoomState = {
        ...state,
        items: state.items.map((item) =>
          item.kind === 'product' && item.imageUrl?.startsWith('data:')
            ? { ...item, imageUrl: undefined }
            : item
        ),
      };
      window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(lightState));
    } catch {
      // Ignore fallback quota error
    }
  }
}

export function clearDeviceCache(): void {
  try {
    window.sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function compressImageFile(file: File, maxDimension = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing is unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
