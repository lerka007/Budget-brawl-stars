import { useRef } from 'react';
import { Crosshair, Gem, Pause, Skull, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { BRAWLER_MAP } from '../game/brawlers';
import { HudSnapshot } from '../game/types';

interface BattleHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onSuper: () => void;
  onAutoFire: () => void;
  onMoveStick: (x: number, y: number) => void;
  onAimStick: (x: number, y: number, active: boolean) => void;
}

export function BattleHUD({
  hud,
  muted,
  onToggleMute,
  onPause,
  onSuper,
  onAutoFire,
  onMoveStick,
  onAimStick,
}: BattleHUDProps) {
  const brawler = BRAWLER_MAP[hud.brawlerId];
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const superReady = hud.superCharge >= 1;
  const moveOrigin = useRef<{ x: number; y: number } | null>(null);
  const aimOrigin = useRef<{ x: number; y: number } | null>(null);

  const handleMoveStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    moveOrigin.current = { x: t.clientX, y: t.clientY };
  };

  const handleMoveDrag = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t || !moveOrigin.current) return;
    const dx = t.clientX - moveOrigin.current.x;
    const dy = t.clientY - moveOrigin.current.y;
    const maxR = 46;
    const d = Math.hypot(dx, dy);
    const scale = d > maxR ? maxR / d : 1;
    onMoveStick((dx * scale) / maxR, (dy * scale) / maxR);
  };

  const handleMoveEnd = () => {
    moveOrigin.current = null;
    onMoveStick(0, 0);
  };

  const handleAimStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    aimOrigin.current = { x: t.clientX, y: t.clientY };
    onAimStick(0, 0, true);
  };

  const handleAimDrag = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t || !aimOrigin.current) return;
    const dx = t.clientX - aimOrigin.current.x;
    const dy = t.clientY - aimOrigin.current.y;
    const maxR = 46;
    const d = Math.hypot(dx, dy);
    if (d < 8) return;
    const scale = d > maxR ? maxR / d : 1;
    onAimStick((dx * scale) / maxR, (dy * scale) / maxR, true);
  };

  const handleAimEnd = () => {
    aimOrigin.current = null;
    onAimStick(0, 0, false);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 select-none">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Mode objective */}
        <div className="flex items-center gap-3 rounded-xl border-2 border-[#2C374D] bg-[#121926]/88 px-3.5 py-2 backdrop-blur-sm comic-shadow-sm">
          {hud.mode === 'showdown' ? (
            <>
              <div className="flex items-center gap-1.5 font-display text-base font-black text-white tabular-nums">
                <Skull className="h-4 w-4 text-rose-400" />
                {hud.aliveCount}
                <span className="text-xs font-bold text-slate-400">/ {hud.totalFighters}</span>
              </div>
              <span className="text-slate-600">·</span>
              <div className="text-xs font-bold text-emerald-400 tabular-nums">
                Банки: {hud.cubes}
              </div>
              <span className="text-slate-600">·</span>
              <div className="text-xs font-bold text-amber-300 tabular-nums">
                Выбил: {hud.kills}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5 font-display text-base font-black text-emerald-400 tabular-nums">
                <Gem className="h-4 w-4" />
                {hud.teamGems}
              </div>
              <span className="text-xs font-bold text-slate-500">против</span>
              <div className="flex items-center gap-1.5 font-display text-base font-black text-rose-400 tabular-nums">
                {hud.enemyGems}
                <Gem className="h-4 w-4" />
              </div>
            </>
          )}
          {hud.isTrial && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-xs font-bold text-sky-300">Тест</span>
            </>
          )}
        </div>

        {/* Center: Countdown / Status banner */}
        <div className="flex flex-col items-center gap-1.5">
          {hud.countdown !== null && (
            <div
              className={`rounded-xl border-2 px-4 py-1.5 font-display text-base font-black tabular-nums comic-shadow-sm ${
                hud.countdownTeam === 0
                  ? 'border-emerald-300 bg-emerald-600/95 text-white'
                  : 'border-rose-300 bg-rose-600/95 text-white'
              }`}
            >
              {hud.countdownTeam === 0 ? 'Победа через' : 'Враг держит кристаллы:'} {hud.countdown} сек
            </div>
          )}
          {hud.stormWarning && (
            <div className="rounded-xl border-2 border-lime-300 bg-green-900/90 px-3 py-1 font-display text-xs font-extrabold text-lime-200">
              Осторожно: ядовитый дым!
            </div>
          )}
          {hud.stealthActive && (
            <div className="rounded-xl border-2 border-emerald-300 bg-emerald-950/90 px-3 py-1 font-display text-xs font-extrabold text-emerald-300">
              Невидимость активна
            </div>
          )}
          {hud.respawning && (
            <div className="rounded-xl border-2 border-amber-300 bg-slate-950/90 px-4 py-2 font-display text-sm font-extrabold text-amber-300 tabular-nums">
              Возрождение через {hud.respawnTimer.toFixed(1)} сек
            </div>
          )}
        </div>

        {/* Right: Audio & Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2C374D] bg-[#121926]/88 text-slate-100 hover:bg-[#1E293D] comic-shadow-sm"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Пауза"
            className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2C374D] bg-[#121926]/88 text-slate-100 hover:bg-[#1E293D] comic-shadow-sm"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Kill feed right */}
      {hud.killFeed.length > 0 && (
        <div className="my-auto ml-auto flex flex-col items-end gap-1.5">
          {hud.killFeed.map((entry) => (
            <div
              key={entry.id}
              className="rounded-lg bg-[#0F172A]/82 px-2.5 py-1 font-display text-xs font-bold"
              style={{ color: entry.color }}
            >
              {entry.text}
            </div>
          ))}
        </div>
      )}

      {/* Bottom Row */}
      <div className="flex items-end justify-between gap-4">
        {/* Touch Move Stick (mobile/narrow) */}
        <div
          className="pointer-events-auto flex h-24 w-24 items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/35 sm:hidden"
          onTouchStart={handleMoveStart}
          onTouchMove={handleMoveDrag}
          onTouchEnd={handleMoveEnd}
          onTouchCancel={handleMoveEnd}
        >
          <div className="h-10 w-10 rounded-full border-2 border-white/40 bg-white/20" />
        </div>

        {/* Desktop Player Status */}
        <div className="hidden items-center gap-4 rounded-xl border-2 border-[#2C374D] bg-[#121926]/88 px-4 py-2.5 backdrop-blur-sm sm:flex comic-shadow-sm">
          <img
            src={brawler.portrait}
            alt={brawler.name}
            referrerPolicy="no-referrer"
            className="h-11 w-11 rounded-lg border-2 border-slate-500 object-cover"
          />
          <div className="min-w-[160px]">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="font-display text-sm font-black text-white">{brawler.name}</span>
              <span className="text-emerald-400 tabular-nums">
                {hud.hp} / {hud.maxHp}
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-75"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <div className="mt-1 text-[11px] font-semibold text-slate-400">
              WASD — ходить · Мышь — огонь · Пробел — супер
            </div>
          </div>
        </div>

        {/* Action Buttons (Super + Touch Fire) */}
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onSuper}
            disabled={!superReady}
            className={`relative flex h-16 w-16 flex-col items-center justify-center rounded-full border-4 font-display text-[11px] font-black transition-transform sm:h-20 sm:w-20 ${
              superReady
                ? 'border-amber-200 bg-amber-400 text-slate-950 hover:scale-105 comic-shadow'
                : 'cursor-not-allowed border-slate-600 bg-slate-900/80 text-slate-400'
            }`}
          >
            <Sparkles className="h-5 w-5" />
            <span>СУПЕР</span>
            <span className="text-[10px] font-bold tabular-nums">
              {superReady ? 'Пробел' : `${Math.round(hud.superCharge * 100)}%`}
            </span>
          </button>

          <div
            className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-rose-300/60 bg-rose-600/50 sm:hidden"
            onTouchStart={handleAimStart}
            onTouchMove={handleAimDrag}
            onTouchEnd={handleAimEnd}
            onTouchCancel={handleAimEnd}
            onClick={onAutoFire}
          >
            <Crosshair className="h-8 w-8 text-white" />
          </div>
        </div>
      </div>
    </div>
  );
}
