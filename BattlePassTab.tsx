import { CheckCircle2, Coins, Crown, Gem, Gift, Lock, Zap } from 'lucide-react';
import { BRAWLER_MAP, BrawlerId } from '../game/brawlers';
import { DAILY_QUESTS, PASS_TIERS, PASS_XP_PER_TIER, PassTierDef, QuestDef } from '../game/pass';
import { DailyQuestState } from '../game/storage';

interface BattlePassTabProps {
  passXp: number;
  claimedPassTiers: number[];
  dailyQuests: DailyQuestState;
  selectedBrawlerId: BrawlerId;
  gems: number;
  onClaimTier: (tierDef: PassTierDef) => void;
  onClaimQuest: (quest: QuestDef) => void;
  onGoShop: () => void;
  shopActionLabel?: string;
}

export function BattlePassTab({
  passXp,
  claimedPassTiers,
  dailyQuests,
  selectedBrawlerId,
  gems,
  onClaimTier,
  onClaimQuest,
  onGoShop,
  shopActionLabel = 'Тратить гемы',
}: BattlePassTabProps) {
  const maxXp = PASS_TIERS[PASS_TIERS.length - 1].xpRequired;
  const clampedXp = Math.min(maxXp, passXp);
  const progressPct = Math.round((clampedXp / maxXp) * 100);
  const currentTier = PASS_TIERS.filter((t) => passXp >= t.xpRequired).length;
  const selectedBrawler = BRAWLER_MAP[selectedBrawlerId];
  const xpIntoNext = currentTier >= PASS_TIERS.length ? PASS_XP_PER_TIER : passXp % PASS_XP_PER_TIER;

  const getRewardIcon = (kind: PassTierDef['kind']) => {
    if (kind === 'coins') return <Coins className="h-6 w-6 text-emerald-400" />;
    if (kind === 'power_points') return <Zap className="h-6 w-6 text-fuchsia-300 fill-current" />;
    if (kind === 'gems') return <Gem className="h-6 w-6 text-violet-300" />;
    return <Gift className="h-6 w-6 text-amber-300" />;
  };

  return (
    <div className="flex flex-col gap-7">
      {/* Header summary */}
      <div className="flex flex-col gap-4 rounded-2xl border-2 border-amber-400/50 bg-[#1B2235] p-6 sm:flex-row sm:items-center sm:justify-between comic-shadow">
        <div className="flex flex-col gap-2 flex-1">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
            <Crown className="h-4 w-4" />
            Батл Пасс · Сезон 1 · {PASS_XP_PER_TIER} очков за уровень
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="font-display text-3xl font-black text-white tabular-nums">
              Уровень {currentTier} / {PASS_TIERS.length}
            </h2>
            <span className="text-sm font-bold text-slate-300 tabular-nums">
              {passXp} / {maxXp} очков · до след. ур.: {xpIntoNext}/{PASS_XP_PER_TIER}
            </span>
          </div>
          <div className="mt-1 h-3 w-full max-w-xl overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-xs font-semibold text-slate-400">
            Каждый уровень требует {PASS_XP_PER_TIER} очков пасса. Выполняй задания (например, убей 5 игроков — +200 очков) и играй матчи (+15 за игру, +20 за победу). Очки силы начисляются на выбранного бойца ({selectedBrawler.name}).
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div className="text-xs font-bold text-slate-400">Твои гемы</div>
            <div className="flex items-center justify-end gap-1.5 font-display text-2xl font-black text-violet-300 tabular-nums">
              <Gem className="h-5 w-5" />
              {gems}
            </div>
          </div>
          <button
            type="button"
            onClick={onGoShop}
            className="whitespace-nowrap rounded-xl bg-violet-500 px-4 py-2.5 font-display text-sm font-black text-white hover:bg-violet-400 comic-shadow-sm comic-btn-active"
          >
            {shopActionLabel}
          </button>
        </div>
      </div>

      {/* Reward track grid */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-black text-white">Награды пасса</h2>
          <span className="text-xs font-bold text-slate-400">
            Монеты · Очки силы · Гемы · Особенный ящик на 12 уровне
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {PASS_TIERS.map((tierDef) => {
            const unlocked = passXp >= tierDef.xpRequired;
            const claimed = claimedPassTiers.includes(tierDef.tier);
            const canClaim = unlocked && !claimed;

            return (
              <div
                key={tierDef.tier}
                className={`flex flex-col items-center justify-between gap-3 rounded-xl border-2 p-4 text-center transition-transform comic-shadow-sm ${
                  canClaim
                    ? 'border-amber-400 bg-[#252D42] -translate-y-0.5'
                    : claimed
                      ? 'border-emerald-500/40 bg-[#172421] opacity-85'
                      : 'border-[#2D394F] bg-[#171F2E]'
                }`}
              >
                <div className="w-full flex items-center justify-between text-xs font-bold tabular-nums">
                  <span className={unlocked ? 'text-amber-300' : 'text-slate-500'}>
                    Ур. {tierDef.tier}
                  </span>
                  <span className="text-slate-500">{tierDef.xpRequired}</span>
                </div>

                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900/70">
                  {getRewardIcon(tierDef.kind)}
                </div>

                <div className="font-display text-xs font-extrabold text-white">
                  {tierDef.label}
                </div>

                {claimed ? (
                  <div className="flex items-center gap-1 text-xs font-bold text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Получено
                  </div>
                ) : canClaim ? (
                  <button
                    type="button"
                    onClick={() => onClaimTier(tierDef)}
                    className="w-full whitespace-nowrap rounded-lg bg-amber-400 px-2 py-1.5 font-display text-xs font-black text-slate-950 hover:bg-amber-300 comic-btn-active"
                  >
                    Забрать
                  </button>
                ) : (
                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <Lock className="h-3 w-3" />
                    Закрыто
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Quests */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-black text-white">Задания на сегодня</h2>
          <span className="text-xs font-bold text-slate-400">
            Обновляются ежедневно в 00:00
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {DAILY_QUESTS.map((quest) => {
            const current = Math.min(quest.target, dailyQuests[quest.metric] || 0);
            const completed = current >= quest.target;
            const claimed = dailyQuests.claimedIds.includes(quest.id);
            const pct = Math.min(100, Math.round((current / quest.target) * 100));

            return (
              <div
                key={quest.id}
                className={`flex flex-col gap-3 rounded-xl border-2 p-5 comic-shadow-sm ${
                  completed && !claimed
                    ? 'border-amber-400 bg-[#222B3F]'
                    : claimed
                      ? 'border-[#263631] bg-[#161F1E] opacity-80'
                      : 'border-[#2D394F] bg-[#192233]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-display text-lg font-black text-white">{quest.title}</div>
                    <p className="text-sm text-slate-300">{quest.desc}</p>
                  </div>
                  <div className="shrink-0 text-right font-display text-sm font-black text-amber-300 tabular-nums">
                    +{quest.xpReward} XP
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-[width] duration-200 ${
                        completed ? 'bg-emerald-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-300 tabular-nums">
                    {current} / {quest.target}
                  </span>
                </div>

                <div className="flex justify-end">
                  {claimed ? (
                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      Выполнено
                    </span>
                  ) : completed ? (
                    <button
                      type="button"
                      onClick={() => onClaimQuest(quest)}
                      className="whitespace-nowrap rounded-lg bg-amber-400 px-4 py-2 font-display text-sm font-black text-slate-950 hover:bg-amber-300 comic-shadow-sm comic-btn-active"
                    >
                      Забрать +{quest.xpReward} очков
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500">В процессе</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
