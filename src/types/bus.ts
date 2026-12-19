export type TabId = 'home' | 'routes' | 'map';

export type RouteId =
  | 'kottakkadavu'
  | 'chemmad'
  | 'university'
  | 'feroke_mookkathukadavu'
  | 'athani'
  | 'kondotty_pallikkal'
  | 'feroke_ramanattukara'
  | 'kozhikode'
  | 'parappanangadi'
  | 'kadalundi';

export interface LatLngTuple {
  lat: number;
  lng: number;
  labelMl?: string;
  labelEn?: string;
}

export interface RouteInfo {
  id: RouteId;
  nameMl: string;
  nameEn: string;
  shortMl: string;
  directionLabelMl: string;
  waypoints: LatLngTuple[];
  avgDurationMin: number;
}

export interface BusStopTiming {
  place: string;
  timeStr?: string;
  minutesFromMidnight?: number;
}

export interface BusScheduleItem {
  id: string;
  routeId: RouteId;
  busName: string;
  busNameEn?: string;
  timeStr: string; // e.g., "6:45 AM"
  minutesFromMidnight: number;
  startPlace?: string;
  stops?: BusStopTiming[];
  endPlace?: string;
  endTimeStr?: string;
  endMinutesFromMidnight?: number;
  note?: string;
}

export type BusStatusType = 'on_time' | 'late_5' | 'late_10' | 'passed' | 'cancelled';

export interface CrowdsourcedReport {
  id: string;
  busId: string;
  busName: string;
  routeId: RouteId;
  status: BusStatusType;
  timestamp: number; // epoch ms
  reporterLat?: number;
  reporterLng?: number;
  isSimulatedGps?: boolean;
}

export interface SharedRideState {
  active: boolean;
  busId: string | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  isSimulated: boolean;
  startedAt: number | null;
  lastUpdatedAt: number | null;
  errorMsg: string | null;
}

export type LocationMode = 'hub' | 'gps' | 'stop';

export interface LocalStopOption {
  id: string;
  labelMl: string;
  labelEn: string;
  lat: number;
  lng: number;
}

export interface AdminBusStopItem {
  id: string;
  nameMl: string;
  nameEn?: string;
}

export interface UserLocationState {
  mode: LocationMode;
  stopId: string | null;
  labelMl: string;
  labelEn: string;
  lat: number;
  lng: number;
  isOutsideArea: boolean;
  isDetecting: boolean;
  errorMsg: string | null;
}

export interface AdjustedBusTiming {
  adjustedMinutes: number;
  adjustedTimeStr: string;
  offsetMinutes: number;
  matchesRouteStop: boolean;
  stopLabelMl: string;
}

export interface AppReleaseConfig {
  webVersion: string;
  kodularVersionCode: number;
  kodularVersionName: string;
  apkDownloadUrl: string;
  githubRepo?: string;
  whatsappNumber?: string;
  releaseNotesMl: string;
  releaseNotesEn: string;
  isMandatory: boolean;
  updatedAtMs?: number;
}

export interface GithubUpdateInfo {
  repo: string;
  latestVersion: string;
  releaseTitle: string;
  releaseNotes: string;
  apkDownloadUrl: string | null;
  kodularVersionCode: number | null;
  releaseHtmlUrl: string;
  publishedAt: string | null;
  source: 'release' | 'version_json';
}

export interface CloudLiveRide {
  busId: string;
  busName: string;
  routeId: RouteId;
  lat: number;
  lng: number;
  isSimulated: boolean;
  active: boolean;
  updatedAtMs: number;
}

export interface LiveBusRecord {
  busId: string;
  busName: string;
  lat: number;
  lng: number;
  isActive: boolean;
  lastUpdatedMs: number;
  contributorCount: number;
}

export interface AutoRideTelemetry {
  bus: BusScheduleItem;
  route: RouteInfo;
  progress: number;
  distanceFromRouteKm: number;
  speedKmh: number | null;
  delayMinutes: number;
  derivedStatus: BusStatusType;
  currentStopMl: string;
  nextStopMl: string;
  nextStopEtaMin: number;
  nextStopTimeStr: string;
  finalStopEtaMin: number;
  finalStopTimeStr: string;
  isAutoDetected: boolean;
}

export type CommuterTipCategory = 'new_timing' | 'timing_change' | 'route_info' | 'other';

export interface CommuterTip {
  id: string;
  category: CommuterTipCategory;
  routeId: RouteId | 'general';
  busName: string;
  suggestedTime: string;
  message: string;
  senderName: string;
  status: 'new' | 'reviewed';
  timestamp: number;
}



