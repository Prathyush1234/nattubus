import { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Cloud,
  GitBranch,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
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
import { ADMIN_EMAIL, CURRENT_WEB_VERSION, DEFAULT_GITHUB_REPO } from '../constants/version';
import { parseTimeToMinutes, ROUTE_MAP, ROUTES } from '../data/busSchedules';
import {
  AppReleaseConfig,
  BusScheduleItem,
  CommuterTip,
  CommuterTipCategory,
  RouteId,
} from '../types/bus';
import { fetchLatestGithubUpdate, normalizeGithubRepo } from '../utils/githubUpdates';
import { formatTime12hFrom24h, formatTime12hTo24h, formatTimeAgo } from '../utils/time';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedules: BusScheduleItem[];
  onAddBus: (item: Omit<BusScheduleItem, 'id'>) => void;
  onUpdateBus: (item: BusScheduleItem) => void;
  onDeleteBus: (id: string) => void;
  onResetDefaults: () => void;
  adminUser: User | null;
  onSignInAdmin: () => Promise<void>;
  onSignOutAdmin: () => Promise<void>;
  onSyncAllSchedulesToCloud: () => Promise<void>;
  releaseConfig: AppReleaseConfig | null;
  onPublishReleaseConfig: (config: AppReleaseConfig) => Promise<void>;
  commuterTips: CommuterTip[];
  onMarkTipReviewed: (tipId: string) => Promise<void>;
  onDeleteTip: (tipId: string) => Promise<void>;
}

const ADMIN_PIN = '472544';

const TIP_CATEGORY_LABELS: Record<CommuterTipCategory, { ml: string; en: string }> = {
  new_timing: { ml: 'പുതിയ ബസ് സമയം', en: 'New Bus' },
  timing_change: { ml: 'സമയ മാറ്റം', en: 'Time Change' },
  route_info: { ml: 'റൂട്ട് വിവരം', en: 'Route Info' },
  other: { ml: 'മറ്റുള്ളവ', en: 'Other' },
};

function parseSuggestedTime24(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;
  if (/^([01]?\d|2[0-3]):[0-5]\d$/.test(cleaned)) {
    const [h, m] = cleaned.split(':');
    return `${h.padStart(2, '0')}:${m}`;
  }
  const match = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (match) {
    return formatTime12hTo24h(cleaned);
  }
  return null;
}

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
  adminUser,
  onSignInAdmin,
  onSignOutAdmin,
  onSyncAllSchedulesToCloud,
  releaseConfig,
  onPublishReleaseConfig,
  commuterTips,
  onMarkTipReviewed,
  onDeleteTip,
}: AdminModalProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [adminSection, setAdminSection] = useState<'schedules' | 'updates' | 'tips'>('schedules');
  const [isBusyCloud, setIsBusyCloud] = useState(false);
  const [cloudStatusMsg, setCloudStatusMsg] = useState<string | null>(null);

  // Add form state: Start Place + Start Time, Bus Name, End Place (Route) + End Time
  const [newStartPlaceChoice, setNewStartPlaceChoice] = useState<string>('കോട്ടക്കടവ്');
  const [newCustomStartPlace, setNewCustomStartPlace] = useState('');
  const [newTime24, setNewTime24] = useState('08:30');
  const [newBusName, setNewBusName] = useState('');
  const [newEndChoice, setNewEndChoice] = useState<RouteId | '__custom__'>('kozhikode');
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
  const [editEndPlace, setEditEndPlace] = useState('');
  const [editBusName, setEditBusName] = useState('');
  const [editTime24, setEditTime24] = useState('08:00');
  const [editEndTime24, setEditEndTime24] = useState('');
  const [editNote, setEditNote] = useState('');

  const [confirmReset, setConfirmReset] = useState(false);

  // Release / Kodular update publisher state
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
    setReleaseNotesMl(releaseConfig.releaseNotesMl);
    setReleaseNotesEn(releaseConfig.releaseNotesEn);
    setIsMandatory(releaseConfig.isMandatory);
  }, [releaseConfig]);

  const isAuthorizedAdminEmail = Boolean(
    adminUser?.email && adminUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const unreadTipsCount = useMemo(
    () => commuterTips.filter((t) => t.status === 'new').length,
    [commuterTips]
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

  if (!isOpen) return null;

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
    const resolvedRouteId: RouteId =
      newEndChoice === '__custom__' ? newRoute : newEndChoice;
    const resolvedEndPlace =
      newEndChoice === '__custom__'
        ? newCustomEndPlace.trim() || ROUTE_MAP[resolvedRouteId].nameMl
        : ROUTE_MAP[resolvedRouteId].nameMl;

    const timeStr = formatTime12hFrom24h(newTime24);
    const endTimeStr = newEndTime24 ? formatTime12hFrom24h(newEndTime24) : undefined;

    onAddBus({
      routeId: resolvedRouteId,
      busName: trimmedName,
      busNameEn: trimmedName,
      timeStr,
      minutesFromMidnight: parseTimeToMinutes(timeStr),
      startPlace: resolvedStartPlace || undefined,
      endPlace: resolvedEndPlace || undefined,
      endTimeStr,
      endMinutesFromMidnight: endTimeStr ? parseTimeToMinutes(endTimeStr) : undefined,
      note: newNote.trim() ? newNote.trim() : undefined,
    });
    setNewBusName('');
    setNewCustomStartPlace('');
    setNewCustomEndPlace('');
    setNewEndTime24('');
    setNewNote('');
  };

  const startEdit = (bus: BusScheduleItem) => {
    setEditingId(bus.id);
    setEditRoute(bus.routeId);
    setEditStartPlace(bus.startPlace ?? '');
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
    onUpdateBus({
      ...bus,
      routeId: editRoute,
      busName: trimmedName,
      busNameEn: bus.busNameEn ?? trimmedName,
      timeStr,
      minutesFromMidnight: parseTimeToMinutes(timeStr),
      startPlace: editStartPlace.trim() ? editStartPlace.trim() : undefined,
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
            {/* Pinned Section Switcher: Bus Timings vs Commuter Tips vs App/Kodular Updates */}
            <div className="px-4 sm:px-6 py-2.5 border-b border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 shrink-0">
              <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-stone-200/70 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setAdminSection('schedules')}
                  className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-sm font-semibold transition-colors truncate ${
                    adminSection === 'schedules'
                      ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                      : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
                  }`}
                >
                  ബസ് സമയം · Bus Timings
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSection('tips')}
                  className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    adminSection === 'tips'
                      ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                      : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">സന്ദേശങ്ങൾ · Tips</span>
                  {unreadTipsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-bold tabular-nums leading-none">
                      {unreadTipsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSection('updates')}
                  className={`flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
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
            {/* Cloud Sync & Google Admin Auth Status */}
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-stone-900 dark:text-zinc-100">
                      {isAuthorizedAdminEmail
                        ? `ലൈവ് ക്ലൗഡ് സിങ്ക് സജീവം · Live Cloud Sync Active (${adminUser?.email})`
                        : 'എല്ലാ ഫോണുകളിലേക്കും അപ്‌ഡേറ്റ് എത്താൻ Google സൈൻ-ഇൻ ചെയ്യുക'}
                    </div>
                    <p className="text-[11px] sm:text-xs text-stone-600 dark:text-zinc-400">
                      {isAuthorizedAdminEmail
                        ? 'നിങ്ങൾ വരുത്തുന്ന ബസ് സമയ മാറ്റങ്ങളും ആപ്പ് അപ്‌ഡേറ്റുകളും എല്ലാ ഉപയോക്താക്കൾക്കും തത്സമയം ലഭിക്കും.'
                        : adminUser
                          ? `Signed in as ${adminUser.email}. Cloud publish requires admin account (${ADMIN_EMAIL}).`
                          : `Sign in with ${ADMIN_EMAIL} to push schedule & Kodular app updates to all users.`}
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
                        try {
                          await onSignInAdmin();
                        } catch (err) {
                          setCloudStatusMsg(
                            err instanceof Error ? err.message : 'Google Sign-In failed'
                          );
                        } finally {
                          setIsBusyCloud(false);
                        }
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Google Sign-In</span>
                    </button>
                  ) : (
                    <>
                      {isAuthorizedAdminEmail && (
                        <button
                          type="button"
                          disabled={isBusyCloud}
                          onClick={async () => {
                            setIsBusyCloud(true);
                            setCloudStatusMsg(null);
                            try {
                              await onSyncAllSchedulesToCloud();
                              setCloudStatusMsg('എല്ലാ ഉപയോക്താക്കൾക്കുമായി സിങ്ക് ചെയ്തു · Synced!');
                            } catch (err) {
                              setCloudStatusMsg(
                                err instanceof Error ? err.message : 'Sync failed'
                              );
                            } finally {
                              setIsBusyCloud(false);
                            }
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sync Now</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onSignOutAdmin()}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign Out</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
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
                      സ്റ്റാർട്ട് ചെയ്യുന്ന സ്ഥലം · Starting Place
                    </label>
                    <select
                      value={newStartPlaceChoice}
                      onChange={(e) => setNewStartPlaceChoice(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                    >
                      {START_PLACE_OPTIONS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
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
                      സ്റ്റാർട്ട് ചെയ്യുന്ന സമയം · Start Time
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

                {/* 2. Bus Name */}
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    ബസിന്റെ പേര് · Bus Name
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

                {/* 3. Ending Place (Route) & Ending Time */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400">
                      അവസാനിക്കുന്ന സ്ഥലം (റൂട്ട്) · End Place (Route)
                    </label>
                    <select
                      value={newEndChoice}
                      onChange={(e) => {
                        const val = e.target.value as RouteId | '__custom__';
                        setNewEndChoice(val);
                        if (val !== '__custom__') {
                          setNewRoute(val);
                        }
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                    >
                      {ROUTES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nameMl} ({r.nameEn})
                        </option>
                      ))}
                      <option value="__custom__">മറ്റൊരു സ്ഥലം ടൈപ്പ് ചെയ്യുക · Custom Destination...</option>
                    </select>
                    {newEndChoice === '__custom__' && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          required
                          value={newCustomEndPlace}
                          onChange={(e) => setNewCustomEndPlace(e.target.value)}
                          placeholder="അവസാനിക്കുന്ന സ്ഥലം (ഉദാ: താനൂർ)"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                        />
                        <select
                          value={newRoute}
                          onChange={(e) => setNewRoute(e.target.value as RouteId)}
                          aria-label="Select matching map corridor"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-700 dark:text-zinc-300"
                        >
                          {ROUTES.map((r) => (
                            <option key={r.id} value={r.id}>
                              മാപ്പ് റൂട്ട് · Corridor: {r.nameMl}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-2">
                      അവസാനിക്കുന്ന സമയം · End Time
                    </label>
                    <input
                      type="time"
                      value={newEndTime24}
                      onChange={(e) => setNewEndTime24(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                {/* 4. Optional Note */}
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
                        <div className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                          {bus.startPlace || bus.endPlace
                            ? `${bus.startPlace || 'പ്രധാന സ്റ്റോപ്പ്'} → ${bus.endPlace || route?.nameMl}`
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
            ) : adminSection === 'tips' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                      യാത്രക്കാർ അയച്ച ബസ് വിവരങ്ങൾ · Commuter Tips ({commuterTips.length})
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-zinc-400">
                      ഉപയോക്താക്കൾ പങ്കുവെച്ച പുതിയ സമയങ്ങളും വിവരങ്ങളും ഇവിടെ കാണാം.
                    </p>
                  </div>
                </div>

                {!isAuthorizedAdminEmail ? (
                  <div className="rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-5 text-center space-y-2">
                    <p className="text-sm font-semibold text-stone-800 dark:text-zinc-200">
                      സന്ദേശങ്ങൾ കാണാൻ മുകളിലെ Google Sign-In ചെയ്യുക
                    </p>
                    <p className="text-xs text-stone-500 dark:text-zinc-400">
                      Sign in with your admin Google account ({ADMIN_EMAIL}) above to read commuter
                      submissions.
                    </p>
                  </div>
                ) : commuterTips.length === 0 ? (
                  <div className="rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-6 text-center space-y-1.5">
                    <p className="text-sm font-semibold text-stone-800 dark:text-zinc-200">
                      ഇതുവരെ പുതിയ സന്ദേശങ്ങളൊന്നുമില്ല · No commuter messages yet
                    </p>
                    <p className="text-xs text-stone-500 dark:text-zinc-400">
                      യാത്രക്കാർ ആപ്പിലൂടെ ബസ് വിവരങ്ങൾ അയയ്ക്കുമ്പോൾ ഇവിടെ തത്സമയം കാണാം.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {commuterTips.map((tip) => {
                      const catMeta = TIP_CATEGORY_LABELS[tip.category] ?? TIP_CATEGORY_LABELS.other;
                      const routeInfo = tip.routeId !== 'general' ? ROUTE_MAP[tip.routeId] : null;
                      const isNew = tip.status === 'new';
                      return (
                        <li
                          key={tip.id}
                          className={`rounded-2xl border p-4 space-y-3 ${
                            isNew
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50'
                              : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-emerald-800 dark:text-emerald-300">
                                {catMeta.ml} · {catMeta.en}
                              </span>
                              <span className="text-stone-300 dark:text-zinc-700" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-medium text-stone-700 dark:text-zinc-300">
                                {routeInfo
                                  ? `${routeInfo.nameMl} (${routeInfo.nameEn})`
                                  : 'പൊതുവായ വിവരം · All Routes'}
                              </span>
                            </div>

                            <span
                              className={`text-[11px] font-semibold ${
                                isNew
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-stone-500 dark:text-zinc-400'
                              }`}
                            >
                              {isNew ? 'പുതിയത് · New' : 'പരിശോധിച്ചു · Reviewed'} ·{' '}
                              {formatTimeAgo(tip.timestamp, Date.now())}
                            </span>
                          </div>

                          {(tip.busName || tip.suggestedTime) && (
                            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-stone-800 dark:text-zinc-200">
                              {tip.busName && <span>ബസ്: {tip.busName}</span>}
                              {tip.suggestedTime && (
                                <span className="font-mono-num text-teal-700 dark:text-teal-400">
                                  സമയം: {tip.suggestedTime}
                                </span>
                              )}
                            </div>
                          )}

                          <p className="text-sm text-stone-800 dark:text-zinc-100 whitespace-pre-wrap leading-relaxed">
                            {tip.message}
                          </p>

                          {tip.senderName && (
                            <div className="text-xs text-stone-500 dark:text-zinc-400">
                              അയച്ചത് · From: <span className="font-medium">{tip.senderName}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-200/70 dark:border-zinc-800">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (tip.routeId !== 'general' && ROUTE_MAP[tip.routeId]) {
                                    setNewEndChoice(tip.routeId);
                                    setNewRoute(tip.routeId);
                                  }
                                  if (tip.busName) setNewBusName(tip.busName);
                                  const parsedTime = parseSuggestedTime24(tip.suggestedTime);
                                  if (parsedTime) setNewTime24(parsedTime);
                                  setNewNote(tip.message.slice(0, 80));
                                  setAdminSection('schedules');
                                }}
                                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>ബസ് ഫോമിലേക്ക് എടുക്കുക · Fill Add Form</span>
                              </button>

                              {isNew && (
                                <button
                                  type="button"
                                  onClick={() => void onMarkTipReviewed(tip.id)}
                                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>പരിശോധിച്ചു · Mark Reviewed</span>
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void onDeleteTip(tip.id)}
                              aria-label="Delete commuter message"
                              className="min-h-[40px] min-w-[40px] rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsBusyCloud(true);
                    setCloudStatusMsg(null);
                    try {
                      const normalizedRepo = normalizeGithubRepo(githubRepo);
                      await onPublishReleaseConfig({
                        webVersion: webVersion.trim() || CURRENT_WEB_VERSION,
                        kodularVersionCode: Math.max(1, parseInt(kodularVersionCode, 10) || 1),
                        kodularVersionName: kodularVersionName.trim() || '1.0.0',
                        apkDownloadUrl: apkDownloadUrl.trim(),
                        githubRepo: normalizedRepo,
                        releaseNotesMl: releaseNotesMl.trim(),
                        releaseNotesEn: releaseNotesEn.trim(),
                        isMandatory,
                      });
                      setGithubRepo(normalizedRepo);
                      setCloudStatusMsg(
                        'GitHub & ആപ്പ് അപ്‌ഡേറ്റ് വിവരങ്ങൾ എല്ലാവരിലേക്കും സേവ് ചെയ്തു · Update Published!'
                      );
                    } catch (err) {
                      setCloudStatusMsg(
                        err instanceof Error
                          ? err.message
                          : 'Please sign in with Admin Google account first.'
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
