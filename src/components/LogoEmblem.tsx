import { useState } from 'react';

const LOGO_SRC =
  '/assets/aistudio/Screenshot_2026-12-20_15.26.58_waifu2x_art_noise1_scale_waifu2x_art_noise1_scale__1__b94063ba.png';

interface LogoEmblemProps {
  compact?: boolean;
}

export function LogoEmblem({ compact = false }: LogoEmblemProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-3xl border-4 border-white bg-white/95 shadow-[0_18px_42px_rgba(15,23,42,0.34)] ${
          compact ? 'px-7 py-3' : 'px-10 py-6'
        }`}
      >
        <span
          className={`font-display font-bold tracking-tight text-slate-950 leading-none ${
            compact ? 'text-3xl sm:text-4xl' : 'text-5xl sm:text-7xl'
          }`}
        >
          Campus Rumble
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl border-4 border-white bg-white/95 shadow-[0_18px_42px_rgba(15,23,42,0.34)] transition-transform duration-200 ${
        compact
          ? 'w-[300px] sm:w-[400px] px-5 py-3.5 sm:px-6 sm:py-4'
          : 'w-[330px] sm:w-[540px] md:w-[680px] px-6 py-5 sm:px-10 sm:py-7'
      }`}
    >
      <img
        src={LOGO_SRC}
        alt="Campus Rumble"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="block h-auto w-full object-contain object-center"
      />
    </div>
  );
}
