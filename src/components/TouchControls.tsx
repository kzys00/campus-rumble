import { useRef, useState } from 'react';
import { EmoteId } from '../types/game';
import { TouchInputState } from '../game/engine';

interface TouchControlsProps {
  emoteSlots: [EmoteId, EmoteId, EmoteId, EmoteId];
  onTouchChange: (next: Partial<TouchInputState>) => void;
  onEmote: (emoteId: EmoteId) => void;
}

/**
 * Virtual joystick + action buttons rendered ONLY on mobile/touch devices.
 * Strictly never mounted on PC browsers.
 */
export function TouchControls({ emoteSlots, onTouchChange, onEmote }: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onTouchChange({ moveX: dx / maxR, moveZ: dy / maxR });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none">
      {/* Left virtual joystick */}
      <div
        ref={padRef}
        className="pointer-events-auto touch-none-zone absolute bottom-16 left-5 flex h-28 w-28 items-center justify-center rounded-full border-2 border-white/75 bg-slate-900/45 shadow-lg"
        onPointerDown={(e) => {
          activePointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointer.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (activePointer.current === e.pointerId) {
            activePointer.current = null;
            setKnob({ x: 0, y: 0 });
            onTouchChange({ moveX: 0, moveZ: 0 });
          }
        }}
        onPointerCancel={() => {
          activePointer.current = null;
          setKnob({ x: 0, y: 0 });
          onTouchChange({ moveX: 0, moveZ: 0 });
        }}
      >
        <div
          className="h-12 w-12 rounded-full border-2 border-white bg-white/85 shadow"
          style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
        />
      </div>

      {/* Right action cluster: Jump, Dive, Grab, Emote */}
      <div className="pointer-events-auto touch-none-zone absolute bottom-14 right-5 flex flex-col items-end gap-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => onEmote(emoteSlots[0])}
            className="h-10 rounded-xl border-2 border-white/75 bg-slate-900/60 px-3 text-xs font-extrabold text-white"
          >
            エモート
          </button>
        </div>
        <div className="flex items-end gap-2.5">
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onPointerDown={() => onTouchChange({ grabbing: true })}
              onPointerUp={() => onTouchChange({ grabbing: false })}
              onPointerLeave={() => onTouchChange({ grabbing: false })}
              className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white bg-amber-500/90 text-xs font-black text-slate-950 shadow-lg"
            >
              掴む
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchChange({ diveQueued: true })}
              className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white bg-sky-500/90 text-xs font-black text-white shadow-lg"
            >
              ダイブ
            </button>
          </div>
          <button
            type="button"
            onPointerDown={() => onTouchChange({ jumpQueued: true })}
            className="flex h-20 w-20 items-center justify-center rounded-full border-3 border-white bg-red-500/95 text-sm font-black text-white shadow-xl"
          >
            ジャンプ
          </button>
        </div>
      </div>
    </div>
  );
}
