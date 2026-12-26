import { Play, Compass, Flag, Wrench, Car, Palette, Settings, User } from 'lucide-react';
import { formatMoney } from '../game/storage';
import type { CarDefinition, WeatherId } from '../game/types';
import { WEATHER_OPTIONS, type GameModeDef } from '../game/catalog';

interface MainMenuProps {
  profileName: string;
  cash: number;
  level: number;
  xpPct: number;
  unclaimedChallenges: number;
  selectedCar: CarDefinition;
  selectedMode: GameModeDef;
  weather: WeatherId;
  onPlay: () => void;
  onOpenWorld: () => void;
  onOpenGarage: () => void;
  onOpenCustomization: () => void;
  onOpenCars: () => void;
  onOpenModes: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onChangeWeather: (w: WeatherId) => void;
}

export function MainMenu({
  profileName,
  cash,
  level,
  xpPct,
  unclaimedChallenges,
  selectedCar,
  selectedMode,
  weather,
  onPlay,
  onOpenWorld,
  onOpenGarage,
  onOpenCustomization,
  onOpenCars,
  onOpenModes,
  onOpenSettings,
  onOpenProfile,
  onChangeWeather,
}: MainMenuProps) {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-7"
      style={{
        paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
    >
      {/* Top Bar: Clean brand + clickable Driver Profile / Cash / Level */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto">
          <div className="text-[10px] font-bold tracking-[.27em] text-orange-400 mb-1">NEXT GENERATION EDITION</div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-none">
            STREET RACING <span className="text-[#FF6B1A]">X</span>
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-white/60">
            {selectedCar.name} <span className="mx-1.5 text-white/30">·</span> {selectedMode.title}
          </p>
        </div>

        <button
          onClick={onOpenProfile}
          className="pointer-events-auto flex items-center gap-4 bg-[#0a0c11]/88 hover:bg-[#141821] border border-white/10 rounded-lg px-4 py-2.5 transition-colors cursor-pointer text-left"
        >
          <div className="hidden sm:flex items-center gap-2 pr-4 border-r border-white/10">
            <div className="relative w-8 h-8 rounded-lg bg-[#FF6B1A]/15 text-[#FF6B1A] flex items-center justify-center">
              <User className="w-4 h-4" />
              {unclaimedChallenges > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF6B1A] text-[#08090C] font-mono-tech text-[10px] font-bold flex items-center justify-center">
                  {unclaimedChallenges}
                </span>
              )}
            </div>
            <div>
              <div className="text-[10px] text-white/45 leading-none">Player Profile</div>
              <div className="text-xs font-semibold text-white mt-0.5 max-w-[110px] truncate">{profileName}</div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-white/50 font-medium">Cash</div>
            <div className="font-mono-tech text-sm sm:text-base font-bold text-[#FF6B1A]">
              {formatMoney(cash)}
            </div>
          </div>

          <div className="h-7 w-px bg-white/10" />

          <div className="min-w-[78px]">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>Level {level}</span>
              <span className="font-mono-tech">{Math.round(xpPct)}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-[#FF6B1A] transition-all duration-300" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </button>
      </div>

      {/* Bottom Commercial Navigation Dock (center 3D car stays unobstructed) */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            onClick={onPlay}
            className="flex items-center gap-2.5 bg-[#FF6B1A] hover:bg-[#ff7f36] active:scale-[0.98] text-[#08090C] font-display font-extrabold text-sm sm:text-base tracking-wide px-6 py-3 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            Play
          </button>

          <button
            onClick={onOpenWorld}
            className="flex items-center gap-1.5 bg-[#0d1017]/90 hover:bg-[#171c26] border border-white/12 text-white font-medium text-xs sm:text-sm px-3.5 py-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Compass className="w-4 h-4 text-[#FF6B1A]" />
            Open World
          </button>

          <button
            onClick={onOpenModes}
            className="flex items-center gap-1.5 bg-[#0d1017]/90 hover:bg-[#171c26] border border-white/12 text-white font-medium text-xs sm:text-sm px-3.5 py-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Flag className="w-4 h-4 text-[#FF6B1A]" />
            Race Events
          </button>

          <button
            onClick={onOpenGarage}
            className="flex items-center gap-1.5 bg-[#0d1017]/90 hover:bg-[#171c26] border border-white/12 text-white font-medium text-xs sm:text-sm px-3.5 py-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wrench className="w-4 h-4 text-[#FF6B1A]" />
            Garage
          </button>

          <button
            onClick={onOpenCars}
            className="flex items-center gap-1.5 bg-[#0d1017]/90 hover:bg-[#171c26] border border-white/12 text-white font-medium text-xs sm:text-sm px-3.5 py-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Car className="w-4 h-4 text-[#FF6B1A]" />
            Car Collection
          </button>

          <button
            onClick={onOpenCustomization}
            className="flex items-center gap-1.5 bg-[#0d1017]/90 hover:bg-[#171c26] border border-white/12 text-white font-medium text-xs sm:text-sm px-3.5 py-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Palette className="w-4 h-4 text-[#FF6B1A]" />
            Customization
          </button>

          <button
            onClick={onOpenProfile}
            className="relative flex items-center gap-1.5 bg-[#0d1017]/90 hover:bg-[#171c26] border border-white/12 text-white font-medium text-xs sm:text-sm px-3.5 py-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <User className="w-4 h-4 text-[#FF6B1A]" />
            Profile
            {unclaimedChallenges > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded bg-[#FF6B1A] text-[#08090C] font-mono-tech text-[10px] font-bold">
                {unclaimedChallenges}
              </span>
            )}
          </button>

          <button
            onClick={onOpenSettings}
            className="flex items-center gap-1.5 bg-[#0d1017]/90 hover:bg-[#171c26] border border-white/12 text-white font-medium text-xs sm:text-sm px-3.5 py-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4 text-white/75" />
            Settings
          </button>
        </div>

        {/* Time & Weather Switcher */}
        <div className="pointer-events-auto flex items-center gap-1 bg-[#0a0c11]/88 border border-white/10 rounded-lg p-1 self-start lg:self-auto shrink-0">
          {WEATHER_OPTIONS.map((w) => (
            <button
              key={w.id}
              onClick={() => onChangeWeather(w.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                weather === w.id
                  ? 'bg-[#FF6B1A] text-[#08090C] font-semibold'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              {w.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
