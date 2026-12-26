import type {
  BodyKitStyle,
  CarCustomization,
  CarDefinition,
  CarUpgrades,
  GameModeId,
  SpoilerStyle,
  WeatherId,
  WheelStyle,
} from './types';

export const CAR_ROSTER: CarDefinition[] = [
  {
    id: 'mercedes_cls_500',
    name: 'Mercedes-Benz CLS 500',
    brand: 'Mercedes-Benz',
    tier: 'Sport',
    price: 0,
    unlockLevel: 1,
    defaultColor: '#0e1116',
    engineLayout: 'v8_na',
    gears: 7,
    redlineRpm: 6600,
    stats: { topSpeedKmh: 285, acceleration: 82, handling: 83, braking: 82, drift: 94 },
    geometry: {
      archetype: 'cls_coupe',
      length: 4.91,
      width: 1.92,
      height: 1.38,
      wheelbase: 2.85,
      wheelRadius: 0.355,
      wheelWidth: 0.275,
      groundClearance: 0.145,
      cabinOffsetZ: -0.18,
      cabinLength: 2.28,
      hoodSlope: 0.125,
      noseHeight: 0.67,
      tailHeight: 0.89,
      headlightStyle: 'cls_almond',
      taillightStyle: 'cls_teardrop',
      exhaustCount: 2,
    },
    massKg: 1810,
    drivetrain: 'rwd',
    damageProfile: 'gt_aluminum',
    physMaxSpeed: 80.5,
    physAccel: 18.8,
    physGrip: 1.06,
    physBrake: 33.0,
    physDriftFactor: 1.28,
    physSteerRate: 2.38,
  },
  {
    id: 'supra_mk5',
    name: 'Toyota Supra MK5',
    brand: 'Toyota',
    tier: 'Sport',
    price: 36000,
    unlockLevel: 1,
    defaultColor: '#ff6b1a',
    engineLayout: 'i6_turbo',
    gears: 8,
    redlineRpm: 7200,
    stats: { topSpeedKmh: 292, acceleration: 76, handling: 79, braking: 76, drift: 88 },
    geometry: {
      archetype: 'supra_gt',
      length: 4.42,
      width: 1.94,
      height: 1.27,
      wheelbase: 2.52,
      wheelRadius: 0.34,
      wheelWidth: 0.27,
      groundClearance: 0.14,
      cabinOffsetZ: -0.25,
      cabinLength: 1.78,
      hoodSlope: 0.13,
      noseHeight: 0.62,
      tailHeight: 0.88,
      headlightStyle: 'blade',
      taillightStyle: 'slim_bar',
      exhaustCount: 2,
    },
    massKg: 1520,
    drivetrain: 'rwd',
    damageProfile: 'gt_aluminum',
    physMaxSpeed: 81,
    physAccel: 18.2,
    physGrip: 1.05,
    physBrake: 31,
    physDriftFactor: 1.22,
    physSteerRate: 2.35,
  },
  {
    id: 'bmw_m4',
    name: 'BMW M4',
    brand: 'BMW',
    tier: 'Sport',
    price: 42000,
    unlockLevel: 1,
    defaultColor: '#1f6feb',
    engineLayout: 'i6_turbo',
    gears: 8,
    redlineRpm: 7400,
    stats: { topSpeedKmh: 304, acceleration: 80, handling: 82, braking: 80, drift: 85 },
    geometry: {
      archetype: 'coupe_m',
      length: 4.68,
      width: 1.96,
      height: 1.34,
      wheelbase: 2.74,
      wheelRadius: 0.35,
      wheelWidth: 0.27,
      groundClearance: 0.15,
      cabinOffsetZ: -0.1,
      cabinLength: 2.08,
      hoodSlope: 0.11,
      noseHeight: 0.68,
      tailHeight: 0.9,
      headlightStyle: 'angel',
      taillightStyle: 'l_hook',
      exhaustCount: 4,
    },
    massKg: 1730,
    drivetrain: 'rwd',
    damageProfile: 'gt_aluminum',
    physMaxSpeed: 84.5,
    physAccel: 19.3,
    physGrip: 1.1,
    physBrake: 32.5,
    physDriftFactor: 1.14,
    physSteerRate: 2.38,
  },
  {
    id: 'dodge_challenger',
    name: 'Dodge Challenger',
    brand: 'Dodge',
    tier: 'Sport',
    price: 38000,
    unlockLevel: 1,
    defaultColor: '#b91c1c',
    engineLayout: 'v8_sc',
    gears: 6,
    redlineRpm: 6500,
    stats: { topSpeedKmh: 312, acceleration: 82, handling: 68, braking: 71, drift: 91 },
    geometry: {
      archetype: 'muscle_wide',
      length: 4.88,
      width: 2.04,
      height: 1.38,
      wheelbase: 2.84,
      wheelRadius: 0.37,
      wheelWidth: 0.3,
      groundClearance: 0.16,
      cabinOffsetZ: -0.18,
      cabinLength: 2.05,
      hoodSlope: 0.06,
      noseHeight: 0.78,
      tailHeight: 0.92,
      headlightStyle: 'round',
      taillightStyle: 'dodge_bar',
      exhaustCount: 2,
    },
    massKg: 2010,
    drivetrain: 'rwd',
    damageProfile: 'steel_muscle',
    physMaxSpeed: 86.5,
    physAccel: 19.9,
    physGrip: 0.94,
    physBrake: 29,
    physDriftFactor: 1.24,
    physSteerRate: 2.15,
  },
  {
    id: 'nissan_gtr_r35',
    name: 'Nissan GT-R R35',
    brand: 'Nissan',
    tier: 'Super',
    price: 85000,
    unlockLevel: 2,
    defaultColor: '#d1d5db',
    engineLayout: 'v6_tt',
    gears: 6,
    redlineRpm: 7200,
    stats: { topSpeedKmh: 325, acceleration: 88, handling: 84, braking: 85, drift: 82 },
    geometry: {
      archetype: 'jdm_r35',
      length: 4.66,
      width: 1.98,
      height: 1.32,
      wheelbase: 2.7,
      wheelRadius: 0.36,
      wheelWidth: 0.29,
      groundClearance: 0.14,
      cabinOffsetZ: -0.12,
      cabinLength: 2.02,
      hoodSlope: 0.09,
      noseHeight: 0.67,
      tailHeight: 0.92,
      headlightStyle: 'swept',
      taillightStyle: 'quad_round',
      exhaustCount: 4,
    },
    massKg: 1750,
    drivetrain: 'awd',
    damageProfile: 'steel_muscle',
    physMaxSpeed: 90.2,
    physAccel: 21.8,
    physGrip: 1.18,
    physBrake: 34.5,
    physDriftFactor: 1.08,
    physSteerRate: 2.42,
  },
  {
    id: 'porsche_911',
    name: 'Porsche 911',
    brand: 'Porsche',
    tier: 'Super',
    price: 112000,
    unlockLevel: 2,
    defaultColor: '#f59e0b',
    engineLayout: 'flat6',
    gears: 7,
    redlineRpm: 8800,
    stats: { topSpeedKmh: 332, acceleration: 89, handling: 94, braking: 92, drift: 84 },
    geometry: {
      archetype: 'rear_911',
      length: 4.5,
      width: 1.96,
      height: 1.26,
      wheelbase: 2.46,
      wheelRadius: 0.35,
      wheelWidth: 0.29,
      groundClearance: 0.13,
      cabinOffsetZ: -0.16,
      cabinLength: 1.98,
      hoodSlope: 0.16,
      noseHeight: 0.59,
      tailHeight: 0.87,
      headlightStyle: 'round',
      taillightStyle: 'slim_bar',
      exhaustCount: 2,
      exhaustCenter: true,
    },
    massKg: 1450,
    drivetrain: 'rwd',
    damageProfile: 'gt_aluminum',
    physMaxSpeed: 92.2,
    physAccel: 22.0,
    physGrip: 1.28,
    physBrake: 37,
    physDriftFactor: 1.06,
    physSteerRate: 2.6,
  },
  {
    id: 'mercedes_amg_gt',
    name: 'Mercedes-AMG GT',
    brand: 'Mercedes-AMG',
    tier: 'Super',
    price: 128000,
    unlockLevel: 3,
    defaultColor: '#10b981',
    engineLayout: 'v8_tt',
    gears: 7,
    redlineRpm: 7200,
    stats: { topSpeedKmh: 336, acceleration: 87, handling: 88, braking: 87, drift: 89 },
    geometry: {
      archetype: 'long_hood_gt',
      length: 4.62,
      width: 2.02,
      height: 1.24,
      wheelbase: 2.68,
      wheelRadius: 0.35,
      wheelWidth: 0.3,
      groundClearance: 0.13,
      cabinOffsetZ: -0.45,
      cabinLength: 1.72,
      hoodSlope: 0.08,
      noseHeight: 0.62,
      tailHeight: 0.82,
      headlightStyle: 'swept',
      taillightStyle: 'slim_bar',
      exhaustCount: 4,
    },
    massKg: 1630,
    drivetrain: 'rwd',
    damageProfile: 'gt_aluminum',
    physMaxSpeed: 93.3,
    physAccel: 21.5,
    physGrip: 1.19,
    physBrake: 35.5,
    physDriftFactor: 1.16,
    physSteerRate: 2.48,
  },
  {
    id: 'ferrari_488',
    name: 'Ferrari 488',
    brand: 'Ferrari',
    tier: 'Hyper',
    price: 195000,
    unlockLevel: 4,
    defaultColor: '#dc2626',
    engineLayout: 'v8_tt',
    gears: 7,
    redlineRpm: 8000,
    stats: { topSpeedKmh: 348, acceleration: 94, handling: 93, braking: 93, drift: 86 },
    geometry: {
      archetype: 'mid_ferrari',
      length: 4.58,
      width: 2.04,
      height: 1.18,
      wheelbase: 2.64,
      wheelRadius: 0.35,
      wheelWidth: 0.3,
      groundClearance: 0.12,
      cabinOffsetZ: 0.12,
      cabinLength: 1.82,
      hoodSlope: 0.19,
      noseHeight: 0.54,
      tailHeight: 0.82,
      headlightStyle: 'blade',
      taillightStyle: 'twin_round',
      exhaustCount: 2,
      exhaustCenter: true,
    },
    massKg: 1475,
    drivetrain: 'rwd',
    damageProfile: 'carbon_monocoque',
    physMaxSpeed: 96.6,
    physAccel: 23.6,
    physGrip: 1.26,
    physBrake: 38,
    physDriftFactor: 1.1,
    physSteerRate: 2.62,
  },
  {
    id: 'lamborghini_aventador',
    name: 'Lamborghini Aventador',
    brand: 'Lamborghini',
    tier: 'Hyper',
    price: 280000,
    unlockLevel: 5,
    defaultColor: '#eab308',
    engineLayout: 'v12',
    gears: 7,
    redlineRpm: 8500,
    stats: { topSpeedKmh: 365, acceleration: 97, handling: 92, braking: 94, drift: 85 },
    geometry: {
      archetype: 'wedge_v12',
      length: 4.78,
      width: 2.12,
      height: 1.14,
      wheelbase: 2.74,
      wheelRadius: 0.36,
      wheelWidth: 0.32,
      groundClearance: 0.11,
      cabinOffsetZ: 0.18,
      cabinLength: 1.86,
      hoodSlope: 0.24,
      noseHeight: 0.48,
      tailHeight: 0.8,
      headlightStyle: 'sharp_v',
      taillightStyle: 'y_bar',
      exhaustCount: 4,
      exhaustCenter: true,
    },
    massKg: 1575,
    drivetrain: 'awd',
    damageProfile: 'carbon_monocoque',
    physMaxSpeed: 101.4,
    physAccel: 25.0,
    physGrip: 1.25,
    physBrake: 39,
    physDriftFactor: 1.09,
    physSteerRate: 2.55,
  },
];

export function getCarById(id: string): CarDefinition {
  return CAR_ROSTER.find((c) => c.id === id) ?? CAR_ROSTER[0];
}

export const PAINT_SWATCHES = [
  { name: 'Ignition Orange', hex: '#ff6b1a' },
  { name: 'Obsidian Black', hex: '#14161a' },
  { name: 'Pearl White', hex: '#eef2f6' },
  { name: 'Corsa Red', hex: '#dc2626' },
  { name: 'Giallo Yellow', hex: '#eab308' },
  { name: 'Cobalt Blue', hex: '#1d4ed8' },
  { name: 'Laguna Cyan', hex: '#06b6d4' },
  { name: 'Monza Green', hex: '#059669' },
  { name: 'Titanium Silver', hex: '#9ca3af' },
  { name: 'Plum Metallic', hex: '#7c3aed' },
];

export const WHEEL_STYLES: { id: WheelStyle; name: string; price: number }[] = [
  { id: 'multi_spoke', name: 'Multi-Spoke', price: 0 },
  { id: 'star_5', name: '5-Spoke Star', price: 2500 },
  { id: 'deep_dish', name: 'Deep Dish', price: 4000 },
  { id: 'aero_turbo', name: 'Aero Turbo', price: 5500 },
];

export const WHEEL_COLORS = [
  { name: 'Brushed Alloy', hex: '#cbd5e1' },
  { name: 'Satin Black', hex: '#1b1d22' },
  { name: 'Bronze Forged', hex: '#a97142' },
  { name: 'Racing Gold', hex: '#d4af37' },
  { name: 'Gunmetal', hex: '#525866' },
  { name: 'Orange Accent', hex: '#ff6b1a' },
];

export const SPOILER_STYLES: { id: SpoilerStyle; name: string; price: number }[] = [
  { id: 'none', name: 'Clean Deck', price: 0 },
  { id: 'lip', name: 'Carbon Lip', price: 2200 },
  { id: 'gt_wing', name: 'GT Wing', price: 4800 },
  { id: 'time_attack', name: 'Time Attack', price: 7500 },
];

export const BODY_KIT_STYLES: { id: BodyKitStyle; name: string; price: number }[] = [
  { id: 'stock', name: 'Factory', price: 0 },
  { id: 'street', name: 'Street Aero', price: 4500 },
  { id: 'widebody', name: 'Widebody', price: 9000 },
  { id: 'track', name: 'Track Spec', price: 14000 },
];

export const NEON_COLORS = [
  { name: 'Off', hex: '' },
  { name: 'Amber Orange', hex: '#ff6b1a' },
  { name: 'Electric Cyan', hex: '#00e5ff' },
  { name: 'Crimson Red', hex: '#ff2e4c' },
  { name: 'Emerald', hex: '#10e890' },
  { name: 'Ice White', hex: '#e2f1ff' },
];

export const UPGRADE_ITEMS: {
  key: keyof CarUpgrades;
  label: string;
  description: string;
  costs: [number, number, number];
}[] = [
  {
    key: 'engine',
    label: 'Engine Block',
    description: 'Raises top speed and powerband output',
    costs: [5000, 12000, 24000],
  },
  {
    key: 'turbo',
    label: 'Twin Turbo',
    description: 'Boosts acceleration and gear-shift punch',
    costs: [4500, 11000, 22000],
  },
  {
    key: 'tires',
    label: 'Semi-Slick Tires',
    description: 'Sharpens cornering grip and drift control',
    costs: [3500, 8500, 17500],
  },
  {
    key: 'brakes',
    label: 'Carbon Brakes',
    description: 'Shortens braking distance at high speeds',
    costs: [3000, 7500, 15000],
  },
  {
    key: 'suspension',
    label: 'Coilover Suspension',
    description: 'Reduces body roll, absorbs bumps, and steadies crashes',
    costs: [3800, 9000, 18500],
  },
  {
    key: 'nitro',
    label: 'Nitro System',
    description: 'Stronger boost impulse and faster recharge',
    costs: [4000, 10000, 20000],
  },
];

export interface GameModeDef {
  id: GameModeId;
  title: string;
  subtitle: string;
  description: string;
  rewardText: string;
  defaultWeather: WeatherId;
  targetText: string;
}

export const GAME_MODES: GameModeDef[] = [
  {
    id: 'street_race',
    title: 'Street Race',
    subtitle: '2 Laps · 3 AI Opponents',
    description: 'Race wheel-to-wheel across downtown boulevards, the neon tunnel, and waterfront straight.',
    rewardText: 'Up to $22,000',
    defaultWeather: 'night_neon',
    targetText: 'Finish 1st',
  },
  {
    id: 'free_drive',
    title: 'Free Drive',
    subtitle: 'Open World · Unlimited',
    description: 'Explore every skyscraper district, highway overpass, tunnel, harbor bridge, and gas station.',
    rewardText: 'Drift & speed cash',
    defaultWeather: 'sunset',
    targetText: 'No limit',
  },
  {
    id: 'time_trial',
    title: 'Time Trial',
    subtitle: '2 Laps · Solo Sprint',
    description: 'Chase your fastest lap record with zero traffic and clean apex lines across the full circuit.',
    rewardText: 'Up to $16,000',
    defaultWeather: 'daylight',
    targetText: 'Beat 1:35',
  },
  {
    id: 'drift_challenge',
    title: 'Drift Challenge',
    subtitle: '90 Seconds · Score Attack',
    description: 'Chain wide slides around city corners to build multipliers up to x5 before the timer runs out.',
    rewardText: 'Up to $18,000',
    defaultWeather: 'night_rain',
    targetText: '12,000 pts',
  },
  {
    id: 'highway_racing',
    title: 'Highway Racing',
    subtitle: 'Heavy Traffic · Distance',
    description: 'Weave through multi-lane highway traffic at extreme speed. Rack up near-miss combos over 3.0 km.',
    rewardText: 'Up to $20,000',
    defaultWeather: 'night_neon',
    targetText: '3,000 m',
  },
  {
    id: 'checkpoint_challenge',
    title: 'Checkpoint Challenge',
    subtitle: '12 Gates · Beat the Clock',
    description: 'Hit every glowing gate across bridges, tunnels, and intersections to extend your countdown.',
    rewardText: 'Up to $17,000',
    defaultWeather: 'sunset',
    targetText: '12 / 12 Gates',
  },
];

export const WEATHER_OPTIONS: { id: WeatherId; name: string }[] = [
  { id: 'night_neon', name: 'Night Neon' },
  { id: 'night_rain', name: 'Night Rain' },
  { id: 'sunset', name: 'Sunset' },
  { id: 'daylight', name: 'Daylight' },
];

export function defaultCustomizationFor(car: CarDefinition): CarCustomization {
  const isCls = car.id === 'mercedes_cls_500';
  return {
    paintColor: car.defaultColor,
    paintFinish: isCls ? 'metallic' : 'metallic',
    wheels: isCls ? 'multi_spoke' : 'multi_spoke',
    wheelColor: isCls ? '#d4dbe4' : '#cbd5e1',
    spoiler: isCls ? 'none' : car.tier === 'Hyper' ? 'gt_wing' : 'lip',
    bodyKit: 'stock',
    windowTint: isCls ? 0.72 : 0.65,
    neonColor: '',
  };
}

export function defaultUpgrades(): CarUpgrades {
  return { engine: 0, turbo: 0, tires: 0, brakes: 0, suspension: 0, nitro: 0 };
}

export function getEffectiveStats(car: CarDefinition, upgrades: CarUpgrades) {
  const susp = upgrades.suspension ?? 0;
  const engineMult = 1 + upgrades.engine * 0.045;
  const turboMult = 1 + upgrades.turbo * 0.075;
  const tireMult = 1 + upgrades.tires * 0.06 + susp * 0.025;
  const brakeMult = 1 + upgrades.brakes * 0.07 + susp * 0.02;
  const nitroPower = 1 + upgrades.nitro * 0.14;
  const nitroRecharge = 1 + upgrades.nitro * 0.16;
  const suspensionStiff = 1 + susp * 0.28;

  return {
    physMaxSpeed: car.physMaxSpeed * engineMult,
    physAccel: car.physAccel * turboMult,
    physGrip: car.physGrip * tireMult,
    physBrake: car.physBrake * brakeMult,
    physDriftFactor: car.physDriftFactor + upgrades.tires * 0.03 + susp * 0.02,
    physSteerRate: car.physSteerRate + upgrades.tires * 0.06 + susp * 0.05,
    suspensionStiff,
    nitroPower,
    nitroRecharge,
    display: {
      topSpeedKmh: Math.round(car.stats.topSpeedKmh * engineMult),
      acceleration: Math.min(100, Math.round(car.stats.acceleration + upgrades.turbo * 4.5 + upgrades.engine * 2)),
      handling: Math.min(100, Math.round(car.stats.handling + upgrades.tires * 4 + susp * 3.5)),
      braking: Math.min(100, Math.round(car.stats.braking + upgrades.brakes * 4.5 + susp * 1.5)),
      drift: Math.min(100, Math.round(car.stats.drift + upgrades.tires * 2.5 + susp * 2)),
    },
  };
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCash: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_race', title: 'Green Light', description: 'Complete your first event or free drive session.', rewardCash: 2500 },
  { id: 'first_win', title: 'Street King', description: 'Win your first Street Race against AI rivals.', rewardCash: 7500 },
  { id: 'speed_300', title: 'Velocity Club', description: 'Hit 300 km/h in any vehicle.', rewardCash: 8000 },
  { id: 'drift_10k', title: 'Sideways Legend', description: 'Bank 10,000 lifetime drift points.', rewardCash: 6000 },
  { id: 'explorer_5km', title: 'Horizon Driver', description: 'Drive 5,000 meters across the open world.', rewardCash: 5000 },
  { id: 'collector_3', title: 'Garage Curator', description: 'Own 3 or more vehicles in your collection.', rewardCash: 10000 },
  { id: 'mechanic_fix', title: 'Back to Showroom', description: 'Repair a damaged vehicle in the Garage.', rewardCash: 2000 },
  { id: 'tuner_pro', title: 'Apex Engineer', description: 'Reach Level 5 driver career rank.', rewardCash: 15000 },
];

export function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateDailyChallenges(dateKey: string): import('./types').DailyChallenge[] {
  // Deterministic rotation per date so challenges feel fresh daily without needing a backend
  const seed = dateKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const driftTarget = 4500 + (seed % 4) * 1500;
  const distTarget = 2200 + (seed % 3) * 900;
  const speedTarget = 240 + (seed % 4) * 18;
  return [
    {
      id: `daily_dist_${dateKey}`,
      title: 'City Mile',
      description: `Drive ${distTarget.toLocaleString()} m in races or open world.`,
      metric: 'distance',
      target: distTarget,
      progress: 0,
      rewardCash: 6500,
      claimed: false,
    },
    {
      id: `daily_drift_${dateKey}`,
      title: 'Rubber Burner',
      description: `Score ${driftTarget.toLocaleString()} drift points today.`,
      metric: 'drift',
      target: driftTarget,
      progress: 0,
      rewardCash: 7500,
      claimed: false,
    },
    {
      id: `daily_speed_${dateKey}`,
      title: 'Top End Run',
      description: `Reach ${speedTarget} km/h in a single run.`,
      metric: 'speed',
      target: speedTarget,
      progress: 0,
      rewardCash: 5500,
      claimed: false,
    },
    {
      id: `daily_race_${dateKey}`,
      title: 'Weekend Regular',
      description: 'Finish 2 race events today.',
      metric: 'races',
      target: 2,
      progress: 0,
      rewardCash: 8000,
      claimed: false,
    },
  ];
}
