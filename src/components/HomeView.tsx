import {
  ArrowRight,
  BusFront,
  Clock,
  Compass,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Radio,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROUTE_MAP, ROUTES } from '../data/busSchedules';
import {
  formatLiveUpdatedAgo,
  isLiveBadgeVisible,
  isLiveBusFresh,
} from '../services/liveBusTracking';
import {
  AdminBusStopItem,
  AutoRideTelemetry,
  BusScheduleItem,
  CrowdsourcedReport,
  LiveBusRecord,
  RouteId,
  SharedRideState,
  UserLocationState,
} from '../types/bus';
import { getAdjustedBusTiming } from '../utils/location';
import {
  formatClockNow,
  formatCountdownText,
  formatTimeAgo,
  getActiveReportsCount,
  getBusesOnRoadCount,
  getMinutesFromDate,
  STATUS_META,
} from '../utils/time';
import { ActiveRideTrackerCard } from './ActiveRideTrackerCard';
import { BusCard } from './BusCard';
import { BusStopFinderCard } from './BusStopFinderCard';
import { LocationBar } from './LocationBar';

interface HomeViewProps {
  schedules: BusScheduleItem[];
  adminBusStops: AdminBusStopItem[];
  reports: CrowdsourcedReport[];
  liveBusesMap: Map<string, LiveBusRecord>;
  sharedRide: SharedRideState;
  activeRideTelemetry: AutoRideTelemetry | null;
  onStartSharingBus: (busId: string) => void;
  onToggleShareLive: (bus: BusScheduleItem) => void;
  isWaitingForFix?: boolean;
  liveSharingError?: string | null;
  liveErrorBusId?: string | null;
  onStopSharing: () => void;
  onDismissAutoRide: () => void;
  userLocation: UserLocationState;
  onDetectGps: () => void;
  onSelectStop: (stopId: string) => void;
  now: Date;
  onTrackBus: (bus: BusScheduleItem) => void;
  onGoToRoutes: (routeId?: RouteId | 'all') => void;
  onGoToMap: () => void;
  onOpenShareTip: () => void;
}

export function HomeView({
  schedules,
  adminBusStops,
  reports,
  liveBusesMap,
  sharedRide,
  activeRideTelemetry,
  onStartSharingBus,
  onToggleShareLive,
  isWaitingForFix = false,
  liveSharingError = null,
  liveErrorBusId = null,
  onStopSharing,
  onDismissAutoRide,
  userLocation,
  onDetectGps,
  onSelectStop,
  now,
  onTrackBus,
  onGoToRoutes,
  onGoToMap,
  onOpenShareTip,
}: HomeViewProps) {
  const [selectedRoute, setSelectedRoute] = useState<RouteId | 'all'>('all');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const nowMs = now.getTime();
  const currentMinutes = getMinutesFromDate(now);
  const secondsRemaining = 60 - now.getSeconds();
  const isCustomLocation = userLocation.mode !== 'hub' && !userLocation.isOutsideArea;

  const latestReportByBus = useMemo(() => {
    const map = new Map<string, CrowdsourcedReport>();
    const cutoff = nowMs - 90 * 60 * 1000;
    for (const r of reports) {
      if (r.timestamp >= cutoff) {
        const existing = map.get(r.busId);
        if (!existing || r.timestamp > existing.timestamp) {
          map.set(r.busId, r);
        }
      }
    }
    return map;
  }, [reports, nowMs]);

  const filteredSchedules = useMemo(() => {
    if (selectedRoute === 'all') return schedules;
    return schedules.filter((b) => b.routeId === selectedRoute);
  }, [schedules, selectedRoute]);

  const adjustedSchedules = useMemo(() => {
    return filteredSchedules.map((bus) => ({
      bus,
      adjusted: getAdjustedBusTiming(bus, ROUTE_MAP[bus.routeId], userLocation),
    }));
  }, [filteredSchedules, userLocation]);

  const upcomingWithin60 = useMemo(() => {
    return adjustedSchedules
      .map(({ bus, adjusted }) => {
        const diff = adjusted.adjustedMinutes - currentMinutes;
        return { bus, adjusted, diff };
      })
      .filter(({ diff }) => diff >= 0 && diff <= 60)
      .sort((a, b) => a.diff - b.diff);
  }, [adjustedSchedules, currentMinutes]);

  const laterOrTomorrowBuses = useMemo(() => {
    const sorted = [...adjustedSchedules].sort(
      (a, b) => a.adjusted.adjustedMinutes - b.adjusted.adjustedMinutes
    );
    const laterToday = sorted
      .filter(({ adjusted }) => adjusted.adjustedMinutes > currentMinutes + 60)
      .map(({ bus, adjusted }) => ({
        bus,
        adjusted,
        diff: adjusted.adjustedMinutes - currentMinutes,
        isTomorrow: false,
      }));

    if (laterToday.length >= 6) return laterToday.slice(0, 6);

    const tomorrowMorning = sorted
      .slice(0, 6 - laterToday.length)
      .map(({ bus, adjusted }) => ({
        bus,
        adjusted,
        diff: 1440 - currentMinutes + adjusted.adjustedMinutes,
        isTomorrow: true,
      }));

    return [...laterToday, ...tomorrowMorning];
  }, [adjustedSchedules, currentMinutes]);

  const totalAllRoutes60 = useMemo(() => {
    return schedules.filter((b) => {
      const adj = getAdjustedBusTiming(b, ROUTE_MAP[b.routeId], userLocation);
      const diff = adj.adjustedMinutes - currentMinutes;
      return diff >= 0 && diff <= 60;
    }).length;
  }, [schedules, currentMinutes, userLocation]);

  const busesOnRoadCount = useMemo(
    () =>
      getBusesOnRoadCount(
        filteredSchedules,
        ROUTE_MAP,
        currentMinutes,
        sharedRide.active ? sharedRide.busId : null
      ),
    [filteredSchedules, currentMinutes, sharedRide.active, sharedRide.busId]
  );

  const activeReportsCount = useMemo(
    () => getActiveReportsCount(reports, nowMs),
    [reports, nowMs]
  );

  const spotlightBus = upcomingWithin60.length > 0 ? upcomingWithin60[0] : null;
  const remainingWithin60 = upcomingWithin60.length > 1 ? upcomingWithin60.slice(1) : [];

  return (
    <div className="space-y-6">
      {/* Scenic Editorial Hero Banner */}
      <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0F291E] via-[#133827] to-[#2B2412] border border-[#E5DBC8] dark:border-[#233228] shadow-lg shadow-[#3E2F1B]/10 dark:shadow-black/40">
        {!heroImgFailed && (
          <img
            src="/src/assets/images/kerala_coastal_bus_hero_1797506946837.jpg"
            alt="Vallikkunnu coastal palm-lined road with a local bus at golden hour"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#091710]/92 via-[#10241A]/75 to-[#1F2C1B]/35"
          aria-hidden="true"
        />

        <div className="relative z-10 p-5 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs sm:text-sm font-semibold text-amber-300 tracking-wide">
              വള്ളിക്കുന്ന് പഞ്ചായത്ത് ബസ് സമയം · Vallikkunnu Panchayat
            </p>
            <h1 className="font-brand text-2xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
              അടുത്ത ബസുകൾ · Next Buses
            </h1>
            <p className="text-sm sm:text-base text-stone-100/90 leading-relaxed">
              അടുത്ത 60 മിനിറ്റിനുള്ളിൽ പുറപ്പെടുന്ന ബസുകളും ലൈവ് യാത്രാ വിവരങ്ങളും
            </p>
          </div>

          <div className="flex items-center gap-5 sm:gap-6 px-4 py-3 rounded-2xl bg-[#0B1710]/60 backdrop-blur-md border border-amber-200/20 shrink-0 self-start md:self-auto">
            <div>
              <div className="text-[11px] font-medium text-amber-100/80">
                ഇപ്പോഴത്തെ സമയം · Now
              </div>
              <div className="font-mono-num text-lg sm:text-2xl font-bold text-white">
                {formatClockNow(now)}
              </div>
            </div>
            <div className="h-9 w-px bg-amber-200/20" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-medium text-amber-100/80">
                അടുത്ത 60 മിനിറ്റ് · Next 60m
              </div>
              <div className="font-mono-num text-lg sm:text-2xl font-bold text-amber-300">
                {totalAllRoutes60} <span className="text-sm font-medium text-white">ബസ്</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Location-Based Time Adjustment Bar */}
      <LocationBar
        userLocation={userLocation}
        onDetectGps={onDetectGps}
        onSelectStop={onSelectStop}
      />

      {/* From / To Bus Stop Finder */}
      <BusStopFinderCard
        schedules={schedules}
        adminBusStops={adminBusStops}
        latestReportByBus={latestReportByBus}
        liveBusesMap={liveBusesMap}
        sharedRide={sharedRide}
        isWaitingForFix={isWaitingForFix}
        liveSharingError={liveSharingError}
        liveErrorBusId={liveErrorBusId}
        userLocation={userLocation}
        isCustomLocation={isCustomLocation}
        nowMs={nowMs}
        currentMinutes={currentMinutes}
        secondsRemaining={secondsRemaining}
        onTrackBus={onTrackBus}
        onToggleShareLive={onToggleShareLive}
      />

      {/* Automatic / Live On-Board Bus Time & Status Tracker */}
      {activeRideTelemetry && (
        <ActiveRideTrackerCard
          telemetry={activeRideTelemetry}
          isSharingLive={sharedRide.active && sharedRide.busId === activeRideTelemetry.bus.id}
          onStartSharing={() => onStartSharingBus(activeRideTelemetry.bus.id)}
          onStopSharing={onStopSharing}
          onDismissAuto={onDismissAutoRide}
          onOpenMap={onGoToMap}
        />
      )}

      {/* Live Summary Stats Badge / Bar: Active Crowdsourced Reports & Buses on Road */}
      <section aria-label="Live transit summary">
        <button
          type="button"
          onClick={onGoToMap}
          className="w-full min-h-[56px] rounded-2xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] hover:border-emerald-700/50 dark:hover:border-emerald-500/50 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-left transition-colors shadow-[0_2px_10px_-4px_rgba(68,52,32,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 group"
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <BusFront className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <div className="text-xs text-stone-500 dark:text-zinc-400">
                  ഓടിക്കൊണ്ടിരിക്കുന്ന ബസുകൾ · On the Road
                </div>
                <div className="font-mono-num text-sm sm:text-base font-bold text-stone-900 dark:text-zinc-100">
                  {busesOnRoadCount}{' '}
                  <span className="font-sans text-xs font-medium text-stone-600 dark:text-zinc-400">
                    ബസുകൾ · {busesOnRoadCount === 1 ? 'bus active' : 'buses active'}
                  </span>
                </div>
              </div>
            </div>

            <div className="hidden sm:block h-8 w-px bg-[#E5DBC8] dark:bg-[#233228]" aria-hidden="true" />

            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <div className="text-xs text-stone-500 dark:text-zinc-400">
                  ലൈവ് റിപ്പോർട്ടുകൾ · Active Reports
                </div>
                <div className="font-mono-num text-sm sm:text-base font-bold text-stone-900 dark:text-zinc-100">
                  {activeReportsCount}{' '}
                  <span className="font-sans text-xs font-medium text-stone-600 dark:text-zinc-400">
                    അപ്ഡേറ്റുകൾ · {activeReportsCount === 1 ? 'report (90m)' : 'reports (90m)'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1 whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
            <span>ലൈവ് മാപ്പ് · View Map</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </button>
      </section>

      {/* Route Quick Filter Strip */}
      <section
        aria-label="Route quick filters"
        className="rounded-2xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-2.5 sm:p-3 flex items-center gap-2 overflow-x-auto no-scrollbar shadow-[0_2px_10px_-4px_rgba(68,52,32,0.08)]"
      >
        <button
          type="button"
          onClick={() => setSelectedRoute('all')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
            selectedRoute === 'all'
              ? 'bg-emerald-800 text-white dark:bg-emerald-700 shadow-xs'
              : 'bg-[#F3ECE0] dark:bg-[#1B271F] text-stone-700 dark:text-stone-300 hover:bg-[#EAE0CE] dark:hover:bg-[#233228]'
          }`}
        >
          എല്ലാ റൂട്ടുകളും · All
        </button>
        {ROUTES.map((route) => {
          const active = selectedRoute === route.id;
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => setSelectedRoute(route.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                active
                  ? 'bg-emerald-800 text-white dark:bg-emerald-700 font-semibold shadow-xs'
                  : 'bg-[#F3ECE0] dark:bg-[#1B271F] text-stone-700 dark:text-stone-300 hover:bg-[#EAE0CE] dark:hover:bg-[#233228]'
              }`}
            >
              {route.shortMl}
            </button>
          );
        })}
      </section>

      {/* Upcoming Buses in Next 60 Minutes */}
      <section aria-labelledby="upcoming-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="upcoming-heading"
            className="text-lg sm:text-xl font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-2"
          >
            <Clock className="w-5 h-5 text-emerald-800 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>അടുത്ത 60 മിനിറ്റിലെ ബസുകൾ · Next 60 Min</span>
          </h2>
          <button
            type="button"
            onClick={() => onGoToRoutes(selectedRoute)}
            className="min-h-[44px] px-2 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-300 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-lg"
          >
            <span>മുഴുവൻ സമയവും · Full Schedule</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {spotlightBus ? (
          <div className="space-y-4">
            {/* Next Departure Spotlight Card */}
            {(() => {
              const { bus, adjusted, diff } = spotlightBus;
              const route = ROUTE_MAP[bus.routeId];
              const countdown = formatCountdownText(diff, secondsRemaining);
              const report = latestReportByBus.get(bus.id);
              const statusInfo = report ? STATUS_META[report.status] : null;
              const isShared = sharedRide.active && sharedRide.busId === bus.id;
              const liveBus = liveBusesMap.get(bus.id);
              const showLiveBadge = isLiveBadgeVisible(liveBus, nowMs);
              const hasFreshLive = isLiveBusFresh(liveBus, nowMs);
              const liveUpdated =
                hasFreshLive && liveBus ? formatLiveUpdatedAgo(liveBus.lastUpdatedMs, nowMs) : null;

              return (
                <div className="bus-card-enter bus-card-delay-0">
                  <article className="rounded-3xl bg-gradient-to-br from-[#0F3D2E] via-[#134E3A] to-[#263B22] dark:from-[#102E22] dark:via-[#132219] dark:to-[#181A12] border border-emerald-700/50 dark:border-emerald-800/60 p-5 sm:p-6 text-white shadow-md shadow-[#163325]/20 transition-all duration-200 ease-out hover:scale-[1.01] hover:shadow-xl hover:shadow-[#163325]/30 motion-reduce:hover:scale-100">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="space-y-3 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-amber-300">
                          ഉടൻ പുറപ്പെടുന്ന ബസ് · Next Departure
                          {adjusted.offsetMinutes > 0 && ` (${adjusted.stopLabelMl})`}
                        </span>
                        {showLiveBadge && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-wider">
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"
                              aria-hidden="true"
                            />
                            LIVE
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                          {bus.busName}
                        </h3>
                        <span className="font-mono-num text-xl sm:text-2xl font-semibold text-amber-300">
                          {adjusted.adjustedTimeStr}
                        </span>
                        {bus.endTimeStr && (
                          <span className="font-mono-num text-xs sm:text-sm font-medium text-emerald-100/90">
                            → എത്തുന്നത് {bus.endTimeStr}
                          </span>
                        )}
                      </div>

                      {/* Route Corridor Visual Line */}
                      <div className="flex items-center gap-2.5 text-sm text-stone-100">
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-100 shrink-0">
                          <MapPin className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                          {adjusted.offsetMinutes > 0
                            ? adjusted.stopLabelMl
                            : bus.startPlace || 'പ്രധാന സ്റ്റോപ്പ്'}
                        </span>
                        <span
                          className="h-px flex-1 max-w-[100px] bg-amber-300/45"
                          aria-hidden="true"
                        />
                        <span className="font-bold text-white truncate">
                          {bus.endPlace ? bus.endPlace : `${route.nameMl} · ${route.nameEn}`}
                        </span>
                      </div>

                      {(adjusted.offsetMinutes > 0 || bus.note || statusInfo || isShared || liveUpdated) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-100/90">
                          {adjusted.offsetMinutes > 0 && (
                            <span>
                              {bus.startPlace || 'പ്രധാന സ്റ്റോപ്പ്'}: {bus.timeStr} (+
                              {adjusted.offsetMinutes} മിനിറ്റ്)
                            </span>
                          )}
                          {bus.note && <span className="text-amber-300 font-medium">{bus.note}</span>}
                          {liveUpdated && (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-200">
                              <MapPin className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                              {liveUpdated.en} / {liveUpdated.ml}
                            </span>
                          )}
                          {statusInfo && report && (
                            <span>
                              {statusInfo.ml} ({statusInfo.en}) · {formatTimeAgo(report.timestamp, nowMs)}
                            </span>
                          )}
                          {isShared && (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                              <span
                                className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"
                                aria-hidden="true"
                              />
                              {isWaitingForFix
                                ? 'GPS സിഗ്നൽ കാത്തിരിക്കുന്നു... · Acquiring GPS...'
                                : 'ലൈവ് ലൊക്കേഷൻ പങ്കിടുന്നു · Sharing Live Location'}
                            </span>
                          )}
                        </div>
                      )}

                      {liveErrorBusId === bus.id && liveSharingError && (
                        <div className="rounded-xl bg-rose-950/70 border border-rose-400/40 px-3 py-2 text-xs text-rose-100">
                          {liveSharingError}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-white/15">
                      <div className="sm:text-left lg:text-right">
                        <div className="text-lg sm:text-2xl font-bold text-amber-300 tabular-nums">
                          {countdown.ml}
                        </div>
                        <div className="text-xs text-emerald-100/80 tabular-nums">{countdown.en}</div>
                      </div>

                      <div className="flex flex-col sm:flex-row lg:flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleShareLive(bus)}
                          aria-pressed={isShared}
                          className={`min-h-[46px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-sm active:scale-[0.98] ${
                            isShared
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-stone-950'
                          }`}
                        >
                          {isShared ? (
                            <>
                              <span
                                className="w-2 h-2 rounded-full bg-white animate-pulse"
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

                        <button
                          type="button"
                          onClick={() => onTrackBus(bus)}
                          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FAF6EE] text-[#0F3D2E] hover:bg-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-sm active:scale-[0.98]"
                        >
                          <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>മാപ്പിൽ കാണുക / View on Map</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  </article>
                </div>
              );
            })()}

            {/* Remaining Upcoming Buses within 60 Minutes */}
            {remainingWithin60.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {remainingWithin60.map(({ bus, adjusted, diff }, idx) => (
                  <BusCard
                    key={bus.id}
                    bus={bus}
                    adjustedTiming={adjusted}
                    isCustomLocation={isCustomLocation}
                    countdown={formatCountdownText(diff, secondsRemaining)}
                    latestReport={latestReportByBus.get(bus.id)}
                    liveBus={liveBusesMap.get(bus.id)}
                    nowMs={nowMs}
                    onTrackBus={onTrackBus}
                    onToggleShareLive={onToggleShareLive}
                    isActivelyShared={sharedRide.active && sharedRide.busId === bus.id}
                    isWaitingForFix={isWaitingForFix && sharedRide.busId === bus.id}
                    sharingErrorMsg={liveErrorBusId === bus.id ? liveSharingError : null}
                    animationIndex={idx}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-6 sm:p-8 text-center space-y-2.5 shadow-[0_2px_10px_-4px_rgba(68,52,32,0.08)]">
            <div className="w-12 h-12 rounded-2xl bg-[#F3ECE0] dark:bg-[#1B271F] flex items-center justify-center mx-auto">
              <Compass
                className="w-6 h-6 text-emerald-800 dark:text-emerald-400"
                aria-hidden="true"
              />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-100">
              അടുത്ത 60 മിനിറ്റിനുള്ളിൽ ബസുകളൊന്നുമില്ല
            </h3>
            <p className="text-sm text-stone-600 dark:text-zinc-400 max-w-md mx-auto">
              No scheduled departures in the next 60 minutes for this selection. See upcoming
              departures below or browse all 10 routes.
            </p>
          </div>
        )}
      </section>

      {/* Later Today / Tomorrow Morning Preview */}
      {laterOrTomorrowBuses.length > 0 && (
        <section aria-labelledby="later-heading" className="space-y-4">
          <h2
            id="later-heading"
            className="text-base sm:text-lg font-bold text-stone-800 dark:text-zinc-200"
          >
            {upcomingWithin60.length === 0
              ? 'വരാനിരിക്കുന്ന അടുത്ത ബസുകൾ · Next Available Departures'
              : 'തുടർന്ന് വരുന്ന ബസുകൾ · Coming Up Later'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {laterOrTomorrowBuses.map(({ bus, adjusted, diff, isTomorrow }, idx) => {
              const hours = Math.floor(diff / 60);
              const mins = diff % 60;
              const countdown = isTomorrow
                ? {
                    ml: `നാളെ · ${hours}മ ${mins}മി`,
                    en: `Tomorrow · in ${hours}h ${mins}m`,
                    isImminent: false,
                  }
                : {
                    ml: `${hours} മണിക്കൂർ ${mins} മിനിറ്റിനുള്ളിൽ`,
                    en: `in ${hours}h ${mins}m`,
                    isImminent: false,
                  };
              return (
                <BusCard
                  key={bus.id}
                  bus={bus}
                  adjustedTiming={adjusted}
                  isCustomLocation={isCustomLocation}
                  countdown={countdown}
                  latestReport={latestReportByBus.get(bus.id)}
                  liveBus={liveBusesMap.get(bus.id)}
                  nowMs={nowMs}
                  onTrackBus={onTrackBus}
                  onToggleShareLive={onToggleShareLive}
                  isActivelyShared={sharedRide.active && sharedRide.busId === bus.id}
                  isWaitingForFix={isWaitingForFix && sharedRide.busId === bus.id}
                  sharingErrorMsg={liveErrorBusId === bus.id ? liveSharingError : null}
                  animationIndex={idx}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Share Bus Info / Timing Updates via WhatsApp */}
      <section aria-label="Share bus information via WhatsApp">
        <div className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_2px_10px_-4px_rgba(68,52,32,0.08)]">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-sm sm:text-base font-bold text-stone-900 dark:text-zinc-100">
                ബസ് വിവരങ്ങൾ WhatsApp വഴി അയയ്ക്കുക · Share Bus Info on WhatsApp
              </h2>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400">
                ഇന്ന് റൂട്ടിലുള്ള പുതിയ ബസ് സമയമോ സമയമാറ്റങ്ങളോ WhatsApp വഴി നേരിട്ട് പങ്കിടാം.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenShareTip}
            className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>WhatsApp വഴി അയയ്ക്കുക · WhatsApp</span>
          </button>
        </div>
      </section>
    </div>
  );
}
