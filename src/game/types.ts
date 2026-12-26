export type GameModeId =
  | 'free_drive'
  | 'street_race'
  | 'time_trial'
  | 'drift_challenge'
  | 'highway_racing'
  | 'checkpoint_challenge';

export type WeatherId = 'night_neon' | 'night_rain' | 'sunset' | 'daylight';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra' | 'extreme';

export type CameraModeId = 'chase' | 'close' | 'cockpit' | 'hood' | 'bumper' | 'low_angle' | 'cinematic';

export type WheelStyle = 'multi_spoke' | 'star_5' | 'deep_dish' | 'aero_turbo';

export type SpoilerStyle = 'none' | 'lip' | 'gt_wing' | 'time_attack';

export type BodyKitStyle = 'stock' | 'street' | 'widebody' | 'track';

export type CarBodyArchetype =
  | 'cls_coupe'
  | 'wedge_v12'
  | 'coupe_m'
  | 'jdm_r35'
  | 'supra_gt'
  | 'rear_911'
  | 'long_hood_gt'
  | 'mid_ferrari'
  | 'muscle_wide';

export type EngineLayout = 'v12' | 'i6_turbo' | 'v6_tt' | 'flat6' | 'v8_tt' | 'v8_na' | 'v8_sc';

export interface CarStats {
  topSpeedKmh: number;
  acceleration: number; // 1..100 display
  handling: number; // 1..100 display
  braking: number; // 1..100 display
  drift: number; // 1..100 display
}

export interface CarGeometrySpec {
  archetype: CarBodyArchetype;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  wheelRadius: number;
  wheelWidth: number;
  groundClearance: number;
  cabinOffsetZ: number;
  cabinLength: number;
  hoodSlope: number;
  noseHeight: number;
  tailHeight: number;
  headlightStyle: 'cls_almond' | 'sharp_v' | 'angel' | 'blade' | 'round' | 'swept' | 'bar';
  taillightStyle: 'cls_teardrop' | 'y_bar' | 'l_hook' | 'quad_round' | 'slim_bar' | 'twin_round' | 'dodge_bar';
  exhaustCount: 2 | 4;
  exhaustCenter?: boolean;
}

export interface CarDefinition {
  id: string;
  name: string;
  brand: string;
  tier: 'Street' | 'Sport' | 'Super' | 'Hyper';
  price: number;
  unlockLevel: number;
  defaultColor: string;
  engineLayout: EngineLayout;
  gears: number;
  redlineRpm: number;
  stats: CarStats;
  geometry: CarGeometrySpec;
  // Physics tuning
  massKg: number; // real vehicle curb weight for momentum/crash inertia
  drivetrain: 'rwd' | 'awd' | 'fwd';
  damageProfile: 'carbon_monocoque' | 'gt_aluminum' | 'steel_muscle';
  physMaxSpeed: number; // m/s
  physAccel: number; // m/s^2 base
  physGrip: number; // lateral traction
  physBrake: number; // deceleration m/s^2
  physDriftFactor: number; // higher = easier controlled slides
  physSteerRate: number; // rad/s response
}

export interface CarCustomization {
  paintColor: string;
  paintFinish: 'metallic' | 'gloss' | 'matte' | 'pearl';
  wheels: WheelStyle;
  wheelColor: string;
  spoiler: SpoilerStyle;
  bodyKit: BodyKitStyle;
  windowTint: number; // 0..1
  neonColor: string; // '' = off
}

export interface VehicleDamageState {
  overall: number; // 0..100
  front: number; // 0..100
  rear: number; // 0..100
  left: number; // 0..100
  right: number; // 0..100
  glass: number; // 0..100
  engine: number; // 0..100
  wheels: number; // 0..100
}

export interface CarUpgrades {
  engine: number; // 0..3
  turbo: number; // 0..3
  tires: number; // 0..3
  brakes: number; // 0..3
  suspension: number; // 0..3
  nitro: number; // 0..3
}

export interface GameSettings {
  graphics: GraphicsQuality;
  weather: WeatherId;
  dayNightCycle: boolean;
  masterVolume: number; // 0..1
  engineVolume: number; // 0..1
  musicVolume: number; // 0..1
  musicEnabled: boolean;
  unit: 'kmh' | 'mph';
  touchControls: 'auto' | 'on' | 'off';
  cameraDefault: CameraModeId;
}

export interface ModeRecords {
  bestLapMs?: number;
  bestTimeMs?: number;
  bestDriftScore?: number;
  bestHighwayDistM?: number;
  bestCheckpointTimeMs?: number;
  wins?: number;
}

export interface PlayerStats {
  racesCompleted: number;
  totalWins: number;
  totalDistanceM: number;
  totalDriftScore: number;
  totalCrashes: number;
  totalRepairs: number;
  topSpeedKmh: number;
  playTimeSec: number;
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  metric: 'distance' | 'drift' | 'near_miss' | 'races' | 'speed';
  target: number;
  progress: number;
  rewardCash: number;
  claimed: boolean;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  mode: GameModeId;
  carName: string;
  scoreLabel: string;
  scoreValue: number;
  date: string;
  isPlayer?: boolean;
}

export interface SaveData {
  profileName: string;
  cash: number;
  level: number;
  xp: number;
  ownedCars: string[];
  selectedCarId: string;
  customizations: Record<string, CarCustomization>;
  upgrades: Record<string, CarUpgrades>;
  damage: Record<string, VehicleDamageState>;
  records: Partial<Record<GameModeId, ModeRecords>>;
  stats: PlayerStats;
  dailyDate: string;
  dailyChallenges: DailyChallenge[];
  achievements: string[];
  leaderboard: LeaderboardEntry[];
  settings: GameSettings;
}

export interface MinimapEntity {
  x: number;
  z: number;
  yaw: number;
  kind: 'player' | 'opponent' | 'traffic' | 'checkpoint';
}

export interface RaceHudSnapshot {
  mode: GameModeId;
  phase: 'countdown' | 'racing' | 'paused' | 'finished';
  countdownValue: number; // 3, 2, 1, 0(GO)
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // -1 = R, 0 = N, 1..7
  nitro: number; // 0..100
  nitroActive: boolean;
  damage: number; // 0..100
  damageState: VehicleDamageState;
  engineFailed: boolean;
  zoneName: string;
  surfaceName: string;
  crashSlowMo: boolean;
  isDrifting: boolean;
  driftAngleDeg: number;
  currentDriftPoints: number;
  driftCombo: number;
  totalDriftScore: number;
  nearMissCount: number;
  nearMissCombo: number;
  elapsedMs: number;
  remainingMs: number; // for drift/checkpoint/highway
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  highwayDistanceM: number;
  highwayTargetM: number;
  cameraMode: CameraModeId;
  wrongWay: boolean;
  eventBanner: string;
  minimapPlayerX: number;
  minimapPlayerZ: number;
  minimapPlayerYaw: number;
  minimapEntities: MinimapEntity[];
  bestLapMs: number | null;
  lastLapMs: number | null;
}

export interface RaceResult {
  mode: GameModeId;
  victory: boolean;
  headline: string;
  position?: number;
  totalRacers?: number;
  timeMs: number;
  bestLapMs?: number | null;
  driftScore: number;
  nearMisses: number;
  distanceM: number;
  checkpointsHit: number;
  totalCheckpoints: number;
  prizeCash: number;
  bonusCash: number;
  totalCashEarned: number;
  xpEarned: number;
  leveledUp: boolean;
  newLevel: number;
  newRecord: boolean;
  peakSpeedKmh?: number;
  crashes?: number;
}

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitro: boolean;
}
