/* =========================================================
   art.js — everything visual that is not game logic:
   sprite sheets (pixel strings → cached canvases with an
   automatic outline), the hero's frames, enemy art, the
   auto-tiling terrain painter, props, procedural drawings
   (coins, fireballs, boulders, the golem boss, beacons) and
   the pre-painted, dithered parallax backgrounds.
   Exposes window.Art.
   ========================================================= */
(function () {
  'use strict';

  const TILE = 16;
  const VIEW_W = 384;
  const VIEW_H = 224;

  // ---------- small helpers ----------
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  // 4x4 ordered-dither thresholds in (0,1)
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

  function rgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // A tiny raster for pre-painting: direct pixel writes into ImageData.
  function raster(w, h) {
    const img = new ImageData(w, h);
    const d = img.data;
    const cache = {};
    const col = (hex) => cache[hex] || (cache[hex] = rgb(hex));
    const r = {
      w, h, img,
      set(x, y, hex) {
        x |= 0; y |= 0;
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const i = (y * w + x) * 4;
        if (hex == null) { d[i + 3] = 0; return; }
        const c = col(hex);
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      },
      get(x, y) { if (x < 0 || y < 0 || x >= w || y >= h) return 0; return d[((y | 0) * w + (x | 0)) * 4 + 3]; },
      rect(x, y, rw, rh, hex) { for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) r.set(xx, yy, hex); },
      // horizontal-wrapping set (for tileable strips)
      wset(x, y, hex) { r.set(((x % w) + w) % w, y, hex); },
      disc(cx, cy, rad, hex, wrapX) {
        for (let y = Math.floor(cy - rad); y <= cy + rad; y++) {
          for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
            if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= rad * rad) (wrapX ? r.wset : r.set)(x, y, hex);
          }
        }
      },
      toCanvas() { const c = canvas(w, h); c.getContext('2d').putImageData(img, 0, 0); return c; },
    };
    return r;
  }

  // =========================================================
  // SPRITES
  // =========================================================
  const OUTLINE = '#1b1322';

  function buildSprite(rows, pal, flash, outline) {
    const h = rows.length, w = rows[0].length;
    const c = canvas(w + 2, h + 2);
    const g = c.getContext('2d');
    const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.';
    for (let y = -1; y <= h; y++) {
      for (let x = -1; x <= w; x++) {
        let color = null;
        if (filled(x, y)) color = flash ? '#ffffff' : (pal[rows[y][x]] || '#ff00ff');
        else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) color = flash ? '#ffffff' : (outline || OUTLINE);
        if (color) { g.fillStyle = color; g.fillRect(x + 1, y + 1, 1, 1); }
      }
    }
    return c;
  }

  const SHEETS = {}; // name -> array of frames (array of row strings)
  const spriteCache = new Map();
  const palIds = new WeakMap();
  let palCounter = 0;
  const palId = (p) => { if (!palIds.has(p)) palIds.set(p, ++palCounter); return palIds.get(p); };

  function getSprite(name, frame, pal, flash, outline) {
    const key = name + '|' + frame + '|' + palId(pal) + '|' + (flash ? 1 : 0) + '|' + (outline || '');
    let c = spriteCache.get(key);
    if (!c) {
      const rows = SHEETS[name] && SHEETS[name][frame];
      if (!rows) return null;
      c = buildSprite(rows, pal, flash, outline);
      spriteCache.set(key, c);
    }
    return c;
  }

  // Draws a sprite so its top-left art pixel lands at (x, y).
  function sprite(ctx, name, frame, x, y, o) {
    o = o || {};
    const pal = o.palette || DEFAULT_PAL[name];
    const c = getSprite(name, frame, pal, o.flash, o.outline);
    if (!c) return;
    const dx = Math.round(x) - 1, dy = Math.round(y) - 1;
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.flip || o.flipY) {
      ctx.save();
      ctx.translate(dx + (o.flip ? c.width : 0), dy + (o.flipY ? c.height : 0));
      ctx.scale(o.flip ? -1 : 1, o.flipY ? -1 : 1);
      ctx.drawImage(c, 0, 0);
      ctx.restore();
    } else ctx.drawImage(c, dx, dy);
    if (o.alpha != null) ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------
  // THE HERO — a hooded courier. 16x16, facing right.
  // H hood  h hood shade  F face  f cheek  E eye
  // T tunic t tunic shade  S strap  D satchel
  // P near leg  p far leg  B near boot  b far boot
  // ---------------------------------------------------------
  const HERO_PAL = {
    H: '#f0b443', h: '#b5702b', F: '#ffe1c0', f: '#f0a48a', E: '#2a1a30',
    T: '#2b8a7c', t: '#1b5a5c', S: '#8a5428', D: '#c98a40',
    P: '#3a3666', p: '#25224a', B: '#8a4a2a', b: '#55301e',
  };
  const HEAD = [
    '....h.....h.....',
    '....hh...hHh....',
    '...hHHHHHHHHh...',
    '..hHHHHHHHHHHh..',
    '..hHHHHFFFFFFh..',
    '..hHHHFFFEFFEFh.',
    '..hHHHFFFEFFEFh.',
    '...hHHHfFFFFFh..',
  ];
  const HEAD_BLINK = HEAD.slice();
  HEAD_BLINK[5] = '..hHHHFFFFFFFFh.';
  const HEAD_HURT = HEAD.slice();
  HEAD_HURT[5] = '..hHHHFFFFFFFFh.';
  HEAD_HURT[6] = '..hHHHFFEEFEEFh.';
  HEAD_HURT[7] = '...hHHHfFFEFFh..';
  const HEAD_UP = HEAD.slice(); // looking up / cheering
  HEAD_UP[4] = '..hHHHHFFEFFEh..';
  HEAD_UP[5] = '..hHHHFFFEFFEFh.';
  HEAD_UP[6] = '..hHHHFFFFFFFFh.';

  const shiftRow = (row, dx) => (dx > 0 ? '.'.repeat(dx) + row.slice(0, row.length - dx) : row.slice(-dx) + '.'.repeat(-dx));
  // Compose a 16-row frame: body rows (8, for rows 8..15) + head drawn at headY (head overwrites).
  function compose(head, body, headY, headDx) {
    const rows = [];
    for (let y = 0; y < 16; y++) rows.push('.'.repeat(16).split(''));
    body.forEach((r, i) => { const y = 16 - body.length + i; for (let x = 0; x < 16; x++) if (r[x] !== '.') rows[y][x] = r[x]; });
    head.forEach((r0, i) => {
      const r = headDx ? shiftRow(r0, headDx) : r0;
      const y = headY + i;
      if (y < 0 || y > 15) return;
      for (let x = 0; x < 16; x++) if (r[x] !== '.') rows[y][x] = r[x];
    });
    return rows.map((r) => r.join(''));
  }
  const swapLegs = (rows) => rows.map((r) => r.replace(/[PpBb]/g, (c) => ({ P: 'p', p: 'P', B: 'b', b: 'B' }[c])));

  const BODY_IDLE = [
    '...hhhhhhhhhhh..',
    '....tTTTTTTTt...',
    '....tTTSTTTTt...',
    '....FTTTSTTTF...',
    '.....TTTTSDD....',
    '.....pP..PP.....',
    '.....pP..PP.....',
    '....bbB..BBB....',
  ];
  const BODY_RUN_A = [ // contact
    '...hhhhhhhhhhh..',
    '....tTTTTTTTt...',
    '...FtTTSTTTTtF..',
    '.....TTTSTTT....',
    '.....TTTTSDD....',
    '....pp...PP.....',
    '...pp.....PP....',
    '..bb.......BBB..',
  ];
  const BODY_RUN_B = [ // recoil (with head bob)
    '...hhhhhhhhhhh..',
    '....tTTTTTTTt...',
    '....FTTSTTTTF...',
    '.....TTTSTTT....',
    '.....TTTTSDD....',
    '.....pp..PP.....',
    '....pp...PPP....',
    '....bb...BBB....',
  ];
  const BODY_RUN_C = [ // passing
    '...hhhhhhhhhhh..',
    '....tTTTTTTTt...',
    '.....tTSTTTTF...',
    '.....FTTSTTT....',
    '.....TTTTSDD....',
    '......pPPP......',
    '.....pp.PP......',
    '....bb..BBB.....',
  ];
  const BODY_JUMP = [
    '...hhhhhhhhhhh..',
    '...FtTTTTTTTt...',
    '....tTTSTTTTtF..',
    '.....TTTSTTT....',
    '.....TTTTSDD....',
    '.....ppPPPP.....',
    '....bb..PPB.....',
    '.........BB.....',
  ];
  const BODY_FALL = [
    '...hhhhhhhhhhh..',
    '.F..tTTTTTTTt.F.',
    '..ttTTTSTTTTtt..',
    '.....TTTSTTT....',
    '.....TTTTSDD....',
    '.....pp..PP.....',
    '....pp....PP....',
    '....b.....BB....',
  ];
  const BODY_LAND = [
    '...FtTTSTTTTtF..',
    '....tTTTSTTTt...',
    '....TTTTTSDDT...',
    '....pPP..PPP....',
    '...ppp....PPP...',
    '..bbbb...BBBBB..',
  ];
  const BODY_SKID = [
    '..hhhhhhhhhhh...',
    '..FtTTTTTTTt....',
    '...tTTSTTTTt....',
    '....TTTSTTTF....',
    '....TTTTSDD.....',
    '....pp...PPP....',
    '...pp......PP...',
    '..bbb.......BBB.',
  ];
  const BODY_CROUCH = [
    '...FhTTSTTTThF..',
    '...tpPPTTTPPPt..',
    '..bbbB...BBBB...',
  ];
  const BODY_HURT = [
    '..hhhhhhhhhhh...',
    '.F.tTTTTTTTt.F..',
    '...tTTSTTTTt....',
    '....TTTSTTT.....',
    '....TTTTSDD.....',
    '....pp...PP.....',
    '...pp.....PP....',
    '...b.......BB...',
  ];
  const BODY_CHEER = [
    '..thhhhhhhhhhht.',
    '....TTTTTTTTT...',
    '....TTTSTTTTT...',
    '.....TTTSTTT....',
    '.....TTTTSDD....',
    '.....pP..PP.....',
    '.....pP..PP.....',
    '....bbB..BBB....',
  ];
  const cheer = compose(HEAD_UP, BODY_CHEER, 0);
  cheer[0] = '.F..h.....h...F.';
  cheer[1] = '.t..hh...hHh..t.';
  cheer[2] = '.t.hHHHHHHHHh.t.';
  cheer[3] = '.thHHHHHHHHHHht.';

  // Frame order matters: game.js refers to these by name through HERO_FRAMES.
  const HERO = {
    idle: compose(HEAD, BODY_IDLE, 0),
    idleB: compose(HEAD, BODY_IDLE, 1),
    blink: compose(HEAD_BLINK, BODY_IDLE, 0),
    run0: compose(HEAD, BODY_RUN_A, 0),
    run1: compose(HEAD, BODY_RUN_B, 1),
    run2: compose(HEAD, BODY_RUN_C, 0),
    run3: swapLegs(compose(HEAD, BODY_RUN_A, 0)),
    run4: swapLegs(compose(HEAD, BODY_RUN_B, 1)),
    run5: swapLegs(compose(HEAD, BODY_RUN_C, 0)),
    jump: compose(HEAD, BODY_JUMP, 0),
    apex: compose(HEAD_UP, BODY_JUMP, 0),
    fall: compose(HEAD, BODY_FALL, 0),
    land: compose(HEAD, BODY_LAND, 2),
    skid: compose(HEAD, BODY_SKID, 0, -1),
    crouch: compose(HEAD, BODY_CROUCH, 5),
    hurt: compose(HEAD_HURT, BODY_HURT, 0, -1),
    cheer,
  };
  const HERO_FRAMES = Object.keys(HERO);
  SHEETS.hero = HERO_FRAMES.map((k) => HERO[k]);
  // Where the scarf is tied (art pixel coords, facing right) per frame.
  const HERO_NECK = {
    idle: [5, 8], idleB: [5, 9], blink: [5, 8], run0: [5, 8], run1: [5, 9], run2: [5, 8], run3: [5, 8], run4: [5, 9], run5: [5, 8],
    jump: [5, 8], apex: [5, 8], fall: [5, 8], land: [5, 10], skid: [4, 8], crouch: [5, 13], hurt: [4, 8], cheer: [5, 8],
  };

  // ---------------------------------------------------------
  // ENEMIES (16x16). Palettes come from the world theme.
  // X main  x shade  S secondary  K dark  W light  Y accent
  // ---------------------------------------------------------
  SHEETS.walker = [[
    '................',
    '.........SS.....',
    '........SSY.....',
    '........Y.......',
    '......xXXXx.....',
    '....xXXXXXXXx...',
    '...xXXXXXXXXXx..',
    '..xXXWWXXXWWXXx.',
    '..XXXWKXXXWKXXX.',
    '.xXXXWKXXXWKXXXx',
    '.xXXXXXXXXXXXXXx',
    '.xXXXXXXKKXXXXXx',
    '..xXXXXXXXXXXXx.',
    '...xxXXXXXXXxx..',
    '....KK.....KK...',
    '...KKK.....KKK..',
  ], [
    '................',
    '................',
    '.........SS.....',
    '........SSY.....',
    '......xXYXx.....',
    '....xXXXXXXXx...',
    '...xXXXXXXXXXx..',
    '..xXXWWXXXWWXXx.',
    '..XXXWKXXXWKXXX.',
    '.xXXXWKXXXWKXXXx',
    '.xXXXXXXXXXXXXXx',
    '.xXXXXXXKKXXXXXx',
    '..xXXXXXXXXXXXx.',
    '...xxXXXXXXXxx..',
    '...KKK....KK....',
    '....KK....KKK...',
  ]];
  SHEETS.walkerFlat = [[
    '................', '................', '................', '................',
    '................', '................', '................', '................',
    '................', '................',
    '.......SSY......',
    '...xXXXXXXXXXx..',
    '.xXXKKXXXXXKKXx.',
    '.xXXXXXXXXXXXXXx',
    '..xxXXXXXXXXXxx.',
    '..KKK......KKK..',
  ]];
  SHEETS.spiny = [[
    '................',
    '................',
    '....Y.....Y.....',
    '...YW....YW...Y.',
    '...YY...YYY..YW.',
    '..xYYx.xYYYx.YY.',
    '.xXXXXXXXXXXXXx.',
    'xXXXXXXXXXXXXSSx',
    'xXXXXXXXXXXXSSKS',
    'xXXXXXXXXXXXSSSS',
    '.xXXXXXXXXXXSSS.',
    '..SSSSSSSSSSSS..',
    '...KK..KK..KK...',
    '..KK..KK..KK....',
    '................',
    '................',
  ], [
    '................',
    '................',
    '.....Y.....Y....',
    '....YW....YW...Y',
    '....YY...YYY..YW',
    '..xxYYx.xYYYx.YY',
    '.xXXXXXXXXXXXXx.',
    'xXXXXXXXXXXXXSSx',
    'xXXXXXXXXXXXSSKS',
    'xXXXXXXXXXXXSSSS',
    '.xXXXXXXXXXXSSS.',
    '..SSSSSSSSSSSS..',
    '....KK..KK..KK..',
    '...KK..KK..KK...',
    '................',
    '................',
  ]];
  // Shift spiny art down so its feet sit on the bottom row.
  SHEETS.spiny = SHEETS.spiny.map((f) => ['................', '................'].concat(f.slice(0, 14)));
  SHEETS.flyer = [[
    '................',
    'S..............S',
    'SS............SS',
    'SSS..........SSS',
    '.SSSx.xXXx.xSSS.',
    '..SSXXXXXXXXSS..',
    '...xXXWWWXXXx...',
    '...XXWWKKWXXX...',
    '...xXXWWWXXXx...',
    '....xXXXXXXx....',
    '.....YxXXxY.....',
    '......K..K......',
    '................', '................', '................', '................',
  ], [
    '................', '................', '................',
    '................',
    '......xXXx......',
    '...xXXXXXXXXx...',
    '..SxXXWWWXXXxS..',
    '.SSXXWWKKWXXXSS.',
    'SSSxXXWWWXXXxSSS',
    'SS..xXXXXXXx..SS',
    'S....YxXXxY....S',
    '......K..K......',
    '................', '................', '................', '................',
  ]];

  const DEFAULT_PAL = { hero: HERO_PAL };

  // =========================================================
  // SMALL PROCEDURAL DRAWINGS
  // =========================================================
  function px(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }

  // Spinning coin, 6 frames. (x, y) = top-left of its 16x16 tile.
  const COIN_W = [10, 8, 5, 2, 5, 8];
  function coin(ctx, x, y, t) {
    const f = Math.floor(t / 6) % 6;
    const w = COIN_W[f];
    const cx = Math.round(x + 8 - w / 2);
    const top = y + 2;
    px(ctx, cx, top + 1, w, 10, '#6e3f12');
    px(ctx, cx + 1, top, Math.max(0, w - 2), 12, '#6e3f12');
    if (w <= 2) { px(ctx, cx, top + 1, w, 10, '#ffe27a'); return; }
    px(ctx, cx + 1, top + 1, w - 2, 10, '#d9921f');
    px(ctx, cx + 1, top + 1, w - 3, 9, '#ffcf3f');
    px(ctx, cx + 1, top + 1, 1, 6, '#fff4b8');
    if (w >= 8) { px(ctx, cx + w / 2 - 1, top + 3, 2, 6, '#d9921f'); px(ctx, cx + w / 2 - 2, top + 5, 4, 2, '#d9921f'); }
    else if (w >= 5) px(ctx, cx + 2, top + 4, 1, 4, '#d9921f');
  }

  function fireball(ctx, cx, cy, r, t, hot) {
    cx = Math.round(cx); cy = Math.round(cy);
    const fl = (t >> 2) & 1;
    px(ctx, cx - r, cy - r + 1, r * 2, r * 2 - 2, '#8e1a06');
    px(ctx, cx - r + 1, cy - r, r * 2 - 2, r * 2, '#8e1a06');
    px(ctx, cx - r + 1, cy - r + 1, r * 2 - 2, r * 2 - 2, hot ? '#ff8a2a' : '#f0501c');
    const ir = Math.max(1, r - 2);
    px(ctx, cx - ir + fl, cy - ir, ir * 2 - 1, ir * 2 - 1, '#ffc23a');
    px(ctx, cx - 1, cy - 1, 2, 2, '#fff6d0');
  }

  // Rolling boulder / slag ball. rot in radians.
  function boulder(ctx, cx, cy, r, rot, pal) {
    cx = Math.round(cx); cy = Math.round(cy);
    for (let y = -r - 1; y <= r + 1; y++) {
      const half = Math.floor(Math.sqrt(Math.max(0, (r + 0.6) * (r + 0.6) - y * y)));
      if (half <= 0 && Math.abs(y) > r) continue;
      px(ctx, cx - half - 1, cy + y, half * 2 + 2, 1, pal.outline);
    }
    for (let y = -r; y <= r; y++) {
      const half = Math.floor(Math.sqrt(Math.max(0, (r - 0.4) * (r - 0.4) - y * y)));
      if (half <= 0) continue;
      for (let x = -half; x < half; x++) {
        const lit = (x + y) < -r * 0.5 ? pal.light : (x + y) > r * 0.55 ? pal.dark : pal.main;
        ctx.fillStyle = lit;
        ctx.fillRect(cx + x, cy + y, 1, 1);
      }
    }
    // rotating seams
    for (let k = 0; k < 3; k++) {
      const a = rot + k * (Math.PI * 2 / 3);
      for (let s = 1; s < r - 1; s++) px(ctx, Math.round(cx + Math.cos(a) * s), Math.round(cy + Math.sin(a) * s), 1, 1, pal.seam);
    }
    if (pal.glow) px(ctx, cx - 1, cy - 1, 2, 2, pal.glow);
  }
  const BOULDER_PALS = {
    rock: { outline: OUTLINE, main: '#8a7a6a', light: '#b8a890', dark: '#5a4a40', seam: '#4a3a32' },
    slag: { outline: '#1a0a08', main: '#5a4048', light: '#8a6a6a', dark: '#2e1e26', seam: '#ff8a2a', glow: '#ffd060' },
  };

  // Rock pile that rolls boulders (world 1 hazard).
  function rockPile(ctx, x, y, t, shake) {
    const s = BOULDER_PALS.rock;
    boulder(ctx, x + 8, y + 22, 7, 0.3, s);
    boulder(ctx, x + 22, y + 23, 6, 1.2, s);
    boulder(ctx, x + 15 + shake, y + 10, 7, 2.1, s);
    px(ctx, x - 2, y + 29, 34, 2, '#5a4a40');
  }

  // Checkpoint lantern post. (x, y) = top-left of a 12x32 box.
  function lantern(ctx, x, y, lit, t) {
    px(ctx, x + 5, y + 8, 2, 24, OUTLINE);
    px(ctx, x + 5, y + 8, 1, 24, '#6a5a6a');
    px(ctx, x + 3, y + 30, 6, 2, OUTLINE);
    // arm + lamp
    px(ctx, x + 5, y + 6, 2, 3, OUTLINE);
    px(ctx, x + 1, y, 10, 1, OUTLINE);
    px(ctx, x, y + 1, 12, 8, OUTLINE);
    px(ctx, x + 1, y + 1, 10, 1, '#4a3a4a');
    if (lit) {
      const fl = (t >> 3) & 1;
      px(ctx, x + 2, y + 2, 8, 5, '#ffd46a');
      px(ctx, x + 4, y + 3 + fl, 4, 3, '#fff6d0');
      px(ctx, x + 5, y + 2, 2, 1, '#ff8a2a');
    } else {
      px(ctx, x + 2, y + 2, 8, 5, '#3a3048');
      px(ctx, x + 3, y + 3, 2, 3, '#5a5070');
    }
    px(ctx, x + 5, y + 1, 2, 6, OUTLINE);
  }

  // World-end beacon: a carved waystone with a brazier on top.
  // (x, y) is the top-left of the stone, h = stone height in px.
  function beacon(ctx, x, y, h, lit, litT, t, th) {
    const stone = th.block, light = th.blockLight, dark = th.blockDark;
    const w = 14;
    px(ctx, x - 1, y - 1, w + 2, h + 1, OUTLINE);
    px(ctx, x, y, w, h, stone);
    px(ctx, x, y, 2, h, light);
    px(ctx, x + w - 2, y, 2, h, dark);
    for (let k = 10; k < h - 6; k += 14) px(ctx, x, y + k, w, 1, dark);
    // carved glyph
    const gy = y + 16;
    const gc = lit ? '#ffd46a' : dark;
    px(ctx, x + 6, gy, 2, 10, gc); px(ctx, x + 4, gy + 2, 6, 2, gc); px(ctx, x + 3, gy + 6, 8, 1, gc);
    // base
    px(ctx, x - 4, y + h - 6, w + 8, 6, OUTLINE);
    px(ctx, x - 3, y + h - 5, w + 6, 5, dark);
    px(ctx, x - 3, y + h - 5, w + 6, 1, light);
    // brazier bowl
    px(ctx, x - 4, y - 7, w + 8, 7, OUTLINE);
    px(ctx, x - 3, y - 6, w + 6, 5, '#6a4a2a');
    px(ctx, x - 3, y - 6, w + 6, 1, '#b08040');
    if (lit) {
      const k = Math.min(1, litT / 20);
      const fh = Math.round((14 + Math.sin(t * 0.3) * 2) * k);
      for (let i = 0; i < 5; i++) {
        const fx = x - 1 + i * 3, hh = Math.round(fh * (0.55 + 0.45 * Math.sin(t * 0.25 + i * 1.7) ** 2));
        px(ctx, fx, y - 6 - hh, 3, hh, '#f0501c');
        px(ctx, fx + 1, y - 6 - Math.round(hh * 0.7), 1, Math.round(hh * 0.7), '#ffc23a');
      }
      px(ctx, x + 4, y - 9, 6, 3, '#fff6d0');
    }
  }

  // HUD icons ---------------------------------------------------
  function heartIcon(ctx, x, y, full) {
    const o = OUTLINE;
    const rows = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
    rows.forEach((r, yy) => { for (let xx = 0; xx < r.length; xx++) if (r[xx] === '#') px(ctx, x + xx, y + yy, 1, 1, full ? '#e8443a' : '#3a2a3a'); });
    if (full) { px(ctx, x + 1, y + 1, 1, 1, '#ffb0a0'); px(ctx, x + 2, y + 1, 1, 1, '#ff7a6a'); }
    // outline
    px(ctx, x + 1, y - 1, 2, 1, o); px(ctx, x + 4, y - 1, 2, 1, o); px(ctx, x - 1, y + 1, 1, 2, o); px(ctx, x + 7, y + 1, 1, 2, o);
    px(ctx, x, y, 1, 1, o); px(ctx, x + 3, y, 1, 1, o); px(ctx, x + 6, y, 1, 1, o);
    px(ctx, x, y + 3, 1, 1, o); px(ctx, x + 6, y + 3, 1, 1, o); px(ctx, x + 1, y + 4, 1, 1, o); px(ctx, x + 5, y + 4, 1, 1, o);
    px(ctx, x + 2, y + 5, 1, 1, o); px(ctx, x + 4, y + 5, 1, 1, o); px(ctx, x + 3, y + 6, 1, 1, o);
  }
  function coinIcon(ctx, x, y) {
    px(ctx, x + 1, y, 4, 7, OUTLINE); px(ctx, x, y + 1, 6, 5, OUTLINE);
    px(ctx, x + 1, y + 1, 4, 5, '#ffcf3f'); px(ctx, x + 1, y + 1, 1, 3, '#fff4b8'); px(ctx, x + 3, y + 2, 1, 3, '#d9921f');
  }
  function clockIcon(ctx, x, y) {
    px(ctx, x + 1, y, 5, 7, OUTLINE); px(ctx, x, y + 1, 7, 5, OUTLINE);
    px(ctx, x + 1, y + 1, 5, 5, '#e8e2d0'); px(ctx, x + 3, y + 2, 1, 2, OUTLINE); px(ctx, x + 4, y + 3, 1, 1, OUTLINE);
  }
  function headIcon(ctx, x, y) {
    sprite(ctx, 'hero', HERO_FRAMES.indexOf('idle'), x - 2, y - 1, {}); // clipped by caller if needed
  }

  // =========================================================
  // THE KILNWARDEN — boss drawn at native resolution.
  // e: boss entity. (sx, sy) top-left of its 36x42 hitbox on screen.
  // =========================================================
  const GOLEM_PALS = [
    { plate: '#5d6278', light: '#8e94ae', dark: '#33364a', seam: '#7a4a3a', core: '#ff8a2a', coreHot: '#ffc23a', eye: '#ffb03a' },
    { plate: '#6e5560', light: '#a07c80', dark: '#3a2a34', seam: '#ff7a2a', core: '#ffb23a', coreHot: '#ffe27a', eye: '#ffd060' },
    { plate: '#7a3a36', light: '#b8605a', dark: '#3e1a1e', seam: '#ffc23a', core: '#ffe9a8', coreHot: '#ffffff', eye: '#ffffff' },
  ];
  function golem(ctx, e, sx, sy, t, opts) {
    const o = opts || {};
    const P = GOLEM_PALS[Math.max(0, Math.min(2, (o.phase || 1) - 1))];
    const flash = o.flash;
    const W = 52; // local drawing width
    const baseX = Math.round(sx + e.w / 2 - W / 2);
    const baseY = Math.round(sy + e.h);
    const dir = e.dir > 0 ? 1 : -1; // face direction
    const X = (lx, w) => (dir > 0 ? baseX + lx : baseX + (W - lx - w));
    const C = (c) => (flash ? '#ffffff' : c);
    const box = (lx, ly, w, h, fill, light, dark) => {
      const x = X(lx, w), y = baseY + ly;
      px(ctx, x - 1, y - 1, w + 2, h + 2, flash ? '#ffffff' : OUTLINE);
      px(ctx, x, y, w, h, C(fill));
      if (light) { px(ctx, x, y, w, 1, C(light)); px(ctx, dir > 0 ? x : x + w - 1, y, 1, h, C(light)); }
      if (dark) { px(ctx, x, y + h - 1, w, 1, C(dark)); px(ctx, dir > 0 ? x + w - 1 : x, y, 1, h, C(dark)); }
    };
    const dot = (lx, ly, w, h, c) => px(ctx, X(lx, w), baseY + ly, w, h, C(c));

    const crouch = o.crouch || 0;
    const bob = o.bob || 0;
    const armsUp = o.armsUp;
    const stunned = o.stunned;
    const by = -crouch + bob; // body offset

    // legs
    box(12, -14, 10, 14, P.plate, P.light, P.dark);
    box(30, -14, 10, 14, P.plate, P.light, P.dark);
    box(10, -4, 14, 4, P.dark, P.plate, null);
    box(28, -4, 14, 4, P.dark, P.plate, null);
    // back arm (behind body)
    if (armsUp) { box(4, -50 + by, 9, 16, P.plate, P.light, P.dark); box(2, -58 + by, 13, 10, P.dark, P.plate, null); }
    else { box(3, -34 + by, 9, 14, P.plate, P.light, P.dark); box(1, -22 + by, 13, 10, P.dark, P.plate, null); }
    // torso
    box(9, -40 + by, 34, 28, P.plate, P.light, P.dark);
    // plate seams (glow hotter each phase)
    dot(12, -30 + by, 28, 1, P.seam);
    dot(25, -39 + by, 1, 9, P.seam);
    // rivets
    [[12, -37], [38, -37], [12, -16], [38, -16]].forEach(([lx, ly]) => dot(lx, ly + by, 2, 2, P.light));
    // furnace grate in the chest
    const coreFlick = (t >> 2) & 1;
    box(18, -27 + by, 16, 11, '#2a1410', null, null);
    dot(19, -26 + by, 14, 9, coreFlick ? P.core : P.coreHot);
    dot(21, -24 + by, 10, 5, P.coreHot);
    for (let k = 0; k < 4; k++) dot(20 + k * 4, -26 + by, 1, 9, '#2a1410');
    // head
    box(17, -52 + by, 18, 13, P.plate, P.light, P.dark);
    dot(19, -54 + by, 4, 2, P.dark); dot(29, -54 + by, 4, 2, P.dark); // horn stubs
    // visor + eye
    dot(19, -47 + by, 15, 4, '#1a0c10');
    if (stunned) { dot(24, -46 + by, 2, 2, '#6a5a6a'); dot(29, -46 + by, 2, 2, '#6a5a6a'); }
    else { dot(27, -46 + by, 6, 2, P.eye); dot(31, -46 + by, 2, 2, '#ffffff'); }
    // front arm
    if (armsUp) { box(38, -52 + by, 9, 16, P.plate, P.light, P.dark); box(36, -62 + by, 14, 11, P.dark, P.plate, null); dot(39, -60 + by, 8, 1, P.seam); }
    else { box(40, -36 + by, 9, 15, P.plate, P.light, P.dark); box(38, -23 + by, 14, 11, P.dark, P.plate, null); dot(40, -20 + by, 10, 1, P.seam); }
    // shoulder vents
    dot(10, -42 + by, 6, 2, P.dark); dot(36, -42 + by, 6, 2, P.dark);
  }

  // =========================================================
  // TILESET — painted per world, terrain auto-tiles by neighbours
  // =========================================================
  function paintTile(w, h, fn) {
    const c = canvas(w || TILE, h || TILE);
    const g = c.getContext('2d');
    fn(g, (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); });
    return c;
  }

  const RUNE = { frame: '#7a4a1e', frameL: '#c98a40', frameD: '#3e220c', face: '#5a3418', glow: ['#ffb22a', '#ffd04a', '#ffe98a', '#ffd04a'] };

  function buildTileset(key, th) {
    const ts = { key, groundCache: new Map() };
    const O = th.outline || OUTLINE;

    // ---- ground (auto-tiled) ----
    ts.ground = function (mask, variant) {
      const k = mask * 8 + variant;
      let c = ts.groundCache.get(k);
      if (c) return c;
      c = paintTile(16, 16, (g, p) => {
        const U = mask & 1, R = mask & 2, D = mask & 4, Lf = mask & 8;
        const r = mulberry(variant * 7919 + 17);
        p(0, 0, 16, 16, th.ground);
        const style = th.groundStyle;
        if (style === 'soil') {
          for (let i = 0; i < 4; i++) {
            const x = Math.floor(r() * 13), y = Math.floor(r() * 13), w = 2 + Math.floor(r() * 2);
            p(x, y, w, 2, th.speck); p(x, y, 1, 1, th.groundLight);
            p(x, y + 2, w, 1, th.groundDark);
          }
          for (let i = 0; i < 6; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), 1, 1, th.groundDark);
        } else if (style === 'rock') {
          for (let i = 0; i < 3; i++) {
            let x = Math.floor(r() * 14), y = Math.floor(r() * 14);
            for (let s = 0; s < 5; s++) { p(x, y, 1, 1, th.groundDark); x += r() < 0.5 ? 1 : 0; y += 1; }
          }
          for (let i = 0; i < 5; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), 1, 1, th.speck);
        } else if (style === 'cloud') {
          for (let i = 0; i < 3; i++) {
            const cx = Math.floor(r() * 14) + 1, cy = Math.floor(r() * 12) + 2;
            p(cx - 2, cy, 5, 2, th.groundLight); p(cx - 1, cy - 1, 3, 1, th.groundLight); p(cx - 2, cy + 2, 5, 1, th.groundDark);
          }
        } else if (style === 'basalt') {
          const off = Math.floor(r() * 5);
          for (let x = off; x < 16; x += 5) p(x, 0, 1, 16, th.groundDark);
          for (let i = 0; i < 4; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), 2, 1, th.groundDark);
          if (r() < 0.45) p(Math.floor(r() * 14) + 1, Math.floor(r() * 10) + 4, 1, 2, '#c8401a');
          for (let i = 0; i < 3; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), 1, 1, th.speck);
        } else if (style === 'iron') {
          p(0, 0, 16, 16, th.groundDark);
          p(1, 1, 14, 14, th.ground);
          p(1, 1, 14, 1, th.groundLight);
          p(1, 1, 1, 14, th.groundLight);
          [[3, 3], [12, 3], [3, 12], [12, 12]].forEach(([x, y]) => { p(x, y, 1, 1, th.speck); p(x + 1, y + 1, 1, 1, th.groundDark); });
          if (variant & 1) p(5, 8, 6, 1, th.groundDark);
        }
        // exposed sides
        if (!Lf) { p(0, 0, 1, 16, O); p(1, 0, 1, 16, th.groundLight); }
        if (!R) { p(15, 0, 1, 16, O); p(14, 0, 1, 16, th.groundDark); }
        if (!D) { p(0, 15, 16, 1, O); p(0, 14, 16, 1, th.groundDark); }
        // surface
        if (!U) {
          const ts2 = th.topStyle;
          if (ts2 === 'grass') {
            for (let x = 0; x < 16; x++) {
              const d = 3 + (r() < 0.45 ? 1 : 0) + (r() < 0.12 ? 1 : 0);
              p(x, 1, 1, d, th.top);
              p(x, 1 + d, 1, 1, th.topDark);
              if (r() < 0.3) p(x, 1, 1, 1, th.topLight);
            }
            p(0, 0, 16, 1, O);
            p(0, 1, 16, 1, th.topLight);
            if (!Lf) p(0, 1, 1, 5, th.topDark);
            if (!R) p(15, 1, 1, 5, th.topDark);
          } else if (ts2 === 'moss') {
            for (let x = 0; x < 16; x++) {
              const d = 1 + (r() < 0.4 ? 1 : 0);
              p(x, 1, 1, d, th.top);
              if (r() < 0.2) p(x, 1 + d, 1, 1, th.topDark);
            }
            p(0, 0, 16, 1, O);
            for (let i = 0; i < 2; i++) p(Math.floor(r() * 15), 1, 1, 1, th.topLight);
          } else if (ts2 === 'cloud') {
            p(0, 0, 16, 5, th.top);
            for (let x = 0; x < 16; x++) if (((x + variant * 3) % 6) === 0) p(x, 5, 3, 1, th.top);
            p(0, 5, 16, 1, th.topDark);
            for (let x = 0; x < 16; x++) if (((x + variant * 3) % 6) === 0) p(x, 6, 3, 1, th.topDark);
            p(0, 0, 16, 1, th.topLight);
            p(2, 1, 4, 1, '#ffffff');
          } else if (ts2 === 'ash') {
            p(0, 0, 16, 3, th.top);
            p(0, 0, 16, 1, th.topLight);
            p(0, 3, 16, 1, th.topDark);
            for (let i = 0; i < 3; i++) p(Math.floor(r() * 15), 1 + Math.floor(r() * 2), 2, 1, th.topDark);
          } else if (ts2 === 'plate') {
            p(0, 0, 16, 4, th.top);
            p(0, 0, 16, 1, th.topLight);
            p(0, 4, 16, 1, O);
            p(3, 2, 1, 1, th.topDark); p(12, 2, 1, 1, th.topDark);
            if (variant % 2) for (let x = 0; x < 16; x += 4) p(x, 1, 2, 2, th.topDark);
          }
          if (ts2 !== 'grass' && ts2 !== 'moss') p(0, 0, 16, 1, O);
          // rounded outer corners
          if (!Lf) { g.clearRect(0, 0, 1, 1); p(0, 1, 1, 1, O); p(1, 0, 1, 1, O); }
          if (!R) { g.clearRect(15, 0, 1, 1); p(15, 1, 1, 1, O); p(14, 0, 1, 1, O); }
        }
        if (!D) {
          if (!Lf) { g.clearRect(0, 15, 1, 1); p(1, 15, 1, 1, O); }
          if (!R) { g.clearRect(15, 15, 1, 1); p(14, 15, 1, 1, O); }
        }
      });
      ts.groundCache.set(k, c);
      return c;
    };

    // ---- masonry bricks (breakable) ----
    ts.brick = paintTile(16, 16, (g, p) => {
      p(0, 0, 16, 16, th.mortar);
      const bricks = [[0, 0, 10, 7], [11, 0, 5, 7], [0, 8, 5, 8], [6, 8, 10, 8]];
      bricks.forEach(([x, y, w, h], i) => {
        p(x, y, w, h, th.brick);
        p(x, y, w, 1, th.brickLight);
        p(x, y, 1, h, th.brickLight);
        p(x, y + h - 1, w, 1, th.brickDark);
        if (i === 0) p(x + 3, y + 3, 2, 1, th.brickDark);
        if (i === 3) p(x + 6, y + 4, 1, 2, th.brickDark);
      });
    });

    // ---- plain stone block ----
    ts.stone = paintTile(16, 16, (g, p) => {
      p(0, 0, 16, 16, th.blockDark);
      p(0, 0, 15, 15, th.block);
      p(0, 0, 15, 1, th.blockLight);
      p(0, 0, 1, 15, th.blockLight);
      p(4, 5, 3, 1, th.blockDark); p(9, 10, 2, 1, th.blockDark); p(11, 3, 1, 2, th.blockLight);
    });

    // ---- rune block (bump for a coin) + spent socket ----
    const runeBase = (p) => {
      p(0, 0, 16, 16, RUNE.frameD);
      p(0, 0, 15, 15, RUNE.frame);
      p(0, 0, 15, 1, RUNE.frameL);
      p(0, 0, 1, 15, RUNE.frameL);
      p(3, 3, 10, 10, RUNE.frameD);
      p(4, 4, 9, 9, RUNE.face);
      [[1, 1], [13, 1], [1, 13], [13, 13]].forEach(([x, y]) => p(x, y, 1, 1, RUNE.frameD));
    };
    ts.rune = RUNE.glow.map((glow) => paintTile(16, 16, (g, p) => {
      runeBase(p);
      // a diamond rune with a centre spark
      p(8, 5, 1, 1, glow); p(7, 6, 3, 1, glow); p(6, 7, 1, 3, glow); p(10, 7, 1, 3, glow);
      p(7, 10, 3, 1, glow); p(8, 11, 1, 1, glow); p(8, 8, 1, 1, '#fff6d0');
    }));
    ts.used = paintTile(16, 16, (g, p) => {
      runeBase(p);
      p(8, 5, 1, 1, RUNE.frameD); p(7, 6, 3, 1, RUNE.frameD); p(6, 7, 1, 3, RUNE.frameD); p(10, 7, 1, 3, RUNE.frameD);
      p(7, 10, 3, 1, RUNE.frameD); p(8, 11, 1, 1, RUNE.frameD);
    });

    // ---- pillars (2 tiles wide; lip = capital) ----
    const pil = paintTile(32, 32, (g, p) => {
      const L = th.pillarLight, M = th.pillar, Dk = th.pillarDark, A = th.pillarAccent;
      // body (rows 16..31)
      p(2, 16, 28, 16, O);
      p(3, 16, 26, 16, M);
      p(3, 16, 3, 16, L);
      p(26, 16, 3, 16, Dk);
      const st = th.pillarStyle;
      if (st === 'stone' || st === 'marble') { for (let x = 9; x < 26; x += 5) p(x, 16, 1, 16, Dk); }
      if (st === 'crystal') { p(10, 20, 2, 6, A); p(18, 24, 2, 5, A); p(11, 20, 1, 2, '#ffffff'); }
      if (st === 'obsidian') { p(12, 16, 1, 5, A); p(13, 21, 1, 4, A); p(20, 24, 1, 6, A); }
      if (st === 'iron') { for (let y = 19; y < 32; y += 6) { p(5, y, 1, 1, L); p(26, y, 1, 1, Dk); } p(3, 24, 26, 1, Dk); }
      // capital (rows 0..15)
      p(0, 1, 32, 15, O);
      p(1, 2, 30, 12, M);
      p(1, 2, 30, 2, L);
      p(1, 2, 2, 12, L);
      p(28, 2, 3, 12, Dk);
      p(1, 13, 30, 1, Dk);
      p(3, 14, 26, 2, Dk);
      if (st === 'stone') { for (let x = 1; x < 31; x++) if (hash2(x, 3) < 0.6) p(x, 1 + (hash2(x, 9) < 0.3 ? 1 : 0), 1, 2, A); p(0, 0, 32, 1, O); }
      if (st === 'marble') { p(1, 7, 30, 2, A); p(1, 7, 30, 1, '#fff0b0'); }
      if (st === 'crystal') { p(6, -1, 3, 4, A); p(20, 0, 2, 3, A); p(7, -1, 1, 2, '#ffffff'); }
      if (st === 'obsidian') { p(1, 8, 30, 1, A); }
      if (st === 'iron') { [4, 10, 16, 22, 27].forEach((x) => { p(x, 6, 2, 2, Dk); p(x, 6, 1, 1, L); }); }
    });
    const slice = (sx, sy) => paintTile(16, 16, (g) => g.drawImage(pil, sx, sy, 16, 16, 0, 0, 16, 16));
    ts.pipe = { lipL: slice(0, 0), lipR: slice(16, 0), bodyL: slice(0, 16), bodyR: slice(16, 16) };

    // ---- spikes ----
    ts.spike = paintTile(16, 16, (g, p) => {
      p(0, 13, 16, 3, O);
      p(0, 14, 16, 2, th.spikeDark);
      for (let s = 0; s < 3; s++) {
        const bx = 1 + s * 5;
        for (let i = 0; i < 10; i++) {
          const half = Math.floor(i / 4);
          p(bx + 2 - half - 1, 3 + i, half * 2 + 3, 1, O);
        }
        for (let i = 0; i < 9; i++) {
          const half = Math.floor(i / 4);
          p(bx + 2 - half, 4 + i, half * 2 + 1, 1, th.spike);
          p(bx + 2 - half, 4 + i, 1, 1, th.spikeLight);
        }
        p(bx + 2, 3, 1, 2, th.spikeLight);
      }
    });

    // ---- one-way platforms ----
    ts.semi = paintTile(16, 16, (g, p) => {
      const st = th.semiStyle;
      if (st === 'cloud') {
        // a puff with an ink rim, so it reads against the cloudy backdrop
        const O = th.outline;
        p(0, 1, 16, 7, O); p(2, 0, 7, 3, O); p(8, 0, 6, 3, O); p(1, 6, 14, 3, O);
        p(1, 2, 14, 5, th.semi); p(3, 1, 5, 1, th.semi); p(9, 1, 4, 1, th.semi);
        p(1, 4, 14, 1, th.semiLight === th.semi ? '#ece6f8' : th.semiLight);
        p(1, 5, 14, 2, th.semiDark); p(2, 7, 12, 1, th.semiDark);
        p(3, 2, 3, 1, '#ffffff');
      } else if (st === 'rock') {
        p(0, 0, 16, 7, O); p(0, 1, 16, 5, th.semi); p(0, 1, 16, 1, th.semiLight);
        p(2, 6, 4, 2, O); p(10, 6, 3, 3, O); p(3, 6, 2, 1, th.semiDark); p(11, 6, 1, 2, th.semiDark);
      } else if (st === 'stone') {
        p(0, 0, 16, 7, O); p(0, 1, 16, 5, th.semi); p(0, 1, 16, 1, th.semiLight); p(0, 5, 16, 1, th.semiDark);
        p(7, 1, 1, 5, th.semiDark);
      } else { // wood planks
        p(0, 0, 16, 7, O);
        p(0, 1, 16, 5, th.semi); p(0, 1, 16, 1, th.semiLight); p(0, 5, 16, 1, th.semiDark);
        p(7, 1, 1, 5, th.semiDark); p(3, 3, 1, 1, th.semiDark); p(11, 3, 1, 1, th.semiDark);
        p(2, 7, 2, 3, O); p(12, 7, 2, 3, O); p(2, 7, 1, 2, th.semiDark); p(12, 7, 1, 2, th.semiDark);
      }
    });

    // ---- crumbling blocks ----
    ts.crumble = paintTile(16, 16, (g, p) => {
      if (th.crumbleStyle === 'plank') {
        p(0, 2, 16, 9, O);
        p(0, 3, 16, 7, th.semi); p(0, 3, 16, 1, th.semiLight); p(0, 9, 16, 1, th.semiDark);
        for (let i = 0; i < 4; i++) p(i * 4 + 3, 3, 1, 7, th.semiDark);
        p(0, 1, 16, 1, '#8a7a70'); p(0, 11, 16, 1, '#8a7a70');
      } else {
        p(0, 0, 16, 16, th.blockDark);
        p(0, 0, 15, 15, th.block);
        p(0, 0, 15, 1, th.blockLight);
        p(4, 0, 1, 5, th.blockDark); p(5, 5, 4, 1, th.blockDark); p(9, 5, 1, 6, th.blockDark);
        p(10, 10, 4, 1, th.blockDark); p(2, 9, 1, 5, th.blockDark); p(3, 9, 3, 1, th.blockDark);
      }
    });

    // ---- crystals (decorative tile) ----
    ts.crystal = [th.crystalA || '#66f0e8', th.crystalB || '#e46ad8'].map((c) => paintTile(16, 16, (g, p) => {
      p(6, 0, 4, 2, c); p(5, 2, 6, 4, c); p(6, 6, 4, 3, c); p(7, 9, 2, 3, c);
      p(1, 0, 3, 2, c); p(2, 2, 2, 3, c);
      p(12, 0, 3, 2, c); p(12, 2, 2, 4, c);
      p(6, 2, 1, 5, '#ffffff'); p(2, 1, 1, 2, '#ffffff');
    }));
    return ts;
  }

  function lava(ctx, sx, sy, top, t, camX, th) {
    px(ctx, sx, sy, TILE, TILE, th.lavaDark);
    if (top) {
      for (let x = 0; x < TILE; x += 2) {
        const w = Math.round(Math.sin((sx + camX + x) * 0.18 + t * 0.07) * 1.5);
        px(ctx, sx + x, sy + 3 + w, 2, 13 - w, th.lava);
        px(ctx, sx + x, sy + 3 + w, 2, 1, th.lavaLight);
      }
      if (hash2(Math.floor((sx + camX) / 16), Math.floor(t / 50)) < 0.2) px(ctx, sx + 6, sy + 1 + ((t >> 2) & 1), 2, 2, th.lavaLight);
    } else {
      px(ctx, sx, sy, TILE, TILE, th.lava);
      for (let i = 0; i < 2; i++) if (hash2(sx + camX + i, Math.floor(t / 30)) < 0.25) px(ctx, sx + 3 + i * 7, sy + 5 + i * 4, 2, 1, th.lavaLight);
      px(ctx, sx, sy + 12, TILE, 4, th.lavaDark);
    }
  }

  // =========================================================
  // DECOR — non-colliding props scattered on walkable tops
  // =========================================================
  const DECOR_KINDS = {
    grass: ['tuft', 'tuft', 'flower', 'tuft', 'bush', 'rock', 'flower', 'mushroom'],
    cave: ['shroom', 'stalag', 'shard', 'shroom', 'pebbles'],
    sky: ['puff', 'lily', 'puff', 'lily', 'tuft'],
    lava: ['bones', 'vent', 'pebbles', 'vent', 'chainpost'],
    fortress: ['rubble', 'pebbles', 'banner', 'rubble'],
  };
  function decorate(grid, cols, rows, themeKey, isFree) {
    const kinds = DECOR_KINDS[themeKey] || [];
    const out = [];
    for (let tx = 0; tx < cols; tx++) {
      for (let ty = 1; ty < rows; ty++) {
        if (grid[ty][tx] !== 1 || grid[ty - 1][tx] !== 0) continue; // ground (1) with air above
        if (!isFree(tx, ty - 1)) continue;
        const h = hash2(tx * 3.1, ty * 7.7);
        if (h > 0.42) continue;
        const kind = kinds[Math.floor(hash2(tx, ty + 99) * kinds.length)];
        if (kind === 'bush' && (grid[ty][tx + 1] !== 1 || grid[ty - 1][tx + 1] !== 0)) continue;
        out.push({ tx, ty: ty - 1, kind, v: Math.floor(hash2(tx + 5, ty) * 4) });
        break;
      }
    }
    return out;
  }
  function decor(ctx, d, sx, sy, t, th) {
    const b = sy + 16; // ground line
    switch (d.kind) {
      case 'tuft': {
        const c = th.top, l = th.topLight, k = th.topDark;
        const xs = [3, 6, 9, 12];
        xs.forEach((x, i) => { if ((d.v + i) % 3 === 0) return; const hh = 2 + ((i + d.v) % 3); px(ctx, sx + x, b - hh, 1, hh, i % 2 ? c : l); px(ctx, sx + x + 1, b - hh + 1, 1, hh - 1, k); });
        break;
      }
      case 'flower': {
        const col = ['#ff6a5a', '#ffd04a', '#ffffff', '#c07aff'][d.v];
        const sway = Math.round(Math.sin(t * 0.04 + d.tx) * 0.6);
        px(ctx, sx + 7, b - 6, 1, 6, th.topDark);
        px(ctx, sx + 6 + sway, b - 9, 3, 3, OUTLINE);
        px(ctx, sx + 6 + sway, b - 8, 3, 1, col); px(ctx, sx + 7 + sway, b - 9, 1, 3, col);
        px(ctx, sx + 7 + sway, b - 8, 1, 1, '#ffe98a');
        px(ctx, sx + 8, b - 3, 2, 1, th.top);
        break;
      }
      case 'bush': {
        px(ctx, sx + 1, b - 9, 28, 9, OUTLINE);
        px(ctx, sx + 3, b - 12, 10, 4, OUTLINE); px(ctx, sx + 13, b - 13, 12, 5, OUTLINE);
        px(ctx, sx + 2, b - 8, 26, 8, th.bush);
        px(ctx, sx + 4, b - 11, 8, 4, th.bush); px(ctx, sx + 14, b - 12, 10, 5, th.bush);
        px(ctx, sx + 5, b - 11, 4, 1, th.bushLight); px(ctx, sx + 15, b - 12, 5, 1, th.bushLight); px(ctx, sx + 3, b - 7, 3, 1, th.bushLight);
        px(ctx, sx + 2, b - 2, 26, 2, th.bushDark);
        break;
      }
      case 'rock': {
        px(ctx, sx + 4, b - 5, 8, 5, OUTLINE); px(ctx, sx + 5, b - 6, 6, 1, OUTLINE);
        px(ctx, sx + 5, b - 5, 6, 5, '#9a8a7a'); px(ctx, sx + 5, b - 5, 3, 1, '#c8b8a0'); px(ctx, sx + 9, b - 2, 2, 2, '#6a5a50');
        break;
      }
      case 'mushroom': {
        px(ctx, sx + 6, b - 4, 3, 4, '#f0e0c8');
        px(ctx, sx + 4, b - 7, 7, 3, OUTLINE); px(ctx, sx + 5, b - 8, 5, 1, OUTLINE);
        px(ctx, sx + 5, b - 7, 5, 2, '#d84a3a'); px(ctx, sx + 6, b - 7, 1, 1, '#ffffff');
        break;
      }
      case 'shroom': {
        const pulse = (Math.sin(t * 0.05 + d.tx) + 1) / 2;
        const glow = pulse > 0.5 ? th.crystalA : '#3aa8a0';
        px(ctx, sx + 4, b - 5, 2, 5, '#8a80a8'); px(ctx, sx + 10, b - 3, 1, 3, '#8a80a8');
        px(ctx, sx + 2, b - 8, 6, 3, glow); px(ctx, sx + 3, b - 9, 4, 1, glow);
        px(ctx, sx + 9, b - 5, 3, 2, glow);
        px(ctx, sx + 3, b - 8, 1, 1, '#ffffff');
        break;
      }
      case 'stalag': {
        px(ctx, sx + 5, b - 9, 5, 9, OUTLINE);
        px(ctx, sx + 6, b - 8, 3, 8, th.speck); px(ctx, sx + 7, b - 10, 1, 2, th.speck); px(ctx, sx + 6, b - 7, 1, 6, th.groundLight);
        break;
      }
      case 'shard': {
        const c = d.v % 2 ? th.crystalA : th.crystalB;
        px(ctx, sx + 6, b - 8, 3, 8, c); px(ctx, sx + 7, b - 10, 1, 2, c); px(ctx, sx + 9, b - 4, 2, 4, c); px(ctx, sx + 6, b - 7, 1, 4, '#ffffff');
        break;
      }
      case 'pebbles': {
        px(ctx, sx + 3, b - 2, 3, 2, th.speck); px(ctx, sx + 9, b - 3, 4, 3, th.speck); px(ctx, sx + 9, b - 3, 2, 1, th.groundLight);
        break;
      }
      case 'puff': {
        px(ctx, sx + 2, b - 4, 12, 4, '#ffffff'); px(ctx, sx + 4, b - 6, 6, 2, '#ffffff'); px(ctx, sx + 2, b - 1, 12, 1, th.topDark);
        break;
      }
      case 'lily': {
        px(ctx, sx + 7, b - 7, 1, 7, '#6aa87a');
        px(ctx, sx + 5, b - 10, 5, 3, '#f8d0e8'); px(ctx, sx + 6, b - 11, 3, 1, '#f8d0e8'); px(ctx, sx + 7, b - 9, 1, 1, '#ffd04a');
        break;
      }
      case 'bones': {
        px(ctx, sx + 3, b - 2, 9, 2, '#d8d0c0'); px(ctx, sx + 2, b - 3, 2, 2, '#d8d0c0'); px(ctx, sx + 11, b - 3, 2, 2, '#d8d0c0');
        px(ctx, sx + 3, b - 1, 9, 1, '#8a8070');
        break;
      }
      case 'vent': {
        px(ctx, sx + 4, b - 2, 8, 2, OUTLINE); px(ctx, sx + 6, b - 2, 4, 1, '#ff6a1a');
        const ph = (t + d.tx * 13) % 90;
        if (ph < 40) {
          const hh = Math.round(Math.sin((ph / 40) * Math.PI) * 6);
          px(ctx, sx + 6, b - 2 - hh, 4, hh, '#f0501c'); px(ctx, sx + 7, b - 2 - Math.round(hh * 0.6), 2, Math.round(hh * 0.6), '#ffc23a');
        }
        break;
      }
      case 'chainpost': {
        px(ctx, sx + 6, b - 12, 4, 12, OUTLINE); px(ctx, sx + 7, b - 11, 2, 11, '#6a6070');
        px(ctx, sx + 5, b - 13, 6, 2, OUTLINE);
        break;
      }
      case 'rubble': {
        px(ctx, sx + 2, b - 3, 5, 3, th.groundLight); px(ctx, sx + 8, b - 5, 6, 5, th.ground); px(ctx, sx + 8, b - 5, 6, 1, th.groundLight);
        break;
      }
      case 'banner': {
        px(ctx, sx + 4, b - 22, 1, 22, '#4a4058');
        px(ctx, sx + 5, b - 21, 7, 10, '#5a2a8a'); px(ctx, sx + 5, b - 11, 3, 2, '#5a2a8a'); px(ctx, sx + 9, b - 11, 3, 2, '#5a2a8a');
        px(ctx, sx + 7, b - 18, 3, 3, '#ffb22a');
        break;
      }
      default: break;
    }
  }

  // =========================================================
  // BACKGROUNDS — pre-painted dithered sky + tileable parallax strips
  // =========================================================
  function ditherBands(r, y0, y1, bands) {
    for (let y = y0; y < y1; y++) {
      const tt = (y - y0) / Math.max(1, y1 - y0 - 1) * (bands.length - 1);
      const i = Math.min(bands.length - 2, Math.floor(tt));
      const f = tt - i;
      for (let x = 0; x < r.w; x++) r.set(x, y, f > bayer(x, y) ? bands[i + 1] : bands[i]);
    }
  }
  function skyCanvas(th) {
    const r = raster(VIEW_W, VIEW_H);
    ditherBands(r, 0, VIEW_H, th.bgBands);
    return r.toCanvas();
  }
  // 1D value noise for silhouettes
  function ridge(seed, w, octaves) {
    const rand = mulberry(seed);
    const pts = octaves.map(([n, amp]) => { const a = []; for (let i = 0; i < n; i++) a.push(rand() * amp); return { n, a }; });
    return (x) => {
      let v = 0;
      for (const o of pts) {
        const t = ((x % w) + w) % w / w * o.n;
        const i = Math.floor(t), f = t - i;
        const a = o.a[i % o.n], b = o.a[(i + 1) % o.n];
        const s = f * f * (3 - 2 * f);
        v += a + (b - a) * s;
      }
      return v;
    };
  }

  // Each builder returns { sky, layers: [{ c, f, y, drift }], over(ctx, camX, t) , under(ctx, camX, t) }
  const BG_BUILDERS = {
    hills(th) {
      const W = 512;
      const layers = [];
      // far mountains with snow
      {
        const r = raster(W, VIEW_H);
        const h = ridge(11, W, [[5, 46], [11, 18], [23, 6]]);
        for (let x = 0; x < W; x++) {
          const top = Math.round(168 - h(x));
          for (let y = top; y < VIEW_H; y++) {
            const d = y - top;
            let c = th.far;
            if (d < 5 && top < 118) c = '#e6eef4';
            else if (d < 8 && top < 118) c = bayer(x, y) < 0.5 ? '#e6eef4' : th.far;
            else if ((x + y) % 2 === 0 && h(x + 1) > h(x)) c = th.farShade;
            r.set(x, y, c);
          }
        }
        // atmospheric fade towards the base
        for (let y = 150; y < VIEW_H; y++) for (let x = 0; x < W; x++) if (r.get(x, y) && bayer(x, y) < (y - 150) / 60) r.set(x, y, th.haze);
        layers.push({ c: r.toCanvas(), f: 0.06, y: 0 });
      }
      // clouds (drift)
      {
        const r = raster(W, 120);
        const rand = mulberry(5);
        for (let i = 0; i < 5; i++) {
          const cx = Math.floor(i * W / 5 + rand() * 50), cy = 30 + Math.floor(rand() * 60), s = 0.7 + rand() * 0.8;
          const blobs = [[0, 0, 12], [14, -5, 13], [28, 0, 10], [-12, 3, 8], [40, 4, 7]];
          for (const [bx, by, br] of blobs) r.disc(cx + bx * s, cy + by * s, br * s, '#ffffff', true);
          for (const [bx, by, br] of blobs) {
            for (let y = Math.floor(cy + by * s); y <= cy + by * s + br * s; y++) {
              for (let x = Math.floor(cx + bx * s - br * s); x <= cx + bx * s + br * s; x++) {
                const dx = x - (cx + bx * s), dy = y - (cy + by * s);
                if (dx * dx + dy * dy <= br * s * br * s && dy > br * s * 0.25 && bayer(x, y) < 0.55 + dy / (br * s) * 0.4) r.wset(x, y, '#d6e2f2');
              }
            }
          }
          for (let x = Math.floor(cx - 20 * s); x < cx + 50 * s; x++) for (let y = Math.floor(cy + 8 * s); y < cy + 20 * s; y++) r.wset(x, y, null);
        }
        layers.push({ c: cleanTransparent(r), f: 0.1, y: 0, drift: 0.06 });
      }
      // rolling hills with tree clumps
      {
        const r = raster(W, VIEW_H);
        const h = ridge(23, W, [[4, 26], [9, 12]]);
        for (let x = 0; x < W; x++) {
          const top = Math.round(186 - h(x));
          for (let y = top; y < VIEW_H; y++) {
            const d = y - top;
            r.set(x, y, d < 2 ? th.midLight : (d > 14 && bayer(x, y) < 0.5) ? th.midDark : th.mid);
          }
        }
        const rand = mulberry(77);
        for (let i = 0; i < 16; i++) {
          const x = Math.floor(rand() * W), top = Math.round(186 - h(x));
          const n = 1 + Math.floor(rand() * 3);
          for (let k = 0; k < n; k++) {
            const tx = x + k * 9, tr = 5 + Math.floor(rand() * 3), ty = Math.round(186 - h(tx)) - tr - 2;
            r.disc(tx, ty, tr + 1, OUTLINE, true);
            r.disc(tx, ty, tr, th.tree, true);
            r.disc(tx - 2, ty - 2, Math.max(1, tr - 3), th.treeLight, true);
            for (let y = ty + tr; y < top + 4; y++) r.wset(tx, y, th.trunk);
          }
        }
        layers.push({ c: r.toCanvas(), f: 0.25, y: 0 });
      }
      // near hedge line
      {
        const r = raster(W, VIEW_H);
        const h = ridge(41, W, [[16, 9], [32, 4]]);
        for (let x = 0; x < W; x++) {
          const top = Math.round(198 - h(x));
          r.set(x, top - 1, OUTLINE);
          for (let y = top; y < VIEW_H; y++) r.set(x, y, y - top < 2 ? th.bushLight : (bayer(x, y) < 0.3 ? th.bushDark : th.bush));
        }
        layers.push({ c: r.toCanvas(), f: 0.5, y: 0 });
      }
      const sky = skyCanvas(th);
      // sun with a dithered halo
      {
        const g = sky.getContext('2d');
        const r = raster(64, 64);
        for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
          const d = Math.hypot(x - 32, y - 32);
          if (d < 9) r.set(x, y, '#fff7d6');
          else if (d < 11) r.set(x, y, '#ffe9a8');
          else if (d < 26 && bayer(x, y) < (26 - d) / 30) r.set(x, y, th.sunHalo);
        }
        g.drawImage(r.toCanvas(), 290, 14);
      }
      return { sky, layers };
    },

    cave(th) {
      const W = 512;
      const layers = [];
      {
        const r = raster(W, VIEW_H);
        const rand = mulberry(9);
        for (let i = 0; i < 9; i++) {
          const cx = Math.floor(rand() * W), w = 10 + Math.floor(rand() * 16), hgt = 60 + Math.floor(rand() * 90);
          for (let y = VIEW_H - hgt; y < VIEW_H; y++) {
            const k = (y - (VIEW_H - hgt)) / hgt;
            const half = Math.max(1, Math.round(w * (0.15 + 0.85 * k) / 2));
            for (let x = cx - half; x <= cx + half; x++) r.wset(x, y, x === cx - half ? th.farLight : th.far);
          }
          r.wset(cx, VIEW_H - hgt - 1, rand() < 0.5 ? th.crystalA : th.crystalB);
        }
        layers.push({ c: cleanTransparent(r), f: 0.1, y: 0 });
      }
      {
        const r = raster(W, VIEW_H);
        const top = ridge(3, W, [[12, 26], [31, 10]]);
        const bot = ridge(8, W, [[10, 22], [27, 8]]);
        for (let x = 0; x < W; x++) {
          const t1 = Math.round(top(x) + 8);
          for (let y = 0; y < t1; y++) r.set(x, y, y === t1 - 1 ? th.midLight : th.mid);
          const b1 = Math.round(VIEW_H - 20 - bot(x));
          for (let y = b1; y < VIEW_H; y++) r.set(x, y, y === b1 ? th.midLight : th.mid);
        }
        const rand = mulberry(31);
        for (let i = 0; i < 18; i++) {
          const x = Math.floor(rand() * W), len = 10 + Math.floor(rand() * 30), base = Math.round(top(x) + 8);
          for (let k = 0; k < len; k++) { const half = Math.max(0, Math.round((1 - k / len) * 3)); for (let dx = -half; dx <= half; dx++) r.wset(x + dx, base + k, dx === -half ? th.midLight : th.mid); }
        }
        layers.push({ c: cleanTransparent(r), f: 0.35, y: 0 });
      }
      return { sky: skyCanvas(th), layers };
    },

    sky(th) {
      const W = 640;
      const layers = [];
      // towering cumulus
      {
        const r = raster(W, VIEW_H);
        const rand = mulberry(12);
        for (let i = 0; i < 4; i++) {
          const cx = i * W / 4 + rand() * 60, base = 150 + rand() * 20, hgt = 60 + rand() * 50;
          for (let k = 0; k < 9; k++) {
            const by = base - (k / 8) * hgt, br = 22 - k * 1.4 + rand() * 6, bx = cx + (rand() - 0.5) * 30;
            r.disc(bx, by, br, th.far, true);
          }
        }
        for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < W; x++) if (r.get(x, y) && !r.get(x - 2, y - 2) && bayer(x, y) < 0.7) r.set(x, y, '#ffffff');
        for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < W; x++) if (r.get(x, y) && !r.get(x + 3, y + 3) && bayer(x, y) < 0.6) r.set(x, y, th.farShade);
        layers.push({ c: cleanTransparent(r), f: 0.04, y: 0 });
      }
      // floating islands
      {
        const r = raster(W, VIEW_H);
        const rand = mulberry(21);
        for (let i = 0; i < 3; i++) {
          const cx = Math.floor(i * W / 3 + 60 + rand() * 80), cy = 70 + Math.floor(rand() * 60), w = 26 + Math.floor(rand() * 20);
          for (let y = 0; y < w * 0.9; y++) {
            const half = Math.round(w * (1 - y / (w * 0.9)) ** 0.8);
            for (let x = -half; x <= half; x++) r.wset(cx + x, cy + y, y < 3 ? th.islandTop : (bayer(x, y) < 0.35 ? th.islandDark : th.island));
          }
          for (let k = 0; k < 3; k++) { const tx = cx - w + 8 + k * 14 + Math.floor(rand() * 6); r.disc(tx, cy - 5, 4, th.islandTop, true); r.disc(tx - 1, cy - 6, 2, '#ffffff', true); }
          if (rand() < 0.8) { const fx = cx + Math.floor(w / 3); for (let y = cy + 2; y < cy + 70; y++) { r.wset(fx, y, '#e8f4ff'); r.wset(fx + 1, y, bayer(fx, y) < 0.5 ? '#ffffff' : '#c8e0ff'); } }
        }
        layers.push({ c: cleanTransparent(r), f: 0.16, y: 0 });
      }
      // cloud sea below
      {
        const r = raster(W, VIEW_H);
        const h = ridge(17, W, [[14, 10], [40, 4]]);
        for (let x = 0; x < W; x++) {
          const top = Math.round(182 - h(x));
          for (let y = top; y < VIEW_H; y++) r.set(x, y, y - top < 2 ? '#ffffff' : (bayer(x, y) < (y - top) / 50 ? th.seaShade : th.sea));
        }
        layers.push({ c: r.toCanvas(), f: 0.45, y: 0 });
      }
      return { sky: skyCanvas(th), layers };
    },

    castle(th) {
      const W = 512;
      const layers = [];
      {
        const r = raster(W, VIEW_H);
        // volcano
        const cx = 160;
        // glow hanging over the crater
        for (let y = 36; y < 60; y++) for (let x = cx - 16; x <= cx + 16; x++) {
          const k = ((y - 36) / 24) * (1 - Math.abs(x - cx) / 17);
          if (bayer(x, y) < k * 0.45) r.wset(x, y, '#5a160c');
        }
        // truncated cone with a lit crater rim
        for (let y = 60; y < VIEW_H; y++) {
          const half = Math.round((y - 60) * 1.3 + 9);
          for (let x = cx - half; x <= cx + half; x++) r.wset(x, y, th.far);
        }
        for (let x = cx - 8; x <= cx + 8; x++) { r.wset(x, 60, '#ff6a1a'); if (bayer(x, 61) < 0.5) r.wset(x, 61, '#ffb22a'); }
        // two lava streams run down the slopes and dissolve as they cool
        for (const st of [{ x0: cx + 5, k: 0.5, len: 74 }, { x0: cx - 6, k: -0.4, len: 48 }]) {
          for (let i = 0; i < st.len; i++) {
            const y = 62 + i;
            const x = Math.round(st.x0 + i * st.k + Math.sin(i * 0.22) * 1.5);
            const fade = i / st.len;
            if (bayer(x, y) < fade * 0.95) continue;
            r.wset(x, y, fade < 0.45 && bayer(x, y) < 0.5 ? '#ffb22a' : '#ff6a1a');
            if (fade < 0.6) r.wset(x + 1, y, '#a82c0e');
          }
        }
        // castle silhouettes
        const rand = mulberry(4);
        for (let i = 0; i < 4; i++) {
          const x0 = 260 + i * 60 + Math.floor(rand() * 20), tw = 14 + Math.floor(rand() * 10), tht = 50 + Math.floor(rand() * 50);
          for (let y = VIEW_H - tht; y < VIEW_H; y++) for (let x = x0; x < x0 + tw; x++) r.wset(x, y, th.mid);
          for (let x = x0; x < x0 + tw; x += 4) for (let y = VIEW_H - tht - 3; y < VIEW_H - tht; y++) { r.wset(x, y, th.mid); r.wset(x + 1, y, th.mid); }
          r.wset(x0 + 5, VIEW_H - tht + 12, '#ffb22a'); r.wset(x0 + 5, VIEW_H - tht + 13, '#ff6a1a');
        }
        layers.push({ c: cleanTransparent(r), f: 0.06, y: 0 });
      }
      {
        const r = raster(W, VIEW_H);
        for (let i = 0; i < 4; i++) {
          const x0 = i * 128 + 20;
          for (let y = 0; y < VIEW_H; y++) for (let x = x0; x < x0 + 18; x++) r.set(x, y, x === x0 ? th.nearLight : x > x0 + 13 ? th.nearDark : th.near);
          for (let y = 0; y < VIEW_H; y += 22) for (let x = x0; x < x0 + 18; x++) r.set(x, y, th.nearDark);
          // banner with a flame sigil
          const bx = x0 + 26;
          for (let y = 30; y < 74; y++) for (let x = bx; x < bx + 16; x++) {
            if (y > 66 && Math.abs(x - bx - 7.5) < (y - 66) * 1.1) continue;
            r.set(x, y, x === bx || x === bx + 15 ? '#4a0c0c' : '#8a1a1a');
          }
          for (let y = 40; y < 56; y++) { const half = Math.round((y - 40) / 4); for (let x = bx + 8 - half; x <= bx + 7 + half; x++) r.set(x, y, '#ffb22a'); }
          r.rect(bx + 7, 44, 2, 6, '#fff0b0');
          for (let x = bx - 2; x < bx + 18; x++) r.set(x, 29, '#c8a040');
        }
        layers.push({ c: cleanTransparent(r), f: 0.45, y: 0 });
      }
      const sky = skyCanvas(th);
      return { sky, layers, glow: true };
    },

    fortress(th) {
      const W = 512;
      const layers = [];
      {
        const r = raster(W, VIEW_H);
        // iron girders with X bracing
        for (let i = 0; i < 4; i++) {
          const x0 = i * 128 + 30;
          for (let y = 0; y < VIEW_H; y++) { r.rect(x0, y, 6, 1, th.mid); r.rect(x0 + 50, y, 6, 1, th.mid); }
          for (let y = 0; y < VIEW_H; y += 50) {
            for (let k = 0; k < 50; k++) { r.rect(x0 + 6 + Math.floor(k * 44 / 50), y + k, 2, 1, th.mid); r.rect(x0 + 48 - Math.floor(k * 44 / 50), y + k, 2, 1, th.mid); }
            r.rect(x0, y, 56, 3, th.midLight);
          }
        }
        layers.push({ c: cleanTransparent(r), f: 0.2, y: 0 });
      }
      {
        const r = raster(W, VIEW_H);
        // tall gothic windows
        for (let i = 0; i < 4; i++) {
          const x0 = i * 128 + 90;
          for (let y = 50; y < 130; y++) for (let x = x0; x < x0 + 22; x++) {
            const arch = y < 61 && Math.abs(x - x0 - 10.5) > (y - 50) * 1.1;
            if (arch) continue;
            r.set(x, y, x === x0 || x === x0 + 21 || y === 129 ? th.nearDark : th.window);
          }
          for (let y = 52; y < 129; y++) r.set(x0 + 10, y, th.nearDark);
          for (let x = x0; x < x0 + 22; x++) r.set(x, 90, th.nearDark);
        }
        layers.push({ c: cleanTransparent(r), f: 0.3, y: 0, windows: true });
      }
      {
        const r = raster(W, VIEW_H);
        const rand = mulberry(66);
        for (let i = 0; i < 7; i++) {
          const x = Math.floor(rand() * W), len = 40 + Math.floor(rand() * 90);
          for (let y = 0; y < len; y++) { const link = y % 6; r.wset(x, y, link < 4 ? th.chain : th.chainDark); if (link === 1 || link === 2) { r.wset(x - 1, y, th.chain); r.wset(x + 1, y, th.chain); } }
        }
        layers.push({ c: cleanTransparent(r), f: 0.6, y: 0 });
      }
      return { sky: skyCanvas(th), layers };
    },
  };

  function cleanTransparent(r) { return r.toCanvas(); }

  const bgCache = {};
  function background(key, th) {
    if (!bgCache[key]) bgCache[key] = (BG_BUILDERS[th.bg] || BG_BUILDERS.hills)(th);
    return bgCache[key];
  }
  function drawBackground(ctx, key, th, camX, t) {
    const bg = background(key, th);
    ctx.drawImage(bg.sky, 0, 0);
    for (const L of bg.layers) {
      const w = L.c.width;
      let off = camX * L.f + (L.drift ? t * L.drift : 0);
      off = ((off % w) + w) % w;
      const x = -Math.round(off);
      ctx.drawImage(L.c, x, L.y);
      if (x + w < VIEW_W) ctx.drawImage(L.c, x + w, L.y);
      if (L.windows && t % 400 < 6) { ctx.fillStyle = 'rgba(200,180,255,0.12)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
    }
    if (bg.glow) {
      if (!bg.glowC) {
        const r = raster(VIEW_W, 80);
        for (let y = 0; y < 80; y++) for (let x = 0; x < VIEW_W; x++) if (bayer(x, y) < (y / 80) * 0.55) r.set(x, y, '#ff5a1a');
        bg.glowC = cleanTransparent(r);
        const d = bg.glowC.getContext('2d');
        d.globalCompositeOperation = 'destination-in';
        d.fillStyle = 'rgba(0,0,0,0.35)';
        d.fillRect(0, 0, VIEW_W, 80);
      }
      ctx.drawImage(bg.glowC, 0, VIEW_H - 80);
    }
  }

  // Small preview for the world-select cards.
  function thumbnail(key, th, w, h) {
    const bg = background(key, th);
    const c = canvas(w, h);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(bg.sky, 0, 0, VIEW_W, VIEW_H, 0, 0, w, h);
    for (const L of bg.layers) g.drawImage(L.c, 40, 0, VIEW_W, VIEW_H, 0, 0, w, h);
    return c;
  }

  // =========================================================
  // DITHER FADES — 17 levels of 4x4 ordered dither
  // =========================================================
  const ditherTiles = [];
  for (let lvl = 0; lvl <= 16; lvl++) {
    const c = canvas(4, 4);
    const g = c.getContext('2d');
    g.fillStyle = '#000000';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (BAYER[y * 4 + x] < lvl / 16) g.fillRect(x, y, 1, 1);
    ditherTiles.push(c);
  }
  const patternCache = new WeakMap();
  function ditherFill(ctx, amount, x, y, w, h, color) {
    const lvl = Math.max(0, Math.min(16, Math.round(amount * 16)));
    if (lvl === 0) return;
    if (lvl === 16) { ctx.fillStyle = color || '#000'; ctx.fillRect(x, y, w, h); return; }
    let pats = patternCache.get(ctx);
    if (!pats) { pats = {}; patternCache.set(ctx, pats); }
    const key = lvl + (color || '');
    if (!pats[key]) {
      let src = ditherTiles[lvl];
      if (color) {
        const c = canvas(4, 4);
        const g = c.getContext('2d');
        g.drawImage(src, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = color;
        g.fillRect(0, 0, 4, 4);
        src = c;
      }
      pats[key] = ctx.createPattern(src, 'repeat');
    }
    ctx.fillStyle = pats[key];
    ctx.fillRect(x, y, w, h);
  }

  // =========================================================
  // DITHERED LIGHTING (cave). Lights: [{x, y, r}] in screen px.
  // Computed at half resolution, expanded with a 4x4 Bayer matrix.
  // =========================================================
  const darkC = canvas(VIEW_W, VIEW_H);
  const darkG = darkC.getContext('2d');
  const darkImg = darkG.createImageData(VIEW_W, VIEW_H);
  const HW = VIEW_W >> 1, HH = VIEW_H >> 1;
  const litBuf = new Float32Array(HW * HH);
  function lighting(ctx, lights, darkness, tint) {
    litBuf.fill(0);
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const r = l.r, rr = r * r;
      const x0 = Math.max(0, Math.floor((l.x - r) / 2)), x1 = Math.min(HW - 1, Math.ceil((l.x + r) / 2));
      const y0 = Math.max(0, Math.floor((l.y - r) / 2)), y1 = Math.min(HH - 1, Math.ceil((l.y + r) / 2));
      const k = l.k || 1;
      for (let hy = y0; hy <= y1; hy++) {
        const dy = hy * 2 + 1 - l.y;
        for (let hx = x0; hx <= x1; hx++) {
          const dx = hx * 2 + 1 - l.x;
          const dd = dx * dx + dy * dy;
          if (dd >= rr) continue;
          const v = (1 - dd / rr) * k;
          const idx = hy * HW + hx;
          if (v > litBuf[idx]) litBuf[idx] = v;
        }
      }
    }
    const d = darkImg.data;
    const tr = tint ? tint[0] : 6, tg = tint ? tint[1] : 4, tb = tint ? tint[2] : 16;
    const maxA = 255 * darkness;
    for (let hy = 0; hy < HH; hy++) {
      for (let hx = 0; hx < HW; hx++) {
        const dark = 1 - Math.min(1, litBuf[hy * HW + hx] * 1.35);
        const q = dark * 3;
        const fq = Math.floor(q), fr = q - fq;
        for (let sy = 0; sy < 2; sy++) {
          const y = hy * 2 + sy;
          for (let sx = 0; sx < 2; sx++) {
            const x = hx * 2 + sx;
            const lvl = Math.min(3, fq + (fr > BAYER[(y & 3) * 4 + (x & 3)] ? 1 : 0));
            const i = (y * VIEW_W + x) * 4;
            d[i] = tr; d[i + 1] = tg; d[i + 2] = tb; d[i + 3] = (lvl / 3) * maxA;
          }
        }
      }
    }
    darkG.putImageData(darkImg, 0, 0);
    ctx.drawImage(darkC, 0, 0);
  }

  window.Art = {
    TILE, VIEW_W, VIEW_H, OUTLINE, BAYER, bayer, hash2, mulberry,
    SHEETS, HERO_FRAMES, HERO_NECK, HERO_PAL,
    sprite, buildSprite,
    coin, fireball, boulder, BOULDER_PALS, rockPile, lantern, beacon, golem,
    heartIcon, coinIcon, clockIcon, headIcon,
    buildTileset, lava, decorate, decor,
    drawBackground, thumbnail,
    ditherFill, lighting,
  };
})();
