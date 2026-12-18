import {
  ArrowRight,
  BusFront,
  MessageSquarePlus,
  Radio,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROUTE_MAP } from '../data/busSchedules';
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
  getActiveReportsCount,
  getBusesOnRoadCount,
  getMinutesFromDate,
} from '../utils/time';
import { ActiveRideTrackerCard } from './ActiveRideTrackerCard';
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
  onGoToMap,
  onOpenShareTip,
}: HomeViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [isFinderSearchActive, setIsFinderSearchActive] = useState(false);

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
        onSearchActiveChange={setIsFinderSearchActive}
      />

      {!isFinderSearchActive && (
        <>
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
        </>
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
