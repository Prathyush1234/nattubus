import { Moon, Sun } from 'lucide-react';
import { useRef } from 'react';
import { TabId } from '../types/bus';

interface HeaderProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onLogoFiveTap: () => void;
  onTapHint?: (remaining: number | null) => void;
}

function AnimatedBusEmblem() {
  return (
    <span className="relative w-16 h-11 sm:w-[72px] sm:h-12 rounded-2xl bg-gradient-to-br from-teal-700 via-teal-800 to-emerald-950 dark:from-teal-500 dark:via-teal-600 dark:to-emerald-800 text-white flex items-center justify-center shrink-0 shadow-md shadow-teal-900/20 dark:shadow-black/40 ring-1 ring-white/25 overflow-hidden">
      <svg
        viewBox="0 0 64 40"
        className="w-full h-full"
        fill="none"
        aria-hidden="true"
      >
        {/* Scrolling highway road dashes */}
        <g className="animated-bus-road" opacity="0.75">
          <line x1="0" y1="34.5" x2="8" y2="34.5" stroke="#99f6e4" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="14" y1="34.5" x2="22" y2="34.5" stroke="#99f6e4" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="28" y1="34.5" x2="36" y2="34.5" stroke="#99f6e4" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="42" y1="34.5" x2="50" y2="34.5" stroke="#99f6e4" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="56" y1="34.5" x2="64" y2="34.5" stroke="#99f6e4" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="70" y1="34.5" x2="78" y2="34.5" stroke="#99f6e4" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* Subtle breeze / speed streaks behind the bus */}
        <g className="animated-bus-wind">
          <line x1="3" y1="14" x2="7.5" y2="14" stroke="#ccfbf1" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="2" y1="19.5" x2="6.5" y2="19.5" stroke="#99f6e4" strokeWidth="1.4" strokeLinecap="round" />
        </g>

        {/* Bus Chassis & Body with gentle bounce */}
        <g className="animated-bus-body">
          {/* Warm glowing headlight beam */}
          <path d="M52 24.5L63 20.5V30.5L52 27.5Z" fill="#fef08a" opacity="0.28" />

          {/* Main Kerala bus body */}
          <rect
            x="9"
            y="8"
            width="43"
            height="21"
            rx="4.5"
            fill="#ffffff"
          />
          {/* Classic Kerala amber-orange lower stripe */}
          <path
            d="M9 21.5H52V24.5C52 26.985 49.985 29 47.5 29H13.5C11.015 29 9 26.985 9 24.5V21.5Z"
            fill="#f59e0b"
          />
          {/* Thin red accent trim */}
          <rect x="9" y="20.5" width="43" height="1.6" fill="#dc2626" />

          {/* Roof destination board */}
          <rect x="17" y="5.8" width="21" height="2.6" rx="1.2" fill="#fde68a" />

          {/* Passenger Windows */}
          <rect x="12" y="11" width="7" height="7" rx="1.4" fill="#0f766e" />
          <rect x="20.5" y="11" width="7" height="7" rx="1.4" fill="#0f766e" />
          <rect x="29" y="11" width="7" height="7" rx="1.4" fill="#0f766e" />
          <rect x="37.5" y="11" width="5.5" height="7" rx="1.4" fill="#0f766e" />

          {/* Front curved windshield */}
          <path
            d="M44.5 11H49.2C50.2 11 51 11.7 51.2 12.7L51.6 18.2H44.5V11Z"
            fill="#0d9488"
          />
          {/* Windshield shine */}
          <line x1="46.2" y1="12.5" x2="48.5" y2="16.8" stroke="#99f6e4" strokeWidth="1.1" strokeLinecap="round" opacity="0.65" />

          {/* Glowing Headlight */}
          <circle cx="51.2" cy="25.8" r="1.8" fill="#fef08a" />
        </g>

        {/* Rear & Front Spinning Wheels */}
        <g className="animated-bus-wheel" style={{ transformOrigin: '19px 29.5px' }}>
          <circle cx="19" cy="29.5" r="4.1" fill="#18181b" stroke="#ffffff" strokeWidth="1.6" />
          <circle cx="19" cy="29.5" r="1.3" fill="#e4e4e7" />
          <line x1="19" y1="26.5" x2="19" y2="32.5" stroke="#a1a1aa" strokeWidth="1.1" />
          <line x1="16" y1="29.5" x2="22" y2="29.5" stroke="#a1a1aa" strokeWidth="1.1" />
        </g>
        <g className="animated-bus-wheel" style={{ transformOrigin: '43px 29.5px' }}>
          <circle cx="43" cy="29.5" r="4.1" fill="#18181b" stroke="#ffffff" strokeWidth="1.6" />
          <circle cx="43" cy="29.5" r="1.3" fill="#e4e4e7" />
          <line x1="43" y1="26.5" x2="43" y2="32.5" stroke="#a1a1aa" strokeWidth="1.1" />
          <line x1="40" y1="29.5" x2="46" y2="29.5" stroke="#a1a1aa" strokeWidth="1.1" />
        </g>
      </svg>
    </span>
  );
}

export function Header({
  activeTab,
  onSelectTab,
  isDark,
  onToggleTheme,
  onLogoFiveTap,
  onTapHint,
}: HeaderProps) {
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const handleLogoTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
    }

    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onTapHint?.(null);
      onLogoFiveTap();
      return;
    }

    if (tapCountRef.current >= 3) {
      onTapHint?.(5 - tapCountRef.current);
    }

    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
      onTapHint?.(null);
    }, 2200);
  };

  const navItems: { id: TabId; labelMl: string; labelEn: string }[] = [
    { id: 'home', labelMl: 'ഹോം', labelEn: 'Home' },
    { id: 'routes', labelMl: 'റൂട്ടുകൾ', labelEn: 'Routes' },
    { id: 'map', labelMl: 'ലൈവ് മാപ്പ്', labelEn: 'Live Map' },
  ];

  return (
    <header className="sticky top-0 z-30 h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] bg-[#FAF6EE]/95 dark:bg-[#080908]/95 backdrop-blur-xl border-b border-[#E5DBC8] dark:border-[#1B1E1C]">
      <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark with Animated Bus & Stylish Bilingual Display Font */}
        <button
          type="button"
          onClick={handleLogoTap}
          aria-label="Nattubus നാട്ടുബസ് — tap 5 times for admin panel"
          className="min-h-[44px] flex items-center gap-3 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-2xl px-1 -ml-1 select-none active:scale-[0.98] transition-transform"
        >
          <AnimatedBusEmblem />
          <span className="font-brand text-xl sm:text-[22px] leading-none font-extrabold tracking-tight whitespace-nowrap flex items-baseline gap-1.5">
            <span className="bg-gradient-to-r from-emerald-900 via-emerald-700 to-amber-700 dark:from-emerald-300 dark:via-teal-200 dark:to-amber-300 bg-clip-text text-transparent">
              നാട്ടുബസ്
            </span>
            <span className="text-stone-400 dark:text-zinc-600 font-normal text-base" aria-hidden="true">
              ·
            </span>
            <span className="text-stone-800 dark:text-stone-100 font-bold text-base sm:text-lg tracking-tight">
              Nattubus
            </span>
          </span>
        </button>

        {/* Zone 2: Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-8 h-full" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative h-full px-1 text-sm font-medium whitespace-nowrap shrink-0 flex items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                  isActive
                    ? 'text-emerald-900 dark:text-emerald-300 font-semibold'
                    : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100'
                }`}
              >
                <span>
                  {item.labelMl} · {item.labelEn}
                </span>
                {isActive && (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-emerald-700 to-amber-600 dark:from-emerald-400 dark:to-amber-400 rounded-full"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="min-h-[44px] min-w-[44px] px-3 rounded-2xl border border-[#E5DBC8] dark:border-[#242825] bg-white/95 dark:bg-[#111312] text-stone-700 dark:text-stone-200 hover:bg-[#F5EFE4] dark:hover:bg-[#191C1A] flex items-center justify-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 shadow-xs"
          >
            {isDark ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
