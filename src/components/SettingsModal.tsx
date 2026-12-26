import { ArrowLeft, RotateCcw } from 'lucide-react';
import type { CameraModeId, GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onResetProgress: () => void;
  onBack: () => void;
}

export function SettingsModal({ settings, onUpdate, onResetProgress, onBack }: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06080d]/85 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#0d1017] border border-white/12 rounded-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex items-center gap-2 bg-white/6 hover:bg-white/12 text-white text-sm px-3 py-2 rounded-lg cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <h2 className="font-display text-xl font-bold text-white">Settings</h2>
          </div>
        </div>

        <div className="p-5 overflow-y-auto srx-scroll space-y-6">
          {/* Graphics Quality */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <div className="text-xs font-medium text-white/60">Graphics Quality</div>
              <div className="text-[11px] text-white/45">
                {settings.graphics === 'low' && 'Battery Saver · No shadows or post-processing'}
                {settings.graphics === 'medium' && 'Balanced · Dynamic shadows & neon bounce'}
                {settings.graphics === 'high' && 'HD · Bloom, speed blur & live car reflections'}
                {settings.graphics === 'ultra' && 'Ultra · Detailed shadows and reflections'}
                {settings.graphics === 'extreme' && 'Extreme · Supersampling and faster reflections'}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(['low', 'medium', 'high', 'ultra', 'extreme'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => onUpdate({ graphics: q })}
                  className={`py-2.5 rounded-lg border text-sm capitalize cursor-pointer transition-colors ${
                    settings.graphics === q
                      ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white font-semibold'
                      : 'border-white/12 text-white/65 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Audio Sliders */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-white/65">Master Volume</span>
                <span className="font-mono-tech text-white">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) => onUpdate({ masterVolume: parseFloat(e.target.value) })}
                className="srx-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-white/65">Engine & Effects</span>
                <span className="font-mono-tech text-white">{Math.round(settings.engineVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.engineVolume}
                onChange={(e) => onUpdate({ engineVolume: parseFloat(e.target.value) })}
                className="srx-slider w-full"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-white/65">Background Music</span>
                  <span className="font-mono-tech text-white">{Math.round(settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  disabled={!settings.musicEnabled}
                  onChange={(e) => onUpdate({ musicVolume: parseFloat(e.target.value) })}
                  className="srx-slider w-full"
                />
              </div>
              <button
                onClick={() => onUpdate({ musicEnabled: !settings.musicEnabled })}
                className={`mt-4 px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  settings.musicEnabled
                    ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white'
                    : 'border-white/15 text-white/55'
                }`}
              >
                {settings.musicEnabled ? 'Music On' : 'Music Off'}
              </button>
            </div>
          </div>

          {/* Preferences */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-white/60 mb-2">Speed Units</div>
              <div className="flex gap-1 bg-black/40 border border-white/10 rounded-lg p-1">
                {(['kmh', 'mph'] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => onUpdate({ unit: u })}
                    className={`flex-1 py-1.5 rounded text-xs uppercase cursor-pointer ${
                      settings.unit === u ? 'bg-[#FF6B1A] text-[#08090C] font-semibold' : 'text-white/65'
                    }`}
                  >
                    {u === 'kmh' ? 'km/h' : 'mph'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-white/60 mb-2">Touch Controls</div>
              <div className="flex gap-1 bg-black/40 border border-white/10 rounded-lg p-1">
                {(['auto', 'on', 'off'] as const).map((tc) => (
                  <button
                    key={tc}
                    onClick={() => onUpdate({ touchControls: tc })}
                    className={`flex-1 py-1.5 rounded text-xs capitalize cursor-pointer ${
                      settings.touchControls === tc ? 'bg-[#FF6B1A] text-[#08090C] font-semibold' : 'text-white/65'
                    }`}
                  >
                    {tc}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-white/60 mb-2">Default Camera</div>
              <select
                value={settings.cameraDefault}
                onChange={(e) => onUpdate({ cameraDefault: e.target.value as CameraModeId })}
                className="w-full bg-black/40 border border-white/12 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#FF6B1A]"
              >
                <option value="chase">Chase Camera</option>
                <option value="close">Close Follow</option>
                <option value="cockpit">Cockpit View</option>
                <option value="hood">Hood</option>
                <option value="bumper">Bumper</option>
                <option value="low_angle">Low-Angle Cinematic</option>
                <option value="cinematic">Cinematic Orbit</option>
              </select>
            </div>

            <div>
              <div className="text-xs text-white/60 mb-2">Day / Night Cycle</div>
              <button
                onClick={() => onUpdate({ dayNightCycle: !settings.dayNightCycle })}
                className={`w-full py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  settings.dayNightCycle
                    ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white font-semibold'
                    : 'border-white/12 bg-black/40 text-white/65 hover:text-white'
                }`}
              >
                {settings.dayNightCycle ? 'Dynamic Cycle On' : 'Static Weather Time'}
              </button>
            </div>
          </div>

          {/* Controls Guide */}
          <div className="bg-white/[0.03] border border-white/10 rounded-xl p-4">
            <div className="text-xs font-semibold text-white mb-2.5">Desktop Controls</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs text-white/65">
              <div><span className="font-mono-tech text-white">W / ↑</span> Throttle</div>
              <div><span className="font-mono-tech text-white">S / ↓</span> Brake / Rev</div>
              <div><span className="font-mono-tech text-white">A D / ← →</span> Steer</div>
              <div><span className="font-mono-tech text-white">Space</span> Handbrake</div>
              <div><span className="font-mono-tech text-white">Shift</span> Nitro Boost</div>
              <div><span className="font-mono-tech text-white">C</span> Camera</div>
              <div><span className="font-mono-tech text-white">R</span> Reset Car</div>
              <div><span className="font-mono-tech text-white">Esc</span> Pause</div>
            </div>
          </div>

          {/* Reset Save */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div className="text-xs text-white/50">Progress is saved automatically in your browser.</div>
            <button
              onClick={onResetProgress}
              className="flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 border border-red-500/30 px-3 py-2 rounded-lg cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Progress
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
