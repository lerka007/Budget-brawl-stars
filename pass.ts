export type PassRewardKind = 'coins' | 'power_points' | 'gems' | 'special_box';

export interface PassTierDef {
  tier: number;
  xpRequired: number;
  kind: PassRewardKind;
  amount: number;
  label: string;
}

export const PASS_XP_PER_TIER = 200;

export const PASS_TIERS: PassTierDef[] = [
  { tier: 1, xpRequired: 200, kind: 'coins', amount: 80, label: '80 монет' },
  { tier: 2, xpRequired: 400, kind: 'power_points', amount: 40, label: '40 очков силы' },
  { tier: 3, xpRequired: 600, kind: 'gems', amount: 15, label: '15 гемов' },
  { tier: 4, xpRequired: 800, kind: 'coins', amount: 120, label: '120 монет' },
  { tier: 5, xpRequired: 1000, kind: 'power_points', amount: 70, label: '70 очков силы' },
  { tier: 6, xpRequired: 1200, kind: 'gems', amount: 20, label: '20 гемов' },
  { tier: 7, xpRequired: 1400, kind: 'coins', amount: 180, label: '180 монет' },
  { tier: 8, xpRequired: 1600, kind: 'power_points', amount: 110, label: '110 очков силы' },
  { tier: 9, xpRequired: 1800, kind: 'gems', amount: 25, label: '25 гемов' },
  { tier: 10, xpRequired: 2000, kind: 'coins', amount: 260, label: '260 монет' },
  { tier: 11, xpRequired: 2200, kind: 'gems', amount: 35, label: '35 гемов' },
  { tier: 12, xpRequired: 2400, kind: 'special_box', amount: 1, label: 'Особенный ящик' },
];

export type QuestMetric = 'matches' | 'wins' | 'kills' | 'boxes' | 'gemgrab_matches';

export interface QuestDef {
  id: string;
  title: string;
  desc: string;
  metric: QuestMetric;
  target: number;
  xpReward: number;
}

export const DAILY_QUESTS: QuestDef[] = [
  {
    id: 'kill_5',
    title: 'Охотник на арене',
    desc: 'Убей 5 игроков в боях',
    metric: 'kills',
    target: 5,
    xpReward: 200,
  },
  {
    id: 'play_1',
    title: 'Первая разминка',
    desc: 'Сыграй 1 матч в любом режиме',
    metric: 'matches',
    target: 1,
    xpReward: 120,
  },
  {
    id: 'win_1',
    title: 'Покоритель топа',
    desc: 'Победи в 1 матче',
    metric: 'wins',
    target: 1,
    xpReward: 200,
  },
  {
    id: 'box_2',
    title: 'Сборщик лута',
    desc: 'Открой 2 ящика в магазине',
    metric: 'boxes',
    target: 2,
    xpReward: 140,
  },
  {
    id: 'gemgrab_2',
    title: 'Кристальная лихорадка',
    desc: 'Сыграй 2 матча в «Захвате кристаллов»',
    metric: 'gemgrab_matches',
    target: 2,
    xpReward: 180,
  },
  {
    id: 'kill_8',
    title: 'Настоящий боец',
    desc: 'Убей 8 игроков',
    metric: 'kills',
    target: 8,
    xpReward: 300,
  },
];

export const MEGA_BOX_GEM_COST = 45;
export const SPECIAL_BOX_GEM_COST = 75;
