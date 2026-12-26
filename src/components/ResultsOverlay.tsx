import { Play, RotateCcw, Home, Trophy, Settings } from 'lucide-react';
import { formatMoney, formatTime } from '../game/storage';
import type { RaceResult } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
}

export function PauseModal({ onResume, onRestart, onOpenSettings, onExitToMenu }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/78 p-4">
      <div className="w-full max-w-sm bg-[#0d1017] border border-white/12 rounded-2xl p-6 space-y-3">
        <h2 className="font-display text-2xl font-extrabold text-white text-center mb-4">Paused</h2>

        <button
          onClick={onResume}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] font-display font-bold text-sm cursor-pointer transition-colors"
        >
          <Play className="w-4 h-4 fill-current" />
          Resume
        </button>
        <button
          onClick={onRestart}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-white/8 hover:bg-white/14 text-white font-medium text-sm cursor-pointer transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Restart
        </button>
        <button
          onClick={onOpenSettings}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-white/8 hover:bg-white/14 text-white font-medium text-sm cursor-pointer transition-colors"
        >
          <Settings className="w-4 h-4" />
          Settings
        </button>
        <button
          onClick={onExitToMenu}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-lg border border-white/12 hover:bg-white/8 text-white/80 font-medium text-sm cursor-pointer transition-colors"
        >
          <Home className="w-4 h-4" />
          Return to Menu
        </button>
      </div>
    </div>
  );
}

interface ResultsModalProps {
  result: RaceResult;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onOpenGarage: () => void;
}

export function ResultsModal({ result, onRestart, onReturnToMenu, onOpenGarage }: ResultsModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/84 p-4">
      <div className="w-full max-w-md bg-[#0d1017] border border-white/12 rounded-2xl p-6">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#FF6B1A]/15 text-[#FF6B1A] mb-3">
            <Trophy className="w-6 h-6" />
          </div>
          <h2 className="font-display text-3xl font-extrabold text-white">{result.headline}</h2>
          {result.position !== undefined && (
            <p className="mt-1 text-sm text-white/60">
              Finished {result.position} of {result.totalRacers}
              {result.newRecord ? ' · New Record' : ''}
            </p>
          )}
        </div>

        <div className="mt-5 space-y-2 text-sm border-y border-white/10 py-4">
          <div className="flex justify-between">
            <span className="text-white/60">Time</span>
            <span className="font-mono-tech text-white">{formatTime(result.timeMs)}</span>
          </div>
          {result.bestLapMs && (
            <div className="flex justify-between">
              <span className="text-white/60">Best Lap</span>
              <span className="font-mono-tech text-emerald-400">{formatTime(result.bestLapMs)}</span>
            </div>
          )}
          {result.driftScore > 0 && (
            <div className="flex justify-between">
              <span className="text-white/60">Drift Score</span>
              <span className="font-mono-tech text-white">{result.driftScore.toLocaleString()}</span>
            </div>
          )}
          {result.mode === 'highway_racing' && (
            <div className="flex justify-between">
              <span className="text-white/60">Distance / Near Misses</span>
              <span className="font-mono-tech text-white">
                {result.distanceM.toLocaleString()} m · {result.nearMisses}
              </span>
            </div>
          )}
          {result.mode === 'checkpoint_challenge' && (
            <div className="flex justify-between">
              <span className="text-white/60">Checkpoints Cleared</span>
              <span className="font-mono-tech text-white">
                {result.checkpointsHit} / {result.totalCheckpoints}
              </span>
            </div>
          )}
          {(result.peakSpeedKmh ?? 0) > 0 && (
            <div className="flex justify-between">
              <span className="text-white/60">Peak Speed</span>
              <span className="font-mono-tech text-white">{result.peakSpeedKmh} km/h</span>
            </div>
          )}
          {result.crashes !== undefined && result.crashes > 0 && (
            <div className="flex justify-between">
              <span className="text-white/60">Impacts</span>
              <span className="font-mono-tech text-white/80">{result.crashes}</span>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-1.5 text-sm">
          <div className="flex justify-between text-white/65">
            <span>Prize Payout</span>
            <span className="font-mono-tech text-white">{formatMoney(result.prizeCash)}</span>
          </div>
          <div className="flex justify-between text-white/65">
            <span>Style & Drift Bonus</span>
            <span className="font-mono-tech text-white">{formatMoney(result.bonusCash)}</span>
          </div>
          <div className="flex justify-between pt-2 text-base font-bold">
            <span className="text-white">Total Earned</span>
            <span className="font-mono-tech text-[#FF6B1A]">+{formatMoney(result.totalCashEarned)}</span>
          </div>
          <div className="flex justify-between text-xs text-white/55">
            <span>Experience Gained</span>
            <span className="font-mono-tech">
              +{result.xpEarned} XP {result.leveledUp ? `· Level Up to ${result.newLevel}!` : ''}
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button
            onClick={onRestart}
            className="flex items-center justify-center gap-2 py-3 rounded-lg bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] font-display font-bold text-sm cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Race Again
          </button>
          <button
            onClick={onOpenGarage}
            className="py-3 rounded-lg bg-white/8 hover:bg-white/14 text-white font-medium text-sm cursor-pointer transition-colors"
          >
            Garage
          </button>
          <button
            onClick={onReturnToMenu}
            className="col-span-2 py-2.5 rounded-lg border border-white/12 hover:bg-white/8 text-white/80 font-medium text-sm cursor-pointer transition-colors"
          >
            Return to Menu
          </button>
        </div>
      </div>
    </div>
  );
}
