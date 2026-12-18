import { Clock, MessageSquarePlus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROUTE_MAP, ROUTES } from '../data/busSchedules';
import {
  BusScheduleItem,
  CrowdsourcedReport,
  LiveBusRecord,
  RouteId,
  SharedRideState,
  UserLocationState,
} from '../types/bus';
import { getAdjustedBusTiming } from '../utils/location';
import { formatCountdownText, getMinutesFromDate } from '../utils/time';
import { BusCard } from './BusCard';
import { LocationBar } from './LocationBar';

interface RoutesViewProps {
  schedules: BusScheduleItem[];
  reports: CrowdsourcedReport[];
  liveBusesMap: Map<string, LiveBusRecord>;
  sharedRide: SharedRideState;
  onToggleShareLive: (bus: BusScheduleItem) => void;
  isWaitingForFix?: boolean;
  liveSharingError?: string | null;
  liveErrorBusId?: string | null;
  userLocation: UserLocationState;
  onDetectGps: () => void;
  onSelectStop: (stopId: string) => void;
  now: Date;
  selectedRoute: RouteId | 'all';
  onSelectRoute: (route: RouteId | 'all') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onTrackBus: (bus: BusScheduleItem) => void;
  onOpenShareTip: () => void;
}

export function RoutesView({
  schedules,
  reports,
  liveBusesMap,
  sharedRide,
  onToggleShareLive,
  isWaitingForFix = false,
  liveSharingError = null,
  liveErrorBusId = null,
  userLocation,
  onDetectGps,
  onSelectStop,
  now,
  selectedRoute,
  onSelectRoute,
  searchQuery,
  onSearchChange,
  onTrackBus,
  onOpenShareTip,
}: RoutesViewProps) {
  const [onlyUpcoming, setOnlyUpcoming] = useState(false);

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

  const filteredBuses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schedules
      .map((bus) => ({
        bus,
        adjusted: getAdjustedBusTiming(bus, ROUTE_MAP[bus.routeId], userLocation),
      }))
      .filter(({ bus, adjusted }) => {
        if (selectedRoute !== 'all' && bus.routeId !== selectedRoute) return false;
        if (onlyUpcoming && adjusted.adjustedMinutes < currentMinutes) return false;
        if (!q) return true;
        const route = ROUTE_MAP[bus.routeId];
        return (
          bus.busName.toLowerCase().includes(q) ||
          (bus.busNameEn && bus.busNameEn.toLowerCase().includes(q)) ||
          (bus.startPlace && bus.startPlace.toLowerCase().includes(q)) ||
          (bus.endPlace && bus.endPlace.toLowerCase().includes(q)) ||
          route.nameMl.toLowerCase().includes(q) ||
          route.nameEn.toLowerCase().includes(q) ||
          bus.timeStr.toLowerCase().includes(q) ||
          adjusted.adjustedTimeStr.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.adjusted.adjustedMinutes - b.adjusted.adjustedMinutes);
  }, [schedules, selectedRoute, searchQuery, onlyUpcoming, currentMinutes, userLocation]);

  const selectedRouteInfo = selectedRoute === 'all' ? null : ROUTE_MAP[selectedRoute];

  return (
    <div className="space-y-5">
      {/* Location-Based Time Adjustment Bar */}
      <LocationBar
        userLocation={userLocation}
        onDetectGps={onDetectGps}
        onSelectStop={onSelectStop}
      />

      {/* Search & Route Dropdown Header */}
      <section className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-4 sm:p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(68,52,32,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="font-brand text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
              ബസ് സമയവിവരപ്പട്ടിക · Bus Routes &amp; Timings
            </h1>
            <p className="text-sm text-stone-600 dark:text-zinc-400">
              {selectedRouteInfo
                ? `${selectedRouteInfo.directionLabelMl} · ${selectedRouteInfo.nameEn}`
                : 'വള്ളിക്കുന്ന് പഞ്ചായത്തിലെ 10 റൂട്ടുകൾ · All 10 local routes'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setOnlyUpcoming((v) => !v)}
              aria-pressed={onlyUpcoming}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                onlyUpcoming
                  ? 'bg-emerald-800 border-emerald-800 text-white dark:bg-emerald-700 dark:border-emerald-700'
                  : 'bg-[#FAF6EE] dark:bg-[#0D1410] border-[#E5DBC8] dark:border-[#233228] text-stone-700 dark:text-stone-300 hover:bg-[#F3ECE0] dark:hover:bg-[#1B271F]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>വരാനിരിക്കുന്നവ · Upcoming Only</span>
            </button>
            <span className="text-xs sm:text-sm font-semibold text-stone-600 dark:text-zinc-400 tabular-nums">
              {filteredBuses.length} ബസുകൾ
            </span>
          </div>
        </div>

        {/* Search + Dropdown Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2 relative">
            <Search
              className="w-4 h-4 text-stone-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ബസ് തിരയുക (SMART, ബിസ്മില്ല, കോണ്ടസ) · Search bus name..."
              aria-label="Search by bus name or route"
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl bg-[#FAF6EE] dark:bg-[#0D1410] border border-[#E5DBC8] dark:border-[#233228] text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div>
            <select
              value={selectedRoute}
              onChange={(e) => onSelectRoute(e.target.value as RouteId | 'all')}
              aria-label="Filter by route dropdown"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] dark:bg-[#0D1410] border border-[#E5DBC8] dark:border-[#233228] text-sm font-medium text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              <option value="all">എല്ലാ റൂട്ടുകളും · All 10 Routes</option>
              {ROUTES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nameMl} ({r.nameEn})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Route Filter Pills (Interactive Buttons) */}
        <div
          className="flex items-center gap-2 overflow-x-auto md:flex-wrap no-scrollbar pt-1"
          role="group"
          aria-label="Route filter buttons"
        >
          <button
            type="button"
            onClick={() => onSelectRoute('all')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
              selectedRoute === 'all'
                ? 'bg-emerald-800 text-white dark:bg-emerald-700 shadow-xs'
                : 'bg-[#F3ECE0] dark:bg-[#1B271F] text-stone-700 dark:text-stone-300 hover:bg-[#EAE0CE] dark:hover:bg-[#233228]'
            }`}
          >
            എല്ലാം · All ({schedules.length})
          </button>
          {ROUTES.map((route) => {
            const active = selectedRoute === route.id;
            const count = schedules.filter((b) => b.routeId === route.id).length;
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => onSelectRoute(route.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                  active
                    ? 'bg-emerald-800 text-white dark:bg-emerald-700 font-semibold shadow-xs'
                    : 'bg-[#F3ECE0] dark:bg-[#1B271F] text-stone-700 dark:text-stone-300 hover:bg-[#EAE0CE] dark:hover:bg-[#233228]'
                }`}
              >
                {route.nameMl} <span className="opacity-75 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Results Grid */}
      {filteredBuses.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBuses.map(({ bus, adjusted }, idx) => {
            const diff = adjusted.adjustedMinutes - currentMinutes;
            const isUpcomingSoon = diff >= 0 && diff <= 60;
            const isPassedToday = diff < 0;
            return (
              <BusCard
                key={bus.id}
                bus={bus}
                adjustedTiming={adjusted}
                isCustomLocation={isCustomLocation}
                countdown={isUpcomingSoon ? formatCountdownText(diff, secondsRemaining) : null}
                isPassedToday={isPassedToday}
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
      ) : (
        <div className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-8 text-center space-y-2.5">
          <p className="text-base font-bold text-stone-900 dark:text-stone-100">
            ബസുകളൊന്നും കണ്ടെത്തിയില്ല · No matching buses
          </p>
          <p className="text-sm text-stone-600 dark:text-zinc-400">
            Try clearing the search query, disabling &ldquo;Upcoming Only&rdquo;, or selecting
            &ldquo;All Routes&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onSelectRoute('all');
              setOnlyUpcoming(false);
            }}
            className="mt-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 transition-colors"
          >
            ഫിൽട്ടറുകൾ നീക്കുക · Reset Filters
          </button>
        </div>
      )}

      {/* Share Route Timing / Bus Info via WhatsApp */}
      <section aria-label="Share timing update via WhatsApp">
        <div className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-[0_2px_10px_-4px_rgba(68,52,32,0.08)]">
          <div className="space-y-0.5">
            <h2 className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
              ബസ് സമയത്തിൽ മാറ്റമുണ്ടോ? · Missing or Changed Bus Timing?
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400">
              ഈ റൂട്ടിലെ പുതിയ ബസുകളെക്കുറിച്ചും സമയത്തെക്കുറിച്ചും WhatsApp വഴി അറിയിക്കാം.
            </p>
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
