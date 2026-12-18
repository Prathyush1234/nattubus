import { onAuthStateChanged, User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LiveMapView } from './components/LiveMapView';
import { RoutesView } from './components/RoutesView';
import { ShareTipModal } from './components/ShareTipModal';
import { UpdatePromptBanner } from './components/UpdatePromptBanner';
import {
  ADMIN_EMAIL,
  CURRENT_WEB_VERSION,
  DEFAULT_GITHUB_REPO,
  DEFAULT_WHATSAPP_NUMBER,
} from './constants/version';
import { HUB_COORDS, INITIAL_BUS_SCHEDULES, ROUTE_MAP } from './data/busSchedules';
import {
  addReportToCloud,
  auth,
  publishBusStopsToCloud,
  publishReleaseConfigToCloud,
  publishSchedulesToCloud,
  signInAdminWithEmail,
  signInAdminWithGoogle,
  signOutAdmin,
  subscribeBusStops,
  subscribeLiveRides,
  subscribeReleaseConfig,
  subscribeReports,
  subscribeSchedules,
} from './firebase';
import { subscribeToLiveBuses, useLiveBusSharing } from './services/liveBusTracking';
import {
  AdminBusStopItem,
  AppReleaseConfig,
  AutoRideTelemetry,
  BusScheduleItem,
  BusStatusType,
  CloudLiveRide,
  CrowdsourcedReport,
  GithubUpdateInfo,
  LiveBusRecord,
  RouteId,
  SharedRideState,
  TabId,
  UserLocationState,
} from './types/bus';
import { fetchLatestGithubUpdate, normalizeGithubRepo } from './utils/githubUpdates';
import {
  compareSemver,
  detectKodularEnvironment,
  KodularEnvInfo,
} from './utils/kodular';
import { findNearestLocalStop, haversineKm, LOCAL_STOPS } from './utils/location';
import {
  computeSpeedKmh,
  detectLikelyRidingBus,
  evaluateBusTelemetry,
  GpsSample,
} from './utils/rideTracker';
import { getMinutesFromDate, STATUS_META } from './utils/time';

const STORAGE_KEYS = {
  SCHEDULES: 'nattubus_schedules_v1',
  BUS_STOPS: 'nattubus_bus_stops_v1',
  REPORTS: 'nattubus_reports_v1',
  THEME: 'nattubus_theme_v1',
  LOCATION: 'nattubus_location_v1',
  DISMISSED_APK: 'nattubus_dismissed_apk_v1',
  DISMISSED_WEB: 'nattubus_dismissed_web_v1',
  WHATSAPP: 'nattubus_whatsapp_v1',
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

function loadInitialBusStops(): AdminBusStopItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUS_STOPS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (s): s is AdminBusStopItem =>
            Boolean(s && typeof s.id === 'string' && typeof s.nameMl === 'string' && s.nameMl.trim())
        );
      }
    }
  } catch {
    // Ignore storage read error
  }
  return [];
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
  const [adminBusStops, setAdminBusStops] = useState<AdminBusStopItem[]>(loadInitialBusStops);
  const [reports, setReports] = useState<CrowdsourcedReport[]>(loadInitialReports);
  const [now, setNow] = useState<Date>(() => new Date());

  // Routes view state
  const [selectedRoute, setSelectedRoute] = useState<RouteId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Live Map & Crowdsourced Live Bus Tracking state
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [liveBuses, setLiveBuses] = useState<LiveBusRecord[]>([]);
  const [liveErrorBusId, setLiveErrorBusId] = useState<string | null>(null);

  // User Location State for dynamic arrival time adjustment
  const [userLocation, setUserLocation] = useState<UserLocationState>(loadInitialLocation);

  // Hidden Admin Modal & Firebase Cloud Sync state
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isShareTipOpen, setIsShareTipOpen] = useState(false);
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [localWhatsappNumber, setLocalWhatsappNumber] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.WHATSAPP) ?? '';
    } catch {
      return '';
    }
  });
  const [scheduleVersion, setScheduleVersion] = useState<number>(1);
  const [busStopsVersion, setBusStopsVersion] = useState<number>(1);
  const [releaseConfig, setReleaseConfig] = useState<AppReleaseConfig | null>(null);
  const [githubUpdate, setGithubUpdate] = useState<GithubUpdateInfo | null>(null);
  const [cloudLiveRides, setCloudLiveRides] = useState<CloudLiveRide[]>([]);
  const [serverWebVersion, setServerWebVersion] = useState<string>(CURRENT_WEB_VERSION);
  const [dismissedWebVersion, setDismissedWebVersion] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.DISMISSED_WEB);
    } catch {
      return null;
    }
  });
  const [dismissedKodularCode, setDismissedKodularCode] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DISMISSED_APK);
      return raw ? parseInt(raw, 10) || null : null;
    } catch {
      return null;
    }
  });
  const [kodularEnv, setKodularEnv] = useState<KodularEnvInfo>(() => detectKodularEnvironment());

  // Automatic on-board ride telemetry state
  const [liveSpeedKmh, setLiveSpeedKmh] = useState<number | null>(null);
  const [dismissedAutoBusId, setDismissedAutoBusId] = useState<string | null>(null);

  // Subtle Toast notification
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastGpsSampleRef = useRef<GpsSample | null>(null);
  const lastAutoStatusRef = useRef<{
    busId: string;
    status: BusStatusType;
    pushedAt: number;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2800);
  }, []);

  const {
    sharingState,
    stopSharing: stopLiveBusSharing,
    toggleSharing: toggleLiveBusSharing,
  } = useLiveBusSharing({ onStatusToast: showToast });

  const sharedRide: SharedRideState = useMemo(
    () => ({
      active: sharingState.isSharing,
      busId: sharingState.busId,
      lat: sharingState.lat,
      lng: sharingState.lng,
      accuracy: sharingState.accuracy,
      isSimulated: false,
      startedAt: sharingState.startedAtMs,
      lastUpdatedAt: sharingState.lastPushedAtMs,
      errorMsg: sharingState.errorMsg,
    }),
    [sharingState]
  );

  const liveBusesMap = useMemo(
    () => new Map<string, LiveBusRecord>(liveBuses.map((rec) => [rec.busId, rec])),
    [liveBuses]
  );

  // Compute live bus speed when sharing GPS location
  useEffect(() => {
    if (!sharingState.isSharing || sharingState.lat === null || sharingState.lng === null) {
      return;
    }
    const sample: GpsSample = {
      lat: sharingState.lat,
      lng: sharingState.lng,
      timestamp: Date.now(),
      speedMs: null,
    };
    const speed = computeSpeedKmh(lastGpsSampleRef.current, sample);
    lastGpsSampleRef.current = sample;
    if (speed !== null) setLiveSpeedKmh(speed);
  }, [sharingState.isSharing, sharingState.lat, sharingState.lng]);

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

  // Persist admin bus stops
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.BUS_STOPS, JSON.stringify(adminBusStops));
    } catch {
      // Ignore
    }
  }, [adminBusStops]);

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
      } else if (event.data?.type === 'BUS_STOPS_UPDATED' && Array.isArray(event.data.stops)) {
        setAdminBusStops(event.data.stops);
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  // Firebase Auth & Real-time Firestore Subscriptions (schedules, bus stops, reports, live rides, release updates)
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setAdminUser(user);
    });

    const unsubSchedules = subscribeSchedules(
      (cloudItems, version) => {
        setSchedules(cloudItems);
        setScheduleVersion(version);
      },
      (err) => console.warn('Schedules subscription note:', err)
    );

    const unsubBusStops = subscribeBusStops(
      (cloudStops, version) => {
        setAdminBusStops(cloudStops);
        setBusStopsVersion(version);
      },
      (err) => console.warn('Bus stops subscription note:', err)
    );

    const unsubRelease = subscribeReleaseConfig(
      (cfg) => {
        setReleaseConfig(cfg);
      },
      (err) => console.warn('Release config subscription note:', err)
    );

    const unsubReports = subscribeReports(
      (cloudReports) => {
        setReports((prev) => {
          const merged = new Map<string, CrowdsourcedReport>();
          for (const r of cloudReports) merged.set(r.id, r);
          for (const r of prev) {
            if (!merged.has(r.id)) merged.set(r.id, r);
          }
          return Array.from(merged.values())
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 60);
        });
      },
      (err) => console.warn('Reports subscription note:', err)
    );

    const unsubRides = subscribeLiveRides(
      (rides) => {
        setCloudLiveRides(rides);
      },
      (err) => console.warn('Live rides subscription note:', err)
    );

    const unsubLiveBuses = subscribeToLiveBuses(
      (records) => {
        setLiveBuses(records);
      },
      (err) => console.warn('Live buses subscription note:', err)
    );

    return () => {
      unsubAuth();
      unsubSchedules();
      unsubBusStops();
      unsubRelease();
      unsubReports();
      unsubRides();
      unsubLiveBuses();
    };
  }, []);

  const isAuthorizedAdmin = Boolean(
    adminUser?.email && adminUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  // Expose Kodular WebViewer JS bridge and poll /version.json on focus for newly deployed web updates
  useEffect(() => {
    const win = window as Window & {
      nattubusSetKodularVersion?: (versionCode: number) => void;
    };
    win.nattubusSetKodularVersion = (code: number) => {
      if (Number.isFinite(code) && code >= 1) {
        try {
          localStorage.setItem('nattubus_kodular_version_v1', String(Math.floor(code)));
        } catch {
          // Ignore
        }
        setKodularEnv({
          isKodularWrapper: true,
          installedVersionCode: Math.floor(code),
        });
      }
    };

    const checkWebVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data?.version === 'string' && data.version.trim()) {
          setServerWebVersion(data.version.trim());
        }
      } catch {
        // Ignore network errors when offline
      }
    };

    void checkWebVersion();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkWebVersion();
      }
    };
    window.addEventListener('focus', checkWebVersion);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', checkWebVersion);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const activeGithubRepo = normalizeGithubRepo(releaseConfig?.githubRepo || DEFAULT_GITHUB_REPO);

  // Automatically check Admin's GitHub repo releases and public/version.json for new updates
  useEffect(() => {
    if (!activeGithubRepo) {
      setGithubUpdate(null);
      return;
    }

    let cancelled = false;
    const pollGithub = async () => {
      const info = await fetchLatestGithubUpdate(activeGithubRepo);
      if (!cancelled) {
        setGithubUpdate(info);
      }
    };

    void pollGithub();
    const timerId = window.setInterval(() => {
      void pollGithub();
    }, 5 * 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollGithub();
      }
    };
    window.addEventListener('focus', pollGithub);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timerId);
      window.removeEventListener('focus', pollGithub);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activeGithubRepo]);

  const handleToggleShareLiveBus = useCallback(
    (bus: BusScheduleItem) => {
      setLiveErrorBusId(bus.id);
      toggleLiveBusSharing(bus);
    },
    [toggleLiveBusSharing]
  );

  const handleToggleShareRide = useCallback(
    (busId: string) => {
      const bus = schedules.find((b) => b.id === busId);
      if (!bus) {
        if (sharingState.isSharing && sharingState.busId === busId) {
          stopLiveBusSharing(false);
        }
        return;
      }
      handleToggleShareLiveBus(bus);
    },
    [
      schedules,
      sharingState.isSharing,
      sharingState.busId,
      stopLiveBusSharing,
      handleToggleShareLiveBus,
    ]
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

  // Passive GPS watch when user has GPS location enabled (for automatic bus ride detection & stop updates)
  useEffect(() => {
    if (
      userLocation.mode !== 'gps' ||
      userLocation.isOutsideArea ||
      sharedRide.active ||
      !('geolocation' in navigator)
    ) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const sample: GpsSample = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          timestamp: Date.now(),
          speedMs: position.coords.speed,
        };
        const speed = computeSpeedKmh(lastGpsSampleRef.current, sample);
        lastGpsSampleRef.current = sample;
        if (speed !== null) setLiveSpeedKmh(speed);

        setUserLocation((prev) => {
          if (prev.mode !== 'gps') return prev;
          const movedKm = haversineKm(prev.lat, prev.lng, sample.lat, sample.lng);
          if (movedKm < 0.08) return prev;
          const { stop, distanceKm } = findNearestLocalStop(sample.lat, sample.lng);
          const isOutsideArea = distanceKm > 25;
          return {
            ...prev,
            stopId: isOutsideArea ? 'hub' : stop.id,
            labelMl: isOutsideArea ? LOCAL_STOPS[0].labelMl : stop.labelMl,
            labelEn: isOutsideArea ? LOCAL_STOPS[0].labelEn : stop.labelEn,
            lat: sample.lat,
            lng: sample.lng,
            isOutsideArea,
          };
        });
      },
      () => {
        // Ignore passive watch timeout/errors silently
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 10000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [userLocation.mode, userLocation.isOutsideArea, sharedRide.active]);

  const handleSubmitStatus = useCallback(
    (bus: BusScheduleItem, status: BusStatusType, silent = false) => {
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
      void addReportToCloud(report).catch(() => {});
      if (!silent) {
        const meta = STATUS_META[status];
        showToast(`${bus.busName}: ${meta.ml} (${meta.en})`);
      }
    },
    [sharedRide, showToast]
  );

  // Compute automatic on-board bus telemetry (timing, delay, next stop ETA)
  const currentMinutes = getMinutesFromDate(now);
  const activeRideTelemetry: AutoRideTelemetry | null = useMemo(() => {
    if (sharedRide.active && sharedRide.busId && sharedRide.lat !== null && sharedRide.lng !== null) {
      const bus = schedules.find((b) => b.id === sharedRide.busId);
      if (bus) {
        const route = ROUTE_MAP[bus.routeId];
        if (route) {
          return evaluateBusTelemetry(
            bus,
            route,
            sharedRide.lat,
            sharedRide.lng,
            currentMinutes,
            sharedRide.isSimulated ? 28 : liveSpeedKmh,
            false
          );
        }
      }
    }

    if (userLocation.mode === 'gps' && !userLocation.isOutsideArea) {
      const detected = detectLikelyRidingBus(
        schedules,
        ROUTE_MAP,
        userLocation.lat,
        userLocation.lng,
        currentMinutes,
        liveSpeedKmh
      );
      if (detected && detected.bus.id !== dismissedAutoBusId) {
        return detected;
      }
    }

    return null;
  }, [
    sharedRide.active,
    sharedRide.busId,
    sharedRide.lat,
    sharedRide.lng,
    sharedRide.isSimulated,
    schedules,
    currentMinutes,
    liveSpeedKmh,
    userLocation.mode,
    userLocation.isOutsideArea,
    userLocation.lat,
    userLocation.lng,
    dismissedAutoBusId,
  ]);

  // Automatically publish live bus status updates when sharing an active ride
  useEffect(() => {
    if (!sharedRide.active || !activeRideTelemetry || activeRideTelemetry.isAutoDetected) return;

    const nowTs = Date.now();
    const prev = lastAutoStatusRef.current;
    const statusChanged =
      !prev ||
      prev.busId !== activeRideTelemetry.bus.id ||
      prev.status !== activeRideTelemetry.derivedStatus;
    const intervalElapsed = !prev || nowTs - prev.pushedAt >= 180_000;

    if (!statusChanged && !intervalElapsed) return;

    lastAutoStatusRef.current = {
      busId: activeRideTelemetry.bus.id,
      status: activeRideTelemetry.derivedStatus,
      pushedAt: nowTs,
    };

    handleSubmitStatus(activeRideTelemetry.bus, activeRideTelemetry.derivedStatus, true);
  }, [sharedRide.active, activeRideTelemetry, handleSubmitStatus]);

  const syncSchedulesIfAdmin = useCallback(
    (nextSchedules: BusScheduleItem[]) => {
      if (!isAuthorizedAdmin) return;
      const nextVersion = scheduleVersion + 1;
      setScheduleVersion(nextVersion);
      void publishSchedulesToCloud(nextSchedules, nextVersion)
        .then(() => {
          showToast('എല്ലാ ഉപയോക്താക്കളിലേക്കും സിങ്ക് ചെയ്തു · Live Synced');
        })
        .catch(() => {});
    },
    [isAuthorizedAdmin, scheduleVersion, showToast]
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
        syncSchedulesIfAdmin(next);
        return next;
      });
      showToast(`ചേർത്തു · Added ${item.busName} (${item.timeStr})`);
    },
    [showToast, syncSchedulesIfAdmin]
  );

  const handleUpdateBus = useCallback(
    (updated: BusScheduleItem) => {
      setSchedules((prev) => {
        const next = prev.map((b) => (b.id === updated.id ? updated : b));
        channelRef.current?.postMessage({ type: 'SCHEDULES_UPDATED', schedules: next });
        syncSchedulesIfAdmin(next);
        return next;
      });
      showToast(`തിരുത്തി · Updated ${updated.busName} (${updated.timeStr})`);
    },
    [showToast, syncSchedulesIfAdmin]
  );

  const handleDeleteBus = useCallback(
    (id: string) => {
      setSchedules((prev) => {
        const next = prev.filter((b) => b.id !== id);
        channelRef.current?.postMessage({ type: 'SCHEDULES_UPDATED', schedules: next });
        syncSchedulesIfAdmin(next);
        return next;
      });
      showToast('ബസ് സമയം നീക്കം ചെയ്തു · Bus timing deleted');
    },
    [showToast, syncSchedulesIfAdmin]
  );

  const handleResetDefaults = useCallback(() => {
    setSchedules(INITIAL_BUS_SCHEDULES);
    channelRef.current?.postMessage({
      type: 'SCHEDULES_UPDATED',
      schedules: INITIAL_BUS_SCHEDULES,
    });
    syncSchedulesIfAdmin(INITIAL_BUS_SCHEDULES);
    showToast('പഴയ സമയപ്പട്ടിക പുനഃസ്ഥാപിച്ചു · Default schedule restored');
  }, [showToast, syncSchedulesIfAdmin]);

  const syncBusStopsIfAdmin = useCallback(
    (nextStops: AdminBusStopItem[]) => {
      if (!isAuthorizedAdmin) return;
      const nextVersion = busStopsVersion + 1;
      setBusStopsVersion(nextVersion);
      void publishBusStopsToCloud(nextStops, nextVersion)
        .then(() => {
          showToast('ബസ് സ്റ്റോപ്പുകൾ എല്ലാവരിലേക്കും സിങ്ക് ചെയ്തു · Synced');
        })
        .catch(() => {});
    },
    [isAuthorizedAdmin, busStopsVersion, showToast]
  );

  const handleAddBusStop = useCallback(
    (stop: Omit<AdminBusStopItem, 'id'>) => {
      const cleanMl = stop.nameMl.trim();
      if (!cleanMl) return;
      const newStop: AdminBusStopItem = {
        id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nameMl: cleanMl,
        nameEn: stop.nameEn?.trim() || undefined,
      };
      setAdminBusStops((prev) => {
        if (prev.some((s) => s.nameMl.trim().toLowerCase() === cleanMl.toLowerCase())) {
          return prev;
        }
        const next = [...prev, newStop];
        channelRef.current?.postMessage({ type: 'BUS_STOPS_UPDATED', stops: next });
        syncBusStopsIfAdmin(next);
        return next;
      });
      showToast(`ബസ് സ്റ്റോപ്പ് ചേർത്തു · Added ${cleanMl}`);
    },
    [showToast, syncBusStopsIfAdmin]
  );

  const handleDeleteBusStop = useCallback(
    (id: string) => {
      setAdminBusStops((prev) => {
        const next = prev.filter((s) => s.id !== id);
        channelRef.current?.postMessage({ type: 'BUS_STOPS_UPDATED', stops: next });
        syncBusStopsIfAdmin(next);
        return next;
      });
      showToast('ബസ് സ്റ്റോപ്പ് നീക്കം ചെയ്തു · Bus stop removed');
    },
    [showToast, syncBusStopsIfAdmin]
  );

  const handleSyncAllSchedulesToCloud = useCallback(async () => {
    const nextVersion = scheduleVersion + 1;
    const nextStopsVersion = busStopsVersion + 1;
    await publishSchedulesToCloud(schedules, nextVersion);
    await publishBusStopsToCloud(adminBusStops, nextStopsVersion);
    setScheduleVersion(nextVersion);
    setBusStopsVersion(nextStopsVersion);
  }, [schedules, scheduleVersion, adminBusStops, busStopsVersion]);

  const handlePublishReleaseConfig = useCallback(
    async (config: AppReleaseConfig) => {
      await publishReleaseConfigToCloud(config);
      setReleaseConfig(config);
      if (config.whatsappNumber !== undefined) {
        setLocalWhatsappNumber(config.whatsappNumber);
        try {
          localStorage.setItem(STORAGE_KEYS.WHATSAPP, config.whatsappNumber);
        } catch {
          // Ignore storage error
        }
      }
      showToast('പുതിയ അപ്‌ഡേറ്റ് എല്ലാവരിലേക്കും അയച്ചു · Update Published');
    },
    [showToast]
  );

  const handleSaveWhatsappNumber = useCallback(
    async (rawNumber: string) => {
      const digits = rawNumber.replace(/\D/g, '').slice(0, 20);
      const normalized = digits.length === 10 ? `91${digits}` : digits;

      setLocalWhatsappNumber(normalized);
      try {
        localStorage.setItem(STORAGE_KEYS.WHATSAPP, normalized);
      } catch {
        // Ignore storage error
      }

      if (isAuthorizedAdmin) {
        const nextConfig: AppReleaseConfig = {
          webVersion: releaseConfig?.webVersion ?? CURRENT_WEB_VERSION,
          kodularVersionCode: releaseConfig?.kodularVersionCode ?? 1,
          kodularVersionName: releaseConfig?.kodularVersionName ?? '1.0.0',
          apkDownloadUrl: releaseConfig?.apkDownloadUrl ?? '',
          githubRepo: releaseConfig?.githubRepo ?? DEFAULT_GITHUB_REPO,
          whatsappNumber: normalized,
          releaseNotesMl:
            releaseConfig?.releaseNotesMl ?? 'പുതിയ ബസ് സമയങ്ങളും വേഗതയുള്ള മാപ്പും',
          releaseNotesEn:
            releaseConfig?.releaseNotesEn ?? 'Updated bus timings and performance improvements',
          isMandatory: releaseConfig?.isMandatory ?? false,
        };
        await publishReleaseConfigToCloud(nextConfig);
        setReleaseConfig(nextConfig);
        showToast('WhatsApp നമ്പർ എല്ലാവരിലേക്കും സേവ് ചെയ്തു · Saved');
      } else {
        showToast('WhatsApp നമ്പർ സേവ് ചെയ്തു · Saved locally');
      }
    },
    [isAuthorizedAdmin, releaseConfig, showToast]
  );

  const activeWhatsappNumber =
    releaseConfig?.whatsappNumber || localWhatsappNumber || DEFAULT_WHATSAPP_NUMBER;

  const handleTapHint = useCallback(
    (remaining: number | null) => {
      if (remaining !== null && remaining > 0) {
        showToast(`അഡ്മിൻ പാനലിനായി ${remaining} തവണ കൂടി ടാപ്പ് ചെയ്യുക`);
      }
    },
    [showToast]
  );

  // Determine whether a Web/GitHub update or Kodular APK update should be displayed
  const cloudWebVer = releaseConfig?.webVersion ?? CURRENT_WEB_VERSION;
  const githubWebVer = githubUpdate?.latestVersion ?? CURRENT_WEB_VERSION;
  const newestWebVersion = [cloudWebVer, serverWebVersion, githubWebVer].reduce((best, ver) =>
    compareSemver(ver, best) > 0 ? ver : best
  , CURRENT_WEB_VERSION);

  const hasWebUpdate =
    compareSemver(newestWebVersion, CURRENT_WEB_VERSION) > 0 &&
    dismissedWebVersion !== newestWebVersion;

  const isGithubVersionNewer = Boolean(
    githubUpdate && compareSemver(githubUpdate.latestVersion, CURRENT_WEB_VERSION) > 0
  );

  const effectiveApkUrl =
    (releaseConfig?.apkDownloadUrl?.startsWith('https://')
      ? releaseConfig.apkDownloadUrl
      : null) ??
    githubUpdate?.apkDownloadUrl ??
    '';

  const effectiveKodularTargetCode = Math.max(
    releaseConfig?.kodularVersionCode ?? 1,
    githubUpdate?.kodularVersionCode ?? 1
  );

  const hasGithubApkRelease = Boolean(githubUpdate?.apkDownloadUrl && isGithubVersionNewer);

  const hasKodularUpdate = Boolean(
    effectiveApkUrl &&
      (hasGithubApkRelease ||
        (kodularEnv.installedVersionCode !== null
          ? effectiveKodularTargetCode > kodularEnv.installedVersionCode
          : effectiveKodularTargetCode > 1)) &&
      (releaseConfig?.isMandatory || dismissedKodularCode !== effectiveKodularTargetCode)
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
        <UpdatePromptBanner
          hasWebUpdate={hasWebUpdate}
          latestWebVersion={newestWebVersion}
          hasKodularUpdate={hasKodularUpdate}
          releaseConfig={releaseConfig}
          githubUpdate={isGithubVersionNewer ? githubUpdate : null}
          kodularEnv={kodularEnv}
          onDismissWeb={() => {
            setDismissedWebVersion(newestWebVersion);
            try {
              localStorage.setItem(STORAGE_KEYS.DISMISSED_WEB, newestWebVersion);
            } catch {
              // Ignore
            }
          }}
          onDismissKodular={() => {
            setDismissedKodularCode(effectiveKodularTargetCode);
            try {
              localStorage.setItem(
                STORAGE_KEYS.DISMISSED_APK,
                String(effectiveKodularTargetCode)
              );
            } catch {
              // Ignore
            }
          }}
        />

        {activeTab === 'home' && (
          <HomeView
            schedules={schedules}
            adminBusStops={adminBusStops}
            reports={reports}
            liveBusesMap={liveBusesMap}
            sharedRide={sharedRide}
            activeRideTelemetry={activeRideTelemetry}
            onStartSharingBus={(busId) => handleToggleShareRide(busId)}
            onToggleShareLive={handleToggleShareLiveBus}
            isWaitingForFix={sharingState.isWaitingForFix}
            liveSharingError={sharingState.errorMsg}
            liveErrorBusId={liveErrorBusId}
            onStopSharing={() => stopLiveBusSharing(false)}
            onDismissAutoRide={() => {
              if (activeRideTelemetry) {
                setDismissedAutoBusId(activeRideTelemetry.bus.id);
              }
            }}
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
            onOpenShareTip={() => setIsShareTipOpen(true)}
          />
        )}

        {activeTab === 'routes' && (
          <RoutesView
            schedules={schedules}
            reports={reports}
            liveBusesMap={liveBusesMap}
            sharedRide={sharedRide}
            onToggleShareLive={handleToggleShareLiveBus}
            isWaitingForFix={sharingState.isWaitingForFix}
            liveSharingError={sharingState.errorMsg}
            liveErrorBusId={liveErrorBusId}
            userLocation={userLocation}
            onDetectGps={() => handleDetectGps(false)}
            onSelectStop={handleSelectStop}
            now={now}
            selectedRoute={selectedRoute}
            onSelectRoute={setSelectedRoute}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onTrackBus={handleTrackBus}
            onOpenShareTip={() => setIsShareTipOpen(true)}
          />
        )}

        {activeTab === 'map' && (
          <LiveMapView
            schedules={schedules}
            reports={reports}
            cloudLiveRides={cloudLiveRides}
            liveBuses={liveBuses}
            selectedBusId={selectedBusId}
            onSelectBusId={setSelectedBusId}
            sharedRide={sharedRide}
            isWaitingForFix={sharingState.isWaitingForFix}
            liveSharingError={sharingState.errorMsg}
            activeRideTelemetry={activeRideTelemetry}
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
          <span>10 Routes · {schedules.length} Scheduled Trips · v{CURRENT_WEB_VERSION}</span>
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
        adminBusStops={adminBusStops}
        onAddBusStop={handleAddBusStop}
        onDeleteBusStop={handleDeleteBusStop}
        adminUser={adminUser}
        onSignInAdmin={async () => {
          await signInAdminWithGoogle();
        }}
        onSignInWithEmail={async (email, password) => {
          await signInAdminWithEmail(email, password);
        }}
        onSignOutAdmin={signOutAdmin}
        onSyncAllSchedulesToCloud={handleSyncAllSchedulesToCloud}
        releaseConfig={releaseConfig}
        onPublishReleaseConfig={handlePublishReleaseConfig}
        whatsappNumber={activeWhatsappNumber}
        onSaveWhatsappNumber={handleSaveWhatsappNumber}
      />

      <ShareTipModal
        isOpen={isShareTipOpen}
        onClose={() => setIsShareTipOpen(false)}
        defaultRouteId={activeTab === 'routes' ? selectedRoute : undefined}
        whatsappNumber={activeWhatsappNumber}
      />
    </div>
  );
}
