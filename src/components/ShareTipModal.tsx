import { CheckCircle2, MessageSquarePlus, Send, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { ROUTES } from '../data/busSchedules';
import { CommuterTip, CommuterTipCategory, RouteId } from '../types/bus';

interface ShareTipModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRouteId?: RouteId | 'all';
  onSubmitTip: (tip: Omit<CommuterTip, 'id' | 'status' | 'timestamp'>) => Promise<void>;
}

const CATEGORIES: { id: CommuterTipCategory; ml: string; en: string }[] = [
  { id: 'new_timing', ml: 'പുതിയ ബസ് സമയം', en: 'New Bus' },
  { id: 'timing_change', ml: 'സമയ മാറ്റം', en: 'Time Change' },
  { id: 'route_info', ml: 'ഇന്നത്തെ റൂട്ട് വിവരം', en: 'Route Info' },
  { id: 'other', ml: 'മറ്റുള്ളവ', en: 'Other' },
];

export function ShareTipModal({
  isOpen,
  onClose,
  defaultRouteId,
  onSubmitTip,
}: ShareTipModalProps) {
  const [category, setCategory] = useState<CommuterTipCategory>('new_timing');
  const [routeId, setRouteId] = useState<RouteId | 'general'>(
    defaultRouteId && defaultRouteId !== 'all' ? defaultRouteId : 'kottakkadavu'
  );
  const [busName, setBusName] = useState('');

  useEffect(() => {
    if (isOpen && defaultRouteId && defaultRouteId !== 'all') {
      setRouteId(defaultRouteId);
    }
  }, [isOpen, defaultRouteId]);
  const [suggestedTime, setSuggestedTime] = useState('');
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 3) {
      setErrorMsg('ദയവായി കുറഞ്ഞത് 3 അക്ഷരമെങ്കിലും വിവരം നൽകുക.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmitTip({
        category,
        routeId,
        busName: busName.trim(),
        suggestedTime: suggestedTime.trim(),
        message: trimmedMessage,
        senderName: senderName.trim(),
      });
      setSubmitted(true);
      setBusName('');
      setSuggestedTime('');
      setMessage('');
      setSenderName('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'അയയ്ക്കാൻ സാധിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSubmitted(false);
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-tip-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] bg-[#FAF6EE] dark:bg-[#111512] border border-[#E5DBC8] dark:border-[#242C26] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5DBC8] dark:border-[#1E2520] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="share-tip-title"
                className="font-brand text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100 truncate"
              >
                അഡ്മിനെ അറിയിക്കുക · Share Bus Info
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                ബസ് സമയ മാറ്റങ്ങളോ പുതിയ റൂട്ട് വിവരങ്ങളോ നേരിട്ട് അയയ്ക്കാം
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close share info modal"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-zinc-900 border border-[#E5DBC8] dark:border-zinc-800 text-stone-700 dark:text-zinc-200 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {submitted ? (
            <div className="py-6 text-center space-y-4">
              <span className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </span>
              <div className="space-y-1.5">
                <h3 className="font-brand text-lg font-bold text-stone-900 dark:text-stone-100">
                  നന്ദി! വിവരങ്ങൾ അഡ്മിന് അയച്ചിട്ടുണ്ട്
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400">
                  Thank you! Your bus timing / route update has been sent to the admin.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-[#E5DBC8] dark:border-zinc-700 text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-200"
                >
                  മറ്റൊന്ന് അയയ്ക്കുക · Send Another
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-semibold"
                >
                  ശരി · Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <span className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-2">
                  വിവരത്തിന്റെ തരം · Category
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-left text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-emerald-800 text-white border-emerald-800 dark:bg-emerald-700 dark:border-emerald-700'
                            : 'bg-white dark:bg-[#171C18] text-stone-700 dark:text-stone-300 border-[#E5DBC8] dark:border-[#242C26]'
                        }`}
                      >
                        <div>{cat.ml}</div>
                        <div className={`text-[11px] font-normal ${active ? 'text-emerald-100' : 'text-stone-500 dark:text-zinc-400'}`}>
                          {cat.en}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="tip-route"
                  className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                >
                  റൂട്ട് · Route
                </label>
                <select
                  id="tip-route"
                  value={routeId}
                  onChange={(e) => setRouteId(e.target.value as RouteId | 'general')}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                >
                  {ROUTES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nameMl} ({r.nameEn})
                    </option>
                  ))}
                  <option value="general">പൊതുവായ വിവരം · General / All Routes</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tip-bus-name"
                    className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                  >
                    ബസിന്റെ പേര് · Bus Name
                  </label>
                  <input
                    id="tip-bus-name"
                    type="text"
                    maxLength={80}
                    value={busName}
                    onChange={(e) => setBusName(e.target.value)}
                    placeholder="ഉദാ: SMART / ബിസ്മില്ല"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tip-time"
                    className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                  >
                    ബസ് സമയം · Bus Time
                  </label>
                  <input
                    id="tip-time"
                    type="text"
                    maxLength={32}
                    value={suggestedTime}
                    onChange={(e) => setSuggestedTime(e.target.value)}
                    placeholder="ഉദാ: 8:20 AM"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="tip-message"
                  className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                >
                  വിവരങ്ങൾ · Message / Details *
                </label>
                <textarea
                  id="tip-message"
                  rows={3}
                  required
                  maxLength={600}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="ഇന്നത്തെ ബസ് വിവരങ്ങൾ, പുതിയ സമയം, ട്രിപ്പ് റദ്ദാക്കൽ തുടങ്ങിയവ ഇവിടെ എഴുതുക..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100 resize-y"
                />
              </div>

              <div>
                <label
                  htmlFor="tip-sender"
                  className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                >
                  നിങ്ങളുടെ പേര് / സ്ഥലം (ഓപ്ഷണൽ) · Name / Place (Optional)
                </label>
                <input
                  id="tip-sender"
                  type="text"
                  maxLength={80}
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="ഉദാ: അൻവർ · കോട്ടക്കടവ്"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'അയയ്ക്കുന്നു... · Sending...'
                    : 'അഡ്മിന് അയയ്ക്കുക · Send to Admin'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
