import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LiveMapView } from './components/LiveMapView';
import { RoutesView } from './components/RoutesView';
import { HUB_COORDS, INITIAL_BUS_SCHEDULES, ROUTE_MAP } from './data/busSchedules';
import {
  BusScheduleItem,
  BusStatusType,
  CrowdsourcedReport,
  RouteId,
  SharedRideState,
  TabId,
  UserLocationState,
} from './types/bus';
import { findNearestLocalStop, LOCAL_STOPS } from './utils/location';
import { interpolatePositionAlongWaypoints, STATUS_META } from './utils/time';

const STORAGE_KEYS = {
  SCHEDULES: 'nattubus_schedules_v1',
  REPORTS: 'nattubus_reports_v1',
  THEME: 'nattubus_theme_v1',
  LOCATION: 'nattubus_location_v1',
};

function loadInitialSchedules(): BusScheduleItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SCHEDULES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to built-in schedule
  }
  return INITIAL_BUS_SCHEDULES;
}

function loadInitialReports(): CrowdsourcedReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REPORTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read error
  }
  return [];
}

function loadInitialTheme(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage read error
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

const DEFAULT_HUB_LOCATION: UserLocationState = {
  mode: 'hub',
  stopId: 'hub',
  labelMl: LOCAL_STOPS[0].labelMl,
  labelEn: LOCAL_STOPS[0].labelEn,
  lat: HUB_COORDS.lat,
  lng: HUB_COORDS.lng,
  isOutsideArea: false,
  isDetecting: false,
  errorMsg: null,
};

function loadInitialLocation(): UserLocationState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOCATION);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return {
          ...DEFAULT_HUB_LOCATION,
          ...parsed,
          isDetecting: false,
          errorMsg: null,
        };
      }
    }
  } catch {
    // Ignore storage read error
  }
  return DEFAULT_HUB_LOCATION;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [isDark, setIsDark] = useState<boolean>(loadInitialTheme);
  const [schedules, setSchedules] = useState<BusScheduleItem[]>(loadInitialSchedules);
  const [reports, setReports] = useState<CrowdsourcedReport[]>(loadInitialReports);
  const [now, setNow] = useState<Date>(() => new Date());

  // Routes view state
  const [selectedRoute, setSelectedRoute] = useState<RouteId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Live Map & Ride Sharing state
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [sharedRide, setSharedRide] = useState<SharedRideState>({
    active: false,
    busId: null,
    lat: null,
    lng: null,
    accuracy: null,
    isSimulated: false,
    startedAt: null,
    lastUpdatedAt: null,
    errorMsg: null,
  });

  // User Location State for dynamic arrival time adjustment
  const [userLocation, setUserLocation] = useState<UserLocationState>(loadInitialLocation);

  // Hidden Admin Modal
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  // Subtle Toast notification
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const geoWatchIdRef = useRef<number | null>(null);
  const simIntervalRef = useRef<number | null>(null);
  const simProgressRef = useRef<number>(0.12);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2800);
  }, []);

  // Sync theme, color-scheme, and mobile status/nav theme-color to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isDark ? '#070807' : '#FAF6EE');
    }

    try {
      localStorage.setItem(STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [isDark]);

  // Live 1-second clock for countdown timers
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Persist schedules
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify(schedules));
    } catch {
      // Ignore
    }
  }, [schedules]);

  // Persist reports
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(reports));
    } catch {
      // Ignore
    }
  }, [reports]);

  // Persist user location
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.LOCATION,
        JSON.stringify({
          mode: userLocation.mode,
          stopId: userLocation.stopId,
          labelMl: userLocation.labelMl,
          labelEn: userLocation.labelEn,
          lat: userLocation.lat,
          lng: userLocation.lng,
          isOutsideArea: userLocation.isOutsideArea,
        })
      );
    } catch {
      // Ignore
    }
  }, [userLocation]);

  // Cross-tab BroadcastChannel sync for crowdsourced reports & schedule updates
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('nattubus_live_sync');
    channelRef.current = ch;
    ch.onmessage = (event) => {
      if (event.data?.type === 'REPORT_ADDED' && event.data.report) {
        setReports((prev) => {
          if (prev.some((r) => r.id === event.data.report.id)) return prev;
          return [event.data.report, ...prev].slice(0, 60);
        });
      } else if (event.data?.type === 'SCHEDULES_UPDATED' && Array.isArray(event.data.schedules)) {
        setSchedules(event.data.schedules);
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  const stopRideTracking = useCallback(() => {
    if (geoWatchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }
    if (simIntervalRef.current !== null) {
      window.clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    setSharedRide({
      active: false,
      busId: null,
      lat: null,
      lng: null,
      accuracy: null,
      isSimulated: false,
      startedAt: null,
      lastUpdatedAt: null,
      errorMsg: null,
    });
  }, []);

  // Clean up tracking watchers on unmount
  useEffect(() => {
    return () => {
      if (geoWatchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
      }
      if (simIntervalRef.current !== null) {
        window.clearInterval(simIntervalRef.current);
      }
    };
  }, []);

  const startSimulatedTracking = useCallback(
    (busId: string, reason?: string) => {
      const bus = schedules.find((b) => b.id === busId);
      const route = bus ? ROUTE_MAP[bus.routeId] : null;
      const waypoints = route?.waypoints ?? [HUB_COORDS];
      simProgressRef.current = 0.1;

      const updateSimulated = () => {
        simProgressRef.current =
          simProgressRef.current >= 0.95 ? 0.08 : simProgressRef.current + 0.04;
        const pos = interpolatePositionAlongWaypoints(waypoints, simProgressRef.current);
        setSharedRide({
          active: true,
          busId,
          lat: pos.lat,
          lng: pos.lng,
          accuracy: 25,
          isSimulated: true,
          startedAt: Date.now(),
          lastUpdatedAt: Date.now(),
          errorMsg: reason ?? null,
        });
      };

      updateSimulated();
      simIntervalRef.current = window.setInterval(updateSimulated, 3500);
    },
    [schedules]
  );

  const handleToggleShareRide = useCallback(
    (busId: string) => {
      if (sharedRide.active && sharedRide.busId === busId) {
        stopRideTracking();
        showToast('യാത്ര പങ്കിടൽ നിർത്തി · Stopped sharing ride');
        return;
      }

      // Stop any existing watch/sim first
      stopRideTracking();

      if (!('geolocation' in navigator)) {
        startSimulatedTracking(busId, 'Geolocation unavailable');
        showToast('സിമുലേറ്റഡ് ജിപിഎസ് ആരംഭിച്ചു · Simulated ride sharing active');
        return;
      }

      // Start optimistic simulated/initial coordinate immediately, then upgrade to real browser GPS if permitted
      const bus = schedules.find((b) => b.id === busId);
      const route = bus ? ROUTE_MAP[bus.routeId] : null;
      const initialPos = route?.waypoints[0] ?? HUB_COORDS;

      setSharedRide({
        active: true,
        busId,
        lat: initialPos.lat,
        lng: initialPos.lng,
        accuracy: null,
        isSimulated: false,
        startedAt: Date.now(),
        lastUpdatedAt: Date.now(),
        errorMsg: null,
      });

      geoWatchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          if (simIntervalRef.current !== null) {
            window.clearInterval(simIntervalRef.current);
            simIntervalRef.current = null;
          }
          setSharedRide((prev) => ({
            ...prev,
            active: true,
            busId,
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
            isSimulated: false,
            lastUpdatedAt: Date.now(),
            errorMsg: null,
          }));
        },
        (err) => {
          if (geoWatchIdRef.current !== null) {
            navigator.geolocation.clearWatch(geoWatchIdRef.current);
            geoWatchIdRef.current = null;
          }
          startSimulatedTracking(busId, err.message);
        },
        {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 5000,
        }
      );

      showToast('ലൈവ് യാത്ര പങ്കിടുന്നു · Ride sharing started');
    },
    [sharedRide.active, sharedRide.busId, schedules, startSimulatedTracking, stopRideTracking, showToast]
  );

  const handleTrackBus = useCallback((bus: BusScheduleItem) => {
    setSelectedBusId(bus.id);
    setActiveTab('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoToRoutes = useCallback((routeId?: RouteId | 'all') => {
    if (routeId) setSelectedRoute(routeId);
    setActiveTab('routes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectStop = useCallback(
    (stopId: string) => {
      const stop = LOCAL_STOPS.find((s) => s.id === stopId) ?? LOCAL_STOPS[0];
      const isHub = stop.id === 'hub';
      setUserLocation({
        mode: isHub ? 'hub' : 'stop',
        stopId: stop.id,
        labelMl: stop.labelMl,
        labelEn: stop.labelEn,
        lat: stop.lat,
        lng: stop.lng,
        isOutsideArea: false,
        isDetecting: false,
        errorMsg: null,
      });
      showToast(`${stop.labelMl} അനുസരിച്ച് സമയം ക്രമീകരിച്ചു`);
    },
    [showToast]
  );

  const handleDetectGps = useCallback(
    (silent = false) => {
      if (!('geolocation' in navigator)) {
        if (!silent) {
          setUserLocation((prev) => ({
            ...prev,
            isDetecting: false,
            errorMsg: 'GPS ലഭ്യമല്ല — ലിസ്റ്റിൽ നിന്ന് നിങ്ങളുടെ സ്റ്റോപ്പ് തിരഞ്ഞെടുക്കുക.',
          }));
        }
        return;
      }

      setUserLocation((prev) => ({ ...prev, isDetecting: true, errorMsg: null }));

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          const { stop, distanceKm } = findNearestLocalStop(latitude, longitude);
          const isOutsideArea = distanceKm > 25;

          setUserLocation({
            mode: 'gps',
            stopId: isOutsideArea ? 'hub' : stop.id,
            labelMl: isOutsideArea ? LOCAL_STOPS[0].labelMl : stop.labelMl,
            labelEn: isOutsideArea ? LOCAL_STOPS[0].labelEn : stop.labelEn,
            lat: latitude,
            lng: longitude,
            isOutsideArea,
            isDetecting: false,
            errorMsg: null,
          });

          if (!silent) {
            if (isOutsideArea) {
              showToast('വള്ളിക്കുന്ന് പരിധിക്ക് പുറത്ത് — പ്രധാന സ്റ്റോപ്പ് സമയം കാണിക്കുന്നു');
            } else {
              showToast(`GPS: ${stop.labelMl} സമീപം · Bus times updated`);
            }
          }
        },
        () => {
          setUserLocation((prev) => ({
            ...prev,
            isDetecting: false,
            errorMsg: silent
              ? null
              : 'GPS അനുമതി ലഭിച്ചില്ല — മുകളിൽ നിന്ന് നിങ്ങളുടെ സ്റ്റോപ്പ് തിരഞ്ഞെടുക്കുക.',
          }));
        },
        {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 60000,
        }
      );
    },
    [showToast]
  );

  // Auto-detect GPS silently on startup if permission was already granted
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((status) => {
        if (status.state === 'granted') {
          handleDetectGps(true);
        }
      })
      .catch(() => {
        // Permissions API unsupported
      });
  }, [handleDetectGps]);

  const handleSubmitStatus = useCallback(
    (bus: BusScheduleItem, status: BusStatusType) => {
      const report: CrowdsourcedReport = {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        busId: bus.id,
        busName: bus.busName,
        routeId: bus.routeId,
        status,
        timestamp: Date.now(),
        reporterLat: sharedRide.active ? sharedRide.lat ?? undefined : undefined,
        reporterLng: sharedRide.active ? sharedRide.lng ?? undefined : undefined,
        isSimulatedGps: sharedRide.active ? sharedRide.isSimulated : undefined,
      };
      setReports((prev) => [report, ...prev].slice(0, 60));
      channelRef.current?.postMessage({ type: 'REPORT_ADDED', report });
      const meta = STATUS_META[status];
      showToast(`${bus.busName}: ${meta.ml} (${meta.en})`);
    },
    [sharedRide, showToast]
  );

  // Admin CRUD handlers
  const handleAddBus = useCallback(
    (item: Omit<BusScheduleItem, 'id'>) => {
      const newItem: BusScheduleItem = {
        ...item,
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setSchedules((prev) => {
        const next = [...prev, newItem];
        channelRef.current?.postMessage({ type: 'SCHEDULES_UPDATED', schedules: next });
        return next;
      });
      showToast(`ചേർത്തു · Added ${item.busName} (${item.timeStr})`);
    },
    [showToast]
  );

  const handleUpdateBus = useCallback(
    (updated: BusScheduleItem) => {
      setSchedules((prev) => {
        const next = prev.map((b) => (b.id === updated.id ? updated : b));
        channelRef.current?.postMessage({ type: 'SCHEDULES_UPDATED', schedules: next });
        return next;
      });
      showToast(`തിരുത്തി · Updated ${updated.busName} (${updated.timeStr})`);
    },
    [showToast]
  );

  const handleDeleteBus = useCallback(
    (id: string) => {
      setSchedules((prev) => {
        const next = prev.filter((b) => b.id !== id);
        channelRef.current?.postMessage({ type: 'SCHEDULES_UPDATED', schedules: next });
        return next;
      });
      showToast('ബസ് സമയം നീക്കം ചെയ്തു · Bus timing deleted');
    },
    [showToast]
  );

  const handleResetDefaults = useCallback(() => {
    setSchedules(INITIAL_BUS_SCHEDULES);
    channelRef.current?.postMessage({
      type: 'SCHEDULES_UPDATED',
      schedules: INITIAL_BUS_SCHEDULES,
    });
    showToast('പഴയ സമയപ്പട്ടിക പുനഃസ്ഥാപിച്ചു · Default schedule restored');
  }, [showToast]);

  const handleTapHint = useCallback(
    (remaining: number | null) => {
      if (remaining !== null && remaining > 0) {
        showToast(`അഡ്മിൻ പാനലിനായി ${remaining} തവണ കൂടി ടാപ്പ് ചെയ്യുക`);
      }
    },
    [showToast]
  );

  return (
    <div className="relative min-h-screen flex flex-col bg-[#FAF6EE] dark:bg-[#070807] text-[#1C1914] dark:text-[#F2EFE9]">
      {/* Subtle golden-hour palm-coast ambient wash matching the hero wallpaper */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-gradient-to-b from-amber-500/[0.09] via-emerald-800/[0.04] to-transparent dark:from-amber-500/[0.08] dark:via-emerald-700/[0.05] dark:to-transparent z-0"
        aria-hidden="true"
      />

      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onLogoFiveTap={() => setIsAdminOpen(true)}
        onTapHint={handleTapHint}
      />

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {activeTab === 'home' && (
          <HomeView
            schedules={schedules}
            reports={reports}
            sharedRide={sharedRide}
            userLocation={userLocation}
            onDetectGps={() => handleDetectGps(false)}
            onSelectStop={handleSelectStop}
            now={now}
            onTrackBus={handleTrackBus}
            onGoToRoutes={handleGoToRoutes}
            onGoToMap={() => {
              setActiveTab('map');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeTab === 'routes' && (
          <RoutesView
            schedules={schedules}
            reports={reports}
            sharedRide={sharedRide}
            userLocation={userLocation}
            onDetectGps={() => handleDetectGps(false)}
            onSelectStop={handleSelectStop}
            now={now}
            selectedRoute={selectedRoute}
            onSelectRoute={setSelectedRoute}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onTrackBus={handleTrackBus}
          />
        )}

        {activeTab === 'map' && (
          <LiveMapView
            schedules={schedules}
            reports={reports}
            selectedBusId={selectedBusId}
            onSelectBusId={setSelectedBusId}
            sharedRide={sharedRide}
            userLocation={userLocation}
            onToggleShareRide={handleToggleShareRide}
            onSubmitStatus={handleSubmitStatus}
            now={now}
          />
        )}
      </main>

      <footer className="relative z-10 hidden md:block bg-[#FAF6EE] dark:bg-[#080908] border-t border-[#E5DBC8] dark:border-[#1B1E1C] py-5 px-6 text-xs text-stone-600 dark:text-zinc-400">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <span>നാട്ടുബസ് · വള്ളിക്കുന്ന് പഞ്ചായത്ത് ബസ് സമയം</span>
          <span>10 Routes · {schedules.length} Scheduled Trips</span>
        </div>
      </footer>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        isSharingRide={sharedRide.active}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs sm:text-sm font-semibold shadow-lg whitespace-nowrap max-w-[90vw] truncate"
        >
          {toastMsg}
        </div>
      )}

      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        schedules={schedules}
        onAddBus={handleAddBus}
        onUpdateBus={handleUpdateBus}
        onDeleteBus={handleDeleteBus}
        onResetDefaults={handleResetDefaults}
      />
    </div>
  );
}
