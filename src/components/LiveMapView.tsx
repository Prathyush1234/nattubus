import L from 'leaflet';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crosshair,
  MapPin,
  Navigation,
  Radio,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { HUB_COORDS, ROUTE_MAP, ROUTES } from '../data/busSchedules';
import {
  formatLiveUpdatedAgo,
  isLiveBadgeVisible,
  isLiveBusFresh,
} from '../services/liveBusTracking';
import {
  AutoRideTelemetry,
  BusScheduleItem,
  BusStatusType,
  CloudLiveRide,
  CrowdsourcedReport,
  LiveBusRecord,
  RouteId,
  SharedRideState,
  UserLocationState,
} from '../types/bus';
import { getAdjustedBusTiming } from '../utils/location';
import {
  formatTimeAgo,
  getActiveReportsCount,
  getBusesOnRoadCount,
  getMinutesFromDate,
  interpolatePositionAlongWaypoints,
  STATUS_META,
} from '../utils/time';

interface LiveMapViewProps {
  schedules: BusScheduleItem[];
  reports: CrowdsourcedReport[];
  cloudLiveRides: CloudLiveRide[];
  liveBuses: LiveBusRecord[];
  selectedBusId: string | null;
  onSelectBusId: (id: string) => void;
  sharedRide: SharedRideState;
  isWaitingForFix?: boolean;
  liveSharingError?: string | null;
  activeRideTelemetry: AutoRideTelemetry | null;
  userLocation: UserLocationState;
  onToggleShareRide: (busId: string) => void;
  onSubmitStatus: (bus: BusScheduleItem, status: BusStatusType) => void;
  now: Date;
}

const BUS_MARKER_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>`;

export function LiveMapView({
  schedules,
  reports,
  cloudLiveRides,
  liveBuses,
  selectedBusId,
  onSelectBusId,
  sharedRide,
  isWaitingForFix = false,
  liveSharingError = null,
  activeRideTelemetry,
  userLocation,
  onToggleShareRide,
  onSubmitStatus,
  now,
}: LiveMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const busesLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);

  const nowMs = now.getTime();
  const currentMinutes = getMinutesFromDate(now);

  const activeBus = useMemo(() => {
    if (selectedBusId) {
      const found = schedules.find((b) => b.id === selectedBusId);
      if (found) return found;
    }
    const sorted = [...schedules].sort(
      (a, b) => a.minutesFromMidnight - b.minutesFromMidnight
    );
    const upcoming = sorted.find((b) => b.minutesFromMidnight >= currentMinutes - 15);
    return upcoming ?? sorted[0] ?? null;
  }, [schedules, selectedBusId, currentMinutes]);

  const activeRoute = activeBus ? ROUTE_MAP[activeBus.routeId] : ROUTES[0];

  const liveTransitBuses = useMemo(() => {
    return schedules
      .map((bus) => {
        const route = ROUTE_MAP[bus.routeId];
        const elapsed = currentMinutes - bus.minutesFromMidnight;
        if (elapsed >= -15 && elapsed <= route.avgDurationMin) {
          const progress = elapsed <= 0 ? 0 : Math.min(1, elapsed / route.avgDurationMin);
          const pos = interpolatePositionAlongWaypoints(route.waypoints, progress);
          return {
            bus,
            route,
            pos,
            statusLabel: elapsed < 0 ? `Starts in ${Math.abs(elapsed)}m` : `En route (${elapsed}m)`,
            isBoarding: elapsed < 0,
          };
        }
        return null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [schedules, currentMinutes]);

  const latestReportByBus = useMemo(() => {
    const map = new Map<string, CrowdsourcedReport>();
    for (const r of reports) {
      const existing = map.get(r.busId);
      if (!existing || r.timestamp > existing.timestamp) {
        map.set(r.busId, r);
      }
    }
    return map;
  }, [reports]);

  const busesOnRoadCount = useMemo(
    () =>
      getBusesOnRoadCount(
        schedules,
        ROUTE_MAP,
        currentMinutes,
        sharedRide.active ? sharedRide.busId : null
      ),
    [schedules, currentMinutes, sharedRide.active, sharedRide.busId]
  );

  const activeReportsCount = useMemo(
    () => getActiveReportsCount(reports, nowMs),
    [reports, nowMs]
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [HUB_COORDS.lat, HUB_COORDS.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    busesLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      routeLayerRef.current = null;
      busesLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer || !activeRoute) return;

    layer.clearLayers();

    const latLngs: [number, number][] = activeRoute.waypoints.map((wp) => [wp.lat, wp.lng]);
    const polyline = L.polyline(latLngs, {
      color: '#0f766e',
      weight: 4.5,
      opacity: 0.85,
      dashArray: '8 6',
    });
    polyline.addTo(layer);

    activeRoute.waypoints.forEach((wp, idx) => {
      const isHub = idx === 0;
      const isEnd = idx === activeRoute.waypoints.length - 1;
      const stopIcon = L.divIcon({
        className: '',
        iconSize: [16, 16],
        iconAnchor: [8, 8],
        html: `<div style="width:14px;height:14px;border-radius:9999px;background:${
          isHub ? '#0f766e' : isEnd ? '#d97706' : '#ffffff'
        };border:2.5px solid ${
          isHub || isEnd ? '#ffffff' : '#0f766e'
        };box-shadow:0 1px 4px rgba(0,0,0,0.35);"></div>`,
      });
      L.marker([wp.lat, wp.lng], { icon: stopIcon })
        .bindPopup(
          `<div style="font-size:13px;line-height:1.45"><strong>${
            wp.labelMl ?? ''
          }</strong><br/><span style="opacity:0.75">${wp.labelEn ?? ''}</span></div>`
        )
        .addTo(layer);
    });

    if (!sharedRide.active) {
      map.fitBounds(polyline.getBounds(), { padding: [40, 40], maxZoom: 14 });
    }
  }, [activeRoute, sharedRide.active]);

  const freshLiveBusMap = useMemo(() => {
    const map = new Map<string, LiveBusRecord>();
    for (const rec of liveBuses) {
      if (isLiveBusFresh(rec, nowMs)) {
        map.set(rec.busId, rec);
      }
    }
    return map;
  }, [liveBuses, nowMs]);

  useEffect(() => {
    const layer = busesLayerRef.current;
    if (!layer) return;

    layer.clearLayers();

    const cloudRideMap = new Map<string, CloudLiveRide>();
    for (const ride of cloudLiveRides) {
      cloudRideMap.set(ride.busId, ride);
    }

    const itemsToShow = liveTransitBuses.map((item) => {
      const liveBus = freshLiveBusMap.get(item.bus.id);
      if (liveBus) {
        const ago = formatLiveUpdatedAgo(liveBus.lastUpdatedMs, nowMs);
        return {
          ...item,
          pos: { lat: liveBus.lat, lng: liveBus.lng },
          statusLabel: `LIVE · ${ago.en}`,
          isLiveCrowd: true,
        };
      }
      const liveRide = cloudRideMap.get(item.bus.id);
      if (liveRide) {
        return {
          ...item,
          pos: { lat: liveRide.lat, lng: liveRide.lng },
          statusLabel: liveRide.isSimulated
            ? 'Live Crowd (Simulated)'
            : 'Live Passenger GPS',
          isLiveCrowd: true,
        };
      }
      return {
        ...item,
        isLiveCrowd: false,
      };
    });

    for (const liveBus of freshLiveBusMap.values()) {
      if (!itemsToShow.some((i) => i.bus.id === liveBus.busId)) {
        const bus = schedules.find((b) => b.id === liveBus.busId);
        if (bus) {
          const ago = formatLiveUpdatedAgo(liveBus.lastUpdatedMs, nowMs);
          itemsToShow.push({
            bus,
            route: ROUTE_MAP[bus.routeId],
            pos: { lat: liveBus.lat, lng: liveBus.lng },
            statusLabel: `LIVE · ${ago.en}`,
            isBoarding: false,
            isLiveCrowd: true,
          });
        }
      }
    }

    for (const liveRide of cloudLiveRides) {
      if (!itemsToShow.some((i) => i.bus.id === liveRide.busId)) {
        const bus = schedules.find((b) => b.id === liveRide.busId);
        if (bus) {
          itemsToShow.push({
            bus,
            route: ROUTE_MAP[bus.routeId],
            pos: { lat: liveRide.lat, lng: liveRide.lng },
            statusLabel: liveRide.isSimulated ? 'Live Crowd (Simulated)' : 'Live Passenger GPS',
            isBoarding: false,
            isLiveCrowd: true,
          });
        }
      }
    }

    if (activeBus && !itemsToShow.some((i) => i.bus.id === activeBus.id)) {
      const route = ROUTE_MAP[activeBus.routeId];
      itemsToShow.push({
        bus: activeBus,
        route,
        pos: route.waypoints[0],
        statusLabel: `Scheduled ${activeBus.timeStr}`,
        isBoarding: true,
        isLiveCrowd: false,
      });
    }

    itemsToShow.forEach(({ bus, route, pos, statusLabel, isLiveCrowd }) => {
      const isSelected = activeBus?.id === bus.id;
      const freshLive = freshLiveBusMap.get(bus.id);
      const hasCloudLive = isLiveCrowd || cloudRideMap.has(bus.id);
      const report = latestReportByBus.get(bus.id);
      const statusText = freshLive
        ? `${formatLiveUpdatedAgo(freshLive.lastUpdatedMs, nowMs).en} · ${formatLiveUpdatedAgo(freshLive.lastUpdatedMs, nowMs).ml}`
        : report
          ? STATUS_META[report.status].ml
          : statusLabel;
      const markerColor = hasCloudLive ? '#059669' : isSelected ? '#0f766e' : '#18181b';

      const busIcon = L.divIcon({
        className: '',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        html: `<div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
          ${
            isSelected || hasCloudLive
              ? '<div class="bus-marker-ring" style="position:absolute;inset:0;border-radius:9999px;background:rgba(15,118,110,0.35);"></div>'
              : ''
          }
          <div style="position:relative;width:30px;height:30px;border-radius:9999px;background:${markerColor};color:#ffffff;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.32);display:flex;align-items:center;justify-content:center;">
            ${BUS_MARKER_SVG}
          </div>
        </div>`,
      });

      const marker = L.marker([pos.lat, pos.lng], { icon: busIcon });
      marker.bindPopup(
        `<div style="font-size:13px;line-height:1.45;min-width:175px">
          <div style="font-weight:700;font-size:14px">${bus.busName}${
            isLiveBadgeVisible(freshLive, nowMs) ? ' · LIVE' : ''
          }</div>
          <div>${route.nameMl} · ${bus.timeStr}</div>
          <div style="margin-top:4px;font-size:12px;opacity:0.85">${statusText}</div>
        </div>`
      );
      marker.on('click', () => onSelectBusId(bus.id));
      marker.addTo(layer);
    });
  }, [
    liveTransitBuses,
    cloudLiveRides,
    freshLiveBusMap,
    nowMs,
    schedules,
    activeBus,
    latestReportByBus,
    onSelectBusId,
  ]);

  // Draw user's shared GPS ride marker or selected stop pin
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = userLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (userLocation.mode !== 'hub' && !userLocation.isOutsideArea && !sharedRide.active) {
      const stopPin = L.divIcon({
        className: '',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#d97706;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
      });
      L.marker([userLocation.lat, userLocation.lng], { icon: stopPin })
        .bindPopup(
          `<div style="font-size:13px;line-height:1.4">
            <strong>നിങ്ങളുടെ സ്ഥലം · Your Location</strong><br/>
            <span>${userLocation.labelMl} (${userLocation.labelEn})</span>
          </div>`
        )
        .addTo(layer);
    }

    if (!sharedRide.active || sharedRide.lat === null || sharedRide.lng === null) {
      return;
    }

    const userIcon = L.divIcon({
      className: '',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
      html: `<div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;">
        <div class="bus-marker-ring" style="position:absolute;inset:0;border-radius:9999px;background:rgba(16,185,129,0.4);"></div>
        <div style="position:relative;width:20px;height:20px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 2px 10px rgba(0,0,0,0.35);"></div>
      </div>`,
    });

    const sharedBus = schedules.find((b) => b.id === sharedRide.busId);
    L.marker([sharedRide.lat, sharedRide.lng], { icon: userIcon })
      .bindPopup(
        `<div style="font-size:13px;line-height:1.4">
          <strong>നിങ്ങളുടെ ലൈവ് ലൊക്കേഷൻ · Your Ride</strong><br/>
          <span>${sharedBus ? `${sharedBus.busName} (${sharedBus.timeStr})` : ''}</span><br/>
          <span style="font-size:11px;opacity:0.75">${
            sharedRide.isSimulated ? 'Simulated GPS' : 'Browser Geolocation'
          }</span>
        </div>`
      )
      .addTo(layer);

    map.setView([sharedRide.lat, sharedRide.lng], 14, { animate: true });
  }, [sharedRide, schedules, userLocation]);

  const handleCenterOnHub = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (sharedRide.active && sharedRide.lat !== null && sharedRide.lng !== null) {
      map.setView([sharedRide.lat, sharedRide.lng], 14, { animate: true });
    } else {
      map.setView([HUB_COORDS.lat, HUB_COORDS.lng], 13, { animate: true });
    }
  };

  const schedulesByRoute = useMemo(() => {
    const grouped: Record<RouteId, BusScheduleItem[]> = {
      kottakkadavu: [],
      chemmad: [],
      university: [],
      feroke_mookkathukadavu: [],
      athani: [],
      kondotty_pallikkal: [],
      feroke_ramanattukara: [],
      kozhikode: [],
      parappanangadi: [],
      kadalundi: [],
    };
    for (const item of schedules) {
      grouped[item.routeId]?.push(item);
    }
    for (const key of Object.keys(grouped) as RouteId[]) {
      grouped[key].sort((a, b) => a.minutesFromMidnight - b.minutesFromMidnight);
    }
    return grouped;
  }, [schedules]);

  const quickStatusOptions: {
    status: BusStatusType;
    ml: string;
    en: string;
    icon: typeof CheckCircle2;
  }[] = [
    { status: 'on_time', ml: 'കൃത്യസമയം', en: 'On Time', icon: CheckCircle2 },
    { status: 'late_5', ml: '5 മിനിറ്റ് ലേറ്റ്', en: '5 Min Late', icon: Clock },
    { status: 'late_10', ml: '10+ മിനിറ്റ് ലേറ്റ്', en: '10+ Min Late', icon: AlertCircle },
    { status: 'passed', ml: 'ബസ് കടന്നുപോയി', en: 'Bus Passed', icon: Navigation },
    { status: 'cancelled', ml: 'റദ്ദാക്കി', en: 'Cancelled', icon: XCircle },
  ];

  const isSharingThisBus = Boolean(sharedRide.active && activeBus && sharedRide.busId === activeBus.id);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Map Column */}
        <section className="lg:col-span-2 rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] overflow-hidden shadow-[0_2px_12px_-4px_rgba(68,52,32,0.08)]">
          <div className="p-4 sm:px-6 sm:py-4 border-b border-[#EFE7DA] dark:border-[#1E2B22] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-brand text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100 truncate">
                ലൈവ് ബസ് മാപ്പ് · Live Bus Map
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400 truncate tabular-nums">
                {activeRoute.directionLabelMl} · {busesOnRoadCount} on road · {activeReportsCount}{' '}
                active reports
              </p>
            </div>
            <button
              type="button"
              onClick={handleCenterOnHub}
              aria-label="Center map"
              className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-[#F3ECE0] dark:bg-[#1B271F] hover:bg-[#EAE0CE] dark:hover:bg-[#233228] text-stone-700 dark:text-stone-200 flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Crosshair className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Center</span>
            </button>
          </div>

          <div
            ref={mapContainerRef}
            className="w-full h-[360px] sm:h-[440px] lg:h-[550px] bg-[#F5EFE4] dark:bg-[#0D1410]"
          />

          <div className="px-4 sm:px-6 py-3 border-t border-[#EFE7DA] dark:border-[#1E2B22] flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-zinc-400">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <MapPin className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400" aria-hidden="true" />
                OpenStreetMap Free Tiles
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeRoute.nameMl}</span>
            </div>
            {sharedRide.active && sharedRide.lat !== null && sharedRide.lng !== null && (
              <span className="font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                {sharedRide.lat.toFixed(4)}, {sharedRide.lng.toFixed(4)} (
                {sharedRide.isSimulated ? 'Simulated GPS' : 'Live GPS'})
              </span>
            )}
          </div>
        </section>

        {/* Controls & Crowdsourced Status Column */}
        <div className="space-y-4">
          {/* Select Bus & Share My Ride Card */}
          <section className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-4 sm:p-5 space-y-4 shadow-[0_2px_12px_-4px_rgba(68,52,32,0.08)]">
            <div>
              <label
                htmlFor="live-bus-select"
                className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
              >
                ബസ് തിരഞ്ഞെടുക്കുക · Select Bus to Track / Update
              </label>
              <select
                id="live-bus-select"
                value={activeBus?.id ?? ''}
                onChange={(e) => onSelectBusId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] dark:bg-[#0D1410] border border-[#E5DBC8] dark:border-[#233228] text-sm font-medium text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                {ROUTES.map((route) => (
                  <optgroup key={route.id} label={`${route.nameMl} (${route.nameEn})`}>
                    {schedulesByRoute[route.id].map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.busName} — {b.timeStr}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {activeBus && (() => {
              const adj = getAdjustedBusTiming(
                activeBus,
                ROUTE_MAP[activeBus.routeId],
                userLocation
              );
              const selectedLiveBus = freshLiveBusMap.get(activeBus.id);
              const showLiveBadge = isLiveBadgeVisible(selectedLiveBus, nowMs);
              const liveUpdated = selectedLiveBus
                ? formatLiveUpdatedAgo(selectedLiveBus.lastUpdatedMs, nowMs)
                : null;

              return (
                <div className="pt-3 border-t border-[#EFE7DA] dark:border-[#1E2B22] space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-bold text-stone-900 dark:text-stone-100">
                          {activeBus.busName}
                        </span>
                        {showLiveBadge && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"
                              aria-hidden="true"
                            />
                            LIVE
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-600 dark:text-zinc-400">
                        {ROUTE_MAP[activeBus.routeId].nameMl} ·{' '}
                        <span className="font-mono-num font-semibold">
                          {adj.adjustedTimeStr}
                        </span>
                        {adj.offsetMinutes > 0 && (
                          <span className="ml-1 text-amber-700 dark:text-amber-400">
                            ({adj.stopLabelMl} · +{adj.offsetMinutes}m)
                          </span>
                        )}
                      </div>
                      {liveUpdated && (
                        <div className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {liveUpdated.en} / {liveUpdated.ml}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Automatic On-Board Telemetry Readout */}
                  {activeRideTelemetry && activeRideTelemetry.bus.id === activeBus.id && (
                    <div className="rounded-2xl bg-[#FAF6EE] dark:bg-[#0D1410] border border-[#E5DBC8] dark:border-[#233228] p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span className="text-emerald-800 dark:text-emerald-300">
                          ഓട്ടോ ലൈവ് ട്രാക്കിംഗ് · Auto Telemetry
                        </span>
                        <span className={STATUS_META[activeRideTelemetry.derivedStatus].colorClass}>
                          {activeRideTelemetry.delayMinutes >= 4
                            ? `${activeRideTelemetry.delayMinutes} മിനിറ്റ് ലേറ്റ്`
                            : activeRideTelemetry.delayMinutes <= -4
                              ? `${Math.abs(activeRideTelemetry.delayMinutes)} മിനിറ്റ് നേരത്തെ`
                              : 'കൃത്യസമയം'}
                        </span>
                      </div>
                      <div className="text-stone-600 dark:text-zinc-400 tabular-nums">
                        അടുത്ത സ്റ്റോപ്പ് ({activeRideTelemetry.nextStopMl}):{' '}
                        {activeRideTelemetry.nextStopEtaMin > 0
                          ? `${activeRideTelemetry.nextStopEtaMin} മിനിറ്റ് (${activeRideTelemetry.nextStopTimeStr})`
                          : 'ലക്ഷ്യസ്ഥാനത്ത് എത്തി'}
                      </div>
                    </div>
                  )}

                  {liveSharingError && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                      {liveSharingError}
                    </div>
                  )}

                  {/* Share Live Location Toggle Button */}
                  <button
                    type="button"
                    onClick={() => onToggleShareRide(activeBus.id)}
                    aria-pressed={isSharingThisBus}
                    className={`w-full min-h-[48px] px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 active:scale-[0.98] shadow-xs ${
                      isSharingThisBus
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white'
                    }`}
                  >
                    {isSharingThisBus ? (
                      <>
                        <span
                          className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0"
                          aria-hidden="true"
                        />
                        <span>ഷെയറിംഗ് നിർത്തുക / Stop Sharing</span>
                      </>
                    ) : (
                      <>
                        <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>ഞാൻ ഈ ബസ്സിലുണ്ട് / Share Live Location</span>
                      </>
                    )}
                  </button>

                  <p className="text-xs text-stone-500 dark:text-zinc-400 leading-relaxed">
                    {isSharingThisBus
                      ? isWaitingForFix
                        ? 'GPS സിഗ്നൽ കാത്തിരിക്കുന്നു... · Acquiring live GPS fix...'
                        : 'നിങ്ങളുടെ തത്സമയ GPS ലൊക്കേഷൻ (8–10 സെക്കൻഡിൽ) അപ്‌ഡേറ്റ് ചെയ്യുന്നു · Broadcasting live GPS coordinates.'
                      : 'ഈ ബസിൽ യാത്ര ചെയ്യുന്നുണ്ടെങ്കിൽ ലൈവ് ലൊക്കേഷൻ പങ്കിടാം (Geolocation API).'}
                  </p>
                </div>
              );
            })()}
          </section>

          {/* Quick Status Update Panel */}
          {activeBus && (
            <section className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-4 sm:p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(68,52,32,0.08)]">
              <div>
                <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  വേഗത്തിലുള്ള അപ്ഡേറ്റ് · Quick Status Update
                </h2>
                <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                  മറ്റു യാത്രക്കാരെ സഹായിക്കാൻ ബസിന്റെ നിലവിലെ അവസ്ഥ അറിയിക്കുക
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {quickStatusOptions.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.status}
                      type="button"
                      onClick={() => onSubmitStatus(activeBus, opt.status)}
                      className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] dark:bg-[#0D1410] hover:bg-[#F3ECE0] dark:hover:bg-[#1B271F] border border-[#E5DBC8] dark:border-[#233228] text-left flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 active:scale-[0.99]"
                    >
                      <span className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-200">
                        <Icon className="w-4 h-4 text-emerald-800 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>{opt.ml}</span>
                      </span>
                      <span className="text-xs text-stone-500 dark:text-zinc-400 shrink-0">
                        {opt.en}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Recent Crowd Updates */}
          <section className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-4 sm:p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(68,52,32,0.08)]">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              യാത്രക്കാരുടെ അപ്ഡേറ്റുകൾ · Recent Updates
            </h2>
            {reports.length > 0 ? (
              <ul className="divide-y divide-[#EFE7DA] dark:divide-[#1E2B22]">
                {reports.slice(0, 6).map((rep) => {
                  const meta = STATUS_META[rep.status];
                  const route = ROUTE_MAP[rep.routeId];
                  return (
                    <li key={rep.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {rep.busName}
                        </span>
                        <span className={`text-xs font-semibold shrink-0 ${meta.colorClass}`}>
                          {meta.ml}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 dark:text-zinc-400">
                        {route?.shortMl ?? rep.routeId} · {formatTimeAgo(rep.timestamp, nowMs)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                ഇതുവരെ അപ്ഡേറ്റുകളില്ല · No live passenger updates yet. Tap any status button above
                to report.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
