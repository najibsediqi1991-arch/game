import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CarsPanel } from './components/CarsPanel';
import { GaragePanel, type GarageTab } from './components/GaragePanel';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenu } from './components/MainMenu';
import { ModesPanel } from './components/ModesPanel';
import { ProfileModal } from './components/ProfileModal';
import { RaceHUD } from './components/RaceHUD';
import { PauseModal, ResultsModal } from './components/ResultsOverlay';
import { SettingsModal } from './components/SettingsModal';
import { ACHIEVEMENTS, GAME_MODES, defaultCustomizationFor, defaultUpgrades, getCarById } from './game/catalog';
import { StreetRacingEngine } from './game/engine';
import {
  createEmptyDamage,
  createInitialSave,
  formatTime,
  loadSaveData,
  persistSaveData,
  xpForNextLevel,
} from './game/storage';
import type {
  CarCustomization,
  CarDefinition,
  CarUpgrades,
  GameModeId,
  GameSettings,
  LeaderboardEntry,
  RaceHudSnapshot,
  RaceResult,
  SaveData,
  VehicleDamageState,
  WeatherId,
} from './game/types';

type Screen = 'menu' | 'garage' | 'cars' | 'modes' | 'settings' | 'profile' | 'racing';

function unlockAchievements(
  state: SaveData,
  nextOwnedCount: number,
  nextLevel: number,
): { achievements: string[]; bonusCash: number } {
  const unlocked = new Set(state.achievements);
  let bonusCash = 0;
  const tryUnlock = (id: string, cond: boolean) => {
    if (cond && !unlocked.has(id)) {
      unlocked.add(id);
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) bonusCash += def.rewardCash;
    }
  };
  tryUnlock('first_race', state.stats.racesCompleted >= 1);
  tryUnlock('first_win', state.stats.totalWins >= 1);
  tryUnlock('speed_300', state.stats.topSpeedKmh >= 300);
  tryUnlock('drift_10k', state.stats.totalDriftScore >= 10000);
  tryUnlock('explorer_5km', state.stats.totalDistanceM >= 5000);
  tryUnlock('collector_3', nextOwnedCount >= 3);
  tryUnlock('mechanic_fix', state.stats.totalRepairs >= 1);
  tryUnlock('tuner_pro', nextLevel >= 5);
  return { achievements: Array.from(unlocked), bonusCash };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StreetRacingEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<Screen>('menu');
  const [returnScreen, setReturnScreen] = useState<Screen>('menu');
  const [garageInitialTab, setGarageInitialTab] = useState<GarageTab | undefined>(undefined);
  const [selectedMode, setSelectedMode] = useState<GameModeId>('street_race');
  const [previewCarId, setPreviewCarId] = useState<string>(save.selectedCarId);
  const [hud, setHud] = useState<RaceHudSnapshot | null>(null);
  const [raceResult, setRaceResult] = useState<RaceResult | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [engineReady, setEngineReady] = useState(false);

  const activeCarId = screen === 'cars' ? previewCarId : save.selectedCarId;
  const activeCar = useMemo(() => getCarById(activeCarId), [activeCarId]);
  const activeCustom = save.customizations[activeCar.id] ?? defaultCustomizationFor(activeCar);
  const activeUpgrades = save.upgrades[activeCar.id] ?? defaultUpgrades();
  const activeDamage = save.damage[activeCar.id] ?? createEmptyDamage();
  const selectedModeDef = useMemo(
    () => GAME_MODES.find((m) => m.id === selectedMode) ?? GAME_MODES[0],
    [selectedMode],
  );

  // Persist save changes to localStorage
  useEffect(() => {
    persistSaveData(save);
  }, [save]);

  const handleRaceFinish = useCallback((rawResult: RaceResult) => {
    let enriched: RaceResult = { ...rawResult };
    setSave((prev) => {
      const nextCash = prev.cash + rawResult.totalCashEarned;
      let nextXp = prev.xp + rawResult.xpEarned;
      let nextLevel = prev.level;
      let leveledUp = false;
      while (nextXp >= xpForNextLevel(nextLevel)) {
        nextXp -= xpForNextLevel(nextLevel);
        nextLevel += 1;
        leveledUp = true;
      }

      const prevRec = prev.records[rawResult.mode] ?? {};
      const nextRec = { ...prevRec };
      let newRecord = false;
      if (rawResult.mode === 'street_race' && rawResult.victory) {
        nextRec.wins = (prevRec.wins ?? 0) + 1;
        newRecord = true;
      }
      if (rawResult.mode === 'time_trial' && rawResult.bestLapMs) {
        if (!prevRec.bestLapMs || rawResult.bestLapMs < prevRec.bestLapMs) {
          nextRec.bestLapMs = rawResult.bestLapMs;
          newRecord = true;
        }
      }
      if (rawResult.mode === 'drift_challenge' && rawResult.driftScore > (prevRec.bestDriftScore ?? 0)) {
        nextRec.bestDriftScore = rawResult.driftScore;
        newRecord = true;
      }
      if (rawResult.mode === 'highway_racing' && rawResult.distanceM > (prevRec.bestHighwayDistM ?? 0)) {
        nextRec.bestHighwayDistM = rawResult.distanceM;
        newRecord = true;
      }
      if (rawResult.mode === 'checkpoint_challenge' && rawResult.victory) {
        if (!prevRec.bestCheckpointTimeMs || rawResult.timeMs < prevRec.bestCheckpointTimeMs) {
          nextRec.bestCheckpointTimeMs = rawResult.timeMs;
          newRecord = true;
        }
      }

      const car = getCarById(prev.selectedCarId);
      const nextStats = {
        ...prev.stats,
        racesCompleted: prev.stats.racesCompleted + 1,
        totalWins: prev.stats.totalWins + (rawResult.mode === 'street_race' && rawResult.victory ? 1 : 0),
        totalDistanceM: prev.stats.totalDistanceM + (rawResult.distanceM || 0),
        totalDriftScore: prev.stats.totalDriftScore + (rawResult.driftScore || 0),
        totalCrashes: prev.stats.totalCrashes + (rawResult.crashes ?? 0),
        topSpeedKmh: Math.max(prev.stats.topSpeedKmh, rawResult.peakSpeedKmh ?? 0),
      };

      // Update daily challenge progress
      const nextChallenges = prev.dailyChallenges.map((ch) => {
        if (ch.claimed) return ch;
        let nextProg = ch.progress;
        if (ch.metric === 'distance') nextProg += rawResult.distanceM || 0;
        else if (ch.metric === 'drift') nextProg += rawResult.driftScore || 0;
        else if (ch.metric === 'speed') nextProg = Math.max(nextProg, rawResult.peakSpeedKmh ?? 0);
        else if (ch.metric === 'races') nextProg += 1;
        return { ...ch, progress: Math.min(ch.target, nextProg) };
      });

      // Record personal best in honest local leaderboard
      let nextBoard: LeaderboardEntry[] = prev.leaderboard;
      const dateLabel = new Date().toISOString().slice(0, 10);
      if (rawResult.mode === 'time_trial' && rawResult.bestLapMs) {
        const entry: LeaderboardEntry = {
          id: `pb_tt_${Date.now()}`,
          name: prev.profileName,
          mode: 'time_trial',
          carName: car.name,
          scoreLabel: formatTime(rawResult.bestLapMs),
          scoreValue: Math.round(rawResult.bestLapMs),
          date: dateLabel,
          isPlayer: true,
        };
        nextBoard = [...prev.leaderboard, entry].slice(-30);
      } else if (rawResult.mode === 'drift_challenge' && rawResult.driftScore > 0) {
        const entry: LeaderboardEntry = {
          id: `pb_dr_${Date.now()}`,
          name: prev.profileName,
          mode: 'drift_challenge',
          carName: car.name,
          scoreLabel: `${rawResult.driftScore.toLocaleString()} pts`,
          scoreValue: rawResult.driftScore,
          date: dateLabel,
          isPlayer: true,
        };
        nextBoard = [...prev.leaderboard, entry].slice(-30);
      } else if (rawResult.mode === 'highway_racing' && rawResult.distanceM > 0) {
        const entry: LeaderboardEntry = {
          id: `pb_hw_${Date.now()}`,
          name: prev.profileName,
          mode: 'highway_racing',
          carName: car.name,
          scoreLabel: `${rawResult.distanceM.toLocaleString()} m`,
          scoreValue: rawResult.distanceM,
          date: dateLabel,
          isPlayer: true,
        };
        nextBoard = [...prev.leaderboard, entry].slice(-30);
      }

      const interim: SaveData = {
        ...prev,
        stats: nextStats,
        dailyChallenges: nextChallenges,
        leaderboard: nextBoard,
      };
      const ach = unlockAchievements(interim, prev.ownedCars.length, nextLevel);

      enriched = {
        ...rawResult,
        bonusCash: rawResult.bonusCash + ach.bonusCash,
        totalCashEarned: rawResult.totalCashEarned + ach.bonusCash,
        leveledUp,
        newLevel: nextLevel,
        newRecord,
      };
      return {
        ...interim,
        cash: nextCash + ach.bonusCash,
        xp: nextXp,
        level: nextLevel,
        achievements: ach.achievements,
        records: { ...prev.records, [rawResult.mode]: nextRec },
      };
    });

    setRaceResult(enriched);
  }, []);

  const handleDamageUpdate = useCallback((carId: string, dmg: VehicleDamageState) => {
    setSave((prev) => ({
      ...prev,
      damage: {
        ...prev.damage,
        [carId]: dmg,
      },
    }));
  }, []);

  // Initialize Three.js Engine once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new StreetRacingEngine(mount, {
      onHudUpdate: (snap) => setHud(snap),
      onRaceFinish: (res) => handleRaceFinish(res),
      onDamageUpdate: (carId, dmg) => handleDamageUpdate(carId, dmg),
      onReady: () => setEngineReady(true),
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });
    engineRef.current = engine;

    const s = saveRef.current;
    const startCar = getCarById(s.selectedCarId);
    engine.setGraphicsQuality(s.settings.graphics);
    engine.setAudioVolumes(
      s.settings.masterVolume,
      s.settings.engineVolume,
      s.settings.musicVolume,
      s.settings.musicEnabled,
    );
    engine.setDayNightCycle(s.settings.dayNightCycle);
    engine.applyWeather(s.settings.weather);
    engine.setPlayerVehicle(
      startCar,
      s.customizations[startCar.id] ?? defaultCustomizationFor(startCar),
      s.upgrades[startCar.id] ?? defaultUpgrades(),
      s.damage[startCar.id] ?? createEmptyDamage(),
    );

    // Safety fallback so LoadingScreen never lingers if browser pauses rAF in background
    const readyTimer = window.setTimeout(() => setEngineReady(true), 2400);

    return () => {
      window.clearTimeout(readyTimer);
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleRaceFinish, handleDamageUpdate]);

  // Sync live 3D car whenever active car/customization/upgrades/damage change outside active racing
  // (during racing, the engine applies damage deformation in-place without rebuilding meshes)
  useEffect(() => {
    if (screen === 'racing') return;
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPlayerVehicle(activeCar, activeCustom, activeUpgrades, activeDamage);
  }, [screen, activeCar, activeCustom, activeUpgrades, activeDamage]);

  // Sync graphics & audio settings
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setGraphicsQuality(save.settings.graphics);
    engine.setAudioVolumes(
      save.settings.masterVolume,
      save.settings.engineVolume,
      save.settings.musicVolume,
      save.settings.musicEnabled,
    );
    engine.setDayNightCycle(save.settings.dayNightCycle);
    engine.applyWeather(save.settings.weather);
  }, [save.settings]);

  // Showcase mode zoom / orbit behavior per screen
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (screen === 'racing') {
      engine.setShowcaseMode(false);
    } else {
      engine.setShowcaseMode(true, screen === 'menu' || screen === 'modes');
      engine.setShowcaseZoom(screen === 'garage' ? 5.9 : screen === 'cars' ? 6.6 : 6.9);
    }
  }, [screen]);

  const startRace = (mode: GameModeId) => {
    setSelectedMode(mode);
    setRaceResult(null);
    setScreen('racing');
    const car = getCarById(save.selectedCarId);
    engineRef.current?.setPlayerVehicle(
      car,
      save.customizations[car.id] ?? defaultCustomizationFor(car),
      save.upgrades[car.id] ?? defaultUpgrades(),
      save.damage[car.id] ?? createEmptyDamage(),
    );
    engineRef.current?.startGameMode(mode, save.settings.weather, save.settings.cameraDefault);
  };

  const handleReturnToMenu = () => {
    setRaceResult(null);
    setHud(null);
    setPreviewCarId(save.selectedCarId);
    setScreen('menu');
  };

  const updateCustomization = (patch: Partial<CarCustomization>) => {
    setSave((prev) => ({
      ...prev,
      customizations: {
        ...prev.customizations,
        [activeCar.id]: {
          ...(prev.customizations[activeCar.id] ?? defaultCustomizationFor(activeCar)),
          ...patch,
        },
      },
    }));
  };

  const handleBuyUpgrade = (key: keyof CarUpgrades, cost: number) => {
    setSave((prev) => {
      if (prev.cash < cost) return prev;
      const cur = prev.upgrades[activeCar.id] ?? defaultUpgrades();
      if (cur[key] >= 3) return prev;
      return {
        ...prev,
        cash: prev.cash - cost,
        upgrades: {
          ...prev.upgrades,
          [activeCar.id]: { ...cur, [key]: cur[key] + 1 },
        },
      };
    });
  };

  const handleRepairAll = (cost: number) => {
    setSave((prev) => {
      if (prev.cash < cost) return prev;
      const interim: SaveData = {
        ...prev,
        cash: prev.cash - cost,
        stats: { ...prev.stats, totalRepairs: prev.stats.totalRepairs + 1 },
        damage: {
          ...prev.damage,
          [activeCar.id]: createEmptyDamage(),
        },
      };
      const ach = unlockAchievements(interim, interim.ownedCars.length, interim.level);
      return {
        ...interim,
        cash: interim.cash + ach.bonusCash,
        achievements: ach.achievements,
      };
    });
  };

  const handleRepairPart = (part: Exclude<keyof VehicleDamageState, 'overall'>, cost: number) => {
    setSave((prev) => {
      if (prev.cash < cost) return prev;
      const cur = prev.damage[activeCar.id] ?? createEmptyDamage();
      const next: VehicleDamageState = { ...cur, [part]: 0 };
      next.overall = Math.min(
        100,
        Math.round(
          next.front * 0.24 +
            next.rear * 0.16 +
            next.left * 0.14 +
            next.right * 0.14 +
            next.glass * 0.1 +
            next.engine * 0.14 +
            next.wheels * 0.08,
        ),
      );
      const interim: SaveData = {
        ...prev,
        cash: prev.cash - cost,
        stats: { ...prev.stats, totalRepairs: prev.stats.totalRepairs + 1 },
        damage: {
          ...prev.damage,
          [activeCar.id]: next,
        },
      };
      const ach = unlockAchievements(interim, interim.ownedCars.length, interim.level);
      return {
        ...interim,
        cash: interim.cash + ach.bonusCash,
        achievements: ach.achievements,
      };
    });
  };

  const handleBuyCar = (car: CarDefinition) => {
    setSave((prev) => {
      if (prev.ownedCars.includes(car.id) || prev.cash < car.price || prev.level < car.unlockLevel) {
        return prev;
      }
      const nextOwned = [...prev.ownedCars, car.id];
      const interim: SaveData = {
        ...prev,
        cash: prev.cash - car.price,
        ownedCars: nextOwned,
        selectedCarId: car.id,
      };
      const ach = unlockAchievements(interim, nextOwned.length, interim.level);
      return {
        ...interim,
        cash: interim.cash + ach.bonusCash,
        achievements: ach.achievements,
      };
    });
    setPreviewCarId(car.id);
  };

  const handleRenameProfile = (name: string) => {
    setSave((prev) => ({ ...prev, profileName: name }));
  };

  const handleClaimChallenge = (challengeId: string) => {
    setSave((prev) => {
      const target = prev.dailyChallenges.find((c) => c.id === challengeId);
      if (!target || target.claimed || target.progress < target.target) return prev;
      return {
        ...prev,
        cash: prev.cash + target.rewardCash,
        dailyChallenges: prev.dailyChallenges.map((c) =>
          c.id === challengeId ? { ...c, claimed: true } : c,
        ),
      };
    });
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    setSave((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleChangeWeather = (weather: WeatherId) => {
    handleUpdateSettings({ weather });
  };

  const handleResetProgress = () => {
    const fresh = createInitialSave();
    setSave(fresh);
    setPreviewCarId(fresh.selectedCarId);
  };

  const xpPct = Math.min(100, (save.xp / xpForNextLevel(save.level)) * 100);

  const unclaimedChallenges = save.dailyChallenges.filter((c) => c.progress >= c.target && !c.claimed).length;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#08090C]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Branded loading splash fades cleanly when 3D engine renders first frame */}
      <LoadingScreen ready={engineReady} />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#08090C]/95 text-center p-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Graphics Context Interrupted</h2>
            <p className="mt-2 text-sm text-white/60">Restoring the 3D racing scene automatically…</p>
          </div>
        </div>
      )}

      {/* Main Menu over live rotating 3D car */}
      {screen === 'menu' && (
        <MainMenu
          profileName={save.profileName}
          cash={save.cash}
          level={save.level}
          xpPct={xpPct}
          unclaimedChallenges={unclaimedChallenges}
          selectedCar={getCarById(save.selectedCarId)}
          selectedMode={selectedModeDef}
          weather={save.settings.weather}
          onPlay={() => startRace(selectedMode)}
          onOpenWorld={() => startRace('free_drive')}
          onOpenGarage={() => {
            setGarageInitialTab(undefined);
            setScreen('garage');
          }}
          onOpenCustomization={() => {
            setGarageInitialTab('paint');
            setScreen('garage');
          }}
          onOpenCars={() => {
            setPreviewCarId(save.selectedCarId);
            setScreen('cars');
          }}
          onOpenModes={() => setScreen('modes')}
          onOpenProfile={() => setScreen('profile')}
          onOpenSettings={() => {
            setReturnScreen('menu');
            setScreen('settings');
          }}
          onChangeWeather={handleChangeWeather}
        />
      )}

      {/* Garage Customization Studio & Repair Shop */}
      {screen === 'garage' && (
        <GaragePanel
          car={getCarById(save.selectedCarId)}
          customization={save.customizations[save.selectedCarId] ?? defaultCustomizationFor(getCarById(save.selectedCarId))}
          upgrades={save.upgrades[save.selectedCarId] ?? defaultUpgrades()}
          damage={save.damage[save.selectedCarId] ?? createEmptyDamage()}
          cash={save.cash}
          owned={save.ownedCars.includes(save.selectedCarId)}
          initialTab={garageInitialTab}
          onUpdateCustomization={updateCustomization}
          onBuyUpgrade={handleBuyUpgrade}
          onRepairAll={handleRepairAll}
          onRepairPart={handleRepairPart}
          onBack={() => setScreen('menu')}
        />
      )}

      {/* Driver Profile, Daily Challenges, Achievements & Local Rankings */}
      {screen === 'profile' && (
        <ProfileModal
          save={save}
          onRename={handleRenameProfile}
          onClaimChallenge={handleClaimChallenge}
          onClose={() => setScreen('menu')}
        />
      )}

      {/* 8-Car Showroom Selector */}
      {screen === 'cars' && (
        <CarsPanel
          ownedCars={save.ownedCars}
          selectedCarId={save.selectedCarId}
          previewCarId={previewCarId}
          upgradesMap={save.upgrades}
          cash={save.cash}
          level={save.level}
          onPreviewCar={(id) => setPreviewCarId(id)}
          onSelectCar={(id) => {
            setSave((prev) => ({ ...prev, selectedCarId: id }));
            setPreviewCarId(id);
          }}
          onBuyCar={handleBuyCar}
          onBack={() => {
            setPreviewCarId(save.selectedCarId);
            setScreen('menu');
          }}
        />
      )}

      {/* 6 Game Modes Selector */}
      {screen === 'modes' && (
        <ModesPanel
          selectedMode={selectedMode}
          weather={save.settings.weather}
          records={save.records}
          onSelectMode={(m) => setSelectedMode(m)}
          onChangeWeather={handleChangeWeather}
          onStartMode={(m) => startRace(m)}
          onBack={() => setScreen('menu')}
        />
      )}

      {/* Settings Modal */}
      {screen === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onUpdate={handleUpdateSettings}
          onResetProgress={handleResetProgress}
          onBack={() => {
            setScreen(returnScreen);
            if (returnScreen === 'racing') {
              engineRef.current?.setPaused(true);
            }
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'racing' && hud && (
        <>
          <RaceHUD
            hud={hud}
            settings={save.settings}
            roadSegments={engineRef.current?.getRoadSegments() ?? []}
            worldHalfExtent={engineRef.current?.getWorldHalfExtent() ?? 1000}
            onCycleCamera={() => engineRef.current?.cycleCamera()}
            onPause={() => engineRef.current?.setPaused(true)}
            onRespawn={() => engineRef.current?.respawnOnTrack()}
            onFinishFreeDrive={() => engineRef.current?.finishFreeDrive()}
            onTouchChange={(partial) => engineRef.current?.setTouchInput(partial)}
          />

          {hud.phase === 'paused' && !raceResult && (
            <PauseModal
              onResume={() => engineRef.current?.setPaused(false)}
              onRestart={() => startRace(selectedMode)}
              onOpenSettings={() => {
                setReturnScreen('racing');
                setScreen('settings');
              }}
              onExitToMenu={handleReturnToMenu}
            />
          )}

          {raceResult && (
            <ResultsModal
              result={raceResult}
              onRestart={() => startRace(selectedMode)}
              onOpenGarage={() => {
                setRaceResult(null);
                setHud(null);
                setScreen('garage');
              }}
              onReturnToMenu={handleReturnToMenu}
            />
          )}
        </>
      )}
    </div>
  );
}
