import { useMemo, useState } from 'react';
import { Award, Check, Flame, Medal, Trophy, User, X } from 'lucide-react';
import { ACHIEVEMENTS, GAME_MODES } from '../game/catalog';
import { formatMoney, xpForNextLevel } from '../game/storage';
import type { GameModeId, SaveData } from '../game/types';

interface ProfileModalProps {
  save: SaveData;
  onRename: (name: string) => void;
  onClaimChallenge: (challengeId: string) => void;
  onClose: () => void;
}

type ProfileTab = 'stats' | 'challenges' | 'achievements' | 'rankings';

export function ProfileModal({ save, onRename, onClaimChallenge, onClose }: ProfileModalProps) {
  const [tab, setTab] = useState<ProfileTab>('stats');
  const [nameDraft, setNameDraft] = useState(save.profileName);
  const [rankMode, setRankMode] = useState<GameModeId>('time_trial');

  const xpNeeded = xpForNextLevel(save.level);
  const xpPct = Math.min(100, (save.xp / xpNeeded) * 100);
  const unclaimedCount = save.dailyChallenges.filter((c) => c.progress >= c.target && !c.claimed).length;

  const filteredRankings = useMemo(() => {
    return save.leaderboard
      .filter((e) => e.mode === rankMode)
      .sort((a, b) => (rankMode === 'time_trial' ? a.scoreValue - b.scoreValue : b.scoreValue - a.scoreValue));
  }, [save.leaderboard, rankMode]);

  const handleSaveName = () => {
    const cleaned = nameDraft.trim().slice(0, 20);
    if (cleaned) {
      onRename(cleaned);
    } else {
      setNameDraft(save.profileName);
    }
  };

  const tabs: { id: ProfileTab; label: string; icon: typeof User; badge?: number }[] = [
    { id: 'stats', label: 'Career', icon: User },
    { id: 'challenges', label: 'Daily', icon: Flame, badge: unclaimedCount },
    { id: 'achievements', label: 'Achievements', icon: Award },
    { id: 'rankings', label: 'Rankings', icon: Trophy },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/84 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#0d1017] border border-white/12 rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-extrabold text-white">Driver Profile</h2>
            <p className="text-xs text-white/50">
              Level {save.level} · {formatMoney(save.cash)} · {save.ownedCars.length} / 8 Cars Owned
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-5 pt-3 pb-2 border-b border-white/8 overflow-x-auto">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === t.id
                    ? 'bg-[#FF6B1A] text-[#08090C]'
                    : 'text-white/65 hover:text-white hover:bg-white/6'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
                {t.badge ? (
                  <span className="ml-1 px-1.5 py-0.2 rounded bg-white text-[#08090C] font-mono-tech text-[10px] font-bold">
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 srx-scroll space-y-4">
          {tab === 'stats' && (
            <>
              <div className="bg-white/[0.03] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex-1">
                  <label className="text-[11px] text-white/50 block mb-1.5">Driver Callsign</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={20}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={handleSaveName}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveName();
                      }}
                      className="flex-1 bg-[#08090C] border border-white/14 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B1A]"
                    />
                    <button
                      onClick={handleSaveName}
                      className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-[#FF6B1A] hover:text-[#08090C] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="min-w-[170px]">
                  <div className="flex justify-between text-xs text-white/65 mb-1.5">
                    <span>Level {save.level}</span>
                    <span className="font-mono-tech">
                      {save.xp} / {xpNeeded} XP
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-[#FF6B1A] transition-all" style={{ width: `${xpPct}%` }} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Events Completed', value: String(save.stats.racesCompleted) },
                  { label: 'Street Race Wins', value: String(save.stats.totalWins) },
                  { label: 'Top Speed', value: `${save.stats.topSpeedKmh} km/h` },
                  { label: 'Distance Driven', value: `${(save.stats.totalDistanceM / 1000).toFixed(1)} km` },
                  { label: 'Lifetime Drift', value: save.stats.totalDriftScore.toLocaleString() },
                  { label: 'Vehicles Owned', value: `${save.ownedCars.length} / 8` },
                  { label: 'Garage Repairs', value: String(save.stats.totalRepairs) },
                  { label: 'Impacts Logged', value: String(save.stats.totalCrashes) },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white/[0.03] border border-white/10 rounded-xl p-3">
                    <div className="text-[11px] text-white/50">{stat.label}</div>
                    <div className="mt-1 font-mono-tech text-base font-bold text-white">{stat.value}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'challenges' && (
            <div className="space-y-2.5">
              <p className="text-xs text-white/50">
                Daily rotation ({save.dailyDate}) · Progress updates automatically after every run.
              </p>
              {save.dailyChallenges.map((ch) => {
                const done = ch.progress >= ch.target;
                const pct = Math.min(100, (ch.progress / Math.max(1, ch.target)) * 100);
                return (
                  <div
                    key={ch.id}
                    className="bg-white/[0.03] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{ch.title}</span>
                        <span className="font-mono-tech text-xs text-[#FF6B1A]">+{formatMoney(ch.rewardCash)}</span>
                      </div>
                      <p className="text-xs text-white/55 mt-0.5">{ch.description}</p>
                      <div className="mt-2 flex items-center gap-2.5">
                        <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full transition-all ${done ? 'bg-emerald-400' : 'bg-[#FF6B1A]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono-tech text-[11px] text-white/60 whitespace-nowrap">
                          {Math.min(ch.target, Math.round(ch.progress)).toLocaleString()} / {ch.target.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <button
                      disabled={!done || ch.claimed}
                      onClick={() => onClaimChallenge(ch.id)}
                      className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                        ch.claimed
                          ? 'bg-white/8 text-white/45 flex items-center gap-1 cursor-default'
                          : done
                            ? 'bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] cursor-pointer'
                            : 'bg-white/6 text-white/35 cursor-not-allowed'
                      }`}
                    >
                      {ch.claimed ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Claimed
                        </>
                      ) : done ? (
                        'Claim Reward'
                      ) : (
                        'In Progress'
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = save.achievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`border rounded-xl p-3.5 flex items-start gap-3 ${
                      unlocked ? 'bg-[#FF6B1A]/10 border-[#FF6B1A]/35' : 'bg-white/[0.02] border-white/10 opacity-75'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        unlocked ? 'bg-[#FF6B1A] text-[#08090C]' : 'bg-white/8 text-white/40'
                      }`}
                    >
                      <Medal className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white truncate">{ach.title}</span>
                        <span className="font-mono-tech text-[11px] text-[#FF6B1A] shrink-0">
                          {unlocked ? 'Unlocked' : `+${formatMoney(ach.rewardCash)}`}
                        </span>
                      </div>
                      <p className="text-xs text-white/55 mt-0.5">{ach.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'rankings' && (
            <div className="space-y-3">
              <p className="text-xs text-white/50">
                Local circuit benchmarks and personal best runs stored on this device.
              </p>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['time_trial', 'drift_challenge', 'highway_racing'] as GameModeId[]).map((mid) => {
                  const def = GAME_MODES.find((m) => m.id === mid);
                  return (
                    <button
                      key={mid}
                      onClick={() => setRankMode(mid)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        rankMode === mid
                          ? 'border-[#FF6B1A] bg-[#FF6B1A]/15 text-white'
                          : 'border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {def?.title ?? mid}
                    </button>
                  );
                })}
              </div>

              <div className="divide-y divide-white/8 border border-white/10 rounded-xl overflow-hidden">
                {filteredRankings.length === 0 ? (
                  <div className="p-6 text-center text-xs text-white/50">
                    No records yet for this mode. Complete a run to set your mark.
                  </div>
                ) : (
                  filteredRankings.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
                        entry.isPlayer ? 'bg-[#FF6B1A]/12' : 'bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 font-mono-tech font-bold ${
                            idx === 0 ? 'text-[#FF6B1A]' : 'text-white/55'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {entry.name} {entry.isPlayer ? '(You)' : ''}
                          </div>
                          <div className="text-[11px] text-white/45 truncate">
                            {entry.carName} · {entry.date}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-tech font-bold text-white whitespace-nowrap">{entry.scoreLabel}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
