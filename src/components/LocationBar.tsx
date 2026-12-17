import { LocateFixed, MapPin } from 'lucide-react';
import { UserLocationState } from '../types/bus';
import { LOCAL_STOPS } from '../utils/location';

interface LocationBarProps {
  userLocation: UserLocationState;
  onDetectGps: () => void;
  onSelectStop: (stopId: string) => void;
}

export function LocationBar({
  userLocation,
  onDetectGps,
  onSelectStop,
}: LocationBarProps) {
  const isCustomStop = userLocation.mode !== 'hub' && !userLocation.isOutsideArea;

  return (
    <section
      aria-label="Location-based bus time adjustment"
      className="rounded-2xl bg-white/95 dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-3.5 sm:px-5 sm:py-4 shadow-[0_2px_10px_-4px_rgba(68,52,32,0.08)] space-y-2.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="text-xs text-stone-500 dark:text-zinc-400">
              ലൊക്കേഷൻ അനുസരിച്ച് ബസ് സമയം · Bus Time for Your Location
            </div>
            <div className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
              {userLocation.mode === 'gps' && !userLocation.isOutsideArea
                ? `GPS: ${userLocation.labelMl} സമീപം (${userLocation.labelEn})`
                : `${userLocation.labelMl} · ${userLocation.labelEn}`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <select
            value={userLocation.stopId ?? 'hub'}
            onChange={(e) => onSelectStop(e.target.value)}
            aria-label="Select your bus stop"
            className="flex-1 sm:flex-initial min-w-[180px] min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF6EE] dark:bg-[#0D1410] border border-[#E5DBC8] dark:border-[#233228] text-xs sm:text-sm font-medium text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-700"
          >
            {LOCAL_STOPS.map((stop) => (
              <option key={stop.id} value={stop.id}>
                {stop.labelMl} ({stop.labelEn})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onDetectGps}
            disabled={userLocation.isDetecting}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
              userLocation.mode === 'gps' && !userLocation.isOutsideArea
                ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                : 'bg-[#F3ECE0] dark:bg-[#1B271F] hover:bg-emerald-800 hover:text-white dark:hover:bg-emerald-700 text-stone-800 dark:text-stone-100'
            } disabled:opacity-60`}
          >
            <LocateFixed className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {userLocation.isDetecting
                ? 'കണ്ടെത്തുന്നു... · Detecting'
                : 'എന്റെ GPS · Use My GPS'}
            </span>
          </button>
        </div>
      </div>

      {(userLocation.errorMsg || userLocation.isOutsideArea || isCustomStop) && (
        <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
          {userLocation.errorMsg ? (
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              {userLocation.errorMsg}
            </span>
          ) : userLocation.isOutsideArea ? (
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              വള്ളിക്കുന്ന് പരിധിക്ക് പുറത്തായതിനാൽ പ്രധാന സ്റ്റോപ്പ് സമയം കാണിക്കുന്നു · Outside local
              area — showing Main Stop times (pick any stop above to preview).
            </span>
          ) : (
            <span>
              തിരഞ്ഞെടുത്ത സ്ഥലത്ത് ബസ് എത്തുന്ന ഏകദേശ സമയമാണ് കാണിക്കുന്നത് · Showing estimated
              arrival time at <strong className="font-semibold">{userLocation.labelMl}</strong>.
            </span>
          )}
        </p>
      )}
    </section>
  );
}
