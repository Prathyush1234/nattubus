import {
  AutoRideTelemetry,
  BusScheduleItem,
  BusStatusType,
  RouteId,
  RouteInfo,
} from '../types/bus';
import { formatMinutesAs12h, haversineKm, projectPointOntoRoute } from './location';

export interface GpsSample {
  lat: number;
  lng: number;
  timestamp: number;
  speedMs: number | null;
}

export function computeSpeedKmh(prev: GpsSample | null, curr: GpsSample): number | null {
  if (curr.speedMs !== null && Number.isFinite(curr.speedMs) && curr.speedMs >= 0) {
    return Math.round(curr.speedMs * 3.6);
  }
  if (!prev) return null;
  const dtHours = (curr.timestamp - prev.timestamp) / 3600000;
  if (dtHours <= 0.0005 || dtHours > 0.25) return null;
  const distKm = haversineKm(prev.lat, prev.lng, curr.lat, curr.lng);
  const kmh = distKm / dtHours;
  if (!Number.isFinite(kmh) || kmh > 130) return null;
  return Math.round(kmh);
}

export function deriveStatusFromDelay(delayMinutes: number): BusStatusType {
  if (delayMinutes >= 9) return 'late_10';
  if (delayMinutes >= 4) return 'late_5';
  return 'on_time';
}

export function evaluateBusTelemetry(
  bus: BusScheduleItem,
  route: RouteInfo,
  lat: number,
  lng: number,
  currentMinutes: number,
  speedKmh: number | null,
  isAutoDetected: boolean
): AutoRideTelemetry {
  const { progress, distanceKm } = projectPointOntoRoute(route, lat, lng);
  const wps = route.waypoints;
  const totalSegments = Math.max(1, wps.length - 1);

  const expectedScheduledAtPoint = Math.round(
    bus.minutesFromMidnight + progress * route.avgDurationMin
  );
  const delayMinutes = currentMinutes - expectedScheduledAtPoint;
  const derivedStatus = deriveStatusFromDelay(delayMinutes);

  const currentIdx = Math.min(wps.length - 1, Math.round(progress * totalSegments));
  const nextIdx = Math.min(wps.length - 1, Math.floor(progress * totalSegments) + 1);

  const currentStopMl = wps[currentIdx]?.labelMl ?? 'യാത്രയിൽ';
  const nextStopMl = wps[nextIdx]?.labelMl ?? route.shortMl;

  const nextProgress = nextIdx / totalSegments;
  const remainingToNext = Math.max(0, nextProgress - progress);
  const nextStopEtaMin =
    progress >= 0.98
      ? 0
      : Math.max(1, Math.round(remainingToNext * route.avgDurationMin));

  const remainingToEnd = Math.max(0, 1 - progress);
  const finalStopEtaMin =
    progress >= 0.98
      ? 0
      : Math.max(1, Math.round(remainingToEnd * route.avgDurationMin));

  return {
    bus,
    route,
    progress,
    distanceFromRouteKm: distanceKm,
    speedKmh,
    delayMinutes,
    derivedStatus,
    currentStopMl,
    nextStopMl,
    nextStopEtaMin,
    nextStopTimeStr: formatMinutesAs12h(currentMinutes + nextStopEtaMin),
    finalStopEtaMin,
    finalStopTimeStr: formatMinutesAs12h(currentMinutes + finalStopEtaMin),
    isAutoDetected,
  };
}

/**
 * Automatically detects which scheduled bus the user is most likely riding
 * based on GPS corridor proximity, moving speed, and live schedule window.
 */
export function detectLikelyRidingBus(
  schedules: BusScheduleItem[],
  routeMap: Record<RouteId, RouteInfo>,
  lat: number,
  lng: number,
  currentMinutes: number,
  speedKmh: number | null
): AutoRideTelemetry | null {
  // Require either bus-like movement (>= 10 km/h) or close corridor match
  const isMovingLikeBus = speedKmh !== null && speedKmh >= 10;

  let bestScore = Infinity;
  let bestTelemetry: AutoRideTelemetry | null = null;

  for (const bus of schedules) {
    const route = routeMap[bus.routeId];
    if (!route) continue;

    // Candidate must be within active trip window (-8 min before start .. +20 min after end)
    const elapsed = currentMinutes - bus.minutesFromMidnight;
    if (elapsed < -8 || elapsed > route.avgDurationMin + 20) continue;

    const telemetry = evaluateBusTelemetry(
      bus,
      route,
      lat,
      lng,
      currentMinutes,
      speedKmh,
      true
    );

    // Must be within 0.8 km of route polyline (or 1.2 km if speed confirms bus movement)
    const maxCorridorKm = isMovingLikeBus ? 1.2 : 0.45;
    if (telemetry.distanceFromRouteKm > maxCorridorKm) continue;

    // Avoid matching stationary users sitting right at the hub unless moving along route
    if (telemetry.progress < 0.04 && !isMovingLikeBus) continue;

    // Delay plausibility window (-10m early .. +25m late)
    if (telemetry.delayMinutes < -10 || telemetry.delayMinutes > 25) continue;

    // Lower score = stronger match (combines spatial distance and schedule closeness)
    const score =
      telemetry.distanceFromRouteKm * 20 + Math.abs(telemetry.delayMinutes);

    if (score < bestScore) {
      bestScore = score;
      bestTelemetry = telemetry;
    }
  }

  return bestTelemetry;
}
