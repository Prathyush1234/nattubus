import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AdminBusStopItem,
  AppReleaseConfig,
  BusScheduleItem,
  CloudLiveRide,
  CommuterTip,
  CommuterTipCategory,
  CrowdsourcedReport,
  RouteId,
} from './types/bus';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInAdminWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInAdminWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    throw new Error('ഇമെയിലും പാസ്‌വേഡും നൽകുക · Please enter both email and password.');
  }
  const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return result.user;
}

export async function sendAdminVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('ആദ്യം സൈൻ-ഇൻ ചെയ്യുക · Please sign in first.');
  }
  await sendEmailVerification(auth.currentUser);
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'തെറ്റായ ഇമെയിൽ അല്ലെങ്കിൽ പാസ്‌വേഡ് · Invalid email or password.';
    case 'auth/invalid-email':
      return 'ശരിയായ ഇമെയിൽ വിലാസം നൽകുക · Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'കൂടുതൽ തവണ ശ്രമിച്ചു — കുറച്ചു കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കുക · Too many attempts. Please wait and try again.';
    case 'auth/network-request-failed':
      return 'നെറ്റ്‌വർക്ക് തകരാർ — ഇന്റർനെറ്റ് കണക്ഷൻ പരിശോധിക്കുക · Network error. Please check your connection.';
    case 'auth/operation-not-allowed':
      return 'Firebase Console-ൽ Email/Password സൈൻ-ഇൻ ഓൺ ആക്കിയിട്ടില്ല · Email/Password sign-in is not enabled in Firebase Console.';
    case 'auth/user-disabled':
      return 'ഈ അക്കൗണ്ട് നിർത്തിവച്ചിരിക്കുന്നു · This user account is disabled.';
    case 'auth/popup-blocked':
    case 'auth/cancelled-popup-request':
    case 'auth/operation-not-supported-in-this-environment':
      return 'Google പോപ്പ്-അപ്പ് ബ്ലോക്ക് ചെയ്തു — താഴെയുള്ള Email & Password ഉപയോഗിക്കുക · Google popup blocked. Use Email & Password below.';
    case 'auth/popup-closed-by-user':
      return 'Google സൈൻ-ഇൻ റദ്ദാക്കി · Google sign-in was cancelled.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'സൈൻ-ഇൻ പരാജയപ്പെട്ടു · Sign-in failed. Please try again.';
  }
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

function sanitizeScheduleItem(item: BusScheduleItem): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: item.id,
    routeId: item.routeId,
    busName: item.busName,
    timeStr: item.timeStr,
    minutesFromMidnight: item.minutesFromMidnight,
  };
  if (item.busNameEn && item.busNameEn.trim()) {
    clean.busNameEn = item.busNameEn.trim();
  }
  if (item.startPlace && item.startPlace.trim()) {
    clean.startPlace = item.startPlace.trim().slice(0, 80);
  }
  if (Array.isArray(item.stops) && item.stops.length > 0) {
    const cleanStops = item.stops
      .filter((s) => s && typeof s.place === 'string' && s.place.trim().length > 0)
      .slice(0, 30)
      .map((s) => {
        const stopObj: Record<string, string | number> = {
          place: s.place.trim().slice(0, 80),
        };
        if (s.timeStr && s.timeStr.trim()) {
          stopObj.timeStr = s.timeStr.trim().slice(0, 24);
        }
        if (typeof s.minutesFromMidnight === 'number' && Number.isFinite(s.minutesFromMidnight)) {
          stopObj.minutesFromMidnight = s.minutesFromMidnight;
        }
        return stopObj;
      });
    if (cleanStops.length > 0) {
      clean.stops = cleanStops;
    }
  }
  if (item.endPlace && item.endPlace.trim()) {
    clean.endPlace = item.endPlace.trim().slice(0, 80);
  }
  if (item.endTimeStr && item.endTimeStr.trim()) {
    clean.endTimeStr = item.endTimeStr.trim().slice(0, 24);
  }
  if (typeof item.endMinutesFromMidnight === 'number' && Number.isFinite(item.endMinutesFromMidnight)) {
    clean.endMinutesFromMidnight = item.endMinutesFromMidnight;
  }
  if (item.note && item.note.trim()) {
    clean.note = item.note.trim();
  }
  return clean;
}

export function subscribeSchedules(
  onUpdate: (items: BusScheduleItem[], version: number) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'app_config/schedules';
  return onSnapshot(
    doc(db, 'app_config', 'schedules'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (Array.isArray(data?.items) && data.items.length > 0) {
        onUpdate(data.items as BusScheduleItem[], typeof data.version === 'number' ? data.version : 1);
      }
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function publishSchedulesToCloud(
  items: BusScheduleItem[],
  version: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Admin sign-in required to publish schedules');
  }
  const path = 'app_config/schedules';
  try {
    await setDoc(doc(db, 'app_config', 'schedules'), {
      items: items.slice(0, 300).map(sanitizeScheduleItem),
      version: Math.max(1, Math.floor(version)),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function sanitizeBusStopItem(item: AdminBusStopItem): Record<string, string> {
  const clean: Record<string, string> = {
    id: item.id.slice(0, 64),
    nameMl: item.nameMl.trim().slice(0, 80),
  };
  if (item.nameEn && item.nameEn.trim()) {
    clean.nameEn = item.nameEn.trim().slice(0, 80);
  }
  return clean;
}

export function subscribeBusStops(
  onUpdate: (stops: AdminBusStopItem[], version: number) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'app_config/bus_stops';
  return onSnapshot(
    doc(db, 'app_config', 'bus_stops'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (Array.isArray(data?.stops)) {
        const cleanStops: AdminBusStopItem[] = data.stops
          .filter(
            (s): s is Record<string, unknown> =>
              Boolean(s && typeof s === 'object' && typeof (s as { nameMl?: unknown }).nameMl === 'string')
          )
          .map((s, idx) => ({
            id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `stop-${idx}`,
            nameMl: String(s.nameMl).trim(),
            nameEn: typeof s.nameEn === 'string' && s.nameEn.trim() ? s.nameEn.trim() : undefined,
          }))
          .filter((s) => s.nameMl.length > 0);

        onUpdate(cleanStops, typeof data.version === 'number' ? data.version : 1);
      }
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function publishBusStopsToCloud(
  stops: AdminBusStopItem[],
  version: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Admin sign-in required to publish bus stops');
  }
  const path = 'app_config/bus_stops';
  try {
    await setDoc(doc(db, 'app_config', 'bus_stops'), {
      stops: stops
        .filter((s) => s.nameMl.trim().length > 0)
        .slice(0, 200)
        .map(sanitizeBusStopItem),
      version: Math.max(1, Math.floor(version)),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function normalizeGithubRepoField(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = trimmed.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const candidate = `${parts[0]}/${parts[1]}`;
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(candidate) ? candidate.slice(0, 120) : '';
}

function normalizeWhatsappField(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits.slice(0, 20);
}

export function subscribeReleaseConfig(
  onUpdate: (config: AppReleaseConfig) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'app_config/release';
  return onSnapshot(
    doc(db, 'app_config', 'release'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (!data) return;
      const updatedAtTs = data.updatedAt as Timestamp | undefined;
      onUpdate({
        webVersion: String(data.webVersion ?? '2.1.0'),
        kodularVersionCode: Number(data.kodularVersionCode ?? 1),
        kodularVersionName: String(data.kodularVersionName ?? '1.0.0'),
        apkDownloadUrl: String(data.apkDownloadUrl ?? ''),
        githubRepo: typeof data.githubRepo === 'string' ? data.githubRepo : '',
        whatsappNumber: typeof data.whatsappNumber === 'string' ? data.whatsappNumber : '',
        releaseNotesMl: String(data.releaseNotesMl ?? ''),
        releaseNotesEn: String(data.releaseNotesEn ?? ''),
        isMandatory: Boolean(data.isMandatory),
        updatedAtMs: updatedAtTs?.toMillis?.() ?? Date.now(),
      });
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function publishReleaseConfigToCloud(
  config: AppReleaseConfig
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Admin sign-in required to publish release updates');
  }
  const path = 'app_config/release';
  try {
    await setDoc(doc(db, 'app_config', 'release'), {
      webVersion: config.webVersion.trim().slice(0, 32),
      kodularVersionCode: Math.max(1, Math.floor(config.kodularVersionCode)),
      kodularVersionName: config.kodularVersionName.trim().slice(0, 32),
      apkDownloadUrl: config.apkDownloadUrl.trim().slice(0, 500),
      githubRepo: normalizeGithubRepoField(config.githubRepo),
      whatsappNumber: normalizeWhatsappField(config.whatsappNumber),
      releaseNotesMl: config.releaseNotesMl.trim().slice(0, 300),
      releaseNotesEn: config.releaseNotesEn.trim().slice(0, 300),
      isMandatory: Boolean(config.isMandatory),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeReports(
  onUpdate: (reports: CrowdsourcedReport[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'reports';
  const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items: CrowdsourcedReport[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          busId: String(data.busId),
          busName: String(data.busName),
          routeId: data.routeId as RouteId,
          status: data.status,
          timestamp: Number(data.timestamp),
          reporterLat: typeof data.reporterLat === 'number' ? data.reporterLat : undefined,
          reporterLng: typeof data.reporterLng === 'number' ? data.reporterLng : undefined,
          isSimulatedGps: typeof data.isSimulatedGps === 'boolean' ? data.isSimulatedGps : undefined,
        };
      });
      onUpdate(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function addReportToCloud(report: CrowdsourcedReport): Promise<void> {
  const path = `reports/${report.id}`;
  const payload: Record<string, unknown> = {
    busId: report.busId.slice(0, 128),
    busName: report.busName.slice(0, 80),
    routeId: report.routeId,
    status: report.status,
    timestamp: Math.floor(report.timestamp),
    createdAt: serverTimestamp(),
  };
  if (
    typeof report.reporterLat === 'number' &&
    report.reporterLat >= 8 &&
    report.reporterLat <= 13
  ) {
    payload.reporterLat = report.reporterLat;
  }
  if (
    typeof report.reporterLng === 'number' &&
    report.reporterLng >= 74 &&
    report.reporterLng <= 78
  ) {
    payload.reporterLng = report.reporterLng;
  }
  if (typeof report.isSimulatedGps === 'boolean') {
    payload.isSimulatedGps = report.isSimulatedGps;
  }

  try {
    await setDoc(doc(db, 'reports', report.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeLiveRides(
  onUpdate: (rides: CloudLiveRide[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'live_rides';
  const q = query(collection(db, path), where('active', '==', true), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const rides: CloudLiveRide[] = snap.docs
        .map((d) => {
          const data = d.data();
          const ts = data.updatedAt as Timestamp | undefined;
          return {
            busId: String(data.busId),
            busName: String(data.busName),
            routeId: data.routeId as RouteId,
            lat: Number(data.lat),
            lng: Number(data.lng),
            isSimulated: Boolean(data.isSimulated),
            active: Boolean(data.active),
            updatedAtMs: ts?.toMillis?.() ?? now,
          };
        })
        // Ignore stale live rides older than 90 minutes
        .filter((r) => now - r.updatedAtMs <= 90 * 60 * 1000);
      onUpdate(rides);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function upsertLiveRideToCloud(ride: {
  busId: string;
  busName: string;
  routeId: RouteId;
  lat: number;
  lng: number;
  isSimulated: boolean;
  active: boolean;
}): Promise<void> {
  if (ride.lat < 8 || ride.lat > 13 || ride.lng < 74 || ride.lng > 78) return;
  const path = `live_rides/${ride.busId}`;
  try {
    await setDoc(doc(db, 'live_rides', ride.busId), {
      busId: ride.busId.slice(0, 128),
      busName: ride.busName.slice(0, 80),
      routeId: ride.routeId,
      lat: ride.lat,
      lng: ride.lng,
      isSimulated: ride.isSimulated,
      active: ride.active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitCommuterTipToCloud(tip: CommuterTip): Promise<void> {
  const path = `commuter_tips/${tip.id}`;
  try {
    await setDoc(doc(db, 'commuter_tips', tip.id), {
      category: tip.category,
      routeId: tip.routeId,
      busName: tip.busName.trim().slice(0, 80),
      suggestedTime: tip.suggestedTime.trim().slice(0, 32),
      message: tip.message.trim().slice(0, 600),
      senderName: tip.senderName.trim().slice(0, 80),
      status: 'new',
      timestamp: Math.floor(tip.timestamp),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeCommuterTips(
  onUpdate: (tips: CommuterTip[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'commuter_tips';
  const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const tips: CommuterTip[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          category: (data.category ?? 'other') as CommuterTipCategory,
          routeId: (data.routeId ?? 'general') as RouteId | 'general',
          busName: String(data.busName ?? ''),
          suggestedTime: String(data.suggestedTime ?? ''),
          message: String(data.message ?? ''),
          senderName: String(data.senderName ?? ''),
          status: data.status === 'reviewed' ? 'reviewed' : 'new',
          timestamp: Number(data.timestamp ?? Date.now()),
        };
      });
      onUpdate(tips);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function markCommuterTipReviewed(tipId: string): Promise<void> {
  const path = `commuter_tips/${tipId}`;
  try {
    await updateDoc(doc(db, 'commuter_tips', tipId), { status: 'reviewed' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCommuterTip(tipId: string): Promise<void> {
  const path = `commuter_tips/${tipId}`;
  try {
    await deleteDoc(doc(db, 'commuter_tips', tipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
