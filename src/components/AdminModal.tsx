import { Check, Lock, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { parseTimeToMinutes, ROUTE_MAP, ROUTES } from '../data/busSchedules';
import { BusScheduleItem, RouteId } from '../types/bus';
import { formatTime12hFrom24h, formatTime12hTo24h } from '../utils/time';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedules: BusScheduleItem[];
  onAddBus: (item: Omit<BusScheduleItem, 'id'>) => void;
  onUpdateBus: (item: BusScheduleItem) => void;
  onDeleteBus: (id: string) => void;
  onResetDefaults: () => void;
}

const ADMIN_PIN = '1234';

export function AdminModal({
  isOpen,
  onClose,
  schedules,
  onAddBus,
  onUpdateBus,
  onDeleteBus,
  onResetDefaults,
}: AdminModalProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Add form state
  const [newRoute, setNewRoute] = useState<RouteId>('kottakkadavu');
  const [newBusName, setNewBusName] = useState('');
  const [newTime24, setNewTime24] = useState('08:30');
  const [newNote, setNewNote] = useState('');

  // List filter state
  const [filterRoute, setFilterRoute] = useState<RouteId | 'all'>('all');
  const [searchText, setSearchText] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRoute, setEditRoute] = useState<RouteId>('kottakkadavu');
  const [editBusName, setEditBusName] = useState('');
  const [editTime24, setEditTime24] = useState('08:00');
  const [editNote, setEditNote] = useState('');

  const [confirmReset, setConfirmReset] = useState(false);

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
      setPinError('തെറ്റായ പിൻ · Incorrect PIN (Default: 1234)');
    }
  };

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = newBusName.trim();
    if (!trimmedName || !newTime24) return;
    const timeStr = formatTime12hFrom24h(newTime24);
    onAddBus({
      routeId: newRoute,
      busName: trimmedName,
      busNameEn: trimmedName,
      timeStr,
      minutesFromMidnight: parseTimeToMinutes(timeStr),
      note: newNote.trim() ? newNote.trim() : undefined,
    });
    setNewBusName('');
    setNewNote('');
  };

  const startEdit = (bus: BusScheduleItem) => {
    setEditingId(bus.id);
    setEditRoute(bus.routeId);
    setEditBusName(bus.busName);
    setEditTime24(formatTime12hTo24h(bus.timeStr));
    setEditNote(bus.note ?? '');
  };

  const saveEdit = (bus: BusScheduleItem) => {
    const trimmedName = editBusName.trim();
    if (!trimmedName || !editTime24) return;
    const timeStr = formatTime12hFrom24h(editTime24);
    onUpdateBus({
      ...bus,
      routeId: editRoute,
      busName: trimmedName,
      busNameEn: bus.busNameEn ?? trimmedName,
      timeStr,
      minutesFromMidnight: parseTimeToMinutes(timeStr),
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
                ബസ് സമയവിവരങ്ങൾ തിരുത്താൻ സുരക്ഷാ പിൻ നൽകുക (Default PIN: 1234)
              </p>
            </div>

            <div className="space-y-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN (1234)"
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
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {/* Add New Bus Form */}
            <form
              onSubmit={handleAddSubmit}
              className="rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                <span>പുതിയ ബസ് ചേർക്കുക · Add Bus Timing</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    റൂട്ട് · Route
                  </label>
                  <select
                    value={newRoute}
                    onChange={(e) => setNewRoute(e.target.value as RouteId)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                  >
                    {ROUTES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nameMl} ({r.nameEn})
                      </option>
                    ))}
                  </select>
                </div>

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

                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    സമയം · Scheduled Time
                  </label>
                  <input
                    type="time"
                    required
                    value={newTime24}
                    onChange={(e) => setNewTime24(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    കുറിപ്പ് (ഓപ്ഷണൽ) · Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="ഉദാ: Board: 11:50 AM"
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
                            value={editBusName}
                            onChange={(e) => setEditBusName(e.target.value)}
                            aria-label="Edit bus name"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
                          />
                          <select
                            value={editRoute}
                            onChange={(e) => setEditRoute(e.target.value as RouteId)}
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
                            type="time"
                            value={editTime24}
                            onChange={(e) => setEditTime24(e.target.value)}
                            aria-label="Edit time"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm font-mono-num text-stone-900 dark:text-zinc-100"
                          />
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            placeholder="Note (optional)"
                            aria-label="Edit note"
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-sm text-stone-900 dark:text-zinc-100"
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
                          </span>
                        </div>
                        <div className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                          {route?.nameMl}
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
          </div>
        )}
      </div>
    </div>
  );
}
