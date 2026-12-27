export type BrawlerId = 'shuli' | 'burli' | 'kosyara' | 'emza' | 'supernova' | 'melodi' | 'liun';

export type RarityId = 'starter' | 'rare' | 'epic' | 'mythic' | 'legendary';

export interface BrawlerDefinition {
  id: BrawlerId;
  name: string;
  rarity: RarityId;
  rarityLabel: string;
  rarityColor: string;
  rarityBg: string;
  role: string;
  tagline: string;
  portrait: string;
  accentColor: string;
  secondaryColor: string;
  baseHp: number;
  speed: number; // world px / sec
  radius: number;
  maxAmmo: number;
  reloadTime: number; // seconds per ammo bar
  attackName: string;
  attackDesc: string;
  attackRange: number;
  attackDamageLabel: string;
  superName: string;
  superDesc: string;
  superChargeNeeded: number; // damage dealt needed to charge super
  attackCooldown: number; // seconds between shots
}

export const RARITY_META: Record<RarityId, { label: string; color: string; border: string; dropWeight: number }> = {
  starter: { label: 'Начинающий', color: '#38BDF8', border: '#0284C7', dropWeight: 0 },
  rare: { label: 'Нередкий', color: '#4ADE80', border: '#16A34A', dropWeight: 52 },
  epic: { label: 'Эпический', color: '#C084FC', border: '#9333EA', dropWeight: 32 },
  mythic: { label: 'Мифический', color: '#FB7185', border: '#E11D48', dropWeight: 22 },
  legendary: { label: 'Лега', color: '#FACC15', border: '#CA8A04', dropWeight: 10 },
};

export const BRAWLERS: BrawlerDefinition[] = [
  {
    id: 'shuli',
    name: 'Шули',
    rarity: 'starter',
    rarityLabel: 'Начинающий',
    rarityColor: '#38BDF8',
    rarityBg: 'linear-gradient(155deg, #1E5A8A 0%, #0E3454 100%)',
    role: 'Воин',
    tagline: 'Самопал на скотче: бьёт треугольником наоборот.',
    portrait: '/src/assets/images/brawler_shuli_1798382524693.jpg',
    accentColor: '#A855F7',
    secondaryColor: '#FACC15',
    baseHp: 3900,
    speed: 228,
    radius: 24,
    maxAmmo: 3,
    reloadTime: 1.45,
    attackName: 'Обратный треугольник',
    attackDesc: '5 дробинок стартуют широко и сходятся в одну точку на конце.',
    attackRange: 330,
    attackDamageLabel: '5 × 300',
    superName: 'Супер-Бабах',
    superDesc: '9 зарядов летят широкой стеной и сходятся в мощный удар.',
    superChargeNeeded: 1650,
    attackCooldown: 0.28,
  },
  {
    id: 'burli',
    name: 'Бурли',
    rarity: 'rare',
    rarityLabel: 'Нередкий',
    rarityColor: '#4ADE80',
    rarityBg: 'linear-gradient(155deg, #176A49 0%, #0C3F2C 100%)',
    role: 'Метатель',
    tagline: 'Жестяной бармен с едким лимонадом.',
    portrait: '/src/assets/images/brawler_burli_1798382525788.jpg',
    accentColor: '#84CC16',
    secondaryColor: '#EF4444',
    baseHp: 2750,
    speed: 222,
    radius: 23,
    maxAmmo: 3,
    reloadTime: 1.75,
    attackName: 'Шипучка',
    attackDesc: 'Бросок бутылки через стены с кипящей лужей.',
    attackRange: 370,
    attackDamageLabel: '620 / тик',
    superName: 'Ливень из банок',
    superDesc: 'Залп из 5 бутылок, накрывающий большую зону.',
    superChargeNeeded: 1850,
    attackCooldown: 0.36,
  },
  {
    id: 'kosyara',
    name: 'Косяра',
    rarity: 'rare',
    rarityLabel: 'Нередкий',
    rarityColor: '#4ADE80',
    rarityBg: 'linear-gradient(155deg, #1B6B68 0%, #0E3E3C 100%)',
    role: 'Стрелок',
    tagline: 'Картонная шляпа, два бластера «ПУФ» и «БАМ».',
    portrait: '/src/assets/images/brawler_kosyara_1798382526131.jpg',
    accentColor: '#38BDF8',
    secondaryColor: '#EF4444',
    baseHp: 3000,
    speed: 235,
    radius: 23,
    maxAmmo: 3,
    reloadTime: 1.55,
    attackName: 'Длинная очередь',
    attackDesc: 'Шесть быстрых пуль подряд по прямой линии.',
    attackRange: 440,
    attackDamageLabel: '6 × 310',
    superName: 'Шквал',
    superDesc: 'Десять бронебойных пуль, прошивающих врагов.',
    superChargeNeeded: 1900,
    attackCooldown: 0.42,
  },
  {
    id: 'supernova',
    name: 'Супер нова',
    rarity: 'mythic',
    rarityLabel: 'Мифический',
    rarityColor: '#FB7185',
    rarityBg: 'linear-gradient(155deg, #8B2040 0%, #4C1024 100%)',
    role: 'Разрушитель',
    tagline: 'Фольга на прищепке и взрыв целой звезды.',
    portrait: '/src/assets/images/brawler_supernova_1798382526205.jpg',
    accentColor: '#F43F5E',
    secondaryColor: '#FDE047',
    baseHp: 3450,
    speed: 245,
    radius: 24,
    maxAmmo: 3,
    reloadTime: 1.65,
    attackName: 'Звёздный импульс',
    attackDesc: 'Плазменный шар, взрывающийся по области.',
    attackRange: 390,
    attackDamageLabel: '1050 (область)',
    superName: 'Взрыв сверхновой',
    superDesc: 'Рывок вперёд и ударная звёздная волна вокруг.',
    superChargeNeeded: 2100,
    attackCooldown: 0.34,
  },
  {
    id: 'liun',
    name: 'Лиун',
    rarity: 'legendary',
    rarityLabel: 'Лега',
    rarityColor: '#FACC15',
    rarityBg: 'linear-gradient(155deg, #9A6708 0%, #523404 100%)',
    role: 'Убийца',
    tagline: 'Толстовка-хамелеон и спиннеры из карманов.',
    portrait: '/src/assets/images/brawler_liun_1798382527334.jpg',
    accentColor: '#22C55E',
    secondaryColor: '#FACC15',
    baseHp: 3200,
    speed: 268,
    radius: 22,
    maxAmmo: 3,
    reloadTime: 1.5,
    attackName: 'Четыре спиннера',
    attackDesc: 'Веер сюрикенов: чем ближе цель, тем больнее.',
    attackRange: 400,
    attackDamageLabel: '4 × 460',
    superName: 'Невидимка',
    superDesc: 'Исчезает на 5 сек. и ускоряется до первого выстрела.',
    superChargeNeeded: 1950,
    attackCooldown: 0.32,
  },
  {
    id: 'emza',
    name: 'Емза',
    rarity: 'epic',
    rarityLabel: 'Эпический',
    rarityColor: '#C084FC',
    rarityBg: 'linear-gradient(155deg, #6B21A8 0%, #3B0764 100%)',
    role: 'Контроль',
    tagline: 'Шарф из бумаги и баллончик убийственного лака.',
    portrait: '/src/assets/images/brawler_emza_1798383827249.jpg',
    accentColor: '#A855F7',
    secondaryColor: '#F5D0FE',
    baseHp: 3600,
    speed: 228,
    radius: 23,
    maxAmmo: 3,
    reloadTime: 1.75,
    attackName: 'Облако лака',
    attackDesc: 'Широкое облако лака, прошивающее врагов насквозь.',
    attackRange: 340,
    attackDamageLabel: '3 × 540',
    superName: 'Хайп-зона',
    superDesc: 'Большая аура вокруг на 4.5 сек., замедляющая и ранящая врагов.',
    superChargeNeeded: 1950,
    attackCooldown: 0.34,
  },
  {
    id: 'melodi',
    name: 'Мелоди',
    rarity: 'mythic',
    rarityLabel: 'Мифический',
    rarityColor: '#FB7185',
    rarityBg: 'linear-gradient(155deg, #BE185D 0%, #500724 100%)',
    role: 'Убийца',
    tagline: 'Звезда караоке с нотами на скотче.',
    portrait: '/src/assets/images/brawler_melodi_1798383826533.jpg',
    accentColor: '#EC4899',
    secondaryColor: '#FDE047',
    baseHp: 3500,
    speed: 256,
    radius: 23,
    maxAmmo: 3,
    reloadTime: 1.35,
    attackName: 'Фальшивая нота',
    attackDesc: 'Попадание создаёт до 3 вращающихся нот, бьющих врагов вблизи.',
    attackRange: 400,
    attackDamageLabel: '780 + ноты',
    superName: 'Тройной бис',
    superDesc: 'Быстрый рывок вперёд с музыкальной ударной волной.',
    superChargeNeeded: 1900,
    attackCooldown: 0.25,
  },
];

export const BRAWLER_MAP: Record<BrawlerId, BrawlerDefinition> = BRAWLERS.reduce(
  (acc, b) => {
    acc[b.id] = b;
    return acc;
  },
  {} as Record<BrawlerId, BrawlerDefinition>
);

export const MAX_LEVEL = 11;

export interface UpgradeRequirement {
  powerPoints: number;
  coins: number;
}

export const UPGRADE_REQUIREMENTS: Record<number, UpgradeRequirement> = {
  1: { powerPoints: 20, coins: 20 },
  2: { powerPoints: 30, coins: 35 },
  3: { powerPoints: 50, coins: 75 },
  4: { powerPoints: 80, coins: 140 },
  5: { powerPoints: 130, coins: 250 },
  6: { powerPoints: 210, coins: 400 },
  7: { powerPoints: 340, coins: 600 },
  8: { powerPoints: 550, coins: 850 },
  9: { powerPoints: 890, coins: 1250 },
  10: { powerPoints: 1440, coins: 1800 },
};

export function getUpgradeRequirement(level: number): UpgradeRequirement | null {
  if (level >= MAX_LEVEL) return null;
  return UPGRADE_REQUIREMENTS[Math.max(1, level)] || null;
}

export function getLevelMultiplier(level: number): number {
  return 1 + (Math.max(1, Math.min(MAX_LEVEL, level)) - 1) * 0.07;
}
