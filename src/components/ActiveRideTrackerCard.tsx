import { BusFront, Clock, MapPin, Navigation, Radio, X } from 'lucide-react';
import { AutoRideTelemetry } from '../types/bus';
import { STATUS_META } from '../utils/time';

interface ActiveRideTrackerCardProps {
  telemetry: AutoRideTelemetry;
  isSharingLive: boolean;
  onStartSharing: () => void;
  onStopSharing: () => void;
  onDismissAuto: () => void;
  onOpenMap: () => void;
}

export function ActiveRideTrackerCard({
  telemetry,
  isSharingLive,
  onStartSharing,
  onStopSharing,
  onDismissAuto,
  onOpenMap,
}: ActiveRideTrackerCardProps) {
  const statusMeta = STATUS_META[telemetry.derivedStatus];
  const progressPct = Math.round(Math.min(100, Math.max(4, telemetry.progress * 100)));

  const delayLabelMl =
    telemetry.delayMinutes >= 4
      ? `${telemetry.delayMinutes} മിനിറ്റ് ലേറ്റ്`
      : telemetry.delayMinutes <= -4
        ? `${Math.abs(telemetry.delayMinutes)} മിനിറ്റ് നേരത്തെ`
        : 'കൃത്യസമയം';

  const delayLabelEn =
    telemetry.delayMinutes >= 4
      ? `+${telemetry.delayMinutes}m late`
      : telemetry.delayMinutes <= -4
        ? `${Math.abs(telemetry.delayMinutes)}m early`
        : 'On time';

  return (
    <section
      aria-label="Automatic bus ride tracker"
      className="rounded-3xl bg-white/95 dark:bg-[#131C16] border border-emerald-700/40 dark:border-emerald-500/40 p-4 sm:p-5 space-y-3.5 shadow-[0_4px_20px_-6px_rgba(15,118,110,0.18)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-emerald-800 text-white dark:bg-emerald-700 flex items-center justify-center shrink-0">
            <BusFront className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 truncate">
              {isSharingLive
                ? 'നിങ്ങളുടെ ബസ് ലൈവ് ട്രാക്കിംഗ് സജീവം · Live Ride Active'
                : 'ഓട്ടോമാറ്റിക് ബസ് കണ്ടെത്തി · Auto-Detected Your Bus'}
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <h2 className="font-brand text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
                {telemetry.bus.busName}
              </h2>
              <span className="text-xs sm:text-sm font-medium text-stone-600 dark:text-zinc-400">
                {telemetry.route.nameMl} · {telemetry.bus.timeStr}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className={`text-xs sm:text-sm font-bold ${statusMeta.colorClass}`}>
              {delayLabelMl}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-zinc-400 tabular-nums">
              {delayLabelEn}
              {telemetry.speedKmh !== null ? ` · ${telemetry.speedKmh} km/h` : ''}
            </div>
          </div>
          {!isSharingLive && (
            <button
              type="button"
              onClick={onDismissAuto}
              aria-label="Dismiss auto-detected bus"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F3ECE0] dark:bg-[#1B271F] text-stone-600 dark:text-zinc-300 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Route Progress Bar */}
      <div className="space-y-1.5">
        <div className="h-2 w-full rounded-full bg-[#EFE7DA] dark:bg-[#1F2D24] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-700 to-amber-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>ഇപ്പോൾ: {telemetry.currentStopMl}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-stone-800 dark:text-stone-200 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            {telemetry.nextStopEtaMin > 0 ? (
              <span>
                അടുത്തത് ({telemetry.nextStopMl}): {telemetry.nextStopEtaMin} മിനിറ്റ് ({telemetry.nextStopTimeStr})
              </span>
            ) : (
              <span>ലക്ഷ്യസ്ഥാനത്ത് എത്തി · Arriving</span>
            )}
          </span>
        </div>
      </div>

      {/* Final Destination ETA + Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[#EFE7DA] dark:border-[#1E2B22]">
        <div className="text-xs text-stone-600 dark:text-zinc-400 tabular-nums">
          അവസാന സ്റ്റോപ്പ് ({telemetry.route.shortMl}):{' '}
          <strong className="text-stone-900 dark:text-stone-100">
            {telemetry.finalStopEtaMin > 0
              ? `${telemetry.finalStopTimeStr} (${telemetry.finalStopEtaMin} മിനിറ്റ്)`
              : 'എത്തിച്ചേർന്നു'}
          </strong>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isSharingLive ? (
            <button
              type="button"
              onClick={onStartSharing}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>എന്റെ യാത്ര ലൈവായി പങ്കിടുക · Share My Ride</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenMap}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F3ECE0] dark:bg-[#1B271F] text-stone-800 dark:text-stone-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>മാപ്പിൽ കാണുക · Map</span>
              </button>
              <button
                type="button"
                onClick={onStopSharing}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <span>നിർത്തുക · Stop</span>
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
