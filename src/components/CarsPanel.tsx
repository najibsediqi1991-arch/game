import { ArrowLeft, Check, Lock } from 'lucide-react';
import { CAR_ROSTER, defaultUpgrades, getEffectiveStats } from '../game/catalog';
import { formatMoney } from '../game/storage';
import type { CarDefinition, CarUpgrades } from '../game/types';

interface CarsPanelProps {
  ownedCars: string[];
  selectedCarId: string;
  previewCarId: string;
  upgradesMap: Record<string, CarUpgrades>;
  cash: number;
  level: number;
  onPreviewCar: (carId: string) => void;
  onSelectCar: (carId: string) => void;
  onBuyCar: (car: CarDefinition) => void;
  onBack: () => void;
}

export function CarsPanel({
  ownedCars,
  selectedCarId,
  previewCarId,
  upgradesMap,
  cash,
  level,
  onPreviewCar,
  onSelectCar,
  onBuyCar,
  onBack,
}: CarsPanelProps) {
  const car = CAR_ROSTER.find((c) => c.id === previewCarId) ?? CAR_ROSTER[0];
  const owned = ownedCars.includes(car.id);
  const selected = selectedCarId === car.id;
  const lockedByLevel = !owned && level < car.unlockLevel;
  const canBuy = !owned && !lockedByLevel && cash >= car.price;
  const eff = getEffectiveStats(car, upgradesMap[car.id] ?? defaultUpgrades());

  const statRows = [
    { label: 'Top Speed', val: `${eff.display.topSpeedKmh} km/h`, pct: Math.min(100, (eff.display.topSpeedKmh / 410) * 100) },
    { label: 'Acceleration', val: String(eff.display.acceleration), pct: eff.display.acceleration },
    { label: 'Handling', val: String(eff.display.handling), pct: eff.display.handling },
    { label: 'Braking', val: String(eff.display.braking), pct: eff.display.braking },
    { label: 'Drift Control', val: String(eff.display.drift), pct: eff.display.drift },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Header + Focused Car Info */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 bg-[#0b0e14]/92 hover:bg-[#161b25] border border-white/12 text-white text-sm font-medium px-3.5 py-2.5 rounded-lg cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <div className="text-xs text-[#FF6B1A] font-medium">
              {car.tier} <span className="text-white/30 mx-1">·</span> {car.brand}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              {car.name}
            </h2>
          </div>
        </div>

        {/* Spec Panel tucked neatly top-right */}
        <div className="pointer-events-auto w-full sm:w-72 bg-[#0b0e14]/92 border border-white/12 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-white/55 mb-3">
            <span>Balance</span>
            <span className="font-mono-tech text-[#FF6B1A] font-bold">{formatMoney(cash)}</span>
          </div>

          <div className="space-y-2.5">
            {statRows.map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-white/65">{row.label}</span>
                  <span className="font-mono-tech text-white font-medium">{row.val}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#FF6B1A] transition-all duration-300"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4">
            {owned ? (
              <button
                onClick={() => onSelectCar(car.id)}
                className={`w-full py-2.5 rounded-lg text-sm font-display font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                  selected
                    ? 'bg-white/12 text-white'
                    : 'bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C]'
                }`}
              >
                {selected ? (
                  <>
                    <Check className="w-4 h-4 text-[#FF6B1A]" /> Equipped
                  </>
                ) : (
                  'Select Vehicle'
                )}
              </button>
            ) : lockedByLevel ? (
              <div className="w-full py-2.5 rounded-lg bg-white/8 text-white/55 text-sm font-medium flex items-center justify-center gap-2">
                <Lock className="w-4 h-4" /> Unlocks at Level {car.unlockLevel}
              </div>
            ) : (
              <button
                disabled={!canBuy}
                onClick={() => onBuyCar(car)}
                className={`w-full py-2.5 rounded-lg text-sm font-display font-bold transition-colors ${
                  canBuy
                    ? 'bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] cursor-pointer'
                    : 'bg-white/8 text-white/40 cursor-not-allowed'
                }`}
              >
                Buy · {formatMoney(car.price)}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Horizontal Car Roster Strip */}
      <div className="pointer-events-auto flex items-stretch gap-2.5 overflow-x-auto pb-1 srx-scroll">
        {CAR_ROSTER.map((c) => {
          const isOwned = ownedCars.includes(c.id);
          const isPreview = c.id === car.id;
          const isEquipped = c.id === selectedCarId;
          return (
            <button
              key={c.id}
              onClick={() => onPreviewCar(c.id)}
              className={`min-w-[168px] shrink-0 text-left px-3.5 py-3 rounded-lg border transition-all cursor-pointer ${
                isPreview
                  ? 'bg-[#141923]/96 border-[#FF6B1A]'
                  : 'bg-[#0b0e14]/90 border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-white/50">
                <span>{c.tier}</span>
                <span className={isEquipped ? 'text-[#FF6B1A] font-semibold' : ''}>
                  {isEquipped ? 'Equipped' : isOwned ? 'Owned' : level < c.unlockLevel ? `Lv ${c.unlockLevel}` : formatMoney(c.price)}
                </span>
              </div>
              <div className="mt-1 font-display text-sm font-bold text-white truncate">{c.name}</div>
              <div className="mt-1 flex items-center gap-2 text-[11px] font-mono-tech text-white/55">
                <span>{c.stats.topSpeedKmh} km/h</span>
                <span className="text-white/25">·</span>
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full border border-white/30"
                  style={{ backgroundColor: c.defaultColor }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
