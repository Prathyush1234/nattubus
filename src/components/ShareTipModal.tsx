import { CheckCircle2, ExternalLink, MessageCircle, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ROUTES } from '../data/busSchedules';
import { CommuterTipCategory, RouteId } from '../types/bus';
import { notifyKodularOpenExternalUrl } from '../utils/kodular';

interface ShareTipModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRouteId?: RouteId | 'all';
  whatsappNumber?: string;
}

const CATEGORIES: { id: CommuterTipCategory; ml: string; en: string }[] = [
  { id: 'new_timing', ml: 'പുതിയ ബസ് സമയം', en: 'New Bus' },
  { id: 'timing_change', ml: 'സമയ മാറ്റം', en: 'Time Change' },
  { id: 'route_info', ml: 'ഇന്നത്തെ റൂട്ട് വിവരം', en: 'Route Info' },
  { id: 'other', ml: 'മറ്റുള്ളവ', en: 'Other' },
];

function normalizeWhatsappDigits(raw: string | undefined): string {
  const digits = (raw ?? '').replace(/\D/g, '').slice(0, 20);
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function ShareTipModal({
  isOpen,
  onClose,
  defaultRouteId,
  whatsappNumber,
}: ShareTipModalProps) {
  const [category, setCategory] = useState<CommuterTipCategory>('new_timing');
  const [routeId, setRouteId] = useState<RouteId | 'general'>(
    defaultRouteId && defaultRouteId !== 'all' ? defaultRouteId : 'kottakkadavu'
  );
  const [busName, setBusName] = useState('');
  const [suggestedTime, setSuggestedTime] = useState('');
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState('');
  const [submittedUrl, setSubmittedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && defaultRouteId && defaultRouteId !== 'all') {
      setRouteId(defaultRouteId);
    }
  }, [isOpen, defaultRouteId]);

  const cleanPhone = useMemo(
    () => normalizeWhatsappDigits(whatsappNumber),
    [whatsappNumber]
  );

  const whatsappText = useMemo(() => {
    const catMeta = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];
    const routeObj = routeId !== 'general' ? ROUTES.find((r) => r.id === routeId) : null;
    const routeText = routeObj
      ? `${routeObj.nameMl} (${routeObj.nameEn})`
      : 'പൊതുവായ വിവരം (All Routes)';

    const lines = [
      `*നാട്ടുബസ് വിവരങ്ങൾ · Nattubus Info*`,
      `• തരം / Type: ${catMeta.ml} (${catMeta.en})`,
      `• റൂട്ട് / Route: ${routeText}`,
    ];
    if (busName.trim()) {
      lines.push(`• ബസ് / Bus: ${busName.trim()}`);
    }
    if (suggestedTime.trim()) {
      lines.push(`• സമയം / Time: ${suggestedTime.trim()}`);
    }
    lines.push(`• വിവരം / Details: ${message.trim()}`);
    if (senderName.trim()) {
      lines.push(`• അയച്ചത് / From: ${senderName.trim()}`);
    }
    return lines.join('\n');
  }, [category, routeId, busName, suggestedTime, message, senderName]);

  const whatsappUrl = useMemo(() => {
    const encoded = encodeURIComponent(whatsappText);
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }, [cleanPhone, whatsappText]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 3) {
      setErrorMsg('ദയവായി കുറഞ്ഞത് 3 അക്ഷരമെങ്കിലും വിവരം നൽകുക.');
      return;
    }

    setErrorMsg(null);
    const targetUrl = whatsappUrl;
    notifyKodularOpenExternalUrl(targetUrl);

    const anchor = document.createElement('a');
    anchor.href = targetUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    setSubmittedUrl(targetUrl);
  };

  const handleReset = () => {
    setSubmittedUrl(null);
    setBusName('');
    setSuggestedTime('');
    setMessage('');
    setSenderName('');
    setErrorMsg(null);
  };

  const handleClose = () => {
    setSubmittedUrl(null);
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
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="share-tip-title"
                className="font-brand text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100 truncate"
              >
                WhatsApp വഴി അയയ്ക്കുക · Share on WhatsApp
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                ബസ് സമയ മാറ്റങ്ങളോ പുതിയ റൂട്ട് വിവരങ്ങളോ WhatsApp വഴി അയയ്ക്കാം
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close WhatsApp share modal"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-zinc-900 border border-[#E5DBC8] dark:border-zinc-800 text-stone-700 dark:text-zinc-200 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {submittedUrl ? (
            <div className="py-6 text-center space-y-4">
              <span className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </span>
              <div className="space-y-1.5">
                <h3 className="font-brand text-lg font-bold text-stone-900 dark:text-stone-100">
                  WhatsApp സന്ദേശം തയ്യാറാണ്!
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400">
                  WhatsApp തുറന്നിട്ടില്ലെങ്കിൽ താഴെയുള്ള ബട്ടണിൽ അമർത്തുക.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <a
                  href={submittedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => notifyKodularOpenExternalUrl(submittedUrl)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp തുറക്കുക · Open WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-[#E5DBC8] dark:border-zinc-700 text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-200"
                >
                  മറ്റൊന്ന് എഴുതുക · New Message
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-200 dark:bg-zinc-800 text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-200"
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
                        <div
                          className={`text-[11px] font-normal ${
                            active ? 'text-emerald-100' : 'text-stone-500 dark:text-zinc-400'
                          }`}
                        >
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
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp-ൽ അയയ്ക്കുക · Send via WhatsApp</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
