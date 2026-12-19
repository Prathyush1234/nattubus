import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Radio,
  Users,
} from 'lucide-react';
import { ROUTE_MAP } from '../data/busSchedules';
import {
  formatLiveUpdatedAgo,
  isLiveBadgeVisible,
  isLiveBusFresh,
} from '../services/liveBusTracking';
import {
  AdjustedBusTiming,
  BusScheduleItem,
  CrowdsourcedReport,
  LiveBusRecord,
} from '../types/bus';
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
  liveBus?: LiveBusRecord;
  nowMs: number;
  onTrackBus: (bus: BusScheduleItem) => void;
  onToggleShareLive?: (bus: BusScheduleItem) => void;
  isActivelyShared?: boolean;
  isWaitingForFix?: boolean;
  sharingErrorMsg?: string | null;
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
  liveBus,
  nowMs,
  onTrackBus,
  onToggleShareLive,
  isActivelyShared = false,
  isWaitingForFix = false,
  sharingErrorMsg = null,
  animationIndex = 0,
}: BusCardProps) {
  const route = ROUTE_MAP[bus.routeId];
  const statusInfo = latestReport ? STATUS_META[latestReport.status] : null;
  const displayTime = adjustedTiming ? adjustedTiming.adjustedTimeStr : bus.timeStr;
  const hasOffset = Boolean(adjustedTiming && adjustedTiming.offsetMinutes > 0);
  const delayClass = DELAY_CLASSES[Math.min(Math.max(0, animationIndex), DELAY_CLASSES.length - 1)];

  const showLiveBadge = isLiveBadgeVisible(liveBus, nowMs);
  const hasFreshLive = isLiveBusFresh(liveBus, nowMs);
  const liveUpdatedText =
    hasFreshLive && liveBus ? formatLiveUpdatedAgo(liveBus.lastUpdatedMs, nowMs) : null;

  return (
    <div className={`bus-card-enter ${delayClass} flex w-full h-full`}>
      <article
        className={`group w-full rounded-2xl bg-white/95 dark:bg-[#131C16] border transition-all duration-200 ease-out p-4 sm:p-5 flex flex-col justify-between gap-4 hover:scale-[1.018] hover:-translate-y-0.5 motion-reduce:hover:scale-100 motion-reduce:hover:translate-y-0 ${
          isActivelyShared
            ? 'border-emerald-700 dark:border-emerald-500 shadow-sm shadow-emerald-950/15'
            : showLiveBadge
              ? 'border-emerald-600/60 dark:border-emerald-600/50 shadow-[0_2px_14px_-4px_rgba(5,150,105,0.2)]'
              : 'border-[#E6DDD0] dark:border-[#233228] hover:border-[#D4C6B1] dark:hover:border-[#324739] shadow-[0_2px_10px_-4px_rgba(68,52,32,0.06)] hover:shadow-[0_10px_24px_-6px_rgba(68,52,32,0.14)] dark:hover:shadow-black/45'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            {/* Primary Title: Bus Name + LIVE badge when active within 5 min */}
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100 leading-snug break-words">
                {bus.busName}
              </h3>
              {showLiveBadge && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"
                    aria-hidden="true"
                  />
                  LIVE
                </span>
              )}
            </div>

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

            {bus.stops && bus.stops.length > 0 && (
              <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed break-words">
                <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                  വഴി · Via:{' '}
                </span>
                {bus.stops
                  .map((s) => (s.timeStr ? `${s.place} (${s.timeStr})` : s.place))
                  .join(' → ')}
              </p>
            )}

            {hasOffset && adjustedTiming && (
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                {bus.startPlace || 'പ്രധാന സ്റ്റോപ്പ്'}: {bus.timeStr} · +{adjustedTiming.offsetMinutes}{' '}
                മിനിറ്റ് ({adjustedTiming.stopLabelMl})
              </p>
            )}

            {!hasOffset && isCustomLocation && adjustedTiming && !adjustedTiming.matchesRouteStop && (
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                {bus.startPlace
                  ? `${bus.startPlace} സമയം`
                  : 'പ്രധാന സ്റ്റോപ്പ് സമയം · Main Stop departure'}
              </p>
            )}

            {bus.note && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{bus.note}</p>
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
                  {countdown.isImminent && <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />}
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

        {/* Live GPS Location Status & Crowdsourced Status Row */}
        {(hasFreshLive || isActivelyShared || latestReport) && (
          <div className="pt-2.5 border-t border-[#EFE7DA] dark:border-[#1E2B22] space-y-1.5 text-xs">
            {isActivelyShared && (
              <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                <span
                  className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {isWaitingForFix
                    ? 'GPS സിഗ്നൽ കാത്തിരിക്കുന്നു... · Acquiring GPS...'
                    : 'ലൈവ് ലൊക്കേഷൻ പങ്കിടുന്നു · Sharing Live Location'}
                </span>
              </div>
            )}

            {liveUpdatedText && liveBus && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-stone-700 dark:text-zinc-300">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin
                    className={`w-3.5 h-3.5 shrink-0 ${
                      showLiveBadge
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {liveUpdatedText.en} / {liveUpdatedText.ml}
                  </span>
                </span>
                {liveBus.contributorCount > 1 && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-zinc-400 tabular-nums">
                    <Users className="w-3 h-3" aria-hidden="true" />
                    {liveBus.contributorCount}
                  </span>
                )}
              </div>
            )}

            {statusInfo && latestReport && (
              <div className={`inline-flex items-center gap-1.5 font-medium ${statusInfo.colorClass}`}>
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
              </div>
            )}
          </div>
        )}

        {sharingErrorMsg && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
            {sharingErrorMsg}
          </div>
        )}

        {/* Action CTA Buttons: Share Live Location Toggle + View on Map */}
        <div className="space-y-2">
          {onToggleShareLive && (
            <button
              type="button"
              onClick={() => onToggleShareLive(bus)}
              aria-pressed={isActivelyShared}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 active:scale-[0.98] ${
                isActivelyShared
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white'
              }`}
            >
              {isActivelyShared ? (
                <>
                  <span
                    className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">ഷെയറിംഗ് നിർത്തുക / Stop Sharing</span>
                </>
              ) : (
                <>
                  <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">ഞാൻ ഈ ബസ്സിലുണ്ട് / Share Live Location</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onTrackBus(bus)}
            className={`w-full min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 active:scale-[0.98] ${
              hasFreshLive
                ? 'bg-emerald-100/90 dark:bg-emerald-950/60 hover:bg-emerald-200 dark:hover:bg-emerald-900/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700/60'
                : 'bg-[#F3ECE0] dark:bg-[#1B271F] hover:bg-[#EAE0CE] dark:hover:bg-[#233228] text-stone-800 dark:text-stone-100'
            }`}
          >
            <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">മാപ്പിൽ കാണുക / View on Map</span>
          </button>
        </div>
      </article>
    </div>
  );
}
