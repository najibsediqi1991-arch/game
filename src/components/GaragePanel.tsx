import { useState } from 'react';
import { ArrowLeft, Check, Wrench } from 'lucide-react';
import {
  BODY_KIT_STYLES,
  NEON_COLORS,
  PAINT_SWATCHES,
  SPOILER_STYLES,
  UPGRADE_ITEMS,
  WHEEL_COLORS,
  WHEEL_STYLES,
  getEffectiveStats,
} from '../game/catalog';
import { formatMoney, getRepairCost } from '../game/storage';
import type { CarCustomization, CarDefinition, CarUpgrades, VehicleDamageState } from '../game/types';

type DamageZoneKey = Exclude<keyof VehicleDamageState, 'overall'>;

export type GarageTab = 'paint' | 'wheels' | 'aero' | 'neon' | 'upgrades' | 'repair';

interface GaragePanelProps {
  car: CarDefinition;
  customization: CarCustomization;
  upgrades: CarUpgrades;
  damage: VehicleDamageState;
  cash: number;
  owned: boolean;
  initialTab?: GarageTab;
  onUpdateCustomization: (patch: Partial<CarCustomization>) => void;
  onBuyUpgrade: (key: keyof CarUpgrades, cost: number) => void;
  onRepairAll: (cost: number) => void;
  onRepairPart: (part: DamageZoneKey, cost: number) => void;
  onBack: () => void;
}

const DAMAGE_PROFILE_LABEL: Record<CarDefinition['damageProfile'], string> = {
  carbon_monocoque: 'Carbon Monocoque',
  gt_aluminum: 'Aluminum GT Chassis',
  steel_muscle: 'Reinforced Steel Body',
};

export function GaragePanel({
  car,
  customization,
  upgrades,
  damage,
  cash,
  owned,
  initialTab,
  onUpdateCustomization,
  onBuyUpgrade,
  onRepairAll,
  onRepairPart,
  onBack,
}: GaragePanelProps) {
  const [tab, setTab] = useState<GarageTab>(initialTab ?? (damage.overall > 20 ? 'repair' : 'paint'));
  const eff = getEffectiveStats(car, upgrades);
  const repairTotalCost = getRepairCost(damage);

  const tabs: { id: GarageTab; label: string }[] = [
    { id: 'paint', label: 'Paint & Tint' },
    { id: 'wheels', label: 'Wheels' },
    { id: 'aero', label: 'Body & Wing' },
    { id: 'neon', label: 'Neon Lights' },
    { id: 'upgrades', label: 'Upgrades' },
    { id: 'repair', label: damage.overall > 5 ? `Repair (${Math.round(damage.overall)}%)` : 'Repair' },
  ];

  const damageParts: { key: DamageZoneKey; label: string; weight: number }[] = [
    { key: 'front', label: 'Front Bumper & Hood', weight: 18 },
    { key: 'rear', label: 'Rear Bumper & Wing', weight: 14 },
    { key: 'left', label: 'Left Door & Mirror', weight: 12 },
    { key: 'right', label: 'Right Door & Mirror', weight: 12 },
    { key: 'glass', label: 'Windshield & Glass', weight: 14 },
    { key: 'engine', label: 'Engine Block', weight: 24 },
    { key: 'wheels', label: 'Wheels & Alignment', weight: 15 },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 bg-[#0b0e14]/92 hover:bg-[#161b25] border border-white/12 text-white text-sm font-medium px-3.5 py-2.5 rounded-lg cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
              Garage <span className="text-white/35 mx-1">·</span> {car.name}
            </h2>
            <div className="text-xs text-white/55">
              Drag to orbit 360° · Scroll or pinch to zoom <span className="mx-1.5 text-white/25">·</span> {car.massKg.toLocaleString()} kg · {DAMAGE_PROFILE_LABEL[car.damageProfile]}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto bg-[#0b0e14]/92 border border-white/12 rounded-lg px-4 py-2 text-right">
          <div className="text-[11px] text-white/50">Balance</div>
          <div className="font-mono-tech text-base font-bold text-[#FF6B1A]">{formatMoney(cash)}</div>
        </div>
      </div>

      {/* Bottom Unified Dock (keeps center 3D car fully visible) */}
      <div className="pointer-events-auto w-full max-w-4xl mx-auto bg-[#0b0e14]/94 border border-white/12 rounded-xl overflow-hidden">
        {/* Tabs + Compact Spec Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3 pb-2.5 border-b border-white/8">
          <div className="flex items-center gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === t.id
                    ? 'bg-[#FF6B1A] text-[#08090C] font-semibold'
                    : 'text-white/65 hover:text-white hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-4 text-xs text-white/60 font-mono-tech">
            <span>{eff.display.topSpeedKmh} km/h</span>
            <span className="text-white/25">·</span>
            <span>ACC {eff.display.acceleration}</span>
            <span className="text-white/25">·</span>
            <span>HND {eff.display.handling}</span>
            <span className="text-white/25">·</span>
            <span>DRF {eff.display.drift}</span>
          </div>
        </div>

        {/* Active Tab Content */}
        <div className="p-4 max-h-44 overflow-y-auto srx-scroll">
          {tab === 'paint' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <div className="text-xs text-white/60 mb-2">Paint Color</div>
                <div className="flex flex-wrap gap-2">
                  {PAINT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      title={sw.name}
                      onClick={() => onUpdateCustomization({ paintColor: sw.hex })}
                      className={`w-7 h-7 rounded-md border-2 transition-transform cursor-pointer ${
                        customization.paintColor.toLowerCase() === sw.hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs text-white/60 mb-2">Surface Finish</div>
                <div className="flex flex-wrap gap-1.5">
                  {(['metallic', 'gloss', 'pearl', 'matte'] as const).map((fin) => (
                    <button
                      key={fin}
                      onClick={() => onUpdateCustomization({ paintFinish: fin })}
                      className={`px-3 py-1.5 text-xs rounded-md border capitalize cursor-pointer transition-colors ${
                        customization.paintFinish === fin
                          ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white'
                          : 'border-white/12 text-white/65 hover:text-white'
                      }`}
                    >
                      {fin}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs text-white/60 mb-2">
                  <span>Window Tint</span>
                  <span className="font-mono-tech text-white">{Math.round(customization.windowTint * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.95}
                  step={0.05}
                  value={customization.windowTint}
                  onChange={(e) => onUpdateCustomization({ windowTint: parseFloat(e.target.value) })}
                  className="srx-slider w-full mt-2"
                />
              </div>
            </div>
          )}

          {tab === 'wheels' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="text-xs text-white/60 mb-2">Rim Design</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {WHEEL_STYLES.map((w) => (
                    <button
                      key={w.id}
                      onClick={() => onUpdateCustomization({ wheels: w.id })}
                      className={`px-3 py-2 text-xs rounded-md border text-left cursor-pointer transition-colors ${
                        customization.wheels === w.id
                          ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white'
                          : 'border-white/12 text-white/70 hover:text-white'
                      }`}
                    >
                      <div className="font-medium truncate">{w.name}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs text-white/60 mb-2">Rim Finish</div>
                <div className="flex flex-wrap gap-2">
                  {WHEEL_COLORS.map((wc) => (
                    <button
                      key={wc.hex}
                      title={wc.name}
                      onClick={() => onUpdateCustomization({ wheelColor: wc.hex })}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                        customization.wheelColor.toLowerCase() === wc.hex.toLowerCase()
                          ? 'border-[#FF6B1A] bg-white/10 text-white'
                          : 'border-white/12 text-white/70 hover:text-white'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full border border-white/25" style={{ backgroundColor: wc.hex }} />
                      <span>{wc.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'aero' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="text-xs text-white/60 mb-2">Body Kit</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BODY_KIT_STYLES.map((bk) => (
                    <button
                      key={bk.id}
                      onClick={() => onUpdateCustomization({ bodyKit: bk.id })}
                      className={`px-3 py-2 text-xs rounded-md border cursor-pointer transition-colors ${
                        customization.bodyKit === bk.id
                          ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white font-semibold'
                          : 'border-white/12 text-white/70 hover:text-white'
                      }`}
                    >
                      {bk.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs text-white/60 mb-2">Rear Spoiler</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SPOILER_STYLES.map((sp) => (
                    <button
                      key={sp.id}
                      onClick={() => onUpdateCustomization({ spoiler: sp.id })}
                      className={`px-3 py-2 text-xs rounded-md border cursor-pointer transition-colors ${
                        customization.spoiler === sp.id
                          ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white font-semibold'
                          : 'border-white/12 text-white/70 hover:text-white'
                      }`}
                    >
                      {sp.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'neon' && (
            <div>
              <div className="text-xs text-white/60 mb-2.5">Chassis Underglow Color</div>
              <div className="flex flex-wrap gap-2.5">
                {NEON_COLORS.map((nc) => (
                  <button
                    key={nc.name}
                    onClick={() => onUpdateCustomization({ neonColor: nc.hex })}
                    className={`flex items-center gap-2 px-3.5 py-2 text-xs rounded-md border cursor-pointer transition-colors ${
                      customization.neonColor === nc.hex
                        ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white font-semibold'
                        : 'border-white/12 text-white/70 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/25"
                      style={{ backgroundColor: nc.hex || '#181b22' }}
                    />
                    <span>{nc.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'upgrades' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {UPGRADE_ITEMS.map((item) => {
                const lvl = upgrades[item.key];
                const isMax = lvl >= 3;
                const cost = isMax ? 0 : item.costs[lvl];
                const canAfford = owned && !isMax && cash >= cost;
                return (
                  <div
                    key={item.key}
                    className="bg-white/[0.03] border border-white/10 rounded-lg p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-white">{item.label}</span>
                        <span className="font-mono-tech text-[11px] text-[#FF6B1A]">Lv {lvl}/3</span>
                      </div>
                      <div className="mt-1.5 flex gap-1">
                        {[0, 1, 2].map((seg) => (
                          <div
                            key={seg}
                            className={`h-1 flex-1 rounded-full ${seg < lvl ? 'bg-[#FF6B1A]' : 'bg-white/12'}`}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      disabled={!canAfford}
                      onClick={() => onBuyUpgrade(item.key, cost)}
                      className={`w-full py-1.5 rounded text-xs font-semibold transition-colors ${
                        isMax
                          ? 'bg-white/8 text-white/50 flex items-center justify-center gap-1 cursor-default'
                          : !owned
                            ? 'bg-white/6 text-white/35 cursor-not-allowed'
                            : canAfford
                              ? 'bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] cursor-pointer'
                              : 'bg-white/8 text-white/40 cursor-not-allowed'
                      }`}
                    >
                      {isMax ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Maxed
                        </>
                      ) : !owned ? (
                        'Own car first'
                      ) : (
                        `Upgrade · ${formatMoney(cost)}`
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'repair' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Wrench className="w-4 h-4 text-[#FF6B1A]" />
                  <div className="text-sm font-semibold text-white">
                    Chassis Integrity:{' '}
                    <span className={damage.overall > 45 ? 'text-red-400' : damage.overall > 15 ? 'text-amber-400' : 'text-emerald-400'}>
                      {Math.max(0, Math.round(100 - damage.overall))}%
                    </span>
                  </div>
                </div>
                <button
                  disabled={damage.overall < 1 || cash < repairTotalCost}
                  onClick={() => onRepairAll(repairTotalCost)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-display font-bold transition-colors ${
                    damage.overall < 1
                      ? 'bg-white/8 text-white/45 cursor-default'
                      : cash >= repairTotalCost
                        ? 'bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] cursor-pointer'
                        : 'bg-white/8 text-white/40 cursor-not-allowed'
                  }`}
                >
                  {damage.overall < 1 ? 'Fully Repaired' : `Repair All · ${formatMoney(repairTotalCost)}`}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {damageParts.map((part) => {
                  const pct = Math.round(damage[part.key]);
                  const partCost = pct < 1 ? 0 : Math.max(120, Math.round(pct * part.weight));
                  const barColor = pct > 65 ? 'bg-red-500' : pct > 30 ? 'bg-amber-400' : pct > 5 ? 'bg-[#FF6B1A]' : 'bg-emerald-500';
                  return (
                    <div key={part.key} className="bg-white/[0.03] border border-white/10 rounded-lg p-2.5 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-white/75 truncate">{part.label}</span>
                        <span className="font-mono-tech text-white font-semibold ml-1">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full transition-all ${barColor}`} style={{ width: `${Math.max(0, 100 - pct)}%` }} />
                      </div>
                      <button
                        disabled={pct < 1 || cash < partCost}
                        onClick={() => onRepairPart(part.key, partCost)}
                        className={`mt-0.5 py-1 rounded text-[11px] font-medium transition-colors ${
                          pct < 1
                            ? 'bg-white/6 text-white/35 cursor-default'
                            : cash >= partCost
                              ? 'bg-white/10 hover:bg-[#FF6B1A] hover:text-[#08090C] text-white cursor-pointer'
                              : 'bg-white/6 text-white/30 cursor-not-allowed'
                        }`}
                      >
                        {pct < 1 ? 'Intact' : `Fix · ${formatMoney(partCost)}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
