import { Clock, ListFilter, MapPin } from 'lucide-react';
import { TabId } from '../types/bus';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  isSharingRide: boolean;
}

export function BottomNav({ activeTab, onSelectTab, isSharingRide }: BottomNavProps) {
  const tabs: {
    id: TabId;
    labelMl: string;
    labelEn: string;
    icon: typeof Clock;
  }[] = [
    { id: 'home', labelMl: 'ഹോം', labelEn: 'Home', icon: Clock },
    { id: 'routes', labelMl: 'റൂട്ടുകൾ', labelEn: 'Routes', icon: ListFilter },
    { id: 'map', labelMl: 'ലൈവ് മാപ്പ്', labelEn: 'Live Map', icon: MapPin },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[calc(4rem+env(safe-area-inset-bottom))] bg-[#FAF6EE]/95 dark:bg-[#080908]/95 backdrop-blur-xl border-t border-[#E5DBC8] dark:border-[#1B1E1C] pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-6px_rgba(68,52,32,0.1)] dark:shadow-[0_-4px_24px_-6px_rgba(0,0,0,0.65)]"
    >
      <div className="grid grid-cols-3 h-16 max-w-lg mx-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-700 ${
                isActive
                  ? 'text-emerald-800 dark:text-emerald-300'
                  : 'text-stone-500 dark:text-zinc-400 hover:text-stone-800 dark:hover:text-zinc-200'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 w-9 h-0.5 rounded-full bg-gradient-to-r from-emerald-700 to-amber-600 dark:from-emerald-400 dark:to-amber-400"
                  aria-hidden="true"
                />
              )}
              <div className="relative flex items-center justify-center">
                <Icon
                  className={`w-5 h-5 transition-transform duration-150 ${
                    isActive ? 'stroke-[2.25] scale-105' : 'stroke-[1.75]'
                  }`}
                  aria-hidden="true"
                />
                {tab.id === 'map' && isSharingRide && (
                  <span
                    className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[#FAF6EE] dark:ring-[#080908]"
                    aria-label="Live ride sharing active"
                  />
                )}
              </div>
              <span className="text-[11px] font-semibold leading-tight whitespace-nowrap truncate max-w-full">
                {tab.labelMl} <span className="font-normal opacity-80">· {tab.labelEn}</span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
