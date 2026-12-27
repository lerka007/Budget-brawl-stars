import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Coins,
  Crown,
  Gem,
  Gift,
  Package,
  Play,
  ShoppingBag,
  Skull,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BattleHUD } from './components/BattleHUD';
import { BattlePassTab } from './components/BattlePassTab';
import { BrawlerCard } from './components/BrawlerCard';
import { CrateModal, CrateReward, PowerPointDrop } from './components/CrateModal';
import { LoadingScreen } from './components/LoadingScreen';
import { MatchSummaryModal } from './components/MatchSummaryModal';
import { sound } from './game/audio';
import {
  BRAWLERS,
  BRAWLER_MAP,
  BrawlerId,
  MAX_LEVEL,
  UPGRADE_REQUIREMENTS,
  getLevelMultiplier,
  getUpgradeRequirement,
} from './game/brawlers';
import { BrawlEngine } from './game/engine';
import {
  DAILY_QUESTS,
  MEGA_BOX_GEM_COST,
  PASS_TIERS,
  PassTierDef,
  QuestDef,
  SPECIAL_BOX_GEM_COST,
} from './game/pass';
import {
  MEGA_BOX_COST,
  MEGA_BOX_DAILY_LIMIT,
  PlayerProgress,
  SMALL_BOX_COST,
  SMALL_BOX_DAILY_LIMIT,
  loadProgress,
  normalizeDailyQuests,
  normalizeDailyShop,
  saveProgress,
} from './game/storage';
import { AppScreen, GameMode, HudSnapshot, LobbyTab, MatchResult } from './game/types';

function InvertedTriangleDiagram() {
  return (
    <svg
      viewBox="0 0 120 56"
      className="h-12 w-24 shrink-0"
      aria-label="Схема атаки обратным треугольником"
    >
      <polygon
        points="16,8 16,48 108,28"
        fill="rgba(168, 85, 247, 0.24)"
        stroke="#C084FC"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {[8, 18, 28, 38, 48].map((y) => (
        <line
          key={y}
          x1="16"
          y1={y}
          x2="106"
          y2="28"
          stroke="#FACC15"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          opacity="0.7"
        />
      ))}
      <circle cx="16" cy="8" r="3" fill="#E9D5FF" />
      <circle cx="16" cy="28" r="3" fill="#E9D5FF" />
      <circle cx="16" cy="48" r="3" fill="#E9D5FF" />
      <circle cx="108" cy="28" r="4.5" fill="#FACC15" stroke="#0F172A" strokeWidth="1.5" />
    </svg>
  );
}

const MODE_INFO: Record<
  GameMode,
  {
    name: string;
    mapName: string;
    subtitle: string;
    rules: { title: string; text: string }[];
  }
> = {
  showdown: {
    name: 'Столкновение',
    mapName: 'Пустынный двор',
    subtitle: '6 бойцов каждый сам за себя',
    rules: [
      {
        title: 'Сбор банок',
        text: 'Разбивай деревянные ящики на арене, чтобы подбирать зелёные банки (+10% к здоровью и урону).',
      },
      {
        title: 'Бой и кусты',
        text: 'Прячься в кустах, используй стены как укрытие и выбивай соперников своей атакой и супером.',
      },
      {
        title: 'Ядовитый дым и победа',
        text: 'Кольцо дыма постепенно сжимается к центру. Побеждает последний выживший боец (топ-2 даёт кубки).',
      },
    ],
  },
  gemgrab: {
    name: 'Захват кристаллов',
    mapName: 'Кристальная шахта',
    subtitle: 'Командный бой 3 на 3',
    rules: [
      {
        title: 'Шахта в центре',
        text: 'Каждые несколько секунд из центра карты вылетают фиолетовые кристаллы.',
      },
      {
        title: 'Охота на носителя',
        text: 'При гибели боец роняет все собранные кристаллы. Прикрывай союзников и возрождайся через 3.5 сек.',
      },
      {
        title: 'Условие победы',
        text: 'Собери командой 10 кристаллов и удерживай их 10 секунд до конца обратного отсчёта.',
      },
    ],
  },
};

export function App() {
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [screen, setScreen] = useState<AppScreen>('LOBBY');
  const [tab, setTab] = useState<LobbyTab>('play');
  const [mode, setMode] = useState<GameMode>('showdown');
  const [activeMatch, setActiveMatch] = useState<{
    mode: GameMode;
    brawlerId: BrawlerId;
    isTrial: boolean;
  }>({
    mode: 'showdown',
    brawlerId: progress.selectedBrawler,
    isTrial: false,
  });
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [crateReward, setCrateReward] = useState<CrateReward | null>(null);
  const [showLoading, setShowLoading] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BrawlEngine | null>(null);
  const shopCratesRef = useRef<HTMLDivElement | null>(null);
  const shopPassRef = useRef<HTMLDivElement | null>(null);
  const [scrollTarget, setScrollTarget] = useState<'crates' | 'pass' | null>(null);

  useEffect(() => {
    if (tab === 'boxes' && scrollTarget) {
      const targetEl = scrollTarget === 'pass' ? shopPassRef.current : shopCratesRef.current;
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setScrollTarget(null);
    }
  }, [tab, scrollTarget]);

  const openShopAt = (target: 'crates' | 'pass') => {
    setTab('boxes');
    setScrollTarget(target);
  };

  useEffect(() => {
    sound.setMuted(progress.muted);
    saveProgress(progress);
  }, [progress]);

  // Mount / destroy Canvas game engine when entering/leaving battle
  useEffect(() => {
    if (screen !== 'PLAYING' && screen !== 'PAUSED') {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      return;
    }

    if (!engineRef.current && canvasRef.current) {
      const brawlerLevel = activeMatch.isTrial ? 1 : progress.levels[activeMatch.brawlerId] || 1;
      const engine = new BrawlEngine(
        canvasRef.current,
        {
          mode: activeMatch.mode,
          brawlerId: activeMatch.brawlerId,
          brawlerLevel,
          isTrial: activeMatch.isTrial,
        },
        {
          onHudUpdate: (snapshot) => setHud(snapshot),
          onMatchEnd: (result) => {
            setMatchResult(result);
            setScreen('MATCH_END');
            if (!result.isTrial) {
              setProgress((prev) => {
                const nextTrophies = { ...prev.trophies };
                nextTrophies[result.brawlerId] = Math.max(
                  0,
                  (nextTrophies[result.brawlerId] || 0) + result.trophiesDelta
                );
                const totalTrophies = Object.values(nextTrophies).reduce((a, b) => a + b, 0);
                const freshQuests = normalizeDailyQuests(prev.dailyQuests);
                const matchXp = 15 + (result.won ? 20 : 0);
                return {
                  ...prev,
                  coins: prev.coins + result.coinsEarned,
                  trophies: nextTrophies,
                  totalTrophies,
                  passXp: prev.passXp + matchXp,
                  dailyQuests: {
                    ...freshQuests,
                    matches: freshQuests.matches + 1,
                    wins: freshQuests.wins + (result.won ? 1 : 0),
                    kills: freshQuests.kills + result.kills,
                    gemgrab_matches:
                      freshQuests.gemgrab_matches + (result.mode === 'gemgrab' ? 1 : 0),
                  },
                  wins: prev.wins + (result.won ? 1 : 0),
                  matches: prev.matches + 1,
                  kills: prev.kills + result.kills,
                };
              });
            }
          },
          onPauseRequest: () => {
            setScreen((prev) => (prev === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
          },
        }
      );
      engineRef.current = engine;
      engine.start();
    }

    if (engineRef.current) {
      engineRef.current.setPaused(screen === 'PAUSED');
    }
  }, [screen, activeMatch, progress.levels]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const selectedBrawler = BRAWLER_MAP[progress.selectedBrawler] || BRAWLERS[0];
  const selectedLevel = progress.levels[selectedBrawler.id] || 1;
  const selectedPP = progress.powerPoints[selectedBrawler.id] || 0;
  const selectedReq = getUpgradeRequirement(selectedLevel);
  const selectedCanUpgrade =
    selectedReq !== null && selectedPP >= selectedReq.powerPoints && progress.coins >= selectedReq.coins;
  const selectedPpPct = selectedReq
    ? Math.min(100, Math.round((selectedPP / selectedReq.powerPoints) * 100))
    : 100;
  const selectedHp = Math.round(selectedBrawler.baseHp * getLevelMultiplier(selectedLevel));
  const lockedBrawlers = BRAWLERS.filter((b) => !progress.unlocked.includes(b.id));

  const dailyShop = normalizeDailyShop(progress.dailyShop);
  const dailyQuests = normalizeDailyQuests(progress.dailyQuests);
  const smallLeft = Math.max(0, SMALL_BOX_DAILY_LIMIT - dailyShop.smallBought);
  const megaLeft = Math.max(0, MEGA_BOX_DAILY_LIMIT - dailyShop.megaBought);

  const unclaimedPassCount = PASS_TIERS.filter(
    (t) => progress.passXp >= t.xpRequired && !progress.claimedPassTiers.includes(t.tier)
  ).length;
  const unclaimedQuestCount = DAILY_QUESTS.filter(
    (q) =>
      (dailyQuests[q.metric] || 0) >= q.target && !dailyQuests.claimedIds.includes(q.id)
  ).length;
  const unclaimedTotal = unclaimedPassCount + unclaimedQuestCount;

  const startMatch = (targetMode: GameMode, brawlerId: BrawlerId, isTrial = false) => {
    sound.unlock();
    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
    }
    setMatchResult(null);
    setHud(null);
    setActiveMatch({ mode: targetMode, brawlerId, isTrial });
    setScreen('PLAYING');
  };

  const toggleMute = () => {
    setProgress((prev) => ({ ...prev, muted: !prev.muted }));
  };

  const handleSelectBrawler = (id: BrawlerId) => {
    sound.unlock();
    setProgress((prev) => ({ ...prev, selectedBrawler: id }));
  };

  const handleUpgrade = (id: BrawlerId) => {
    sound.unlock();
    setProgress((prev) => {
      const lvl = prev.levels[id] || 1;
      const req = getUpgradeRequirement(lvl);
      const currentPP = prev.powerPoints[id] || 0;
      if (!req || currentPP < req.powerPoints || prev.coins < req.coins) return prev;
      sound.pickup('gem');
      return {
        ...prev,
        coins: prev.coins - req.coins,
        levels: { ...prev.levels, [id]: lvl + 1 },
        powerPoints: { ...prev.powerPoints, [id]: currentPP - req.powerPoints },
      };
    });
  };

  const openCrate = (
    tier: 'small' | 'mega' | 'special',
    payment: 'coins' | 'gems' | 'free' = 'coins'
  ) => {
    sound.unlock();
    const todayShop = normalizeDailyShop(progress.dailyShop);

    let coinCost = 0;
    let gemCost = 0;
    if (payment === 'coins') {
      if (tier === 'small') {
        if (todayShop.smallBought >= SMALL_BOX_DAILY_LIMIT) return;
        coinCost = SMALL_BOX_COST;
      } else if (tier === 'mega') {
        if (todayShop.megaBought >= MEGA_BOX_DAILY_LIMIT) return;
        coinCost = MEGA_BOX_COST;
      } else {
        return;
      }
      if (progress.coins < coinCost) return;
    } else if (payment === 'gems') {
      gemCost = tier === 'mega' ? MEGA_BOX_GEM_COST : SPECIAL_BOX_GEM_COST;
      if (progress.gems < gemCost) return;
    }

    const boxName =
      tier === 'small'
        ? 'Маленький ящик'
        : tier === 'mega'
          ? 'Мегаящик'
          : 'Особенный ящик';
    const rareLocked = BRAWLERS.filter(
      (b) => !progress.unlocked.includes(b.id) && b.rarity === 'rare'
    );
    const epicLocked = BRAWLERS.filter(
      (b) => !progress.unlocked.includes(b.id) && b.rarity === 'epic'
    );
    const mythicLocked = BRAWLERS.filter(
      (b) => !progress.unlocked.includes(b.id) && b.rarity === 'mythic'
    );
    const legLocked = BRAWLERS.filter(
      (b) => !progress.unlocked.includes(b.id) && b.rarity === 'legendary'
    );
    const highLocked = [...mythicLocked, ...legLocked];
    const allLocked = [...highLocked, ...epicLocked, ...rareLocked];

    let unlockedBrawler = undefined as (typeof BRAWLERS)[number] | undefined;
    const nextUnlocked = [...progress.unlocked];
    const roll = Math.random() * 100;

    if (tier === 'small') {
      if (roll < 1.5 && legLocked.length > 0) {
        unlockedBrawler = legLocked[Math.floor(Math.random() * legLocked.length)];
      } else if (roll < 4.5 && mythicLocked.length > 0) {
        unlockedBrawler = mythicLocked[Math.floor(Math.random() * mythicLocked.length)];
      } else if (roll < 14.5 && epicLocked.length > 0) {
        unlockedBrawler = epicLocked[Math.floor(Math.random() * epicLocked.length)];
      } else if (roll < 49.5 && rareLocked.length > 0) {
        unlockedBrawler = rareLocked[Math.floor(Math.random() * rareLocked.length)];
      }
    } else if (tier === 'mega') {
      if (roll < 50 && highLocked.length > 0) {
        if (mythicLocked.length > 0 && legLocked.length > 0) {
          unlockedBrawler =
            roll < 32
              ? mythicLocked[Math.floor(Math.random() * mythicLocked.length)]
              : legLocked[Math.floor(Math.random() * legLocked.length)];
        } else {
          unlockedBrawler = highLocked[Math.floor(Math.random() * highLocked.length)];
        }
      } else if (roll >= 50 && roll < 68 && epicLocked.length > 0) {
        unlockedBrawler = epicLocked[Math.floor(Math.random() * epicLocked.length)];
      } else if (roll >= 68 && roll < 90 && rareLocked.length > 0) {
        unlockedBrawler = rareLocked[Math.floor(Math.random() * rareLocked.length)];
      }
    } else {
      // Особенный ящик: гарантированно Мифический или Лега (если остались), иначе любой закрытый!
      if (highLocked.length > 0) {
        unlockedBrawler = highLocked[Math.floor(Math.random() * highLocked.length)];
      } else if (allLocked.length > 0) {
        unlockedBrawler = allLocked[Math.floor(Math.random() * allLocked.length)];
      }
    }

    if (unlockedBrawler) {
      nextUnlocked.push(unlockedBrawler.id);
    }

    const eligible = nextUnlocked.filter((id) => (progress.levels[id] || 1) < MAX_LEVEL);
    const pool = eligible.length > 0 ? eligible : nextUnlocked;
    const shuffledPool = [...pool].sort(() => Math.random() - 0.5);
    const targetCount =
      tier === 'small'
        ? Math.min(shuffledPool.length, 1 + Math.floor(Math.random() * 2))
        : tier === 'mega'
          ? Math.min(shuffledPool.length, 2 + Math.floor(Math.random() * 3))
          : Math.min(shuffledPool.length, 3 + Math.floor(Math.random() * 2));
    const chosenIds = shuffledPool.slice(0, Math.max(1, targetCount));

    const ppDrops: PowerPointDrop[] = chosenIds.map((id) => ({
      brawlerId: id,
      amount:
        tier === 'small'
          ? 12 + Math.floor(Math.random() * 21)
          : tier === 'mega'
            ? 40 + Math.floor(Math.random() * 56)
            : 85 + Math.floor(Math.random() * 76),
    }));

    const coinsBonus =
      tier === 'small'
        ? 15 + Math.floor(Math.random() * 26)
        : tier === 'mega'
          ? 60 + Math.floor(Math.random() * 71)
          : 120 + Math.floor(Math.random() * 101);

    const reward: CrateReward = {
      boxName,
      unlockedBrawler,
      powerPoints: ppDrops,
      coinsBonus,
    };

    setProgress((prev) => {
      const freshDaily = normalizeDailyShop(prev.dailyShop);
      const freshQuests = normalizeDailyQuests(prev.dailyQuests);
      const nextPP = { ...prev.powerPoints };
      for (const drop of ppDrops) {
        nextPP[drop.brawlerId] = (nextPP[drop.brawlerId] || 0) + drop.amount;
      }
      return {
        ...prev,
        coins: prev.coins - coinCost + coinsBonus,
        gems: prev.gems - gemCost,
        unlocked: unlockedBrawler
          ? Array.from(new Set<BrawlerId>([...prev.unlocked, unlockedBrawler.id]))
          : prev.unlocked,
        selectedBrawler: unlockedBrawler ? unlockedBrawler.id : prev.selectedBrawler,
        powerPoints: nextPP,
        dailyShop: {
          date: freshDaily.date,
          smallBought:
            payment === 'coins' && tier === 'small'
              ? freshDaily.smallBought + 1
              : freshDaily.smallBought,
          megaBought:
            payment === 'coins' && tier === 'mega'
              ? freshDaily.megaBought + 1
              : freshDaily.megaBought,
        },
        dailyQuests: {
          ...freshQuests,
          boxes: freshQuests.boxes + 1,
        },
        boxesOpened: prev.boxesOpened + 1,
      };
    });

    setCrateReward(reward);
  };

  const handleClaimQuest = (quest: QuestDef) => {
    sound.unlock();
    sound.pickup('gem');
    setProgress((prev) => {
      const freshQuests = normalizeDailyQuests(prev.dailyQuests);
      if (
        freshQuests.claimedIds.includes(quest.id) ||
        (freshQuests[quest.metric] || 0) < quest.target
      ) {
        return prev;
      }
      return {
        ...prev,
        passXp: prev.passXp + quest.xpReward,
        dailyQuests: {
          ...freshQuests,
          claimedIds: [...freshQuests.claimedIds, quest.id],
        },
      };
    });
  };

  const handleClaimPassTier = (tierDef: PassTierDef) => {
    sound.unlock();
    if (progress.passXp < tierDef.xpRequired || progress.claimedPassTiers.includes(tierDef.tier)) {
      return;
    }

    if (tierDef.kind === 'special_box') {
      setProgress((prev) => ({
        ...prev,
        claimedPassTiers: [...prev.claimedPassTiers, tierDef.tier],
      }));
      openCrate('special', 'free');
      return;
    }

    sound.pickup(tierDef.kind === 'gems' ? 'gem' : 'cube');
    setProgress((prev) => {
      if (prev.passXp < tierDef.xpRequired || prev.claimedPassTiers.includes(tierDef.tier)) {
        return prev;
      }
      const next = {
        ...prev,
        claimedPassTiers: [...prev.claimedPassTiers, tierDef.tier],
      };
      if (tierDef.kind === 'coins') {
        next.coins = prev.coins + tierDef.amount;
      } else if (tierDef.kind === 'gems') {
        next.gems = prev.gems + tierDef.amount;
      } else if (tierDef.kind === 'power_points') {
        next.powerPoints = {
          ...prev.powerPoints,
          [prev.selectedBrawler]: (prev.powerPoints[prev.selectedBrawler] || 0) + tierDef.amount,
        };
      }
      return next;
    });
  };

  if (screen === 'PLAYING' || screen === 'PAUSED') {
    return (
      <div className="relative h-screen w-screen overflow-hidden bg-[#1D2618]">
        <canvas ref={canvasRef} className="block h-full w-full cursor-crosshair" />

        {hud && (
          <BattleHUD
            hud={hud}
            muted={progress.muted}
            onToggleMute={toggleMute}
            onPause={() => setScreen('PAUSED')}
            onSuper={() => engineRef.current?.triggerSuper()}
            onAutoFire={() => engineRef.current?.triggerAutoFire()}
            onMoveStick={(x, y) => engineRef.current?.setMoveStick(x, y)}
            onAimStick={(x, y, active) => engineRef.current?.setAimStick(x, y, active)}
          />
        )}

        {screen === 'PAUSED' && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090D16]/75 p-4 backdrop-blur-sm">
            <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border-2 border-[#34425E] bg-[#161E2E] p-7 text-center comic-shadow">
              <h2 className="font-display text-3xl font-black text-white">Пауза</h2>
              <p className="text-sm text-slate-300">
                {MODE_INFO[activeMatch.mode].name} · {BRAWLER_MAP[activeMatch.brawlerId].name}
              </p>
              <button
                type="button"
                onClick={() => setScreen('PLAYING')}
                className="w-full whitespace-nowrap rounded-xl bg-amber-400 px-5 py-3 font-display text-base font-black text-slate-950 hover:bg-amber-300 comic-shadow-sm comic-btn-active"
              >
                Продолжить
              </button>
              <button
                type="button"
                onClick={() => startMatch(activeMatch.mode, activeMatch.brawlerId, activeMatch.isTrial)}
                className="w-full whitespace-nowrap rounded-xl bg-[#273247] px-5 py-3 font-display text-base font-bold text-slate-100 hover:bg-[#33415C] comic-shadow-sm comic-btn-active"
              >
                Начать заново
              </button>
              <button
                type="button"
                onClick={() => setScreen('LOBBY')}
                className="w-full whitespace-nowrap rounded-xl bg-rose-950/80 px-5 py-2.5 font-display text-sm font-bold text-rose-200 hover:bg-rose-900"
              >
                Выйти в лобби
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121826] text-slate-100">
      {/* Subtle geometric backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 12%, rgba(250,204,21,0.14), transparent 36%), radial-gradient(circle at 86% 24%, rgba(56,189,248,0.12), transparent 38%)',
        }}
      />

      {/* Top Bar Contract: 3 clean zones */}
      <header className="sticky top-0 z-30 border-b border-[#253046] bg-[#121826]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-5 py-4">
          {/* Zone 1: Single-line Brand wordmark */}
          <button
            type="button"
            onClick={() => setTab('play')}
            className="whitespace-nowrap shrink-0 font-display text-xl font-black tracking-tight text-white hover:text-amber-300 transition-colors"
          >
            Бюджетный Brawl Stars
          </button>

          {/* Zone 2: Clean nav links with clear Battle Pass and Shop buttons */}
          <nav className="flex items-center gap-3 sm:gap-5 text-sm font-bold">
            {(
              [
                ['play', 'Бой'],
                ['brawlers', `Бойцы (${progress.unlocked.length}/${BRAWLERS.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`whitespace-nowrap shrink-0 border-b-2 pb-1 transition-colors ${
                  tab === id
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => openShopAt('crates')}
              className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border-2 px-3 py-1.5 font-display text-sm font-extrabold transition-colors comic-shadow-sm comic-btn-active ${
                tab === 'boxes'
                  ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                  : 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              Магазин
            </button>
            <button
              type="button"
              onClick={() => openShopAt('pass')}
              className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border-2 border-violet-400/70 bg-violet-500/15 px-3 py-1.5 font-display text-sm font-extrabold text-violet-300 transition-colors hover:bg-violet-500/25 comic-shadow-sm comic-btn-active"
            >
              <Crown className="h-4 w-4" />
              Батл Пасс
              {unclaimedTotal > 0 && (
                <span className="ml-0.5 text-amber-300 tabular-nums">({unclaimedTotal})</span>
              )}
            </button>
          </nav>

          {/* Zone 3: Compact currency + mute + primary Play button */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden items-center gap-2.5 text-sm font-extrabold tabular-nums lg:flex">
              <span className="flex items-center gap-1 text-amber-300">
                <Trophy className="h-4 w-4" />
                {progress.totalTrophies}
              </span>
              <span className="text-slate-600">·</span>
              <span className="flex items-center gap-1 text-emerald-400">
                <Coins className="h-4 w-4" />
                {progress.coins}
              </span>
              <span className="text-slate-600">·</span>
              <span className="flex items-center gap-1 text-violet-300">
                <Gem className="h-4 w-4" />
                {progress.gems}
              </span>
            </div>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={progress.muted ? 'Включить звук' : 'Выключить звук'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2D394F] bg-[#1A2334] text-slate-200 hover:bg-[#232F46]"
            >
              {progress.muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => startMatch(mode, selectedBrawler.id, false)}
              className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-amber-400 px-4 py-2 font-display text-sm font-black text-slate-950 transition-colors hover:bg-amber-300 comic-shadow-sm comic-btn-active"
            >
              <Play className="h-4 w-4 fill-current" />
              Играть
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 py-8">
        {tab === 'play' && (
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Left: Featured Selected Brawler */}
            <section className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#2D394F] bg-[#192233] lg:col-span-5 comic-shadow">
              <div
                className="relative aspect-[4/3] w-full overflow-hidden"
                style={{ background: selectedBrawler.rarityBg }}
              >
                <img
                  src={selectedBrawler.portrait}
                  alt={selectedBrawler.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#192233] via-[#192233]/55 to-transparent" />
                <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-3">
                  <div>
                    <div
                      className="text-xs font-extrabold uppercase tracking-wider"
                      style={{ color: selectedBrawler.rarityColor }}
                    >
                      {selectedBrawler.rarityLabel} · {selectedBrawler.role}
                    </div>
                    <h1 className="font-display text-4xl font-black tracking-tight text-white">
                      {selectedBrawler.name}
                    </h1>
                  </div>
                  <div className="text-right font-display font-black text-amber-300 tabular-nums">
                    <div className="text-xs font-bold text-slate-300">
                      Ур. {selectedLevel}/{MAX_LEVEL}
                    </div>
                    <div className="flex items-center gap-1 text-xl">
                      <Trophy className="h-4 w-4" />
                      {progress.trophies[selectedBrawler.id] || 0}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-5 p-6">
                <p className="text-base leading-relaxed text-slate-300">{selectedBrawler.tagline}</p>

                {/* Attack details */}
                <div className="flex items-center justify-between gap-4 border-t border-[#2A354B] pt-4">
                  <div className="flex-1">
                    <div className="text-xs font-bold text-slate-400">
                      Атака · {selectedBrawler.attackDamageLabel}
                    </div>
                    <div className="font-display text-lg font-extrabold text-white">
                      {selectedBrawler.attackName}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-300">{selectedBrawler.attackDesc}</p>
                  </div>
                  {selectedBrawler.id === 'shuli' && <InvertedTriangleDiagram />}
                </div>

                {/* Super details */}
                <div className="border-t border-[#2A354B] pt-4">
                  <div className="text-xs font-bold text-amber-300">Супер (Пробел)</div>
                  <div className="font-display text-lg font-extrabold text-white">
                    {selectedBrawler.superName}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-300">{selectedBrawler.superDesc}</p>
                </div>

                {/* Power points progress + Upgrade / Switch */}
                <div className="mt-auto flex flex-col gap-3 border-t border-[#2A354B] pt-4">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                      <span className="flex items-center gap-1 text-fuchsia-300">
                        <Zap className="h-3.5 w-3.5 fill-current" />
                        Очки силы (ур. {selectedLevel} → {Math.min(MAX_LEVEL, selectedLevel + 1)})
                      </span>
                      <span className="text-slate-200">
                        {selectedReq ? `${selectedPP} / ${selectedReq.powerPoints}` : 'Макс. уровень'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          selectedReq && selectedPP >= selectedReq.powerPoints
                            ? 'bg-emerald-400'
                            : 'bg-fuchsia-400'
                        }`}
                        style={{ width: `${selectedPpPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm text-slate-400 tabular-nums">
                      Здоровье: <strong className="text-white">{selectedHp}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedReq && (
                        <button
                          type="button"
                          onClick={() => handleUpgrade(selectedBrawler.id)}
                          disabled={!selectedCanUpgrade}
                          className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 font-display text-sm font-bold tabular-nums ${
                            selectedCanUpgrade
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 comic-shadow-sm comic-btn-active'
                              : 'cursor-not-allowed bg-[#253147] text-slate-500'
                          }`}
                        >
                          <ArrowUpCircle className="h-4 w-4" />
                          Ур. +1 ({selectedReq.coins})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setTab('brawlers')}
                        className="whitespace-nowrap rounded-lg bg-[#273247] px-4 py-2 font-display text-sm font-bold text-slate-100 hover:bg-[#33415C]"
                      >
                        Сменить бойца
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Right: Giant Play CTA, Mode Selection & Rules Breakdown */}
            <section className="flex flex-col gap-6 lg:col-span-7">
              {/* Prominent Play & Shop CTA at top (always above the fold) */}
              <div className="flex flex-col gap-4 rounded-2xl border-2 border-amber-400/60 bg-[#1F293B] p-6 sm:flex-row sm:items-center sm:justify-between comic-shadow">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    {MODE_INFO[mode].name} · {selectedBrawler.name}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-display text-lg font-black tabular-nums">
                    <span className="text-white">Побед: {progress.wins}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-amber-300">Матчей: {progress.matches}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-emerald-400">Ящики: {progress.boxesOpened}</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-400 tabular-nums">
                    В магазине сегодня: {smallLeft} мал. · {megaLeft} мега
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('boxes')}
                    className="flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 border-emerald-400 bg-emerald-500/20 px-6 py-4 font-display text-lg font-black text-emerald-300 transition-colors hover:bg-emerald-500/30 comic-shadow comic-btn-active"
                  >
                    <ShoppingBag className="h-5 w-5" />
                    Магазин
                  </button>
                  <button
                    type="button"
                    onClick={() => startMatch(mode, selectedBrawler.id, false)}
                    className="flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-amber-400 px-10 py-4 font-display text-2xl font-black text-slate-950 transition-colors hover:bg-amber-300 comic-shadow comic-btn-active"
                  >
                    <Play className="h-7 w-7 fill-current" />
                    Играть
                  </button>
                </div>
              </div>

              {/* Mode selector segmented buttons */}
              <div className="flex flex-col gap-3">
                <div className="text-sm font-bold text-slate-400">Режим игры</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['showdown', Skull, 'border-emerald-400 bg-[#1B2D26]', 'text-emerald-400'],
                      ['gemgrab', Gem, 'border-fuchsia-400 bg-[#271C36]', 'text-fuchsia-300'],
                    ] as const
                  ).map(([mId, Icon, activeCls, iconCls]) => {
                    const info = MODE_INFO[mId];
                    const active = mode === mId;
                    return (
                      <button
                        key={mId}
                        type="button"
                        onClick={() => setMode(mId)}
                        className={`flex items-start gap-3.5 rounded-xl border-2 p-4 text-left transition-all comic-shadow-sm ${
                          active
                            ? activeCls
                            : 'border-[#2D394F] bg-[#192233] hover:border-slate-500'
                        }`}
                      >
                        <Icon className={`mt-0.5 h-6 w-6 shrink-0 ${active ? iconCls : 'text-slate-400'}`} />
                        <div>
                          <div className="font-display text-lg font-black text-white">{info.name}</div>
                          <div className="text-xs font-semibold text-slate-400">
                            {info.mapName} · {info.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mechanics & Victory Rules */}
              <div className="flex-1 rounded-2xl border-2 border-[#2D394F] bg-[#192233] p-6 comic-shadow">
                <h2 className="font-display text-2xl font-black text-white">
                  Как проходит «{MODE_INFO[mode].name}»
                </h2>
                <div className="mt-4 divide-y divide-[#2A354B]">
                  {MODE_INFO[mode].rules.map((rule, idx) => (
                    <div key={rule.title} className="flex gap-4 py-3.5 first:pt-0 last:pb-0">
                      <span className="font-display text-lg font-black text-amber-400 tabular-nums">
                        0{idx + 1}.
                      </span>
                      <div>
                        <div className="font-display text-base font-extrabold text-white">
                          {rule.title}
                        </div>
                        <p className="mt-0.5 text-sm leading-relaxed text-slate-300">{rule.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#2A354B] pt-4 text-xs font-bold text-slate-400">
                  <span>Управление: WASD / стрелки</span>
                  <span>·</span>
                  <span>Стрельба: мышь или клик</span>
                  <span>·</span>
                  <span>Супер: Пробел / ПКМ</span>
                </div>
              </div>
            </section>
          </div>
        )}

        {tab === 'brawlers' && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-black text-white">Бойцы</h1>
                <p className="mt-1 text-sm text-slate-400">
                  Начинающий: Шули · Нередкие: Бурли, Косяра · Эпический: Емза · Мифические: Супер нова, Мелоди · Лега: Лиун
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="text-sm font-bold text-emerald-400 tabular-nums">
                  Открыто {progress.unlocked.length} из {BRAWLERS.length} · Любого закрытого можно проверить в «Тест в бою»
                </div>
                <button
                  type="button"
                  onClick={() => setTab('boxes')}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border-2 border-emerald-400 bg-emerald-500/20 px-4 py-2 font-display text-sm font-black text-emerald-300 hover:bg-emerald-500/30 comic-shadow-sm comic-btn-active"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Магазин ящиков
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {BRAWLERS.map((b) => (
                <BrawlerCard
                  key={b.id}
                  brawler={b}
                  unlocked={progress.unlocked.includes(b.id)}
                  selected={progress.selectedBrawler === b.id}
                  level={progress.levels[b.id] || 1}
                  powerPoints={progress.powerPoints[b.id] || 0}
                  trophies={progress.trophies[b.id] || 0}
                  coins={progress.coins}
                  onSelect={() => handleSelectBrawler(b.id)}
                  onUpgrade={() => handleUpgrade(b.id)}
                  onTrial={() => startMatch(mode, b.id, true)}
                />
              ))}
            </div>
          </div>
        )}

        {tab === 'boxes' && (
          <div className="flex flex-col gap-7">
            <div ref={shopCratesRef} className="scroll-mt-24 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-black text-white">Магазин боксов</h1>
                <p className="mt-1 text-sm text-slate-400">
                  {lockedBrawlers.length > 0
                    ? `Из ящиков падают очки силы, монеты и бойцы. Осталось открыть: ${lockedBrawlers.map((b) => b.name).join(', ')}`
                    : 'Все 7 бойцов открыты! Собирай очки силы и монеты, чтобы докачать их до 11 уровня.'}
                </p>
              </div>
              <div className="flex items-center gap-4 font-display text-xl font-black tabular-nums">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <Coins className="h-5 w-5" />
                  {progress.coins}
                </span>
                <span className="text-slate-600">·</span>
                <span className="flex items-center gap-1.5 text-violet-300">
                  <Gem className="h-5 w-5" />
                  {progress.gems}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Small box: 10/day for coins */}
              <div className="flex flex-col justify-between gap-5 rounded-2xl border-2 border-[#2D394F] bg-[#192233] p-6 comic-shadow">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400 tabular-nums">
                      Лимит: {smallLeft} / {SMALL_BOX_DAILY_LIMIT} сегодня
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-black text-white">
                      Маленький ящик
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      12–32 очка силы для 1–2 бойцов и 15–40 монет.
                    </p>
                  </div>
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-sky-300/60 bg-sky-500/20 text-sky-300 animate-float-idle">
                    <Package className="h-8 w-8" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 border-t border-[#2A354B] pt-3 text-xs font-bold tabular-nums">
                  <div className="flex justify-between text-emerald-400">
                    <span>Нередкие (Бурли, Косяра)</span>
                    <span>35%</span>
                  </div>
                  <div className="flex justify-between text-purple-300">
                    <span>Эпический (Емза)</span>
                    <span>10%</span>
                  </div>
                  <div className="flex justify-between text-rose-400">
                    <span>Мифические (Супер нова, Мелоди)</span>
                    <span>3%</span>
                  </div>
                  <div className="flex justify-between text-amber-300">
                    <span>Лега (Лиун)</span>
                    <span>1,5%</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={progress.coins < SMALL_BOX_COST || smallLeft <= 0}
                  onClick={() => openCrate('small', 'coins')}
                  className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3 font-display text-base font-black tabular-nums transition-colors ${
                    smallLeft <= 0
                      ? 'cursor-not-allowed bg-[#253147] text-slate-400'
                      : progress.coins >= SMALL_BOX_COST
                        ? 'bg-sky-400 text-slate-950 hover:bg-sky-300 comic-shadow-sm comic-btn-active'
                        : 'cursor-not-allowed bg-[#253147] text-slate-500'
                  }`}
                >
                  {smallLeft <= 0 ? (
                    'Лимит исчерпан (0 / 10)'
                  ) : (
                    <>
                      <Coins className="h-4 w-4" />
                      Купить за {SMALL_BOX_COST}
                    </>
                  )}
                </button>
              </div>

              {/* Mega box: 2/day for coins OR anytime for gems */}
              <div className="flex flex-col justify-between gap-5 rounded-2xl border-2 border-amber-500/50 bg-[#221F2D] p-6 comic-shadow">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300 tabular-nums">
                      Лимит за монеты: {megaLeft} / {MEGA_BOX_DAILY_LIMIT}
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-black text-white">
                      Мегаящик
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      40–95 очков силы для 2–4 бойцов и 60–130 монет.
                    </p>
                  </div>
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-500/25 text-amber-300 animate-float-idle">
                    <Sparkles className="h-8 w-8" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 border-t border-amber-500/25 pt-3 text-xs font-bold tabular-nums">
                  <div className="flex justify-between text-amber-300">
                    <span>Мифические и Лега</span>
                    <span>50%</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span className="pl-2">из них: Мифический / Лега</span>
                    <span>32% / 18%</span>
                  </div>
                  <div className="flex justify-between text-purple-300">
                    <span>Эпический (Емза)</span>
                    <span>18%</span>
                  </div>
                  <div className="flex justify-between text-emerald-400">
                    <span>Нередкие (Бурли, Косяра)</span>
                    <span>22%</span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={progress.coins < MEGA_BOX_COST || megaLeft <= 0}
                    onClick={() => openCrate('mega', 'coins')}
                    className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3 font-display text-base font-black tabular-nums transition-colors ${
                      megaLeft <= 0
                        ? 'cursor-not-allowed bg-[#2B2938] text-slate-400'
                        : progress.coins >= MEGA_BOX_COST
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 comic-shadow-sm comic-btn-active'
                          : 'cursor-not-allowed bg-[#2B2938] text-slate-500'
                    }`}
                  >
                    {megaLeft <= 0 ? (
                      'За монеты исчерпан (0 / 2)'
                    ) : (
                      <>
                        <Coins className="h-4 w-4" />
                        За {MEGA_BOX_COST} монет
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={progress.gems < MEGA_BOX_GEM_COST}
                    onClick={() => openCrate('mega', 'gems')}
                    className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 font-display text-sm font-black tabular-nums transition-colors ${
                      progress.gems >= MEGA_BOX_GEM_COST
                        ? 'bg-violet-500 text-white hover:bg-violet-400 comic-shadow-sm comic-btn-active'
                        : 'cursor-not-allowed bg-[#2B2938] text-slate-500'
                    }`}
                  >
                    <Gem className="h-4 w-4" />
                    За {MEGA_BOX_GEM_COST} гемов (без лимита)
                  </button>
                </div>
              </div>

              {/* Special box for gems: guaranteed mythic/legendary! */}
              <div className="flex flex-col justify-between gap-5 rounded-2xl border-2 border-violet-400/70 bg-[#231934] p-6 comic-shadow">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-violet-300">
                      За гемы из Батл Пасса
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-black text-white">
                      Особенный ящик
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      85–160 очков силы для 3–4 бойцов и 120–220 монет.
                    </p>
                  </div>
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-violet-300 bg-violet-500/30 text-violet-200 animate-float-idle">
                    <Gift className="h-8 w-8" />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 border-t border-violet-400/25 pt-3 text-xs font-bold tabular-nums">
                  <div className="flex justify-between text-amber-300">
                    <span>Мифический или Лега</span>
                    <span>100%</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Гарант нового редкого бойца</span>
                    <span>Да</span>
                  </div>
                  <div className="flex justify-between text-fuchsia-300">
                    <span>Очки силы</span>
                    <span>85–160 × 3–4</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={progress.gems < SPECIAL_BOX_GEM_COST}
                  onClick={() => openCrate('special', 'gems')}
                  className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3 font-display text-base font-black tabular-nums transition-colors ${
                    progress.gems >= SPECIAL_BOX_GEM_COST
                      ? 'bg-violet-500 text-white hover:bg-violet-400 comic-shadow-sm comic-btn-active'
                      : 'cursor-not-allowed bg-[#2B223D] text-slate-500'
                  }`}
                >
                  <Gem className="h-4 w-4" />
                  Купить за {SPECIAL_BOX_GEM_COST} гемов
                </button>
              </div>
            </div>

            {/* Upgrade scaling table */}
            <div className="rounded-2xl border-2 border-[#2D394F] bg-[#192233] p-6 comic-shadow">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-black text-white">
                  Стоимость прокачки по уровням
                </h2>
                <span className="text-xs font-semibold text-slate-400">
                  Лимиты ящиков обновляются ежедневно в 00:00
                </span>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-[#2A354B] text-xs font-bold text-slate-400">
                      <th className="pb-2 pr-4">Уровень</th>
                      <th className="pb-2 pr-4">Очки силы</th>
                      <th className="pb-2 pr-4">Монеты</th>
                      <th className="pb-2">Прирост статов</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232D42]">
                    {Object.entries(UPGRADE_REQUIREMENTS).map(([lvlStr, req]) => {
                      const lvl = Number(lvlStr);
                      const isSteep = lvl >= 9;
                      return (
                        <tr key={lvl} className={isSteep ? 'bg-amber-500/5' : ''}>
                          <td className="py-2 pr-4 font-display font-bold text-white">
                            {lvl} → {lvl + 1}
                          </td>
                          <td className={`py-2 pr-4 font-bold ${isSteep ? 'text-amber-300' : 'text-fuchsia-300'}`}>
                            {req.powerPoints} очков
                          </td>
                          <td className="py-2 pr-4 font-bold text-emerald-400">
                            {req.coins} монет
                          </td>
                          <td className="py-2 text-slate-400">+7% HP и урон</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border-t border-[#2A354B] pt-4 text-sm text-slate-400">
              За каждый матч в «Столкновении» или «Захвате кристаллов» начисляется от 12 до 48 монет.
            </div>

            {/* Battle Pass embedded at the very end of the Shop */}
            <div
              ref={shopPassRef}
              className="scroll-mt-24 border-t-2 border-violet-500/35 pt-8"
            >
              <BattlePassTab
                passXp={progress.passXp}
                claimedPassTiers={progress.claimedPassTiers}
                dailyQuests={dailyQuests}
                selectedBrawlerId={selectedBrawler.id}
                gems={progress.gems}
                onClaimTier={handleClaimPassTier}
                onClaimQuest={handleClaimQuest}
                onGoShop={() => shopCratesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                shopActionLabel="К ящикам"
              />
            </div>
          </div>
        )}
      </main>

      {screen === 'MATCH_END' && matchResult && (
        <MatchSummaryModal
          result={matchResult}
          onPlayAgain={() => startMatch(activeMatch.mode, activeMatch.brawlerId, activeMatch.isTrial)}
          onReturnLobby={() => setScreen('LOBBY')}
        />
      )}

      {crateReward && (
        <CrateModal reward={crateReward} onClose={() => setCrateReward(null)} />
      )}

      {showLoading && <LoadingScreen onFinish={() => setShowLoading(false)} />}
    </div>
  );
}

export default App;
