import { useState } from 'react';
import { ArrowLeft, Copy, Check, Send, Settings2, AlertTriangle } from 'lucide-react';
import {
  BottomHalfElimRule,
  ChatMessage,
  CPU_PERSONALITY_LIST,
  CPU_PERSONALITY_META,
  CpuPersonalityMode,
  DIFFICULTY_META,
  Difficulty,
  FallBehavior,
  GoalBehavior,
  HostSettings,
  MINIGAMES,
  MinigameId,
  PRESET_CHATS,
  PlayerInfo,
  RuleMode,
} from '../types/game';
import { MAX_HUMAN_PLAYERS, MAX_PLAYERS_HARD_LIMIT, validateHostCounts } from '../game/rules';

interface LobbyScreenProps {
  isSolo: boolean;
  roomCode: string;
  isHost: boolean;
  players: PlayerInfo[];
  hostSettings: HostSettings;
  countdownSec: number | null;
  pendingMinigameId: MinigameId | null;
  messages: ChatMessage[];
  onUpdateHostSettings: (next: HostSettings) => void;
  onStartCountdown: () => void;
  onCancelCountdown: () => void;
  onSendChat: (text: string) => void;
  onOpenSettings: () => void;
  onLeave: () => void;
}

export function LobbyScreen({
  isSolo,
  roomCode,
  isHost,
  players,
  hostSettings,
  countdownSec,
  pendingMinigameId,
  messages,
  onUpdateHostSettings,
  onStartCountdown,
  onCancelCountdown,
  onSendChat,
  onOpenSettings,
  onLeave,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [showHostPanel, setShowHostPanel] = useState(false);

  const humanCount = Math.max(1, players.filter((p) => !p.isCpu).length);
  const validation = validateHostCounts(humanCount, hostSettings.maxPlayers, hostSettings.cpuCount);

  const pendingGame = pendingMinigameId ? MINIGAMES.find((m) => m.id === pendingMinigameId) : null;

  const handleCopy = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatInput('');
  };

  const handleMaxPlayersChange = (rawValue: string) => {
    const num = rawValue === '' ? 0 : Math.floor(Number(rawValue));
    if (!Number.isFinite(num)) return;
    onUpdateHostSettings({
      ...hostSettings,
      maxPlayers: Math.max(0, Math.min(MAX_PLAYERS_HARD_LIMIT, num)),
    });
  };

  const handleCpuCountChange = (rawValue: string) => {
    const num = rawValue === '' ? 0 : Math.floor(Number(rawValue));
    if (!Number.isFinite(num)) return;
    onUpdateHostSettings({
      ...hostSettings,
      cpuCount: Math.max(0, Math.min(MAX_PLAYERS_HARD_LIMIT - 1, num)),
    });
  };

  const handleAutoAdjust = () => {
    const nextMax = Math.max(humanCount, Math.min(MAX_PLAYERS_HARD_LIMIT, hostSettings.maxPlayers));
    const nextCpu = Math.max(0, Math.min(hostSettings.cpuCount, nextMax - humanCount));
    onUpdateHostSettings({
      ...hostSettings,
      maxPlayers: nextMax,
      cpuCount: nextCpu,
    });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 rounded-2xl border-2 border-white/80 bg-slate-900/80 px-4 py-2 text-sm font-bold text-white shadow-lg transition-colors hover:bg-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            戻る
          </button>

          {/* Show 6-digit Room Code ONLY in online mode (hidden in solo mode) */}
          {!isSolo && roomCode && (
            <div className="flex items-center gap-2 rounded-2xl border-2 border-white/90 bg-white/95 px-4 py-2 shadow-lg">
              <span className="text-xs font-bold text-slate-500">ルームコード</span>
              <span className="font-mono-num text-lg font-extrabold tracking-widest text-slate-900">
                {roomCode}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="ルームコードをコピー"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          )}

          {isSolo && (
            <div className="rounded-2xl border-2 border-white/80 bg-white/92 px-4 py-2 text-sm font-extrabold text-slate-800 shadow-lg">
              一人で遊ぶ（CPU戦）
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {isHost && (
            <button
              type="button"
              onClick={() => setShowHostPanel((v) => !v)}
              className={`flex items-center gap-1.5 rounded-2xl border-2 border-white/90 px-4 py-2 text-sm font-extrabold shadow-lg transition-colors ${
                !validation.valid
                  ? 'bg-red-500 text-white hover:bg-red-400'
                  : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
              }`}
            >
              <Settings2 className="h-4 w-4" />
              ルール設定
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-2xl border-2 border-white/80 bg-white/92 px-4 py-2 text-sm font-bold text-slate-800 shadow-lg transition-colors hover:bg-white"
          >
            見た目・音
          </button>
        </div>
      </div>

      {/* Center 10s Countdown Overlay */}
      {countdownSec !== null && (
        <div className="pointer-events-none flex flex-col items-center justify-center gap-2">
          <div className="rounded-3xl border-4 border-white bg-red-500/95 px-10 py-5 text-center text-white shadow-2xl animate-cr-pop">
            <div className="text-xs font-extrabold tracking-widest text-yellow-200">
              まもなく開始
            </div>
            <div className="font-mono-num text-6xl font-black leading-none mt-1">
              {Math.max(0, Math.ceil(countdownSec))}
            </div>
            {pendingGame && (
              <div className="mt-2 text-sm font-bold text-white/95">
                {pendingGame.name}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Host Settings Drawer (flexible numeric + slider inputs with validation) */}
      {isHost && showHostPanel && (
        <div className="pointer-events-auto fixed right-5 top-18 z-30 w-[330px] max-h-[70vh] overflow-y-auto rounded-3xl border-2 border-white bg-white/95 p-4 text-slate-900 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-extrabold text-slate-900">ホスト設定</div>
            <span className="font-mono-num text-[11px] font-bold text-slate-500">
              合計 {validation.totalCount} / {hostSettings.maxPlayers}人
            </span>
          </div>

          {/* Max Players (free numeric input + slider) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <label htmlFor="host-max-players">合計上限（最大 {MAX_PLAYERS_HARD_LIMIT}人）</label>
              <div className="flex items-center gap-1">
                <input
                  id="host-max-players"
                  type="number"
                  min={humanCount}
                  max={MAX_PLAYERS_HARD_LIMIT}
                  value={hostSettings.maxPlayers}
                  onChange={(e) => handleMaxPlayersChange(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-right font-mono-num text-xs font-extrabold"
                />
                <span className="text-slate-500">人</span>
              </div>
            </div>
            <input
              type="range"
              aria-label="人数制限スライダー"
              min={humanCount}
              max={MAX_PLAYERS_HARD_LIMIT}
              step={1}
              value={Math.max(humanCount, Math.min(MAX_PLAYERS_HARD_LIMIT, hostSettings.maxPlayers))}
              onChange={(e) => handleMaxPlayersChange(e.target.value)}
              className="cr-slider w-full"
            />
          </div>

          {/* CPU Count (free numeric input + slider) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <label htmlFor="host-cpu-count">CPUの人数</label>
              <div className="flex items-center gap-1">
                <input
                  id="host-cpu-count"
                  type="number"
                  min={0}
                  max={MAX_PLAYERS_HARD_LIMIT - 1}
                  value={hostSettings.cpuCount}
                  onChange={(e) => handleCpuCountChange(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-right font-mono-num text-xs font-extrabold"
                />
                <span className="text-slate-500">体</span>
              </div>
            </div>
            <input
              type="range"
              aria-label="CPU人数スライダー"
              min={0}
              max={MAX_PLAYERS_HARD_LIMIT - humanCount}
              step={1}
              value={Math.max(0, Math.min(MAX_PLAYERS_HARD_LIMIT - humanCount, hostSettings.cpuCount))}
              onChange={(e) => handleCpuCountChange(e.target.value)}
              className="cr-slider w-full"
            />
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
              <span>人間 {humanCount}/{MAX_HUMAN_PLAYERS}人 ＋ CPU {hostSettings.cpuCount}体</span>
              {validation.totalCount >= 21 ? (
                <span className="text-amber-600">大人数コース拡張！</span>
              ) : (
                <span className="text-sky-600">標準・コンパクト</span>
              )}
            </div>
          </div>

          {/* Validation Warning */}
          {!validation.valid && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 space-y-2">
              <div className="flex items-start gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{validation.error}</span>
              </div>
              <button
                type="button"
                onClick={handleAutoAdjust}
                className="w-full rounded-lg bg-red-600 py-1.5 text-[11px] font-extrabold text-white hover:bg-red-500"
              >
                自動で調整する
              </button>
            </div>
          )}

          <label className="flex items-center justify-between text-xs font-bold">
            <span>ルール</span>
            <select
              value={hostSettings.ruleMode}
              onChange={(e) => onUpdateHostSettings({ ...hostSettings, ruleMode: e.target.value as RuleMode })}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
            >
              <option value="standard">おまかせ（全20種）</option>
              <option value="race_only">レース系のみ</option>
              <option value="survival_only">サバイバル系のみ</option>
            </select>
          </label>

          <label className="flex items-center justify-between text-xs font-bold">
            <span>ラウンド数</span>
            <select
              value={hostSettings.totalRounds}
              onChange={(e) => onUpdateHostSettings({ ...hostSettings, totalRounds: Number(e.target.value) })}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
            >
              {[1, 2, 3, 5, 7, 10, 15, 20].map((n) => (
                <option key={n} value={n}>{n}ラウンド</option>
              ))}
            </select>
          </label>

          <label className="flex items-center justify-between text-xs font-bold">
            <span>CPU難易度</span>
            <select
              aria-label="CPU難易度"
              value={hostSettings.cpuDifficulty}
              onChange={(e) => onUpdateHostSettings({ ...hostSettings, cpuDifficulty: e.target.value as Difficulty })}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
            >
              <option value="easy">やさしい</option>
              <option value="normal">ふつう</option>
              <option value="hard">むずかしい</option>
              <option value="oni">おに</option>
            </select>
          </label>

          <div className="space-y-1">
            <label className="flex items-center justify-between text-xs font-bold">
              <span className={validation.totalCount < 15 ? 'text-slate-400' : ''}>下位半分脱落ルール</span>
              <select
                aria-label="下位半分脱落ルール"
                disabled={validation.totalCount < 15}
                value={validation.totalCount < 15 ? 'off' : (hostSettings.bottomHalfElimRule ?? 'off')}
                onChange={(e) =>
                  onUpdateHostSettings({
                    ...hostSettings,
                    bottomHalfElimRule: e.target.value as BottomHalfElimRule,
                  })
                }
                className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
                <option value="off">なし（全員継続）</option>
                <option value="2">下位2回で脱落</option>
                <option value="3">下位3回で脱落</option>
              </select>
            </label>
            {validation.totalCount < 15 && (
              <div className="text-[10px] font-bold text-slate-400 text-right">
                15人以上で選択可能
              </div>
            )}
          </div>

          <label className="flex items-center justify-between text-xs font-bold">
            <span>CPUの性格</span>
            <select
              aria-label="CPUの性格"
              value={hostSettings.cpuPersonalityMode ?? 'balanced'}
              onChange={(e) =>
                onUpdateHostSettings({
                  ...hostSettings,
                  cpuPersonalityMode: e.target.value as CpuPersonalityMode,
                })
              }
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
            >
              <option value="balanced">バランス配布</option>
              <option value="random">ランダム</option>
              {CPU_PERSONALITY_LIST.map((p) => (
                <option key={p} value={p}>
                  全員 {CPU_PERSONALITY_META[p].label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center justify-between text-xs font-bold">
            <span>落下後の復帰</span>
            <select
              value={hostSettings.fallBehavior}
              onChange={(e) => onUpdateHostSettings({ ...hostSettings, fallBehavior: e.target.value as FallBehavior })}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
            >
              <option value="checkpoint">チェックポイント</option>
              <option value="start">スタート地点</option>
            </select>
          </label>

          <label className="flex items-center justify-between text-xs font-bold">
            <span>ゴール後の挙動</span>
            <select
              value={hostSettings.goalBehavior}
              onChange={(e) => onUpdateHostSettings({ ...hostSettings, goalBehavior: e.target.value as GoalBehavior })}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
            >
              <option value="spectate">観戦カメラ</option>
              <option value="free_roam">自由移動</option>
            </select>
          </label>

          {!isSolo && (
            <label className="flex items-center justify-between text-xs font-bold">
              <span>状態送信レート (P2P)</span>
              <select
                value={hostSettings.syncRateHz}
                onChange={(e) => onUpdateHostSettings({ ...hostSettings, syncRateHz: Number(e.target.value) })}
                className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
              >
                <option value={10}>軽量 (10Hz)</option>
                <option value={15}>標準 (15Hz)</option>
                <option value={20}>滑らか (20Hz)</option>
              </select>
            </label>
          )}

          <label className="flex items-center justify-between text-xs font-bold cursor-pointer pt-1">
            <span>フリーチャットを許可</span>
            <input
              type="checkbox"
              checked={hostSettings.allowFreeChat}
              onChange={(e) => onUpdateHostSettings({ ...hostSettings, allowFreeChat: e.target.checked })}
              className="h-4 w-4 accent-red-500"
            />
          </label>
        </div>
      )}

      {/* Bottom Area: Chat (left) + Roster & Start Button (right) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3">
        {/* Compact Chat Box (Human players only; CPUs never chat) */}
        {!isSolo ? (
          <div className="pointer-events-auto flex w-full sm:w-[340px] flex-col rounded-2xl border-2 border-white/80 bg-slate-900/80 p-3 text-white shadow-xl">
            <div className="max-h-24 overflow-y-auto space-y-1 text-xs mb-2 pr-1">
              {messages.length === 0 ? (
                <div className="text-white/55">定型文またはチャットであいさつしよう</div>
              ) : (
                messages.slice(-8).map((m) => (
                  <div key={m.id} className="leading-snug">
                    {m.isSystem ? (
                      <span className="text-amber-300 font-bold">{m.text}</span>
                    ) : (
                      <>
                        <span className="font-extrabold mr-1.5" style={{ color: m.senderColor }}>
                          {m.senderName}:
                        </span>
                        <span>{m.text}</span>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
            <div className="flex flex-wrap gap-1 mb-2">
              {PRESET_CHATS.slice(0, 4).map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => onSendChat(phrase)}
                  className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-bold hover:bg-white/25"
                >
                  {phrase}
                </button>
              ))}
            </div>
            {hostSettings.allowFreeChat && (
              <form onSubmit={handleSubmitChat} className="flex gap-1.5">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={60}
                  placeholder="メッセージ..."
                  className="flex-1 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="チャット送信"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-500 text-white hover:bg-red-400"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="pointer-events-auto hidden sm:flex flex-col rounded-2xl border-2 border-white/80 bg-slate-900/75 px-4 py-2.5 text-xs text-white/90 shadow-lg">
            <span className="font-bold">出席人数: {players.length} / {hostSettings.maxPlayers}</span>
            <span className="text-white/70 mt-0.5">
              {hostSettings.totalRounds}ラウンド · CPU {hostSettings.cpuCount}体（{DIFFICULTY_META[hostSettings.cpuDifficulty].label}）
            </span>
          </div>
        )}

        {/* Right: Attendance summary + Start CTA */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 self-end">
          {isHost && !validation.valid && (
            <div className="rounded-xl bg-red-600/95 px-3 py-1 text-[11px] font-bold text-white shadow">
              {validation.error}
            </div>
          )}
          <div className="flex items-center gap-3">
            <div className="hidden md:flex flex-col items-end rounded-2xl border-2 border-white/80 bg-slate-900/75 px-4 py-2 text-xs text-white shadow-lg">
              <span className="font-extrabold tabular-nums">参加者 {players.length} / {hostSettings.maxPlayers}</span>
              <span className="text-white/75">{players.slice(0, 4).map((p) => p.name).join(' · ')}{players.length > 4 ? ' …' : ''}</span>
            </div>

            {isHost ? (
              countdownSec === null ? (
                <button
                  type="button"
                  data-start="true"
                  disabled={!validation.valid}
                  onClick={onStartCountdown}
                  className="rounded-2xl border-3 border-white bg-red-500 px-8 py-3.5 text-base font-black text-white shadow-xl transition-transform hover:scale-105 hover:bg-red-400 active:scale-95 disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed"
                >
                  ゲーム開始
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onCancelCountdown}
                  className="rounded-2xl border-2 border-white bg-slate-800 px-6 py-3 text-sm font-bold text-white shadow-xl hover:bg-slate-700"
                >
                  カウント中止
                </button>
              )
            ) : (
              <div className="rounded-2xl border-2 border-white/80 bg-slate-900/80 px-5 py-3 text-sm font-bold text-white shadow-lg">
                ホストの開始待ち…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
