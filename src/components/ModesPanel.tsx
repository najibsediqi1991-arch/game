import { ArrowLeft, Play } from 'lucide-react';
import { GAME_MODES, WEATHER_OPTIONS } from '../game/catalog';
import { formatTime } from '../game/storage';
import type { GameModeId, ModeRecords, WeatherId } from '../game/types';

interface ModesPanelProps {
  selectedMode: GameModeId;
  weather: WeatherId;
  records: Partial<Record<GameModeId, ModeRecords>>;
  onSelectMode: (mode: GameModeId) => void;
  onChangeWeather: (weather: WeatherId) => void;
  onStartMode: (mode: GameModeId) => void;
  onBack: () => void;
}

function getRecordLabel(id: GameModeId, rec?: ModeRecords): string {
  if (!rec) return 'No record yet';
  if (id === 'street_race') return rec.wins ? `${rec.wins} wins` : 'Unbeaten';
  if (id === 'time_trial' && rec.bestLapMs) return `Best lap ${formatTime(rec.bestLapMs)}`;
  if (id === 'drift_challenge' && rec.bestDriftScore) return `Best ${rec.bestDriftScore.toLocaleString()} pts`;
  if (id === 'highway_racing' && rec.bestHighwayDistM) return `Best ${rec.bestHighwayDistM.toLocaleString()} m`;
  if (id === 'checkpoint_challenge' && rec.bestCheckpointTimeMs) return `Best ${formatTime(rec.bestCheckpointTimeMs)}`;
  return 'Open exploration';
}

export function ModesPanel({
  selectedMode,
  weather,
  records,
  onSelectMode,
  onChangeWeather,
  onStartMode,
  onBack,
}: ModesPanelProps) {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#06080d]/82 p-4 sm:p-6">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#0d1017] border border-white/12 rounded-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex items-center gap-2 bg-white/6 hover:bg-white/12 text-white text-sm px-3 py-2 rounded-lg cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">Game Modes</h2>
          </div>

          <div className="flex items-center gap-1 bg-black/40 border border-white/10 rounded-lg p-1">
            {WEATHER_OPTIONS.map((w) => (
              <button
                key={w.id}
                onClick={() => onChangeWeather(w.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  weather === w.id ? 'bg-[#FF6B1A] text-[#08090C] font-semibold' : 'text-white/65 hover:text-white'
                }`}
              >
                {w.name}
              </button>
            ))}
          </div>
        </div>

        {/* 6 Mode Cards */}
        <div className="p-5 overflow-y-auto srx-scroll grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {GAME_MODES.map((m) => {
            const active = selectedMode === m.id;
            return (
              <div
                key={m.id}
                onClick={() => onSelectMode(m.id)}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#161b26] border-[#FF6B1A]'
                    : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="text-xs text-[#FF6B1A] font-medium">{m.subtitle}</div>
                  <h3 className="mt-1 font-display text-lg font-bold text-white">{m.title}</h3>
                  <p className="mt-2 text-xs text-white/65 leading-relaxed">{m.description}</p>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-white/55 font-mono-tech pb-3 mb-3 border-b border-white/8">
                    <span>{m.rewardText}</span>
                    <span>{getRecordLabel(m.id, records[m.id])}</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartMode(m.id);
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] font-display font-bold text-xs tracking-wide transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Start {m.title}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
