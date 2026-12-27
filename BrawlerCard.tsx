import { ArrowUpCircle, Coins, Lock, Play, Trophy, Zap } from 'lucide-react';
import {
  BrawlerDefinition,
  MAX_LEVEL,
  getLevelMultiplier,
  getUpgradeRequirement,
} from '../game/brawlers';

interface BrawlerCardProps {
  brawler: BrawlerDefinition;
  unlocked: boolean;
  selected: boolean;
  level: number;
  powerPoints: number;
  trophies: number;
  coins: number;
  onSelect: () => void;
  onUpgrade: () => void;
  onTrial: () => void;
}

export function BrawlerCard({
  brawler,
  unlocked,
  selected,
  level,
  powerPoints,
  trophies,
  coins,
  onSelect,
  onUpgrade,
  onTrial,
}: BrawlerCardProps) {
  const req = getUpgradeRequirement(level);
  const hasEnoughPP = req ? powerPoints >= req.powerPoints : false;
  const hasEnoughCoins = req ? coins >= req.coins : false;
  const canUpgrade = unlocked && req !== null && hasEnoughPP && hasEnoughCoins;
  const ppProgress = req ? Math.min(100, Math.round((powerPoints / req.powerPoints) * 100)) : 100;
  const maxHp = Math.round(brawler.baseHp * getLevelMultiplier(level));

  return (
    <div
      className={`group flex flex-col overflow-hidden rounded-xl border-2 transition-transform duration-150 comic-shadow ${
        selected
          ? 'border-amber-400 bg-[#1F2A3E] -translate-y-0.5'
          : 'border-[#2D394F] bg-[#192233] hover:border-slate-500'
      }`}
    >
      {/* Portrait area */}
      <button
        type="button"
        onClick={unlocked ? onSelect : onTrial}
        className="relative aspect-square w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        style={{ background: brawler.rarityBg }}
      >
        <img
          src={brawler.portrait}
          alt={brawler.name}
          referrerPolicy="no-referrer"
          className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 ${
            !unlocked ? 'grayscale-[55%] brightness-75' : ''
          }`}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0D1320]/90 via-[#0D1320]/40 to-transparent" />

        {!unlocked && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/35">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-slate-500/80 bg-slate-900/85 text-slate-200">
              <Lock className="h-5 w-5" />
            </div>
          </div>
        )}

        <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
          <span className="font-display text-xl font-black tracking-tight text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]">
            {brawler.name}
          </span>
          {unlocked && (
            <span className="flex items-center gap-1 font-display text-sm font-bold text-amber-300 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              <Trophy className="h-3.5 w-3.5" />
              {trophies}
            </span>
          )}
        </div>
      </button>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <span style={{ color: brawler.rarityColor }}>{brawler.rarityLabel}</span>
          <span className="text-slate-400 tabular-nums">
            {brawler.role} · Ур. {level}/{MAX_LEVEL}
          </span>
        </div>

        <p className="text-sm leading-snug text-slate-300">{brawler.attackDesc}</p>

        {/* Power points progress bar */}
        {unlocked && (
          <div className="flex flex-col gap-1 border-t border-[#2A354B] pt-3">
            <div className="flex items-center justify-between text-xs font-bold tabular-nums">
              <span className="flex items-center gap-1 text-fuchsia-300">
                <Zap className="h-3.5 w-3.5 fill-current" />
                Очки силы
              </span>
              <span className={hasEnoughPP ? 'text-emerald-400' : 'text-slate-300'}>
                {req ? `${powerPoints} / ${req.powerPoints}` : 'Макс. уровень'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-[width] duration-200 ${
                  hasEnoughPP ? 'bg-emerald-400' : 'bg-fuchsia-400'
                }`}
                style={{ width: `${ppProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-auto grid grid-cols-2 gap-2 border-t border-[#2A354B] pt-3 text-xs text-slate-400">
          <div>
            <div>Здоровье</div>
            <div className="font-display text-sm font-extrabold text-white tabular-nums">{maxHp}</div>
          </div>
          <div>
            <div>Атака</div>
            <div className="font-display text-sm font-extrabold text-amber-300 tabular-nums">
              {brawler.attackDamageLabel}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          {unlocked ? (
            <>
              <button
                type="button"
                onClick={onSelect}
                className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 font-display text-sm font-extrabold transition-colors comic-shadow-sm comic-btn-active ${
                  selected
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                }`}
              >
                {selected ? 'Выбран' : 'Выбрать'}
              </button>
              {req && (
                <button
                  type="button"
                  onClick={onUpgrade}
                  disabled={!canUpgrade}
                  title={
                    !hasEnoughPP
                      ? `Нужно ${req.powerPoints} очков силы`
                      : !hasEnoughCoins
                        ? `Нужно ${req.coins} монет`
                        : `Улучшить до ур. ${level + 1}`
                  }
                  className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-3 py-2 font-display text-sm font-bold tabular-nums transition-colors ${
                    canUpgrade
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 comic-shadow-sm comic-btn-active'
                      : 'cursor-not-allowed bg-[#263248] text-slate-500'
                  }`}
                >
                  {canUpgrade ? (
                    <ArrowUpCircle className="h-4 w-4" />
                  ) : (
                    <Coins className="h-3.5 w-3.5" />
                  )}
                  {req.coins}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onTrial}
              className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#2A3750] px-3 py-2 font-display text-sm font-bold text-slate-100 transition-colors hover:bg-[#344462] comic-shadow-sm comic-btn-active"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Тест в бою
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
