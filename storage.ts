import { BRAWLERS, BrawlerId, MAX_LEVEL } from './brawlers';

const STORAGE_KEY = 'budget_brawl_stars_save_v1';

export const SMALL_BOX_COST = 50;
export const SMALL_BOX_DAILY_LIMIT = 10;
export const MEGA_BOX_COST = 140;
export const MEGA_BOX_DAILY_LIMIT = 2;

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface DailyShopState {
  date: string;
  smallBought: number;
  megaBought: number;
}

export interface DailyQuestState {
  date: string;
  matches: number;
  wins: number;
  kills: number;
  boxes: number;
  gemgrab_matches: number;
  claimedIds: string[];
}

export interface PlayerProgress {
  coins: number;
  gems: number;
  totalTrophies: number;
  unlocked: BrawlerId[];
  selectedBrawler: BrawlerId;
  levels: Record<BrawlerId, number>;
  powerPoints: Record<BrawlerId, number>;
  trophies: Record<BrawlerId, number>;
  dailyShop: DailyShopState;
  dailyQuests: DailyQuestState;
  passXp: number;
  claimedPassTiers: number[];
  wins: number;
  matches: number;
  kills: number;
  boxesOpened: number;
  muted: boolean;
}

export function normalizeDailyShop(state?: Partial<DailyShopState>): DailyShopState {
  const today = getTodayKey();
  if (!state || state.date !== today) {
    return { date: today, smallBought: 0, megaBought: 0 };
  }
  return {
    date: today,
    smallBought:
      typeof state.smallBought === 'number' && Number.isFinite(state.smallBought)
        ? Math.max(0, Math.min(SMALL_BOX_DAILY_LIMIT, Math.floor(state.smallBought)))
        : 0,
    megaBought:
      typeof state.megaBought === 'number' && Number.isFinite(state.megaBought)
        ? Math.max(0, Math.min(MEGA_BOX_DAILY_LIMIT, Math.floor(state.megaBought)))
        : 0,
  };
}

export function normalizeDailyQuests(state?: Partial<DailyQuestState>): DailyQuestState {
  const today = getTodayKey();
  if (!state || state.date !== today) {
    return {
      date: today,
      matches: 0,
      wins: 0,
      kills: 0,
      boxes: 0,
      gemgrab_matches: 0,
      claimedIds: [],
    };
  }
  const num = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  return {
    date: today,
    matches: num(state.matches),
    wins: num(state.wins),
    kills: num(state.kills),
    boxes: num(state.boxes),
    gemgrab_matches: num(state.gemgrab_matches),
    claimedIds: Array.isArray(state.claimedIds)
      ? state.claimedIds.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

export function getDefaultProgress(): PlayerProgress {
  return {
    coins: 180,
    gems: 25,
    totalTrophies: 0,
    unlocked: ['shuli'],
    selectedBrawler: 'shuli',
    levels: {
      shuli: 1,
      burli: 1,
      kosyara: 1,
      emza: 1,
      supernova: 1,
      melodi: 1,
      liun: 1,
    },
    powerPoints: {
      shuli: 0,
      burli: 0,
      kosyara: 0,
      emza: 0,
      supernova: 0,
      melodi: 0,
      liun: 0,
    },
    trophies: {
      shuli: 0,
      burli: 0,
      kosyara: 0,
      emza: 0,
      supernova: 0,
      melodi: 0,
      liun: 0,
    },
    dailyShop: {
      date: getTodayKey(),
      smallBought: 0,
      megaBought: 0,
    },
    dailyQuests: normalizeDailyQuests(),
    passXp: 0,
    claimedPassTiers: [],
    wins: 0,
    matches: 0,
    kills: 0,
    boxesOpened: 0,
    muted: false,
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaults = getDefaultProgress();
    const validIds = new Set<BrawlerId>(BRAWLERS.map((b) => b.id));
    const unlocked = Array.isArray(parsed.unlocked)
      ? Array.from(new Set<BrawlerId>(['shuli', ...parsed.unlocked.filter((id) => validIds.has(id))]))
      : defaults.unlocked;
    const selectedBrawler =
      parsed.selectedBrawler && unlocked.includes(parsed.selectedBrawler)
        ? parsed.selectedBrawler
        : 'shuli';

    const levels = { ...defaults.levels };
    const powerPoints = { ...defaults.powerPoints };
    const trophies = { ...defaults.trophies };
    for (const b of BRAWLERS) {
      if (parsed.levels && typeof parsed.levels[b.id] === 'number') {
        levels[b.id] = Math.max(1, Math.min(MAX_LEVEL, Math.floor(parsed.levels[b.id])));
      }
      if (parsed.powerPoints && typeof parsed.powerPoints[b.id] === 'number') {
        powerPoints[b.id] = Math.max(0, Math.floor(parsed.powerPoints[b.id]));
      }
      if (parsed.trophies && typeof parsed.trophies[b.id] === 'number') {
        trophies[b.id] = Math.max(0, Math.floor(parsed.trophies[b.id]));
      }
    }
    const totalTrophies = Object.values(trophies).reduce((sum, v) => sum + v, 0);

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : defaults.coins,
      gems:
        typeof parsed.gems === 'number' && Number.isFinite(parsed.gems)
          ? Math.max(0, Math.floor(parsed.gems))
          : defaults.gems,
      totalTrophies,
      unlocked,
      selectedBrawler,
      levels,
      powerPoints,
      trophies,
      dailyShop: normalizeDailyShop(parsed.dailyShop),
      dailyQuests: normalizeDailyQuests(parsed.dailyQuests),
      passXp:
        typeof parsed.passXp === 'number' && Number.isFinite(parsed.passXp)
          ? Math.max(0, Math.floor(parsed.passXp))
          : 0,
      claimedPassTiers: Array.isArray(parsed.claimedPassTiers)
        ? parsed.claimedPassTiers.filter((t): t is number => typeof t === 'number')
        : [],
      wins: typeof parsed.wins === 'number' ? Math.max(0, Math.floor(parsed.wins)) : 0,
      matches: typeof parsed.matches === 'number' ? Math.max(0, Math.floor(parsed.matches)) : 0,
      kills: typeof parsed.kills === 'number' ? Math.max(0, Math.floor(parsed.kills)) : 0,
      boxesOpened:
        typeof parsed.boxesOpened === 'number' ? Math.max(0, Math.floor(parsed.boxesOpened)) : 0,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return getDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    const recalculated = Object.values(progress.trophies).reduce((sum, v) => sum + v, 0);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...progress, totalTrophies: recalculated })
    );
  } catch {
    // Ignore storage quota errors
  }
}
