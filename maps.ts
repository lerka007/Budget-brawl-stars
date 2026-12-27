import { GameMode, RectObstacle, Vec2 } from './types';

export interface ArenaMap {
  id: string;
  name: string;
  mode: GameMode;
  width: number;
  height: number;
  groundBase: string;
  groundAlt: string;
  groundAccent: string;
  obstacles: RectObstacle[];
  spawns: Vec2[];
  teamSpawns?: [Vec2[], Vec2[]];
  mineCenter?: Vec2;
}

const TILE = 60;

export function buildMap(mode: GameMode): ArenaMap {
  let nextId = 1;
  const obstacles: RectObstacle[] = [];

  const addBlock = (gx: number, gy: number, gw: number, gh: number, kind: 'wall' | 'crate' | 'bush') => {
    obstacles.push({
      id: nextId++,
      x: gx * TILE,
      y: gy * TILE,
      w: gw * TILE,
      h: gh * TILE,
      kind,
      hp: kind === 'crate' ? 1800 : 999999,
      maxHp: kind === 'crate' ? 1800 : 999999,
      hitFlash: 0,
    });
  };

  if (mode === 'showdown') {
    const W = 28; // 1680
    const H = 28; // 1680

    // Corner L-walls
    addBlock(4, 4, 3, 1, 'wall');
    addBlock(4, 5, 1, 2, 'wall');
    addBlock(W - 7, 4, 3, 1, 'wall');
    addBlock(W - 5, 5, 1, 2, 'wall');
    addBlock(4, H - 5, 3, 1, 'wall');
    addBlock(4, H - 7, 1, 2, 'wall');
    addBlock(W - 7, H - 5, 3, 1, 'wall');
    addBlock(W - 5, H - 7, 1, 2, 'wall');

    // Mid symmetric cover pillars
    addBlock(9, 8, 2, 1, 'wall');
    addBlock(W - 11, 8, 2, 1, 'wall');
    addBlock(9, H - 9, 2, 1, 'wall');
    addBlock(W - 11, H - 9, 2, 1, 'wall');

    addBlock(6, 12, 1, 4, 'wall');
    addBlock(W - 7, 12, 1, 4, 'wall');
    addBlock(12, 6, 4, 1, 'wall');
    addBlock(12, H - 7, 4, 1, 'wall');

    // Center island corners (open arena in the very middle)
    addBlock(11, 11, 1, 1, 'wall');
    addBlock(16, 11, 1, 1, 'wall');
    addBlock(11, 16, 1, 1, 'wall');
    addBlock(16, 16, 1, 1, 'wall');

    // Lush bushes
    addBlock(8, 12, 2, 4, 'bush');
    addBlock(W - 10, 12, 2, 4, 'bush');
    addBlock(12, 8, 4, 2, 'bush');
    addBlock(12, H - 10, 4, 2, 'bush');

    addBlock(3, 13, 2, 2, 'bush');
    addBlock(W - 5, 13, 2, 2, 'bush');
    addBlock(13, 3, 2, 2, 'bush');
    addBlock(13, H - 5, 2, 2, 'bush');

    // Central high-value crates
    addBlock(13, 12, 1, 1, 'crate');
    addBlock(14, 12, 1, 1, 'crate');
    addBlock(13, 15, 1, 1, 'crate');
    addBlock(14, 15, 1, 1, 'crate');

    // Outer crates near spawns
    addBlock(6, 6, 1, 1, 'crate');
    addBlock(W - 7, 6, 1, 1, 'crate');
    addBlock(6, H - 7, 1, 1, 'crate');
    addBlock(W - 7, H - 7, 1, 1, 'crate');
    addBlock(2, 9, 1, 1, 'crate');
    addBlock(W - 3, 18, 1, 1, 'crate');
    addBlock(9, 2, 1, 1, 'crate');
    addBlock(18, H - 3, 1, 1, 'crate');

    const spawns: Vec2[] = [
      { x: 14 * TILE, y: 24 * TILE }, // bottom center (player)
      { x: 4 * TILE, y: 21 * TILE },
      { x: 24 * TILE, y: 21 * TILE },
      { x: 3.5 * TILE, y: 7 * TILE },
      { x: 24.5 * TILE, y: 7 * TILE },
      { x: 14 * TILE, y: 3.5 * TILE },
    ];

    return {
      id: 'desert_yard',
      name: 'Пустынный двор',
      mode: 'showdown',
      width: W * TILE,
      height: H * TILE,
      groundBase: '#DFC088',
      groundAlt: '#D2B177',
      groundAccent: '#C59E63',
      obstacles,
      spawns,
    };
  }

  // Gem Grab map: 25 x 19 (1500 x 1140)
  const W = 25;
  const H = 19;

  // Symmetric cover walls around central mine
  addBlock(6, 8, 2, 3, 'wall');
  addBlock(W - 8, 8, 2, 3, 'wall');

  addBlock(10, 5, 5, 1, 'wall');
  addBlock(10, H - 6, 5, 1, 'wall');

  addBlock(4, 3, 2, 1, 'wall');
  addBlock(W - 6, 3, 2, 1, 'wall');
  addBlock(4, H - 4, 2, 1, 'wall');
  addBlock(W - 6, H - 4, 2, 1, 'wall');

  addBlock(11, 12, 1, 1, 'wall');
  addBlock(13, 6, 1, 1, 'wall');

  // Side flank bushes
  addBlock(2, 7, 3, 5, 'bush');
  addBlock(W - 5, 7, 3, 5, 'bush');
  addBlock(8, 12, 2, 2, 'bush');
  addBlock(W - 10, 5, 2, 2, 'bush');
  addBlock(9, 8, 1, 3, 'bush');
  addBlock(W - 10, 8, 1, 3, 'bush');

  // A couple destructible crates for fun
  addBlock(5, 12, 1, 1, 'crate');
  addBlock(W - 6, 6, 1, 1, 'crate');

  const bottomTeam: Vec2[] = [
    { x: 12.5 * TILE, y: 16.5 * TILE }, // player
    { x: 8 * TILE, y: 16.5 * TILE },
    { x: 17 * TILE, y: 16.5 * TILE },
  ];
  const topTeam: Vec2[] = [
    { x: 12.5 * TILE, y: 2.5 * TILE },
    { x: 8 * TILE, y: 2.5 * TILE },
    { x: 17 * TILE, y: 2.5 * TILE },
  ];

  return {
    id: 'crystal_mine',
    name: 'Кристальная шахта',
    mode: 'gemgrab',
    width: W * TILE,
    height: H * TILE,
    groundBase: '#B9A383',
    groundAlt: '#AA9373',
    groundAccent: '#8D7759',
    obstacles,
    spawns: [...bottomTeam, ...topTeam],
    teamSpawns: [bottomTeam, topTeam],
    mineCenter: { x: 12.5 * TILE, y: 9.5 * TILE },
  };
}
