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

interface CategoryConfig {
  id: CommuterTipCategory;
  ml: string;
  en: string;
  headerSubtitleMl: string;
  whatsappHeading: string;
  detailsLabelMl: string;
  detailsLabelEn: string;
  detailsPlaceholder: string;
  detailsRequired: boolean;
}

const CATEGORIES: CategoryConfig[] = [
  {
    id: 'new_timing',
    ml: 'പുതിയ ബസ് സമയം',
    en: 'New Bus',
    headerSubtitleMl: 'ലിസ്റ്റിൽ ഇല്ലാത്ത പുതിയ ബസിന്റെ വിവരങ്ങൾ അയയ്ക്കാം',
    whatsappHeading: '*നാട്ടുബസ് - പുതിയ ബസ് സമയം*',
    detailsLabelMl: 'കൂടുതൽ വിവരങ്ങൾ (ഓപ്ഷണൽ)',
    detailsLabelEn: 'Extra Notes (Optional)',
    detailsPlaceholder: 'സ്റ്റോപ്പുകൾ, എത്തുന്ന സമയം, വഴി തുടങ്ങിയവ ഉണ്ടെങ്കിൽ എഴുതുക...',
    detailsRequired: false,
  },
  {
    id: 'timing_change',
    ml: 'സമയ മാറ്റം',
    en: 'Time Change',
    headerSubtitleMl: 'നിലവിലുള്ള ബസിന്റെ സമയമാറ്റമോ ട്രിപ്പ് റദ്ദാക്കലോ അറിയിക്കാം',
    whatsappHeading: '*നാട്ടുബസ് - ബസ് സമയ മാറ്റം*',
    detailsLabelMl: 'മാറ്റത്തിന്റെ വിവരം',
    detailsLabelEn: 'Change Details',
    detailsPlaceholder: 'സമയം നേരത്തെയാക്കിയോ, വൈകിയോ, അല്ലെങ്കിൽ ട്രിപ്പ് റദ്ദാക്കിയോ എന്ന് എഴുതുക...',
    detailsRequired: false,
  },
  {
    id: 'route_info',
    ml: 'ഇന്നത്തെ റൂട്ട് വിവരം',
    en: 'Route Info',
    headerSubtitleMl: 'ഇന്നത്തെ റോഡ് തടസ്സമോ വഴിമാറ്റമോ ബസ് സർവീസ് വിവരങ്ങളോ പങ്കിടാം',
    whatsappHeading: '*നാട്ടുബസ് - ഇന്നത്തെ റൂട്ട് വിവരം*',
    detailsLabelMl: 'ഇന്നത്തെ റൂട്ട് വിവരം',
    detailsLabelEn: "Today's Route Details",
    detailsPlaceholder: 'ഇന്ന് ബസ് ഓടുന്നുണ്ടോ, വഴിതിരിച്ചുവിടൽ, റോഡ് പണി തുടങ്ങിയ വിവരങ്ങൾ എഴുതുക...',
    detailsRequired: true,
  },
  {
    id: 'other',
    ml: 'മറ്റുള്ളവ',
    en: 'Other',
    headerSubtitleMl: 'ആപ്പിനെക്കുറിച്ചുള്ള അഭിപ്രായങ്ങളോ മറ്റ് സന്ദേശങ്ങളോ അയയ്ക്കാം',
    whatsappHeading: '*നാട്ടുബസ് - പൊതുവായ സന്ദേശം*',
    detailsLabelMl: 'നിങ്ങളുടെ സന്ദേശം',
    detailsLabelEn: 'Your Message',
    detailsPlaceholder: 'നിങ്ങളുടെ അഭിപ്രായങ്ങളോ നിർദ്ദേശങ്ങളോ മറ്റ് വിവരങ്ങളോ ഇവിടെ എഴുതുക...',
    detailsRequired: true,
  },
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
  const [startPlace, setStartPlace] = useState('');
  const [busName, setBusName] = useState('');
  const [oldTime, setOldTime] = useState('');
  const [suggestedTime, setSuggestedTime] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState('');
  const [submittedUrl, setSubmittedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && defaultRouteId && defaultRouteId !== 'all') {
      setRouteId(defaultRouteId);
    }
  }, [isOpen, defaultRouteId]);

  const activeCategory = useMemo(
    () => CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0],
    [category]
  );

  const cleanPhone = useMemo(
    () => normalizeWhatsappDigits(whatsappNumber),
    [whatsappNumber]
  );

  const whatsappText = useMemo(() => {
    const routeObj = routeId !== 'general' ? ROUTES.find((r) => r.id === routeId) : null;
    const routeText = routeObj
      ? `${routeObj.nameMl} (${routeObj.nameEn})`
      : 'പൊതുവായ വിവരം (All Routes)';

    const lines: string[] = [activeCategory.whatsappHeading];

    if (category === 'new_timing') {
      lines.push(`• റൂട്ട് / Route: ${routeText}`);
      if (startPlace.trim()) {
        lines.push(`• പുറപ്പെടുന്ന സ്ഥലം / Start: ${startPlace.trim()}`);
      }
      if (busName.trim()) {
        lines.push(`• ബസ് / Bus: ${busName.trim()}`);
      }
      if (suggestedTime.trim()) {
        lines.push(`• ബസ് സമയം / Time: ${suggestedTime.trim()}`);
      }
      if (message.trim()) {
        lines.push(`• കൂടുതൽ വിവരം / Notes: ${message.trim()}`);
      }
    } else if (category === 'timing_change') {
      lines.push(`• റൂട്ട് / Route: ${routeText}`);
      if (busName.trim()) {
        lines.push(`• ബസ് / Bus: ${busName.trim()}`);
      }
      if (oldTime.trim()) {
        lines.push(`• പഴയ സമയം / Old Time: ${oldTime.trim()}`);
      }
      if (suggestedTime.trim()) {
        lines.push(`• പുതിയ സമയം / New Time: ${suggestedTime.trim()}`);
      }
      if (message.trim()) {
        lines.push(`• മാറ്റത്തിന്റെ വിവരം / Details: ${message.trim()}`);
      }
    } else if (category === 'route_info') {
      lines.push(`• റൂട്ട് / Route: ${routeText}`);
      if (busName.trim()) {
        lines.push(`• ബസ് / Bus: ${busName.trim()}`);
      }
      if (suggestedTime.trim()) {
        lines.push(`• സമയം / Time: ${suggestedTime.trim()}`);
      }
      if (message.trim()) {
        lines.push(`• റൂട്ട് വിവരം / Info: ${message.trim()}`);
      }
    } else {
      if (subject.trim()) {
        lines.push(`• വിഷയം / Subject: ${subject.trim()}`);
      }
      if (message.trim()) {
        lines.push(`• സന്ദേശം / Message: ${message.trim()}`);
      }
    }

    if (senderName.trim()) {
      lines.push(`• അയച്ചത് / From: ${senderName.trim()}`);
    }

    return lines.join('\n');
  }, [
    activeCategory.whatsappHeading,
    category,
    routeId,
    startPlace,
    busName,
    oldTime,
    suggestedTime,
    subject,
    message,
    senderName,
  ]);

  const whatsappUrl = useMemo(() => {
    const encoded = encodeURIComponent(whatsappText);
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }, [cleanPhone, whatsappText]);

  if (!isOpen) return null;

  const handleCategoryChange = (nextCategory: CommuterTipCategory) => {
    setCategory(nextCategory);
    setErrorMsg(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedMessage = message.trim();

    if (category === 'new_timing') {
      const hasBusAndTime = busName.trim().length >= 2 && suggestedTime.trim().length >= 2;
      if (!hasBusAndTime && trimmedMessage.length < 3) {
        setErrorMsg('ദയവായി ബസിന്റെ പേരും സമയവും നൽകുക, അല്ലെങ്കിൽ വിവരങ്ങൾ എഴുതുക.');
        return;
      }
    } else if (category === 'timing_change') {
      const hasChangeFields =
        busName.trim().length >= 2 &&
        (suggestedTime.trim().length >= 2 || oldTime.trim().length >= 2);
      if (!hasChangeFields && trimmedMessage.length < 3) {
        setErrorMsg('ദയവായി ബസിന്റെ പേരും പുതിയ സമയവും അല്ലെങ്കിൽ മാറ്റത്തിന്റെ വിവരവും നൽകുക.');
        return;
      }
    } else if (trimmedMessage.length < 3) {
      setErrorMsg('ദയവായി കുറഞ്ഞത് 3 അക്ഷരമെങ്കിലും വിവരം നൽകുക.');
      return;
    }

    setErrorMsg(null);
    const targetUrl = whatsappUrl;
    notifyKodularOpenExternalUrl(targetUrl);
    setSubmittedUrl(targetUrl);
    window.location.href = targetUrl;
  };

  const handleReset = () => {
    setSubmittedUrl(null);
    setStartPlace('');
    setBusName('');
    setOldTime('');
    setSuggestedTime('');
    setSubject('');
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
                {activeCategory.headerSubtitleMl}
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
                  onClick={(e) => {
                    e.preventDefault();
                    notifyKodularOpenExternalUrl(submittedUrl);
                    window.location.href = submittedUrl;
                  }}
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
              {/* Category Selector */}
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
                        onClick={() => handleCategoryChange(cat.id)}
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

              {/* Category-Specific Fields */}
              {category !== 'other' ? (
                <>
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

                  {category === 'new_timing' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="tip-bus-name"
                            className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                          >
                            പുതിയ ബസിന്റെ പേര് · Bus Name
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
                            പുറപ്പെടുന്ന സമയം · Departure Time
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
                          htmlFor="tip-start-place"
                          className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                        >
                          സ്റ്റാർട്ട് ചെയ്യുന്ന സ്ഥലം (ഓപ്ഷണൽ) · Starting Place
                        </label>
                        <input
                          id="tip-start-place"
                          type="text"
                          maxLength={80}
                          value={startPlace}
                          onChange={(e) => setStartPlace(e.target.value)}
                          placeholder="ഉദാ: കോട്ടക്കടവ് / വള്ളിക്കുന്ന്"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                        />
                      </div>
                    </div>
                  )}

                  {category === 'timing_change' && (
                    <div className="space-y-3">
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
                          placeholder="സമയമാറ്റമുള്ള ബസിന്റെ പേര് (ഉദാ: SMART)"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="tip-old-time"
                            className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                          >
                            പഴയ സമയം · Old Time
                          </label>
                          <input
                            id="tip-old-time"
                            type="text"
                            maxLength={32}
                            value={oldTime}
                            onChange={(e) => setOldTime(e.target.value)}
                            placeholder="ഉദാ: 8:00 AM"
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="tip-time"
                            className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                          >
                            പുതിയ സമയം · New Time
                          </label>
                          <input
                            id="tip-time"
                            type="text"
                            maxLength={32}
                            value={suggestedTime}
                            onChange={(e) => setSuggestedTime(e.target.value)}
                            placeholder="ഉദാ: 8:15 AM"
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {category === 'route_info' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="tip-bus-name"
                          className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                        >
                          ബസ് (ഉണ്ടെങ്കിൽ) · Bus (Optional)
                        </label>
                        <input
                          id="tip-bus-name"
                          type="text"
                          maxLength={80}
                          value={busName}
                          onChange={(e) => setBusName(e.target.value)}
                          placeholder="ഉദാ: കെ.എസ്.ആർ.ടി.സി / പ്രൈവറ്റ്"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="tip-time"
                          className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                        >
                          സമയം (ഉണ്ടെങ്കിൽ) · Time (Optional)
                        </label>
                        <input
                          id="tip-time"
                          type="text"
                          maxLength={32}
                          value={suggestedTime}
                          onChange={(e) => setSuggestedTime(e.target.value)}
                          placeholder="ഉദാ: രാവിലെ 9:30"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                        />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <label
                    htmlFor="tip-subject"
                    className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                  >
                    വിഷയം (ഓപ്ഷണൽ) · Subject (Optional)
                  </label>
                  <input
                    id="tip-subject"
                    type="text"
                    maxLength={80}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="ഉദാ: പുതിയ നിർദ്ദേശം / അഭിപ്രായം / പിഴവ് അറിയിക്കാൻ"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="tip-message"
                  className="block text-xs font-semibold text-stone-600 dark:text-zinc-400 mb-1.5"
                >
                  {activeCategory.detailsLabelMl} · {activeCategory.detailsLabelEn}
                  {activeCategory.detailsRequired ? ' *' : ''}
                </label>
                <textarea
                  id="tip-message"
                  rows={3}
                  required={activeCategory.detailsRequired}
                  maxLength={600}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={activeCategory.detailsPlaceholder}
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

              {/* Live WhatsApp Message Matter Preview */}
              <div className="rounded-2xl bg-white/80 dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] p-3 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-400">
                  WhatsApp സന്ദേശ മാതൃക · Message Preview
                </div>
                <pre className="text-xs font-sans text-stone-700 dark:text-zinc-300 whitespace-pre-wrap break-words leading-relaxed">
                  {whatsappText}
                </pre>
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
