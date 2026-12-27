import { BrawlerId } from './brawlers';

export type GameMode = 'showdown' | 'gemgrab';

export type AppScreen = 'LOBBY' | 'PLAYING' | 'PAUSED' | 'MATCH_END';

export type LobbyTab = 'play' | 'brawlers' | 'pass' | 'boxes';

export interface Vec2 {
  x: number;
  y: number;
}

export interface RectObstacle {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'wall' | 'crate' | 'bush';
  hp: number;
  maxHp: number;
  hitFlash: number;
}

export interface Fighter {
  id: string;
  name: string;
  brawlerId: BrawlerId;
  team: number; // In showdown each fighter has unique team 0..5. In gemgrab: 0 = player team, 1 = enemy team
  isPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  level: number;
  cubes: number;
  gems: number;
  ammo: number;
  maxAmmo: number;
  reloadTime: number;
  superCharge: number; // 0..1
  superNeeded: number;
  attackCooldown: number;
  pendingBurst: {
    count: number;
    timer: number;
    interval: number;
    angle: number;
    isSuper: boolean;
  } | null;
  stealthTimer: number;
  dashTimer: number;
  dashAngle: number;
  orbitNotes: number;
  orbitAngle: number;
  orbitHitTimers: Record<string, number>;
  auraTimer: number;
  auraTick: number;
  slowTimer: number;
  hitFlash: number;
  recoil: number;
  outOfCombatTimer: number;
  regenTimer: number;
  alive: boolean;
  respawnTimer: number;
  kills: number;
  inBush: boolean;
  stormTick: number;
  // AI fields
  aiStateTimer: number;
  aiGoal: Vec2;
  aiStrafeDir: number;
  aiFireTimer: number;
}

export interface Projectile {
  id: number;
  ownerId: string;
  team: number;
  brawlerId: BrawlerId;
  kind:
    | 'pellet'
    | 'super_pellet'
    | 'bottle'
    | 'bullet'
    | 'super_bullet'
    | 'orb'
    | 'spinner'
    | 'spray'
    | 'note';
  x: number;
  y: number;
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  targetX?: number;
  targetY?: number;
  travelTime?: number;
  totalTime?: number;
  maxDist: number;
  damage: number;
  radius: number;
  pierce: boolean;
  knockback: number;
  hitIds: Set<string>;
  color: string;
  spin: number;
  falloff?: boolean;
  explodes?: boolean;
}

export interface Puddle {
  id: number;
  ownerId: string;
  team: number;
  x: number;
  y: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  color: string;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface Pickup {
  id: number;
  kind: 'cube' | 'gem';
  x: number;
  y: number;
  vy: number;
  bob: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'square' | 'star';
  gravity?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface HudSnapshot {
  mode: GameMode;
  isTrial: boolean;
  brawlerId: BrawlerId;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  superCharge: number;
  cubes: number;
  gems: number;
  kills: number;
  aliveCount: number;
  totalFighters: number;
  teamGems: number;
  enemyGems: number;
  countdown: number | null;
  countdownTeam: number | null;
  stealthActive: boolean;
  stormWarning: boolean;
  respawning: boolean;
  respawnTimer: number;
  matchTime: number;
  killFeed: { id: number; text: string; color: string }[];
}

export interface MatchResult {
  mode: GameMode;
  isTrial: boolean;
  brawlerId: BrawlerId;
  won: boolean;
  place: number;
  totalFighters: number;
  kills: number;
  trophiesDelta: number;
  coinsEarned: number;
  durationSec: number;
  teamGems?: number;
  enemyGems?: number;
}
