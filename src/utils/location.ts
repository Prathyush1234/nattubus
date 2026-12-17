import { HUB_COORDS, ROUTES } from '../data/busSchedules';
import {
  AdjustedBusTiming,
  BusScheduleItem,
  LocalStopOption,
  RouteInfo,
  UserLocationState,
} from '../types/bus';

const DEG_TO_RAD = Math.PI / 180;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return 6371 * c;
}

export function formatMinutesAs12h(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${period}`;
}

// Build deduplicated list of local stops from all 10 routes
export const LOCAL_STOPS: LocalStopOption[] = (() => {
  const seen = new Map<string, LocalStopOption>();
  seen.set('hub', {
    id: 'hub',
    labelMl: 'പ്രധാന സ്റ്റോപ്പ് (ഹബ്)',
    labelEn: 'Main Boarding Stop',
    lat: HUB_COORDS.lat,
    lng: HUB_COORDS.lng,
  });

  for (const route of ROUTES) {
    for (const wp of route.waypoints) {
      if (!wp.labelEn || wp.labelEn === 'Main Stop') continue;
      const key = wp.labelEn.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      if (!seen.has(key)) {
        seen.set(key, {
          id: key,
          labelMl: wp.labelMl ?? wp.labelEn,
          labelEn: wp.labelEn,
          lat: wp.lat,
          lng: wp.lng,
        });
      }
    }
  }
  return Array.from(seen.values());
})();

export function findNearestLocalStop(lat: number, lng: number): {
  stop: LocalStopOption;
  distanceKm: number;
} {
  let bestStop = LOCAL_STOPS[0];
  let bestDist = Infinity;
  for (const stop of LOCAL_STOPS) {
    const d = haversineKm(lat, lng, stop.lat, stop.lng);
    if (d < bestDist) {
      bestDist = d;
      bestStop = stop;
    }
  }
  return { stop: bestStop, distanceKm: bestDist };
}

/**
 * Projects a coordinate onto a route's waypoint polyline and returns
 * the route progress (0..1) and distance from the route corridor in km.
 */
export function projectPointOntoRoute(
  route: RouteInfo,
  lat: number,
  lng: number
): { progress: number; distanceKm: number } {
  const wps = route.waypoints;
  if (wps.length === 0) return { progress: 0, distanceKm: 0 };
  if (wps.length === 1) {
    return { progress: 0, distanceKm: haversineKm(lat, lng, wps[0].lat, wps[0].lng) };
  }

  const totalSegments = wps.length - 1;
  let bestDistance = Infinity;
  let bestProgress = 0;

  for (let i = 0; i < totalSegments; i++) {
    const a = wps[i];
    const b = wps[i + 1];
    const dx = b.lng - a.lng;
    const dy = b.lat - a.lat;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 0) {
      t = ((lng - a.lng) * dx + (lat - a.lat) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const projLat = a.lat + t * dy;
    const projLng = a.lng + t * dx;
    const d = haversineKm(lat, lng, projLat, projLng);

    if (d < bestDistance) {
      bestDistance = d;
      bestProgress = (i + t) / totalSegments;
    }
  }

  return { progress: bestProgress, distanceKm: bestDistance };
}

/**
 * Computes the location-adjusted arrival time for a bus trip based on
 * the user's current GPS position or selected local stop.
 */
export function getAdjustedBusTiming(
  bus: BusScheduleItem,
  route: RouteInfo,
  userLocation: UserLocationState
): AdjustedBusTiming {
  if (userLocation.mode === 'hub' || userLocation.stopId === 'hub' || userLocation.isOutsideArea) {
    return {
      adjustedMinutes: bus.minutesFromMidnight,
      adjustedTimeStr: bus.timeStr,
      offsetMinutes: 0,
      matchesRouteStop: true,
      stopLabelMl: 'പ്രധാന സ്റ്റോപ്പ്',
    };
  }

  const { progress, distanceKm } = projectPointOntoRoute(
    route,
    userLocation.lat,
    userLocation.lng
  );

  // Only adjust time if the user/stop is within 2.5 km of this route corridor
  if (distanceKm > 2.5) {
    return {
      adjustedMinutes: bus.minutesFromMidnight,
      adjustedTimeStr: bus.timeStr,
      offsetMinutes: 0,
      matchesRouteStop: false,
      stopLabelMl: 'പ്രധാന സ്റ്റോപ്പ്',
    };
  }

  const offsetMinutes = Math.round(progress * route.avgDurationMin);
  const adjustedMinutes = bus.minutesFromMidnight + offsetMinutes;

  return {
    adjustedMinutes,
    adjustedTimeStr:
      offsetMinutes === 0 ? bus.timeStr : formatMinutesAs12h(adjustedMinutes),
    offsetMinutes,
    matchesRouteStop: true,
    stopLabelMl: userLocation.labelMl,
  };
}
