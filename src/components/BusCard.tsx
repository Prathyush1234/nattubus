import { AlertCircle, ArrowRight, CheckCircle2, Clock, Navigation } from 'lucide-react';
import { ROUTE_MAP } from '../data/busSchedules';
import { AdjustedBusTiming, BusScheduleItem, CrowdsourcedReport } from '../types/bus';
import { formatTimeAgo, STATUS_META } from '../utils/time';

interface BusCardProps {
  bus: BusScheduleItem;
  adjustedTiming?: AdjustedBusTiming;
  isCustomLocation?: boolean;
  countdown?: {
    ml: string;
    en: string;
    isImminent: boolean;
  } | null;
  isPassedToday?: boolean;
  latestReport?: CrowdsourcedReport;
  nowMs: number;
  onTrackBus: (bus: BusScheduleItem) => void;
  isActivelyShared?: boolean;
  animationIndex?: number;
}

const DELAY_CLASSES = [
  'bus-card-delay-0',
  'bus-card-delay-1',
  'bus-card-delay-2',
  'bus-card-delay-3',
  'bus-card-delay-4',
  'bus-card-delay-5',
  'bus-card-delay-6',
  'bus-card-delay-7',
] as const;

export function BusCard({
  bus,
  adjustedTiming,
  isCustomLocation = false,
  countdown,
  isPassedToday = false,
  latestReport,
  nowMs,
  onTrackBus,
  isActivelyShared = false,
  animationIndex = 0,
}: BusCardProps) {
  const route = ROUTE_MAP[bus.routeId];
  const statusInfo = latestReport ? STATUS_META[latestReport.status] : null;
  const displayTime = adjustedTiming ? adjustedTiming.adjustedTimeStr : bus.timeStr;
  const hasOffset = Boolean(adjustedTiming && adjustedTiming.offsetMinutes > 0);
  const delayClass = DELAY_CLASSES[Math.min(Math.max(0, animationIndex), DELAY_CLASSES.length - 1)];

  return (
    <div className={`bus-card-enter ${delayClass} flex w-full h-full`}>
      <article
        className={`group w-full rounded-2xl bg-white/95 dark:bg-[#131C16] border transition-all duration-200 ease-out p-4 sm:p-5 flex flex-col justify-between gap-4 hover:scale-[1.018] hover:-translate-y-0.5 motion-reduce:hover:scale-100 motion-reduce:hover:translate-y-0 ${
          isActivelyShared
            ? 'border-emerald-700 dark:border-emerald-500 shadow-sm shadow-emerald-950/15'
            : 'border-[#E6DDD0] dark:border-[#233228] hover:border-[#D4C6B1] dark:hover:border-[#324739] shadow-[0_2px_10px_-4px_rgba(68,52,32,0.06)] hover:shadow-[0_10px_24px_-6px_rgba(68,52,32,0.14)] dark:hover:shadow-black/45'
        }`}
      >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          {/* Primary Title: Bus Name */}
          <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100 leading-snug break-words">
            {bus.busName}
          </h3>

          {/* Clean Route Micro-line */}
          <div className="flex items-center gap-1.5 text-sm text-stone-600 dark:text-zinc-400">
            {bus.startPlace || bus.endPlace ? (
              <>
                <span className="font-medium text-stone-700 dark:text-zinc-300 truncate">
                  {bus.startPlace || 'പ്രധാന സ്റ്റോപ്പ്'}
                </span>
                <ArrowRight
                  className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                  {bus.endPlace || route.nameMl}
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                  {route.nameMl}
                </span>
                <ArrowRight
                  className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate text-xs sm:text-sm">{route.nameEn}</span>
              </>
            )}
          </div>

          {hasOffset && adjustedTiming && (
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              {bus.startPlace || 'പ്രധാന സ്റ്റോപ്പ്'}: {bus.timeStr} · +{adjustedTiming.offsetMinutes} മിനിറ്റ് (
              {adjustedTiming.stopLabelMl})
            </p>
          )}

          {!hasOffset && isCustomLocation && adjustedTiming && !adjustedTiming.matchesRouteStop && (
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              {bus.startPlace ? `${bus.startPlace} സമയം` : 'പ്രധാന സ്റ്റോപ്പ് സമയം · Main Stop departure'}
            </p>
          )}

          {bus.note && (
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {bus.note}
            </p>
          )}
        </div>

        {/* Scheduled / Location-Adjusted Time & Live Countdown */}
        <div className="text-right shrink-0">
          <div
            className={`font-mono-num text-lg sm:text-xl font-bold tracking-tight ${
              isPassedToday
                ? 'text-stone-400 dark:text-zinc-600 line-through'
                : 'text-stone-900 dark:text-stone-100'
            }`}
          >
            {displayTime}
          </div>
          {bus.endTimeStr && (
            <div className="font-mono-num text-[11px] font-medium text-stone-500 dark:text-zinc-400 mt-0.5">
              എത്തുന്നത് · {bus.endTimeStr}
            </div>
          )}
          {countdown ? (
            <div
              className={`mt-1 text-xs font-semibold tabular-nums ${
                countdown.isImminent
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <span className="inline-flex items-center justify-end gap-1">
                {countdown.isImminent && (
                  <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>{countdown.ml}</span>
              </span>
              <span className="block text-[11px] font-medium opacity-80">{countdown.en}</span>
            </div>
          ) : isPassedToday ? (
            <div className="mt-1 text-xs text-stone-400 dark:text-zinc-500">
              കടന്നുപോയി · Passed
            </div>
          ) : null}
        </div>
      </div>

      {/* Live Crowdsourced Status Row (if reported recently) */}
      {(latestReport || isActivelyShared) && (
        <div className="pt-2.5 border-t border-[#EFE7DA] dark:border-[#1E2B22] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {isActivelyShared && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              നിങ്ങൾ ഈ ബസിലാണ് · Sharing your ride
            </span>
          )}
          {isActivelyShared && statusInfo && (
            <span className="text-stone-300 dark:text-zinc-700" aria-hidden="true">
              ·
            </span>
          )}
          {statusInfo && latestReport && (
            <span className={`inline-flex items-center gap-1.5 font-medium ${statusInfo.colorClass}`}>
              {latestReport.status === 'on_time' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : latestReport.status === 'passed' ? (
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {statusInfo.ml} ({statusInfo.en})
              </span>
              <span className="text-stone-400 dark:text-zinc-500 font-normal">
                · {formatTimeAgo(latestReport.timestamp, nowMs)}
              </span>
            </span>
          )}
        </div>
      )}

      {/* Action CTA Button */}
      <button
        type="button"
        onClick={() => onTrackBus(bus)}
        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F3ECE0] dark:bg-[#1B271F] hover:bg-emerald-800 hover:text-white dark:hover:bg-emerald-700 dark:hover:text-white text-stone-800 dark:text-stone-100 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 active:scale-[0.98]"
      >
        <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="truncate">ലൈവ് ലൊക്കേഷൻ / I&apos;m on this Bus</span>
      </button>
      </article>
    </div>
  );
}
