import { useEffect, useRef } from 'react';
import { Camera, Pause, RotateCcw, Flag, Flame } from 'lucide-react';
import { formatTime } from '../game/storage';
import type { GameSettings, InputState, RaceHudSnapshot } from '../game/types';
import type { RoadSegmentDef } from '../game/worldBuilder';

interface RaceHUDProps {
  hud: RaceHudSnapshot;
  settings: GameSettings;
  roadSegments: RoadSegmentDef[];
  worldHalfExtent: number;
  onCycleCamera: () => void;
  onPause: () => void;
  onRespawn: () => void;
  onFinishFreeDrive: () => void;
  onTouchChange: (partial: Partial<InputState>) => void;
}

const CAMERA_LABELS: Record<string, string> = {
  chase: 'Chase',
  close: 'Close',
  cockpit: 'Cockpit',
  hood: 'Hood', bumper: 'Bumper',
  low_angle: 'Low',
  cinematic: 'Cinema',
};

export function RaceHUD({
  hud,
  settings,
  roadSegments,
  worldHalfExtent,
  onCycleCamera,
  onPause,
  onRespawn,
  onFinishFreeDrive,
  onTouchChange,
}: RaceHUDProps) {
  const mapRef = useRef<HTMLCanvasElement | null>(null);

  const isTouchDevice =
    settings.touchControls === 'on' ||
    (settings.touchControls === 'auto' &&
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window));

  // Render crisp minimap canvas
  useEffect(() => {
    const canvas = mapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 136;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(8, 10, 15, 0.85)';
    ctx.fillRect(0, 0, size, size);

    const scale = size / (worldHalfExtent * 2.02);
    const toX = (wx: number) => size / 2 + wx * scale;
    const toY = (wz: number) => size / 2 + wz * scale;

    // Roads
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineCap = 'square';
    for (const seg of roadSegments) {
      ctx.lineWidth = Math.max(2, seg.width * scale);
      ctx.beginPath();
      ctx.moveTo(toX(seg.x1), toY(seg.z1));
      ctx.lineTo(toX(seg.x2), toY(seg.z2));
      ctx.stroke();
    }

    // Traffic, Opponents & Checkpoint
    for (const e of hud.minimapEntities) {
      const mx = toX(e.x);
      const my = toY(e.z);
      if (e.kind === 'traffic') {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
      } else if (e.kind === 'opponent') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'checkpoint') {
        ctx.strokeStyle = '#ff6b1a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Player chevron
    const px = toX(hud.minimapPlayerX);
    const py = toY(hud.minimapPlayerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-hud.minimapPlayerYaw + Math.PI);
    ctx.fillStyle = '#ff6b1a';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.2, 4.5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud, roadSegments, worldHalfExtent]);

  const speedVal = settings.unit === 'mph' ? Math.round(hud.speedKmh * 0.621371) : hud.speedKmh;
  const speedUnit = settings.unit === 'mph' ? 'MPH' : 'KM/H';
  const rpmPct = Math.min(1, hud.rpm / Math.max(1000, hud.redlineRpm));
  const arcLen = 220;
  const dashOffset = arcLen - arcLen * rpmPct;
  const speedLineOpacity = hud.speedKmh > 175 ? Math.min(0.85, (hud.speedKmh - 175) / 170) : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Subtle radial vignette & high-speed motion lines */}
      <div className="absolute inset-0 race-vignette" />
      {speedLineOpacity > 0.02 && (
        <div
          className="absolute inset-0 speed-lines transition-opacity duration-150"
          style={{ opacity: speedLineOpacity * (hud.nitroActive ? 1.25 : 0.85) }}
        />
      )}

      {/* TOP BAR */}
      <div
        className="flex items-start justify-between p-4 sm:p-5 gap-3"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))', paddingLeft: 'max(1rem, env(safe-area-inset-left))', paddingRight: 'max(1rem, env(safe-area-inset-right))' }}
      >
        {/* Top-Left: Mode Objective / Telemetry */}
        <div className="flex items-center gap-4 bg-[#0a0c11]/86 border border-white/10 rounded-xl px-4 py-2.5">
          {hud.mode === 'street_race' && (
            <>
              <div>
                <div className="text-[10px] text-white/50">Position</div>
                <div className="font-display text-2xl font-extrabold text-white leading-none">
                  {hud.position}<span className="text-sm text-white/50">/{hud.totalRacers}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Lap</div>
                <div className="font-display text-2xl font-extrabold text-[#FF6B1A] leading-none">
                  {hud.lap}<span className="text-sm text-white/50">/{hud.totalLaps}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Time</div>
                <div className="font-mono-tech text-lg font-bold text-white leading-none mt-0.5">
                  {formatTime(hud.elapsedMs)}
                </div>
              </div>
            </>
          )}

          {hud.mode === 'time_trial' && (
            <>
              <div>
                <div className="text-[10px] text-white/50">Lap</div>
                <div className="font-display text-2xl font-extrabold text-[#FF6B1A] leading-none">
                  {hud.lap}<span className="text-sm text-white/50">/{hud.totalLaps}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Elapsed</div>
                <div className="font-mono-tech text-lg font-bold text-white leading-none mt-0.5">
                  {formatTime(hud.elapsedMs)}
                </div>
              </div>
              {hud.bestLapMs !== null && (
                <>
                  <div className="h-8 w-px bg-white/12" />
                  <div>
                    <div className="text-[10px] text-white/50">Best Lap</div>
                    <div className="font-mono-tech text-sm font-semibold text-emerald-400">
                      {formatTime(hud.bestLapMs)}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {hud.mode === 'drift_challenge' && (
            <>
              <div>
                <div className="text-[10px] text-white/50">Score</div>
                <div className="font-display text-2xl font-extrabold text-[#FF6B1A] leading-none">
                  {hud.totalDriftScore.toLocaleString()}
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Target</div>
                <div className="font-mono-tech text-sm font-semibold text-white/80">12,000</div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Time Left</div>
                <div className={`font-mono-tech text-lg font-bold leading-none mt-0.5 ${hud.remainingMs < 15000 ? 'text-red-400' : 'text-white'}`}>
                  {formatTime(hud.remainingMs)}
                </div>
              </div>
            </>
          )}

          {hud.mode === 'highway_racing' && (
            <>
              <div>
                <div className="text-[10px] text-white/50">Distance</div>
                <div className="font-display text-xl font-extrabold text-[#FF6B1A] leading-none">
                  {hud.highwayDistanceM}<span className="text-xs text-white/50"> / {hud.highwayTargetM}m</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Near Miss</div>
                <div className="font-mono-tech text-lg font-bold text-white leading-none mt-0.5">{hud.nearMissCount}</div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Time Left</div>
                <div className="font-mono-tech text-lg font-bold text-white leading-none mt-0.5">
                  {formatTime(hud.remainingMs)}
                </div>
              </div>
            </>
          )}

          {hud.mode === 'checkpoint_challenge' && (
            <>
              <div>
                <div className="text-[10px] text-white/50">Checkpoints</div>
                <div className="font-display text-2xl font-extrabold text-[#FF6B1A] leading-none">
                  {hud.checkpointIndex}<span className="text-sm text-white/50">/{hud.totalCheckpoints}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Time Left</div>
                <div className={`font-mono-tech text-lg font-bold leading-none mt-0.5 ${hud.remainingMs < 10000 ? 'text-red-400' : 'text-white'}`}>
                  {formatTime(hud.remainingMs)}
                </div>
              </div>
            </>
          )}

          {hud.mode === 'free_drive' && (
            <>
              <div>
                <div className="text-[10px] text-white/50">Free Drive</div>
                <div className="font-mono-tech text-sm font-bold text-white">{hud.highwayDistanceM} m</div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-white/50">Drift Bank</div>
                <div className="font-mono-tech text-sm font-bold text-[#FF6B1A]">
                  {hud.totalDriftScore.toLocaleString()}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Top-Right: Quick Action Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          {hud.mode === 'free_drive' && (
            <button
              onClick={onFinishFreeDrive}
              className="flex items-center gap-1.5 bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] font-semibold text-xs px-3 py-2.5 rounded-lg cursor-pointer transition-colors"
            >
              <Flag className="w-3.5 h-3.5" />
              Bank & Exit
            </button>
          )}
          <button
            onClick={onCycleCamera}
            title="Switch Camera (C)"
            className="flex items-center gap-1.5 bg-[#0a0c11]/88 hover:bg-[#171c26] border border-white/12 text-white text-xs font-medium px-3 py-2.5 rounded-lg cursor-pointer transition-colors"
          >
            <Camera className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
          </button>
          <button
            onClick={onRespawn}
            title="Reset Car (R)"
            className="bg-[#0a0c11]/88 hover:bg-[#171c26] border border-white/12 text-white p-2.5 rounded-lg cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onPause}
            title="Pause (Esc)"
            className="bg-[#0a0c11]/88 hover:bg-[#171c26] border border-white/12 text-white p-2.5 rounded-lg cursor-pointer transition-colors"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* CENTER OVERLAYS: Countdown / Active Drift / Banner / Wrong Way */}
      <div className="absolute inset-x-0 top-24 flex flex-col items-center gap-2 pointer-events-none">
        {hud.phase === 'countdown' && (
          <div className="font-display text-7xl sm:text-8xl font-extrabold text-white drop-shadow-[0_4px_24px_rgba(255,107,26,0.55)]">
            {hud.countdownValue > 0 ? hud.countdownValue : 'GO!'}
          </div>
        )}

        {hud.wrongWay && hud.phase === 'racing' && (
          <div className="bg-red-600/90 text-white font-display font-bold text-sm tracking-wider px-5 py-1.5 rounded-lg">
            WRONG WAY
          </div>
        )}

        {hud.engineFailed && hud.phase === 'racing' && (
          <div className="bg-red-700/92 border border-red-400/50 text-white font-display font-bold text-xs sm:text-sm tracking-wide px-4 py-1.5 rounded-lg">
            ENGINE FAILED · PRESS R TO TOW OR REPAIR IN GARAGE
          </div>
        )}

        {hud.eventBanner && (
          <div className="font-display text-xl sm:text-2xl font-extrabold text-[#FF6B1A] tracking-wide drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
            {hud.eventBanner}
          </div>
        )}

        {hud.isDrifting && hud.currentDriftPoints > 30 && (
          <div className="bg-[#0a0c11]/85 border border-[#FF6B1A]/50 rounded-lg px-4 py-1.5 flex items-center gap-3">
            <span className="font-display text-lg font-extrabold text-white">
              +{hud.currentDriftPoints.toLocaleString()}
            </span>
            <span className="font-mono-tech text-sm font-bold text-[#FF6B1A]">x{hud.driftCombo}</span>
            <span className="text-[11px] font-mono-tech text-white/60">{hud.driftAngleDeg}°</span>
          </div>
        )}
      </div>

      {/* BOTTOM CORNERS: Minimap (Left) & Tachometer/Speedometer (Right) */}
      <div
        className="fixed inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between pointer-events-none"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))', paddingLeft: 'max(1rem, env(safe-area-inset-left))', paddingRight: 'max(1rem, env(safe-area-inset-right))' }}
      >
        {/* Bottom-Left: Live Minimap (hidden on tiny phones when touch controls are visible to stay clean) */}
        <div className={`${isTouchDevice ? 'hidden sm:block' : 'block'} rounded-xl border border-white/12 overflow-hidden bg-[#080a0f]/85`}>
          <canvas ref={mapRef} width={136} height={136} className="block w-[124px] h-[124px] sm:w-[136px] sm:h-[136px]" />
          <div className="px-2.5 py-1 text-[10px] font-mono-tech border-t border-white/8 space-y-0.5">
            <div className="text-white/80 truncate max-w-[122px]">{hud.zoneName}</div>
            <div className="text-white/45 truncate max-w-[122px]">{hud.surfaceName}</div>
            <div className="flex justify-between items-center">
              <span className={hud.damage > 55 ? 'text-red-400 font-semibold' : hud.damage > 25 ? 'text-amber-400' : 'text-white/55'}>
                DMG {hud.damage}%
              </span>
              <span className="text-white/45">{hud.mode === 'highway_racing' ? 'HWY' : 'MAP'}</span>
            </div>
          </div>
        </div>

        {/* Bottom-Right: Radial RPM Gauge + Speed + Gear + Nitro Bar */}
        <div className="ml-auto bg-[#0a0c11]/88 border border-white/12 rounded-2xl px-4 py-3 flex items-center gap-4">
          <div className="relative w-24 h-20 flex flex-col items-center justify-center">
            <svg viewBox="0 0 110 82" className="absolute inset-0 w-full h-full">
              <path
                d="M 12 72 A 46 46 0 1 1 98 72"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <path
                d="M 12 72 A 46 46 0 1 1 98 72"
                fill="none"
                stroke={rpmPct > 0.88 ? '#ef4444' : '#ff6b1a'}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={arcLen}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="relative mt-2 text-center">
              <div className="font-display text-3xl font-extrabold text-white leading-none font-mono-tech">
                {speedVal}
              </div>
              <div className="text-[10px] font-medium text-white/50 mt-0.5">{speedUnit}</div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2 min-w-[78px]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-white/50">Gear</span>
              <span className="font-display text-2xl font-extrabold text-[#FF6B1A] leading-none">
                {hud.gear === -1 ? 'R' : hud.gear}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between text-[10px] text-white/55 mb-1">
                <span className="flex items-center gap-1">
                  <Flame className={`w-3 h-3 ${hud.nitroActive ? 'text-sky-400' : 'text-[#FF6B1A]'}`} />
                  Nitro
                </span>
                <span className="font-mono-tech">{Math.round(hud.nitro)}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/12 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${hud.nitroActive ? 'bg-sky-400' : 'bg-[#FF6B1A]'}`}
                  style={{ width: `${hud.nitro}%` }}
                />
              </div>
            </div>

            {isTouchDevice && (
              <div className="text-[10px] font-mono-tech text-white/45 text-right">
                DMG {hud.damage}%
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MOBILE / TOUCH CONTROLS */}
      {isTouchDevice && hud.phase === 'racing' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 sm:bottom-36 px-4 flex items-end justify-between gap-3">
          {/* Left steering cluster */}
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              onPointerDown={() => onTouchChange({ left: true })}
              onPointerUp={() => onTouchChange({ left: false })}
              onPointerCancel={() => onTouchChange({ left: false })}
              onPointerLeave={() => onTouchChange({ left: false })}
              className="w-16 h-16 rounded-xl bg-[#0d1017]/82 active:bg-[#FF6B1A] active:text-[#08090C] border border-white/18 text-white font-display font-bold text-2xl flex items-center justify-center"
            >
              ‹
            </button>
            <button
              onPointerDown={() => onTouchChange({ right: true })}
              onPointerUp={() => onTouchChange({ right: false })}
              onPointerCancel={() => onTouchChange({ right: false })}
              onPointerLeave={() => onTouchChange({ right: false })}
              className="w-16 h-16 rounded-xl bg-[#0d1017]/82 active:bg-[#FF6B1A] active:text-[#08090C] border border-white/18 text-white font-display font-bold text-2xl flex items-center justify-center"
            >
              ›
            </button>
          </div>

          {/* Right pedal + drift + nitro cluster */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                onPointerDown={() => onTouchChange({ handbrake: true })}
                onPointerUp={() => onTouchChange({ handbrake: false })}
                onPointerCancel={() => onTouchChange({ handbrake: false })}
                onPointerLeave={() => onTouchChange({ handbrake: false })}
                className="px-4 h-11 rounded-lg bg-[#0d1017]/82 active:bg-white active:text-[#08090C] border border-white/18 text-white text-xs font-bold"
              >
                DRIFT
              </button>
              <button
                onPointerDown={() => onTouchChange({ nitro: true, throttle: true })}
                onPointerUp={() => onTouchChange({ nitro: false, throttle: false })}
                onPointerCancel={() => onTouchChange({ nitro: false, throttle: false })}
                onPointerLeave={() => onTouchChange({ nitro: false, throttle: false })}
                className="px-4 h-11 rounded-lg bg-sky-500/85 active:bg-sky-300 text-[#08090C] text-xs font-extrabold"
              >
                NITRO
              </button>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onPointerDown={() => onTouchChange({ brake: true })}
                onPointerUp={() => onTouchChange({ brake: false })}
                onPointerCancel={() => onTouchChange({ brake: false })}
                onPointerLeave={() => onTouchChange({ brake: false })}
                className="w-16 h-16 rounded-xl bg-red-600/82 active:bg-red-500 border border-white/20 text-white text-xs font-bold"
              >
                BRAKE
              </button>
              <button
                onPointerDown={() => onTouchChange({ throttle: true })}
                onPointerUp={() => onTouchChange({ throttle: false })}
                onPointerCancel={() => onTouchChange({ throttle: false })}
                onPointerLeave={() => onTouchChange({ throttle: false })}
                className="w-16 h-16 rounded-xl bg-[#FF6B1A]/90 active:bg-[#ff8542] border border-white/20 text-[#08090C] text-xs font-extrabold"
              >
                GAS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
