const KODULAR_VERSION_STORAGE_KEY = 'nattubus_kodular_version_v1';

interface KodularBridgeWindow extends Window {
  AppInventor?: {
    getWebViewString?: () => string;
    setWebViewString?: (val: string) => void;
  };
  nattubusSetKodularVersion?: (versionCode: number) => void;
}

export interface KodularEnvInfo {
  isKodularWrapper: boolean;
  installedVersionCode: number | null;
}

function parseVersionNumber(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Support plain numeric strings like "1" or "2"
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 1 ? n : null;
  }

  // Support key-value string like "kodular_v:2" or "v=2"
  const match = trimmed.match(/(?:kodular_v|versionCode|app_version|v)[:=]\s*(\d+)/i);
  if (match) {
    const n = Number(match[1]);
    return Number.isFinite(n) && n >= 1 ? n : null;
  }

  // Support JSON string like {"versionCode": 2}
  try {
    const parsed = JSON.parse(trimmed);
    const val = parsed?.kodularVersionCode ?? parsed?.versionCode ?? parsed?.v;
    if (typeof val === 'number' && val >= 1) return Math.floor(val);
  } catch {
    // Ignore non-JSON
  }

  return null;
}

export function detectKodularEnvironment(): KodularEnvInfo {
  const win = window as KodularBridgeWindow;
  let detectedCode: number | null = null;
  let isKodularWrapper = Boolean(win.AppInventor);

  // 1. Check URL query params (?kodular_v=1 or ?app_version=1)
  try {
    const params = new URLSearchParams(window.location.search);
    const paramVal =
      params.get('kodular_v') ?? params.get('app_version') ?? params.get('v_code');
    const parsedParam = parseVersionNumber(paramVal);
    if (parsedParam !== null) {
      detectedCode = parsedParam;
      isKodularWrapper = true;
      localStorage.setItem(KODULAR_VERSION_STORAGE_KEY, String(parsedParam));
    }
  } catch {
    // Ignore URL/storage error
  }

  // 2. Check Kodular WebViewString bridge
  if (detectedCode === null && win.AppInventor?.getWebViewString) {
    try {
      const bridgeVal = win.AppInventor.getWebViewString();
      const parsedBridge = parseVersionNumber(bridgeVal);
      if (parsedBridge !== null) {
        detectedCode = parsedBridge;
        localStorage.setItem(KODULAR_VERSION_STORAGE_KEY, String(parsedBridge));
      }
    } catch {
      // Ignore bridge read failure
    }
  }

  // 3. Fallback to previously detected stored Kodular version
  if (detectedCode === null) {
    try {
      const stored = localStorage.getItem(KODULAR_VERSION_STORAGE_KEY);
      const parsedStored = parseVersionNumber(stored);
      if (parsedStored !== null) {
        detectedCode = parsedStored;
        isKodularWrapper = true;
      }
    } catch {
      // Ignore storage error
    }
  }

  return {
    isKodularWrapper,
    installedVersionCode: detectedCode,
  };
}

export function notifyKodularOpenExternalUrl(url: string): void {
  const win = window as KodularBridgeWindow;
  try {
    win.AppInventor?.setWebViewString?.(`OPEN_URL:${url}`);
  } catch {
    // Ignore if not running inside Kodular WebViewer
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function performCacheBustingReload(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Ignore cache API failures
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('u', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}
