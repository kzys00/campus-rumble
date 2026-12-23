import { useState } from 'react';
import { Eye, MessageCircle, Pause, Send, Smile, Volume2, VolumeX } from 'lucide-react';
import {
  ChatMessage,
  CPU_PERSONALITY_META,
  EMOTE_CATALOG,
  EmoteId,
  HudSnapshot,
  PRESET_CHATS,
  RoundResultEntry,
} from '../types/game';

interface GameHudProps {
  hud: HudSnapshot;
  isSolo: boolean;
  allowFreeChat: boolean;
  muted: boolean;
  emoteSlots: [EmoteId, EmoteId, EmoteId, EmoteId];
  messages: ChatMessage[];
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleNames: () => void;
  onTriggerEmote: (emoteId: EmoteId) => void;
  onSendChat: (text: string) => void;
  onCycleSpectate: () => void;
}

export function GameHud({
  hud,
  isSolo,
  allowFreeChat,
  muted,
  emoteSlots,
  messages,
  onTogglePause,
  onToggleMute,
  onToggleNames,
  onTriggerEmote,
  onSendChat,
  onCycleSpectate,
}: GameHudProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const t = chatInput.trim();
    if (!t) return;
    onSendChat(t);
    setChatInput('');
  };

  const timeInt = Math.max(0, Math.ceil(hud.timeRemaining));
  const isUrgent = timeInt <= 10;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Projected Nameplates & Emote Bubbles */}
      {hud.namePlates.map((np) => {
        if (!np.visible) return null;
        if (!hud.showNames && !np.emoteText && !np.isSelf) return null;
        return (
          <div
            key={np.id}
            style={{
              transform: `translate3d(${np.sx}px, ${np.sy}px, 0) translate(-50%, -100%)`,
            }}
            className="pointer-events-none absolute left-0 top-0 flex flex-col items-center gap-0.5"
          >
            {np.emoteText && (
              <div className="rounded-xl border-2 border-slate-900 bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-900 shadow-md whitespace-nowrap">
                {np.emoteText}
              </div>
            )}
            {(hud.showNames || np.hasTail) && (
              <div className="flex items-center gap-1 whitespace-nowrap rounded-md bg-slate-900/72 px-1.5 py-0.5 text-[11px] font-bold text-white">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: np.color }}
                />
                <span>{np.name}</span>
                {np.hasTail && <span className="text-amber-300">しっぽ</span>}
              </div>
            )}
          </div>
        );
      })}

      {/* TOP CENTER: Remaining Time + Round/Map */}
      <div className="absolute left-1/2 top-3 -translate-x-1/2 flex flex-col items-center gap-1">
        <div
          className={`flex items-baseline gap-2.5 rounded-2xl border-2 border-white/90 px-5 py-1.5 shadow-lg ${
            isUrgent ? 'bg-red-600/95 text-white' : 'bg-slate-900/82 text-white'
          }`}
        >
          <span className="text-[11px] font-bold opacity-85">のこり</span>
          <span className="font-mono-num text-3xl font-black leading-none tracking-tight">
            {timeInt}
          </span>
          <span className="text-xs font-bold opacity-85">秒</span>
        </div>
        <div className="text-xs font-extrabold text-white hud-text-shadow whitespace-nowrap">
          Round {hud.roundNumber}/{hud.totalRounds} · {hud.minigameName}
        </div>
        {hud.safeColorLabel && hud.safeColorHex && (
          <div className="mt-1 flex items-center gap-2 rounded-xl border-2 border-white bg-slate-900/88 px-3.5 py-1 text-sm font-black text-white shadow-lg">
            <span
              className="flex h-5 w-5 items-center justify-center rounded-sm border border-white text-xs font-black leading-none text-white"
              style={{ backgroundColor: hud.safeColorHex }}
            >
              {hud.safeColorMark ?? ''}
            </span>
            <span>セーフ: {hud.safeColorLabel}</span>
            {hud.safeColorCountdown !== undefined && (
              <span className="font-mono-num text-amber-300">
                {hud.safeColorCountdown.toFixed(1)}s
              </span>
            )}
          </div>
        )}
        {hud.promptLabel && (
          <div className="mt-1 flex items-center gap-2 rounded-xl border-2 border-white bg-slate-900/88 px-3.5 py-1 text-sm font-black text-white shadow-lg">
            <span className="text-base leading-none">{hud.promptMark ?? ''}</span>
            <span>お題: {hud.promptLabel}</span>
          </div>
        )}
        {hud.musicActive !== undefined && (
          <div
            className={`mt-1 flex items-center gap-2 rounded-xl border-2 border-white px-3.5 py-1 text-sm font-black text-white shadow-lg ${
              hud.musicActive ? 'bg-sky-600/90' : 'bg-red-600/95'
            }`}
          >
            <span>{hud.musicActive ? '♪ 音楽中… まわろう！' : 'ストップ！イスへ！'}</span>
            {hud.chairsLeft !== undefined && (
              <span className="font-mono-num text-amber-200">残り{hud.chairsLeft}脚</span>
            )}
          </div>
        )}
      </div>

      {/* CENTER-TOP STAGE BANNER (Preview / All Finished Countdown) */}
      {hud.bannerText && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 ${
            hud.safeColorLabel || hud.promptLabel || hud.musicActive !== undefined ? 'top-36' : 'top-24'
          }`}
        >
          <div className="rounded-3xl border-4 border-white bg-slate-900/86 px-7 py-2.5 text-center text-2xl sm:text-3xl font-black tracking-wide text-amber-300 shadow-2xl whitespace-nowrap">
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* GIANT CENTERED 3-2-1-GO COUNTDOWN */}
      {hud.countdownLabel && (
        <div
          data-testid="countdown-overlay"
          className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center"
        >
          <div
            key={hud.countdownLabel}
            className={`animate-cr-pop rounded-full border-8 border-white px-12 py-6 font-mono-num text-7xl sm:text-8xl font-black tracking-tight shadow-2xl ${
              hud.countdownLabel === 'GO!'
                ? 'bg-emerald-500 text-white'
                : hud.countdownLabel === '1'
                  ? 'bg-red-500 text-white'
                  : 'bg-slate-900/90 text-amber-300'
            }`}
          >
            {hud.countdownLabel}
          </div>
        </div>
      )}

      {/* TOP RIGHT: Compact Utility Icon Buttons */}
      <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          aria-label="プレイヤー名表示切替"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleNames();
          }}
          className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/80 shadow-md transition-colors ${
            hud.showNames ? 'bg-slate-900/82 text-white' : 'bg-white/88 text-slate-700'
          }`}
        >
          <Eye className="h-4 w-4" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="ミュート切替"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/80 bg-slate-900/82 text-white shadow-md hover:bg-slate-900"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="ポーズメニュー"
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/80 bg-slate-900/82 text-white shadow-md hover:bg-slate-900"
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>

      {/* Spectate Banner */}
      {hud.isSpectating && (
        <div className="pointer-events-auto absolute bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-3 rounded-2xl border-2 border-white bg-slate-900/88 px-5 py-2 text-sm font-bold text-white shadow-xl">
          <span>
            {hud.myFinished ? 'ゴール！' : '脱落しました'} 観戦中: {hud.spectateTargetName ?? '-'}
          </span>
          <button
            type="button"
            onClick={onCycleSpectate}
            className="rounded-lg bg-amber-400 px-3 py-1 text-xs font-black text-slate-950 hover:bg-amber-300"
          >
            切替
          </button>
        </div>
      )}

      {/* BOTTOM LEFT: Alive Count & Finished Count (Required by spec) */}
      <div className="absolute bottom-4 left-4 flex items-center gap-3 rounded-2xl border-2 border-white/90 bg-slate-900/84 px-4 py-2 text-white shadow-xl">
        <div className="flex flex-col items-center leading-tight">
          <span className="text-[10px] font-bold text-white/70">生存</span>
          <span className="font-mono-num text-2xl font-black text-emerald-300">
            {hud.aliveCount}
          </span>
        </div>
        <div className="h-7 w-px bg-white/25" />
        <div className="flex flex-col items-center leading-tight">
          <span className="text-[10px] font-bold text-white/70">ゴール</span>
          <span className="font-mono-num text-2xl font-black text-amber-300">
            {hud.finishedCount}
          </span>
        </div>
        {hud.minigameId === 'tail_tag' && (
          <>
            <div className="h-7 w-px bg-white/25" />
            <div className="flex flex-col items-center leading-tight">
              <span className="text-[10px] font-bold text-white/70">しっぽ</span>
              <span className="font-mono-num text-lg font-black text-orange-300">
                {hud.myHasTail ? '保持中!' : `${hud.myTailTime.toFixed(0)}s`}
              </span>
            </div>
          </>
        )}
        {(hud.minigameId === 'area_tug' ||
          hud.minigameId === 'hoop_jump' ||
          hud.minigameId === 'tamaire_dash') && (
          <>
            <div className="h-7 w-px bg-white/25" />
            <div className="flex flex-col items-center leading-tight">
              <span className="text-[10px] font-bold text-white/70">スコア</span>
              <span className="font-mono-num text-2xl font-black text-sky-300">
                {Math.floor(hud.myMiniScore ?? 0)}
              </span>
            </div>
          </>
        )}
        {hud.carryingBall && (
          <>
            <div className="h-7 w-px bg-white/25" />
            <span className="rounded-lg bg-amber-400 px-2 py-1 text-xs font-black text-slate-950">
              玉をカゴへ！
            </span>
          </>
        )}
      </div>

      {/* BOTTOM RIGHT: Emote & Chat toggle (desktop corner) */}
      <div className="pointer-events-auto absolute bottom-4 right-4 hidden sm:flex flex-col items-end gap-2">
        {emoteOpen && (
          <div className="flex gap-1.5 rounded-2xl border-2 border-white bg-slate-900/90 p-2 shadow-xl">
            {emoteSlots.map((slotId, i) => {
              const def = EMOTE_CATALOG.find((e) => e.id === slotId);
              return (
                <button
                  key={`${slotId}-${i}`}
                  type="button"
                  onClick={() => {
                    onTriggerEmote(slotId);
                    setEmoteOpen(false);
                  }}
                  className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 whitespace-nowrap"
                >
                  [{i + 1}] {def?.label ?? slotId}
                </button>
              );
            })}
          </div>
        )}

        {chatOpen && !isSolo && (
          <div className="w-[290px] rounded-2xl border-2 border-white bg-slate-900/90 p-2.5 text-white shadow-xl">
            <div className="max-h-24 overflow-y-auto space-y-1 text-xs mb-2">
              {messages.slice(-6).map((m) => (
                <div key={m.id}>
                  <span className="font-bold mr-1" style={{ color: m.senderColor }}>{m.senderName}:</span>
                  <span>{m.text}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 mb-1.5">
              {PRESET_CHATS.slice(0, 3).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onSendChat(p)}
                  className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-bold hover:bg-white/25"
                >
                  {p}
                </button>
              ))}
            </div>
            {allowFreeChat && (
              <form onSubmit={handleSend} className="flex gap-1">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={50}
                  placeholder="チャット..."
                  className="flex-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-900 focus:outline-none"
                />
                <button type="submit" aria-label="送信" className="rounded-lg bg-red-500 px-2.5 py-1 text-white">
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="エモート"
            onClick={(e) => {
              e.currentTarget.blur();
              setEmoteOpen((v) => !v);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/80 bg-slate-900/82 text-white shadow-md hover:bg-slate-900"
          >
            <Smile className="h-4 w-4" />
          </button>
          {!isSolo && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="チャット"
              onClick={(e) => {
                e.currentTarget.blur();
                setChatOpen((v) => !v);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/80 bg-slate-900/82 text-white shadow-md hover:bg-slate-900"
            >
              <MessageCircle className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Subtle flat control hint on desktop bottom-center */}
      <div className="hidden md:block absolute bottom-2 left-1/2 -translate-x-1/2 text-[11px] font-bold text-white/90 hud-text-shadow whitespace-nowrap">
        WASD 移動 · Space ジャンプ · Shift ダイブ · Ctrl 掴む · Tab 名前 · 1-4 エモート · Esc ポーズ
      </div>
    </div>
  );
}

interface PauseModalProps {
  onResume: () => void;
  onOpenSettings: () => void;
  onLeave: () => void;
}

export function PauseModal({ onResume, onOpenSettings, onLeave }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ポーズ"
    >
      <div className="w-full max-w-sm rounded-3xl border-2 border-white bg-white p-6 text-slate-900 shadow-2xl animate-cr-pop">
        <h2 className="text-center text-2xl font-black tracking-tight">ポーズ</h2>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full rounded-2xl bg-red-500 py-3 text-base font-extrabold text-white shadow-md hover:bg-red-400"
          >
            ゲームに戻る
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
          >
            設定
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="w-full rounded-2xl border-2 border-slate-200 bg-white py-3 text-base font-bold text-slate-600 hover:bg-slate-100"
          >
            タイトルに戻る
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultModalProps {
  isFinal: boolean;
  isLastRoundBeforePodium?: boolean;
  roundNumber: number;
  totalRounds: number;
  results: RoundResultEntry[];
  isHost: boolean;
  autoNextSec?: number | null;
  onNext: () => void;
  onReturnLobby: () => void;
}

export function ResultModal({
  isFinal,
  isLastRoundBeforePodium = false,
  roundNumber,
  totalRounds,
  results,
  isHost,
  autoNextSec = null,
  onNext,
  onReturnLobby,
}: ResultModalProps) {
  const ranked = isFinal
    ? [...results].sort((a, b) => b.totalScore - a.totalScore)
    : results;

  const wrapperClass = isFinal
    ? 'pointer-events-none fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center sm:justify-end sm:p-6'
    : 'fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-4';

  const cardClass = isFinal
    ? 'pointer-events-auto flex max-h-[50vh] sm:max-h-[82vh] w-full max-w-md sm:w-[360px] flex-col overflow-hidden rounded-3xl border-4 border-white bg-white/95 text-slate-900 shadow-2xl animate-cr-pop'
    : 'flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-4 border-white bg-white text-slate-900 shadow-2xl animate-cr-pop';

  return (
    <div
      className={wrapperClass}
      role="dialog"
      aria-modal="true"
      aria-label={isFinal ? '最終ランキング' : 'ラウンド結果'}
    >
      <div className={cardClass}>
        <div className={`px-6 py-4 text-center text-white ${isFinal ? 'bg-amber-500' : 'bg-sky-600'}`}>
          <div className="text-xs font-extrabold tracking-widest opacity-90">
            {isFinal ? '🏆 最終表彰台 · 全ラウンド終了！' : `ROUND ${roundNumber} / ${totalRounds} 結果`}
          </div>
          <h2 className="text-2xl font-black mt-0.5">
            {isFinal ? '最終ランキング' : isLastRoundBeforePodium ? '最終ラウンド結果' : 'ポイント獲得'}
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 divide-y divide-slate-100">
          {ranked.map((r, i) => {
            const place = isFinal ? i + 1 : r.rank;
            return (
              <div
                key={r.id}
                className={`flex items-center justify-between py-2.5 px-2 rounded-xl ${
                  place === 1 ? 'bg-amber-50' : r.isOutOfTournament ? 'bg-slate-50 opacity-75' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-num w-8 text-center text-lg font-black text-slate-700">
                    {place}位
                  </span>
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                    style={{ backgroundColor: r.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0 text-sm font-extrabold text-slate-900">
                      <span className="truncate">{r.name}</span>
                      {r.isCpu && (
                        <span className="shrink-0 text-[11px] font-bold text-slate-400">
                          CPU
                        </span>
                      )}
                      {r.isCpu && r.cpuPersonality && (
                        <span
                          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                          style={{ backgroundColor: CPU_PERSONALITY_META[r.cpuPersonality].color }}
                        >
                          {CPU_PERSONALITY_META[r.cpuPersonality].label}
                        </span>
                      )}
                      {r.eliminatedThisRound ? (
                        <span className="shrink-0 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          脱落！
                        </span>
                      ) : r.isOutOfTournament ? (
                        <span className="shrink-0 rounded-md bg-slate-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          脱落済
                        </span>
                      ) : (r.strikeCount ?? 0) > 0 && !isFinal ? (
                        <span className="shrink-0 rounded-md bg-orange-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          下位{r.strikeCount}回
                        </span>
                      ) : null}
                    </div>
                    {!isFinal && (
                      <div className="text-xs text-slate-500">{r.statusText}</div>
                    )}
                  </div>
                </div>
                <div className="flex items-baseline gap-3 shrink-0 font-mono-num">
                  {!isFinal && (
                    <span className="text-sm font-extrabold text-emerald-600">+{r.awarded}pt</span>
                  )}
                  <span className="w-16 text-right text-base font-black text-slate-900">
                    {r.totalScore}pt
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          {isFinal ? (
            <button
              type="button"
              data-start="true"
              onClick={onReturnLobby}
              className="rounded-2xl bg-red-500 px-8 py-3 text-base font-black text-white shadow-md hover:bg-red-400"
            >
              ロビーに戻る
            </button>
          ) : isHost ? (
            <button
              type="button"
              data-start="true"
              onClick={onNext}
              className="rounded-2xl bg-red-500 px-8 py-3 text-base font-black text-white shadow-md hover:bg-red-400"
            >
              {isLastRoundBeforePodium
                ? autoNextSec !== null
                  ? `表彰台・最終結果へ (${autoNextSec})`
                  : '表彰台・最終結果へ'
                : autoNextSec !== null
                  ? `次のラウンドへ (${autoNextSec})`
                  : '次のラウンドへ'}
            </button>
          ) : (
            <div className="text-sm font-bold text-slate-500">
              {autoNextSec !== null
                ? `あと${autoNextSec}秒で${isLastRoundBeforePodium ? '表彰台へ' : '次のステージへ'}進みます…`
                : `ホストが${isLastRoundBeforePodium ? '表彰台へ' : '次のラウンドへ'}進みます…`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
