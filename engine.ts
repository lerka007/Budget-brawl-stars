import { sound } from './audio';
import { BRAWLERS, BRAWLER_MAP, BrawlerId, getLevelMultiplier } from './brawlers';
import { ArenaMap, buildMap } from './maps';
import {
  Fighter,
  FloatingText,
  GameMode,
  HudSnapshot,
  MatchResult,
  Particle,
  Pickup,
  Projectile,
  Puddle,
  RectObstacle,
  Shockwave,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (result: MatchResult) => void;
  onPauseRequest: () => void;
}

export interface EngineConfig {
  mode: GameMode;
  brawlerId: BrawlerId;
  brawlerLevel: number;
  isTrial: boolean;
}

const BOT_NAMES = [
  'Бобр777',
  'Кефирчик',
  'Тапок',
  'Шашлычник',
  'Пончик',
  'Котлета',
  'Димон_Pro',
  'Бульба',
  'Сухарик',
  'Шуруп',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function angleDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function circleRectResolve(cx: number, cy: number, r: number, rect: RectObstacle): { x: number; y: number; hit: boolean } {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return { x: cx, y: cy, hit: false };
  const d = Math.sqrt(d2);
  if (d > 0.0001) {
    const push = r - d;
    return { x: cx + (dx / d) * push, y: cy + (dy / d) * push, hit: true };
  }
  // Center inside rect
  const left = Math.abs(cx - rect.x);
  const right = Math.abs(rect.x + rect.w - cx);
  const top = Math.abs(cy - rect.y);
  const bottom = Math.abs(rect.y + rect.h - cy);
  const min = Math.min(left, right, top, bottom);
  if (min === left) return { x: rect.x - r, y: cy, hit: true };
  if (min === right) return { x: rect.x + rect.w + r, y: cy, hit: true };
  if (min === top) return { x: cx, y: rect.y - r, hit: true };
  return { x: cx, y: rect.y + rect.h + r, hit: true };
}

function pointInRect(px: number, py: number, rect: RectObstacle): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function circleIntersectsRect(cx: number, cy: number, r: number, rect: RectObstacle): boolean {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

export class BrawlEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private config: EngineConfig;
  private map: ArenaMap;
  private groundPattern: CanvasPattern | null = null;

  private rafId: number | null = null;
  private lastTime = 0;
  private paused = false;
  private ended = false;
  private hudTimer = 0;
  private matchTime = 0;
  private nextEntityId = 1;

  private fighters: Fighter[] = [];
  private projectiles: Projectile[] = [];
  private puddles: Puddle[] = [];
  private shockwaves: Shockwave[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private killFeed: { id: number; text: string; color: string; ttl: number }[] = [];

  // Showdown storm
  private stormRadius = 1150;
  private stormTarget = 1150;

  // Gem grab
  private gemSpawnTimer = 1.5;
  private countdown: number | null = null;
  private countdownTeam: number | null = null;

  // Camera
  private camX = 0;
  private camY = 0;
  private shakeMag = 0;

  // Input state
  private keys = new Set<string>();
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private mouseDown = false;
  private hasMouseMoved = false;
  private moveStick = { x: 0, y: 0 };
  private aimStick = { x: 0, y: 0, active: false };
  private superQueued = false;
  private superReadyNotified = false;

  // Bound listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, config: EngineConfig, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.config = config;
    this.callbacks = callbacks;
    this.map = buildMap(config.mode);

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => {
      e.preventDefault();
    };
    this.onResizeBound = this.handleResize.bind(this);

    this.createGroundPattern();
    this.setupEntities();
    this.handleResize();
    this.attachEvents();
    this.emitHud();
  }

  private createGroundPattern() {
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = 120;
    tileCanvas.height = 120;
    const tctx = tileCanvas.getContext('2d');
    if (!tctx) return;

    // Checkerboard warm sand/courtyard tiles
    tctx.fillStyle = this.map.groundBase;
    tctx.fillRect(0, 0, 120, 120);
    tctx.fillStyle = this.map.groundAlt;
    tctx.fillRect(0, 0, 60, 60);
    tctx.fillRect(60, 60, 60, 60);

    // Subtle tile seam lines
    tctx.strokeStyle = 'rgba(84, 58, 28, 0.10)';
    tctx.lineWidth = 1.5;
    tctx.strokeRect(0.5, 0.5, 59, 59);
    tctx.strokeRect(60.5, 0.5, 59, 59);
    tctx.strokeRect(0.5, 60.5, 59, 59);
    tctx.strokeRect(60.5, 60.5, 59, 59);

    // Tiny pebbles / speckles
    tctx.fillStyle = 'rgba(92, 62, 26, 0.14)';
    const specks = [
      [14, 18, 2.5], [46, 38, 2], [28, 88, 2.5], [92, 24, 2],
      [78, 96, 3], [104, 72, 1.8], [18, 108, 2], [72, 46, 1.8],
    ];
    for (const [sx, sy, sr] of specks) {
      tctx.beginPath();
      tctx.arc(sx, sy, sr, 0, Math.PI * 2);
      tctx.fill();
    }

    this.groundPattern = this.ctx.createPattern(tileCanvas, 'repeat');
  }

  private createFighter(
    id: string,
    name: string,
    brawlerId: BrawlerId,
    team: number,
    isPlayer: boolean,
    x: number,
    y: number,
    level: number
  ): Fighter {
    const def = BRAWLER_MAP[brawlerId];
    const maxHp = Math.round(def.baseHp * getLevelMultiplier(level));
    return {
      id,
      name,
      brawlerId,
      team,
      isPlayer,
      x,
      y,
      vx: 0,
      vy: 0,
      aimAngle: team === 0 ? -Math.PI / 2 : Math.PI / 2,
      radius: def.radius,
      hp: maxHp,
      maxHp,
      level,
      cubes: 0,
      gems: 0,
      ammo: def.maxAmmo,
      maxAmmo: def.maxAmmo,
      reloadTime: def.reloadTime,
      superCharge: 0,
      superNeeded: def.superChargeNeeded,
      attackCooldown: 0,
      pendingBurst: null,
      stealthTimer: 0,
      dashTimer: 0,
      dashAngle: 0,
      orbitNotes: 0,
      orbitAngle: 0,
      orbitHitTimers: {},
      auraTimer: 0,
      auraTick: 0,
      slowTimer: 0,
      hitFlash: 0,
      recoil: 0,
      outOfCombatTimer: 0,
      regenTimer: 0,
      alive: true,
      respawnTimer: 0,
      kills: 0,
      inBush: false,
      stormTick: 0,
      aiStateTimer: 0,
      aiGoal: { x: this.map.width / 2, y: this.map.height / 2 },
      aiStrafeDir: Math.random() < 0.5 ? 1 : -1,
      aiFireTimer: 0.4 + Math.random() * 0.5,
    };
  }

  private setupEntities() {
    this.fighters = [];
    this.projectiles = [];
    this.puddles = [];
    this.shockwaves = [];
    this.pickups = [];
    this.particles = [];
    this.texts = [];
    this.killFeed = [];

    const shuffledNames = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const allBrawlerIds = BRAWLERS.map((b) => b.id);

    if (this.config.mode === 'showdown') {
      this.stormRadius = Math.hypot(this.map.width, this.map.height) * 0.54;
      this.stormTarget = this.stormRadius;

      this.map.spawns.forEach((sp, i) => {
        if (i === 0) {
          this.fighters.push(
            this.createFighter('player', 'Ты', this.config.brawlerId, 0, true, sp.x, sp.y, this.config.brawlerLevel)
          );
        } else {
          const botBrawler = allBrawlerIds[(i - 1) % allBrawlerIds.length];
          const level = Math.max(1, Math.min(4, this.config.brawlerLevel + (Math.random() < 0.35 ? 1 : 0) - (Math.random() < 0.4 ? 1 : 0)));
          this.fighters.push(
            this.createFighter(`bot_${i}`, shuffledNames[i - 1], botBrawler, i, false, sp.x, sp.y, level)
          );
        }
      });
    } else {
      // Gem grab: 3 vs 3
      const [t0, t1] = this.map.teamSpawns!;
      t0.forEach((sp, i) => {
        if (i === 0) {
          this.fighters.push(
            this.createFighter('player', 'Ты', this.config.brawlerId, 0, true, sp.x, sp.y, this.config.brawlerLevel)
          );
        } else {
          const botBrawler = allBrawlerIds[Math.floor(Math.random() * allBrawlerIds.length)];
          this.fighters.push(
            this.createFighter(`ally_${i}`, shuffledNames[i], botBrawler, 0, false, sp.x, sp.y, this.config.brawlerLevel)
          );
        }
      });
      t1.forEach((sp, i) => {
        const botBrawler = allBrawlerIds[(i + 1) % allBrawlerIds.length];
        this.fighters.push(
          this.createFighter(`enemy_${i}`, shuffledNames[i + 4], botBrawler, 1, false, sp.x, sp.y, Math.max(1, this.config.brawlerLevel))
        );
      });
    }

    const player = this.getPlayer();
    if (player) {
      this.camX = player.x;
      this.camY = player.y;
    }
  }

  private getPlayer(): Fighter | undefined {
    return this.fighters.find((f) => f.isPlayer);
  }

  public start() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (!this.paused && !this.ended) {
        this.update(dt);
      }
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.detachEvents();
  }

  public setPaused(p: boolean) {
    this.paused = p;
    this.keys.clear();
    this.mouseDown = false;
  }

  public setMoveStick(x: number, y: number) {
    this.moveStick.x = x;
    this.moveStick.y = y;
  }

  public setAimStick(x: number, y: number, active: boolean) {
    this.aimStick.x = x;
    this.aimStick.y = y;
    this.aimStick.active = active;
  }

  public triggerSuper() {
    this.superQueued = true;
  }

  public triggerAutoFire() {
    const p = this.getPlayer();
    if (!p || !p.alive) return;
    const target = this.findNearestEnemy(p, 580);
    if (target) {
      p.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
    }
    this.tryAttack(p, false);
  }

  private attachEvents() {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('resize', this.onResizeBound);
    this.canvas.addEventListener('mousemove', this.onMouseMoveBound);
    this.canvas.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    this.canvas.addEventListener('contextmenu', this.onContextMenuBound);
  }

  private detachEvents() {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('resize', this.onResizeBound);
    this.canvas.removeEventListener('mousemove', this.onMouseMoveBound);
    this.canvas.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    this.canvas.removeEventListener('contextmenu', this.onContextMenuBound);
  }

  private handleResize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(rect.width * dpr));
    const h = Math.max(240, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    sound.unlock();
    if (code === 'Escape' || code === 'KeyP') {
      this.callbacks.onPauseRequest();
      return;
    }
    if (code === 'Space' || code === 'KeyE') {
      this.superQueued = true;
    }
    if (code === 'KeyQ' || code === 'KeyF') {
      this.triggerAutoFire();
    }
    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keys.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.hasMouseMoved = true;
  }

  private handleMouseDown(e: MouseEvent) {
    sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.hasMouseMoved = true;
    if (e.button === 2) {
      this.superQueued = true;
    } else if (e.button === 0) {
      this.mouseDown = true;
    }
  }

  private handleMouseUp(e: MouseEvent) {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  }

  private getDamageScale(f: Fighter): number {
    return getLevelMultiplier(f.level) * (1 + f.cubes * 0.1);
  }

  private findNearestEnemy(f: Fighter, maxDist: number, respectStealth = true): Fighter | null {
    let best: Fighter | null = null;
    let bestD = maxDist;
    for (const o of this.fighters) {
      if (!o.alive || o.id === f.id || o.team === f.team) continue;
      if (respectStealth && !this.isVisibleTo(o, f)) continue;
      const d = dist(f.x, f.y, o.x, o.y);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  private isVisibleTo(target: Fighter, viewer: Fighter): boolean {
    if (target.team === viewer.team) return true;
    const d = dist(target.x, target.y, viewer.x, viewer.y);
    if (target.stealthTimer > 0) {
      return d < 105;
    }
    if (target.inBush) {
      return d < 130 || target.outOfCombatTimer < 0.8;
    }
    return true;
  }

  private spawnParticles(x: number, y: number, color: string, count: number, speed = 150, size = 5, shape: 'circle' | 'square' | 'star' = 'circle') {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.9) * speed;
      const life = 0.25 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: size * (0.65 + Math.random() * 0.7),
        life,
        maxLife: life,
        color,
        shape,
      });
    }
  }

  private spawnText(x: number, y: number, text: string, color: string, scale = 1) {
    this.texts.push({
      x: x + (Math.random() - 0.5) * 16,
      y,
      vy: -62,
      text,
      color,
      life: 0.75,
      maxLife: 0.75,
      scale,
    });
  }

  private pushFeed(text: string, color: string) {
    this.killFeed.unshift({ id: this.nextEntityId++, text, color, ttl: 4.0 });
    if (this.killFeed.length > 3) this.killFeed.pop();
  }

  private addShake(mag: number) {
    this.shakeMag = Math.min(18, Math.max(this.shakeMag, mag));
  }

  private trySuper(f: Fighter): boolean {
    if (!f.alive || f.superCharge < 1) return false;
    f.superCharge = 0;
    if (f.isPlayer) this.superReadyNotified = false;
    f.outOfCombatTimer = 0;
    f.recoil = 0.18;
    const def = BRAWLER_MAP[f.brawlerId];
    const scale = this.getDamageScale(f);

    if (f.isPlayer || dist(f.x, f.y, this.camX, this.camY) < 620) {
      sound.shot(f.brawlerId, true);
    }

    if (f.brawlerId === 'shuli') {
      // Inverted-triangle mega blast: starts WIDE at the barrel, converges to a lethal point at max range
      if (f.isPlayer) this.addShake(9);
      f.stealthTimer = 0;
      const pellets = 9;
      const baseHalfWidth = 96;
      const apexDist = def.attackRange * 1.15;
      const apexX = f.x + Math.cos(f.aimAngle) * apexDist;
      const apexY = f.y + Math.sin(f.aimAngle) * apexDist;
      const perpAngle = f.aimAngle + Math.PI / 2;
      const forwardOffset = f.radius + 8;

      for (let i = 0; i < pellets; i++) {
        const t = i / (pellets - 1) - 0.5; // -0.5 .. 0.5
        const lateral = t * baseHalfWidth * 2;
        const sx = f.x + Math.cos(f.aimAngle) * forwardOffset + Math.cos(perpAngle) * lateral;
        const sy = f.y + Math.sin(f.aimAngle) * forwardOffset + Math.sin(perpAngle) * lateral;
        const toApexX = apexX - sx;
        const toApexY = apexY - sy;
        const travelDist = Math.hypot(toApexX, toApexY);
        const dirAngle = Math.atan2(toApexY, toApexX);
        const speed = 760 * (travelDist / apexDist); // Synchronized so all pellets converge simultaneously!
        this.projectiles.push({
          id: this.nextEntityId++,
          ownerId: f.id,
          team: f.team,
          brawlerId: f.brawlerId,
          kind: 'super_pellet',
          x: sx,
          y: sy,
          vx: Math.cos(dirAngle) * speed,
          vy: Math.sin(dirAngle) * speed,
          startX: sx,
          startY: sy,
          maxDist: travelDist + 14,
          damage: Math.round(360 * scale),
          radius: 9,
          pierce: true,
          knockback: 185,
          hitIds: new Set(),
          color: '#FACC15',
          spin: 0,
        });
      }
      this.spawnParticles(f.x + Math.cos(f.aimAngle) * 26, f.y + Math.sin(f.aimAngle) * 26, '#FDE047', 14, 240, 6, 'star');
    } else if (f.brawlerId === 'burli') {
      // Rain of 5 soda bottles
      if (f.isPlayer) this.addShake(5);
      f.stealthTimer = 0;
      const targetDist = Math.min(def.attackRange, 310);
      const cx = clamp(f.x + Math.cos(f.aimAngle) * targetDist, 60, this.map.width - 60);
      const cy = clamp(f.y + Math.sin(f.aimAngle) * targetDist, 60, this.map.height - 60);
      const offsets = [
        { dx: 0, dy: 0 },
        { dx: 82, dy: 0 },
        { dx: -82, dy: 0 },
        { dx: 0, dy: 82 },
        { dx: 0, dy: -82 },
      ];
      for (const off of offsets) {
        const tx = clamp(cx + off.dx, 50, this.map.width - 50);
        const ty = clamp(cy + off.dy, 50, this.map.height - 50);
        const d = dist(f.x, f.y, tx, ty);
        const totalTime = clamp(0.45 + d / 780, 0.45, 0.9);
        this.projectiles.push({
          id: this.nextEntityId++,
          ownerId: f.id,
          team: f.team,
          brawlerId: f.brawlerId,
          kind: 'bottle',
          x: f.x,
          y: f.y,
          vx: 0,
          vy: 0,
          startX: f.x,
          startY: f.y,
          targetX: tx,
          targetY: ty,
          travelTime: 0,
          totalTime,
          maxDist: d,
          damage: Math.round(620 * scale),
          radius: 11,
          pierce: false,
          knockback: 0,
          hitIds: new Set(),
          color: '#A3E635',
          spin: 0,
        });
      }
    } else if (f.brawlerId === 'kosyara') {
      // Piercing 10-bullet barrage
      if (f.isPlayer) this.addShake(6);
      f.stealthTimer = 0;
      f.pendingBurst = {
        count: 10,
        timer: 0,
        interval: 0.055,
        angle: f.aimAngle,
        isSuper: true,
      };
    } else if (f.brawlerId === 'supernova') {
      // Dash forward + massive star shockwave explosion
      if (f.isPlayer) this.addShake(11);
      f.stealthTimer = 0;
      f.dashTimer = 0.2;
      f.dashAngle = f.aimAngle;
      const blastX = clamp(f.x + Math.cos(f.aimAngle) * 115, 40, this.map.width - 40);
      const blastY = clamp(f.y + Math.sin(f.aimAngle) * 115, 40, this.map.height - 40);
      this.shockwaves.push({
        x: blastX,
        y: blastY,
        radius: 20,
        maxRadius: 215,
        life: 0.36,
        maxLife: 0.36,
        color: '#FDE047',
        lineWidth: 14,
      });
      this.shockwaves.push({
        x: blastX,
        y: blastY,
        radius: 10,
        maxRadius: 175,
        life: 0.3,
        maxLife: 0.3,
        color: '#FB7185',
        lineWidth: 8,
      });
      this.spawnParticles(blastX, blastY, '#FDE047', 22, 300, 7, 'star');
      this.spawnParticles(blastX, blastY, '#FB7185', 14, 220, 6, 'circle');
      const blastDmg = Math.round(1450 * scale);
      for (const o of this.fighters) {
        if (!o.alive || o.team === f.team) continue;
        const d = dist(blastX, blastY, o.x, o.y);
        if (d <= 210) {
          this.dealDamage(o, blastDmg, f, false);
          const a = Math.atan2(o.y - blastY, o.x - blastX);
          this.applyKnockback(o, Math.cos(a) * 220, Math.sin(a) * 220);
        }
      }
      // Also shatter nearby crates
      for (const obs of this.map.obstacles) {
        if (obs.kind !== 'crate' || obs.hp <= 0) continue;
        const cx = obs.x + obs.w / 2;
        const cy = obs.y + obs.h / 2;
        if (dist(blastX, blastY, cx, cy) <= 215) {
          this.damageObstacle(obs, blastDmg);
        }
      }
    } else if (f.brawlerId === 'liun') {
      // Turn invisible for 5 seconds + speed boost
      f.stealthTimer = 5.0;
      this.spawnParticles(f.x, f.y, '#4ADE80', 18, 160, 7, 'circle');
      this.shockwaves.push({
        x: f.x,
        y: f.y,
        radius: 10,
        maxRadius: 72,
        life: 0.32,
        maxLife: 0.32,
        color: '#4ADE80',
        lineWidth: 5,
      });
      if (f.isPlayer) {
        this.spawnText(f.x, f.y - 36, 'Невидимка!', '#4ADE80', 1.15);
      }
    } else if (f.brawlerId === 'emza') {
      // Hype Zone: pulsing violet aura around Emza for 4.5s that damages and slows foes
      f.stealthTimer = 0;
      f.auraTimer = 4.5;
      f.auraTick = 0.05;
      this.shockwaves.push({
        x: f.x,
        y: f.y,
        radius: 25,
        maxRadius: 175,
        life: 0.35,
        maxLife: 0.35,
        color: '#C084FC',
        lineWidth: 9,
      });
      this.spawnParticles(f.x, f.y, '#C084FC', 18, 180, 6, 'star');
      if (f.isPlayer) {
        this.spawnText(f.x, f.y - 38, 'Хайп-зона!', '#D8B4FE', 1.15);
      }
    } else if (f.brawlerId === 'melodi') {
      // Triple Encore dash: fast forward karaoke dash + musical blast at destination
      if (f.isPlayer) this.addShake(7);
      f.stealthTimer = 0;
      f.dashTimer = 0.24;
      f.dashAngle = f.aimAngle;
      f.orbitNotes = Math.min(3, f.orbitNotes + 1);
      const endX = clamp(f.x + Math.cos(f.aimAngle) * 145, 40, this.map.width - 40);
      const endY = clamp(f.y + Math.sin(f.aimAngle) * 145, 40, this.map.height - 40);
      this.shockwaves.push({
        x: endX,
        y: endY,
        radius: 16,
        maxRadius: 120,
        life: 0.3,
        maxLife: 0.3,
        color: '#F472B6',
        lineWidth: 9,
      });
      this.spawnParticles(f.x, f.y, '#F472B6', 14, 210, 6, 'star');
      const dashDmg = Math.round(920 * scale);
      for (const o of this.fighters) {
        if (!o.alive || o.team === f.team) continue;
        if (dist(endX, endY, o.x, o.y) <= 125 + o.radius) {
          this.dealDamage(o, dashDmg, f, false);
        }
      }
    }

    return true;
  }

  private tryAttack(f: Fighter, isAI = false): boolean {
    if (!f.alive || f.attackCooldown > 0 || f.ammo < 1 || f.pendingBurst) return false;
    const def = BRAWLER_MAP[f.brawlerId];
    f.ammo -= 1;
    f.attackCooldown = def.attackCooldown;
    f.outOfCombatTimer = 0;
    f.stealthTimer = 0;
    f.recoil = 0.14;

    const scale = this.getDamageScale(f);
    if (f.isPlayer || dist(f.x, f.y, this.camX, this.camY) < 620) {
      sound.shot(f.brawlerId, false);
    }

    if (f.brawlerId === 'shuli') {
      // Inverted-triangle attack: wide base near Shuli, converges cleanly into a point at max range
      if (f.isPlayer) this.addShake(3.2);
      const pellets = 5;
      const baseHalfWidth = 68;
      const apexDist = def.attackRange;
      const apexX = f.x + Math.cos(f.aimAngle) * apexDist;
      const apexY = f.y + Math.sin(f.aimAngle) * apexDist;
      const perpAngle = f.aimAngle + Math.PI / 2;
      const forwardOffset = f.radius + 6;

      for (let i = 0; i < pellets; i++) {
        const t = i / (pellets - 1) - 0.5; // -0.5 .. 0.5
        const lateral = t * baseHalfWidth * 2;
        const sx = f.x + Math.cos(f.aimAngle) * forwardOffset + Math.cos(perpAngle) * lateral;
        const sy = f.y + Math.sin(f.aimAngle) * forwardOffset + Math.sin(perpAngle) * lateral;
        const toApexX = apexX - sx;
        const toApexY = apexY - sy;
        const travelDist = Math.hypot(toApexX, toApexY);
        const dirAngle = Math.atan2(toApexY, toApexX);
        const speed = 720 * (travelDist / apexDist);
        this.projectiles.push({
          id: this.nextEntityId++,
          ownerId: f.id,
          team: f.team,
          brawlerId: f.brawlerId,
          kind: 'pellet',
          x: sx,
          y: sy,
          vx: Math.cos(dirAngle) * speed,
          vy: Math.sin(dirAngle) * speed,
          startX: sx,
          startY: sy,
          maxDist: travelDist + 10,
          damage: Math.round(300 * scale),
          radius: 7,
          pierce: false,
          knockback: 22,
          hitIds: new Set(),
          color: '#E9D5FF',
          spin: 0,
        });
      }
      this.spawnParticles(f.x + Math.cos(f.aimAngle) * 26, f.y + Math.sin(f.aimAngle) * 26, '#F59E0B', 6, 150, 4);
    } else if (f.brawlerId === 'burli') {
      let targetDist = def.attackRange * 0.78;
      if (!isAI && this.hasMouseMoved && !this.aimStick.active) {
        const worldMouse = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
        targetDist = clamp(dist(f.x, f.y, worldMouse.x, worldMouse.y), 90, def.attackRange);
      } else if (isAI) {
        const foe = this.findNearestEnemy(f, def.attackRange + 50);
        if (foe) {
          targetDist = clamp(dist(f.x, f.y, foe.x, foe.y), 90, def.attackRange);
        }
      }
      const tx = clamp(f.x + Math.cos(f.aimAngle) * targetDist, 45, this.map.width - 45);
      const ty = clamp(f.y + Math.sin(f.aimAngle) * targetDist, 45, this.map.height - 45);
      const totalTime = clamp(0.38 + targetDist / 840, 0.38, 0.8);
      this.projectiles.push({
        id: this.nextEntityId++,
        ownerId: f.id,
        team: f.team,
        brawlerId: f.brawlerId,
        kind: 'bottle',
        x: f.x,
        y: f.y,
        vx: 0,
        vy: 0,
        startX: f.x,
        startY: f.y,
        targetX: tx,
        targetY: ty,
        travelTime: 0,
        totalTime,
        maxDist: targetDist,
        damage: Math.round(620 * scale),
        radius: 10,
        pierce: false,
        knockback: 0,
        hitIds: new Set(),
        color: '#84CC16',
        spin: 0,
      });
    } else if (f.brawlerId === 'kosyara') {
      f.pendingBurst = {
        count: 6,
        timer: 0,
        interval: 0.068,
        angle: f.aimAngle,
        isSuper: false,
      };
    } else if (f.brawlerId === 'supernova') {
      if (f.isPlayer) this.addShake(2.8);
      const speed = 560;
      this.projectiles.push({
        id: this.nextEntityId++,
        ownerId: f.id,
        team: f.team,
        brawlerId: f.brawlerId,
        kind: 'orb',
        x: f.x + Math.cos(f.aimAngle) * (f.radius + 8),
        y: f.y + Math.sin(f.aimAngle) * (f.radius + 8),
        vx: Math.cos(f.aimAngle) * speed,
        vy: Math.sin(f.aimAngle) * speed,
        startX: f.x,
        startY: f.y,
        maxDist: def.attackRange,
        damage: Math.round(1050 * scale),
        radius: 13,
        pierce: false,
        knockback: 65,
        hitIds: new Set(),
        color: '#FDE047',
        spin: 0,
        explodes: true,
      });
    } else if (f.brawlerId === 'liun') {
      f.pendingBurst = {
        count: 4,
        timer: 0,
        interval: 0.072,
        angle: f.aimAngle,
        isSuper: false,
      };
    } else if (f.brawlerId === 'emza') {
      // Wide piercing toxic hairspray cloud (3 puffs in a fan)
      const spread = 0.28;
      for (let i = -1; i <= 1; i++) {
        const a = f.aimAngle + i * spread;
        const speed = 430;
        this.projectiles.push({
          id: this.nextEntityId++,
          ownerId: f.id,
          team: f.team,
          brawlerId: f.brawlerId,
          kind: 'spray',
          x: f.x + Math.cos(a) * (f.radius + 10),
          y: f.y + Math.sin(a) * (f.radius + 10),
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          startX: f.x,
          startY: f.y,
          maxDist: def.attackRange,
          damage: Math.round(540 * scale),
          radius: 26,
          pierce: true,
          knockback: 18,
          hitIds: new Set(),
          color: '#C084FC',
          spin: Math.random() * Math.PI * 2,
        });
      }
      this.spawnParticles(f.x + Math.cos(f.aimAngle) * 28, f.y + Math.sin(f.aimAngle) * 28, '#E879F9', 8, 120, 6);
    } else if (f.brawlerId === 'melodi') {
      // Fast musical note that grants an orbiting note on hit!
      const speed = 780;
      this.projectiles.push({
        id: this.nextEntityId++,
        ownerId: f.id,
        team: f.team,
        brawlerId: f.brawlerId,
        kind: 'note',
        x: f.x + Math.cos(f.aimAngle) * (f.radius + 8),
        y: f.y + Math.sin(f.aimAngle) * (f.radius + 8),
        vx: Math.cos(f.aimAngle) * speed,
        vy: Math.sin(f.aimAngle) * speed,
        startX: f.x,
        startY: f.y,
        maxDist: def.attackRange,
        damage: Math.round(780 * scale),
        radius: 11,
        pierce: false,
        knockback: 25,
        hitIds: new Set(),
        color: '#F472B6',
        spin: 0,
      });
    }

    return true;
  }

  private fireBurstShot(f: Fighter) {
    if (!f.pendingBurst) return;
    const burst = f.pendingBurst;
    const def = BRAWLER_MAP[f.brawlerId];
    const scale = this.getDamageScale(f);

    if (f.brawlerId === 'kosyara') {
      const lateral = ((burst.count % 2) === 0 ? -1 : 1) * 7;
      const perp = burst.angle + Math.PI / 2;
      const speed = burst.isSuper ? 880 : 790;
      const slightJitter = (Math.random() - 0.5) * 0.025;
      const a = burst.angle + slightJitter;
      this.projectiles.push({
        id: this.nextEntityId++,
        ownerId: f.id,
        team: f.team,
        brawlerId: f.brawlerId,
        kind: burst.isSuper ? 'super_bullet' : 'bullet',
        x: f.x + Math.cos(burst.angle) * (f.radius + 6) + Math.cos(perp) * lateral,
        y: f.y + Math.sin(burst.angle) * (f.radius + 6) + Math.sin(perp) * lateral,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        startX: f.x,
        startY: f.y,
        maxDist: burst.isSuper ? def.attackRange * 1.25 : def.attackRange,
        damage: Math.round((burst.isSuper ? 340 : 310) * scale),
        radius: burst.isSuper ? 8 : 6,
        pierce: burst.isSuper,
        knockback: burst.isSuper ? 45 : 8,
        hitIds: new Set(),
        color: burst.isSuper ? '#FACC15' : '#38BDF8',
        spin: 0,
      });
    } else if (f.brawlerId === 'liun') {
      const idx = 4 - burst.count;
      const spread = (idx - 1.5) * 0.085;
      const a = burst.angle + spread;
      const speed = 770;
      this.projectiles.push({
        id: this.nextEntityId++,
        ownerId: f.id,
        team: f.team,
        brawlerId: f.brawlerId,
        kind: 'spinner',
        x: f.x + Math.cos(a) * (f.radius + 6),
        y: f.y + Math.sin(a) * (f.radius + 6),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        startX: f.x,
        startY: f.y,
        maxDist: def.attackRange,
        damage: Math.round(470 * scale),
        radius: 9,
        pierce: false,
        knockback: 10,
        hitIds: new Set(),
        color: '#E2E8F0',
        spin: 0,
        falloff: true,
      });
    }
  }

  private applyKnockback(f: Fighter, kx: number, ky: number) {
    const nx = clamp(f.x + kx * 0.16, f.radius, this.map.width - f.radius);
    const ny = clamp(f.y + ky * 0.16, f.radius, this.map.height - f.radius);
    let rx = nx;
    let ry = ny;
    for (const obs of this.map.obstacles) {
      if (obs.kind === 'bush' || (obs.kind === 'crate' && obs.hp <= 0)) continue;
      const res = circleRectResolve(rx, ry, f.radius, obs);
      rx = res.x;
      ry = res.y;
    }
    f.x = rx;
    f.y = ry;
  }

  private damageObstacle(obs: RectObstacle, amount: number) {
    if (obs.kind !== 'crate' || obs.hp <= 0) return;
    obs.hp -= amount;
    obs.hitFlash = 0.12;
    this.spawnText(obs.x + obs.w / 2, obs.y + 8, `-${amount}`, '#FDE68A', 0.9);
    if (obs.hp <= 0) {
      obs.hp = 0;
      sound.crateBreak();
      const cx = obs.x + obs.w / 2;
      const cy = obs.y + obs.h / 2;
      this.spawnParticles(cx, cy, '#B45309', 14, 180, 6, 'square');
      this.spawnParticles(cx, cy, '#F59E0B', 6, 120, 4, 'square');
      this.pickups.push({
        id: this.nextEntityId++,
        kind: 'cube',
        x: cx,
        y: cy,
        vy: 0,
        bob: Math.random() * Math.PI * 2,
      });
    }
  }

  private dealDamage(target: Fighter, amount: number, attacker: Fighter | null, isStorm = false) {
    if (!target.alive) return;
    const dmg = Math.max(1, Math.round(amount));
    target.hp -= dmg;
    target.hitFlash = 0.14;
    target.outOfCombatTimer = 0;

    if (!isStorm && target.stealthTimer > 0 && dmg > 100) {
      // Taking damage briefly flickers stealth but doesn't cancel entirely
    }

    if (target.isPlayer || (attacker && attacker.isPlayer)) {
      sound.hit();
    }

    this.spawnText(
      target.x,
      target.y - target.radius - 10,
      `-${dmg}`,
      isStorm ? '#4ADE80' : target.isPlayer ? '#FB7185' : '#FFFFFF',
      dmg >= 800 ? 1.2 : 1.0
    );

    if (attacker && !isStorm && attacker.team !== target.team) {
      const wasReady = attacker.superCharge >= 1;
      attacker.superCharge = Math.min(1, attacker.superCharge + dmg / attacker.superNeeded);
      if (attacker.isPlayer && !wasReady && attacker.superCharge >= 1 && !this.superReadyNotified) {
        this.superReadyNotified = true;
        sound.superReady();
        this.spawnText(attacker.x, attacker.y - 46, 'СУПЕР ГОТОВ!', '#FACC15', 1.2);
      }
    }

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.pendingBurst = null;
      this.spawnParticles(target.x, target.y, BRAWLER_MAP[target.brawlerId].accentColor, 20, 220, 7, 'circle');
      this.spawnParticles(target.x, target.y, '#FFFFFF', 10, 180, 5, 'star');

      if (attacker && attacker.id !== target.id) {
        attacker.kills += 1;
        if (attacker.isPlayer) {
          sound.kill();
          this.addShake(8);
        }
        this.pushFeed(
          `${attacker.name} выбил ${target.name}`,
          attacker.team === 0 ? '#4ADE80' : '#FB7185'
        );
      } else {
        this.pushFeed(`${target.name} сгорел в яде`, '#A3E635');
      }

      if (this.config.mode === 'showdown') {
        const dropCount = Math.min(5, 1 + Math.floor(target.cubes / 2));
        for (let i = 0; i < dropCount; i++) {
          const a = (i / dropCount) * Math.PI * 2;
          const r = dropCount === 1 ? 0 : 22;
          this.pickups.push({
            id: this.nextEntityId++,
            kind: 'cube',
            x: clamp(target.x + Math.cos(a) * r, 40, this.map.width - 40),
            y: clamp(target.y + Math.sin(a) * r, 40, this.map.height - 40),
            vy: 0,
            bob: Math.random() * Math.PI * 2,
          });
        }
        this.checkShowdownEnd();
      } else {
        // Gem grab: drop all gems
        const dropped = target.gems;
        target.gems = 0;
        for (let i = 0; i < dropped; i++) {
          const a = (i / Math.max(1, dropped)) * Math.PI * 2 + Math.random() * 0.4;
          const r = 18 + Math.random() * 28;
          this.pickups.push({
            id: this.nextEntityId++,
            kind: 'gem',
            x: clamp(target.x + Math.cos(a) * r, 40, this.map.width - 40),
            y: clamp(target.y + Math.sin(a) * r, 40, this.map.height - 40),
            vy: 0,
            bob: Math.random() * Math.PI * 2,
          });
        }
        target.respawnTimer = 3.5;
      }
    }
  }

  private checkShowdownEnd() {
    if (this.ended) return;
    const alive = this.fighters.filter((f) => f.alive);
    const player = this.getPlayer();
    if (!player) return;

    if (!player.alive) {
      const place = alive.length + 1;
      this.finishMatch(place <= 2, place);
    } else if (alive.length <= 1) {
      this.finishMatch(true, 1);
    }
  }

  private finishMatch(won: boolean, place: number, teamGems?: number, enemyGems?: number) {
    if (this.ended) return;
    this.ended = true;

    let trophiesDelta = 0;
    let coinsEarned = 0;
    if (this.config.mode === 'showdown') {
      const table = [0, 10, 7, 4, 1, -2, -4];
      trophiesDelta = this.config.isTrial ? 0 : table[clamp(place, 1, 6)];
      coinsEarned = this.config.isTrial ? 0 : Math.max(12, 48 - (place - 1) * 7);
    } else {
      trophiesDelta = this.config.isTrial ? 0 : won ? 8 : -3;
      coinsEarned = this.config.isTrial ? 0 : won ? 45 : 18;
    }

    if (won) sound.victory();
    else sound.defeat();

    const player = this.getPlayer();
    this.callbacks.onMatchEnd({
      mode: this.config.mode,
      isTrial: this.config.isTrial,
      brawlerId: this.config.brawlerId,
      won,
      place,
      totalFighters: this.fighters.length,
      kills: player ? player.kills : 0,
      trophiesDelta,
      coinsEarned,
      durationSec: Math.round(this.matchTime),
      teamGems,
      enemyGems,
    });
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: this.camX + (sx - rect.width / 2),
      y: this.camY + (sy - rect.height / 2),
    };
  }

  private update(dt: number) {
    this.matchTime += dt;

    // Storm shrink in showdown
    if (this.config.mode === 'showdown') {
      if (this.matchTime > 6) {
        const minR = 140;
        this.stormRadius = Math.max(minR, this.stormRadius - 17 * dt);
      }
      this.stormTarget = this.stormRadius;
    }

    // Gem grab spawner & countdown
    if (this.config.mode === 'gemgrab' && this.map.mineCenter) {
      const groundGems = this.pickups.filter((p) => p.kind === 'gem').length;
      const heldGems = this.fighters.reduce((s, f) => s + f.gems, 0);
      if (groundGems + heldGems < 24) {
        this.gemSpawnTimer -= dt;
        if (this.gemSpawnTimer <= 0) {
          this.gemSpawnTimer = 4.6;
          const a = Math.random() * Math.PI * 2;
          const r = 18 + Math.random() * 26;
          this.pickups.push({
            id: this.nextEntityId++,
            kind: 'gem',
            x: this.map.mineCenter.x + Math.cos(a) * r,
            y: this.map.mineCenter.y + Math.sin(a) * r,
            vy: 0,
            bob: 0,
          });
          this.spawnParticles(this.map.mineCenter.x, this.map.mineCenter.y, '#C084FC', 8, 120, 4, 'star');
        }
      }

      const teamGems = this.fighters.filter((f) => f.team === 0).reduce((s, f) => s + f.gems, 0);
      const enemyGems = this.fighters.filter((f) => f.team === 1).reduce((s, f) => s + f.gems, 0);
      if (teamGems >= 10 && teamGems > enemyGems) {
        if (this.countdownTeam !== 0) {
          this.countdownTeam = 0;
          this.countdown = 10;
        } else if (this.countdown !== null) {
          this.countdown -= dt;
          if (this.countdown <= 0) {
            this.finishMatch(true, 1, teamGems, enemyGems);
          }
        }
      } else if (enemyGems >= 10 && enemyGems > teamGems) {
        if (this.countdownTeam !== 1) {
          this.countdownTeam = 1;
          this.countdown = 10;
        } else if (this.countdown !== null) {
          this.countdown -= dt;
          if (this.countdown <= 0) {
            this.finishMatch(false, 2, teamGems, enemyGems);
          }
        }
      } else {
        this.countdown = null;
        this.countdownTeam = null;
      }
    }

    // Update obstacles hit flash
    for (const obs of this.map.obstacles) {
      if (obs.hitFlash > 0) obs.hitFlash = Math.max(0, obs.hitFlash - dt);
    }

    // Update fighters
    for (const f of this.fighters) {
      this.updateFighter(f, dt);
    }

    // Update projectiles
    this.updateProjectiles(dt);

    // Update puddles
    this.updatePuddles(dt);

    // Update pickups
    this.updatePickups(dt);

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const t = 1 - Math.max(0, s.life) / s.maxLife;
      s.radius = s.maxRadius * (1 - Math.pow(1 - t, 3));
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Update floating texts
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.94;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    // Update kill feed
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].ttl -= dt;
      if (this.killFeed[i].ttl <= 0) this.killFeed.splice(i, 1);
    }

    // Camera follow player with smooth lookahead
    const player = this.getPlayer();
    if (player) {
      let targetX = player.x;
      let targetY = player.y;
      if (player.alive && this.hasMouseMoved && !this.aimStick.active) {
        const mw = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
        const dx = clamp(mw.x - player.x, -300, 300);
        const dy = clamp(mw.y - player.y, -300, 300);
        targetX += dx * 0.12;
        targetY += dy * 0.12;
      }
      this.camX += (targetX - this.camX) * Math.min(1, dt * 8);
      this.camY += (targetY - this.camY) * Math.min(1, dt * 8);

      const vw = this.canvas.getBoundingClientRect().width;
      const vh = this.canvas.getBoundingClientRect().height;
      const pad = 160;
      if (this.map.width + pad * 2 > vw) {
        this.camX = clamp(this.camX, vw / 2 - pad, this.map.width - vw / 2 + pad);
      } else {
        this.camX = this.map.width / 2;
      }
      if (this.map.height + pad * 2 > vh) {
        this.camY = clamp(this.camY, vh / 2 - pad, this.map.height - vh / 2 + pad);
      } else {
        this.camY = this.map.height / 2;
      }
    }

    this.shakeMag = Math.max(0, this.shakeMag - dt * 28);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateFighter(f: Fighter, dt: number) {
    if (!f.alive) {
      if (this.config.mode === 'gemgrab' && f.respawnTimer > 0) {
        f.respawnTimer -= dt;
        if (f.respawnTimer <= 0) {
          const teamList = this.map.teamSpawns![f.team];
          const spawn = teamList[Math.floor(Math.random() * teamList.length)];
          f.alive = true;
          f.x = spawn.x;
          f.y = spawn.y;
          f.hp = f.maxHp;
          f.ammo = f.maxAmmo;
          f.stealthTimer = 0;
          f.outOfCombatTimer = 0;
          this.spawnParticles(f.x, f.y, '#FFFFFF', 12, 130, 5);
        }
      }
      return;
    }

    const def = BRAWLER_MAP[f.brawlerId];
    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
    if (f.recoil > 0) f.recoil = Math.max(0, f.recoil - dt);
    if (f.attackCooldown > 0) f.attackCooldown = Math.max(0, f.attackCooldown - dt);
    if (f.stealthTimer > 0) f.stealthTimer = Math.max(0, f.stealthTimer - dt);
    if (f.slowTimer > 0) f.slowTimer = Math.max(0, f.slowTimer - dt);

    // Emza Hype Zone aura damage + slow
    if (f.auraTimer > 0) {
      f.auraTimer = Math.max(0, f.auraTimer - dt);
      f.auraTick -= dt;
      if (f.auraTick <= 0) {
        f.auraTick = 0.6;
        const auraDmg = Math.round(420 * this.getDamageScale(f));
        for (const o of this.fighters) {
          if (!o.alive || o.team === f.team) continue;
          if (dist(f.x, f.y, o.x, o.y) <= 175 + o.radius) {
            o.slowTimer = 0.85;
            this.dealDamage(o, auraDmg, f, false);
          }
        }
      }
    }

    // Melodi orbiting musical notes
    if (f.orbitNotes > 0) {
      f.orbitAngle += dt * 4.4;
      for (const key of Object.keys(f.orbitHitTimers)) {
        f.orbitHitTimers[key] -= dt;
        if (f.orbitHitTimers[key] <= 0) delete f.orbitHitTimers[key];
      }
      const noteDmg = Math.round(620 * this.getDamageScale(f));
      for (let n = 0; n < f.orbitNotes; n++) {
        const na = f.orbitAngle + (n / f.orbitNotes) * Math.PI * 2;
        const nx = f.x + Math.cos(na) * 66;
        const ny = f.y + Math.sin(na) * 66;
        for (const o of this.fighters) {
          if (!o.alive || o.team === f.team || f.orbitHitTimers[o.id]) continue;
          if (dist(nx, ny, o.x, o.y) <= o.radius + 16) {
            f.orbitHitTimers[o.id] = 0.62;
            this.dealDamage(o, noteDmg, f, false);
            this.spawnParticles(nx, ny, '#F472B6', 7, 130, 5, 'star');
          }
        }
        for (const obs of this.map.obstacles) {
          if (obs.kind !== 'crate' || obs.hp <= 0) continue;
          const ck = `crate_${obs.id}`;
          if (f.orbitHitTimers[ck]) continue;
          if (circleIntersectsRect(nx, ny, 16, obs)) {
            f.orbitHitTimers[ck] = 0.65;
            this.damageObstacle(obs, noteDmg);
          }
        }
      }
    }

    // Reload ammo
    if (f.ammo < f.maxAmmo) {
      f.ammo = Math.min(f.maxAmmo, f.ammo + dt / f.reloadTime);
    }

    // Passive health regen out of combat
    f.outOfCombatTimer += dt;
    if (f.outOfCombatTimer > 3.2 && f.hp < f.maxHp) {
      f.regenTimer += dt;
      if (f.regenTimer >= 0.9) {
        f.regenTimer = 0;
        const heal = Math.round(f.maxHp * 0.13);
        f.hp = Math.min(f.maxHp, f.hp + heal);
        if (f.isPlayer) {
          this.spawnText(f.x, f.y - f.radius - 10, `+${heal}`, '#4ADE80', 0.9);
        }
      }
    }

    // Process burst weapon shots
    if (f.pendingBurst) {
      f.pendingBurst.timer -= dt;
      if (f.pendingBurst.timer <= 0) {
        this.fireBurstShot(f);
        f.pendingBurst.count -= 1;
        f.pendingBurst.timer = f.pendingBurst.interval;
        if (f.pendingBurst.count <= 0) {
          f.pendingBurst = null;
        }
      }
    }

    // Movement vector
    let mx = 0;
    let my = 0;

    if (f.dashTimer > 0) {
      f.dashTimer -= dt;
      mx = Math.cos(f.dashAngle) * 2.55;
      my = Math.sin(f.dashAngle) * 2.55;
      this.spawnParticles(f.x, f.y, '#FDE047', 1, 40, 5, 'star');
    } else if (f.isPlayer) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

      if (Math.hypot(this.moveStick.x, this.moveStick.y) > 0.08) {
        mx = this.moveStick.x;
        my = this.moveStick.y;
      }

      if (this.aimStick.active && Math.hypot(this.aimStick.x, this.aimStick.y) > 0.12) {
        f.aimAngle = Math.atan2(this.aimStick.y, this.aimStick.x);
        this.tryAttack(f, false);
      } else if (this.hasMouseMoved) {
        const mw = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
        f.aimAngle = Math.atan2(mw.y - f.y, mw.x - f.x);
      }

      if (this.mouseDown && !this.aimStick.active) {
        this.tryAttack(f, false);
      }
      if (this.superQueued) {
        this.superQueued = false;
        this.trySuper(f);
      }
    } else {
      const move = this.computeAI(f, dt);
      mx = move.x;
      my = move.y;
    }

    const len = Math.hypot(mx, my);
    if (len > 1 && f.dashTimer <= 0) {
      mx /= len;
      my /= len;
    }

    const speedBoost = (f.stealthTimer > 0 ? 1.32 : 1.0) * (f.slowTimer > 0 ? 0.64 : 1.0);
    const speed = def.speed * speedBoost;
    f.vx = mx * speed;
    f.vy = my * speed;

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // World bounds
    f.x = clamp(f.x, f.radius + 8, this.map.width - f.radius - 8);
    f.y = clamp(f.y, f.radius + 8, this.map.height - f.radius - 8);

    // Obstacle collision
    f.inBush = false;
    for (const obs of this.map.obstacles) {
      if (obs.kind === 'bush') {
        if (pointInRect(f.x, f.y, obs)) {
          f.inBush = true;
        }
      } else if (obs.kind === 'wall' || (obs.kind === 'crate' && obs.hp > 0)) {
        const res = circleRectResolve(f.x, f.y, f.radius, obs);
        if (res.hit) {
          f.x = res.x;
          f.y = res.y;
        }
      }
    }

    // Gentle fighter separation
    for (const o of this.fighters) {
      if (!o.alive || o.id === f.id) continue;
      const d = dist(f.x, f.y, o.x, o.y);
      const minD = f.radius + o.radius - 2;
      if (d < minD && d > 0.001) {
        const push = (minD - d) * 0.5;
        const nx = (f.x - o.x) / d;
        const ny = (f.y - o.y) / d;
        f.x += nx * push;
        f.y += ny * push;
      }
    }

    // Showdown poison storm tick
    if (this.config.mode === 'showdown') {
      const cx = this.map.width / 2;
      const cy = this.map.height / 2;
      if (dist(f.x, f.y, cx, cy) > this.stormRadius) {
        f.stormTick += dt;
        if (f.stormTick >= 0.85) {
          f.stormTick = 0;
          this.dealDamage(f, Math.round(f.maxHp * 0.14), null, true);
        }
      } else {
        f.stormTick = 0;
      }
    }
  }

  private computeAI(f: Fighter, dt: number): { x: number; y: number } {
    const def = BRAWLER_MAP[f.brawlerId];
    f.aiStateTimer -= dt;
    f.aiFireTimer -= dt;

    const cx = this.map.width / 2;
    const cy = this.map.height / 2;

    // 1. Escape toxic storm first
    if (this.config.mode === 'showdown') {
      const dCenter = dist(f.x, f.y, cx, cy);
      if (dCenter > this.stormRadius - 90) {
        const a = Math.atan2(cy - f.y, cx - f.x);
        return { x: Math.cos(a), y: Math.sin(a) };
      }
    }

    // 2. Find nearest visible enemy
    const enemy = this.findNearestEnemy(f, 520, true);

    // 3. Look for pickups (gems in gemgrab, cubes in showdown)
    let bestPickup: Pickup | null = null;
    let bestPickupDist = 340;
    for (const p of this.pickups) {
      const d = dist(f.x, f.y, p.x, p.y);
      if (this.config.mode === 'gemgrab' && p.kind === 'gem' && d < bestPickupDist + 200) {
        bestPickupDist = d;
        bestPickup = p;
      } else if (this.config.mode === 'showdown' && p.kind === 'cube' && d < bestPickupDist) {
        bestPickupDist = d;
        bestPickup = p;
      }
    }

    // Retreat if carrying lots of gems or very low HP
    if (this.config.mode === 'gemgrab' && f.gems >= 6 && enemy && f.hp < f.maxHp * 0.7) {
      const homeY = f.team === 0 ? this.map.height - 150 : 150;
      const a = Math.atan2(homeY - f.y, cx - f.x);
      f.aimAngle = Math.atan2(enemy.y - f.y, enemy.x - f.x);
      if (f.aiFireTimer <= 0 && dist(f.x, f.y, enemy.x, enemy.y) < def.attackRange) {
        this.tryAttack(f, true);
        f.aiFireTimer = 0.65;
      }
      return { x: Math.cos(a), y: Math.sin(a) };
    }

    if (enemy) {
      const dEnemy = dist(f.x, f.y, enemy.x, enemy.y);
      const targetAngle = Math.atan2(enemy.y - f.y, enemy.x - f.x);
      f.aimAngle += angleDiff(f.aimAngle, targetAngle) * Math.min(1, dt * 10);

      // Fire super when ready and in range
      if (f.superCharge >= 1 && dEnemy < def.attackRange * 0.95 && Math.random() < 0.04) {
        this.trySuper(f);
      }

      if (f.aiFireTimer <= 0 && dEnemy < def.attackRange * 1.05 && f.ammo >= 1) {
        this.tryAttack(f, true);
        f.aiFireTimer = 0.45 + Math.random() * 0.45;
      }

      if (f.aiStateTimer <= 0) {
        f.aiStateTimer = 0.8 + Math.random() * 1.0;
        f.aiStrafeDir = Math.random() < 0.5 ? 1 : -1;
      }

      const idealDist =
        f.brawlerId === 'shuli'
          ? 290
          : f.brawlerId === 'liun'
            ? 190
            : f.brawlerId === 'melodi'
              ? 200
              : f.brawlerId === 'emza'
                ? 240
                : 275;
      let moveX = 0;
      let moveY = 0;
      if (f.hp < f.maxHp * 0.28) {
        moveX -= Math.cos(targetAngle);
        moveY -= Math.sin(targetAngle);
      } else if (dEnemy > idealDist + 50) {
        moveX += Math.cos(targetAngle);
        moveY += Math.sin(targetAngle);
      } else if (dEnemy < idealDist - 55) {
        moveX -= Math.cos(targetAngle) * 0.8;
        moveY -= Math.sin(targetAngle) * 0.8;
      }
      // Strafe
      moveX += Math.cos(targetAngle + (Math.PI / 2) * f.aiStrafeDir) * 0.72;
      moveY += Math.sin(targetAngle + (Math.PI / 2) * f.aiStrafeDir) * 0.72;
      return { x: moveX, y: moveY };
    }

    if (bestPickup) {
      const a = Math.atan2(bestPickup.y - f.y, bestPickup.x - f.x);
      f.aimAngle = a;
      return { x: Math.cos(a), y: Math.sin(a) };
    }

    // Shoot nearby crate in showdown
    if (this.config.mode === 'showdown') {
      let nearestCrate: RectObstacle | null = null;
      let nearestD = 290;
      for (const obs of this.map.obstacles) {
        if (obs.kind !== 'crate' || obs.hp <= 0) continue;
        const d = dist(f.x, f.y, obs.x + obs.w / 2, obs.y + obs.h / 2);
        if (d < nearestD) {
          nearestD = d;
          nearestCrate = obs;
        }
      }
      if (nearestCrate) {
        const tx = nearestCrate.x + nearestCrate.w / 2;
        const ty = nearestCrate.y + nearestCrate.h / 2;
        f.aimAngle = Math.atan2(ty - f.y, tx - f.x);
        if (f.aiFireTimer <= 0 && nearestD < def.attackRange * 0.9 && f.ammo >= 1.2) {
          this.tryAttack(f, true);
          f.aiFireTimer = 0.7;
        }
        if (nearestD > 130) {
          return { x: Math.cos(f.aimAngle), y: Math.sin(f.aimAngle) };
        }
        return { x: 0, y: 0 };
      }
    }

    // Patrol toward arena center / mine
    if (f.aiStateTimer <= 0 || dist(f.x, f.y, f.aiGoal.x, f.aiGoal.y) < 50) {
      f.aiStateTimer = 2.0 + Math.random() * 1.5;
      const spread = this.config.mode === 'showdown' ? Math.min(360, this.stormRadius * 0.55) : 210;
      f.aiGoal = {
        x: clamp(cx + (Math.random() - 0.5) * spread * 2, 120, this.map.width - 120),
        y: clamp(cy + (Math.random() - 0.5) * spread * 2, 120, this.map.height - 120),
      };
    }
    const a = Math.atan2(f.aiGoal.y - f.y, f.aiGoal.x - f.x);
    f.aimAngle = a;
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.spin += dt * 18;

      if (p.kind === 'bottle' && p.targetX !== undefined && p.targetY !== undefined && p.totalTime) {
        p.travelTime = (p.travelTime || 0) + dt;
        const t = Math.min(1, p.travelTime / p.totalTime);
        p.x = p.startX + (p.targetX - p.startX) * t;
        p.y = p.startY + (p.targetY - p.startY) * t;
        if (t >= 1) {
          sound.splash();
          this.puddles.push({
            id: this.nextEntityId++,
            ownerId: p.ownerId,
            team: p.team,
            x: p.targetX,
            y: p.targetY,
            radius: 74,
            damage: p.damage,
            life: 2.1,
            maxLife: 2.1,
            tickTimer: 0.02,
            color: '#84CC16',
          });
          this.spawnParticles(p.targetX, p.targetY, '#A3E635', 10, 140, 5, 'circle');
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const traveled = dist(p.startX, p.startY, p.x, p.y);

      const owner = this.fighters.find((f) => f.id === p.ownerId) || null;

      // Hit world edge
      if (p.x < 0 || p.x > this.map.width || p.y < 0 || p.y > this.map.height) {
        if (p.explodes) this.explodeOrb(p, owner);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit max distance
      if (traveled >= p.maxDist) {
        if (p.explodes) this.explodeOrb(p, owner);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit obstacles
      let hitSolid = false;
      for (const obs of this.map.obstacles) {
        if (obs.kind === 'bush' || (obs.kind === 'crate' && obs.hp <= 0)) continue;
        if (circleIntersectsRect(p.x, p.y, p.radius, obs)) {
          if (obs.kind === 'crate') {
            this.damageObstacle(obs, p.damage);
            if (p.kind === 'note' && owner && owner.alive && owner.orbitNotes < 3) {
              owner.orbitNotes += 1;
            }
            if (!p.pierce) hitSolid = true;
          } else {
            if (p.kind === 'super_pellet') {
              // Shuli super bounces particles off walls nicely
              hitSolid = true;
            } else {
              hitSolid = true;
            }
          }
          if (hitSolid) break;
        }
      }

      if (hitSolid) {
        if (p.explodes) this.explodeOrb(p, owner);
        else this.spawnParticles(p.x, p.y, p.color, 5, 90, 3.5);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit fighters
      let consumed = false;
      for (const f of this.fighters) {
        if (!f.alive || f.team === p.team || p.hitIds.has(f.id)) continue;
        if (dist(p.x, p.y, f.x, f.y) <= f.radius + p.radius) {
          p.hitIds.add(f.id);
          let finalDmg = p.damage;
          if (p.falloff) {
            const ratio = clamp(traveled / p.maxDist, 0, 1);
            finalDmg = Math.round(p.damage * (1.15 - ratio * 0.58));
          }
          if (p.explodes) {
            this.explodeOrb(p, owner);
            consumed = true;
            break;
          }
          this.dealDamage(f, finalDmg, owner, false);
          if (p.kind === 'note' && owner && owner.alive && owner.orbitNotes < 3) {
            owner.orbitNotes += 1;
          }
          if (p.knockback > 0) {
            const a = Math.atan2(p.vy, p.vx);
            this.applyKnockback(f, Math.cos(a) * p.knockback, Math.sin(a) * p.knockback);
          }
          this.spawnParticles(p.x, p.y, p.color, 6, 110, 4);
          if (!p.pierce) {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private explodeOrb(p: Projectile, owner: Fighter | null) {
    sound.explosion();
    this.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 10,
      maxRadius: 96,
      life: 0.25,
      maxLife: 0.25,
      color: '#FDE047',
      lineWidth: 7,
    });
    this.spawnParticles(p.x, p.y, '#FDE047', 12, 190, 5, 'star');
    this.spawnParticles(p.x, p.y, '#FB7185', 8, 130, 5, 'circle');
    for (const f of this.fighters) {
      if (!f.alive || f.team === p.team) continue;
      if (dist(p.x, p.y, f.x, f.y) <= 95 + f.radius) {
        this.dealDamage(f, p.damage, owner, false);
      }
    }
    for (const obs of this.map.obstacles) {
      if (obs.kind !== 'crate' || obs.hp <= 0) continue;
      const cx = obs.x + obs.w / 2;
      const cy = obs.y + obs.h / 2;
      if (dist(p.x, p.y, cx, cy) <= 105) {
        this.damageObstacle(obs, p.damage);
      }
    }
  }

  private updatePuddles(dt: number) {
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const pud = this.puddles[i];
      pud.life -= dt;
      pud.tickTimer -= dt;
      if (pud.tickTimer <= 0) {
        pud.tickTimer = 0.65;
        const owner = this.fighters.find((f) => f.id === pud.ownerId) || null;
        for (const f of this.fighters) {
          if (!f.alive || f.team === pud.team) continue;
          if (dist(pud.x, pud.y, f.x, f.y) <= pud.radius + f.radius * 0.6) {
            this.dealDamage(f, pud.damage, owner, false);
          }
        }
        for (const obs of this.map.obstacles) {
          if (obs.kind !== 'crate' || obs.hp <= 0) continue;
          if (circleIntersectsRect(pud.x, pud.y, pud.radius * 0.9, obs)) {
            this.damageObstacle(obs, pud.damage);
          }
        }
      }
      if (pud.life <= 0) {
        this.puddles.splice(i, 1);
      }
    }
  }

  private updatePickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.bob += dt * 4;
      let picked = false;
      for (const f of this.fighters) {
        if (!f.alive) continue;
        if (dist(f.x, f.y, pk.x, pk.y) <= f.radius + 22) {
          if (pk.kind === 'cube') {
            f.cubes += 1;
            const bonus = Math.round(BRAWLER_MAP[f.brawlerId].baseHp * 0.1 * getLevelMultiplier(f.level));
            f.maxHp += bonus;
            f.hp = Math.min(f.maxHp, f.hp + bonus);
            this.spawnText(f.x, f.y - 34, `+1 Банка`, '#4ADE80', 1.0);
            this.spawnParticles(pk.x, pk.y, '#4ADE80', 10, 120, 4, 'star');
          } else {
            f.gems += 1;
            this.spawnText(f.x, f.y - 34, `+1 Кристалл`, '#D8B4FE', 1.05);
            this.spawnParticles(pk.x, pk.y, '#C084FC', 12, 130, 5, 'star');
          }
          if (f.isPlayer) sound.pickup(pk.kind);
          picked = true;
          break;
        }
      }
      if (picked) this.pickups.splice(i, 1);
    }
  }

  private emitHud() {
    const p = this.getPlayer();
    const aliveCount = this.fighters.filter((f) => f.alive).length;
    const teamGems = this.fighters.filter((f) => f.team === 0).reduce((s, f) => s + f.gems, 0);
    const enemyGems = this.fighters.filter((f) => f.team === 1).reduce((s, f) => s + f.gems, 0);
    const stormWarning =
      this.config.mode === 'showdown' && p && p.alive
        ? dist(p.x, p.y, this.map.width / 2, this.map.height / 2) > this.stormRadius - 30
        : false;

    this.callbacks.onHudUpdate({
      mode: this.config.mode,
      isTrial: this.config.isTrial,
      brawlerId: this.config.brawlerId,
      hp: p ? Math.ceil(p.hp) : 0,
      maxHp: p ? p.maxHp : 1,
      ammo: p ? p.ammo : 0,
      maxAmmo: p ? p.maxAmmo : 3,
      superCharge: p ? p.superCharge : 0,
      cubes: p ? p.cubes : 0,
      gems: p ? p.gems : 0,
      kills: p ? p.kills : 0,
      aliveCount,
      totalFighters: this.fighters.length,
      teamGems,
      enemyGems,
      countdown: this.countdown !== null ? Math.ceil(this.countdown) : null,
      countdownTeam: this.countdownTeam,
      stealthActive: p ? p.stealthTimer > 0 : false,
      stormWarning,
      respawning: p ? !p.alive && this.config.mode === 'gemgrab' : false,
      respawnTimer: p ? Math.max(0, p.respawnTimer) : 0,
      matchTime: this.matchTime,
      killFeed: this.killFeed.map((k) => ({ id: k.id, text: k.text, color: k.color })),
    });
  }

  private render() {
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = this.canvas.width / dpr;
    const vh = this.canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Outer backdrop
    ctx.fillStyle = '#2B3522';
    ctx.fillRect(0, 0, vw, vh);

    const shakeX = (Math.random() - 0.5) * this.shakeMag * 2;
    const shakeY = (Math.random() - 0.5) * this.shakeMag * 2;

    ctx.translate(vw / 2 - this.camX + shakeX, vh / 2 - this.camY + shakeY);

    // Arena floor
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.map.width, this.map.height);
    ctx.clip();
    if (this.groundPattern) {
      ctx.fillStyle = this.groundPattern;
    } else {
      ctx.fillStyle = this.map.groundBase;
    }
    ctx.fillRect(0, 0, this.map.width, this.map.height);

    // Central decorative arena circle / mine
    const cx = this.map.width / 2;
    const cy = this.map.height / 2;
    if (this.config.mode === 'gemgrab') {
      ctx.fillStyle = '#4C1D95';
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#E879F9';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 18);
      ctx.lineTo(cx + 14, cy);
      ctx.lineTo(cx, cy + 18);
      ctx.lineTo(cx - 14, cy);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(130, 88, 38, 0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 130, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Arena thick fence border
    ctx.strokeStyle = '#5B3E22';
    ctx.lineWidth = 16;
    ctx.strokeRect(-8, -8, this.map.width + 16, this.map.height + 16);

    // Puddles (under fighters)
    for (const pud of this.puddles) {
      const alpha = clamp(pud.life / 0.5, 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.68 * alpha;
      ctx.fillStyle = pud.team === 0 ? '#65A30D' : '#EA580C';
      ctx.beginPath();
      ctx.arc(pud.x, pud.y, pud.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pud.team === 0 ? '#D9F99D' : '#FDBA74';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Fizz bubbles
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      const t = this.matchTime * 5 + pud.id;
      for (let b = 0; b < 5; b++) {
        const bx = pud.x + Math.cos(t * 0.4 + b * 1.4) * (pud.radius * 0.52);
        const by = pud.y + Math.sin(t * 0.5 + b * 1.9) * (pud.radius * 0.45);
        const br = 4 + Math.abs(Math.sin(t + b)) * 6;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Walls and crates
    for (const obs of this.map.obstacles) {
      if (obs.kind === 'bush' || (obs.kind === 'crate' && obs.hp <= 0)) continue;
      this.drawObstacle(ctx, obs);
    }

    // Pickups
    for (const pk of this.pickups) {
      this.drawPickup(ctx, pk);
    }

    // Shockwaves
    for (const s of this.shockwaves) {
      const alpha = clamp(s.life / s.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Aim helper guide for player
    const player = this.getPlayer();
    if (player && player.alive && !this.ended) {
      const def = BRAWLER_MAP[player.brawlerId];
      ctx.save();
      if (player.brawlerId === 'shuli') {
        // Inverted triangle sight: wide base near player converging to a sharp apex at max range
        const isSuper = player.superCharge >= 1;
        const halfW = isSuper ? 96 : 68;
        const apexDist = isSuper ? def.attackRange * 1.15 : def.attackRange;
        const fwd = player.radius + 8;
        const perp = player.aimAngle + Math.PI / 2;
        const baseL = {
          x: player.x + Math.cos(player.aimAngle) * fwd + Math.cos(perp) * halfW,
          y: player.y + Math.sin(player.aimAngle) * fwd + Math.sin(perp) * halfW,
        };
        const baseR = {
          x: player.x + Math.cos(player.aimAngle) * fwd - Math.cos(perp) * halfW,
          y: player.y + Math.sin(player.aimAngle) * fwd - Math.sin(perp) * halfW,
        };
        const apex = {
          x: player.x + Math.cos(player.aimAngle) * apexDist,
          y: player.y + Math.sin(player.aimAngle) * apexDist,
        };
        ctx.fillStyle = isSuper ? 'rgba(250, 204, 21, 0.14)' : 'rgba(168, 85, 247, 0.12)';
        ctx.strokeStyle = isSuper ? 'rgba(250, 204, 21, 0.45)' : 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(baseL.x, baseL.y);
        ctx.lineTo(baseR.x, baseR.y);
        ctx.lineTo(apex.x, apex.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Sharp focal target ring at apex
        ctx.beginPath();
        ctx.arc(apex.x, apex.y, isSuper ? 12 : 8, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = player.superCharge >= 1 ? 'rgba(250, 204, 21, 0.35)' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.moveTo(player.x + Math.cos(player.aimAngle) * 32, player.y + Math.sin(player.aimAngle) * 32);
        ctx.lineTo(player.x + Math.cos(player.aimAngle) * Math.min(200, def.attackRange * 0.6), player.y + Math.sin(player.aimAngle) * Math.min(200, def.attackRange * 0.6));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Fighters
    for (const f of this.fighters) {
      if (!f.alive) continue;
      if (player && !f.isPlayer && !this.isVisibleTo(f, player)) continue;
      this.drawFighter(ctx, f);
    }

    // Bushes rendered semi-translucent when player is inside
    for (const obs of this.map.obstacles) {
      if (obs.kind !== 'bush') continue;
      const playerInside = player && player.alive && pointInRect(player.x, player.y, obs);
      this.drawBush(ctx, obs, Boolean(playerInside));
    }

    // Projectiles
    for (const p of this.projectiles) {
      this.drawProjectile(ctx, p);
    }

    // Particles
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'square') {
        const s = p.size * alpha * 1.4;
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      } else {
        this.drawStar(ctx, p.x, p.y, 4, p.size * 1.3 * alpha, p.size * 0.55 * alpha, p.color);
      }
      ctx.restore();
    }

    // Showdown toxic storm overlay
    if (this.config.mode === 'showdown') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-1200, -1200, this.map.width + 2400, this.map.height + 2400);
      ctx.arc(cx, cy, this.stormRadius, 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(22, 163, 74, 0.34)';
      ctx.fill('evenodd');

      ctx.strokeStyle = '#86EFAC';
      ctx.lineWidth = 6;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(cx, cy, this.stormRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Floating damage/pickup texts
    for (const t of this.texts) {
      const alpha = clamp(t.life / 0.3, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(17 * t.scale)}px Rubik, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, obs: RectObstacle) {
    // Contact shadow
    ctx.fillStyle = 'rgba(30, 20, 8, 0.28)';
    ctx.fillRect(obs.x + 6, obs.y + 10, obs.w, obs.h);

    if (obs.kind === 'wall') {
      // Sandstone block front face + top lip (2.5D)
      ctx.fillStyle = '#855832';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = '#A87447';
      ctx.fillRect(obs.x + 4, obs.y + 4, obs.w - 8, obs.h - 14);
      ctx.fillStyle = '#C6905D';
      ctx.fillRect(obs.x + 8, obs.y + 8, obs.w - 16, Math.max(8, obs.h - 24));
      ctx.strokeStyle = '#3B2311';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
    } else {
      // Wooden destructible crate
      ctx.fillStyle = obs.hitFlash > 0 ? '#FEF3C7' : '#A16207';
      ctx.fillRect(obs.x + 2, obs.y + 2, obs.w - 4, obs.h - 4);
      ctx.fillStyle = obs.hitFlash > 0 ? '#FFFFFF' : '#CA8A04';
      ctx.fillRect(obs.x + 7, obs.y + 7, obs.w - 14, obs.h - 14);
      // Cross planks
      ctx.strokeStyle = '#713F12';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(obs.x + 9, obs.y + 9);
      ctx.lineTo(obs.x + obs.w - 9, obs.y + obs.h - 9);
      ctx.moveTo(obs.x + obs.w - 9, obs.y + 9);
      ctx.lineTo(obs.x + 9, obs.y + obs.h - 9);
      ctx.stroke();
      ctx.strokeStyle = '#422006';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(obs.x + 2, obs.y + 2, obs.w - 4, obs.h - 4);

      if (obs.hp < obs.maxHp) {
        const bw = obs.w - 8;
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(obs.x + 4, obs.y - 12, bw, 7);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(obs.x + 5, obs.y - 11, (bw - 2) * (obs.hp / obs.maxHp), 5);
      }
    }
  }

  private drawBush(ctx: CanvasRenderingContext2D, obs: RectObstacle, translucent: boolean) {
    ctx.save();
    ctx.globalAlpha = translucent ? 0.45 : 0.94;
    ctx.fillStyle = '#166534';
    ctx.fillRect(obs.x, obs.y, obs.w, obs.h);

    const cols = Math.max(1, Math.round(obs.w / 42));
    const rows = Math.max(1, Math.round(obs.h / 42));
    const cw = obs.w / cols;
    const ch = obs.h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = obs.x + cw * (c + 0.5);
        const by = obs.y + ch * (r + 0.5);
        ctx.fillStyle = (r + c) % 2 === 0 ? '#22C55E' : '#16A34A';
        ctx.beginPath();
        ctx.arc(bx, by, Math.min(cw, ch) * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.arc(bx - 5, by - 5, Math.min(cw, ch) * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 3;
    ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pk: Pickup) {
    const oy = Math.sin(pk.bob) * 4;
    ctx.save();
    ctx.translate(pk.x, pk.y + oy);
    if (pk.kind === 'cube') {
      ctx.fillStyle = '#052E16';
      ctx.fillRect(-13, -13, 26, 26);
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(-10, -10, 20, 20);
      ctx.fillStyle = '#BBF7D0';
      ctx.fillRect(-5, -5, 10, 10);
    } else {
      ctx.fillStyle = '#3B0764';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 16);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F5D0FE';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(4, -1);
      ctx.lineTo(-2, 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFighter(ctx: CanvasRenderingContext2D, f: Fighter) {
    ctx.save();
    if (f.stealthTimer > 0) {
      ctx.globalAlpha = f.isPlayer ? 0.48 : 0.25;
    }

    // Emza Hype Zone aura under fighter
    if (f.auraTimer > 0) {
      ctx.save();
      ctx.fillStyle = f.team === 0 ? 'rgba(192, 132, 252, 0.24)' : 'rgba(244, 63, 94, 0.24)';
      ctx.strokeStyle = f.team === 0 ? '#E879F9' : '#FB7185';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 175 + Math.sin(this.matchTime * 8) * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Melodi orbiting musical notes
    if (f.orbitNotes > 0) {
      for (let n = 0; n < f.orbitNotes; n++) {
        const na = f.orbitAngle + (n / f.orbitNotes) * Math.PI * 2;
        const nx = f.x + Math.cos(na) * 66;
        const ny = f.y + Math.sin(na) * 66;
        ctx.save();
        ctx.translate(nx, ny);
        ctx.fillStyle = '#F472B6';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.font = '900 13px Rubik, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', 0, 1);
        ctx.restore();
      }
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(20, 14, 6, 0.3)';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + f.radius * 0.72, f.radius * 0.92, f.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Super charged ring under feet
    if (f.superCharge >= 1) {
      ctx.save();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(f.x, f.y + 4, f.radius + 9 + Math.sin(this.matchTime * 10) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (f.isPlayer) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(f.x, f.y + 4, f.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.config.mode === 'gemgrab' && f.team === 0) {
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y + 4, f.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y + 4, f.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Character body with facing + recoil
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.aimAngle);
    const rx = -f.recoil * 18;
    ctx.translate(rx, 0);

    const flash = f.hitFlash > 0;
    const def = BRAWLER_MAP[f.brawlerId];

    // Weapon silhouette per brawler
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    if (f.brawlerId === 'shuli') {
      // Chunky blunderbuss shotgun
      ctx.fillStyle = flash ? '#FFFFFF' : '#78350F';
      ctx.fillRect(6, 5, 18, 9);
      ctx.fillStyle = flash ? '#FFFFFF' : '#64748B';
      ctx.fillRect(16, 4, 14, 11);
      ctx.strokeRect(16, 4, 14, 11);
    } else if (f.brawlerId === 'burli') {
      // Fizzy soda bottle in right hand
      ctx.fillStyle = flash ? '#FFFFFF' : '#84CC16';
      ctx.beginPath();
      ctx.arc(20, 11, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (f.brawlerId === 'kosyara') {
      // Twin blasters
      ctx.fillStyle = flash ? '#FFFFFF' : '#94A3B8';
      ctx.fillRect(10, -16, 17, 7);
      ctx.strokeRect(10, -16, 17, 7);
      ctx.fillRect(10, 9, 17, 7);
      ctx.strokeRect(10, 9, 17, 7);
    } else if (f.brawlerId === 'supernova') {
      // Glowing solar orb held ahead
      ctx.fillStyle = flash ? '#FFFFFF' : '#FDE047';
      ctx.beginPath();
      ctx.arc(23, 0, 8 + Math.sin(this.matchTime * 12) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
    } else if (f.brawlerId === 'liun') {
      // Spinning shuriken in hand
      ctx.save();
      ctx.translate(20, 12);
      ctx.rotate(this.matchTime * 10);
      this.drawStar(ctx, 0, 0, 4, 9, 3.5, flash ? '#FFFFFF' : '#E2E8F0');
      ctx.restore();
    } else if (f.brawlerId === 'emza') {
      // Hairspray can
      ctx.fillStyle = flash ? '#FFFFFF' : '#E879F9';
      ctx.fillRect(14, 6, 13, 10);
      ctx.strokeRect(14, 6, 13, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(25, 8, 4, 6);
    } else if (f.brawlerId === 'melodi') {
      // Headset mic + floating mini note
      ctx.fillStyle = flash ? '#FFFFFF' : '#F472B6';
      ctx.beginPath();
      ctx.arc(19, 10, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Shoulders / body
    ctx.fillStyle = flash ? '#FFFFFF' : def.accentColor;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head details per brawler
    if (f.brawlerId === 'shuli') {
      // Yellow bandana + spiky purple hair
      ctx.fillStyle = flash ? '#FFFFFF' : '#7E22CE';
      ctx.beginPath();
      ctx.arc(-2, 0, f.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flash ? '#FFFFFF' : '#FACC15';
      ctx.fillRect(-10, -f.radius * 0.65, 8, f.radius * 1.3);
      ctx.strokeRect(-10, -f.radius * 0.65, 8, f.radius * 1.3);
    } else if (f.brawlerId === 'burli') {
      // Tin bucket head + glowing eyes
      ctx.fillStyle = flash ? '#FFFFFF' : '#CBD5E1';
      ctx.beginPath();
      ctx.arc(0, 0, f.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(8, -6, 3.5, 0, Math.PI * 2);
      ctx.arc(8, 6, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.brawlerId === 'kosyara') {
      // Brown cowboy hat tilted
      ctx.fillStyle = flash ? '#FFFFFF' : '#92400E';
      ctx.beginPath();
      ctx.ellipse(-2, 0, f.radius * 0.92, f.radius * 1.02, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flash ? '#FFFFFF' : '#B45309';
      ctx.beginPath();
      ctx.arc(-2, 0, f.radius * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (f.brawlerId === 'supernova') {
      // White-coral star helmet
      ctx.fillStyle = flash ? '#FFFFFF' : '#FFF1F2';
      ctx.beginPath();
      ctx.arc(0, 0, f.radius * 0.76, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FB7185';
      ctx.fillRect(-f.radius * 0.7, -5, f.radius * 1.4, 10);
      this.drawStar(ctx, 2, 0, 5, 7, 3.2, '#FACC15');
    } else if (f.brawlerId === 'liun') {
      // Green chameleon hood + hood eyes
      ctx.fillStyle = flash ? '#FFFFFF' : '#16A34A';
      ctx.beginPath();
      ctx.arc(0, 0, f.radius * 0.84, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#BBF7D0';
      ctx.beginPath();
      ctx.arc(6, -12, 5.5, 0, Math.PI * 2);
      ctx.arc(6, 12, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(8, -12, 2.2, 0, Math.PI * 2);
      ctx.arc(8, 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.brawlerId === 'emza') {
      // Purple hair buns + white sunglasses + toilet paper scarf
      ctx.fillStyle = flash ? '#FFFFFF' : '#F1F5F9';
      ctx.beginPath();
      ctx.arc(-4, 0, f.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flash ? '#FFFFFF' : '#9333EA';
      ctx.beginPath();
      ctx.arc(-1, 0, f.radius * 0.68, 0, Math.PI * 2);
      ctx.arc(-6, -16, 8, 0, Math.PI * 2);
      ctx.arc(-6, 16, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(4, -12, 7, 10);
      ctx.fillRect(4, 2, 7, 10);
      ctx.strokeRect(4, -12, 7, 10);
      ctx.strokeRect(4, 2, 7, 10);
    } else if (f.brawlerId === 'melodi') {
      // Bright pink pigtails + gold star clips
      ctx.fillStyle = flash ? '#FFFFFF' : '#EC4899';
      ctx.beginPath();
      ctx.arc(-1, 0, f.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-6, -19, 10, 7, -0.4, 0, Math.PI * 2);
      ctx.ellipse(-6, 19, 10, 7, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawStar(ctx, 1, -13, 5, 5.5, 2.5, '#FACC15');
      this.drawStar(ctx, 1, 13, 5, 5.5, 2.5, '#FACC15');
    }
    ctx.restore();

    // Overhead HUD: Name, HP bar, Ammo bars, Cubes/Gems
    const topY = f.y - f.radius - 24;
    const barW = 54;
    const barH = 8;

    // Name label
    ctx.font = '700 11px Rubik, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.5;
    ctx.strokeText(f.name, f.x, topY - 4);
    ctx.fillStyle = f.isPlayer ? '#FDE047' : f.team === 0 ? '#86EFAC' : '#FCA5A5';
    ctx.fillText(f.name, f.x, topY - 4);

    // HP Bar
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(f.x - barW / 2 - 1, topY, barW + 2, barH + 2);
    const hpRatio = clamp(f.hp / f.maxHp, 0, 1);
    ctx.fillStyle = f.isPlayer ? '#22C55E' : f.team === 0 && this.config.mode === 'gemgrab' ? '#4ADE80' : '#EF4444';
    ctx.fillRect(f.x - barW / 2, topY + 1, barW * hpRatio, barH);

    // HP Numeric
    ctx.font = '800 9px Rubik, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${Math.ceil(f.hp)}`, f.x, topY + barH);

    // Ammo bars for player
    if (f.isPlayer) {
      const segW = (barW - 4) / 3;
      const ammoY = topY + barH + 3;
      for (let i = 0; i < 3; i++) {
        const ax = f.x - barW / 2 + i * (segW + 2);
        const fill = clamp(f.ammo - i, 0, 1);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(ax, ammoY, segW, 4);
        ctx.fillStyle = fill >= 1 ? '#F97316' : '#94A3B8';
        ctx.fillRect(ax + 0.5, ammoY + 0.5, Math.max(0, (segW - 1) * fill), 3);
      }
    }

    // Cubes or gems count badge
    if (this.config.mode === 'showdown' && f.cubes > 0) {
      ctx.font = '900 11px Rubik, sans-serif';
      ctx.fillStyle = '#4ADE80';
      ctx.strokeText(`+${f.cubes}`, f.x + barW / 2 + 12, topY + 8);
      ctx.fillText(`+${f.cubes}`, f.x + barW / 2 + 12, topY + 8);
    } else if (this.config.mode === 'gemgrab' && f.gems > 0) {
      ctx.font = '900 11px Rubik, sans-serif';
      ctx.fillStyle = '#E879F9';
      ctx.strokeText(`◆${f.gems}`, f.x + barW / 2 + 14, topY + 8);
      ctx.fillText(`◆${f.gems}`, f.x + barW / 2 + 14, topY + 8);
    }

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile) {
    ctx.save();
    if (p.kind === 'bottle' && p.totalTime && p.travelTime !== undefined) {
      const t = clamp(p.travelTime / p.totalTime, 0, 1);
      const arc = Math.sin(t * Math.PI) * 76;
      // Ground landing shadow
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 10 + t * 8, 6 + t * 4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Target ring preview
      if (p.targetX !== undefined && p.targetY !== undefined) {
        ctx.strokeStyle = p.team === 0 ? 'rgba(132, 204, 22, 0.5)' : 'rgba(249, 115, 22, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.targetX, p.targetY, 64 * t, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Flying bottle
      ctx.translate(p.x, p.y - arc);
      ctx.rotate(p.spin * 0.6);
      ctx.fillStyle = '#84CC16';
      ctx.strokeStyle = '#14532D';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-6, -11, 12, 22);
      ctx.strokeRect(-6, -11, 12, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-3, -15, 6, 5);
    } else if (p.kind === 'spinner') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      this.drawStar(ctx, 0, 0, 4, p.radius * 1.45, p.radius * 0.52, '#E2E8F0');
    } else if (p.kind === 'spray') {
      const traveled = dist(p.startX, p.startY, p.x, p.y);
      const t = clamp(traveled / p.maxDist, 0, 1);
      ctx.globalAlpha = 0.72 * (1 - t * 0.55);
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (0.7 + t * 0.65), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5D0FE';
      ctx.beginPath();
      ctx.arc(p.x - 4, p.y - 4, p.radius * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'note') {
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#F472B6';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.font = '900 13px Rubik, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', 0, 1);
    } else if (p.kind === 'orb') {
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius - 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'bullet' || p.kind === 'super_bullet') {
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-p.radius * 1.6, -p.radius * 0.72, p.radius * 3.2, p.radius * 1.44);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.radius * 1.3, -p.radius * 0.5, p.radius * 2.6, p.radius * 1.0);
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, outerR: number, innerR: number, color: string) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
