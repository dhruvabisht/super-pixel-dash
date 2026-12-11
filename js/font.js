/* =========================================================
   font.js — the game's own 5x7 bitmap typeface.
   Every string in the game is drawn with it, straight onto the
   384x224 canvas, so text shares one pixel grid with the art.
   Exposes window.PixelFont.
   ========================================================= */
(function () {
  'use strict';

  const H = 7; // glyph height in pixels
  // '#' = ink. Rows are top to bottom. Glyph width = row length.
  const G = {
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
    C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
    D: ['###..', '#..#.', '#...#', '#...#', '#...#', '#..#.', '###..'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
    G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
    H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
    J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
    K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
    L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
    N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    V: ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
    W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
    X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
    Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
    Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
    0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
    1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
    2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
    4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
    7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
    '.': ['.', '.', '.', '.', '.', '.', '#'],
    ',': ['..', '..', '..', '..', '..', '.#', '#.'],
    ':': ['.', '.', '#', '.', '.', '#', '.'],
    ';': ['..', '..', '.#', '..', '..', '.#', '#.'],
    '!': ['#', '#', '#', '#', '#', '.', '#'],
    '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
    "'": ['#', '#', '.', '.', '.', '.', '.'],
    '"': ['#.#', '#.#', '...', '...', '...', '...', '...'],
    '-': ['...', '...', '...', '###', '...', '...', '...'],
    '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
    '=': ['....', '....', '####', '....', '####', '....', '....'],
    '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
    '(': ['.#', '#.', '#.', '#.', '#.', '#.', '.#'],
    ')': ['#.', '.#', '.#', '.#', '.#', '.#', '#.'],
    '[': ['##', '#.', '#.', '#.', '#.', '#.', '##'],
    ']': ['##', '.#', '.#', '.#', '.#', '.#', '##'],
    '%': ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'],
    '#': ['.#.#.', '#####', '.#.#.', '.#.#.', '.#.#.', '#####', '.#.#.'],
    '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
    '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
    '_': ['....', '....', '....', '....', '....', '....', '####'],
    '<': ['...#', '..#.', '.#..', '#...', '.#..', '..#.', '...#'],
    '>': ['#...', '.#..', '..#.', '...#', '..#.', '.#..', '#...'],
    '×': ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
    '·': ['.', '.', '.', '#', '.', '.', '.'],
    '…': ['.....', '.....', '.....', '.....', '.....', '.....', '#.#.#'],
    '—': ['......', '......', '......', '######', '......', '......', '......'],
    '♥': ['.....', '##.##', '#####', '#####', '.###.', '..#..', '.....'],
    '★': ['..#..', '..#..', '#####', '.###.', '.###.', '.#.#.', '#...#'],
    '▶': ['#...', '##..', '###.', '####', '###.', '##..', '#...'],
    '◀': ['...#', '..##', '.###', '####', '.###', '..##', '...#'],
    '▲': ['.......', '.......', '...#...', '..###..', '.#####.', '#######', '.......'],
    '▼': ['.......', '#######', '.#####.', '..###..', '...#...', '.......', '.......'],
    '←': ['.......', '..#....', '.#.....', '#######', '.#.....', '..#....', '.......'],
    '→': ['.......', '....#..', '.....#.', '#######', '.....#.', '....#..', '.......'],
    '↑': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'],
    '↓': ['..#..', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'],
    ' ': ['...', '...', '...', '...', '...', '...', '...'],
  };
  const ALIAS = { '–': '-', '’': "'", '‘': "'", '“': '"', '”': '"', x: 'X' };

  // ---------- atlas (white glyphs) ----------
  const index = {};
  let atlasW = 0;
  for (const ch in G) { index[ch] = { x: atlasW, w: G[ch][0].length }; atlasW += G[ch][0].length + 1; }
  const atlas = document.createElement('canvas');
  atlas.width = atlasW;
  atlas.height = H;
  (function paint() {
    const g = atlas.getContext('2d');
    g.fillStyle = '#ffffff';
    for (const ch in G) {
      const gl = G[ch], ox = index[ch].x;
      for (let y = 0; y < H; y++) for (let x = 0; x < gl[y].length; x++) if (gl[y][x] === '#') g.fillRect(ox + x, y, 1, 1);
    }
  })();

  const tinted = new Map();
  function atlasFor(color) {
    let c = tinted.get(color);
    if (!c) {
      c = document.createElement('canvas');
      c.width = atlas.width; c.height = atlas.height;
      const g = c.getContext('2d');
      g.drawImage(atlas, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color;
      g.fillRect(0, 0, c.width, c.height);
      tinted.set(color, c);
    }
    return c;
  }

  function glyph(ch) {
    if (index[ch]) return ch;
    const up = ch.toUpperCase();
    if (index[up]) return up;
    if (ALIAS[ch] && index[ALIAS[ch]]) return ALIAS[ch];
    return '?';
  }

  // Width in pixels of a single line. Letter spacing is 1px; a space is 3px + spacing.
  function measure(str, spacing) {
    const sp = spacing == null ? 1 : spacing;
    let w = 0;
    for (const ch of String(str)) w += index[glyph(ch)].w + sp;
    return Math.max(0, w - sp);
  }

  function rawDraw(ctx, str, x, y, color, sp) {
    const a = atlasFor(color);
    let cx = x;
    for (const ch of str) {
      const gi = index[glyph(ch)];
      ctx.drawImage(a, gi.x, 0, gi.w, H, cx, y, gi.w, H);
      cx += gi.w + sp;
    }
  }

  /**
   * draw(ctx, text, x, y, opts)
   * opts: color, align ('left'|'center'|'right'), shadow (color), outline (color),
   *       spacing (px between letters). Returns the drawn width.
   */
  function draw(ctx, text, x, y, opts) {
    const o = opts || {};
    const str = String(text);
    const sp = o.spacing == null ? 1 : o.spacing;
    const w = measure(str, sp);
    let dx = Math.round(x);
    if (o.align === 'center') dx = Math.round(x - w / 2);
    else if (o.align === 'right') dx = Math.round(x - w);
    const dy = Math.round(y);
    if (o.outline) {
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (ox || oy) rawDraw(ctx, str, dx + ox, dy + oy, o.outline, sp);
    }
    if (o.shadow) rawDraw(ctx, str, dx + 1, dy + 1, o.shadow, sp);
    rawDraw(ctx, str, dx, dy, o.color || '#ffffff', sp);
    return w;
  }

  // Word-wrap to a pixel width. Returns an array of lines.
  function wrap(text, maxW) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (measure(test) > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  // ---------- Logo lettering ----------
  // Each glyph pixel becomes a bevelled cell, so the logo is built from the
  // same 5x7 letters but reads as carved blocks, not a blurry scale-up.
  const logoCache = new Map();
  function logo(text, cell, pal) {
    const key = text + '|' + cell + '|' + pal.fill + pal.light + pal.dark + pal.outline + (pal.depth || 0);
    if (logoCache.has(key)) return logoCache.get(key);
    const str = String(text);
    const gw = measure(str, 1);
    const depth = pal.depth || 0;
    const pad = 2;
    const c = document.createElement('canvas');
    c.width = gw * cell + pad * 2 + depth;
    c.height = H * cell + pad * 2 + depth;
    const g = c.getContext('2d');
    const on = [];
    let cx = 0;
    for (const ch of str) {
      const gi = index[glyph(ch)];
      const gl = G[glyph(ch)];
      for (let y = 0; y < H; y++) for (let x = 0; x < gi.w; x++) if (gl[y][x] === '#') on.push([cx + x, y]);
      cx += gi.w + 1;
    }
    const set = new Set(on.map(([x, y]) => x + ',' + y));
    const has = (x, y) => set.has(x + ',' + y);
    const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    // extrusion (drop depth) + outline
    for (let d = depth; d >= 0; d--) {
      for (const [x, y] of on) px(pad + x * cell - 1 + d, pad + y * cell - 1 + d, cell + 2, cell + 2, pal.outline);
    }
    if (depth) for (let d = depth; d >= 1; d--) for (const [x, y] of on) px(pad + x * cell + d, pad + y * cell + d, cell, cell, pal.deep || pal.dark);
    for (const [x, y] of on) {
      const X = pad + x * cell, Y = pad + y * cell;
      px(X, Y, cell, cell, pal.fill);
      if (!has(x, y - 1)) px(X, Y, cell, 1, pal.light);
      if (!has(x - 1, y)) px(X, Y, 1, cell, pal.light);
      if (!has(x, y + 1)) px(X, Y + cell - 1, cell, 1, pal.dark);
      if (!has(x + 1, y)) px(X + cell - 1, Y, 1, cell, pal.dark);
    }
    logoCache.set(key, c);
    return c;
  }

  window.PixelFont = { H, draw, measure, wrap, logo, LINE: 10 };
})();
