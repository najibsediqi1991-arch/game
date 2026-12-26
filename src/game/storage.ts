import { CAR_ROSTER, defaultCustomizationFor, defaultUpgrades, generateDailyChallenges, getTodayKey } from './catalog';
import type { CarCustomization, CarUpgrades, LeaderboardEntry, PlayerStats, SaveData, VehicleDamageState } from './types';

const STORAGE_KEY = 'street_racing_x_save_v1';

export function createEmptyDamage(): VehicleDamageState {
  return { overall: 0, front: 0, rear: 0, left: 0, right: 0, glass: 0, engine: 0, wheels: 0 };
}

export function createEmptyStats(): PlayerStats {
  return {
    racesCompleted: 0,
    totalWins: 0,
    totalDistanceM: 0,
    totalDriftScore: 0,
    totalCrashes: 0,
    totalRepairs: 0,
    topSpeedKmh: 0,
    playTimeSec: 0,
  };
}

export function getDefaultLeaderboard(): LeaderboardEntry[] {
  // Honest local rival benchmark entries (clearly labeled in UI as Local Circuit Benchmarks)
  return [
    { id: 'bench_sr_1', name: 'A. Vance', mode: 'time_trial', carName: 'Porsche 911', scoreLabel: '1:24.18', scoreValue: 84180, date: 'Benchmark' },
    { id: 'bench_sr_2', name: 'K. Sato', mode: 'time_trial', carName: 'Nissan GT-R R35', scoreLabel: '1:28.64', scoreValue: 88640, date: 'Benchmark' },
    { id: 'bench_dr_1', name: 'M. Rossi', mode: 'drift_challenge', carName: 'Toyota Supra MK5', scoreLabel: '18,400 pts', scoreValue: 18400, date: 'Benchmark' },
    { id: 'bench_dr_2', name: 'D. Mercer', mode: 'drift_challenge', carName: 'BMW M4', scoreLabel: '14,200 pts', scoreValue: 14200, date: 'Benchmark' },
    { id: 'bench_hw_1', name: 'L. Navarro', mode: 'highway_racing', carName: 'Ferrari 488', scoreLabel: '4,820 m', scoreValue: 4820, date: 'Benchmark' },
  ];
}

export function getRepairCost(dmg: VehicleDamageState): number {
  const total =
    dmg.front * 45 +
    dmg.rear * 42 +
    dmg.left * 34 +
    dmg.right * 34 +
    dmg.glass * 28 +
    dmg.engine * 65 +
    dmg.wheels * 38;
  return total < 25 ? 0 : Math.round(total / 10) * 10;
}

export function createInitialSave(): SaveData {
  const customizations: Record<string, CarCustomization> = {};
  const upgrades: Record<string, CarUpgrades> = {};
  const damage: Record<string, VehicleDamageState> = {};
  for (const car of CAR_ROSTER) {
    customizations[car.id] = defaultCustomizationFor(car);
    upgrades[car.id] = defaultUpgrades();
    damage[car.id] = createEmptyDamage();
  }
  const today = getTodayKey();
  return {
    profileName: 'Street Driver',
    cash: 65000,
    level: 1,
    xp: 0,
    ownedCars: ['mercedes_cls_500'],
    selectedCarId: 'mercedes_cls_500',
    customizations,
    upgrades,
    damage,
    records: {},
    stats: createEmptyStats(),
    dailyDate: today,
    dailyChallenges: generateDailyChallenges(today),
    achievements: [],
    leaderboard: getDefaultLeaderboard(),
    settings: {
      graphics: 'high',
      weather: 'night_neon',
      dayNightCycle: false,
      masterVolume: 0.75,
      engineVolume: 0.7,
      musicVolume: 0.35,
      musicEnabled: true,
      unit: 'kmh',
      touchControls: 'auto',
      cameraDefault: 'chase',
    },
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createInitialSave();
    const mergedUpgrades: Record<string, CarUpgrades> = {};
    for (const car of CAR_ROSTER) {
      mergedUpgrades[car.id] = { ...defaultUpgrades(), ...(parsed.upgrades?.[car.id] ?? {}) };
    }
    const mergedDamage: Record<string, VehicleDamageState> = {};
    for (const car of CAR_ROSTER) {
      mergedDamage[car.id] = { ...createEmptyDamage(), ...(parsed.damage?.[car.id] ?? {}) };
    }
    const today = getTodayKey();
    const dailyFresh =
      parsed.dailyDate === today && Array.isArray(parsed.dailyChallenges) && parsed.dailyChallenges.length > 0
        ? parsed.dailyChallenges
        : generateDailyChallenges(today);

    return {
      profileName:
        typeof parsed.profileName === 'string' && parsed.profileName.trim().length > 0
          ? parsed.profileName.trim().slice(0, 22)
          : base.profileName,
      cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? Math.max(0, parsed.cash) : base.cash,
      level: typeof parsed.level === 'number' && parsed.level >= 1 ? Math.floor(parsed.level) : base.level,
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? Math.floor(parsed.xp) : base.xp,
      ownedCars:
        Array.isArray(parsed.ownedCars) && parsed.ownedCars.length > 0
          ? Array.from(new Set(['mercedes_cls_500', ...parsed.ownedCars]))
          : base.ownedCars,
      selectedCarId:
        typeof parsed.selectedCarId === 'string' && CAR_ROSTER.some((c) => c.id === parsed.selectedCarId)
          ? parsed.selectedCarId
          : base.selectedCarId,
      customizations: { ...base.customizations, ...(parsed.customizations ?? {}) },
      upgrades: mergedUpgrades,
      damage: mergedDamage,
      records: parsed.records ?? {},
      stats: { ...createEmptyStats(), ...(parsed.stats ?? {}) },
      dailyDate: today,
      dailyChallenges: dailyFresh,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      leaderboard:
        Array.isArray(parsed.leaderboard) && parsed.leaderboard.length > 0
          ? parsed.leaderboard
          : getDefaultLeaderboard(),
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createInitialSave();
  }
}

export function persistSaveData(save: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function xpForNextLevel(level: number): number {
  return 1000 + (level - 1) * 600;
}

export function formatMoney(amount: number): string {
  return `$${Math.floor(amount).toLocaleString('en-US')}`;
}

export function formatTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const hundredths = Math.floor((safe % 1000) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}
