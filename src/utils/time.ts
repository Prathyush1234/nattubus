import {
  BusScheduleItem,
  BusStatusType,
  CrowdsourcedReport,
  LatLngTuple,
  RouteId,
  RouteInfo,
} from '../types/bus';

export function getMinutesFromDate(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function formatTime12hFrom24h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTime12hTo24h(timeStr: string): string {
  const match = timeStr.trim().toUpperCase().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (!match) return '08:00';
  let h = parseInt(match[1], 10);
  const m = match[2];
  const period = match[3];
  if (period === 'PM' && h !== 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m}`;
}

export function formatClockNow(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatCountdownText(
  diffMinutes: number,
  secondsRemaining: number
): { ml: string; en: string; isImminent: boolean } {
  if (diffMinutes <= 0) {
    return {
      ml: 'ഇപ്പോൾ പുറപ്പെടും',
      en: 'Departing now',
      isImminent: true,
    };
  }
  if (diffMinutes === 1) {
    return {
      ml: `1 മിനിറ്റ് (${secondsRemaining}s)`,
      en: `in 1 min ${secondsRemaining}s`,
      isImminent: true,
    };
  }
  if (diffMinutes <= 10) {
    return {
      ml: `${diffMinutes} മിനിറ്റിനുള്ളിൽ`,
      en: `in ${diffMinutes} min`,
      isImminent: true,
    };
  }
  return {
    ml: `${diffMinutes} മിനിറ്റിനുള്ളിൽ`,
    en: `in ${diffMinutes} min`,
    isImminent: false,
  };
}

export function formatTimeAgo(timestamp: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (diffSec < 60) return 'ഇപ്പോൾ · Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} മിനിറ്റ് മുമ്പ് · ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs} മണിക്കൂർ മുമ്പ് · ${hrs}h ago`;
}

export const STATUS_META: Record<
  BusStatusType,
  {
    ml: string;
    en: string;
    colorClass: string;
    dotColor: string;
  }
> = {
  on_time: {
    ml: 'കൃത്യസമയം',
    en: 'On Time',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
    dotColor: '#10b981',
  },
  late_5: {
    ml: '5 മിനിറ്റ് ലേറ്റ്',
    en: '5 min late',
    colorClass: 'text-amber-700 dark:text-amber-400',
    dotColor: '#f59e0b',
  },
  late_10: {
    ml: '10+ മിനിറ്റ് ലേറ്റ്',
    en: '10+ min late',
    colorClass: 'text-orange-700 dark:text-orange-400',
    dotColor: '#f97316',
  },
  passed: {
    ml: 'ബസ് കടന്നുപോയി',
    en: 'Bus Passed',
    colorClass: 'text-sky-700 dark:text-sky-400',
    dotColor: '#0ea5e9',
  },
  cancelled: {
    ml: 'റദ്ദാക്കി',
    en: 'Cancelled',
    colorClass: 'text-rose-700 dark:text-rose-400',
    dotColor: '#f43f5e',
  },
};

export function interpolatePositionAlongWaypoints(
  waypoints: LatLngTuple[],
  progress: number
): { lat: number; lng: number } {
  if (waypoints.length === 0) return { lat: 11.1245, lng: 75.8532 };
  if (waypoints.length === 1 || progress <= 0) return waypoints[0];
  if (progress >= 1) return waypoints[waypoints.length - 1];

  const totalSegments = waypoints.length - 1;
  const scaled = progress * totalSegments;
  const idx = Math.min(totalSegments - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const p1 = waypoints[idx];
  const p2 = waypoints[idx + 1];
  return {
    lat: p1.lat + (p2.lat - p1.lat) * localT,
    lng: p1.lng + (p2.lng - p1.lng) * localT,
  };
}

export function getBusesOnRoadCount(
  schedules: BusScheduleItem[],
  routeMap: Record<RouteId, RouteInfo>,
  currentMinutes: number,
  sharedBusId?: string | null
): number {
  const activeIds = new Set<string>();
  for (const bus of schedules) {
    const route = routeMap[bus.routeId];
    if (!route) continue;
    const elapsed = currentMinutes - bus.minutesFromMidnight;
    if (elapsed >= 0 && elapsed <= route.avgDurationMin) {
      activeIds.add(bus.id);
    }
  }
  if (sharedBusId && schedules.some((b) => b.id === sharedBusId)) {
    activeIds.add(sharedBusId);
  }
  return activeIds.size;
}

export function getActiveReportsCount(
  reports: CrowdsourcedReport[],
  nowMs: number,
  windowMs = 90 * 60 * 1000
): number {
  const cutoff = nowMs - windowMs;
  let count = 0;
  for (const r of reports) {
    if (r.timestamp >= cutoff) count += 1;
  }
  return count;
}
