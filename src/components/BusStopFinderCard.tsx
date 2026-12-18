import { ArrowUpDown, BusFront, Check, ChevronDown, Search, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ROUTE_MAP } from '../data/busSchedules';
import {
  AdminBusStopItem,
  BusScheduleItem,
  CrowdsourcedReport,
  LiveBusRecord,
  RouteInfo,
  SharedRideState,
  UserLocationState,
} from '../types/bus';
import { getAdjustedBusTiming, LOCAL_STOPS } from '../utils/location';
import { formatCountdownText } from '../utils/time';
import { BusCard } from './BusCard';

interface StopOption {
  id: string;
  labelMl: string;
  labelEn: string;
  aliases: string[];
  lat?: number;
  lng?: number;
}

interface BusStopFinderCardProps {
  schedules: BusScheduleItem[];
  adminBusStops: AdminBusStopItem[];
  latestReportByBus: Map<string, CrowdsourcedReport>;
  liveBusesMap: Map<string, LiveBusRecord>;
  sharedRide: SharedRideState;
  isWaitingForFix?: boolean;
  liveSharingError?: string | null;
  liveErrorBusId?: string | null;
  userLocation: UserLocationState;
  isCustomLocation: boolean;
  nowMs: number;
  currentMinutes: number;
  secondsRemaining: number;
  onTrackBus: (bus: BusScheduleItem) => void;
  onToggleShareLive: (bus: BusScheduleItem) => void;
  onSearchActiveChange?: (isActive: boolean) => void;
}

function normalizeStopText(value: string): string {
  return value.trim().toLowerCase();
}

function textMatchesQuery(candidate: string, query: string): boolean {
  const clean = candidate.trim().toLowerCase();
  return clean.length > 0 && (clean.includes(query) || query.includes(clean));
}

function routeMatchesQueries(route: RouteInfo, bus: BusScheduleItem, queries: string[]): boolean {
  const cleanQueries = queries.map(normalizeStopText).filter(Boolean);
  if (cleanQueries.length === 0) return true;

  const hasCustomStart = Boolean(bus.startPlace?.trim());
  const hasCustomEnd = Boolean(bus.endPlace?.trim());

  const candidates: string[] = [];
  if (hasCustomStart && bus.startPlace) {
    candidates.push(bus.startPlace);
  }
  if (hasCustomEnd && bus.endPlace) {
    candidates.push(bus.endPlace);
  } else {
    candidates.push(route.nameMl, route.nameEn, route.shortMl);
  }

  const startIndex = hasCustomStart ? 1 : 0;
  const endIndex = hasCustomEnd ? Math.max(startIndex, route.waypoints.length - 1) : route.waypoints.length;
  for (let i = startIndex; i < endIndex; i++) {
    const wp = route.waypoints[i];
    if (wp.labelMl) candidates.push(wp.labelMl);
    if (wp.labelEn) candidates.push(wp.labelEn);
  }

  return cleanQueries.some((q) => candidates.some((c) => textMatchesQuery(c, q)));
}

function findStopWaypointIndex(route: RouteInfo, bus: BusScheduleItem, queries: string[]): number {
  const cleanQueries = queries.map(normalizeStopText).filter(Boolean);
  if (cleanQueries.length === 0) return -1;

  const hasCustomStart = Boolean(bus.startPlace?.trim());
  const hasCustomEnd = Boolean(bus.endPlace?.trim());

  for (const q of cleanQueries) {
    if (hasCustomStart && bus.startPlace && textMatchesQuery(bus.startPlace, q)) {
      return 0;
    }

    if (hasCustomEnd && bus.endPlace && textMatchesQuery(bus.endPlace, q)) {
      return route.waypoints.length;
    }

    const startIndex = hasCustomStart ? 1 : 0;
    const endIndex = hasCustomEnd ? Math.max(startIndex, route.waypoints.length - 1) : route.waypoints.length;

    for (let i = startIndex; i < endIndex; i++) {
      const wp = route.waypoints[i];
      const ml = wp.labelMl ?? '';
      const en = wp.labelEn ?? '';
      if ((ml && textMatchesQuery(ml, q)) || (en && textMatchesQuery(en, q))) {
        return i;
      }
    }

    if (
      !hasCustomEnd &&
      (textMatchesQuery(route.nameMl, q) ||
        textMatchesQuery(route.nameEn, q) ||
        textMatchesQuery(route.shortMl, q))
    ) {
      return route.waypoints.length;
    }
  }

  return -1;
}

export function BusStopFinderCard({
  schedules,
  adminBusStops,
  latestReportByBus,
  liveBusesMap,
  sharedRide,
  isWaitingForFix = false,
  liveSharingError = null,
  liveErrorBusId = null,
  userLocation,
  isCustomLocation,
  nowMs,
  currentMinutes,
  secondsRemaining,
  onTrackBus,
  onToggleShareLive,
  onSearchActiveChange,
}: BusStopFinderCardProps) {
  const [fromStop, setFromStop] = useState('');
  const [toStop, setToStop] = useState('');
  const [activeField, setActiveField] = useState<'from' | 'to' | null>(null);
  const [submittedSearch, setSubmittedSearch] = useState<{ from: string; to: string } | null>(
    null
  );
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const pickerBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    onSearchActiveChange?.(Boolean(submittedSearch));
  }, [submittedSearch, onSearchActiveChange]);

  useEffect(() => {
    if (!activeField) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (pickerBoxRef.current && !pickerBoxRef.current.contains(event.target as Node)) {
        setActiveField(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveField(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeField]);

  // ONLY show bus stops configured by Admin in the dropdown list
  const stopOptions: StopOption[] = useMemo(() => {
    return adminBusStops.map((stop) => {
      const mlLower = stop.nameMl.trim().toLowerCase();
      const enLower = stop.nameEn?.trim().toLowerCase() ?? '';
      const coordMatch = LOCAL_STOPS.find((ls) => {
        const lsMl = ls.labelMl.toLowerCase();
        const lsEn = ls.labelEn.toLowerCase();
        return (
          lsMl.includes(mlLower) ||
          mlLower.includes(lsMl) ||
          (enLower.length > 0 && (lsEn.includes(enLower) || enLower.includes(lsEn)))
        );
      });

      return {
        id: stop.id,
        labelMl: stop.nameMl.trim(),
        labelEn: stop.nameEn?.trim() || stop.nameMl.trim(),
        aliases: stop.nameEn?.trim()
          ? [stop.nameMl.trim(), stop.nameEn.trim()]
          : [stop.nameMl.trim()],
        lat: coordMatch?.lat,
        lng: coordMatch?.lng,
      };
    });
  }, [adminBusStops]);

  const matchedResults = useMemo(() => {
    if (!submittedSearch) return null;
    const fromQ = submittedSearch.from.trim();
    const toQ = submittedSearch.to.trim();
    if (!fromQ && !toQ) return null;

    const matchedFromOption = fromQ
      ? stopOptions.find((opt) =>
          opt.aliases.some((a) => a.toLowerCase() === fromQ.toLowerCase())
        )
      : undefined;

    const matchedToOption = toQ
      ? stopOptions.find((opt) =>
          opt.aliases.some((a) => a.toLowerCase() === toQ.toLowerCase())
        )
      : undefined;

    const fromQueries = matchedFromOption ? matchedFromOption.aliases : fromQ ? [fromQ] : [];
    const toQueries = matchedToOption ? matchedToOption.aliases : toQ ? [toQ] : [];

    const effectiveLocation: UserLocationState =
      matchedFromOption &&
      typeof matchedFromOption.lat === 'number' &&
      typeof matchedFromOption.lng === 'number'
        ? {
            ...userLocation,
            mode: matchedFromOption.id === 'hub' ? 'hub' : 'stop',
            stopId: matchedFromOption.id,
            labelMl: matchedFromOption.labelMl,
            labelEn: matchedFromOption.labelEn,
            lat: matchedFromOption.lat,
            lng: matchedFromOption.lng,
            isOutsideArea: false,
          }
        : userLocation;

    const list = schedules
      .filter((bus) => {
        const route = ROUTE_MAP[bus.routeId];
        if (!route) return false;
        const matchesFrom = fromQueries.length > 0 ? routeMatchesQueries(route, bus, fromQueries) : true;
        const matchesTo = toQueries.length > 0 ? routeMatchesQueries(route, bus, toQueries) : true;
        if (!matchesFrom || !matchesTo) return false;

        if (fromQueries.length > 0 && toQueries.length > 0) {
          const fromIdx = findStopWaypointIndex(route, bus, fromQueries);
          const toIdx = findStopWaypointIndex(route, bus, toQueries);
          if (fromIdx !== -1 && toIdx !== -1 && fromIdx >= toIdx) {
            return false;
          }
        }
        return true;
      })
      .map((bus) => {
        const adjusted = getAdjustedBusTiming(bus, ROUTE_MAP[bus.routeId], effectiveLocation);
        const diff = adjusted.adjustedMinutes - currentMinutes;
        return {
          bus,
          adjusted,
          diff,
          isUpcoming: diff >= 0,
        };
      })
      .sort((a, b) => {
        if (a.isUpcoming !== b.isUpcoming) return a.isUpcoming ? -1 : 1;
        if (a.isUpcoming) return a.diff - b.diff;
        return a.adjusted.adjustedMinutes - b.adjusted.adjustedMinutes;
      });

    return {
      items: list,
      hasCustomOrigin: Boolean(
        matchedFromOption &&
          matchedFromOption.id !== 'hub' &&
          typeof matchedFromOption.lat === 'number'
      ),
    };
  }, [submittedSearch, schedules, stopOptions, userLocation, currentMinutes]);

  const handleSwapStops = () => {
    const nextFrom = toStop;
    const nextTo = fromStop;
    setFromStop(nextFrom);
    setToStop(nextTo);
    setValidationNotice(null);
    if (submittedSearch && (nextFrom.trim() || nextTo.trim())) {
      setSubmittedSearch({ from: nextFrom.trim(), to: nextTo.trim() });
    }
  };

  const handleFindSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanFrom = fromStop.trim();
    const cleanTo = toStop.trim();
    setActiveField(null);

    if (!cleanFrom && !cleanTo) {
      setValidationNotice(
        'ദയവായി ബസ് സ്റ്റോപ്പ് തിരഞ്ഞെടുക്കുക · Please select From or To Bus Stop'
      );
      return;
    }

    setValidationNotice(null);
    setSubmittedSearch({ from: cleanFrom, to: cleanTo });
  };

  const handleClearField = (field: 'from' | 'to') => {
    if (field === 'from') {
      setFromStop('');
      if (submittedSearch) {
        if (!toStop.trim()) {
          setSubmittedSearch(null);
        } else {
          setSubmittedSearch({ from: '', to: toStop.trim() });
        }
      }
    } else {
      setToStop('');
      if (submittedSearch) {
        if (!fromStop.trim()) {
          setSubmittedSearch(null);
        } else {
          setSubmittedSearch({ from: fromStop.trim(), to: '' });
        }
      }
    }
    setValidationNotice(null);
  };

  return (
    <section aria-label="Find bus between bus stops" className="space-y-4">
      <form
        onSubmit={handleFindSubmit}
        className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-3.5 sm:p-5 shadow-[0_2px_12px_-4px_rgba(68,52,32,0.08)]"
      >
        <div
          ref={pickerBoxRef}
          className="relative rounded-2xl bg-[#FAF6EE]/85 dark:bg-[#0B110D] border border-[#E5DBC8] dark:border-[#1E2621]"
        >
          {/* From Bus Stop Row (Selection Only) */}
          <div className="relative flex items-center gap-3 px-3.5 py-1.5 min-h-[54px]">
            <div className="w-5 flex flex-col items-center justify-center shrink-0" aria-hidden="true">
              <span className="w-3 h-3 rounded-full border-2 border-stone-500 dark:border-zinc-300" />
            </div>

            <button
              type="button"
              onClick={() => setActiveField((prev) => (prev === 'from' ? null : 'from'))}
              aria-expanded={activeField === 'from'}
              aria-haspopup="listbox"
              className="flex-1 min-w-0 min-h-[42px] py-2 pr-2 text-left flex items-center justify-between gap-2 focus:outline-none"
            >
              <span
                className={`text-sm sm:text-base font-medium truncate ${
                  fromStop
                    ? 'text-stone-900 dark:text-stone-100'
                    : 'text-stone-500 dark:text-zinc-400'
                }`}
              >
                {fromStop || 'ബസ് സ്റ്റോപ്പ് (എവിടെ നിന്ന്) · From Bus Stop'}
              </span>
              {!fromStop && (
                <ChevronDown
                  className={`w-4 h-4 text-stone-400 dark:text-zinc-400 shrink-0 transition-transform ${
                    activeField === 'from' ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>

            {fromStop && (
              <button
                type="button"
                onClick={() => handleClearField('from')}
                aria-label="Clear From Bus Stop"
                className="min-h-[40px] min-w-[40px] rounded-lg text-stone-400 hover:text-stone-700 dark:text-zinc-400 dark:hover:text-zinc-100 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Selection List for From Bus Stop (Admin-configured only) */}
            {activeField === 'from' && (
              <ul
                role="listbox"
                aria-label="Select From Bus Stop"
                className="absolute left-0 right-0 top-full mt-1 z-30 max-h-60 overflow-y-auto rounded-2xl bg-white dark:bg-[#131C16] border border-[#E5DBC8] dark:border-[#233228] shadow-xl divide-y divide-stone-100 dark:divide-zinc-800/70"
              >
                {stopOptions.length > 0 ? (
                  stopOptions.map((opt) => {
                    const isSelected = fromStop === opt.labelMl;
                    return (
                      <li key={`from-${opt.id}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setFromStop(opt.labelMl);
                            setActiveField(null);
                            setValidationNotice(null);
                          }}
                          className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                              : 'hover:bg-[#FAF6EE] dark:hover:bg-[#1B271F] text-stone-900 dark:text-stone-100'
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            {isSelected && (
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            <span className="text-sm font-medium truncate">{opt.labelMl}</span>
                          </div>
                          {opt.labelEn !== opt.labelMl && (
                            <span className="text-xs text-stone-500 dark:text-zinc-400 shrink-0">
                              {opt.labelEn}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })
                ) : (
                  <li className="px-4 py-3 text-xs text-stone-500 dark:text-zinc-400">
                    അഡ്മിൻ പേജിൽ ബസ് സ്റ്റോപ്പുകൾ ചേർക്കുക · Add Bus Stops in Admin Page
                  </li>
                )}
              </ul>
            )}
          </div>

          {/* Dotted Down-Arrow Connector spanning divider on the left */}
          <div
            className="pointer-events-none absolute left-3.5 top-[34px] bottom-[34px] w-5 flex flex-col items-center justify-between z-10"
            aria-hidden="true"
          >
            <div className="w-px flex-1 border-l-2 border-dotted border-stone-400/70 dark:border-zinc-500/70" />
            <svg
              width="10"
              height="6"
              viewBox="0 0 10 6"
              fill="none"
              className="text-stone-400 dark:text-zinc-400 shrink-0 -mt-0.5"
            >
              <path
                d="M1 1L5 5L9 1"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Divider + Circular Swap Button */}
          <div className="relative h-px bg-[#E5DBC8] dark:bg-[#1E2621] ml-11">
            <button
              type="button"
              onClick={handleSwapStops}
              aria-label="Swap From and To Bus Stops"
              title="Swap Bus Stops"
              className="absolute right-11 sm:right-12 -top-5 w-10 h-10 rounded-full bg-white dark:bg-[#0D1410] border border-[#E5DBC8] dark:border-[#27332B] text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-[#18241C] flex items-center justify-center shadow-sm z-20 transition-transform active:scale-95"
            >
              <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* To Bus Stop Row (Selection Only) */}
          <div className="relative flex items-center gap-3 px-3.5 py-1.5 min-h-[54px]">
            <div className="w-5 flex flex-col items-center justify-center shrink-0" aria-hidden="true">
              <span className="w-3 h-3 rounded-full border-2 border-emerald-700 dark:border-emerald-400" />
            </div>

            <button
              type="button"
              onClick={() => setActiveField((prev) => (prev === 'to' ? null : 'to'))}
              aria-expanded={activeField === 'to'}
              aria-haspopup="listbox"
              className="flex-1 min-w-0 min-h-[42px] py-2 pr-2 text-left flex items-center justify-between gap-2 focus:outline-none"
            >
              <span
                className={`text-sm sm:text-base font-medium truncate ${
                  toStop
                    ? 'text-stone-900 dark:text-stone-100'
                    : 'text-stone-500 dark:text-zinc-400'
                }`}
              >
                {toStop || 'ബസ് സ്റ്റോപ്പ് (എവിടേക്ക്) · To Bus Stop'}
              </span>
              {!toStop && (
                <ChevronDown
                  className={`w-4 h-4 text-stone-400 dark:text-zinc-400 shrink-0 transition-transform ${
                    activeField === 'to' ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>

            {toStop && (
              <button
                type="button"
                onClick={() => handleClearField('to')}
                aria-label="Clear To Bus Stop"
                className="min-h-[40px] min-w-[40px] rounded-lg text-stone-400 hover:text-stone-700 dark:text-zinc-400 dark:hover:text-zinc-100 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Selection List for To Bus Stop (Admin-configured only) */}
            {activeField === 'to' && (
              <ul
                role="listbox"
                aria-label="Select To Bus Stop"
                className="absolute left-0 right-0 top-full mt-1 z-30 max-h-60 overflow-y-auto rounded-2xl bg-white dark:bg-[#131C16] border border-[#E5DBC8] dark:border-[#233228] shadow-xl divide-y divide-stone-100 dark:divide-zinc-800/70"
              >
                {stopOptions.length > 0 ? (
                  stopOptions.map((opt) => {
                    const isSelected = toStop === opt.labelMl;
                    return (
                      <li key={`to-${opt.id}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setToStop(opt.labelMl);
                            setActiveField(null);
                            setValidationNotice(null);
                          }}
                          className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                              : 'hover:bg-[#FAF6EE] dark:hover:bg-[#1B271F] text-stone-900 dark:text-stone-100'
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            {isSelected && (
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            <span className="text-sm font-medium truncate">{opt.labelMl}</span>
                          </div>
                          {opt.labelEn !== opt.labelMl && (
                            <span className="text-xs text-stone-500 dark:text-zinc-400 shrink-0">
                              {opt.labelEn}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })
                ) : (
                  <li className="px-4 py-3 text-xs text-stone-500 dark:text-zinc-400">
                    അഡ്മിൻ പേജിൽ ബസ് സ്റ്റോപ്പുകൾ ചേർക്കുക · Add Bus Stops in Admin Page
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>

        {validationNotice && (
          <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-400 px-1">
            {validationNotice}
          </p>
        )}

        <button
          type="submit"
          className="w-full min-h-[48px] mt-3 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm sm:text-base font-bold flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.99]"
        >
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>ബസ് തിരയുക · Find Bus</span>
        </button>
      </form>

      {/* Search Results Panel */}
      {matchedResults && submittedSearch && (
        <div className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-4 sm:p-5 space-y-4 shadow-[0_2px_12px_-4px_rgba(68,52,32,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BusFront className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-stone-900 dark:text-zinc-100 truncate">
                {submittedSearch.from && submittedSearch.to
                  ? `${submittedSearch.from} → ${submittedSearch.to}`
                  : submittedSearch.from || submittedSearch.to}{' '}
                <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  ({matchedResults.items.length})
                </span>
              </h3>
            </div>

            <button
              type="button"
              onClick={() => {
                setFromStop('');
                setToStop('');
                setSubmittedSearch(null);
                setValidationNotice(null);
                setActiveField(null);
              }}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-[#F3ECE0] dark:bg-[#1B271F] hover:bg-[#EAE0CE] dark:hover:bg-[#233228] text-xs font-semibold text-stone-700 dark:text-zinc-300 inline-flex items-center gap-1 transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ഫിൽട്ടർ നീക്കുക · Clear</span>
            </button>
          </div>

          {matchedResults.items.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {matchedResults.items.map(({ bus, adjusted, diff, isUpcoming }, idx) => {
                const isSoon = isUpcoming && diff <= 60;
                return (
                  <BusCard
                    key={`finder-${bus.id}`}
                    bus={bus}
                    adjustedTiming={adjusted}
                    isCustomLocation={isCustomLocation || matchedResults.hasCustomOrigin}
                    countdown={isSoon ? formatCountdownText(diff, secondsRemaining) : null}
                    isPassedToday={!isUpcoming}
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
            <div className="py-6 text-center space-y-1.5">
              <p className="text-sm font-semibold text-stone-800 dark:text-zinc-200">
                ഈ ബസ് സ്റ്റോപ്പുകൾക്കിടയിൽ നേരിട്ടുള്ള ബസുകൾ കണ്ടെത്തിയില്ല
              </p>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                No direct buses found between these bus stops. Try choosing a stop from the dropdown list or swapping stops.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
