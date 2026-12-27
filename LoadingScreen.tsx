import { useEffect, useMemo, useState } from 'react';
import { BRAWLERS } from '../game/brawlers';

const SPLASH_SRC = '/src/assets/images/loading_melodi_supernova_1798385231180.jpg';

const LOADING_TIPS = [
  'Совет: У Мелоди каждое попадание создаёт до 3 вращающихся нот вокруг себя.',
  'Совет: Атака Супер новы взрывается по области — лови соперников у стен.',
  'Совет: В Мегаящике шанс выбить мифического или легу — ровно 50%.',
  'Совет: Шули стреляет обратным треугольником: все 5 дробинок сходятся на конце.',
  'Совет: Каждый уровень Батл Пасса в конце магазина стоит 200 очков.',
];

function getLoadingStageText(progress: number): string {
  if (progress < 25) return 'Настраиваем микрофон Мелоди...';
  if (progress < 55) return 'Заряжаем звезду Супер новы...';
  if (progress < 82) return 'Расставляем кусты и ящики на арене...';
  if (progress < 100) return 'Готовим магазин и Батл Пасс...';
  return 'Готово к бою!';
}

interface LoadingScreenProps {
  onFinish: () => void;
}

export function LoadingScreen({ onFinish }: LoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);

  const tip = useMemo(
    () => LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)],
    []
  );

  // Preload splash & all brawler portraits so lobby renders with zero pop-in
  useEffect(() => {
    const urls = [SPLASH_SRC, ...BRAWLERS.map((b) => b.portrait)];
    urls.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // Smooth arcade progress ramp (~2.5s total)
  useEffect(() => {
    const totalMs = 2500;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / totalMs);
      // Slight stepped arcade ease (fast start, brief mid pause, crisp finish)
      const eased =
        t < 0.72
          ? (t / 0.72) * 0.78
          : 0.78 + ((t - 0.72) / 0.28) * 0.22;
      const pct = Math.min(100, Math.round(eased * 100));
      setProgress(pct);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setFading(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Finish after fade-out transition completes
  useEffect(() => {
    if (!fading) return;
    const timer = window.setTimeout(onFinish, 380);
    return () => window.clearTimeout(timer);
  }, [fading, onFinish]);

  const handleSkip = () => {
    if (fading) return;
    setProgress(100);
    setFading(true);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#0B101D] transition-opacity duration-350 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Загрузка игры Бюджетный Brawl Stars"
    >
      {/* Full-bleed splash artwork featuring Мелоди and Супер нова */}
      <img
        src={SPLASH_SRC}
        alt="Мелоди и Супер нова"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-center animate-splash-kenburns"
      />

      {/* Top & bottom vignettes so text is crystal clear without hiding the characters */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#090D18]/90 via-[#090D18]/45 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#080B14] via-[#080B14]/85 to-transparent" />

      {/* Top branding + skip control */}
      <div className="relative z-10 flex items-start justify-between gap-4 px-6 pt-6 sm:px-10 sm:pt-8">
        <div>
          <h1
            className="font-display text-3xl font-black tracking-tight text-white sm:text-5xl"
            style={{ textShadow: '0 4px 0 rgba(8,11,18,0.85), 0 8px 24px rgba(0,0,0,0.6)' }}
          >
            Бюджетный <span className="text-amber-400">Brawl Stars</span>
          </h1>
          <p
            className="mt-1 font-display text-sm font-extrabold tracking-wide text-rose-300 sm:text-base"
            style={{ textShadow: '0 2px 6px rgba(0,0,0,0.85)' }}
          >
            Мелоди · Супер нова
          </p>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="whitespace-nowrap shrink-0 rounded-lg border border-white/25 bg-[#0D1322]/70 px-3.5 py-1.5 font-display text-xs font-extrabold text-slate-200 backdrop-blur-sm transition-colors hover:border-amber-300 hover:text-amber-300"
        >
          Пропустить
        </button>
      </div>

      {/* Bottom progress bar & character callouts */}
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-3 px-6 pb-8 sm:px-10 sm:pb-10">
        {/* Character names positioned beneath left (Мелоди) and right (Супер нова) */}
        <div className="flex items-end justify-between text-xs font-black uppercase tracking-wider sm:text-sm">
          <span
            className="text-pink-300"
            style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
          >
            Мелоди · Мифический
          </span>
          <span
            className="text-amber-300"
            style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
          >
            Супер нова · Мифический
          </span>
        </div>

        {/* Status text + numeric percentage */}
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-display text-sm font-extrabold text-white sm:text-base">
            {getLoadingStageText(progress)}
          </span>
          <span className="font-display text-xl font-black text-amber-300 tabular-nums sm:text-2xl">
            {progress}%
          </span>
        </div>

        {/* Progress track */}
        <div className="relative h-5 w-full overflow-hidden rounded-full border-2 border-[#080B14] bg-[#161E30]/95 p-0.5 comic-shadow">
          <div
            className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-yellow-300 transition-[width] duration-100"
            style={{ width: `${progress}%` }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-loading-shimmer" />
          </div>
        </div>

        {/* Subtle gameplay tip */}
        <p className="text-center text-xs font-bold text-slate-300 sm:text-sm">
          {tip}
        </p>
      </div>
    </div>
  );
}
