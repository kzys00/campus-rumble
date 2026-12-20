import { useState } from 'react';
import { Award, CheckCircle2, Lock, X } from 'lucide-react';
import {
  ACHIEVEMENT_CATALOG,
  AchievementCategory,
  AchievementStoreState,
  getAchievementSummary,
} from '../game/achievements';

type StatusFilter = 'all' | 'unlocked' | 'locked';

const CATEGORY_TABS: Array<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: 'すべて' },
  { id: 'overall', label: '成績・総合' },
  { id: 'minigame', label: 'ミニゲーム' },
  { id: 'action', label: 'アクション・学園' },
];

interface AchievementsPanelProps {
  state: AchievementStoreState;
}

export function AchievementsPanel({ state }: AchievementsPanelProps) {
  const [category, setCategory] = useState<'all' | AchievementCategory>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const summary = getAchievementSummary(state);
  const pct = summary.totalCount > 0 ? Math.round((summary.unlockedCount / summary.totalCount) * 100) : 0;

  const filtered = ACHIEVEMENT_CATALOG.filter((def) => {
    if (category !== 'all' && def.category !== category) return false;
    const entry = state.entries[def.id];
    if (statusFilter === 'unlocked' && !entry?.unlocked) return false;
    if (statusFilter === 'locked' && entry?.unlocked) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Summary Header */}
      <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-3">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex items-center gap-2 text-amber-900">
            <Award className="h-5 w-5 text-amber-600" />
            <span className="text-sm font-extrabold">達成状況</span>
          </div>
          <span className="font-mono-num text-sm font-black text-amber-900">
            {summary.unlockedCount} / {summary.totalCount}（{pct}%）
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-200/80">
          <div
            className="h-full rounded-full bg-amber-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                category === t.id
                  ? 'bg-red-500 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1">
          {(
            [
              { id: 'all', label: '全件' },
              { id: 'unlocked', label: '達成済み' },
              { id: 'locked', label: '未達成' },
            ] as const
          ).map((sf) => (
            <button
              key={sf.id}
              type="button"
              onClick={() => setStatusFilter(sf.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                statusFilter === sf.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {sf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Achievement List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs font-bold text-slate-500">
          該当する実績はありません
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filtered.map((def) => {
            const entry = state.entries[def.id];
            const unlocked = Boolean(entry?.unlocked);
            const prog = Math.min(def.target, entry?.progress ?? 0);
            const barPct = def.target > 0 ? Math.round((prog / def.target) * 100) : 0;

            return (
              <div
                key={def.id}
                className={`flex flex-col justify-between gap-2 rounded-2xl border-2 p-3.5 transition-colors ${
                  unlocked
                    ? 'border-amber-300 bg-amber-50/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      unlocked ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {unlocked ? <CheckCircle2 className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-black text-slate-900">
                        {def.num}. {def.title}
                      </span>
                      {unlocked && (
                        <span className="shrink-0 rounded bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-black text-amber-950">
                          達成
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium leading-snug text-slate-600">
                      {def.description}
                    </p>
                  </div>
                </div>

                {def.target > 1 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 font-mono-num">
                      <span>進捗</span>
                      <span>
                        {prog} / {def.target}
                        {def.unit ?? ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          unlocked ? 'bg-amber-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface AchievementsModalProps {
  state: AchievementStoreState;
  onClose: () => void;
}

export function AchievementsModal({ state, onClose }: AchievementsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="実績一覧"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-slate-200 bg-white text-slate-900 shadow-2xl animate-cr-pop">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <Award className="h-6 w-6 text-amber-500" />
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">実績（全30種）</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="実績を閉じる"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <AchievementsPanel state={state} />
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
