import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { BusScheduleItem, LiveBusRecord } from '../types/bus';

export const LIVE_BUSES_COLLECTION = 'live_buses';
export const LIVE_BADGE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
export const LIVE_STALE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
export const LIVE_PUSH_THROTTLE_MS = 9000; // Push throttled to once every 9s (within 8–10s)

export interface LiveSharingState {
  isSharing: boolean;
  busId: string | null;
  busName: string | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  isWaitingForFix: boolean;
  startedAtMs: number | null;
  lastPushedAtMs: number | null;
  errorMsg: string | null;
}

export function isLiveBusFresh(record: LiveBusRecord | undefined, nowMs: number): boolean {
  if (!record || !record.isActive) return false;
  return Math.max(0, nowMs - record.lastUpdatedMs) <= LIVE_STALE_WINDOW_MS;
}

export function isLiveBadgeVisible(record: LiveBusRecord | undefined, nowMs: number): boolean {
  if (!record || !record.isActive) return false;
  return Math.max(0, nowMs - record.lastUpdatedMs) <= LIVE_BADGE_WINDOW_MS;
}

export function formatLiveUpdatedAgo(
  lastUpdatedMs: number,
  nowMs: number
): { ml: string; en: string } {
  const diffSec = Math.max(0, Math.floor((nowMs - lastUpdatedMs) / 1000));
  if (diffSec < 60) {
    return {
      ml: 'ഇപ്പോൾ (1 മിനിറ്റിൽ താഴെ)',
      en: 'Last updated <1 min ago',
    };
  }
  const mins = Math.floor(diffSec / 60);
  return {
    ml: `${mins} മിനിറ്റ് മുമ്പ്`,
    en: `Last updated ${mins} min ago`,
  };
}

export function formatGeolocationErrorBilingual(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'GPS അനുമതി നിഷേധിച്ചു — ബ്രൗസർ സെറ്റിംഗ്സിൽ ലൊക്കേഷൻ അനുമതി നൽകുക · Location permission denied. Please allow GPS access.';
    case err.POSITION_UNAVAILABLE:
      return 'GPS സിഗ്നൽ ലഭ്യമല്ല — ഫോണിലെ ലൊക്കേഷൻ (GPS) ഓൺ ആണോ എന്ന് പരിശോധിക്കുക · GPS unavailable. Please turn on device location.';
    case err.TIMEOUT:
      return 'GPS ലൊക്കേഷൻ ലഭിക്കാൻ വൈകുന്നു — തുറന്ന സ്ഥലത്ത് നിന്ന് വീണ്ടും ശ്രമിക്കുക · GPS timed out. Please try again.';
    default:
      return 'GPS ലൊക്കേഷൻ ലഭ്യമാക്കാൻ സാധിച്ചില്ല · Unable to read GPS location.';
  }
}

function parseTimestampMs(raw: unknown, fallbackMs: number): number {
  if (raw instanceof Timestamp) return raw.toMillis();
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (
    raw &&
    typeof raw === 'object' &&
    'toMillis' in raw &&
    typeof (raw as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (raw as { toMillis: () => number }).toMillis();
  }
  return fallbackMs;
}

export function subscribeToLiveBuses(
  onUpdate: (buses: LiveBusRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, LIVE_BUSES_COLLECTION),
    where('isActive', '==', true),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const records: LiveBusRecord[] = snapshot.docs.map((snap) => {
        const data = snap.data();
        return {
          busId: String(data.busId ?? snap.id),
          busName: String(data.busName ?? ''),
          lat: Number(data.lat),
          lng: Number(data.lng),
          isActive: Boolean(data.isActive),
          lastUpdatedMs: parseTimestampMs(data.lastUpdated, now),
          contributorCount:
            typeof data.contributorCount === 'number' && data.contributorCount >= 1
              ? Math.floor(data.contributorCount)
              : 1,
        };
      });
      onUpdate(records);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, LIVE_BUSES_COLLECTION);
      }
    }
  );
}

export async function pushLiveBusLocation(params: {
  busId: string;
  busName: string;
  lat: number;
  lng: number;
  incrementContributor?: boolean;
}): Promise<void> {
  const { busId, busName, lat, lng, incrementContributor = false } = params;
  if (!busId || lat < -90 || lat > 90 || lng < -180 || lng > 180) return;

  const cleanBusId = busId.trim().slice(0, 128);
  const cleanBusName = (busName.trim() || 'Bus').slice(0, 80);
  const path = `${LIVE_BUSES_COLLECTION}/${cleanBusId}`;

  const payload: Record<string, unknown> = {
    busId: cleanBusId,
    busName: cleanBusName,
    lat,
    lng,
    isActive: true,
    lastUpdated: serverTimestamp(),
  };

  if (incrementContributor) {
    payload.contributorCount = increment(1);
  }

  try {
    await setDoc(doc(db, LIVE_BUSES_COLLECTION, cleanBusId), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markLiveBusInactive(busId: string): Promise<void> {
  const cleanBusId = busId.trim().slice(0, 128);
  if (!cleanBusId) return;
  try {
    await updateDoc(doc(db, LIVE_BUSES_COLLECTION, cleanBusId), {
      isActive: false,
      lastUpdated: serverTimestamp(),
    });
  } catch {
    // Ignore errors when doc doesn't exist yet or tab is already unloading
  }
}

export interface UseLiveBusSharingOptions {
  onStatusToast?: (msg: string) => void;
  onFirstPosition?: (bus: BusScheduleItem, lat: number, lng: number) => void;
}

export function useLiveBusSharing(options?: UseLiveBusSharingOptions) {
  const [state, setState] = useState<LiveSharingState>({
    isSharing: false,
    busId: null,
    busName: null,
    lat: null,
    lng: null,
    accuracy: null,
    isWaitingForFix: false,
    startedAtMs: null,
    lastPushedAtMs: null,
    errorMsg: null,
  });

  const watchIdRef = useRef<number | null>(null);
  const activeBusRef = useRef<{ id: string; name: string } | null>(null);
  const lastPushTimestampRef = useRef<number>(0);
  const hasWrittenDocRef = useRef<boolean>(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const clearWatcherOnly = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const stopSharing = useCallback((silent = false) => {
    clearWatcherOnly();
    const prevBus = activeBusRef.current;
    const shouldMarkInactive = Boolean(prevBus && hasWrittenDocRef.current);
    activeBusRef.current = null;
    hasWrittenDocRef.current = false;
    lastPushTimestampRef.current = 0;

    if (shouldMarkInactive && prevBus) {
      void markLiveBusInactive(prevBus.id);
    }

    setState({
      isSharing: false,
      busId: null,
      busName: null,
      lat: null,
      lng: null,
      accuracy: null,
      isWaitingForFix: false,
      startedAtMs: null,
      lastPushedAtMs: null,
      errorMsg: null,
    });

    if (!silent && prevBus) {
      optionsRef.current?.onStatusToast?.('ഷെയറിംഗ് നിർത്തി · Stopped sharing live location');
    }
  }, [clearWatcherOnly]);

  const startSharing = useCallback(
    (bus: BusScheduleItem) => {
      clearWatcherOnly();

      if (activeBusRef.current && hasWrittenDocRef.current && activeBusRef.current.id !== bus.id) {
        void markLiveBusInactive(activeBusRef.current.id);
      }

      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        const msg =
          'ഈ ബ്രൗസറിൽ GPS ലഭ്യമല്ല · Geolocation is not supported in this browser.';
        setState({
          isSharing: false,
          busId: null,
          busName: null,
          lat: null,
          lng: null,
          accuracy: null,
          isWaitingForFix: false,
          startedAtMs: null,
          lastPushedAtMs: null,
          errorMsg: msg,
        });
        optionsRef.current?.onStatusToast?.(msg);
        return;
      }

      activeBusRef.current = { id: bus.id, name: bus.busName };
      hasWrittenDocRef.current = false;
      lastPushTimestampRef.current = 0;
      const startedAt = Date.now();

      setState({
        isSharing: true,
        busId: bus.id,
        busName: bus.busName,
        lat: null,
        lng: null,
        accuracy: null,
        isWaitingForFix: true,
        startedAtMs: startedAt,
        lastPushedAtMs: null,
        errorMsg: null,
      });

      optionsRef.current?.onStatusToast?.(
        `${bus.busName}: GPS അനുമതി പരിശോധിക്കുന്നു... · Requesting GPS location...`
      );

      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          const nowTs = Date.now();
          const isFirstFix = !hasWrittenDocRef.current;

          setState((prev) => ({
            ...prev,
            isSharing: true,
            busId: bus.id,
            busName: bus.busName,
            lat: latitude,
            lng: longitude,
            accuracy,
            isWaitingForFix: false,
            errorMsg: null,
          }));

          if (isFirstFix) {
            optionsRef.current?.onFirstPosition?.(bus, latitude, longitude);
          }

          if (isFirstFix || nowTs - lastPushTimestampRef.current >= LIVE_PUSH_THROTTLE_MS) {
            lastPushTimestampRef.current = nowTs;
            const shouldIncrement = !hasWrittenDocRef.current;
            hasWrittenDocRef.current = true;

            void pushLiveBusLocation({
              busId: bus.id,
              busName: bus.busName,
              lat: latitude,
              lng: longitude,
              incrementContributor: shouldIncrement,
            })
              .then(() => {
                setState((prev) =>
                  prev.busId === bus.id
                    ? { ...prev, lastPushedAtMs: Date.now(), errorMsg: null }
                    : prev
                );
              })
              .catch(() => {
                setState((prev) =>
                  prev.busId === bus.id
                    ? {
                        ...prev,
                        errorMsg:
                          'നെറ്റ്‌വർക്ക് പിശക് — ലൈവ് ലൊക്കേഷൻ അപ്‌ഡേറ്റ് ചെയ്യാനായില്ല · Network error syncing live location.',
                      }
                    : prev
                );
              });
          }
        },
        (geoErr) => {
          const msg = formatGeolocationErrorBilingual(geoErr);
          if (geoErr.code === geoErr.PERMISSION_DENIED || geoErr.code === geoErr.POSITION_UNAVAILABLE) {
            clearWatcherOnly();
            const wasWritten = hasWrittenDocRef.current;
            activeBusRef.current = null;
            hasWrittenDocRef.current = false;
            if (wasWritten) {
              void markLiveBusInactive(bus.id);
            }
            setState({
              isSharing: false,
              busId: null,
              busName: null,
              lat: null,
              lng: null,
              accuracy: null,
              isWaitingForFix: false,
              startedAtMs: null,
              lastPushedAtMs: null,
              errorMsg: msg,
            });
          } else {
            // Timeout: keep watching, surface friendly notice
            setState((prev) => ({
              ...prev,
              errorMsg: msg,
            }));
          }
          optionsRef.current?.onStatusToast?.(msg);
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 5000,
        }
      );
    },
    [clearWatcherOnly]
  );

  const toggleSharing = useCallback(
    (bus: BusScheduleItem) => {
      if (state.isSharing && state.busId === bus.id) {
        stopSharing(false);
      } else {
        startSharing(bus);
      }
    },
    [state.isSharing, state.busId, startSharing, stopSharing]
  );

  // Stop sharing cleanly & mark isActive: false when closing/leaving tab or unmounting
  useEffect(() => {
    const handleBeforeUnload = () => {
      clearWatcherOnly();
      if (activeBusRef.current && hasWrittenDocRef.current) {
        void markLiveBusInactive(activeBusRef.current.id);
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      clearWatcherOnly();
      if (activeBusRef.current && hasWrittenDocRef.current) {
        void markLiveBusInactive(activeBusRef.current.id);
      }
    };
  }, [clearWatcherOnly]);

  return {
    sharingState: state,
    startSharing,
    stopSharing,
    toggleSharing,
  };
}
