import { useEffect, useState } from 'react';
import { Volume2, VolumeX, X, RotateCcw, Music, Play, Square } from 'lucide-react';
import {
  BACK_ACCESSORY_OPTIONS,
  BODY_TYPE_OPTIONS,
  COLOR_SWATCHES,
  DEFAULT_KEY_BINDINGS,
  EMOTE_CATALOG,
  EmoteId,
  HAIR_COLOR_SWATCHES,
  HAIR_STYLE_OPTIONS,
  HEAD_ACCESSORY_OPTIONS,
  KeyBindings,
  NAME_TAG_OPTIONS,
  ShadowQuality,
  SHOE_STYLE_OPTIONS,
  UNIFORM_COLOR_SWATCHES,
  UserSettings,
} from '../types/game';
import { formatKeyCode } from '../game/rules';
import { BGM_TRACKS, PLAYABLE_BGM_LIST, PlayableBgmTrack } from '../game/bgmData';
import { BgmStatus, SoundEngine } from '../game/audio';
import { AchievementStoreState } from '../game/achievements';
import { CharacterPreview } from './CharacterPreview';
import { AchievementsPanel } from './AchievementsModal';

type TabKey = 'appearance' | 'controls' | 'sound' | 'performance' | 'achievements';

const BIND_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'forward', label: '前進' },
  { key: 'backward', label: '後退' },
  { key: 'left', label: '左移動' },
  { key: 'right', label: '右移動' },
  { key: 'jump', label: 'ジャンプ' },
  { key: 'dive', label: 'ダイブ' },
  { key: 'grab', label: '掴む・ぶら下がり' },
  { key: 'toggleNames', label: 'プレイヤー名表示' },
  { key: 'emote1', label: 'エモート 1' },
  { key: 'emote2', label: 'エモート 2' },
  { key: 'emote3', label: 'エモート 3' },
  { key: 'emote4', label: 'エモート 4' },
  { key: 'menu', label: 'メニュー / ポーズ' },
];

interface SettingsModalProps {
  settings: UserSettings;
  sound?: SoundEngine | null;
  achievements?: AchievementStoreState;
  onChange: (next: UserSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, sound, achievements, onChange, onClose }: SettingsModalProps) {
  const [tab, setTab] = useState<TabKey>('appearance');
  const [listeningKey, setListeningKey] = useState<keyof KeyBindings | null>(null);
  const [bgmStatus, setBgmStatus] = useState<BgmStatus>({
    track: 'none',
    isPreview: false,
    sectionIndex: 0,
    sectionName: '',
    totalSections: 0,
  });

  useEffect(() => {
    if (!sound) return;
    const unsub = sound.subscribeBgmStatus(setBgmStatus);
    return () => {
      unsub();
      sound.stopPreview();
    };
  }, [sound]);

  const handleKeyCapture = (e: React.KeyboardEvent, keyName: keyof KeyBindings) => {
    e.preventDefault();
    e.stopPropagation();
    const nextBindings = { ...settings.controls.bindings, [keyName]: e.code };
    onChange({
      ...settings,
      controls: { ...settings.controls, bindings: nextBindings },
    });
    setListeningKey(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="設定"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-slate-200 bg-white text-slate-900 shadow-2xl animate-cr-pop">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900">設定</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="設定を閉じる"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="shrink-0 flex gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2.5 overflow-x-auto">
          {(
            [
              { id: 'appearance', label: '見た目' },
              { id: 'controls', label: '操作' },
              { id: 'sound', label: 'サウンド' },
              { id: 'performance', label: '軽量化' },
              ...(achievements ? [{ id: 'achievements' as const, label: '実績' }] : []),
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setListeningKey(null);
              }}
              className={`whitespace-nowrap shrink-0 rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                tab === t.id
                  ? 'bg-red-500 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {tab === 'appearance' && (
            <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6 items-start">
              {/* Live Interactive 3D Character Preview */}
              <div className="md:sticky md:top-0">
                <CharacterPreview appearance={settings.appearance} nickname={settings.nickname} />
              </div>

              {/* Appearance Selectors */}
              <div className="space-y-5 min-w-0">
                <div>
                  <label htmlFor="nickname-input" className="block text-sm font-bold text-slate-700 mb-2">
                    プレイヤー名
                  </label>
                  <input
                    id="nickname-input"
                    type="text"
                    maxLength={12}
                    value={settings.nickname}
                    onChange={(e) => onChange({ ...settings, nickname: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
                    placeholder="なまえを入力"
                  />
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-700 mb-2">頭のアクセサリー</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {HEAD_ACCESSORY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...settings,
                            appearance: { ...settings.appearance, headAccessory: opt.id },
                          })
                        }
                        className={`rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-colors ${
                          settings.appearance.headAccessory === opt.id
                            ? 'border-red-500 bg-red-50 text-red-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-700 mb-2">髪型（帽子装着時は自動でめり込み防止）</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {HAIR_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...settings,
                            appearance: { ...settings.appearance, hairStyle: opt.id },
                          })
                        }
                        className={`rounded-xl border-2 px-3 py-2 text-xs font-bold transition-colors ${
                          (settings.appearance.hairStyle ?? 'short') === opt.id
                            ? 'border-red-500 bg-red-50 text-red-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-700 mb-2">髪色</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {HAIR_COLOR_SWATCHES.map((sw) => {
                      const selected = (settings.appearance.hairColor ?? '#3b2c26').toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              appearance: { ...settings.appearance, hairColor: sw.hex },
                            })
                          }
                          className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            selected
                              ? 'border-slate-900 bg-slate-100 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300" style={{ backgroundColor: sw.hex }} />
                          <span className="truncate">{sw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-700 mb-2">制服・服装（全9種）</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {BODY_TYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...settings,
                            appearance: { ...settings.appearance, bodyType: opt.id },
                          })
                        }
                        className={`flex flex-col items-start rounded-xl border-2 px-3 py-2 text-left transition-colors ${
                          settings.appearance.bodyType === opt.id
                            ? 'border-red-500 bg-red-50 text-red-800'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <span className="text-xs font-extrabold">{opt.label}</span>
                        <span className="text-[10px] font-medium text-slate-500">{opt.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-700 mb-2">制服のベース色</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {UNIFORM_COLOR_SWATCHES.map((sw) => {
                      const selected = (settings.appearance.uniformColor ?? '').toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex || 'auto'}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              appearance: { ...settings.appearance, uniformColor: sw.hex },
                            })
                          }
                          className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            selected
                              ? 'border-slate-900 bg-slate-100 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                            style={{ backgroundColor: sw.hex || '#94a3b8' }}
                          />
                          <span className="truncate">{sw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-bold text-slate-700 mb-2">差し色（リボン・ネクタイ・ハチマキ・靴）</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {COLOR_SWATCHES.map((sw) => {
                      const selected = settings.appearance.color.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              appearance: { ...settings.appearance, color: sw.hex },
                            })
                          }
                          className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-2 text-xs font-bold transition-colors ${
                            selected
                              ? 'border-slate-900 bg-slate-100 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className="h-5 w-5 shrink-0 rounded-full border border-white shadow-sm"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span className="truncate">{sw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <div className="text-xs font-bold text-slate-700 mb-1.5">靴</div>
                    <div className="flex flex-col gap-1.5">
                      {SHOE_STYLE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              appearance: { ...settings.appearance, shoeStyle: opt.id },
                            })
                          }
                          className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${
                            (settings.appearance.shoeStyle ?? 'uwabaki') === opt.id
                              ? 'border-red-500 bg-red-50 text-red-700'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-700 mb-1.5">背中小物</div>
                    <div className="flex flex-col gap-1.5">
                      {BACK_ACCESSORY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              appearance: { ...settings.appearance, backAccessory: opt.id },
                            })
                          }
                          className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${
                            (settings.appearance.backAccessory ?? 'none') === opt.id
                              ? 'border-red-500 bg-red-50 text-red-700'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-700 mb-1.5">名札・腕章</div>
                    <div className="flex flex-col gap-1.5">
                      {NAME_TAG_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...settings,
                              appearance: { ...settings.appearance, nameTag: opt.id },
                            })
                          }
                          className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${
                            (settings.appearance.nameTag ?? 'none') === opt.id
                              ? 'border-red-500 bg-red-50 text-red-700'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-700">キー割り当て（クリックして変更）</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...settings,
                      controls: { ...settings.controls, bindings: { ...DEFAULT_KEY_BINDINGS } },
                    })
                  }
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  初期値に戻す
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BIND_LABELS.map((item) => {
                  const active = listeningKey === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setListeningKey(active ? null : item.key)}
                      onKeyDown={active ? (e) => handleKeyCapture(e, item.key) : undefined}
                      className={`flex items-center justify-between rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition-colors ${
                        active
                          ? 'border-red-500 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span className="font-mono-num rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {active ? 'キー入力待ち...' : formatKeyCode(settings.controls.bindings[item.key])}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div>
                  <label htmlFor="mouse-sens" className="flex justify-between text-sm font-bold text-slate-700 mb-2">
                    <span>マウス視点感度</span>
                    <span className="font-mono-num">{settings.controls.mouseSensitivity.toFixed(1)}</span>
                  </label>
                  <input
                    id="mouse-sens"
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={settings.controls.mouseSensitivity}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        controls: { ...settings.controls, mouseSensitivity: parseFloat(e.target.value) },
                      })
                    }
                    className="cr-slider w-full"
                  />
                </div>
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 cursor-pointer">
                  <span>上下視点の反転</span>
                  <input
                    type="checkbox"
                    checked={settings.controls.invertY}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        controls: { ...settings.controls, invertY: e.target.checked },
                      })
                    }
                    className="h-5 w-5 accent-red-500"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <div className="text-sm font-bold text-slate-700 mb-2">エモートスロット (1〜4)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((slotIdx) => (
                    <div key={slotIdx} className="flex flex-col gap-1">
                      <label htmlFor={`emote-slot-${slotIdx}`} className="text-xs font-bold text-slate-500">
                        キー {slotIdx + 1}
                      </label>
                      <select
                        id={`emote-slot-${slotIdx}`}
                        value={settings.controls.emoteSlots[slotIdx]}
                        onChange={(e) => {
                          const next = [...settings.controls.emoteSlots] as [EmoteId, EmoteId, EmoteId, EmoteId];
                          next[slotIdx] = e.target.value as EmoteId;
                          onChange({
                            ...settings,
                            controls: { ...settings.controls, emoteSlots: next },
                          });
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800"
                      >
                        {EMOTE_CATALOG.map((em) => (
                          <option key={em.id} value={em.id}>
                            {em.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'sound' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5">
                <div>
                  <div className="text-sm font-extrabold text-slate-900">全体ミュート</div>
                  <div className="text-xs text-slate-500">BGMと効果音をまとめて消音します</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...settings,
                      audio: { ...settings.audio, masterMuted: !settings.audio.masterMuted },
                    })
                  }
                  className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                    settings.audio.masterMuted
                      ? 'bg-slate-800 text-white'
                      : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {settings.audio.masterMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  {settings.audio.masterMuted ? 'ミュート中' : 'オン'}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="bgm-vol" className="text-sm font-bold text-slate-700">
                    BGM音量（{Math.round(settings.audio.bgmVolume * 100)}%）
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...settings,
                        audio: { ...settings.audio, bgmMuted: !settings.audio.bgmMuted },
                      })
                    }
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${
                      settings.audio.bgmMuted
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {settings.audio.bgmMuted ? 'BGMミュート中' : 'BGMオン'}
                  </button>
                </div>
                <input
                  id="bgm-vol"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.bgmVolume}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      audio: { ...settings.audio, bgmVolume: parseFloat(e.target.value) },
                    })
                  }
                  className="cr-slider w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="se-vol" className="text-sm font-bold text-slate-700">
                    SE（効果音）音量（{Math.round(settings.audio.seVolume * 100)}%）
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...settings,
                        audio: { ...settings.audio, seMuted: !settings.audio.seMuted },
                      })
                    }
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${
                      settings.audio.seMuted
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {settings.audio.seMuted ? 'SEミュート中' : 'SEオン'}
                  </button>
                </div>
                <input
                  id="se-vol"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.seVolume}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      audio: { ...settings.audio, seVolume: parseFloat(e.target.value) },
                    })
                  }
                  className="cr-slider w-full"
                />
              </div>

              {/* Multi-Section BGM Audition */}
              {sound && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Music className="h-4 w-4 text-red-500" />
                      <span className="text-sm font-extrabold text-slate-900">BGMプレビュー</span>
                    </div>
                    {bgmStatus.isPreview && (
                      <button
                        type="button"
                        onClick={() => sound.stopPreview()}
                        className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        試聴を終了
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {PLAYABLE_BGM_LIST.map((trackId: PlayableBgmTrack) => {
                      const def = BGM_TRACKS[trackId];
                      const active = bgmStatus.track === trackId;
                      return (
                        <button
                          key={trackId}
                          type="button"
                          onClick={() => {
                            if (active && bgmStatus.isPreview) {
                              sound.stopPreview();
                            } else {
                              sound.startPreview(trackId);
                            }
                          }}
                          className={`flex items-center justify-between rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors ${
                            active
                              ? 'border-red-500 bg-red-50 text-red-900'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm font-extrabold">
                              <span>{def.label}</span>
                              {active && bgmStatus.sectionName && (
                                <span className="rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {bgmStatus.sectionName}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] font-medium text-slate-500">
                              {def.mood} · {def.bpm} BPM
                            </div>
                          </div>
                          <span
                            className={`ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              active ? 'bg-red-500 text-white' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {active && bgmStatus.isPreview ? (
                              <Square className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'performance' && (
            <div className="space-y-5">
              <div>
                <div className="text-sm font-bold text-slate-700 mb-2">影の品質</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'high', label: '標準（綺麗）' },
                      { id: 'simple', label: '簡易' },
                      { id: 'off', label: 'オフ（軽量）' },
                    ] as Array<{ id: ShadowQuality; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...settings,
                          performance: { ...settings.performance, shadowQuality: opt.id },
                        })
                      }
                      className={`rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-colors ${
                        settings.performance.shadowQuality === opt.id
                          ? 'border-red-500 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-sm font-bold text-slate-700 mb-2">描画スケール（解像度負荷）</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: 1.0, label: '100% 高画質' },
                    { val: 0.85, label: '85% バランス' },
                    { val: 0.65, label: '65% 軽量' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...settings,
                          performance: { ...settings.performance, renderScale: opt.val },
                        })
                      }
                      className={`rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-colors ${
                        settings.performance.renderScale === opt.val
                          ? 'border-red-500 bg-red-50 text-red-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm font-bold text-slate-700 cursor-pointer">
                <div>
                  <div>パーティクル・エフェクト軽減</div>
                  <div className="text-xs font-normal text-slate-500">紙吹雪や衝突の破片を少なくして動作を軽くします</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.performance.reduceParticles}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      performance: { ...settings.performance, reduceParticles: e.target.checked },
                    })
                  }
                  className="h-5 w-5 accent-red-500"
                />
              </label>
            </div>
          )}

          {tab === 'achievements' && achievements && (
            <AchievementsPanel state={achievements} />
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800"
          >
            完了
          </button>
        </div>
      </div>
    </div>
  );
}
