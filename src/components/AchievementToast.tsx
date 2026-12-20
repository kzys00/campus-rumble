import { Trophy } from 'lucide-react';
import { AchievementDef } from '../game/achievements';

interface AchievementToastProps {
  achievement: AchievementDef | null;
}

export function AchievementToast({ achievement }: AchievementToastProps) {
  if (!achievement) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-4 z-[60] flex max-w-xs items-center gap-3 rounded-2xl border-2 border-amber-300 bg-slate-900/92 px-4 py-3 text-white shadow-2xl animate-cr-pop"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-amber-950">
        <Trophy className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-black tracking-wider text-amber-300">
          実績達成！
        </div>
        <div className="truncate text-sm font-extrabold text-white">
          {achievement.title}
        </div>
        <div className="line-clamp-1 text-[11px] font-medium text-white/75">
          {achievement.description}
        </div>
      </div>
    </div>
  );
}
