/* =========================================================
   levels.js — tile ids, world palettes, level layouts (built
   with a small layout DSL) and every enemy / hazard behaviour,
   including the Kilnwarden boss. Art lives in art.js.
   ========================================================= */
(function () {
  'use strict';

  const TILE = 16;
  const ROWS = 14;

  // ---------- Tile ids ----------
  // QBLOCK is drawn as a rune block, PIPE as a world-themed pillar.
  const T = {
    EMPTY: 0, GROUND: 1, BRICK: 2, QBLOCK: 3, USED: 4, PIPE: 5, SPIKE: 6,
    SEMI: 7, CRUMBLE: 8, LAVA: 9, STONE: 10, COIN: 11, CRYSTAL: 12,
  };
  const SOLID = new Set([T.GROUND, T.BRICK, T.QBLOCK, T.USED, T.PIPE, T.SPIKE, T.CRUMBLE, T.STONE]);

  // Characters accepted by builder.row()
  const CHAR = {
    ' ': T.EMPTY, '#': T.GROUND, 'B': T.BRICK, '?': T.QBLOCK, 'U': T.USED, 'P': T.PIPE,
    '^': T.SPIKE, '=': T.SEMI, '~': T.CRUMBLE, 'L': T.LAVA, 'S': T.STONE, 'o': T.COIN, '*': T.CRYSTAL,
  };

  // ---------- World palettes ----------
  // Each world has its own outline ink, a dithered sky (bgBands, top to
  // bottom), terrain, props and enemy colours. Nothing is shared by accident.
  const LAVA = { lava: '#ff5a1a', lavaLight: '#ffc23a', lavaDark: '#a8200a' };
  const THEMES = {
    grass: Object.assign({}, LAVA, {
      bg: 'hills', outline: '#1f1a26', darkness: 0, particle: '#e8e0c8', platform: 'wood',
      bgBands: ['#3c6cb4', '#4778bd', '#5585c6', '#6593ce', '#78a2d4', '#8db2d9', '#a3c2dc', '#b9d0dc', '#cbdcd8'],
      far: '#7d98bc', farShade: '#6a84aa', haze: '#a3bcd0', sunHalo: '#d8e6d6',
      mid: '#5f9a5e', midLight: '#7cb56a', midDark: '#4b8150', tree: '#3c7044', treeLight: '#5a9250', trunk: '#4a3628',
      bush: '#346246', bushLight: '#4f8a4c', bushDark: '#264a36',
      ground: '#8f5634', groundLight: '#b07048', groundDark: '#5e3424', speck: '#a8693e', groundStyle: 'soil',
      top: '#6db345', topLight: '#a6dc5c', topDark: '#3f7e34', topStyle: 'grass',
      brick: '#c06a3e', brickLight: '#e89a62', brickDark: '#7a3a22', mortar: '#4a2618',
      block: '#a88a64', blockLight: '#d0b48a', blockDark: '#5e4a36',
      pillar: '#c8a878', pillarLight: '#ead2a2', pillarDark: '#8a6a48', pillarAccent: '#6db345', pillarStyle: 'stone',
      spike: '#c8c8d4', spikeLight: '#ffffff', spikeDark: '#6a6a80',
      semi: '#c08048', semiLight: '#e8a868', semiDark: '#7a4a26', semiStyle: 'wood', crumbleStyle: 'stone',
      crystalA: '#66f0e8', crystalB: '#e46ad8',
      enemy: {
        walker: { X: '#8a6ab8', x: '#5e4688', S: '#6db345', Y: '#3f7e34', K: '#1f1a26', W: '#ffffff' },
        spiny: { X: '#c0503a', x: '#7e3024', Y: '#e8e0f0', W: '#ffffff', S: '#f0c080', K: '#1f1a26' },
        flyer: { X: '#3a4a7a', x: '#24305a', S: '#9ab0e0', K: '#1f1a26', W: '#ffe98a', Y: '#e8443a' },
      },
    }),
    cave: Object.assign({}, LAVA, {
      bg: 'cave', outline: '#07050e', darkness: 0.86, particle: '#66f0e8', platform: 'rock',
      bgBands: ['#07060e', '#0a0814', '#0e0b1b', '#120e22', '#16122a', '#1b1632'],
      far: '#1c1736', farLight: '#2a2350', mid: '#221c40', midLight: '#342a5c',
      ground: '#3a3160', groundLight: '#54488a', groundDark: '#231d3e', speck: '#4a3f78', groundStyle: 'rock',
      top: '#3ec8b8', topLight: '#9af8e8', topDark: '#2a8a80', topStyle: 'moss',
      brick: '#3d4f96', brickLight: '#6a80cc', brickDark: '#1e2850', mortar: '#120e22',
      block: '#4f5478', blockLight: '#7a80aa', blockDark: '#262a40',
      pillar: '#3a3460', pillarLight: '#5a5290', pillarDark: '#201c38', pillarAccent: '#66f0e8', pillarStyle: 'crystal',
      spike: '#66f0e8', spikeLight: '#e0fffc', spikeDark: '#2a7a80',
      semi: '#5a5088', semiLight: '#7a70b0', semiDark: '#2e2850', semiStyle: 'rock', crumbleStyle: 'stone',
      crystalA: '#66f0e8', crystalB: '#e46ad8',
      enemy: {
        walker: { X: '#4a7ac8', x: '#2e5090', S: '#66f0e8', Y: '#2a8a80', K: '#07050e', W: '#e8f8ff' },
        spiny: { X: '#5a3a8a', x: '#3a2460', Y: '#e46ad8', W: '#ffe0f8', S: '#a890d0', K: '#07050e' },
        flyer: { X: '#6a2a7a', x: '#441a54', S: '#b05ac0', K: '#07050e', W: '#ffe98a', Y: '#66f0e8' },
      },
    }),
    sky: Object.assign({}, LAVA, {
      bg: 'sky', outline: '#2a2040', darkness: 0, particle: '#ffffff', platform: 'cloud',
      bgBands: ['#5b8ade', '#6896e0', '#78a3e3', '#8db0e5', '#a6bde6', '#c0cae6', '#d8d2e4', '#ecd6de', '#f8d8d4'],
      far: '#e2e6f8', farShade: '#b8bfe4',
      island: '#a07a6a', islandTop: '#88c87a', islandDark: '#7a5a50', sea: '#dcdff5', seaShade: '#b4b8e0',
      ground: '#e6dff4', groundLight: '#ffffff', groundDark: '#a89cd0', speck: '#f4f0ff', groundStyle: 'cloud',
      top: '#ffffff', topLight: '#ffffff', topDark: '#c8bfe6', topStyle: 'cloud',
      brick: '#f0a0c4', brickLight: '#ffd4e6', brickDark: '#b05a84', mortar: '#7a3a5e',
      block: '#e8d4b4', blockLight: '#fff2dc', blockDark: '#a88a6a',
      pillar: '#f4f0ff', pillarLight: '#ffffff', pillarDark: '#b8acdc', pillarAccent: '#ffc23a', pillarStyle: 'marble',
      spike: '#d8d8f0', spikeLight: '#ffffff', spikeDark: '#7a7aa0',
      semi: '#ffffff', semiLight: '#ffffff', semiDark: '#a89cd0', semiStyle: 'cloud', crumbleStyle: 'stone',
      crystalA: '#66f0e8', crystalB: '#e46ad8',
      enemy: {
        walker: { X: '#ff7ab0', x: '#c04a80', S: '#88c87a', Y: '#4a8a5a', K: '#2a2040', W: '#ffffff' },
        spiny: { X: '#4a5ad0', x: '#2e3a90', Y: '#ffd04a', W: '#fff8d0', S: '#c0c8ff', K: '#2a2040' },
        flyer: { X: '#3aaab0', x: '#207a80', S: '#b0f0f0', K: '#2a2040', W: '#ffffff', Y: '#ffd04a' },
      },
    }),
    lava: Object.assign({}, LAVA, {
      bg: 'castle', outline: '#140608', darkness: 0, particle: '#ffb347', platform: 'stone',
      bgBands: ['#0c0204', '#160406', '#220608', '#30090a', '#420e0b', '#58150c', '#6e1e0e'],
      far: '#2a0c0c', mid: '#1e0808', near: '#2e1414', nearLight: '#4a2420', nearDark: '#1a0808',
      ground: '#4a4450', groundLight: '#6a6272', groundDark: '#2a2530', speck: '#5a5262', groundStyle: 'basalt',
      top: '#6e6676', topLight: '#8e8696', topDark: '#3a3440', topStyle: 'ash',
      brick: '#5a5266', brickLight: '#827a8e', brickDark: '#2a2430', mortar: '#180c10',
      block: '#5e5868', blockLight: '#8a8296', blockDark: '#2a2630',
      pillar: '#2a2430', pillarLight: '#4a4250', pillarDark: '#140e18', pillarAccent: '#ff5a1a', pillarStyle: 'obsidian',
      spike: '#b0a8b8', spikeLight: '#f0e8f0', spikeDark: '#5a5262',
      semi: '#8a5a3a', semiLight: '#b07a4a', semiDark: '#4a2a18', semiStyle: 'wood', crumbleStyle: 'plank',
      crystalA: '#ffc23a', crystalB: '#ff5a1a',
      enemy: {
        walker: { X: '#8a3a2a', x: '#5a2018', S: '#ffb23a', Y: '#ff5a1a', K: '#140608', W: '#ffd04a' },
        spiny: { X: '#3a3440', x: '#24202a', Y: '#ff7a2a', W: '#ffe0a0', S: '#8a7a80', K: '#140608' },
        flyer: { X: '#4a4250', x: '#2a2430', S: '#c04a2a', K: '#140608', W: '#ffd04a', Y: '#ff5a1a' },
      },
    }),
    fortress: Object.assign({}, LAVA, {
      bg: 'fortress', outline: '#0a0610', darkness: 0, particle: '#c0a8ff', platform: 'stone',
      bgBands: ['#06040a', '#0a0710', '#0e0a18', '#130e20', '#18122a', '#1e1634', '#251a3e'],
      mid: '#1e1630', midLight: '#2c2244', nearDark: '#120c1c', window: '#3a2a66', chain: '#3a3048', chainDark: '#241c30',
      ground: '#4a4258', groundLight: '#6e6684', groundDark: '#24202e', speck: '#8a82a0', groundStyle: 'iron',
      top: '#6a6280', topLight: '#9a92b0', topDark: '#3a3448', topStyle: 'plate',
      brick: '#5a3a7a', brickLight: '#8a6aaa', brickDark: '#2a1a40', mortar: '#140c20',
      block: '#5e5070', blockLight: '#8a7aa0', blockDark: '#2a2234',
      pillar: '#4a4258', pillarLight: '#6e6684', pillarDark: '#24202e', pillarAccent: '#9a62ff', pillarStyle: 'iron',
      spike: '#a8a0b8', spikeLight: '#e8e0f0', spikeDark: '#4a4258',
      semi: '#7a6a90', semiLight: '#a090b8', semiDark: '#3a2a50', semiStyle: 'stone', crumbleStyle: 'plank',
      crystalA: '#c0a8ff', crystalB: '#ff5a4a',
      enemy: {
        walker: { X: '#5a5a6a', x: '#3a3a48', S: '#9a62ff', Y: '#c0a8ff', K: '#0a0610', W: '#ff5a4a' },
        spiny: { X: '#2e2a3a', x: '#1e1a28', Y: '#ff5a4a', W: '#ffd0c8', S: '#6a6280', K: '#0a0610' },
        flyer: { X: '#5a2a7a', x: '#3a1a54', S: '#9a62ff', K: '#0a0610', W: '#ffd04a', Y: '#ff5a4a' },
      },
    }),
  };

  // ---------- Layout builder (DSL) ----------
  function makeBuilder(cols) {
    const grid = [];
    for (let y = 0; y < ROWS; y++) grid.push(new Array(cols).fill(T.EMPTY));
    const spawns = [];
    const b = {
      cols, grid, spawns, start: { x: 2, y: 11 },
      set(x, y, t) { if (x >= 0 && x < cols && y >= 0 && y < ROWS) grid[y][x] = t; },
      fill(x0, y0, x1, y1, t) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.set(x, y, t); },
      ground(x0, x1, top = 12, t = T.GROUND) { b.fill(x0, top, x1, ROWS - 1, t); },
      ceiling(x0, x1, bottom = 1, t = T.GROUND) { b.fill(x0, 0, x1, bottom, t); },
      row(x, y, str) {
        for (let i = 0; i < str.length; i++) {
          const t = CHAR[str[i]];
          if (t !== undefined) b.set(x + i, y, t);
        }
      },
      pipe(x, h, top = 12) { b.fill(x, top - h, x + 1, top - 1, T.PIPE); },
      coins(x, y, n, step = 1) { for (let i = 0; i < n; i++) b.set(x + i * step, y, T.COIN); },
      arc(x, y, n) {
        for (let i = 0; i < n; i++) {
          const k = (i / (n - 1)) * 2 - 1;
          b.set(x + i, y - Math.round((1 - k * k) * 2), T.COIN);
        }
      },
      stairs(x, h, dir = 1, t = T.STONE, top = 12) {
        for (let i = 0; i < h; i++) {
          const col = dir > 0 ? x + i : x + (h - 1 - i);
          b.fill(col, top - 1 - i, col, top - 1, t);
        }
      },
      enemy(type, x, y, opts) { spawns.push(Object.assign({ type, tx: x, ty: y }, opts || {})); },
      player(x, y) { b.start = { x, y }; },
      checkpoint(x, y = 11) { b.enemy('checkpoint', x, y); },
      goal(x, y = 11) { b.enemy('goal', x, y); },
    };
    return b;
  }

  const LEVELS = [];
  window.Levels = { TILE, ROWS, T, SOLID, THEMES, LEVELS, makeBuilder, BEHAVIORS: {}, BOSS_NAME: 'THE KILNWARDEN' };
})();

/* =========================================================
   LEVEL LAYOUTS — 14 rows tall, built with the builder DSL.
   Tile coords: x = column, y = row (0 = top, ground top = 12).
   Physics budget: max jump ≈ 4.5 tiles up, ≈ 6 tiles across.
   ========================================================= */
(function () {
  'use strict';
  const { T, LEVELS } = window.Levels;

  // ---------------- WORLD 1: GRASSLAND ----------------
  LEVELS.push({
    id: 1, key: 'grass', name: 'GRASSLAND', blurb: 'Rolling hills and old stone pillars', theme: 'grass', music: 'overworld', cols: 212,
    build(b) {
      // Act 1: meadow terraces teach the hop, the drop and the first rune block
      b.player(3, 11);
      b.ground(0, 15);
      b.ground(16, 21, 11);
      b.ground(22, 27, 10);
      b.coins(17, 9, 3);
      b.set(25, 6, T.QBLOCK);
      b.arc(27, 8, 5);                    // the coin line shows the jump over the gap
      b.ground(31, 84);
      b.row(36, 8, 'B?B');
      b.enemy('walker', 39, 11);          // first mossling, on open ground

      // Act 2: the pillar garden, wooden ledges strung between old columns
      b.pipe(44, 3);
      b.row(48, 9, '====');
      b.coins(48, 8, 4);
      b.pipe(53, 2);
      b.enemy('walker', 50, 11);
      b.pipe(58, 4);
      b.row(61, 6, '===');
      b.set(62, 2, T.QBLOCK);
      b.enemy('flyer', 63, 8, { mode: 'hover', range: 2 });
      b.pipe(66, 3);
      b.enemy('walker', 71, 11);
      b.enemy('walker', 74, 11);
      b.ground(77, 84, 9);                // a grassy knoll to finish the act
      b.coins(78, 7, 6);
      b.row(80, 5, '?');

      // Act 3: boulder run. A rock pile sends stones down the lane; ledges give cover.
      b.ground(89, 118);
      b.arc(84, 7, 5);
      b.checkpoint(92);
      b.row(101, 8, '====');
      b.coins(101, 7, 4);
      b.row(108, 8, '====');
      b.coins(108, 7, 4);
      b.row(104, 4, 'B?B');
      b.enemy('barrelSpawner', 116, 11, { dir: -1, interval: 170 });

      // Act 4: moving platform across the wide gap
      b.enemy('platform', 119, 10, { w: 3, axis: 'x', range: 5, speed: 0.8 });
      b.coins(120, 7, 6);

      // Act 5: rolling mounds, a rune arch and a patrolling flitter
      b.ground(127, 160);
      b.ground(131, 136, 10);
      b.enemy('walker', 134, 9);
      b.row(141, 8, '?');
      b.row(144, 6, '?');
      b.row(147, 8, '?');
      b.coins(143, 4, 3);
      b.enemy('walker', 146, 11);
      b.enemy('walker', 150, 11);
      b.ground(153, 157, 11);
      b.enemy('flyer', 156, 7, { mode: 'patrol', range: 3 });
      b.arc(159, 9, 5);

      // Act 6: the first thornback, then terraces up to the beacon
      b.ground(164, 211);
      b.row(168, 9, '=====');
      b.coins(168, 8, 5);
      b.enemy('spiny', 171, 11);
      b.enemy('walker', 176, 11);
      b.ground(180, 183, 11);
      b.ground(184, 187, 10);
      b.ground(188, 211, 9);
      b.coins(181, 9, 2); b.coins(185, 8, 2);
      b.goal(196, 8);
    },
  });

  // ---------------- WORLD 2: CRYSTAL CAVERN ----------------
  LEVELS.push({
    id: 2, key: 'cave', name: 'CRYSTAL CAVERN', blurb: 'Lightless tunnels lit by crystal', theme: 'cave', music: 'cave', cols: 212,
    build(b) {
      b.player(2, 11);
      b.ceiling(0, 211);
      b.ground(0, 30);
      b.row(4, 2, '*...*.....*....*..*');
      b.row(10, 8, '?B?');
      b.enemy('walker', 15, 11);
      b.enemy('drip', 18, 2, { interval: 120 });
      b.coins(20, 10, 4);
      b.enemy('walker', 24, 11);

      b.ground(31, 33, 13); b.row(31, 12, '^^^');
      b.arc(30, 9, 5);
      b.ground(34, 70);

      // Low tunnel
      b.fill(40, 2, 48, 7, T.GROUND);
      b.coins(41, 10, 7);
      b.enemy('walker', 46, 11);
      b.row(52, 8, 'B?BB?B');
      b.row(50, 2, '*.....*');
      b.enemy('flyer', 58, 3, { mode: 'swoop' });
      b.enemy('spiny', 64, 11);

      // Crumbling rocks over a spike floor
      b.ground(71, 84, 13); b.row(71, 12, '^^^^^^^^^^^^^^');
      b.row(73, 9, '~~~'); b.row(78, 9, '~~~');
      b.coins(73, 7, 3); b.coins(78, 7, 3);

      b.ground(85, 130);
      b.enemy('drip', 90, 2, { interval: 100 });
      b.enemy('drip', 96, 2, { interval: 100, offset: 50 });
      b.row(92, 8, '?');
      b.enemy('spiny', 100, 11);
      b.checkpoint(104);
      b.row(110, 9, '####');
      b.row(116, 6, '####');
      b.coins(116, 5, 4);
      b.row(108, 2, '*..*..*...*');
      b.enemy('walker', 120, 11);
      b.enemy('flyer', 124, 3, { mode: 'swoop' });

      // Bottomless chasm
      b.arc(130, 9, 6);
      b.row(131, 2, '*.*.*');
      b.ground(135, 175);
      b.row(140, 9, 'B?BB?B');
      b.coins(140, 7, 6);
      b.enemy('walker', 143, 11);
      b.row(150, 11, '^^');
      b.enemy('spiny', 156, 11);
      b.row(160, 11, '^^');
      b.coins(164, 9, 5);
      b.enemy('flyer', 163, 3, { mode: 'swoop' });
      b.enemy('drip', 167, 2, { interval: 90 });
      b.row(150, 2, '*....*....*....*');

      b.ground(179, 211);
      b.arc(175, 9, 5);
      b.stairs(186, 4, 1);
      b.goal(198);
      b.row(180, 2, '*...*...*...*...*.*');
    },
  });

  // ---------------- WORLD 3: SKY KINGDOM ----------------
  LEVELS.push({
    id: 3, key: 'sky', name: 'SKY KINGDOM', blurb: 'Cloud hopping in gusty winds', theme: 'sky', music: 'sky', cols: 222,
    build(b) {
      b.player(2, 11);
      b.ground(0, 14);
      b.coins(5, 9, 3);
      b.row(17, 10, '===='); b.coins(17, 8, 4);
      b.row(24, 8, '===='); b.coins(24, 6, 4);
      b.row(31, 10, '====');
      b.ground(37, 50);
      b.enemy('walker', 42, 11);
      b.row(44, 8, '?B?');

      // Headwind zone
      b.enemy('wind', 52, 0, { x1: 75, force: -0.7 });
      b.row(53, 11, '====');
      b.row(60, 9, '===='); b.coins(60, 7, 4);
      b.row(67, 11, '====');
      b.ground(73, 90);
      b.enemy('flyer', 78, 6, { mode: 'hover', range: 3 });
      b.checkpoint(82);
      b.enemy('walker', 86, 11);

      // Moving platforms
      b.enemy('platform', 92, 10, { w: 3, axis: 'x', range: 7, speed: 0.9 });
      b.coins(94, 7, 5);
      b.row(103, 8, '===='); b.coins(103, 6, 4);
      b.enemy('platform', 109, 6, { w: 3, axis: 'y', range: 5, speed: 0.6 });

      b.ground(114, 140);
      b.row(118, 8, '?B?B');
      b.enemy('spiny', 124, 11);
      b.enemy('flyer', 130, 7, { mode: 'patrol', range: 4 });
      b.coins(134, 10, 4);

      // Tailwind zone — big cloud jumps
      b.enemy('wind', 141, 0, { x1: 171, force: 0.8 });
      b.row(144, 10, '===='); b.coins(144, 8, 4);
      b.row(151, 9, '====');  b.coins(151, 7, 4);
      b.row(158, 10, '===='); b.coins(158, 8, 4);
      b.row(165, 9, '====');  b.coins(165, 7, 4);
      b.enemy('flyer', 156, 5, { mode: 'hover', range: 2 });

      b.ground(172, 221);
      b.enemy('walker', 180, 11);
      b.stairs(188, 5, 1);
      b.goal(206);
    },
  });

  // ---------------- WORLD 4: LAVA CASTLE ----------------
  LEVELS.push({
    id: 4, key: 'lava', name: 'LAVA CASTLE', blurb: 'Fire bars, failing bridges, rising lava', theme: 'lava', music: 'lava', cols: 222,
    build(b) {
      b.player(2, 11);
      b.ceiling(0, 221, 1, T.STONE);
      b.ground(0, 24);
      b.row(8, 8, '?S?');
      b.enemy('spiny', 14, 11);
      b.set(20, 8, T.USED); b.enemy('firebar', 20, 8, { len: 5, speed: 0.035 });

      b.fill(25, 12, 28, 13, T.LAVA);
      b.enemy('leaper', 26, 13, { height: 7, interval: 150 });
      b.ground(29, 50);
      b.row(34, 9, 'SSS'); b.coins(34, 8, 3);
      b.enemy('spiny', 38, 11);
      b.coins(40, 10, 3);
      b.set(44, 7, T.USED); b.enemy('firebar', 44, 7, { len: 4, speed: -0.045 });

      // Crumbling bridge #1
      b.fill(51, 12, 62, 13, T.LAVA);
      b.row(51, 12, '~~~~~~~~~~~~');
      b.coins(52, 9, 10);

      b.ground(63, 90);
      b.checkpoint(66);
      b.enemy('spiny', 72, 11);
      b.row(74, 8, '?B?');
      b.set(80, 9, T.USED); b.enemy('firebar', 80, 9, { len: 6, speed: 0.03 });
      b.enemy('walker', 86, 11);

      // Rising lava climb
      b.ground(91, 140);
      b.enemy('risingLava', 91, 13, { x1: 140, maxRow: 7, speed: 0.2, delay: 60 });
      b.row(96, 10, 'SSS');
      b.row(102, 8, 'SSS');
      b.row(108, 6, 'SSSS'); b.coins(108, 5, 4);
      b.row(115, 6, 'SSSS'); b.coins(115, 5, 4);
      b.row(122, 5, 'SSSS'); b.coins(122, 4, 4);
      b.row(129, 6, 'SSSS'); b.coins(129, 5, 4);
      b.row(136, 6, 'SSS');
      b.fill(141, 6, 144, 13, T.STONE);

      b.ground(141, 159);
      b.stairs(145, 5, -1);
      b.enemy('spiny', 153, 11);
      b.fill(160, 12, 163, 13, T.LAVA);
      b.enemy('leaper', 161, 13, { height: 8, interval: 140 });
      b.arc(159, 9, 6);
      b.ground(164, 167);
      b.set(166, 7, T.USED); b.enemy('firebar', 166, 7, { len: 5, speed: 0.05 });

      // Crumbling bridge #2
      b.fill(168, 12, 175, 13, T.LAVA);
      b.row(168, 12, '~~~~~~~~');
      b.coins(169, 9, 6);
      b.ground(176, 221);
      b.enemy('spiny', 186, 11);
      b.stairs(190, 4, 1);
      b.goal(206);
    },
  });

  // ---------------- WORLD 5: BOSS FORTRESS ----------------
  LEVELS.push({
    id: 5, key: 'fortress', name: 'IRON FORTRESS', blurb: 'The Kilnwarden waits inside', theme: 'fortress', music: 'fortress', cols: 68, boss: true,
    build(b) {
      b.player(2, 11);
      b.ceiling(0, 67, 1, T.STONE);
      b.ground(0, 29);
      b.row(8, 11, '^^');
      b.set(14, 8, T.USED); b.enemy('firebar', 14, 8, { len: 5, speed: 0.04 });
      b.row(18, 11, '^^^');
      b.coins(17, 8, 5);
      b.enemy('spiny', 23, 11);
      b.row(25, 8, '?S?');
      b.fill(30, 12, 33, 13, T.LAVA);
      b.enemy('leaper', 31, 13, { height: 7, interval: 120 });
      b.ground(34, 67);
      b.checkpoint(38);
      b.coins(39, 10, 3);

      // Arena: door (col 44) slams shut when the fight starts; right wall col 67.
      b.fill(67, 2, 67, 11, T.STONE);
      b.row(47, 9, '====');
      b.row(60, 9, '====');
      b.enemy('bossTrigger', 47, 11, { door: 44 });
      b.enemy('boss', 60, 11);
    },
  });
})();

/* =========================================================
   ENEMY AI & HAZARD BEHAVIOURS
   Each behaviour: init(e, W), update(e, W), draw(e, W, ctx, sx, sy)
   and optionally onStomp / onBump / onTouch / collide.
   `W` is the world API exposed by game.js; drawing goes through Art.
   ========================================================= */
(function () {
  'use strict';
  const L = window.Levels;
  const A = window.Art;
  const { TILE, ROWS } = L;
  const B = L.BEHAVIORS;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const px = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

  // Enemies wake up when they first scroll into view.
  function awake(e, W) {
    if (!e.active && W.inView(e, 40)) e.active = true;
    return e.active;
  }

  function deadFall(e, W) {
    e.vy += 0.3;
    e.x += e.vx;
    e.y += e.vy;
    if (e.y > W.heightPx + 40) e.remove = true;
  }

  function knockOut(e, W, dir) {
    e.dead = true;
    e.harmful = e.stompable = false;
    e.vy = -4.5;
    e.vx = (dir || (Math.random() < 0.5 ? -1 : 1)) * 0.9;
    W.sfx('stomp');
  }

  function puff(W, x, y, color) {
    W.fx('puff', x, y, { color: color || '#ffffff', n: 6 });
  }

  // ---------------- Walker: the mossling (stompable) ----------------
  B.walker = {
    init(e) {
      e.w = 14; e.h = 14;
      e.vx = 0.5 * (e.dir || -1);
      e.stompable = true; e.harmful = true;
    },
    update(e, W) {
      if (e.squash) { if (--e.squash <= 0) e.remove = true; return; }
      if (e.dead) return deadFall(e, W);
      if (!awake(e, W)) return;
      W.move(e);
      if (e.hitWall) e.vx = -e.vx;
      if (e.edgeTurn && e.onGround && !W.groundAhead(e)) e.vx = -e.vx;
      if (e.y > W.heightPx + 32) e.remove = true;
    },
    onStomp(e, W) {
      e.squash = 28;
      e.harmful = e.stompable = false;
      W.sfx('stomp');
      puff(W, e.x + 7, e.y + 12);
    },
    onBump(e, W) { knockOut(e, W); },
    draw(e, W, ctx, sx, sy) {
      const pal = W.theme.enemy.walker;
      if (e.squash) W.sprite('walkerFlat', 0, sx - 1, sy - 2, { palette: pal, outline: W.theme.outline });
      else W.sprite('walker', (W.frame >> 3) & 1, sx - 1, sy - 2, { palette: pal, flip: e.vx > 0, flipY: e.dead, outline: W.theme.outline });
    },
  };

  // ---------------- Spiny: the thornback (cannot be stomped) ----------------
  B.spiny = {
    init(e) {
      e.w = 14; e.h = 13;
      e.vx = 0.6 * (e.dir || -1);
      e.stompable = false; e.harmful = true;
      if (e.edgeTurn === undefined) e.edgeTurn = true;
    },
    update(e, W) {
      if (e.dead) return deadFall(e, W);
      if (!awake(e, W)) return;
      W.move(e);
      if (e.hitWall) e.vx = -e.vx;
      if (e.edgeTurn && e.onGround && !W.groundAhead(e)) e.vx = -e.vx;
      if (e.y > W.heightPx + 32) e.remove = true;
    },
    onBump(e, W) { knockOut(e, W); },
    draw(e, W, ctx, sx, sy) {
      W.sprite('spiny', (W.frame >> 3) & 1, sx - 1, sy - 3, { palette: W.theme.enemy.spiny, flip: e.vx < 0, flipY: e.dead, outline: W.theme.outline });
    },
  };

  // ---------------- Flyer: the flitter (hover / patrol / swoop) ----------------
  B.flyer = {
    init(e) {
      e.w = 14; e.h = 10;
      e.stompable = true; e.harmful = true;
      e.mode = e.mode || 'hover';
      e.range = e.range || 2;
      e.t = 0;
      e.state = 'hang';
    },
    update(e, W) {
      if (e.dead) return deadFall(e, W);
      if (e.homeX === undefined) { e.homeX = e.x; e.homeY = e.y; }
      if (!awake(e, W)) return;
      e.t++;
      const P = W.P;
      if (e.mode === 'hover') {
        e.y = e.homeY + Math.sin(e.t * 0.04) * e.range * TILE;
        e.x = e.homeX + Math.sin(e.t * 0.02) * 6;
        e.face = P.x < e.x ? -1 : 1;
      } else if (e.mode === 'patrol') {
        const nx = e.homeX + Math.sin(e.t * 0.02) * e.range * TILE;
        e.face = nx < e.x ? -1 : 1;
        e.x = nx;
        e.y = e.homeY + Math.sin(e.t * 0.09) * 6;
      } else { // swoop: hang from the ceiling, dive at the player in an arc
        if (e.state === 'hang') {
          const dx = (P.x + P.w / 2) - (e.x + e.w / 2);
          if (Math.abs(dx) < 96 && P.y > e.y && !P.dead) {
            e.state = 'tell'; e.t = 0; e.face = Math.sign(dx || 1);
          }
        } else if (e.state === 'tell') { // a short shiver before diving: fair warning
          if (e.t > 14) {
            const dx = (P.x + P.w / 2) - (e.x + e.w / 2);
            e.state = 'dive';
            e.vx = Math.sign(dx || e.face) * 1.7;
            e.vy = 2.6;
            e.face = Math.sign(e.vx);
            W.sfx('swoop');
          }
        } else if (e.state === 'dive') {
          e.vy -= 0.055;
          e.x += e.vx;
          e.y += e.vy;
          if (e.y <= e.homeY && e.vy < 0) { e.y = e.homeY; e.state = 'cruise'; e.t = 0; }
        } else if (e.state === 'cruise') {
          e.x += e.vx * 0.6;
          if (e.t > 50) { e.state = 'hang'; e.homeX = e.x; }
        }
      }
    },
    onStomp(e, W) { knockOut(e, W); puff(W, e.x + 7, e.y + 5); },
    onBump(e, W) { knockOut(e, W); },
    draw(e, W, ctx, sx, sy) {
      const hang = e.mode === 'swoop' && e.state === 'hang';
      const frame = hang ? 1 : (W.frame >> 3) & 1;
      const shiver = e.state === 'tell' ? ((W.frame >> 1) & 1) : 0;
      W.sprite('flyer', frame, sx - 1 + shiver, sy - 3, { palette: W.theme.enemy.flyer, flip: e.face < 0, flipY: e.dead || hang, outline: W.theme.outline });
    },
  };

  // ---------------- Rolling boulder (world 1) / slag ball (boss) ----------------
  B.barrel = {
    init(e) {
      e.w = 14; e.h = 14;
      e.vx = (e.speed || 1.4) * (e.dir || -1);
      e.vy = e.vy || 0;
      e.gravity = 0.3;
      e.stompable = true; e.harmful = true;
      e.rot = 0;
      e.active = true;
    },
    update(e, W) {
      if (e.dead) return deadFall(e, W);
      const vy0 = e.vy;
      const wasGround = e.onGround;
      W.move(e);
      if (e.hitWall) { e.vx = -e.vx; W.sfx('barrel'); }
      if (e.onGround && !wasGround && vy0 > 2.5) {
        e.vy = -vy0 * 0.35;
        if (W.inView(e, 0)) { W.sfx('barrel'); W.shake(0.12); }
        W.fx('dust', e.x + 7, e.y + 14, { n: 3 });
      }
      if (e.onGround && W.frame % 10 === 0 && W.inView(e, 0)) W.fx('dust', e.x + 7 - Math.sign(e.vx) * 6, e.y + 14, { n: 1 });
      e.rot += e.vx * 0.14;
      if (e.life !== undefined && --e.life <= 0) B.barrel.onStomp(e, W, true);
      if (e.y > W.heightPx + 32) e.remove = true;
    },
    onStomp(e, W, silent) {
      e.remove = true;
      if (!silent) W.sfx('brick');
      const cols = e.slag ? ['#5a4048', '#2e1e26', '#ff8a2a'] : ['#8a7a6a', '#5a4a40', '#b8a890'];
      W.fx('debris', e.x + 7, e.y + 7, { colors: cols, n: 8 });
    },
    onBump(e, W) { knockOut(e, W); },
    draw(e, W, ctx, sx, sy) {
      if (e.dead) ctx.globalAlpha = 0.85;
      A.boulder(ctx, sx + 7, sy + 7, 7, e.rot, e.slag ? A.BOULDER_PALS.slag : A.BOULDER_PALS.rock);
      ctx.globalAlpha = 1;
    },
  };

  // ---------------- Rock pile that keeps rolling boulders ----------------
  B.barrelSpawner = {
    init(e) {
      e.w = 30; e.h = 30;
      e.timer = 40;
      e.interval = e.interval || 160;
    },
    update(e, W) {
      if (!W.inView(e, 96)) return;
      const P = W.P;
      if (--e.timer <= 0) {
        e.timer = e.interval;
        if (!P.dead && (e.dir < 0 ? P.x < e.x : P.x > e.x)) {
          W.spawn('barrel', e.x + (e.dir < 0 ? -10 : e.w - 4), e.y + e.h - 14, { dir: e.dir, speed: 1.4 });
          W.sfx('barrel');
          W.fx('dust', e.x + (e.dir < 0 ? 0 : e.w), e.y + e.h, { n: 4 });
        }
      }
    },
    draw(e, W, ctx, sx, sy) {
      const shake = e.timer < 20 ? ((W.frame >> 1) & 1) : 0;
      A.rockPile(ctx, sx, sy, W.frame, shake);
    },
  };

  // ---------------- Fireball projectile ----------------
  B.fireball = {
    init(e) {
      e.r = e.r || 4;
      e.w = e.h = e.r * 2;
      e.life = e.life || 360;
      e.harmful = !(e.delay > 0);
      e.customPos = true;
    },
    update(e, W) {
      if (e.delay > 0) {
        if (--e.delay === 0) { e.harmful = true; W.sfx('fireball'); }
        return;
      }
      e.vy += e.gravity || 0;
      e.x += e.vx || 0;
      e.y += e.vy || 0;
      if (W.frame % 3 === 0) W.fx('ember', e.x + e.r, e.y + e.r, { n: 1 });
      if (--e.life <= 0) e.remove = true;
      if (e.collides && W.solidPx(e.x + e.r, e.y + e.r * 2)) {
        e.remove = true;
        W.fx('sparks', e.x + e.r, e.y + e.r, { colors: ['#ffd04a', '#ff5a1a'], n: 8 });
      }
      if (e.y > W.heightPx + 16 || e.y < -64 || e.x < -64 || e.x > W.widthPx + 64) e.remove = true;
    },
    draw(e, W, ctx, sx, sy) {
      if (e.delay > 0) {
        // falling-ember warning: a flickering crack in the ceiling + a faint drop line
        if ((W.frame >> 2) & 1) {
          px(ctx, sx + 1, 32, e.w - 2, 2, '#ff5a1a');
          px(ctx, sx + e.r - 1, 34, 2, 3, '#ffc23a');
        }
        if (e.delay < 30) for (let y = 40; y < 190; y += 8) px(ctx, sx + e.r, y, 1, 3, 'rgba(255,90,26,0.35)');
        return;
      }
      A.fireball(ctx, sx + e.r, sy + e.r, e.r, W.frame);
    },
  };

  // ---------------- Lava leaper ----------------
  B.leaper = {
    init(e) {
      e.customPos = true;
      e.w = 12; e.h = 12;
      e.x = e.tx * TILE + 2;
      e.baseY = (e.ty + 1) * TILE + 4;
      e.y = e.baseY;
      e.state = 'wait';
      e.timer = e.delay || 40;
      e.interval = e.interval || 150;
      e.jumpV = -Math.sqrt(2 * 0.25 * (e.height || 6) * TILE);
      e.harmful = false;
    },
    update(e, W) {
      if (e.state === 'wait') {
        if (e.timer < 30 && W.frame % 6 === 0) W.fx('ember', e.x + 6, e.baseY - 14, { n: 1 });
        if (--e.timer <= 0) {
          e.state = 'jump';
          e.vy = e.jumpV;
          e.harmful = true;
          if (W.inView(e, 0)) W.sfx('lava');
          W.fx('splash', e.x + 6, e.baseY - 10, { colors: ['#ffd04a', '#ff5a1a'], n: 8 });
        }
      } else {
        e.vy += 0.25;
        e.y += e.vy;
        if (W.frame % 2 === 0) W.fx('ember', e.x + 6, e.y + 10, { n: 1 });
        if (e.vy > 0 && e.y >= e.baseY) {
          e.y = e.baseY;
          e.state = 'wait';
          e.timer = e.interval;
          e.harmful = false;
          W.fx('splash', e.x + 6, e.baseY - 10, { colors: ['#ffd04a', '#ff5a1a'], n: 5 });
        }
      }
    },
    draw(e, W, ctx, sx, sy) {
      if (e.state !== 'jump') return;
      A.fireball(ctx, sx + 6, sy + 6, 6, W.frame, true);
      const ey = e.vy > 0 ? sy + 2 : sy + 7; // eyes look where it's heading
      px(ctx, sx + 3, ey, 2, 2, '#3a0a04'); px(ctx, sx + 7, ey, 2, 2, '#3a0a04');
    },
  };

  // ---------------- Fire bar (rotating chain of fireballs) ----------------
  B.firebar = {
    init(e) {
      e.customPos = true;
      e.len = e.len || 5;
      e.cx = e.tx * TILE + 8;
      e.cy = e.ty * TILE + 8;
      e.angle = e.angle || 0;
      e.speed = e.speed || 0.04;
      e.x = e.cx - e.len * 8; e.y = e.cy - e.len * 8;
      e.w = e.h = e.len * 16;
    },
    update(e) { e.angle += e.speed; },
    collide(e, W, P) {
      if (P.dead || P.invuln > 0) return;
      const ca = Math.cos(e.angle), sa = Math.sin(e.angle);
      for (let i = 1; i < e.len; i++) {
        const fx = e.cx + ca * i * 8, fy = e.cy + sa * i * 8;
        const nx = clamp(fx, P.x + 1, P.x + P.w - 1), ny = clamp(fy, P.y + 1, P.y + P.h - 1);
        if ((fx - nx) * (fx - nx) + (fy - ny) * (fy - ny) < 16) { W.hurtPlayer(e); return; }
      }
    },
    draw(e, W, ctx) {
      const ca = Math.cos(e.angle), sa = Math.sin(e.angle);
      for (let i = e.len - 1; i >= 0; i--) {
        A.fireball(ctx, Math.round(e.cx + ca * i * 8 - W.cam.x), Math.round(e.cy + sa * i * 8 - W.cam.y), i === 0 ? 3 : 4, W.frame + i * 3);
      }
    },
  };

  // ---------------- Ceiling drip ----------------
  B.drip = {
    init(e) {
      e.customPos = true;
      e.x = e.tx * TILE + 5; e.y = e.ty * TILE;
      e.homeY = e.y;
      e.w = 6; e.h = 8;
      e.interval = e.interval || 110;
      e.timer = e.offset || 0;
      e.state = 'grow';
      e.harmful = false;
    },
    update(e, W) {
      if (!W.inView(e, 64)) return;
      if (e.state === 'grow') {
        if (++e.timer >= e.interval) { e.state = 'fall'; e.vy = 0; e.harmful = true; }
      } else {
        e.vy = Math.min(e.vy + 0.25, 6);
        e.y += e.vy;
        if (W.solidPx(e.x + 3, e.y + e.h) || e.y > W.heightPx) {
          W.fx('splash', e.x + 3, e.y + e.h, { colors: [W.theme.crystalA, '#ffffff'], n: 6 });
          if (W.inView(e, 0)) W.sfx('drip');
          e.state = 'grow'; e.timer = 0; e.y = e.homeY; e.harmful = false;
        }
      }
    },
    draw(e, W, ctx, sx, sy) {
      const c = W.theme.crystalA;
      if (e.state === 'grow') {
        const s = Math.floor((e.timer / e.interval) * 4);
        px(ctx, sx + 1, sy, 4, 1 + s, c);
        if (s > 2) { px(ctx, sx + 2, sy + 1 + s, 2, 2, c); if ((W.frame >> 2) & 1) px(ctx, sx + 2, sy + 1, 1, 1, '#ffffff'); }
      } else {
        px(ctx, sx + 2, sy, 2, 2, c);
        px(ctx, sx + 1, sy + 2, 4, 4, c);
        px(ctx, sx, sy + 3, 6, 4, c);
        px(ctx, sx + 1, sy + 3, 1, 2, '#ffffff');
      }
    },
  };

  // ---------------- Moving platform (one-way, rideable) ----------------
  B.platform = {
    init(e) {
      e.customPos = true;
      e.tilesW = e.w || 3;
      e.w = e.tilesW * TILE;
      e.h = 8;
      e.x0 = e.tx * TILE; e.y0 = e.ty * TILE;
      e.x = e.x0; e.y = e.y0;
      e.platform = true;
      e.dist = (e.range || 4) * TILE;
      e.speed = e.speed || 0.8;
      e.phase = 0;
      e.dx = e.dy = 0;
    },
    update(e) {
      const px0 = e.x, py0 = e.y;
      e.phase += (e.speed * 2) / e.dist;
      const off = (1 - Math.cos(e.phase)) / 2 * e.dist;
      if (e.axis === 'y') e.y = e.y0 + off; else e.x = e.x0 + off;
      e.dx = e.x - px0; e.dy = e.y - py0;
    },
    draw(e, W, ctx, sx, sy) {
      const th = W.theme;
      const O = th.outline;
      const sag = e.ridden ? 1 : 0;
      sy += sag;
      if (th.platform === 'cloud') {
        const w = e.w;
        px(ctx, sx - 1, sy, w + 2, 8, O); px(ctx, sx, sy - 1, w, 10, O);
        for (let i = 0; i < e.tilesW; i++) px(ctx, sx + i * 16 + 3, sy - 3, 10, 3, O);
        px(ctx, sx, sy, w, 8, '#ffffff');
        for (let i = 0; i < e.tilesW; i++) px(ctx, sx + i * 16 + 4, sy - 2, 8, 2, '#ffffff');
        px(ctx, sx, sy + 4, w, 1, '#ece6f8');
        px(ctx, sx, sy + 5, w, 3, th.semiDark);
        px(ctx, sx + 1, sy + 8, w - 2, 1, th.semiDark);
      } else {
        const wood = th.platform === 'wood';
        const main = wood ? '#b8743a' : th.block, dark = wood ? '#5a3418' : th.blockDark, light = wood ? '#e8a868' : th.blockLight;
        px(ctx, sx - 1, sy - 1, e.w + 2, e.h + 2, O);
        px(ctx, sx, sy, e.w, e.h, main);
        px(ctx, sx, sy, e.w, 1, light);
        px(ctx, sx, sy + e.h - 1, e.w, 1, dark);
        for (let i = 1; i < e.tilesW * 2; i++) px(ctx, sx + i * 8, sy + 1, 1, e.h - 2, dark);
        px(ctx, sx + 3, sy + 3, 2, 2, '#ffd04a'); px(ctx, sx + e.w - 5, sy + 3, 2, 2, '#ffd04a');
        // a little gear underneath shows which way it travels
        const gx = sx + e.w / 2 - 3, gy = sy + e.h;
        px(ctx, gx, gy, 6, 3, O);
        px(ctx, gx + 1 + (Math.floor(e.phase * 4) & 1) * 2, gy, 2, 2, light);
      }
    },
  };

  // ---------------- Wind gust zone ----------------
  B.wind = {
    init(e) {
      e.customPos = true;
      e.x = e.tx * TILE;
      e.w = (e.x1 + 1) * TILE - e.x;
      e.y = 0; e.h = ROWS * TILE;
      e.period = e.period || 300;
      e.onFrames = e.onFrames || 170;
      e.t = 0; e.on = false; e.warn = false;
      e.streaks = [];
    },
    update(e, W) {
      e.t++;
      const ph = e.t % e.period;
      const was = e.on;
      e.on = ph < e.onFrames;
      e.warn = !e.on && ph > e.period - 50;
      const P = W.P;
      const inside = P.x + P.w > e.x && P.x < e.x + e.w;
      if (e.on && !was && inside) W.sfx('wind');
      if (e.on && inside && !P.dead) P.windX += e.force;
      if ((e.on || e.warn) && W.inView(e, 0) && W.frame % (e.on ? 2 : 8) === 0) {
        const vx0 = Math.max(e.x, W.cam.x), vx1 = Math.min(e.x + e.w, W.cam.x + W.viewW);
        e.streaks.push({ x: vx0 + Math.random() * (vx1 - vx0), y: 24 + Math.random() * 180, len: 8 + Math.random() * 18, life: 30 });
      }
      for (const s of e.streaks) { s.x += e.force * 7; s.life--; }
      e.streaks = e.streaks.filter((s) => s.life > 0);
    },
    draw(e, W, ctx) {
      for (const s of e.streaks) {
        ctx.globalAlpha = Math.min(1, s.life / 15) * (e.on ? 0.85 : 0.35);
        px(ctx, Math.round(s.x - W.cam.x), Math.round(s.y), Math.round(s.len), 1, '#ffffff');
        px(ctx, Math.round(s.x - W.cam.x + (e.force > 0 ? s.len : -3)), Math.round(s.y) - 1, 3, 1, '#ffffff');
      }
      ctx.globalAlpha = 1;
    },
  };

  // ---------------- Rising lava section ----------------
  B.risingLava = {
    init(e) {
      e.customPos = true;
      e.x = e.tx * TILE;
      e.x1px = (e.x1 + 1) * TILE;
      e.w = e.x1px - e.x;
      e.baseY = ROWS * TILE + 4;
      e.maxY = (e.maxRow || 7) * TILE;
      e.level = e.baseY;
      e.y = e.level; e.h = 0;
      e.triggered = false;
      e.timer = 0;
    },
    update(e, W) {
      const P = W.P;
      const inside = P.x + P.w > e.x && P.x < e.x1px;
      if (inside && !e.triggered && !P.dead) {
        e.triggered = true;
        e.timer = e.delay || 60;
        W.sfx('lava');
        W.shake(0.35);
        W.message('THE LAVA IS RISING');
      }
      if (e.triggered) {
        if (e.timer > 0) e.timer--;
        else if (inside) e.level = Math.max(e.maxY, e.level - e.speed);
        else if (P.x >= e.x1px) e.level = Math.min(e.baseY, e.level + 1);
        if (inside && W.frame % 100 === 0) W.sfx('lava');
        if (inside && W.frame % 4 === 0) W.shake(0.04);
        if (W.frame % 5 === 0 && e.level < e.baseY) {
          const vx0 = Math.max(e.x, W.cam.x);
          W.fx('ember', vx0 + Math.random() * W.viewW, e.level, { n: 1 });
        }
      }
      e.y = e.level;
      e.h = e.baseY - e.level + 40;
    },
    collide(e, W, P) {
      if (!P.dead && P.y + P.h > e.level + 5 && P.x + P.w > e.x && P.x < e.x1px) W.killPlayer('lava');
    },
    draw(e, W, ctx, sx) {
      if (e.level >= e.baseY) return;
      const th = W.theme;
      const top = Math.round(e.level - W.cam.y);
      const x0 = Math.max(0, sx), x1 = Math.min(W.viewW, sx + e.w);
      // heat haze band just above the surface
      A.ditherFill(ctx, 0.25, x0, top - 10, x1 - x0, 8, '#ff8a2a');
      px(ctx, x0, top + 4, x1 - x0, W.viewH - top, th.lavaDark);
      for (let x = x0; x < x1; x += 2) {
        const wave = Math.round(Math.sin((x + W.cam.x) * 0.08 + W.frame * 0.1) * 2);
        px(ctx, x, top + wave, 2, 9, th.lava);
        px(ctx, x, top + wave, 2, 1, th.lavaLight);
      }
      for (let x = x0 - (Math.round(W.cam.x) % 24); x < x1; x += 24) {
        const k = (W.frame + x) % 60;
        if (k < 20) px(ctx, x + 6, top + 12 + (k >> 2), 3, 2, th.lavaLight);
      }
    },
  };

  // ---------------- Checkpoint lantern ----------------
  B.checkpoint = {
    init(e, W) {
      e.w = 12; e.h = 32;
      e.reached = !!(W.checkpoint && W.checkpoint.tx === e.tx);
    },
    onTouch(e, W) {
      if (e.reached) return;
      e.reached = true;
      e.litT = 0;
      W.setCheckpoint(e);
      W.sfx('checkpoint');
      W.fx('sparks', e.x + 6, e.y + 4, { colors: ['#ffd46a', '#fff6d0', '#ff8a2a'], n: 14 });
      W.fx('ring', e.x + 6, e.y + 4, { color: '#ffd46a' });
    },
    update(e) { if (e.reached) e.litT = (e.litT || 0) + 1; },
    draw(e, W, ctx, sx, sy) {
      A.lantern(ctx, sx, sy, e.reached, W.frame);
    },
    light(e) { return e.reached ? { x: e.x + 6, y: e.y + 4, r: 56 } : null; },
  };

  // ---------------- World-end beacon ----------------
  B.goal = {
    init(e) {
      e.customPos = true;
      e.x = e.tx * TILE + 6;
      e.w = 4;
      e.y = (e.ty - 8) * TILE;
      e.h = 9 * TILE;
      e.done = false;
      e.litT = 0;
    },
    onTouch(e, W) {
      if (e.done) return;
      e.done = true;
      W.completeLevel(e);
    },
    update(e, W) {
      if (!e.done) return;
      e.litT++;
      if (e.litT === 1) W.fx('ring', e.x + 2, e.y + e.h - 88, { color: '#ffd46a' });
      if (e.litT < 60 && e.litT % 3 === 0) W.fx('sparks', e.x + 2, e.y + e.h - 92, { colors: ['#ffd46a', '#fff6d0', '#ff8a2a'], n: 3, up: true });
    },
    draw(e, W, ctx, sx, sy) {
      const stoneH = 80;
      const x = sx + 2 - 7, y = sy + e.h - stoneH;
      // the waystone's veil: a faint column you can't jump past
      if (!e.done) for (let yy = sy; yy < y - 10; yy += 3) if (((yy >> 1) + (W.frame >> 2)) % 5 === 0) px(ctx, sx + 1, yy, 2, 1, 'rgba(255,230,160,0.55)');
      if (e.done && e.litT > 6) {
        const k = Math.min(1, (e.litT - 6) / 18);
        const top = Math.round(y - 14 - (y + 40) * k);
        A.ditherFill(ctx, 0.45, sx - 3, top, 10, y - 10 - top, '#fff0b0');
        px(ctx, sx, top, 4, y - 10 - top, '#fff6d0');
      }
      A.beacon(ctx, x, y, stoneH, e.done, e.litT, W.frame, W.theme);
    },
    light(e) { return e.done ? { x: e.x + 2, y: e.y + e.h - 90, r: 110 } : { x: e.x + 2, y: e.y + e.h - 60, r: 40 }; },
  };

  // ---------------- Coin popping out of a rune block ----------------
  B.coinPop = {
    init(e) { e.customPos = true; e.w = 10; e.h = 14; e.vy = -5; e.life = 26; },
    update(e, W) {
      e.vy += 0.38; e.y += e.vy;
      if (--e.life <= 0) {
        e.remove = true;
        W.fx('sparks', e.x + 5, e.y + 7, { colors: ['#ffcf3f', '#ffffff'], n: 5 });
      }
    },
    draw(e, W, ctx, sx, sy) { A.coin(ctx, sx - 3, sy, W.frame * 2); },
  };

  // ---------------- Boss arena trigger ----------------
  B.bossTrigger = {
    init(e) { e.customPos = true; e.x = e.tx * TILE; e.y = 0; e.w = TILE; e.h = ROWS * TILE; e.fired = false; },
    update(e, W) {
      if (!e.fired && !W.P.dead && W.P.x > e.x) { e.fired = true; W.startBoss(e.door); }
    },
    draw() {},
  };

  // ---------------- Shockwave from the boss' ground pound ----------------
  B.shockwave = {
    init(e) { e.customPos = true; e.w = 12; e.h = 14; e.harmful = true; e.life = 180; },
    update(e, W) {
      e.x += e.vx;
      if (--e.life <= 0 || e.x < W.arena.x0 || e.x + e.w > W.arena.x1) e.remove = true;
      if (W.frame % 3 === 0) W.fx('dust', e.x + 6, e.y + 13, { n: 1, color: '#c8a0ff' });
    },
    draw(e, W, ctx, sx, sy) {
      const f = (W.frame >> 1) & 1;
      const hgt = 10 + f * 3;
      px(ctx, sx + 2, sy + 14 - hgt, 8, hgt, W.theme.outline);
      px(ctx, sx + 3, sy + 15 - hgt, 6, hgt - 1, f ? '#ffffff' : '#c8a0ff');
      px(ctx, sx, sy + 10, 12, 4, '#9a62ff');
      px(ctx, sx + 4, sy + 16 - hgt, 2, hgt - 3, '#ffffff');
    },
  };

  // =========================================================
  // BOSS — the Kilnwarden (3 phases, 9 HP). A furnace golem
  // that heats up as it takes damage.
  // =========================================================
  const PATTERNS = {
    1: ['walk', 'throw', 'jump', 'throw'],
    2: ['jump', 'spread', 'walk', 'throw', 'jump'],
    3: ['jump', 'rain', 'spread', 'jump', 'throw', 'walk'],
  };
  const phaseOf = (e) => (e.hp > 6 ? 1 : e.hp > 3 ? 2 : 3);

  function go(e, state, dur) { e.state = state; e.t = 0; e.dur = dur || 0; }

  function nextAttack(e) {
    const list = PATTERNS[phaseOf(e)];
    go(e, list[e.patternIdx % list.length]);
    e.patternIdx++;
  }

  function throwSlag(e, W, ph) {
    W.spawn('barrel', e.x + e.w / 2 - 7 + e.dir * 14, e.y - 6, { dir: e.dir, speed: 1.5 + ph * 0.35, vy: -3.5, life: 420, slag: true });
    W.sfx('barrel');
  }

  B.boss = {
    init(e) {
      e.w = 40; e.h = 52;
      e.hp = e.maxHp = 9;
      e.state = 'dormant'; e.t = 0;
      e.vx = 0; e.vy = 0; e.dir = -1;
      e.harmful = false;
      e.patternIdx = 0;
      e.invuln = 0;
      e.lastPhase = 1;
    },
    update(e, W) {
      if (e.state === 'dormant') {
        if (!W.bossActive) return;
        e.floorY = e.y;
        e.y = -e.h - 20;
        go(e, 'intro');
      }
      e.t++;
      if (e.invuln > 0) e.invuln--;
      const P = W.P;
      const ph = phaseOf(e);
      const sp = [1, 1.25, 1.6][ph - 1];
      const face = () => { e.dir = (P.x + P.w / 2 < e.x + e.w / 2) ? -1 : 1; };
      // shoulder vents breathe smoke; hotter phases spit embers
      if (e.state !== 'dormant' && e.state !== 'dying' && W.frame % (ph === 3 ? 6 : 14) === 0) {
        W.fx(ph === 1 ? 'smoke' : 'ember', e.x + e.w / 2 + (Math.random() < 0.5 ? -14 : 14), e.y + 8, { n: 1 });
      }

      switch (e.state) {
        case 'intro':
          if (!e.landed) {
            e.vy = Math.min(e.vy + 0.4, 9);
            e.y += e.vy;
            if (e.y >= e.floorY) {
              e.y = e.floorY; e.vy = 0; e.landed = true;
              W.shake(0.9); W.sfx('shockwave'); W.hitstop(6);
              W.fx('impact', e.x + e.w / 2, e.y + e.h, { color: '#c8a0ff', n: 22 });
            }
          }
          if (e.landed && e.t === 70) { W.sfx('bossRoar'); W.shake(0.6); }
          if (e.t > 140) { e.harmful = true; go(e, 'idle', 40); }
          break;
        case 'idle':
          face();
          if (e.t >= e.dur) nextAttack(e);
          break;
        case 'walk':
          face();
          e.x += e.dir * 1.1 * sp;
          if (e.t % 16 === 0) { W.shake(0.08); W.sfx('stompStep'); }
          if (e.t >= 80 || e.x <= W.arena.x0 + 2 || e.x + e.w >= W.arena.x1 - 2) go(e, 'idle', 30 / sp);
          break;
        case 'throw':
          face();
          if (e.t === 24) throwSlag(e, W, ph);
          if (ph === 3 && e.t === 50) throwSlag(e, W, ph);
          if (e.t >= (ph === 3 ? 74 : 48)) go(e, 'idle', 40 / sp);
          break;
        case 'jump':
          if (e.t === 1) face();
          if (e.t === 20) {
            const target = P.x + P.w / 2 - e.w / 2;
            const air = (2 * 8) / 0.4;
            e.vx = clamp((target - e.x) / air, -4.5, 4.5);
            e.vy = -8;
            e.air = true;
            W.sfx('bigJump');
            W.fx('dust', e.x + e.w / 2, e.y + e.h, { n: 8 });
          } else if (e.air) {
            e.vy += 0.4;
            e.x += e.vx;
            e.y += e.vy;
            if (e.y >= e.floorY) {
              e.y = e.floorY; e.air = false; e.vx = 0;
              W.shake(0.8); W.sfx('shockwave'); W.hitstop(3);
              W.fx('impact', e.x + e.w / 2, e.y + e.h, { color: '#c8a0ff', n: 16 });
              if (ph >= 2) {
                const gy = e.floorY + e.h - 14;
                W.spawn('shockwave', e.x - 12, gy, { vx: -2.4 * sp });
                W.spawn('shockwave', e.x + e.w, gy, { vx: 2.4 * sp });
              }
              go(e, 'stunned', ph === 3 ? 40 : 55);
            }
          }
          break;
        case 'stunned':
          if (e.t >= e.dur) go(e, 'idle', 20);
          break;
        case 'spread':
          face();
          if (e.t === 30) {
            const n = ph === 3 ? 5 : 3;
            const mx = e.x + e.w / 2 + e.dir * 6, my = e.y + 30;
            const base = Math.atan2((P.y + P.h / 2) - my, (P.x + P.w / 2) - mx);
            for (let i = 0; i < n; i++) {
              const a = base + (i - (n - 1) / 2) * 0.24;
              W.spawn('fireball', mx - 5, my - 5, { r: 5, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 2.6, life: 240 });
            }
            W.sfx('fireball');
            W.fx('sparks', mx, my, { colors: ['#ffd04a', '#ff8a2a'], n: 10 });
          }
          if (e.t >= 64) go(e, 'idle', 40 / sp);
          break;
        case 'rain':
          if (e.t === 1) { W.sfx('bossRoar'); W.shake(0.6); }
          if (e.t === 30) {
            for (let i = 0; i < 7; i++) {
              const x = W.arena.x0 + 16 + Math.random() * (W.arena.x1 - W.arena.x0 - 40);
              W.spawn('fireball', x, 34, { r: 5, vx: 0, vy: 0, gravity: 0.12, delay: 40 + i * 14, collides: true, life: 400 });
            }
          }
          if (e.t >= 100) go(e, 'idle', 40 / sp);
          break;
        case 'hurt':
          e.x += e.vx;
          e.vx *= 0.9;
          if (e.t >= 50) {
            if (phaseOf(e) !== e.lastPhase) { e.lastPhase = phaseOf(e); go(e, 'roar'); } else go(e, 'idle', 24);
          }
          break;
        case 'roar':
          if (e.t === 1) {
            W.sfx('bossRoar'); W.shake(0.8);
            W.message(phaseOf(e) === 2 ? 'IT RUNS HOTTER' : 'THE CORE GOES WHITE');
            W.fx('sparks', e.x + e.w / 2, e.y + 24, { colors: ['#ff5a1a', '#ffd04a', '#ffffff'], n: 30, speed: 3.5 });
          }
          if (e.t >= 75) go(e, 'idle', 20);
          break;
        case 'dying':
          e.harmful = false;
          if (e.t % 7 === 0) {
            W.fx('sparks', e.x + Math.random() * e.w, e.y + Math.random() * e.h, { colors: ['#ffd04a', '#ff5a1a', '#ffffff'], n: 10, speed: 2.6 });
            if (e.t % 14 === 0) { W.sfx('explosion'); W.shake(0.4); }
          }
          if (e.t === 160) {
            W.fx('debris', e.x + e.w / 2, e.y + e.h / 2, { colors: ['#5d6278', '#33364a', '#ff8a2a', '#ffd04a'], n: 40, speed: 5 });
            W.fx('ring', e.x + e.w / 2, e.y + e.h / 2, { color: '#ffd04a' });
            W.shake(1); W.hitstop(10);
            e.remove = true;
            W.bossDefeated(e);
          }
          break;
        default:
          go(e, 'idle', 30);
      }
      e.x = clamp(e.x, W.arena.x0, W.arena.x1 - e.w);
      W.setBossBar(e.hp, e.maxHp, ph);
    },
    collide(e, W, P) {
      if (e.state === 'dormant' || e.state === 'dying' || P.dead) return;
      const hb = { x: e.x + 4, y: e.y + 2, w: e.w - 8, h: e.h - 2 };
      if (!overlap(P, hb)) return;
      const canHit = e.invuln === 0 && e.state !== 'intro' && e.state !== 'hurt' && e.state !== 'roar';
      if (P.vy > 0 && P.y + P.h - P.vy <= hb.y + 10) {
        W.bouncePlayer(-7.5);
        if (!canHit) { W.sfx('clank'); return; }
        e.hp--;
        e.invuln = 60;
        W.sfx('bossHit');
        W.shake(0.7);
        W.hitstop(8);
        W.fx('sparks', P.x + P.w / 2, e.y + 4, { colors: ['#ffffff', '#ffd04a'], n: 16, speed: 3 });
        W.fx('ring', P.x + P.w / 2, e.y + 4, { color: '#ffffff' });
        if (e.hp <= 0) {
          go(e, 'dying');
          W.clearHazards();
        } else {
          e.vx = (P.x + P.w / 2 < e.x + e.w / 2) ? 3 : -3;
          e.air = false;
          if (e.y < e.floorY) e.y = e.floorY;
          go(e, 'hurt');
        }
        return;
      }
      if (e.harmful && e.state !== 'hurt') W.hurtPlayer(e);
    },
    draw(e, W, ctx, sx, sy) {
      if (e.state === 'dormant') return;
      const ph = e.state === 'dying' ? 3 : phaseOf(e);
      const flash = (e.invuln > 0 || e.state === 'dying') && ((W.frame >> 2) & 1) === 1;
      const armsUp = (e.state === 'throw' && e.t < 30) || e.state === 'roar' || e.state === 'rain' || (e.state === 'spread' && e.t < 34) || (e.state === 'intro' && e.t > 60 && e.t < 120);
      const crouch = (e.state === 'jump' && e.t < 20 ? 4 : 0) + (e.state === 'stunned' && e.t < 8 ? 3 : 0);
      const wobble = e.state === 'stunned' ? Math.round(Math.sin(e.t * 0.6) * 2) : 0;
      const bob = e.state === 'walk' ? ((e.t >> 3) & 1) : e.state === 'idle' ? ((W.frame >> 4) & 1) : 0;
      A.golem(ctx, e, sx + wobble, sy, W.frame, { phase: ph, flash, armsUp, crouch, bob, stunned: e.state === 'stunned' });
      if (e.state === 'stunned') {
        for (let i = 0; i < 3; i++) {
          const a = W.frame * 0.12 + i * 2.1;
          px(ctx, Math.round(sx + e.w / 2 + Math.cos(a) * 14), Math.round(sy - 6 + Math.sin(a) * 4), 2, 2, '#ffd04a');
        }
      }
    },
    light(e) { return { x: e.x + e.w / 2, y: e.y + 30, r: 60 }; },
  };
})();
