/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Award, DoorOpen, Play, PlusCircle, Settings, ArrowLeft } from 'lucide-react';
import {
  ChatMessage,
  CPU_PERSONALITY_LIST,
  CpuPersonality,
  CpuStrategyHint,
  DEFAULT_HOST_SETTINGS,
  EMOTE_CATALOG,
  EmoteId,
  HostSettings,
  HudSnapshot,
  MINIGAMES,
  MinigameId,
  NetMessage,
  PlayerInfo,
  RoundResultEntry,
  ScreenState,
  SkyEnvironment,
  UserSettings,
} from './types/game';
import {
  applyBottomHalfElimination,
  buildCpuPlayers,
  detectTouchDevice,
  isValidRoomCode,
  loadUserSettings,
  MAX_HUMAN_PLAYERS,
  normalizeRoomCode,
  pickNextMinigame,
  saveUserSettings,
  validateHostCounts,
} from './game/rules';
import {
  AchievementDef,
  AchievementId,
  AchievementStoreState,
  getAchievementSummary,
  loadAchievementState,
  saveAchievementState,
  setAchievementProgress,
  unlockAchievement,
} from './game/achievements';
import {
  fetchDynamicSkyEnvironment,
  getFallbackSkyEnvironment,
} from './game/environment';
import { SoundEngine } from './game/audio';
import { AchievementLiveEvent, CampusRumbleEngine, LocalRoundStats } from './game/engine';
import { PeerRoomManager } from './game/net';
import { LogoEmblem } from './components/LogoEmblem';
import { SettingsModal } from './components/SettingsModal';
import { LobbyScreen } from './components/LobbyScreen';
import { GameHud, PauseModal, ResultModal } from './components/GameHud';
import { TouchControls } from './components/TouchControls';
import { AchievementsModal } from './components/AchievementsModal';
import { AchievementToast } from './components/AchievementToast';

const SEASON_LABELS: Record<SkyEnvironment['season'], string> = {
  spring: '春',
  summer: '夏',
  autumn: '秋',
  winter: '冬',
};

const WEATHER_LABELS: Record<SkyEnvironment['weather'], string> = {
  clear: '晴れ',
  clouds: 'くもり',
  rain: '雨',
  snow: '雪',
  mist: '霧',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CampusRumbleEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const netRef = useRef<PeerRoomManager | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const lastMinigameRef = useRef<MinigameId | null>(null);
  const usedMinigamesRef = useRef<Set<MinigameId>>(new Set());
  const initialTotalPlayersRef = useRef<number>(8);

  const [isTouch] = useState<boolean>(() => detectTouchDevice());
  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());
  const [hostSettings, setHostSettings] = useState<HostSettings>(() => ({ ...DEFAULT_HOST_SETTINGS }));
  const [skyEnv, setSkyEnv] = useState<SkyEnvironment>(() => getFallbackSkyEnvironment());

  const [screen, setScreen] = useState<ScreenState>('press_any_key');
  const [showSettings, setShowSettings] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [paused, setPaused] = useState(false);

  const [achievements, setAchievements] = useState<AchievementStoreState>(() => loadAchievementState());
  const [toastQueue, setToastQueue] = useState<AchievementDef[]>([]);
  const achStateRef = useRef<AchievementStoreState>(achievements);
  achStateRef.current = achievements;
  const initialAppearanceKeyRef = useRef<string>(
    `${settings.appearance.headAccessory}|${settings.appearance.bodyType}|${settings.appearance.color}`
  );
  const appearanceChangedRef = useRef(false);
  const matchDivesRef = useRef(0);
  const matchEmotesRef = useRef(0);
  const round1RankRef = useRef<number | null>(null);
  const matchPlayerCountRef = useRef(0);

  const [isSolo, setIsSolo] = useState(true);
  const [isHost, setIsHost] = useState(true);
  const [roomCode, setRoomCode] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [netError, setNetError] = useState<string | null>(null);
  const [netBusy, setNetBusy] = useState(false);

  const [localId, setLocalId] = useState('local-host');
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [pendingMinigameId, setPendingMinigameId] = useState<MinigameId | null>(null);
  const [roundNumber, setRoundNumber] = useState(1);
  const [roundResults, setRoundResults] = useState<RoundResultEntry[]>([]);
  const [isLastRoundBeforePodium, setIsLastRoundBeforePodium] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [autoNextSec, setAutoNextSec] = useState<number | null>(null);
  const handleNextRoundRef = useRef<() => void>(() => {});

  // Refs for latest state inside callbacks
  const stateRef = useRef({
    screen,
    paused,
    isSolo,
    isHost,
    localId,
    players,
    hostSettings,
    settings,
    roundNumber,
    pendingMinigameId,
    roomCode,
    roundResults,
    isLastRoundBeforePodium,
  });
  stateRef.current = {
    screen,
    paused,
    isSolo,
    isHost,
    localId,
    players,
    hostSettings,
    settings,
    roundNumber,
    pendingMinigameId,
    roomCode,
    roundResults,
    isLastRoundBeforePodium,
  };

  // Sync body dataset state for accessibility & automated verification
  useEffect(() => {
    if (screen === 'playing') {
      document.body.dataset.state = paused ? 'paused' : 'playing';
    } else if (screen === 'round_result' || screen === 'final_ranking') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'title';
    }
  }, [screen, paused]);

  // Persist settings and push to audio + engine
  useEffect(() => {
    saveUserSettings(settings);
    soundRef.current?.updateSettings(settings.audio);
    engineRef.current?.updateSettings({
      controls: settings.controls,
      perf: settings.performance,
      hostSettings,
    });

    const curKey = `${settings.appearance.headAccessory}|${settings.appearance.bodyType}|${settings.appearance.color}`;
    if (curKey !== initialAppearanceKeyRef.current) {
      appearanceChangedRef.current = true;
    }

    // Reflect local appearance changes immediately inside classroom lobby
    if (screen === 'lobby') {
      setPlayers((prev) => {
        const next = prev.map((p) =>
          p.id === localId
            ? { ...p, name: settings.nickname || 'プレイヤー', appearance: { ...settings.appearance } }
            : p
        );
        engineRef.current?.syncLobbyPlayers(next);
        if (!isSolo && isHost) {
          netRef.current?.sendRoomState(next, hostSettings, countdownSec);
        }
        return next;
      });
    }
  }, [settings, hostSettings]);

  // Drain achievement unlock toast queue smoothly
  useEffect(() => {
    if (toastQueue.length === 0) return;
    const t = window.setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 3800);
    return () => window.clearTimeout(t);
  }, [toastQueue]);

  // Low-frequency mid-round Gemini strategy refresh (every 18s, max 3 updates/round, silent local fallback)
  useEffect(() => {
    if (screen !== 'playing' || paused) return;
    const st = stateRef.current;
    const isAuth = st.isSolo || st.isHost;
    const hasCpu = st.players.some((p) => p.isCpu);
    if (!isAuth || !hasCpu || !navigator.onLine) return;

    let count = 0;
    let activeController: AbortController | null = null;
    const intervalId = window.setInterval(() => {
      if (count >= 3 || !navigator.onLine) return;
      const cur = stateRef.current;
      const mg = lastMinigameRef.current;
      if (!mg || !(cur.isSolo || cur.isHost)) return;
      count += 1;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);
      fetch('/api/cpu-strategy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          minigameId: mg,
          totalPlayers: cur.players.length,
          difficulty: cur.hostSettings.cpuDifficulty,
          roundNumber: cur.roundNumber,
          archetypes: CPU_PERSONALITY_LIST,
        }),
      })
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as { strategies?: Partial<Record<CpuPersonality, CpuStrategyHint>> };
        })
        .then((data) => {
          if (data?.strategies) {
            engineRef.current?.applyCpuStrategies(data.strategies);
          }
        })
        .catch(() => {
          // Graceful local preset fallback
        })
        .finally(() => {
          window.clearTimeout(timeoutId);
        });
    }, 18_000);

    return () => {
      window.clearInterval(intervalId);
      activeController?.abort();
    };
  }, [screen, paused, roundNumber]);

  const commitAchievements = (next: AchievementStoreState, newlyUnlocked: AchievementDef[]) => {
    if (next === achStateRef.current && newlyUnlocked.length === 0) return;
    achStateRef.current = next;
    saveAchievementState(next);
    setAchievements(next);
    if (newlyUnlocked.length > 0) {
      setToastQueue((prev) => [...prev, ...newlyUnlocked]);
    }
  };

  const applyAchUnlock = (id: AchievementId) => {
    const res = unlockAchievement(achStateRef.current, id);
    if (res.newlyUnlocked) commitAchievements(res.state, [res.newlyUnlocked]);
  };

  const applyAchProgress = (id: AchievementId, value: number) => {
    const res = setAchievementProgress(achStateRef.current, id, value);
    if (res.newlyUnlocked || res.state !== achStateRef.current) {
      commitAchievements(res.state, res.newlyUnlocked ? [res.newlyUnlocked] : []);
    }
  };

  const handleEngineAchievementEvent = (evt: AchievementLiveEvent) => {
    if (evt.type === 'dive') {
      matchDivesRef.current += 1;
      applyAchProgress('dive_royalty', matchDivesRef.current);
    } else if (evt.type === 'grab_action') {
      const nextCount = achStateRef.current.counters.grabsPerformed + 1;
      const base: AchievementStoreState = {
        ...achStateRef.current,
        counters: { ...achStateRef.current.counters, grabsPerformed: nextCount },
      };
      const res = setAchievementProgress(base, 'hold_master', nextCount);
      commitAchievements(res.state, res.newlyUnlocked ? [res.newlyUnlocked] : []);
    } else if (evt.type === 'chime_quick_start') {
      const nextCount = achStateRef.current.counters.chimeQuickStarts + 1;
      const base: AchievementStoreState = {
        ...achStateRef.current,
        counters: { ...achStateRef.current.counters, chimeQuickStarts: nextCount },
      };
      const res = setAchievementProgress(base, 'with_the_chime', nextCount);
      commitAchievements(res.state, res.newlyUnlocked ? [res.newlyUnlocked] : []);
    } else if (evt.type === 'tail_steal_round') {
      applyAchProgress('tail_thief', evt.count);
    } else if (evt.type === 'double_dutch_sec') {
      applyAchProgress('double_dutch_dancer', evt.seconds);
    } else if (evt.type === 'clutch_jump') {
      applyAchProgress('clutch_landing', evt.count);
    } else if (evt.type === 'light_step_sec') {
      applyAchProgress('light_step', evt.seconds);
    } else if (evt.type === 'color_fast_streak') {
      applyAchProgress('color_sense', evt.count);
    } else if (evt.type === 'color_close_save') {
      applyAchUnlock('chalkboard_check');
    }
  };

  // Fetch dynamic regional/weather sky gradient with instant local fallback
  useEffect(() => {
    let active = true;
    fetchDynamicSkyEnvironment().then((env) => {
      if (!active) return;
      setSkyEnv(env);
      engineRef.current?.applySkyEnvironment(env);
    });
    return () => {
      active = false;
    };
  }, []);

  const clearCountdownTimer = () => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  };

  const addSystemChat = (text: string) => {
    setMessages((prev) => [
      ...prev.slice(-40),
      {
        id: `sys-${Date.now()}-${Math.random()}`,
        senderId: 'system',
        senderName: 'システム',
        senderColor: '#fbbf24',
        text,
        isSystem: true,
        timestamp: Date.now(),
      },
    ]);
  };

  const rebuildPlayersWithCpus = (humanPlayers: PlayerInfo[], hs: HostSettings): PlayerInfo[] => {
    const humans = humanPlayers.filter((p) => !p.isCpu);
    const maxCpu = Math.max(0, Math.min(hs.cpuCount, hs.maxPlayers - humans.length));
    const existingIds = new Set(humans.map((h) => h.id));
    const maxOrder = humans.reduce((m, h) => Math.max(m, h.joinOrder), -1);
    const cpus = buildCpuPlayers(maxCpu, maxOrder + 1, existingIds, hs.cpuPersonalityMode ?? 'balanced');
    return [...humans, ...cpus];
  };

  const launchRound = (minigameId: MinigameId, roundNum: number, seed: number, roster: PlayerInfo[], hs: HostSettings, isAuth: boolean, myId: string) => {
    clearCountdownTimer();
    setCountdownSec(null);
    setPendingMinigameId(minigameId);
    lastMinigameRef.current = minigameId;
    usedMinigamesRef.current.add(minigameId);
    setRoundNumber(roundNum);
    setIsLastRoundBeforePodium(false);
    setPaused(false);
    setScreen('playing');

    engineRef.current?.startRound({
      minigameId,
      roundNumber: roundNum,
      totalRounds: hs.totalRounds,
      seed,
      players: roster,
      localPlayerId: myId,
      isAuthority: isAuth,
    });

    // Low-frequency non-blocking Gemini CPU strategy fetch (authority only, silent fallback to local presets)
    const hasCpu = roster.some((p) => p.isCpu);
    if (isAuth && hasCpu && navigator.onLine) {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);
      fetch('/api/cpu-strategy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          minigameId,
          totalPlayers: roster.length,
          difficulty: hs.cpuDifficulty,
          roundNumber: roundNum,
          archetypes: CPU_PERSONALITY_LIST,
        }),
      })
        .then(async (res) => {
          if (!res.ok) return null;
          return (await res.json()) as { strategies?: Partial<Record<CpuPersonality, CpuStrategyHint>> };
        })
        .then((data) => {
          if (data?.strategies) {
            engineRef.current?.applyCpuStrategies(data.strategies);
          }
        })
        .catch(() => {
          // Graceful local personality preset fallback
        })
        .finally(() => {
          window.clearTimeout(timeoutId);
        });
    }
  };

  const evaluateRoundAchievements = (
    results: RoundResultEntry[],
    stats: LocalRoundStats | undefined,
    isFinal: boolean
  ) => {
    const st = stateRef.current;
    const myEntry = results.find((r) => r.id === st.localId);
    let next = achStateRef.current;
    const newly: AchievementDef[] = [];

    const unlock = (id: AchievementId) => {
      const r = unlockAchievement(next, id);
      next = r.state;
      if (r.newlyUnlocked) newly.push(r.newlyUnlocked);
    };
    const progress = (id: AchievementId, val: number) => {
      const r = setAchievementProgress(next, id, val);
      next = r.state;
      if (r.newlyUnlocked) newly.push(r.newlyUnlocked);
    };

    if (st.roundNumber === 1 && myEntry) {
      round1RankRef.current = myEntry.rank;
    }

    // Track 100pt progress
    if (myEntry) {
      progress('point_hunter', myEntry.totalScore);
      // #30 Indomitable spirit
      if (stats && stats.fallsAndBigKnockbacks >= 3 && (myEntry.rank <= 5 || myEntry.awarded >= 20)) {
        unlock('indomitable_spirit');
      }
    }

    // Minigame-specific achievements
    if (stats && myEntry) {
      if (stats.minigameId === 'giant_ball' && stats.finished) {
        if (stats.giantBallHits === 0) unlock('giant_ball_master');
        if (myEntry.rank === 1) unlock('slope_sprinter');
      } else if (stats.minigameId === 'spinner_corridor' && stats.finished) {
        if (stats.spinnerOrFanHits === 0) unlock('no_hit_corridor');
        if (myEntry.rank === 1) unlock('corridor_wind');
      } else if (stats.minigameId === 'door_dash' && stats.finished) {
        if (stats.fakeDoorHits === 0) unlock('door_sniper');
        if (stats.fakeDoorHits >= 3) progress('door_rammer', stats.fakeDoorHits);
      } else if (stats.minigameId === 'jump_rope') {
        if (stats.jumpRopeMaxCleanTime >= 30 || stats.jumpRopeBarClears >= 20) {
          progress('double_dutch_dancer', Math.max(stats.jumpRopeMaxCleanTime, 30));
        }
        if (stats.jumpRopeCloseJumps > 0) progress('clutch_landing', stats.jumpRopeCloseJumps);
      } else if (stats.minigameId === 'vanishing_floor') {
        if (!stats.eliminated) unlock('floor_craftsman');
        if (stats.vanishingLightStepBest > 0) progress('light_step', stats.vanishingLightStepBest);
      } else if (stats.minigameId === 'color_floor') {
        if (stats.colorFloorFastStreakBest > 0) progress('color_sense', stats.colorFloorFastStreakBest);
        if (stats.colorFloorCloseSave) unlock('chalkboard_check');
      } else if (stats.minigameId === 'tail_tag') {
        if (stats.tailSteals > 0) progress('tail_thief', stats.tailSteals);
        if (stats.tailEscapeWin) unlock('escape_artist');
      }
    }

    // Match completion achievements
    if (isFinal) {
      const finalRanked = [...results].sort((a, b) => b.totalScore - a.totalScore);
      const myFinalRank = finalRanked.findIndex((r) => r.id === st.localId) + 1;

      unlock('perfect_attendance');
      if (myFinalRank === 1) {
        unlock('top_of_class');
        if (st.isSolo) unlock('solo_training');
      }
      if (round1RankRef.current !== null && round1RankRef.current >= 6 && myFinalRank > 0 && myFinalRank <= 3) {
        unlock('comeback_homerun');
      }
      if (appearanceChangedRef.current) unlock('fashion_leader');
      if (st.isHost && !st.isSolo) unlock('class_president');
      if (matchPlayerCountRef.current >= 20 || st.players.length >= 20) unlock('big_rumble');

      const completed = next.counters.matchesCompleted + 1;
      next = { ...next, counters: { ...next.counters, matchesCompleted: completed } };
      progress('regular_face', completed);
      progress('campus_star', completed);
    }

    commitAchievements(next, newly);
  };

  const handleRoundFinishedByEngine = (results: RoundResultEntry[], stats?: LocalRoundStats) => {
    const st = stateRef.current;
    const basePlayers = st.players.map((p) => {
      const r = results.find((e) => e.id === p.id);
      if (!r) return p;
      return {
        ...p,
        score: r.totalScore,
        roundScore: r.awarded,
        lastRank: r.rank,
      };
    });
    const resultsWithLook = results.map((r) => {
      const p = basePlayers.find((pl) => pl.id === r.id);
      return p && !r.appearance ? { ...r, appearance: p.appearance } : r;
    });
    const elim = applyBottomHalfElimination({
      rule: st.hostSettings.bottomHalfElimRule,
      initialTotalPlayers: initialTotalPlayersRef.current,
      players: basePlayers,
      results: resultsWithLook,
    });

    setPlayers(elim.players);
    setRoundResults(elim.results);

    const activeLeft = elim.players.filter((p) => !p.outOfTournament).length;
    const elimRuleActive =
      st.hostSettings.bottomHalfElimRule &&
      st.hostSettings.bottomHalfElimRule !== 'off' &&
      initialTotalPlayersRef.current >= 15;
    const isMatchOver =
      st.roundNumber >= st.hostSettings.totalRounds || (Boolean(elimRuleActive) && activeLeft <= 2);

    // Always display individual minigame round_result BEFORE the 3D victory podium!
    setIsLastRoundBeforePodium(isMatchOver);
    evaluateRoundAchievements(elim.results, stats, isMatchOver);
    setScreen('round_result');
    soundRef.current?.setBgm('lobby');
    if (!st.isSolo && st.isHost) {
      netRef.current?.sendRoundEnd(elim.results, false, elim.players);
    }
  };

  // Mount persistent Three.js engine + SoundEngine + PeerRoomManager once
  useEffect(() => {
    const sound = new SoundEngine(settings.audio);
    soundRef.current = sound;

    const net = new PeerRoomManager({
      onStatus: (status, err) => {
        if (status === 'error' && err) setNetError(err);
      },
      onRoomUpdate: (nextPlayers, nextSettings, hostId, nextCountdown) => {
        setPlayers(nextPlayers);
        setHostSettings(nextSettings);
        setIsHost(hostId === net.getLocalId());
        setCountdownSec(nextCountdown);
        engineRef.current?.syncLobbyPlayers(nextPlayers);
      },
      onHostMigrated: (newHostId, isSelfNowHost) => {
        setIsHost(isSelfNowHost);
        engineRef.current?.setAuthority(isSelfNowHost);
        setPlayers((prev) => prev.map((p) => ({ ...p, isHost: p.id === newHostId })));
        addSystemChat(isSelfNowHost ? 'あなたが新しいホストになりました' : 'ホストが別のプレイヤーへ引き継がれました');
      },
      onPeerDisconnected: (peerId) => {
        const st = stateRef.current;
        if (!st.isHost) return;
        setPlayers((prev) => {
          const left = prev.find((p) => p.id === peerId);
          const next = prev.filter((p) => p.id !== peerId);
          if (left) addSystemChat(`${left.name} が切断したため除外されました`);
          engineRef.current?.removePlayer(peerId);
          engineRef.current?.syncLobbyPlayers(next);
          net.sendRoomState(next, st.hostSettings, null);
          return next;
        });
      },
      onMessage: (msg: NetMessage, fromPeerId: string) => {
        const st = stateRef.current;
        if (msg.type === 'hello' && st.isHost) {
          setPlayers((prev) => {
            if (prev.some((p) => p.id === msg.player.id)) return prev;
            const humans = prev.filter((p) => !p.isCpu);
            if (humans.length >= MAX_HUMAN_PLAYERS) {
              net.sendKickNotice(fromPeerId, `人間の参加上限（最大${MAX_HUMAN_PLAYERS}人）に達しています。`);
              return prev;
            }
            if (humans.length >= st.hostSettings.maxPlayers) {
              net.sendKickNotice(fromPeerId, `ルームの参加上限（${st.hostSettings.maxPlayers}人）に達しています。`);
              return prev;
            }
            const maxOrder = humans.reduce((m, p) => Math.max(m, p.joinOrder), -1);
            const joined: PlayerInfo = {
              ...msg.player,
              id: fromPeerId,
              isHost: false,
              joinOrder: maxOrder + 1,
              score: 0,
              roundScore: 0,
              lastRank: 0,
              finished: false,
              eliminated: false,
              hasTail: false,
              tailTime: 0,
            };
            const merged = rebuildPlayersWithCpus([...humans, joined], st.hostSettings);
            engineRef.current?.syncLobbyPlayers(merged);
            net.sendRoomState(merged, st.hostSettings, null);
            addSystemChat(`${joined.name} が入室しました`);
            return merged;
          });
        } else if (msg.type === 'kick_notice') {
          setNetError(msg.reason);
          net.destroy();
          setScreen('join');
          engineRef.current?.enterTitleScene();
        } else if (msg.type === 'chat') {
          setMessages((prev) => [...prev.slice(-40), msg.message]);
          if (st.isHost) net.broadcast(msg);
        } else if (msg.type === 'emote') {
          engineRef.current?.triggerEmote(msg.playerId, msg.emoteId);
          if (st.isHost) net.broadcast(msg);
        } else if (msg.type === 'pose' && st.isHost) {
          engineRef.current?.applyRemotePoses([msg.pose]);
        } else if (msg.type === 'pose_batch' && !st.isHost) {
          engineRef.current?.applyRemotePoses(msg.poses, msg.timeRemaining, msg.safeColorIdx);
        } else if (msg.type === 'countdown' && !st.isHost) {
          setCountdownSec(msg.sec);
          setPendingMinigameId(msg.minigameId);
          setRoundNumber(msg.roundNumber);
          sound.playCountdownTick(msg.sec <= 1);
        } else if (msg.type === 'round_start' && !st.isHost) {
          launchRound(msg.minigameId, msg.roundNumber, msg.seed, st.players, st.hostSettings, false, st.localId);
        } else if (msg.type === 'round_end' && !st.isHost) {
          setPlayers(msg.players);
          setRoundResults(msg.results);
          if (msg.isFinal) {
            setScreen('final_ranking');
            engineRef.current?.enterPodiumScene(msg.results);
          } else {
            setScreen('round_result');
          }
          sound.playSchoolChime();
        } else if (msg.type === 'return_lobby' && !st.isHost) {
          const resetGuests = st.players.map((p) => ({
            ...p,
            score: 0,
            roundScore: 0,
            finished: false,
            eliminated: false,
            hasTail: false,
            tailTime: 0,
          }));
          setPlayers(resetGuests);
          setScreen('lobby');
          engineRef.current?.enterLobbyScene(resetGuests, st.localId, false);
          sound.setBgm('lobby');
        } else if (msg.type === 'door_break') {
          engineRef.current?.applyRemoteDoorBreak(msg.doorIdx);
          if (st.isHost) net.broadcast(msg);
        } else if (msg.type === 'tail_steal') {
          engineRef.current?.applyRemoteTailSteal(msg.thiefId, msg.victimId);
          if (st.isHost) net.broadcast(msg);
        }
      },
    });
    netRef.current = net;

    if (!mountRef.current) return;
    const engine = new CampusRumbleEngine(mountRef.current, {
      skyEnv,
      perf: settings.performance,
      controls: settings.controls,
      hostSettings,
      sound,
      callbacks: {
        onHudUpdate: (snap) => setHud(snap),
        onRoundComplete: (res, stats) => handleRoundFinishedByEngine(res, stats),
        onAchievementEvent: (evt) => handleEngineAchievementEvent(evt),
        onSendPose: (pose) => net.sendPose(pose),
        onSendPoseBatch: (poses, timeRemaining, safeColorIdx) =>
          net.sendPoseBatch(poses, timeRemaining, safeColorIdx),
        onDoorBreak: (doorIdx) => {
          if (!stateRef.current.isSolo) net.sendDoorBreak(doorIdx);
        },
        onTailSteal: (thiefId, victimId) => {
          if (!stateRef.current.isSolo) net.sendTailSteal(thiefId, victimId);
        },
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 and ?stage=0..6 for instant solo test entry
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const stageIdxRaw = Number(params.get('stage'));
      const mgId =
        Number.isFinite(stageIdxRaw) && stageIdxRaw >= 0 && stageIdxRaw < MINIGAMES.length
          ? MINIGAMES[stageIdxRaw].id
          : pickNextMinigame('standard', null);
      const me: PlayerInfo = {
        id: 'local-host',
        name: settings.nickname || 'プレイヤー',
        isCpu: false,
        isHost: true,
        joinOrder: 0,
        appearance: { ...settings.appearance },
        score: 0,
        roundScore: 0,
        lastRank: 0,
        finished: false,
        eliminated: false,
        hasTail: false,
        tailTime: 0,
      };
      const roster = rebuildPlayersWithCpus([me], hostSettings);
      setIsSolo(true);
      setIsHost(true);
      setLocalId(me.id);
      setPlayers(roster);
      launchRound(mgId, 1, Date.now() & 0xffff, roster, hostSettings, true, me.id);
    }

    return () => {
      clearCountdownTimer();
      engine.dispose();
      net.destroy();
      sound.dispose();
    };
  }, []);

  // Global keyboard handler: Press Any Key on title, Escape pause, 1-4 Emotes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      soundRef.current?.unlock();

      if (screen === 'press_any_key') {
        e.preventDefault();
        soundRef.current?.playClick();
        soundRef.current?.setBgm('title');
        setScreen('menu');
        return;
      }

      if (e.code === settings.controls.bindings.menu || e.code === 'Escape') {
        if (showSettings) {
          setShowSettings(false);
          return;
        }
        if (screen === 'playing') {
          setPaused((prev) => {
            const next = !prev;
            engineRef.current?.setPaused(next);
            return next;
          });
        }
        return;
      }

      if (screen === 'playing' || screen === 'lobby') {
        const b = settings.controls.bindings;
        const slots = settings.controls.emoteSlots;
        let idx = -1;
        if (e.code === b.emote1) idx = 0;
        else if (e.code === b.emote2) idx = 1;
        else if (e.code === b.emote3) idx = 2;
        else if (e.code === b.emote4) idx = 3;
        if (idx >= 0) {
          handleTriggerEmote(slots[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, showSettings, settings, localId, isSolo]);

  const handleAdvanceFromTitle = () => {
    soundRef.current?.unlock();
    soundRef.current?.playClick();
    soundRef.current?.setBgm('title');
    setScreen('menu');
  };

  const makeLocalPlayer = (id: string, host: boolean): PlayerInfo => ({
    id,
    name: settings.nickname.trim() || 'プレイヤー',
    isCpu: false,
    isHost: host,
    joinOrder: 0,
    appearance: { ...settings.appearance },
    score: 0,
    roundScore: 0,
    lastRank: 0,
    finished: false,
    eliminated: false,
    hasTail: false,
    tailTime: 0,
  });

  const handleStartSolo = () => {
    soundRef.current?.unlock();
    soundRef.current?.playClick();
    const me = makeLocalPlayer('local-host', true);
    const roster = rebuildPlayersWithCpus([me], hostSettings);
    setIsSolo(true);
    setIsHost(true);
    setRoomCode('');
    setLocalId(me.id);
    setPlayers(roster);
    setMessages([]);
    setCountdownSec(null);
    setScreen('lobby');
    engineRef.current?.enterLobbyScene(roster, me.id, true);
    soundRef.current?.setBgm('lobby');
  };

  const handleCreateRoom = async () => {
    soundRef.current?.unlock();
    soundRef.current?.playClick();
    setNetError(null);
    setNetBusy(true);
    try {
      const tempMe = makeLocalPlayer('host-temp', true);
      const code = await netRef.current!.createRoom(tempMe, hostSettings);
      const realId = netRef.current!.getLocalId() || 'host-temp';
      const me = { ...tempMe, id: realId };
      const roster = rebuildPlayersWithCpus([me], hostSettings);
      netRef.current!.setLocalContext(roster, hostSettings, realId);
      setIsSolo(false);
      setIsHost(true);
      setRoomCode(code);
      setLocalId(realId);
      setPlayers(roster);
      setMessages([]);
      addSystemChat(`ルーム ${code} を作成しました`);
      setScreen('lobby');
      engineRef.current?.enterLobbyScene(roster, realId, true);
      soundRef.current?.setBgm('lobby');
    } catch {
      setNetError('オンライン接続に失敗しました。通信環境をご確認いただくか「一人で遊ぶ」をお試しください。');
    } finally {
      setNetBusy(false);
    }
  };

  const handleJoinRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundRef.current?.unlock();
    const code = normalizeRoomCode(joinInput);
    if (!isValidRoomCode(code)) {
      setNetError('6桁の正しいルームコードを入力してください（O, 0, I, 1, L除く）');
      return;
    }
    setNetError(null);
    setNetBusy(true);
    try {
      await netRef.current!.joinRoom(code, {
        id: 'pending',
        name: settings.nickname.trim() || 'プレイヤー',
        isCpu: false,
        appearance: { ...settings.appearance },
      });
      const realId = netRef.current!.getLocalId();
      setIsSolo(false);
      setIsHost(false);
      setRoomCode(code);
      setLocalId(realId);
      setMessages([]);
      setScreen('lobby');
      engineRef.current?.enterLobbyScene([], realId, false);
      soundRef.current?.setBgm('lobby');
    } catch {
      setNetError('ルームが見つからないか、接続が拒否されました。');
    } finally {
      setNetBusy(false);
    }
  };

  const handleUpdateHostSettings = (next: HostSettings) => {
    setHostSettings(next);
    const updated = rebuildPlayersWithCpus(players, next);
    setPlayers(updated);
    engineRef.current?.syncLobbyPlayers(updated);
    if (!isSolo && isHost) {
      netRef.current?.sendRoomState(updated, next, countdownSec);
    }
  };

  /** Host starts match -> 10-second countdown then random minigame begins */
  const handleStartCountdown = () => {
    const humanCount = Math.max(1, players.filter((p) => !p.isCpu).length);
    const check = validateHostCounts(humanCount, hostSettings.maxPlayers, hostSettings.cpuCount);
    if (!check.valid) return;

    soundRef.current?.unlock();
    soundRef.current?.playSchoolChime();
    matchDivesRef.current = 0;
    matchEmotesRef.current = 0;
    round1RankRef.current = null;
    matchPlayerCountRef.current = players.length;
    initialTotalPlayersRef.current = players.length;
    usedMinigamesRef.current = new Set();

    const picked = pickNextMinigame(hostSettings.ruleMode, lastMinigameRef.current, Math.random, usedMinigamesRef.current);
    setPendingMinigameId(picked);
    setRoundNumber(1);
    let sec = 10;
    setCountdownSec(sec);
    if (!isSolo) {
      netRef.current?.sendCountdown(sec, picked, 1);
    }

    clearCountdownTimer();
    countdownTimerRef.current = window.setInterval(() => {
      sec -= 1;
      if (sec > 0) {
        setCountdownSec(sec);
        soundRef.current?.playCountdownTick(false);
        if (!isSolo) netRef.current?.sendCountdown(sec, picked, 1);
      } else {
        clearCountdownTimer();
        soundRef.current?.playCountdownTick(true);
        const seed = Date.now() & 0xffffff;
        const resetRoster = stateRef.current.players.map((p) => ({
          ...p,
          score: 0,
          roundScore: 0,
          lastRank: 0,
          finished: false,
          eliminated: false,
          hasTail: false,
          tailTime: 0,
          strikeCount: 0,
          outOfTournament: false,
        }));
        setPlayers(resetRoster);
        if (!isSolo) {
          netRef.current?.sendRoundStart(picked, 1, seed, hostSettings.totalRounds);
        }
        launchRound(picked, 1, seed, resetRoster, hostSettings, true, localId);
      }
    }, 1000);
  };

  const handleCancelCountdown = () => {
    clearCountdownTimer();
    setCountdownSec(null);
    if (!isSolo && isHost) {
      netRef.current?.sendRoomState(players, hostSettings, null);
    }
  };

  const handleNextRound = () => {
    const st = stateRef.current;
    if (st.isLastRoundBeforePodium) {
      setIsLastRoundBeforePodium(false);
      setScreen('final_ranking');
      engineRef.current?.enterPodiumScene(st.roundResults);
      soundRef.current?.playGoal();
      if (!st.isSolo && st.isHost) {
        netRef.current?.sendRoundEnd(st.roundResults, true, st.players);
      }
      return;
    }
    const nextRoundNum = st.roundNumber + 1;
    const picked = pickNextMinigame(st.hostSettings.ruleMode, lastMinigameRef.current, Math.random, usedMinigamesRef.current);
    const seed = Date.now() & 0xffffff;
    if (!st.isSolo) {
      netRef.current?.sendRoundStart(picked, nextRoundNum, seed, st.hostSettings.totalRounds);
    }
    launchRound(picked, nextRoundNum, seed, st.players, st.hostSettings, true, st.localId);
  };
  handleNextRoundRef.current = handleNextRound;

  // Auto-advance to the next round 5 seconds after round_result
  useEffect(() => {
    if (screen !== 'round_result') {
      setAutoNextSec(null);
      return;
    }
    let remain = 5;
    setAutoNextSec(remain);
    const id = window.setInterval(() => {
      remain -= 1;
      if (remain > 0) {
        setAutoNextSec(remain);
      } else {
        window.clearInterval(id);
        setAutoNextSec(null);
        const st = stateRef.current;
        if (st.screen === 'round_result' && (st.isSolo || st.isHost)) {
          handleNextRoundRef.current();
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, roundNumber]);

  const handleReturnLobby = () => {
    soundRef.current?.playClick();
    setPaused(false);
    setScreen('lobby');
    setIsLastRoundBeforePodium(false);
    usedMinigamesRef.current = new Set();
    const reset = players.map((p) => ({
      ...p,
      score: 0,
      roundScore: 0,
      finished: false,
      eliminated: false,
      hasTail: false,
      tailTime: 0,
      strikeCount: 0,
      outOfTournament: false,
    }));
    setPlayers(reset);
    engineRef.current?.enterLobbyScene(reset, localId, isHost);
    soundRef.current?.setBgm('lobby');
    if (!isSolo && isHost) {
      netRef.current?.sendReturnLobby();
    }
  };

  const handleLeaveToMenu = () => {
    clearCountdownTimer();
    netRef.current?.destroy();
    setPaused(false);
    setCountdownSec(null);
    setRoomCode('');
    setNetError(null);
    setScreen('menu');
    engineRef.current?.enterTitleScene();
    soundRef.current?.setBgm('title');
  };

  const handleSendChat = (text: string) => {
    if (isSolo) return; // CPUs never chat, solo has no chat stream
    const msg: ChatMessage = {
      id: `${Date.now()}-${Math.random()}`,
      senderId: localId,
      senderName: settings.nickname || 'プレイヤー',
      senderColor: settings.appearance.color,
      text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev.slice(-40), msg]);
    netRef.current?.sendChat(msg);
    const nextChatCount = achStateRef.current.counters.chatsSent + 1;
    const base: AchievementStoreState = {
      ...achStateRef.current,
      counters: { ...achStateRef.current.counters, chatsSent: nextChatCount },
    };
    const res = setAchievementProgress(base, 'chatterbox', nextChatCount);
    commitAchievements(res.state, res.newlyUnlocked ? [res.newlyUnlocked] : []);
  };

  const handleTriggerEmote = (emoteId: EmoteId) => {
    engineRef.current?.triggerEmote(localId, emoteId);
    matchEmotesRef.current += 1;
    applyAchProgress('emote_lover', matchEmotesRef.current);
    if (!isSolo) {
      netRef.current?.sendEmote(localId, emoteId);
      const em = EMOTE_CATALOG.find((e) => e.id === emoteId);
      if (em) {
        const msg: ChatMessage = {
          id: `em-${Date.now()}-${Math.random()}`,
          senderId: localId,
          senderName: settings.nickname || 'プレイヤー',
          senderColor: settings.appearance.color,
          text: em.bubble,
          isEmote: true,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev.slice(-40), msg]);
      }
    }
  };

  // Dynamic sky gradient for title/menu screens (subtle tint keeping 3D campus vivid)
  const skyGradientStyle = {
    background: `linear-gradient(180deg, ${skyEnv.topColor}4d 0%, ${skyEnv.midColor}24 52%, ${skyEnv.bottomColor}40 100%)`,
  };

  const isTitleFamily = screen === 'press_any_key' || screen === 'menu' || screen === 'join';

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Persistent isolated Three.js WebGL mount */}
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="fixed inset-0 h-full w-full"
      />

      {/* Dynamic regional/seasonal/weather gradient tint on Title & Menu screens */}
      {isTitleFamily && (
        <div
          style={skyGradientStyle}
          className="pointer-events-none fixed inset-0 z-10 transition-colors duration-700"
        />
      )}

      {/* 1. Initial Screen: Press Any Key */}
      {screen === 'press_any_key' && (
        <button
          type="button"
          data-start="true"
          onClick={handleAdvanceFromTitle}
          className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-8 px-6 text-center focus:outline-none cursor-pointer"
        >
          <div className="animate-cr-float">
            <LogoEmblem />
          </div>
          <div className="rounded-2xl border-2 border-white/80 bg-slate-900/65 px-8 py-3 text-lg sm:text-xl font-extrabold tracking-wide text-white shadow-xl animate-cr-blink">
            Tap Or Press Any Key
          </div>
          <div className="absolute bottom-5 text-xs font-bold text-white/95 hud-text-shadow">
            {skyEnv.regionLabel} · {SEASON_LABELS[skyEnv.season]} · {WEATHER_LABELS[skyEnv.weather]}
          </div>
        </button>
      )}

      {/* 2. Main Menu (4 Rounded-Frame Buttons) */}
      {screen === 'menu' && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-6 px-5 py-6">
          <LogoEmblem compact />

          {netError && (
            <div className="max-w-md rounded-2xl border-2 border-red-200 bg-red-600/95 px-4 py-2.5 text-center text-sm font-bold text-white shadow-lg">
              {netError}
            </div>
          )}

          <nav
            aria-label="メインメニュー"
            className="grid w-full max-w-2xl grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <button
              type="button"
              disabled={netBusy}
              onClick={handleCreateRoom}
              className="group flex items-center gap-4 rounded-3xl border-4 border-white bg-red-500 px-6 py-5 text-left text-white shadow-[0_10px_28px_rgba(15,23,42,0.3)] transition-transform hover:-translate-y-0.5 hover:bg-red-400 active:scale-[0.98] disabled:opacity-60"
            >
              <PlusCircle className="h-9 w-9 shrink-0" />
              <div>
                <div className="text-xl font-black tracking-tight">ルームを作る</div>
                <div className="text-xs font-bold text-white/85">6桁コードで友達と対戦</div>
              </div>
            </button>

            <button
              type="button"
              disabled={netBusy}
              onClick={() => {
                soundRef.current?.playClick();
                setNetError(null);
                setScreen('join');
              }}
              className="group flex items-center gap-4 rounded-3xl border-4 border-white bg-sky-500 px-6 py-5 text-left text-white shadow-[0_10px_28px_rgba(15,23,42,0.3)] transition-transform hover:-translate-y-0.5 hover:bg-sky-400 active:scale-[0.98] disabled:opacity-60"
            >
              <DoorOpen className="h-9 w-9 shrink-0" />
              <div>
                <div className="text-xl font-black tracking-tight">ルームに入る</div>
                <div className="text-xs font-bold text-white/85">招待コードを入力して参加</div>
              </div>
            </button>

            <button
              type="button"
              data-start="true"
              onClick={handleStartSolo}
              className="group flex items-center gap-4 rounded-3xl border-4 border-white bg-emerald-500 px-6 py-5 text-left text-white shadow-[0_10px_28px_rgba(15,23,42,0.3)] transition-transform hover:-translate-y-0.5 hover:bg-emerald-400 active:scale-[0.98]"
            >
              <Play className="h-9 w-9 shrink-0" />
              <div>
                <div className="text-xl font-black tracking-tight">一人で遊ぶ</div>
                <div className="text-xs font-bold text-white/85">オフラインCPU戦で練習</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                soundRef.current?.playClick();
                setShowSettings(true);
              }}
              className="group flex items-center gap-4 rounded-3xl border-4 border-white bg-amber-400 px-6 py-5 text-left text-slate-950 shadow-[0_10px_28px_rgba(15,23,42,0.3)] transition-transform hover:-translate-y-0.5 hover:bg-amber-300 active:scale-[0.98]"
            >
              <Settings className="h-9 w-9 shrink-0" />
              <div>
                <div className="text-xl font-black tracking-tight">設定</div>
                <div className="text-xs font-bold text-slate-900/75">制服・操作・音量・軽量化</div>
              </div>
            </button>
          </nav>

          <button
            type="button"
            onClick={() => {
              soundRef.current?.playClick();
              setShowAchievements(true);
            }}
            className="absolute right-5 top-5 flex items-center gap-2 rounded-2xl border-2 border-white bg-slate-900/75 px-4 py-2 text-xs font-extrabold text-amber-300 shadow-lg transition-colors hover:bg-slate-900"
          >
            <Award className="h-4 w-4" />
            <span className="font-mono-num">
              実績 {getAchievementSummary(achievements).unlockedCount} / {getAchievementSummary(achievements).totalCount}
            </span>
          </button>

          <div className="text-xs font-bold text-white/95 hud-text-shadow">
            {skyEnv.regionLabel} · {SEASON_LABELS[skyEnv.season]} · {WEATHER_LABELS[skyEnv.weather]}
          </div>
        </div>
      )}

      {/* 3. Join Room Form */}
      {screen === 'join' && (
        <div className="fixed inset-0 z-20 flex items-center justify-center p-5">
          <form
            onSubmit={handleJoinRoomSubmit}
            className="w-full max-w-md rounded-3xl border-4 border-white bg-white p-7 text-slate-900 shadow-2xl animate-cr-pop"
          >
            <button
              type="button"
              onClick={() => {
                setNetError(null);
                setScreen('menu');
              }}
              className="mb-4 flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              メニューに戻る
            </button>

            <h2 className="text-2xl font-black">ルームに入る</h2>
            <p className="mt-1 text-xs font-bold text-slate-500">
              ホストに表示された6桁の英数字コードを入力してください
            </p>

            <label htmlFor="room-code-input" className="sr-only">
              ルームコード
            </label>
            <input
              id="room-code-input"
              type="text"
              autoFocus
              maxLength={6}
              value={joinInput}
              onChange={(e) => setJoinInput(normalizeRoomCode(e.target.value))}
              placeholder="例: AB23CD"
              className="mt-4 w-full rounded-2xl border-2 border-slate-300 bg-slate-50 px-5 py-3.5 text-center font-mono-num text-3xl font-black tracking-[0.28em] text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
            />

            {netError && (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                {netError}
              </div>
            )}

            <button
              type="submit"
              disabled={netBusy}
              className="mt-5 w-full rounded-2xl bg-sky-500 py-3.5 text-base font-black text-white shadow-lg transition-colors hover:bg-sky-400 disabled:opacity-60"
            >
              {netBusy ? '接続中...' : '参加する'}
            </button>
          </form>
        </div>
      )}

      {/* 4. Classroom Lobby */}
      {screen === 'lobby' && (
        <LobbyScreen
          isSolo={isSolo}
          roomCode={roomCode}
          isHost={isHost}
          players={players}
          hostSettings={hostSettings}
          countdownSec={countdownSec}
          pendingMinigameId={pendingMinigameId}
          messages={messages}
          onUpdateHostSettings={handleUpdateHostSettings}
          onStartCountdown={handleStartCountdown}
          onCancelCountdown={handleCancelCountdown}
          onSendChat={handleSendChat}
          onOpenSettings={() => setShowSettings(true)}
          onLeave={handleLeaveToMenu}
        />
      )}

      {/* 5. Active Minigame HUD */}
      {screen === 'playing' && hud && (
        <>
          <GameHud
            hud={hud}
            isSolo={isSolo}
            allowFreeChat={hostSettings.allowFreeChat}
            muted={settings.audio.masterMuted}
            emoteSlots={settings.controls.emoteSlots}
            messages={messages}
            onTogglePause={() => {
              const next = !paused;
              setPaused(next);
              engineRef.current?.setPaused(next);
            }}
            onToggleMute={() =>
              setSettings((prev) => ({
                ...prev,
                audio: { ...prev.audio, masterMuted: !prev.audio.masterMuted },
              }))
            }
            onToggleNames={() => engineRef.current?.toggleNamePlates()}
            onTriggerEmote={handleTriggerEmote}
            onSendChat={handleSendChat}
            onCycleSpectate={() => engineRef.current?.cycleSpectate()}
          />
          {/* Touch controls strictly shown ONLY on mobile/touch devices */}
          {isTouch && !paused && (
            <TouchControls
              emoteSlots={settings.controls.emoteSlots}
              onTouchChange={(next) => engineRef.current?.setTouchInput(next)}
              onEmote={handleTriggerEmote}
            />
          )}
        </>
      )}

      {/* 6. Pause Modal */}
      {screen === 'playing' && paused && !showSettings && (
        <PauseModal
          onResume={() => {
            setPaused(false);
            engineRef.current?.setPaused(false);
          }}
          onOpenSettings={() => setShowSettings(true)}
          onLeave={handleLeaveToMenu}
        />
      )}

      {/* 7. Round Result / Final Ranking Modal */}
      {(screen === 'round_result' || screen === 'final_ranking') && (
        <ResultModal
          isFinal={screen === 'final_ranking'}
          isLastRoundBeforePodium={screen === 'round_result' && isLastRoundBeforePodium}
          roundNumber={roundNumber}
          totalRounds={hostSettings.totalRounds}
          results={roundResults}
          isHost={isHost}
          autoNextSec={screen === 'round_result' ? autoNextSec : null}
          onNext={handleNextRound}
          onReturnLobby={handleReturnLobby}
        />
      )}

      {/* 8. Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          sound={soundRef.current}
          achievements={achievements}
          onChange={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* 9. Achievements Modal */}
      {showAchievements && (
        <AchievementsModal
          state={achievements}
          onClose={() => setShowAchievements(false)}
        />
      )}

      {/* 10. Achievement Unlock Toast */}
      <AchievementToast achievement={toastQueue[0] ?? null} />
    </div>
  );
}
