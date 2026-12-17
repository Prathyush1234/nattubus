import { Download, RefreshCw, Smartphone, Sparkles, X } from 'lucide-react';
import { AppReleaseConfig } from '../types/bus';
import {
  KodularEnvInfo,
  notifyKodularOpenExternalUrl,
  performCacheBustingReload,
} from '../utils/kodular';

interface UpdatePromptBannerProps {
  hasWebUpdate: boolean;
  latestWebVersion: string;
  hasKodularUpdate: boolean;
  releaseConfig: AppReleaseConfig | null;
  kodularEnv: KodularEnvInfo;
  onDismissWeb: () => void;
  onDismissKodular: () => void;
}

export function UpdatePromptBanner({
  hasWebUpdate,
  latestWebVersion,
  hasKodularUpdate,
  releaseConfig,
  kodularEnv,
  onDismissWeb,
  onDismissKodular,
}: UpdatePromptBannerProps) {
  if (!hasWebUpdate && !hasKodularUpdate) return null;

  const isMandatoryKodularBlock = Boolean(
    hasKodularUpdate && releaseConfig?.isMandatory && kodularEnv.isKodularWrapper
  );

  return (
    <>
      {/* Mandatory Kodular APK Update Modal when enforced by Admin inside Kodular wrapper */}
      {isMandatoryKodularBlock && releaseConfig && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mandatory-kodular-update-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-3xl bg-[#FAF6EE] dark:bg-[#111512] border border-[#E5DBC8] dark:border-[#242C26] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="mandatory-kodular-update-title"
                  className="font-brand text-lg font-bold text-stone-900 dark:text-stone-100"
                >
                  ആപ്പ് അപ്‌ഡേറ്റ് ചെയ്യണം · Update Required
                </h2>
                <p className="text-xs text-stone-600 dark:text-zinc-400">
                  നാട്ടുബസ് പുതിയ പതിപ്പ് v{releaseConfig.kodularVersionName}
                </p>
              </div>
            </div>

            {(releaseConfig.releaseNotesMl || releaseConfig.releaseNotesEn) && (
              <div className="rounded-2xl bg-white/80 dark:bg-[#171C18] border border-[#E5DBC8] dark:border-[#242C26] p-3.5 text-xs sm:text-sm text-stone-700 dark:text-stone-300 space-y-1">
                {releaseConfig.releaseNotesMl && <p>{releaseConfig.releaseNotesMl}</p>}
                {releaseConfig.releaseNotesEn && (
                  <p className="text-stone-500 dark:text-zinc-400">
                    {releaseConfig.releaseNotesEn}
                  </p>
                )}
              </div>
            )}

            <a
              href={releaseConfig.apkDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => notifyKodularOpenExternalUrl(releaseConfig.apkDownloadUrl)}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>പുതിയ ആപ്പ് ഡൗൺലോഡ് ചെയ്യുക · Download v{releaseConfig.kodularVersionName}</span>
            </a>
          </div>
        </div>
      )}

      {/* Non-blocking Inline Update Banners */}
      <div className="space-y-2.5 mb-4">
        {hasWebUpdate && (
          <div
            role="status"
            className="rounded-2xl bg-emerald-900 text-white dark:bg-[#132219] border border-emerald-700/60 dark:border-emerald-700/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white/15 text-amber-300 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold leading-snug">
                  ആപ്പിൽ പുതിയ അപ്‌ഡേറ്റ് വന്നിട്ടുണ്ട് (v{latestWebVersion}) · New App Update Ready
                </p>
                <p className="text-[11px] sm:text-xs text-emerald-100/85">
                  പുതിയ ബസ് സമയങ്ങളും ഫീച്ചറുകളും ലഭിക്കാൻ റീലോഡ് ചെയ്യുക
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => void performCacheBustingReload()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>അപ്‌ഡേറ്റ് ചെയ്യുക · Update</span>
              </button>
              <button
                type="button"
                onClick={onDismissWeb}
                aria-label="Dismiss web update notice"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {hasKodularUpdate && !isMandatoryKodularBlock && releaseConfig && (
          <div
            role="status"
            className="rounded-2xl bg-amber-50 dark:bg-[#19150C] border border-amber-300/80 dark:border-amber-700/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-amber-200/70 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 leading-snug">
                  കോഡുലാർ ആപ്പ് പുതിയ പതിപ്പ് (v{releaseConfig.kodularVersionName}) ലഭ്യമാണ് · New APK Update
                </p>
                <p className="text-[11px] sm:text-xs text-stone-600 dark:text-zinc-400 truncate">
                  {releaseConfig.releaseNotesMl || releaseConfig.releaseNotesEn || 'Tap Download to install the latest Android app update.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <a
                href={releaseConfig.apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => notifyKodularOpenExternalUrl(releaseConfig.apkDownloadUrl)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ഡൗൺലോഡ് · Download APK</span>
              </a>
              <button
                type="button"
                onClick={onDismissKodular}
                aria-label="Dismiss Kodular APK update notice"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-amber-200/50 dark:bg-zinc-800 hover:bg-amber-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-300 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
