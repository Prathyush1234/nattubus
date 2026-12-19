import { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Cloud,
  Eye,
  EyeOff,
  GitBranch,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ADMIN_EMAIL,
  CURRENT_WEB_VERSION,
  DEFAULT_GITHUB_REPO,
  DEFAULT_WHATSAPP_NUMBER,
} from '../constants/version';
import { parseTimeToMinutes, ROUTE_MAP, ROUTES } from '../data/busSchedules';
import { auth, formatFirebaseAuthError, sendAdminVerificationEmail } from '../firebase';
import { AdminBusStopItem, AppReleaseConfig, BusScheduleItem, BusStopTiming, RouteId } from '../types/bus';
import { fetchLatestGithubUpdate, normalizeGithubRepo } from '../utils/githubUpdates';
import { formatTime12hFrom24h, formatTime12hTo24h } from '../utils/time';

interface DraftStopRow {
  uid: string;
  placeChoice: string;
  customPlace: string;
  time24: string;
}

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedules: BusScheduleItem[];
  onAddBus: (item: Omit<BusScheduleItem, 'id'>) => void;
  onUpdateBus: (item: BusScheduleItem) => void;
  onDeleteBus: (id: string) => void;
  onResetDefaults: () => void;
  adminBusStops: AdminBusStopItem[];
  onAddBusStop: (stop: Omit<AdminBusStopItem, 'id'>) => void;
  onDeleteBusStop: (id: string) => void;
  adminUser: User | null;
  onSignInAdmin: () => Promise<void>;
  onSignInWithEmail: (email: string, password: string) => Promise<void>;
  onSignOutAdmin: () => Promise<void>;
  onSyncAllSchedulesToCloud: () => Promise<void>;
  releaseConfig: AppReleaseConfig | null;
  onPublishReleaseConfig: (config: AppReleaseConfig) => Promise<void>;
  whatsappNumber?: string;
  onSaveWhatsappNumber: (whatsappNumber: string) => Promise<void>;
}

const ADMIN_PIN = '472544';

const START_PLACE_OPTIONS: { value: string; label: string }[] = [
  { value: 'കോട്ടക്കടവ്', label: 'കോട്ടക്കടവ് (Kottakkadavu)' },
  { value: 'പ്രധാന സ്റ്റോപ്പ് (വള്ളിക്കുന്ന്)', label: 'പ്രധാന സ്റ്റോപ്പ് (വള്ളിക്കുന്ന് / അരിയല്ലൂർ)' },
  { value: 'അരിയല്ലൂർ', label: 'അരിയല്ലൂർ (Ariyallur)' },
  { value: 'ചെമ്മാട്', label: 'ചെമ്മാട് (Chemmad)' },
  { value: 'യൂണിവേഴ്സിറ്റി', label: 'യൂണിവേഴ്സിറ്റി (University)' },
  { value: 'ഫറോക്ക്', label: 'ഫറോക്ക് (Feroke)' },
  { value: 'അത്താണി', label: 'അത്താണി (Athani)' },
  { value: 'കൊണ്ടോട്ടി', label: 'കൊണ്ടോട്ടി (Kondotty)' },
  { value: 'കോഴിക്കോട്', label: 'കോഴിക്കോട് (Kozhikode)' },
  { value: 'പരപ്പനങ്ങാടി', label: 'പരപ്പനങ്ങാടി (Parappanangadi)' },
  { value: 'കടലുണ്ടി', label: 'കടലുണ്ടി (Kadalundi)' },
  { value: 'രാമനാട്ടുകര', label: 'രാമനാട്ടുകര (Ramanattukara)' },
  { value: 'മൂക്കത്തുകടവ്', label: 'മൂക്കത്തുകടവ് (Mookkathukadavu)' },
];

export function AdminModal({
  isOpen,
  onClose,
  schedules,
  onAddBus,
  onUpdateBus,
  onDeleteBus,
  onResetDefaults,
  adminBusStops,
  onAddBusStop,
  onDeleteBusStop,
  adminUser,
  onSignInAdmin,
  onSignInWithEmail,
  onSignOutAdmin,
  onSyncAllSchedulesToCloud,
  releaseConfig,
  onPublishReleaseConfig,
  whatsappNumber: propWhatsappNumber,
  onSaveWhatsappNumber,
}: AdminModalProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [adminSection, setAdminSection] = useState<'schedules' | 'stops' | 'updates'>('schedules');
  const [newStopNameMl, setNewStopNameMl] = useState('');
  const [newStopNameEn, setNewStopNameEn] = useState('');
  const [isBusyCloud, setIsBusyCloud] = useState(false);
  const [cloudStatusMsg, setCloudStatusMsg] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authErrorMsg, setAuthErrorMsg] = useState<string | null>(null);
  const [isEmailVerifiedLocal, setIsEmailVerifiedLocal] = useState<boolean>(
    Boolean(adminUser?.emailVerified)
  );

  // Add form state: Start Place + Start Time, Bus Name, Next Stops..., Finishing Stop + Finish Time
  const [newStartPlaceChoice, setNewStartPlaceChoice] = useState<string>('കോട്ടക്കടവ്');
  const [newCustomStartPlace, setNewCustomStartPlace] = useState('');
  const [newTime24, setNewTime24] = useState('08:30');
  const [newBusName, setNewBusName] = useState('');
  const [newStops, setNewStops] = useState<DraftStopRow[]>([]);
  const [newEndChoice, setNewEndChoice] = useState<string>('kozhikode');
  const [newRoute, setNewRoute] = useState<RouteId>('kozhikode');
  const [newCustomEndPlace, setNewCustomEndPlace] = useState('');
  const [newEndTime24, setNewEndTime24] = useState('');
  const [newNote, setNewNote] = useState('');

  // List filter state
  const [filterRoute, setFilterRoute] = useState<RouteId | 'all'>('all');
  const [searchText, setSearchText] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRoute, setEditRoute] = useState<RouteId>('kottakkadavu');
  const [editStartPlace, setEditStartPlace] = useState('');
  const [editStops, setEditStops] = useState<DraftStopRow[]>([]);
  const [editEndPlace, setEditEndPlace] = useState('');
  const [editBusName, setEditBusName] = useState('');
  const [editTime24, setEditTime24] = useState('08:00');
  const [editEndTime24, setEditEndTime24] = useState('');
  const [editNote, setEditNote] = useState('');

  const [confirmReset, setConfirmReset] = useState(false);

  // Release / Kodular update & WhatsApp publisher state
  const [webVersion, setWebVersion] = useState(releaseConfig?.webVersion ?? CURRENT_WEB_VERSION);
  const [kodularVersionCode, setKodularVersionCode] = useState(
    String(releaseConfig?.kodularVersionCode ?? 1)
  );
  const [kodularVersionName, setKodularVersionName] = useState(
    releaseConfig?.kodularVersionName ?? '1.0.0'
  );
  const [apkDownloadUrl, setApkDownloadUrl] = useState(releaseConfig?.apkDownloadUrl ?? '');
  const [githubRepo, setGithubRepo] = useState(
    releaseConfig?.githubRepo ?? DEFAULT_GITHUB_REPO
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    releaseConfig?.whatsappNumber ?? propWhatsappNumber ?? DEFAULT_WHATSAPP_NUMBER
  );
  const [isCheckingGithub, setIsCheckingGithub] = useState(false);
  const [releaseNotesMl, setReleaseNotesMl] = useState(
    releaseConfig?.releaseNotesMl ?? 'പുതിയ ബസ് സമയങ്ങളും വേഗതയുള്ള മാപ്പും'
  );
  const [releaseNotesEn, setReleaseNotesEn] = useState(
    releaseConfig?.releaseNotesEn ?? 'Updated bus timings and performance improvements'
  );
  const [isMandatory, setIsMandatory] = useState(releaseConfig?.isMandatory ?? false);

  useEffect(() => {
    if (!releaseConfig) return;
    setWebVersion(releaseConfig.webVersion);
    setKodularVersionCode(String(releaseConfig.kodularVersionCode));
    setKodularVersionName(releaseConfig.kodularVersionName);
    setApkDownloadUrl(releaseConfig.apkDownloadUrl);
    if (releaseConfig.githubRepo !== undefined) {
      setGithubRepo(releaseConfig.githubRepo || DEFAULT_GITHUB_REPO);
    }
    if (releaseConfig.whatsappNumber !== undefined) {
      setWhatsappNumber(releaseConfig.whatsappNumber || propWhatsappNumber || DEFAULT_WHATSAPP_NUMBER);
    }
    setReleaseNotesMl(releaseConfig.releaseNotesMl);
    setReleaseNotesEn(releaseConfig.releaseNotesEn);
    setIsMandatory(releaseConfig.isMandatory);
  }, [releaseConfig, propWhatsappNumber]);

  useEffect(() => {
    setIsEmailVerifiedLocal(Boolean(adminUser?.emailVerified));
  }, [adminUser]);

  const isAuthorizedAdminEmail = Boolean(
    adminUser?.email && adminUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return schedules
      .filter((b) => {
        if (filterRoute !== 'all' && b.routeId !== filterRoute) return false;
        if (!q) return true;
        return (
          b.busName.toLowerCase().includes(q) ||
          (b.busNameEn && b.busNameEn.toLowerCase().includes(q)) ||
          b.timeStr.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.minutesFromMidnight - b.minutesFromMidnight);
  }, [schedules, filterRoute, searchText]);

  const placeOptionValues = useMemo(() => {
    const set = new Set<string>();
    for (const s of adminBusStops) {
      if (s.nameMl.trim()) set.add(s.nameMl.trim());
    }
    for (const p of START_PLACE_OPTIONS) {
      set.add(p.value);
    }
    return set;
  }, [adminBusStops]);

  if (!isOpen) return null;

  const makeBlankStopRow = (): DraftStopRow => {
    const defaultPlace =
      adminBusStops[0]?.nameMl?.trim() || START_PLACE_OPTIONS[0]?.value || '';
    return {
      uid: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      placeChoice: defaultPlace || '__custom__',
      customPlace: '',
      time24: '',
    };
  };

  const resolveDraftStops = (rows: DraftStopRow[]): BusStopTiming[] => {
    return rows
      .map((row): BusStopTiming | null => {
        const place =
          row.placeChoice === '__custom__' ? row.customPlace.trim() : row.placeChoice.trim();
        if (!place) return null;
        const timeStr = row.time24.trim() ? formatTime12hFrom24h(row.time24.trim()) : undefined;
        return {
          place,
          timeStr,
          minutesFromMidnight: timeStr ? parseTimeToMinutes(timeStr) : undefined,
        };
      })
      .filter((s): s is BusStopTiming => s !== null);
  };

  const handleUnlock = (e: FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === ADMIN_PIN) {
      setIsUnlocked(true);
      setPinError('');
      setPinInput('');
    } else {
      setPinError('തെറ്റായ പിൻ · Incorrect PIN');
    }
  };

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = newBusName.trim();
    if (!trimmedName || !newTime24) return;
    const resolvedStartPlace =
      newStartPlaceChoice === '__custom__'
        ? newCustomStartPlace.trim()
        : newStartPlaceChoice.trim();

    let resolvedRouteId: RouteId = newRoute;
    let resolvedEndPlace = ROUTE_MAP[newRoute].nameMl;

    if (newEndChoice === '__custom__') {
      resolvedRouteId = newRoute;
      resolvedEndPlace = newCustomEndPlace.trim() || ROUTE_MAP[newRoute].nameMl;
    } else if (newEndChoice.startsWith('stop:')) {
      resolvedRouteId = newRoute;
      resolvedEndPlace = newEndChoice.slice(5).trim() || ROUTE_MAP[newRoute].nameMl;
    } else {
      resolvedRouteId = newEndChoice as RouteId;
      resolvedEndPlace = ROUTE_MAP[resolvedRouteId]?.nameMl ?? newRoute;
    }

    const timeStr = formatTime12hFrom24h(newTime24);
    const endTimeStr = newEndTime24 ? formatTime12hFrom24h(newEndTime24) : undefined;
    const resolvedStops = resolveDraftStops(newStops);

    onAddBus({
      routeId: resolvedRouteId,
      busName: trimmedName,
      busNameEn: trimmedName,
      timeStr,
      minutesFromMidnight: parseTimeToMinutes(timeStr),
      startPlace: resolvedStartPlace || undefined,
      stops: resolvedStops.length > 0 ? resolvedStops : undefined,
      endPlace: resolvedEndPlace || undefined,
      endTimeStr,
      endMinutesFromMidnight: endTimeStr ? parseTimeToMinutes(endTimeStr) : undefined,
      note: newNote.trim() ? newNote.trim() : undefined,
    });
    setNewBusName('');
    setNewCustomStartPlace('');
    setNewStops([]);
    setNewCustomEndPlace('');
    setNewEndTime24('');
    setNewNote('');
  };

  const startEdit = (bus: BusScheduleItem) => {
    setEditingId(bus.id);
    setEditRoute(bus.routeId);
    setEditStartPlace(bus.startPlace ?? '');
    setEditStops(
      (bus.stops ?? []).map((s, idx) => {
        const cleanPlace = s.place.trim();
        const matchesKnown = placeOptionValues.has(cleanPlace);
        return {
          uid: `edit-stop-${bus.id}-${idx}-${Date.now()}`,
          placeChoice: matchesKnown ? cleanPlace : '__custom__',
          customPlace: matchesKnown ? '' : cleanPlace,
          time24: s.timeStr ? formatTime12hTo24h(s.timeStr) : '',
        };
      })
    );
    setEditEndPlace(bus.endPlace ?? ROUTE_MAP[bus.routeId]?.nameMl ?? '');
    setEditBusName(bus.busName);
    setEditTime24(formatTime12hTo24h(bus.timeStr));
    setEditEndTime24(bus.endTimeStr ? formatTime12hTo24h(bus.endTimeStr) : '');
    setEditNote(bus.note ?? '');
  };

  const saveEdit = (bus: BusScheduleItem) => {
    const trimmedName = editBusName.trim();
    if (!trimmedName || !editTime24) return;
    const timeStr = formatTime12hFrom24h(editTime24);
    const endTimeStr = editEndTime24.trim() ? formatTime12hFrom24h(editEndTime24.trim()) : undefined;
    const resolvedStops = resolveDraftStops(editStops);
    onUpdateBus({
      ...bus,
      routeId: editRoute,
      busName: trimmedName,
      busNameEn: bus.busNameEn ?? trimmedName,
      timeStr,
      minutesFromMidnight: parseTimeToMinutes(timeStr),
      startPlace: editStartPlace.trim() ? editStartPlace.trim() : undefined,
      stops: resolvedStops.length > 0 ? resolvedStops : undefined,
      endPlace: editEndPlace.trim() ? editEndPlace.trim() : undefined,
      endTimeStr,
      endMinutesFromMidnight: endTimeStr ? parseTimeToMinutes(endTimeStr) : undefined,
      note: editNote.trim() ? editNote.trim() : undefined,
    });
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
    >
      <div className="w-full sm:max-w-3xl max-h-[92vh] bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-stone-100 dark:bg-zinc-800 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="admin-modal-title"
                className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-100 truncate"
              >
                അഡ്മിൻ പാനൽ · Admin Schedule Manager
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                Add, edit, or delete local bus timings
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin panel"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-200 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!isUnlocked ? (
          <form onSubmit={handleUnlock} className="p-6 sm:p-8 space-y-5 max-w-md mx-auto w-full">
            <div className="space-y-1.5 text-center">
              <h3 className="text-lg font-bold text-stone-900 dark:text-zinc-100">
                അഡ്മിൻ പിൻ നൽകുക · Enter Admin PIN
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400">
                ബസ് സമയവിവരങ്ങൾ തിരുത്താൻ സുരക്ഷാ പിൻ നൽകുക
              </p>
            </div>

            <div className="space-y-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••••"
                autoFocus
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-center font-mono-num text-lg tracking-widest text-stone-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              {pinError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center">
                  {pinError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors"
            >
              അൺലോക്ക് ചെയ്യുക · Unlock Admin Panel
            </button>
          </form>
        ) : (
          <>
            {/* Pinned Section Switcher: Bus Timings vs Bus Stops vs App Updates */}
            <div className="px-4 sm:px-6 py-2.5 border-b border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 shrink-0">
              <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-stone-200/70 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setAdminSection('schedules')}
                  className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors truncate ${
                    adminSection === 'schedules'
                      ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                      : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
                  }`}
                >
                  ബസ് സമയം · Timings
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSection('stops')}
                  className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors truncate ${
                    adminSection === 'stops'
                      ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                      : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">ബസ് സ്റ്റോപ്പ് ({adminBusStops.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSection('updates')}
                  className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    adminSection === 'updates'
                      ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                      : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">അപ്‌ഡേറ്റ് · Updates</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Cloud Sync & Admin Auth Status (Google for Chrome + Email/Password for Kodular WebView) */}
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-stone-900 dark:text-zinc-100">
                      {isAuthorizedAdminEmail
                        ? `ലൈവ് ക്ലൗഡ് സിങ്ക് സജീവം · Live Cloud Sync Active (${adminUser?.email})`
                        : 'എല്ലാ ഫോണുകളിലേക്കും അപ്‌ഡേറ്റ് എത്താൻ അഡ്മിൻ സൈൻ-ഇൻ ചെയ്യുക · Admin Sign-In'}
                    </div>
                    <p className="text-[11px] sm:text-xs text-stone-600 dark:text-zinc-400">
                      {isAuthorizedAdminEmail
                        ? 'നിങ്ങൾ വരുത്തുന്ന ബസ് സമയ മാറ്റങ്ങളും ആപ്പ് അപ്‌ഡേറ്റുകളും എല്ലാ ഉപയോക്താക്കൾക്കും തത്സമയം ലഭിക്കും.'
                        : adminUser
                          ? `Signed in as ${adminUser.email}. Cloud publish requires admin account (${ADMIN_EMAIL}).`
                          : `Chrome-ൽ Google വഴിയോ Kodular WebView-ൽ Email & Password വഴിയോ (${ADMIN_EMAIL}) സൈൻ-ഇൻ ചെയ്യാം.`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!adminUser ? (
                    <button
                      type="button"
                      disabled={isBusyCloud}
                      onClick={async () => {
                        setIsBusyCloud(true);
                        setCloudStatusMsg(null);
                        setAuthErrorMsg(null);
                        try {
                          await onSignInAdmin();
                          setLoginPassword('');
                        } catch (err) {
                          setAuthErrorMsg(formatFirebaseAuthError(err));
                        } finally {
                          setIsBusyCloud(false);
                        }
                      }}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Google Sign-In</span>
                    </button>
                  ) : (
                    <>
                      {isAuthorizedAdminEmail && isEmailVerifiedLocal && (
                        <button
                          type="button"
                          disabled={isBusyCloud}
                          onClick={async () => {
                            setIsBusyCloud(true);
                            setCloudStatusMsg(null);
                            setAuthErrorMsg(null);
                            try {
                              await onSyncAllSchedulesToCloud();
                              setCloudStatusMsg('എല്ലാ ഉപയോക്താക്കൾക്കുമായി സിങ്ക് ചെയ്തു · Synced!');
                            } catch (err) {
                              setAuthErrorMsg(formatFirebaseAuthError(err));
                            } finally {
                              setIsBusyCloud(false);
                            }
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sync Now</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthErrorMsg(null);
                          setCloudStatusMsg(null);
                          void onSignOutAdmin();
                        }}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign Out</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {!adminUser && (
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    setIsBusyCloud(true);
                    setCloudStatusMsg(null);
                    setAuthErrorMsg(null);
                    try {
                      await onSignInWithEmail(loginEmail, loginPassword);
                      setLoginPassword('');
                      setCloudStatusMsg('ഇമെയിൽ ലോഗിൻ വിജയകരം · Signed in successfully!');
                    } catch (err) {
                      setAuthErrorMsg(formatFirebaseAuthError(err));
                    } finally {
                      setIsBusyCloud(false);
                    }
                  }}
                  className="rounded-xl bg-white/90 dark:bg-zinc-900/90 border border-emerald-200/80 dark:border-zinc-800 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-semibold text-stone-700 dark:text-zinc-300 inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      <span>ഇമെയിൽ & പാസ്‌വേഡ് ലോഗിൻ · Email & Password (Kodular WebView)</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="admin-login-email" className="sr-only">
                        ഇമെയിൽ · Admin Email
                      </label>
                      <input
                        id="admin-login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder={ADMIN_EMAIL}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>

                    <div className="relative">
                      <label htmlFor="admin-login-password" className="sr-only">
                        പാസ്‌വേഡ് · Password
                      </label>
                      <input
                        id="admin-login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="പാസ്‌വേഡ് · Password"
                        className="w-full min-h-[44px] pl-3 pr-11 py-2 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] rounded-lg text-stone-500 dark:text-zinc-400 hover:text-stone-800 dark:hover:text-zinc-200 flex items-center justify-center"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isBusyCloud}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isBusyCloud
                        ? 'സൈൻ-ഇൻ ചെയ്യുന്നു... · Signing In...'
                        : 'ഇമെയിൽ വഴി സൈൻ-ഇൻ ചെയ്യുക · Sign In with Email'}
                    </span>
                  </button>
                </form>
              )}

              {adminUser && isAuthorizedAdminEmail && !isEmailVerifiedLocal && (
                <div
                  role="alert"
                  className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 space-y-2 text-xs text-amber-900 dark:text-amber-200"
                >
                  <p className="font-medium">
                    ക്ലൗഡ് സിങ്കിന് ഇമെയിൽ വെരിഫിക്കേഷൻ ആവശ്യമാണ് · Your email is not verified yet. Cloud publish rules require email verification.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusyCloud}
                      onClick={async () => {
                        setIsBusyCloud(true);
                        setAuthErrorMsg(null);
                        try {
                          await sendAdminVerificationEmail();
                          setCloudStatusMsg(
                            'വെരിഫിക്കേഷൻ ലിങ്ക് ഇമെയിലിലേക്ക് അയച്ചു! ഇൻബോക്സ് പരിശോധിക്കുക · Verification email sent!'
                          );
                        } catch (err) {
                          setAuthErrorMsg(formatFirebaseAuthError(err));
                        } finally {
                          setIsBusyCloud(false);
                        }
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold"
                    >
                      വെരിഫിക്കേഷൻ ലിങ്ക് അയയ്ക്കുക · Send Verification Link
                    </button>
                    <button
                      type="button"
                      disabled={isBusyCloud}
                      onClick={async () => {
                        setIsBusyCloud(true);
                        try {
                          await auth.currentUser?.reload();
                          setIsEmailVerifiedLocal(Boolean(auth.currentUser?.emailVerified));
                          if (auth.currentUser?.emailVerified) {
                            setCloudStatusMsg('ഇമെയിൽ വെരിഫൈ ചെയ്തു! · Email verified!');
                          }
                        } finally {
                          setIsBusyCloud(false);
                        }
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold"
                    >
                      പരിശോധിക്കുക · Refresh Status
                    </button>
                  </div>
                </div>
              )}

              {authErrorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{authErrorMsg}</span>
                </div>
              )}

              {cloudStatusMsg && (
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  {cloudStatusMsg}
                </p>
              )}
            </div>

            {adminSection === 'schedules' ? (
              <>
            {/* Add New Bus Form */}
            <form
              onSubmit={handleAddSubmit}
              className="rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                <span>പുതിയ ബസ് ചേർക്കുക · Add Bus Timing</span>
              </h3>

              <div className="space-y-3">
                {/* 1. Starting Place & Starting Time */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400">
                      1. സ്റ്റാർട്ട് ചെയ്യുന്ന സ്ഥലം · Starting Place
                    </label>
                    <select
                      value={newStartPlaceChoice}
                      onChange={(e) => setNewStartPlaceChoice(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                    >
                      {adminBusStops.length > 0 && (
                        <optgroup label="ചേർത്ത ബസ് സ്റ്റോപ്പുകൾ · Added Bus Stops">
                          {adminBusStops.map((s) => (
                            <option key={`start-stop-${s.id}`} value={s.nameMl}>
                              {s.nameMl}
                              {s.nameEn ? ` (${s.nameEn})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="പ്രധാന സ്ഥലങ്ങൾ · Common Places">
                        {START_PLACE_OPTIONS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </optgroup>
                      <option value="__custom__">മറ്റൊരു സ്ഥലം ടൈപ്പ് ചെയ്യുക · Custom Place...</option>
                    </select>
                    {newStartPlaceChoice === '__custom__' && (
                      <input
                        type="text"
                        required
                        value={newCustomStartPlace}
                        onChange={(e) => setNewCustomStartPlace(e.target.value)}
                        placeholder="ഉദാ: അരിയല്ലൂർ / താനൂർ"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-2">
                      2. സ്റ്റാർട്ട് ചെയ്യുന്ന സമയം · Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={newTime24}
                      onChange={(e) => setNewTime24(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                {/* 3. Bus Name */}
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    3. ബസിന്റെ പേര് · Bus Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newBusName}
                    onChange={(e) => setNewBusName(e.target.value)}
                    placeholder="ഉദാ: SMART / ബിസ്മില്ല"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                  />
                </div>

                {/* 4. Sequential Intermediate Stops Builder */}
                <div className="rounded-xl bg-white/70 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                      <span>ഇടയിലുള്ള സ്റ്റോപ്പുകൾ · Next Stops ({newStops.length})</span>
                    </span>
                  </div>

                  {newStops.length > 0 && (
                    <div className="space-y-2.5">
                      {newStops.map((stopRow, idx) => (
                        <div
                          key={stopRow.uid}
                          className="rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                              അടുത്ത സ്റ്റോപ്പ് {idx + 1} · Stop {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setNewStops((prev) => prev.filter((item) => item.uid !== stopRow.uid))
                              }
                              aria-label={`Remove stop ${idx + 1}`}
                              className="min-h-[32px] px-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>നീക്കുക</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="space-y-1.5">
                              <label className="block text-[11px] font-medium text-stone-500 dark:text-zinc-400">
                                സ്ഥലം · Stop Place
                              </label>
                              <select
                                value={stopRow.placeChoice}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setNewStops((prev) =>
                                    prev.map((item) =>
                                      item.uid === stopRow.uid
                                        ? { ...item, placeChoice: val }
                                        : item
                                    )
                                  );
                                }}
                                className="w-full min-h-[42px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                              >
                                {adminBusStops.length > 0 && (
                                  <optgroup label="ചേർത്ത ബസ് സ്റ്റോപ്പുകൾ · Added Bus Stops">
                                    {adminBusStops.map((s) => (
                                      <option key={`${stopRow.uid}-${s.id}`} value={s.nameMl}>
                                        {s.nameMl}
                                        {s.nameEn ? ` (${s.nameEn})` : ''}
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                                <optgroup label="പ്രധാന സ്ഥലങ്ങൾ · Common Places">
                                  {START_PLACE_OPTIONS.map((p) => (
                                    <option key={`${stopRow.uid}-${p.value}`} value={p.value}>
                                      {p.label}
                                    </option>
                                  ))}
                                </optgroup>
                                <option value="__custom__">
                                  മറ്റൊരു സ്ഥലം ടൈപ്പ് ചെയ്യുക · Custom Stop...
                                </option>
                              </select>
                              {stopRow.placeChoice === '__custom__' && (
                                <input
                                  type="text"
                                  required
                                  value={stopRow.customPlace}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setNewStops((prev) =>
                                      prev.map((item) =>
                                        item.uid === stopRow.uid
                                          ? { ...item, customPlace: val }
                                          : item
                                      )
                                    );
                                  }}
                                  placeholder="സ്റ്റോപ്പിന്റെ പേര് (ഉദാ: അരിയല്ലൂർ)"
                                  className="w-full min-h-[42px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                                />
                              )}
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-stone-500 dark:text-zinc-400 mb-1.5">
                                സമയം (ഓപ്ഷണൽ) · Stop Time
                              </label>
                              <input
                                type="time"
                                value={stopRow.time24}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setNewStops((prev) =>
                                    prev.map((item) =>
                                      item.uid === stopRow.uid ? { ...item, time24: val } : item
                                    )
                                  );
                                }}
                                className="w-full min-h-[42px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setNewStops((prev) => [...prev, makeBlankStopRow()])}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-dashed border-teal-600/60 dark:border-teal-500/50 bg-teal-50/60 dark:bg-teal-950/25 hover:bg-teal-100/70 dark:hover:bg-teal-950/45 text-teal-800 dark:text-teal-300 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>അടുത്ത സ്റ്റോപ്പ് ചേർക്കുക · Add Next Stop</span>
                  </button>
                </div>

                {/* 5. Finishing Stop (Route) & Finish Time */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400">
                      അവസാനിക്കുന്ന സ്ഥലം (ഫിനിഷിംഗ് സ്റ്റോപ്പ്) · Finishing Stop
                    </label>
                    <select
                      value={newEndChoice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewEndChoice(val);
                        if (val.startsWith('stop:')) {
                          const stopName = val.slice(5).toLowerCase();
                          const matchedRoute = ROUTES.find(
                            (r) =>
                              stopName.includes(r.nameMl.toLowerCase()) ||
                              r.nameMl.toLowerCase().includes(stopName) ||
                              stopName.includes(r.nameEn.toLowerCase())
                          );
                          if (matchedRoute) setNewRoute(matchedRoute.id);
                        } else if (val !== '__custom__') {
                          setNewRoute(val as RouteId);
                        }
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                    >
                      {adminBusStops.length > 0 && (
                        <optgroup label="ചേർത്ത ബസ് സ്റ്റോപ്പുകൾ · Added Bus Stops">
                          {adminBusStops.map((s) => (
                            <option key={`end-stop-${s.id}`} value={`stop:${s.nameMl}`}>
                              {s.nameMl}
                              {s.nameEn ? ` (${s.nameEn})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="പ്രധാന റൂട്ടുകൾ · Main Routes">
                        {ROUTES.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.nameMl} ({r.nameEn})
                          </option>
                        ))}
                      </optgroup>
                      <option value="__custom__">മറ്റൊരു സ്ഥലം ടൈപ്പ് ചെയ്യുക · Custom Destination...</option>
                    </select>
                    {(newEndChoice === '__custom__' || newEndChoice.startsWith('stop:')) && (
                      <div className="space-y-2">
                        {newEndChoice === '__custom__' && (
                          <input
                            type="text"
                            required
                            value={newCustomEndPlace}
                            onChange={(e) => setNewCustomEndPlace(e.target.value)}
                            placeholder="അവസാനിക്കുന്ന സ്ഥലം (ഉദാ: താനൂർ)"
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                          />
                        )}
                        <select
                          value={newRoute}
                          onChange={(e) => setNewRoute(e.target.value as RouteId)}
                          aria-label="Select matching map corridor"
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-700 dark:text-zinc-300"
                        >
                          {ROUTES.map((r) => (
                            <option key={r.id} value={r.id}>
                              മാപ്പ് റൂട്ട് · Map Corridor: {r.nameMl}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-2">
                      അവസാനിക്കുന്ന സമയം · Finishing Time
                    </label>
                    <input
                      type="time"
                      value={newEndTime24}
                      onChange={(e) => setNewEndTime24(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                {/* 6. Optional Note */}
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    കുറിപ്പ് (ഓപ്ഷണൽ) · Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="ഉദാ: Board: 11:50 AM / വഴി വിവരങ്ങൾ"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>ചേർക്കുക · Add Bus</span>
                </button>

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100 flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset Default Schedule</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onResetDefaults();
                        setConfirmReset(false);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-stone-200 dark:bg-zinc-800 text-xs font-medium text-stone-700 dark:text-zinc-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </form>

            {/* Manage Existing Schedules */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="തിരയുക · Filter buses..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                />
                <select
                  value={filterRoute}
                  onChange={(e) => setFilterRoute(e.target.value as RouteId | 'all')}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                >
                  <option value="all">എല്ലാ റൂട്ടുകളും · All ({schedules.length})</option>
                  {ROUTES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nameMl}
                    </option>
                  ))}
                </select>
              </div>

              <ul className="divide-y divide-stone-100 dark:divide-zinc-800 border border-stone-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
                {filteredList.map((bus) => {
                  const isEditing = editingId === bus.id;
                  const route = ROUTE_MAP[bus.routeId];

                  if (isEditing) {
                    return (
                      <li
                        key={bus.id}
                        className="p-3.5 bg-stone-50 dark:bg-zinc-950 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={editStartPlace}
                            onChange={(e) => setEditStartPlace(e.target.value)}
                            placeholder="സ്റ്റാർട്ട് സ്ഥലം · Start Place"
                            aria-label="Edit start place"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                          />
                          <input
                            type="time"
                            value={editTime24}
                            onChange={(e) => setEditTime24(e.target.value)}
                            aria-label="Edit start time"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                          />
                          <input
                            type="text"
                            value={editBusName}
                            onChange={(e) => setEditBusName(e.target.value)}
                            placeholder="ബസിന്റെ പേര് · Bus Name"
                            aria-label="Edit bus name"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                          />
                          <select
                            value={editRoute}
                            onChange={(e) => {
                              const nextRoute = e.target.value as RouteId;
                              setEditRoute(nextRoute);
                              setEditEndPlace(ROUTE_MAP[nextRoute]?.nameMl ?? '');
                            }}
                            aria-label="Edit route"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                          >
                            {ROUTES.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.nameMl}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={editEndPlace}
                            onChange={(e) => setEditEndPlace(e.target.value)}
                            placeholder="അവസാനിക്കുന്ന സ്ഥലം · End Place"
                            aria-label="Edit end place"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                          />
                          <input
                            type="time"
                            value={editEndTime24}
                            onChange={(e) => setEditEndTime24(e.target.value)}
                            aria-label="Edit end time"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                          />

                          {/* Edit Intermediate Stops */}
                          <div className="sm:col-span-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-2.5 space-y-2">
                            <div className="text-[11px] font-semibold text-stone-600 dark:text-zinc-400">
                              ഇടയിലുള്ള സ്റ്റോപ്പുകൾ · Intermediate Stops ({editStops.length})
                            </div>
                            {editStops.map((stopRow, idx) => (
                              <div
                                key={stopRow.uid}
                                className="rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-2 space-y-1.5"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                                    Stop {idx + 1}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditStops((prev) =>
                                        prev.filter((item) => item.uid !== stopRow.uid)
                                      )
                                    }
                                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                  >
                                    നീക്കുക · Remove
                                  </button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <select
                                    value={stopRow.placeChoice}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setEditStops((prev) =>
                                        prev.map((item) =>
                                          item.uid === stopRow.uid
                                            ? { ...item, placeChoice: val }
                                            : item
                                        )
                                      );
                                    }}
                                    className="min-h-[40px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-900 dark:text-zinc-100"
                                  >
                                    {adminBusStops.map((s) => (
                                      <option key={`${stopRow.uid}-${s.id}`} value={s.nameMl}>
                                        {s.nameMl}
                                      </option>
                                    ))}
                                    {START_PLACE_OPTIONS.map((p) => (
                                      <option key={`${stopRow.uid}-${p.value}`} value={p.value}>
                                        {p.label}
                                      </option>
                                    ))}
                                    <option value="__custom__">Custom Place...</option>
                                  </select>
                                  <input
                                    type="time"
                                    value={stopRow.time24}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setEditStops((prev) =>
                                        prev.map((item) =>
                                          item.uid === stopRow.uid
                                            ? { ...item, time24: val }
                                            : item
                                        )
                                      );
                                    }}
                                    className="min-h-[40px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-mono-num text-stone-900 dark:text-zinc-100"
                                  />
                                  {stopRow.placeChoice === '__custom__' && (
                                    <input
                                      type="text"
                                      value={stopRow.customPlace}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setEditStops((prev) =>
                                          prev.map((item) =>
                                            item.uid === stopRow.uid
                                              ? { ...item, customPlace: val }
                                              : item
                                          )
                                        );
                                      }}
                                      placeholder="സ്റ്റോപ്പിന്റെ പേര്"
                                      className="sm:col-span-2 min-h-[40px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-900 dark:text-zinc-100"
                                    />
                                  )}
                                </div>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => setEditStops((prev) => [...prev, makeBlankStopRow()])}
                              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-dashed border-teal-600/60 text-teal-700 dark:text-teal-300 text-xs font-semibold inline-flex items-center justify-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>അടുത്ത സ്റ്റോപ്പ് ചേർക്കുക · Add Next Stop</span>
                            </button>
                          </div>

                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            placeholder="Note (optional)"
                            aria-label="Edit note"
                            className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => saveEdit(bus)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Check className="w-4 h-4" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-200 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={bus.id}
                      className="px-4 py-3 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-stone-900 dark:text-zinc-100">
                            {bus.busName}
                          </span>
                          <span className="text-stone-300 dark:text-zinc-700" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono-num text-sm font-semibold text-teal-700 dark:text-teal-400">
                            {bus.timeStr}
                            {bus.endTimeStr ? ` – ${bus.endTimeStr}` : ''}
                          </span>
                        </div>
                        <div className="text-xs text-stone-500 dark:text-zinc-400 break-words">
                          {bus.startPlace || bus.stops?.length || bus.endPlace
                            ? [
                                bus.startPlace || 'പ്രധാന സ്റ്റോപ്പ്',
                                ...(bus.stops ?? []).map((s) =>
                                  s.timeStr ? `${s.place} (${s.timeStr})` : s.place
                                ),
                                bus.endPlace || route?.nameMl,
                              ]
                                .filter(Boolean)
                                .join(' → ')
                            : route?.nameMl}
                          {bus.note ? ` · ${bus.note}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(bus)}
                          aria-label={`Edit ${bus.busName} ${bus.timeStr}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl text-stone-600 dark:text-zinc-400 hover:bg-stone-100 dark:hover:bg-zinc-800 hover:text-stone-900 dark:hover:text-zinc-100 flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteBus(bus.id)}
                          aria-label={`Delete ${bus.busName} ${bus.timeStr}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
              </>
            ) : adminSection === 'stops' ? (
              <div className="space-y-5">
                {/* Admin-only Bus Stops Manager (controls From / To Bus Stop dropdown) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleanMl = newStopNameMl.trim();
                    if (!cleanMl) return;
                    const cleanEn = newStopNameEn.trim();
                    onAddBusStop({
                      nameMl: cleanMl,
                      nameEn: cleanEn || undefined,
                    });
                    setNewStopNameMl('');
                    setNewStopNameEn('');
                  }}
                  className="rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-4 space-y-3"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      <span>ബസ് സ്റ്റോപ്പുകൾ ചേർക്കുക · Manage Bus Stops</span>
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-zinc-400 leading-relaxed">
                      ഹോം പേജിലെ &ldquo;എവിടെ നിന്ന് / എവിടേക്ക് (From / To Bus Stop)&rdquo; സെലക്റ്റിൽ ഇവിടെ ചേർക്കുന്ന സ്ഥലങ്ങൾ മാത്രമാണ് കാണിക്കുക.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                        ബസ് സ്റ്റോപ്പിന്റെ പേര് * · Bus Stop Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={newStopNameMl}
                        onChange={(e) => setNewStopNameMl(e.target.value)}
                        placeholder="ഉദാ: കോട്ടക്കടവ് / അരിയല്ലൂർ"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                        ഇംഗ്ലീഷ് പേര് (ഓപ്ഷണൽ) · English Name
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={newStopNameEn}
                        onChange={(e) => setNewStopNameEn(e.target.value)}
                        placeholder="ഉദാ: Kottakkadavu"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>സ്റ്റോപ്പ് ചേർക്കുക · Add Bus Stop</span>
                  </button>
                </form>

                {/* List of Admin Bus Stops */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-bold text-stone-800 dark:text-zinc-200">
                      ചേർത്ത ബസ് സ്റ്റോപ്പുകൾ · Saved Bus Stops ({adminBusStops.length})
                    </h4>
                  </div>

                  {adminBusStops.length > 0 ? (
                    <ul className="divide-y divide-stone-100 dark:divide-zinc-800 border border-stone-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
                      {adminBusStops.map((stop) => (
                        <li
                          key={stop.id}
                          className="px-4 py-3 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <MapPin
                              className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100 truncate">
                                {stop.nameMl}
                              </div>
                              {stop.nameEn && stop.nameEn !== stop.nameMl && (
                                <div className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                                  {stop.nameEn}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteBusStop(stop.id)}
                            aria-label={`Delete bus stop ${stop.nameMl}`}
                            className="min-h-[44px] min-w-[44px] rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-stone-300 dark:border-zinc-700 p-6 text-center space-y-1">
                      <p className="text-sm font-semibold text-stone-700 dark:text-zinc-300">
                        ഇതുവരെ ബസ് സ്റ്റോപ്പുകൾ ചേർത്തിട്ടില്ല · No bus stops added yet
                      </p>
                      <p className="text-xs text-stone-500 dark:text-zinc-400">
                        മുകളിലെ ഫോമിലൂടെ കോട്ടക്കടവ്, അരിയല്ലൂർ തുടങ്ങിയ ബസ് സ്റ്റോപ്പുകൾ ചേർക്കുക.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Admin WhatsApp Number Configuration */}
                <div className="rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-4 space-y-2.5">
                  <label className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-stone-900 dark:text-zinc-100">
                    <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>Admin WhatsApp Number (യാത്രക്കാരിൽ നിന്ന് ബസ് വിവരങ്ങൾ ലഭിക്കാൻ)</span>
                  </label>
                  <p className="text-xs text-stone-500 dark:text-zinc-400">
                    രാജ്യ കോഡ് സഹിതം നമ്പർ നൽകുക (ഉദാ: 919876543210). 10 അക്ക നമ്പർ നൽകിയാൽ ഓട്ടോമാറ്റിക്കായി 91 ചേർക്കും.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={20}
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="919876543210"
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      disabled={isBusyCloud}
                      onClick={async () => {
                        setIsBusyCloud(true);
                        setCloudStatusMsg(null);
                        try {
                          await onSaveWhatsappNumber(whatsappNumber);
                          setCloudStatusMsg(
                            isAuthorizedAdminEmail
                              ? 'WhatsApp നമ്പർ എല്ലാവരിലേക്കും സേവ് ചെയ്തു · Saved!'
                              : 'WhatsApp നമ്പർ ഈ ഉപകരണത്തിൽ സേവ് ചെയ്തു (എല്ലാവരിലേക്കും എത്താൻ Admin Sign-In ചെയ്യുക).'
                          );
                        } catch (err) {
                          setCloudStatusMsg(
                            err instanceof Error ? err.message : 'Failed to save WhatsApp number'
                          );
                        } finally {
                          setIsBusyCloud(false);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>നമ്പർ സേവ് ചെയ്യുക · Save Number</span>
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsBusyCloud(true);
                    setCloudStatusMsg(null);
                    try {
                      const normalizedRepo = normalizeGithubRepo(githubRepo);
                      const cleanWhatsapp = whatsappNumber.replace(/\D/g, '').slice(0, 20);
                      await onPublishReleaseConfig({
                        webVersion: webVersion.trim() || CURRENT_WEB_VERSION,
                        kodularVersionCode: Math.max(1, parseInt(kodularVersionCode, 10) || 1),
                        kodularVersionName: kodularVersionName.trim() || '1.0.0',
                        apkDownloadUrl: apkDownloadUrl.trim(),
                        githubRepo: normalizedRepo,
                        whatsappNumber:
                          cleanWhatsapp.length === 10 ? `91${cleanWhatsapp}` : cleanWhatsapp,
                        releaseNotesMl: releaseNotesMl.trim(),
                        releaseNotesEn: releaseNotesEn.trim(),
                        isMandatory,
                      });
                      setGithubRepo(normalizedRepo);
                      setCloudStatusMsg(
                        'GitHub, WhatsApp & ആപ്പ് അപ്‌ഡേറ്റ് വിവരങ്ങൾ എല്ലാവരിലേക്കും സേവ് ചെയ്തു · Update Published!'
                      );
                    } catch (err) {
                      setCloudStatusMsg(
                        err instanceof Error
                          ? err.message
                          : 'Please sign in with the Admin account first.'
                      );
                    } finally {
                      setIsBusyCloud(false);
                    }
                  }}
                  className="rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-4 space-y-4"
                >
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                      GitHub & ആപ്പ് അപ്‌ഡേറ്റ് ക്രമീകരണം · Auto GitHub & App Updates
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                      നിങ്ങളുടെ GitHub Repository ഒരിക്കൽ സേവ് ചെയ്താൽ, ഇനി GitHub-ൽ പുതിയ Release അല്ലെങ്കിൽ അപ്‌ഡേറ്റ് പബ്ലിഷ് ചെയ്യുമ്പോൾ ഉപയോക്താക്കളുടെ ആപ്പിന്റെ മുകളിൽ ഓട്ടോമാറ്റിക് നോട്ടിഫിക്കേഷൻ വരും.
                    </p>
                  </div>

                  {/* GitHub Auto-Check Repo Input */}
                  <div className="rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-3.5 space-y-2.5">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-stone-800 dark:text-zinc-200">
                      <GitBranch className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      <span>GitHub Repository (ഉദാ: username/nattubus അല്ലെങ്കിൽ GitHub URL)</span>
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={githubRepo}
                        onChange={(e) => setGithubRepo(e.target.value)}
                        placeholder="username/nattubus"
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        disabled={isCheckingGithub || !normalizeGithubRepo(githubRepo)}
                        onClick={async () => {
                          setIsCheckingGithub(true);
                          setCloudStatusMsg(null);
                          try {
                            const info = await fetchLatestGithubUpdate(githubRepo, true);
                            if (!info) {
                              setCloudStatusMsg(
                                'GitHub-ൽ Release അല്ലെങ്കിൽ public/version.json കണ്ടെത്തിയില്ല. Repo പബ്ലിക് ആണെന്ന് ഉറപ്പാക്കുക.'
                              );
                              return;
                            }
                            setWebVersion(info.latestVersion);
                            setKodularVersionName(info.latestVersion);
                            if (info.kodularVersionCode) {
                              setKodularVersionCode(String(info.kodularVersionCode));
                            }
                            if (info.apkDownloadUrl) {
                              setApkDownloadUrl(info.apkDownloadUrl);
                            }
                            if (info.releaseNotes) {
                              setReleaseNotesMl(info.releaseNotes.slice(0, 300));
                            }
                            setCloudStatusMsg(
                              `GitHub-ൽ v${info.latestVersion} കണ്ടെത്തി! എല്ലാവരിലേക്കും അയയ്ക്കാൻ താഴെ "Publish Update" അമർത്തുക.`
                            );
                          } finally {
                            setIsCheckingGithub(false);
                          }
                        }}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-50 text-stone-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isCheckingGithub ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>GitHub-ൽ നിന്ന് എടുക്കുക</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                        Web Version (നിലവിൽ: {CURRENT_WEB_VERSION})
                      </label>
                      <input
                        type="text"
                        required
                        pattern="^[0-9]+\.[0-9]+\.[0-9]+$"
                        value={webVersion}
                        onChange={(e) => setWebVersion(e.target.value)}
                        placeholder="2.1.1"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                        Kodular Version Code (Integer)
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={kodularVersionCode}
                        onChange={(e) => setKodularVersionCode(e.target.value)}
                        placeholder="2"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                        Kodular Version Name
                      </label>
                      <input
                        type="text"
                        required
                        value={kodularVersionName}
                        onChange={(e) => setKodularVersionName(e.target.value)}
                        placeholder="2.0.0"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                      APK / Play Store Download URL (https://...)
                    </label>
                    <input
                      type="url"
                      value={apkDownloadUrl}
                      onChange={(e) => setApkDownloadUrl(e.target.value)}
                      placeholder="https://github.com/.../releases/latest/download/nattubus.apk"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                        അപ്‌ഡേറ്റ് കുറിപ്പ് (മലയാളം)
                      </label>
                      <input
                        type="text"
                        value={releaseNotesMl}
                        onChange={(e) => setReleaseNotesMl(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                        Release Notes (English)
                      </label>
                      <input
                        type="text"
                        value={releaseNotesEn}
                        onChange={(e) => setReleaseNotesEn(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs sm:text-sm text-stone-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isMandatory}
                      onChange={(e) => setIsMandatory(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700 rounded"
                    />
                    <span>നിർബന്ധിത കോഡുലാർ അപ്‌ഡേറ്റ് · Mandatory APK Update (hide Later button)</span>
                  </label>

                  <button
                    type="submit"
                    disabled={isBusyCloud || !isAuthorizedAdminEmail}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>അപ്‌ഡേറ്റ് പബ്ലിഷ് ചെയ്യുക · Publish Update to All Users</span>
                  </button>
                </form>

                {/* Kodular Creator Setup Instructions */}
                <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-4 space-y-2 text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                  <h4 className="font-bold text-stone-900 dark:text-zinc-100">
                    കോഡുലാർ (Kodular) ആപ്പിൽ അപ്‌ഡേറ്റ് എത്താനുള്ള 3 ഘട്ടങ്ങൾ:
                  </h4>
                  <ol className="list-decimal list-inside space-y-1.5">
                    <li>
                      <strong>WebViewer HomeUrl:</strong> കോഡുലാറിലെ <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-zinc-800">Web_Viewer1.HomeUrl</code>-ൽ URL-ന്റെ അവസാനം <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-zinc-800">?kodular_v=1</code> (നിങ്ങളുടെ Screen1 Version Code) ചേർക്കുക.
                    </li>
                    <li>
                      <strong>Web Update (ഹോസ്റ്റിംഗ് അപ്‌ഡേറ്റ്):</strong> ബസ് സമയങ്ങളോ ഡിസൈനോ മാറ്റിയാൽ പുതിയ കോഡ് അപ്‌ലോഡ് ചെയ്യുമ്പോൾ തന്നെ WebView-ൽ പുതിയ പതിപ്പ് ലഭിക്കും, അല്ലെങ്കിൽ മുകളിൽ <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-zinc-800">Web Version</code> കൂട്ടിയാൽ തുറന്നിരിക്കുന്ന എല്ലാവർക്കും ഉടൻ Update ബട്ടൺ കാണിക്കും.
                    </li>
                    <li>
                      <strong>APK Download in Kodular:</strong> <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-zinc-800">Web_Viewer1.FollowLinks = true</code> ആക്കുക, അല്ലെങ്കിൽ <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-zinc-800">WebViewStringChanged</code> ബ്ലോക്കിൽ <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-zinc-800">OPEN_URL:</code> വരുമ്പോൾ <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-zinc-800">Activity_Starter</code> വഴി ബ്രൗസറിൽ APK ലിങ്ക് തുറക്കുക.
                    </li>
                  </ol>
                </div>
              </div>
            )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
