/* =========================================================
   game.js — fixed-step loop, input (keyboard, gamepad, touch),
   player physics and feel, collisions, effects (particles,
   hit-stop, trauma shake, scarf rope), camera, run/score flow
   and the render pipeline. Menus and HUD live in ui.js.
   Depends on: font.js, art.js, audio.js, levels.js,
               firebase.js (Leaderboard), ui.js
   ========================================================= */
(function () {
  'use strict';

  const L = window.Levels;
  const A = window.Art;
  const Sound = window.Sound || { play() {}, music() {}, stopMusic() {}, unlock() {}, duckMusic() {}, suspend() {}, resume() {}, setMusicOn() {}, setSfxOn() {}, musicOn: () => false, sfxOn: () => false };
  const Board = window.Leaderboard;
  if (!L || !A || !window.UI) { document.body.textContent = 'Failed to load the game files.'; return; }

  const { TILE, ROWS, T, SOLID } = L;
  const VIEW_W = 384;
  const VIEW_H = 224;
  const STEP_MS = 1000 / 60;

  // ---------------------------------------------------------
  // Feel. Units: pixels and pixels/frame at 60 fps.
  // Rising while holding jump uses light gravity, a band around the apex
  // floats, and falling is heavier, so jumps feel snappy but readable.
  // A held walking jump rises ~4.8 tiles and spans ~6.5 tiles.
  // ---------------------------------------------------------
  const PHYS = {
    gravityUp: 0.36, gravityDown: 0.52, gravityApex: 0.2, apexBand: 1.1, maxFall: 7.5,
    accel: 0.2, airAccel: 0.15, friction: 0.28, airDrag: 0.05, turnBoost: 2.4,
    walk: 2.4, run: 3.3,
    jumpV: -7.4, jumpCut: -2.4,
    coyote: 7, buffer: 8,
    stomp: -5, stompHeld: -7.8,
    cornerNudge: 4, ledgeAssist: 4,
  };
  const START_LIVES = 3;
  const MAX_HP = 3;
  const COINS_PER_LIFE = 50;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  // ---------- Utilities ----------
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const fmtTime = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const levelScore = (coins, secs) => coins * 500 + Math.max(0, 10000 - secs * 50);
  const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full / blocked */ } },
  };

  function loadProgress() {
    const p = store.get('spd.progress', null);
    const out = { unlocked: 1, best: {} };
    if (p && typeof p === 'object') {
      out.unlocked = clamp(parseInt(p.unlocked, 10) || 1, 1, L.LEVELS.length);
      if (p.best && typeof p.best === 'object') out.best = p.best;
    }
    return out;
  }
  const progress = loadProgress();
  const settings = Object.assign({ crt: false, scale: 'sharp', shake: !reducedMotion }, store.get('spd.settings', {}));
  const saveSettings = () => store.set('spd.settings', settings);

  // =========================================================
  // EFFECTS — particles, rings, floating text
  // =========================================================
  let frozen = false; // debug: SPD.freeze(true) stops the clock but keeps drawing
  const particles = [];
  const MAX_PARTICLES = 600;
  function addP(p) { if (particles.length < MAX_PARTICLES) particles.push(p); }
  const rnd = (a, b) => a + Math.random() * (b - a);

  function fx(type, x, y, o) {
    o = o || {};
    const n = o.n || 6;
    const th = G.theme || {};
    switch (type) {
      case 'dust':
        for (let i = 0; i < n; i++) addP({ k: 'puff', x: x + rnd(-3, 3), y: y - rnd(0, 2), vx: (o.dir || rnd(-1, 1)) * rnd(0.2, 0.9), vy: rnd(-0.6, -0.1), g: -0.01, life: rnd(14, 22) | 0, max: 22, r: rnd(1, 2.5), c: o.color || th.particle || '#ffffff' });
        break;
      case 'puff':
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; addP({ k: 'puff', x, y, vx: Math.cos(a) * 1.3, vy: Math.sin(a) * 0.8 - 0.3, g: 0, life: 18, max: 18, r: 2, c: o.color || '#ffffff' }); }
        break;
      case 'impact':
        for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; addP({ k: 'puff', x: x + s * rnd(0, 8), y: y - 2, vx: s * rnd(0.8, 3), vy: rnd(-1.2, -0.2), g: 0.03, life: rnd(18, 28) | 0, max: 28, r: rnd(1.5, 3), c: o.color || th.particle || '#ffffff' }); }
        addP({ k: 'ring', x, y: y - 4, life: 14, max: 14, r: 2, grow: 1.6, c: o.color || '#ffffff' });
        break;
      case 'sparks': {
        const cols = o.colors || ['#ffffff'];
        const sp = o.speed || 2;
        for (let i = 0; i < n; i++) {
          const a = o.up ? -Math.PI / 2 + rnd(-1, 1) : rnd(0, Math.PI * 2);
          const v = sp * rnd(0.35, 1);
          addP({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g != null ? o.g : 0.08, life: rnd(16, 30) | 0, max: 30, c: cols[(Math.random() * cols.length) | 0] });
        }
        break;
      }
      case 'debris': {
        const cols = o.colors || ['#888888'];
        const sp = o.speed || 2.4;
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + rnd(-1.3, 1.3);
          const v = sp * rnd(0.5, 1);
          addP({ k: 'chunk', x: x + rnd(-4, 4), y: y + rnd(-4, 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.26, life: rnd(30, 50) | 0, max: 50, s: Math.random() < 0.4 ? 3 : 2, c: cols[(Math.random() * cols.length) | 0] });
        }
        break;
      }
      case 'shards': // brick breaking: four tumbling quarters
        for (let i = 0; i < 4; i++) addP({ k: 'shard', x: x - 4 + (i % 2) * 8, y: y - 4 + (i >> 1) * 8, vx: (i % 2 ? 1.3 : -1.3), vy: (i >> 1) ? -3 : -4.6, g: 0.3, life: 60, max: 60, s: 6, rot: 0, vr: (i % 2 ? 0.3 : -0.3), c: o.color, c2: o.color2, c3: o.color3 });
        break;
      case 'ember':
        for (let i = 0; i < n; i++) addP({ k: 'spark', x: x + rnd(-2, 2), y, vx: rnd(-0.3, 0.3), vy: rnd(-1.2, -0.4), g: -0.005, life: rnd(30, 60) | 0, max: 60, c: Math.random() < 0.5 ? '#ffc23a' : '#ff6a1a', flicker: true });
        break;
      case 'smoke':
        for (let i = 0; i < n; i++) addP({ k: 'puff', x, y, vx: rnd(-0.2, 0.2), vy: rnd(-0.8, -0.4), g: -0.004, life: 40, max: 40, r: 1.5, grow: 0.05, c: '#6a6472' });
        break;
      case 'splash': {
        const cols = o.colors || ['#ffffff'];
        for (let i = 0; i < n; i++) addP({ k: 'spark', x, y, vx: rnd(-1.3, 1.3), vy: rnd(-2.8, -1), g: 0.18, life: rnd(16, 26) | 0, max: 26, c: cols[(Math.random() * cols.length) | 0] });
        break;
      }
      case 'ring':
        addP({ k: 'ring', x, y, life: 16, max: 16, r: 2, grow: 1.4, c: o.color || '#ffffff' });
        break;
      case 'text':
        addP({ k: 'text', x, y, vx: 0, vy: -0.6, g: 0.012, life: 50, max: 50, text: o.text, c: o.color || '#ffffff' });
        break;
      case 'pixels': { // the courier bursting into pixels
        const cols = o.colors;
        for (let i = 0; i < n; i++) {
          const a = rnd(0, Math.PI * 2), v = rnd(0.6, 3);
          addP({ k: 'chunk', x: x + rnd(-5, 5), y: y + rnd(-6, 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, g: 0.06, drag: 0.96, life: rnd(40, 70) | 0, max: 70, s: 2, c: cols[(Math.random() * cols.length) | 0] });
        }
        break;
      }
      default: break;
    }
  }

  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if (p.k === 'ring') { p.r += p.grow; }
      else {
        p.vy += p.g || 0;
        if (p.drag) { p.vx *= p.drag; p.vy *= p.drag; }
        p.x += p.vx; p.y += p.vy;
        if (p.k === 'puff' && p.grow) p.r += p.grow;
        if (p.k === 'shard') p.rot += p.vr;
      }
      if (--p.life <= 0) particles.splice(i, 1);
    }
  }

  // Pixel discs for puffs (radius 1..3)
  const DISC = {
    1: [[0, -1, 1], [-1, 0, 3], [0, 1, 1]],
    2: [[-1, -2, 3], [-2, -1, 5], [-2, 0, 5], [-2, 1, 5], [-1, 2, 3]],
    3: [[-1, -3, 3], [-2, -2, 5], [-3, -1, 7], [-3, 0, 7], [-3, 1, 7], [-2, 2, 5], [-1, 3, 3]],
  };
  function pixelCircle(cx, cy, r, c) {
    // midpoint circle outline
    let x = r, y = 0, err = 1 - r;
    ctx.fillStyle = c;
    while (x >= y) {
      const pts = [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]];
      for (const [px, py] of pts) ctx.fillRect(cx + px, cy + py, 1, 1);
      y++;
      if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
    }
  }
  function drawParticles(camX, camY) {
    for (const p of particles) {
      const sx = Math.round(p.x - camX), sy = Math.round(p.y - camY);
      const k = p.life / p.max;
      if (p.k === 'puff') {
        const r = Math.max(1, Math.min(3, Math.round(p.r * (0.6 + 0.6 * k))));
        if (k < 0.3 && (p.life & 1)) continue;
        ctx.fillStyle = p.c;
        for (const [dx, dy, w] of DISC[r]) ctx.fillRect(sx + dx, sy + dy, w, 1);
      } else if (p.k === 'spark') {
        if (p.flicker && (p.life >> 2) & 1 && k < 0.5) continue;
        ctx.fillStyle = p.c;
        if (k > 0.75 && !p.flicker) { ctx.fillRect(sx - 1, sy, 3, 1); ctx.fillRect(sx, sy - 1, 1, 3); }
        else ctx.fillRect(sx, sy, 1, 1);
      } else if (p.k === 'chunk') {
        if (k < 0.25 && (p.life & 1)) continue;
        ctx.fillStyle = p.c;
        ctx.fillRect(sx, sy, p.s, p.s);
      } else if (p.k === 'shard') {
        const flipX = Math.cos(p.rot) < 0, flipY = Math.sin(p.rot) < 0;
        const s = p.s;
        ctx.fillStyle = (G.theme && G.theme.outline) || '#000';
        ctx.fillRect(sx - 1, sy - 1, s + 2, s + 2);
        ctx.fillStyle = p.c; ctx.fillRect(sx, sy, s, s);
        ctx.fillStyle = p.c2; ctx.fillRect(flipX ? sx + s - 2 : sx, flipY ? sy + s - 1 : sy, 2, 1);
        ctx.fillStyle = p.c3; ctx.fillRect(flipX ? sx : sx + s - 1, sy + 1, 1, s - 1);
      } else if (p.k === 'ring') {
        if (k < 0.35 && (p.life & 1)) continue;
        pixelCircle(Math.round(p.x - camX), Math.round(p.y - camY), Math.round(p.r), p.c);
      } else if (p.k === 'text') {
        if (k < 0.3 && (p.life & 1)) continue;
        window.PixelFont.draw(ctx, p.text, sx, sy, { color: p.c, outline: '#1b1322', align: 'center' });
      }
    }
  }

  // ---------- trauma shake + hit-stop ----------
  const shake = { trauma: 0, x: 0, y: 0 };
  function addTrauma(t) { shake.trauma = Math.min(1, shake.trauma + t); }
  function updateShake() {
    shake.trauma = Math.max(0, shake.trauma - 0.03);
    if (!settings.shake || shake.trauma <= 0) { shake.x = shake.y = 0; return; }
    const m = shake.trauma * shake.trauma * 7;
    const t = G.frame;
    shake.x = Math.round(m * (Math.sin(t * 1.93) * 0.6 + Math.sin(t * 3.71 + 1.3) * 0.4));
    shake.y = Math.round(m * (Math.sin(t * 2.37 + 0.5) * 0.6 + Math.sin(t * 4.13) * 0.4));
  }

  // =========================================================
  // INPUT — keyboard, gamepad, touch
  // =========================================================
  const input = { left: false, right: false, down: false, jump: false, run: false, analogRun: false };
  const keyState = {};
  const touchState = { left: false, right: false, down: false, jump: false, run: false, runAuto: false };
  let jumpPressedEdge = false;
  let lastDevice = 'keyboard';
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyZ: 'jump', KeyK: 'jump',
    ArrowDown: 'down', KeyS: 'down',
    ShiftLeft: 'run', ShiftRight: 'run', KeyX: 'run', KeyJ: 'run',
  };
  const pad = { prev: {}, connected: false };

  function readPad() {
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) if (p && p.connected) return p;
    } catch (e) { /* ignore */ }
    return null;
  }

  function syncInput() {
    const gp = readPad();
    const ax = gp ? gp.axes[0] || 0 : 0;
    const ay = gp ? gp.axes[1] || 0 : 0;
    const pb = (i) => !!(gp && gp.buttons[i] && gp.buttons[i].pressed);
    const prevJump = input.jump;
    input.left = !!keyState.left || touchState.left || ax < -0.35 || pb(14);
    input.right = !!keyState.right || touchState.right || ax > 0.35 || pb(15);
    input.down = !!keyState.down || touchState.down || ay > 0.55 || pb(13);
    input.jump = !!keyState.jump || touchState.jump || pb(0) || pb(3);
    input.run = !!keyState.run || touchState.run || touchState.runAuto || pb(2) || pb(1) || pb(7) || Math.abs(ax) > 0.88;
    if (input.jump && !prevJump) jumpPressedEdge = true;

    // Gamepad edges drive the menus and pause.
    if (gp) {
      const now = {
        up: ay < -0.5 || pb(12), down: ay > 0.5 || pb(13), left: ax < -0.5 || pb(14), right: ax > 0.5 || pb(15),
        ok: pb(0), back: pb(1), start: pb(9),
      };
      const any = Object.values(now).some(Boolean);
      if (any) lastDevice = 'gamepad';
      for (const k in now) {
        if (now[k] && !pad.prev[k]) {
          if (k === 'start') {
            if (G.state === 'play' || G.state === 'pause') togglePause();
            else if (ui.isOpen()) ui.nav('ok');
          } else if (ui.isOpen() && G.state !== 'play') ui.nav(k);
        }
      }
      pad.prev = now;
    }
  }

  window.addEventListener('keydown', (ev) => {
    Sound.unlock();
    lastDevice = 'keyboard';
    const typing = ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA');
    if (typing) return; // ui.js handles the name field
    const action = KEYMAP[ev.code];
    if (action) {
      keyState[action] = true;
      if (G.state === 'play' || G.state === 'intro' || G.state === 'dying') ev.preventDefault();
    }
    if (ev.code === 'KeyM' && !ev.repeat) { ui.toggleMute(); return; }
    if ((ev.code === 'KeyP' || ev.code === 'Escape') && !ev.repeat && (G.state === 'play' || G.state === 'pause')) {
      ev.preventDefault();
      if (G.state === 'pause' && ui.current !== 'pause') { ui.key(ev); return; }
      togglePause();
      return;
    }
    if (G.state !== 'play' && ui.isOpen() && ui.key(ev)) ev.preventDefault();
  });
  window.addEventListener('keyup', (ev) => {
    const action = KEYMAP[ev.code];
    if (action) keyState[action] = false;
  });
  window.addEventListener('blur', () => { for (const k in keyState) keyState[k] = false; });

  // ---------- canvas pointer → menus ----------
  function canvasPoint(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * VIEW_W, y: ((ev.clientY - r.top) / r.height) * VIEW_H };
  }
  canvas.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse') { const p = canvasPoint(ev); ui.pointer('move', p.x, p.y); } });
  canvas.addEventListener('pointerdown', (ev) => {
    Sound.unlock();
    lastDevice = ev.pointerType === 'touch' ? 'touch' : 'keyboard';
    const p = canvasPoint(ev);
    if (ui.isOpen() && G.state !== 'play') ui.pointer('down', p.x, p.y);
  });
  canvas.addEventListener('wheel', (ev) => { if (ui.isOpen()) { ui.wheel(ev.deltaY); ev.preventDefault(); } }, { passive: false });

  // ---------- touch controls: drag stick on the left, A/B on the right ----------
  function setupTouch() {
    const isTouch = 'ontouchstart' in window || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (isTouch) { document.body.classList.add('touch'); lastDevice = 'touch'; }
    const zone = $('touch-controls');
    if (!zone) return;
    const stick = $('touch-stick'), knob = $('touch-knob');
    const btns = Array.from(zone.querySelectorAll('[data-key]'));
    const ptrs = new Map();
    const recompute = () => {
      touchState.left = touchState.right = touchState.down = touchState.runAuto = false;
      touchState.jump = touchState.run = false;
      btns.forEach((b) => b.classList.remove('pressed'));
      for (const p of ptrs.values()) {
        if (p.kind === 'stick') {
          const dx = p.x - p.ox, dy = p.y - p.oy;
          if (dx < -10) touchState.left = true;
          if (dx > 10) touchState.right = true;
          if (dy > 22 && Math.abs(dy) > Math.abs(dx) * 0.8) touchState.down = true;
          if (Math.abs(dx) > 46) touchState.runAuto = true;
          const m = Math.min(1, Math.hypot(dx, dy) / 46);
          const a = Math.atan2(dy, dx);
          if (knob) knob.style.transform = 'translate(' + Math.round(Math.cos(a) * m * 34) + 'px,' + Math.round(Math.sin(a) * m * 34) + 'px)';
        } else if (p.btn) {
          touchState[p.btn] = true;
          const el = btns.find((b) => b.dataset.key === p.btn);
          if (el) el.classList.add('pressed');
        }
      }
      if (![...ptrs.values()].some((p) => p.kind === 'stick') && knob) knob.style.transform = '';
    };
    const btnAt = (x, y) => {
      let best = null, bestD = 1e9;
      for (const b of btns) {
        const r = b.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const d = Math.hypot(x - cx, y - cy);
        if (d < r.width * 0.95 && d < bestD) { best = b.dataset.key; bestD = d; }
      }
      return best;
    };
    zone.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      Sound.unlock();
      lastDevice = 'touch';
      const pauseBtn = ev.target.closest('[data-touch="pause"]');
      if (pauseBtn) { if (G.state === 'play' || G.state === 'pause') togglePause(); return; }
      try { zone.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      const leftSide = ev.clientX < window.innerWidth * 0.45;
      if (leftSide) {
        ptrs.set(ev.pointerId, { kind: 'stick', ox: ev.clientX, oy: ev.clientY, x: ev.clientX, y: ev.clientY });
        if (stick) { const r = stick.getBoundingClientRect(); stick.style.left = (ev.clientX - r.width / 2) + 'px'; stick.style.top = (ev.clientY - r.height / 2) + 'px'; stick.classList.add('active'); }
      } else {
        ptrs.set(ev.pointerId, { kind: 'btn', btn: btnAt(ev.clientX, ev.clientY), x: ev.clientX, y: ev.clientY });
      }
      recompute();
    });
    zone.addEventListener('pointermove', (ev) => {
      const p = ptrs.get(ev.pointerId);
      if (!p) return;
      p.x = ev.clientX; p.y = ev.clientY;
      if (p.kind === 'btn') p.btn = btnAt(ev.clientX, ev.clientY) || p.btn;
      recompute();
    });
    const up = (ev) => {
      const p = ptrs.get(ev.pointerId);
      if (!p) return;
      ptrs.delete(ev.pointerId);
      if (p.kind === 'stick' && stick) { stick.classList.remove('active'); stick.style.left = ''; stick.style.top = ''; }
      recompute();
    };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
    zone.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  // =========================================================
  // WORLD / COLLISION HELPERS
  // =========================================================
  function tileAt(tx, ty) {
    if (ty < 0 || ty >= ROWS || tx < 0 || tx >= G.cols) return T.EMPTY;
    return G.grid[ty][tx];
  }
  function isSolid(tx, ty) {
    if (tx < 0 || tx >= G.cols) return true; // level edges are walls
    if (ty < 0 || ty >= ROWS) return false;
    return SOLID.has(G.grid[ty][tx]);
  }
  function setTile(tx, ty, t) {
    if (tx >= 0 && tx < G.cols && ty >= 0 && ty < ROWS) G.grid[ty][tx] = t;
  }
  const solidPx = (px, py) => isSolid(Math.floor(px / TILE), Math.floor(py / TILE));

  function moveX(e, dx) {
    if (!dx) return false;
    e.x += dx;
    const top = Math.floor(e.y / TILE), bot = Math.floor((e.y + e.h - 0.01) / TILE);
    if (dx > 0) {
      const tx = Math.floor((e.x + e.w - 0.01) / TILE);
      for (let ty = top; ty <= bot; ty++) if (isSolid(tx, ty)) { e.x = tx * TILE - e.w; return true; }
    } else {
      const tx = Math.floor(e.x / TILE);
      for (let ty = top; ty <= bot; ty++) if (isSolid(tx, ty)) { e.x = (tx + 1) * TILE; return true; }
    }
    return false;
  }

  // Returns 1 on landing, -1 on ceiling hit, 0 otherwise.
  function moveY(e, dy) {
    if (!dy) return 0;
    const prevBottom = e.y + e.h;
    e.y += dy;
    const left = Math.floor(e.x / TILE), right = Math.floor((e.x + e.w - 0.01) / TILE);
    if (dy > 0) {
      const ty = Math.floor((e.y + e.h - 0.01) / TILE);
      for (let tx = left; tx <= right; tx++) {
        if (isSolid(tx, ty) || (tileAt(tx, ty) === T.SEMI && prevBottom <= ty * TILE + 0.01)) {
          e.y = ty * TILE - e.h;
          return 1;
        }
      }
    } else {
      const ty = Math.floor(e.y / TILE);
      for (let tx = left; tx <= right; tx++) {
        if (isSolid(tx, ty)) { e.y = (ty + 1) * TILE; return -1; }
      }
    }
    return 0;
  }

  function boxHitsSolid(b) {
    const x0 = Math.floor(b.x / TILE), x1 = Math.floor((b.x + b.w - 0.01) / TILE);
    const y0 = Math.floor(b.y / TILE), y1 = Math.floor((b.y + b.h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isSolid(tx, ty)) return true;
    return false;
  }

  // Player-only movement with assists:
  //  • ledge assist: clipping a ledge by a few pixels while airborne pops you up onto it
  //  • corner correction: grazing a ceiling corner slides you around it instead of bonking
  function playerMoveX(P, dx) {
    if (!dx) return false;
    if (!P.onGround && P.vy > -1.5) {
      const ahead = { x: P.x + dx, y: P.y, w: P.w, h: P.h };
      if (boxHitsSolid(ahead)) {
        for (let k = 1; k <= PHYS.ledgeAssist; k++) {
          if (!boxHitsSolid({ x: P.x + dx, y: P.y - k, w: P.w, h: P.h }) && !boxHitsSolid({ x: P.x, y: P.y - k, w: P.w, h: P.h })) {
            P.y -= k; if (P.vy > 0) P.vy = 0;
            break;
          }
        }
      }
    }
    return moveX(P, dx);
  }
  function playerMoveY(P, dy) {
    if (dy < 0 && boxHitsSolid({ x: P.x, y: P.y + dy, w: P.w, h: P.h })) {
      for (let n = 1; n <= PHYS.cornerNudge; n++) {
        for (const s of [-1, 1]) {
          if (!boxHitsSolid({ x: P.x + s * n, y: P.y + dy, w: P.w, h: P.h }) && !boxHitsSolid({ x: P.x + s * n, y: P.y, w: P.w, h: P.h })) {
            P.x += s * n;
            return moveY(P, dy);
          }
        }
      }
    }
    return moveY(P, dy);
  }

  // =========================================================
  // GAME STATE
  // =========================================================
  const G = {
    state: 'boot', frame: 0, stateT: 0,
    levelIndex: 0, def: null, theme: null, themeKey: '', tileset: null,
    grid: null, baseGrid: null, cols: 0, spawns: [], start: { x: 2, y: 11 }, decor: [],
    entities: [], player: null,
    cam: { x: 0, y: 0 }, look: 0, camMin: 0,
    bumps: new Map(), crumbles: new Map(),
    time: 0, coins: 0, combo: 0,
    checkpoint: null, bossActive: false, arena: null, boss: null,
    message: null, hitstop: 0,
    run: null, result: null, attract: false, introLen: 110,
    fade: null, hudPulse: 0,
  };

  // World API handed to entity behaviours (see levels.js)
  const W = {
    get P() { return G.player; },
    get frame() { return G.frame; },
    get theme() { return G.theme; },
    get cam() { return G.cam; },
    get widthPx() { return G.cols * TILE; },
    get heightPx() { return ROWS * TILE; },
    get checkpoint() { return G.checkpoint; },
    get bossActive() { return G.bossActive; },
    get arena() { return G.arena || { x0: 0, x1: G.cols * TILE }; },
    viewW: VIEW_W,
    viewH: VIEW_H,
    tile: tileAt,
    setTile,
    solid: isSolid,
    solidPx,
    inView(e, m) { const mm = m || 0; return e.x + e.w > G.cam.x - mm && e.x < G.cam.x + VIEW_W + mm; },
    move(e) {
      e.vy = Math.min((e.vy || 0) + (e.gravity != null ? e.gravity : 0.35), 6);
      e.hitWall = moveX(e, e.vx || 0);
      const r = moveY(e, e.vy);
      e.onGround = r === 1;
      if (r !== 0) e.vy = 0;
    },
    groundAhead(e) {
      const fx = e.vx > 0 ? e.x + e.w + 1 : e.x - 1;
      const tx = Math.floor(fx / TILE), ty = Math.floor((e.y + e.h + 2) / TILE);
      return isSolid(tx, ty) || tileAt(tx, ty) === T.SEMI;
    },
    spawn(type, x, y, props) { return spawnEntity(type, x, y, props); },
    fx,
    sfx(name, arg) { Sound.play(name, arg); },
    shake(trauma) { addTrauma(trauma || 0.2); },
    hitstop(n) { G.hitstop = Math.max(G.hitstop, n | 0); },
    message(text) { G.message = { text, t: 150 }; },
    sprite: (name, frame, x, y, o) => A.sprite(ctx, name, frame, x, y, o),
    hurtPlayer: (src) => hurtPlayer(src),
    killPlayer: (reason) => killPlayer(reason),
    bouncePlayer: (vy) => bouncePlayer(vy),
    setCheckpoint(e) { G.checkpoint = { tx: e.tx, x: e.x, y: e.y + e.h }; },
    completeLevel: (goal) => completeLevel(goal),
    startBoss: (door) => startBoss(door),
    bossDefeated: (boss) => bossDefeated(boss),
    setBossBar: (hp, max, phase) => { G.bossBar = { hp, max, phase }; },
    clearHazards() {
      for (const e of G.entities) {
        if (e.type === 'fireball' || e.type === 'shockwave' || e.type === 'barrel') {
          e.remove = true;
          fx('puff', e.x + e.w / 2, e.y + e.h / 2, { color: '#d0b0ff', n: 6 });
        }
      }
    },
  };

  // ---------- Entities ----------
  function createEntity(spawn) {
    const B = L.BEHAVIORS[spawn.type];
    if (!B) { console.warn('[game] unknown entity type:', spawn.type); return null; }
    const e = Object.assign({ x: spawn.tx * TILE, y: (spawn.ty + 1) * TILE, vx: 0, vy: 0, w: 16, h: 16 }, spawn);
    e.B = B;
    if (B.init) B.init(e, W);
    if (!e.customPos) {
      e.x = spawn.tx * TILE + (TILE - e.w) / 2;
      e.y = (spawn.ty + 1) * TILE - e.h;
    }
    return e;
  }

  function spawnEntity(type, x, y, props) {
    const B = L.BEHAVIORS[type];
    if (!B) return null;
    const e = Object.assign({ type, vx: 0, vy: 0, w: 16, h: 16, tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) }, props || {});
    e.B = B;
    if (B.init) B.init(e, W);
    e.x = x;
    e.y = y;
    G.entities.push(e);
    return e;
  }

  function buildEntities() {
    G.entities = G.spawns.map(createEntity).filter(Boolean);
  }

  function updateEntities() {
    for (const e of G.entities) {
      if (e.remove || !e.B.update) continue;
      try { e.B.update(e, W); } catch (err) { console.error('[game] entity update failed:', e.type, err); e.remove = true; }
    }
  }

  function interact() {
    const P = G.player;
    if (P.dead) return;
    for (const e of G.entities) {
      if (e.remove) continue;
      const B = e.B;
      if (B.collide) { B.collide(e, W, P); if (P.dead) return; continue; }
      if (e.dead || (!e.harmful && !e.stompable && !B.onTouch)) continue;
      if (!overlap(P, e)) continue;
      if (B.onTouch) { B.onTouch(e, W, P); continue; }
      const falling = P.lastVy > 0 && P.prevBottom <= e.y + 6;
      if (e.stompable && falling) {
        G.combo++;
        if (B.onStomp) B.onStomp(e, W); else e.remove = true;
        if (G.combo >= 2) Sound.play('stompCombo', G.combo);
        G.hitstop = Math.max(G.hitstop, 3);
        addTrauma(0.15);
        bouncePlayer();
        if (G.combo >= 2) fx('text', e.x + e.w / 2, e.y - 4, { text: '×' + G.combo, color: '#ffe98a' });
      } else if (e.harmful) {
        hurtPlayer(e);
        if (P.dead) return;
      }
    }
  }

  function cleanupEntities() {
    if (G.entities.some((e) => e.remove)) G.entities = G.entities.filter((e) => !e.remove);
  }

  // =========================================================
  // PLAYER
  // =========================================================
  function makePlayer(x, y) {
    return {
      x, y, w: 12, h: 15, vx: 0, vy: 0, face: 1,
      onGround: false, coyote: 0, buffer: 0, jumping: false, crouch: false,
      hp: MAX_HP, invuln: 0, dead: false, deadT: 0, windX: 0, ride: null,
      dist: 0, prevBottom: y + 15, lastVy: 0, hidden: false,
      landT: 0, hurtT: 0, skidding: false, idleT: 0, anim: 'idle', airT: 0,
    };
  }

  function updatePlayer() {
    const P = G.player;
    if (P.invuln > 0) P.invuln--;
    if (P.hurtT > 0) P.hurtT--;
    if (P.landT > 0) P.landT--;
    if (P.dead) { updateDeath(P); return; }

    if (P.ride) {
      moveX(P, P.ride.dx);
      P.y = P.ride.y - P.h;
    }

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    // Crouch (only from the ground; stand back up when there is head room)
    if (input.down && P.onGround && !P.crouch) {
      P.crouch = true; P.y += 5; P.h = 10;
    } else if (!input.down && P.crouch) {
      if (!boxHitsSolid({ x: P.x, y: P.y - 5, w: P.w, h: 15 })) { P.crouch = false; P.y -= 5; P.h = 15; }
    }

    const max = input.run ? PHYS.run : PHYS.walk;
    const moveDir = P.crouch && P.onGround ? 0 : dir;
    const wasSkidding = P.skidding;
    P.skidding = false;
    if (moveDir) {
      let a = P.onGround ? PHYS.accel : PHYS.airAccel;
      if (Math.sign(P.vx) === -moveDir) {
        a *= PHYS.turnBoost;
        if (P.onGround && Math.abs(P.vx) > 1.1) {
          P.skidding = true;
          if (!wasSkidding && Math.abs(P.vx) > 1.8) Sound.play('skid');
          if (G.frame % 3 === 0) fx('dust', P.x + P.w / 2 + Math.sign(P.vx) * 5, P.y + P.h, { n: 1, dir: -Math.sign(P.vx) });
        }
      }
      if (Math.sign(P.vx) === moveDir && Math.abs(P.vx) > max) {
        // over the cap (e.g. run released mid-sprint): ease down instead of snapping
        P.vx = moveDir * Math.max(max, Math.abs(P.vx) - 0.06);
      } else {
        P.vx += moveDir * a;
        if (Math.sign(P.vx) === moveDir && Math.abs(P.vx) > max) P.vx = moveDir * max;
      }
      if (!P.skidding) P.face = moveDir;
    } else {
      const f = P.onGround ? (P.crouch ? 0.1 : PHYS.friction) : PHYS.airDrag;
      P.vx = Math.abs(P.vx) <= f ? 0 : P.vx - Math.sign(P.vx) * f;
    }

    // Jumping: buffered presses + coyote time + variable height
    if (jumpPressedEdge) P.buffer = PHYS.buffer;
    if (P.onGround) P.coyote = PHYS.coyote; else if (P.coyote > 0) P.coyote--;
    if (P.buffer > 0) {
      P.buffer--;
      if (P.coyote > 0) {
        P.vy = PHYS.jumpV - Math.min(0.5, Math.abs(P.vx) * 0.12);
        if (P.ride && P.ride.dy < 0) P.vy += P.ride.dy; // launch off rising platforms
        P.onGround = false; P.coyote = 0; P.buffer = 0; P.jumping = true; P.ride = null;
        if (P.crouch) { P.crouch = false; P.y -= 5; P.h = 15; }
        Sound.play('jump');
        fx('dust', P.x + P.w / 2, P.y + P.h, { n: 3 });
      }
    }
    if (!input.jump && P.jumping && P.vy < PHYS.jumpCut) P.vy = PHYS.jumpCut;
    let g = PHYS.gravityDown;
    if (P.vy < 0 && P.jumping && input.jump) g = PHYS.gravityUp;
    if (P.jumping && input.jump && Math.abs(P.vy) < PHYS.apexBand) g = PHYS.gravityApex;
    P.vy = Math.min(P.vy + g, PHYS.maxFall);

    // Horizontal movement (+ wind gusts)
    if (playerMoveX(P, P.vx + P.windX)) P.vx = 0;
    P.x = clamp(P.x, G.camMin, G.cols * TILE - P.w);

    // Vertical movement
    const vyBefore = P.vy;
    P.prevBottom = P.y + P.h;
    P.lastVy = P.vy;
    const r = playerMoveY(P, P.vy);
    const wasGround = P.onGround;
    P.onGround = false;
    P.ride = null;
    if (r === 1) {
      P.onGround = true; P.jumping = false; P.vy = 0;
      if (!wasGround) onLand(P, vyBefore);
    } else if (r === -1) {
      P.vy = 0.5;
      bumpCeiling(P);
    }

    // Moving platforms (one-way, rideable)
    for (const e of G.entities) if (e.platform) e.ridden = false;
    if (r !== 1 && P.vy >= 0) {
      for (const e of G.entities) {
        if (!e.platform) continue;
        if (P.x + P.w > e.x + 1 && P.x < e.x + e.w - 1 && P.prevBottom <= e.y + Math.abs(e.dy || 0) + 1 && P.y + P.h >= e.y) {
          P.y = e.y - P.h; P.vy = 0; P.onGround = true; P.jumping = false; P.ride = e; e.ridden = true;
          if (!wasGround) onLand(P, vyBefore);
          break;
        }
      }
    }
    if (!P.onGround) P.airT++; else P.airT = 0;

    if (P.y > ROWS * TILE + 24) { killPlayer('pit'); return; }

    tileInteractions(P);
    if (P.dead) return;

    // Crumbling tiles start shaking once stood on
    if (P.onGround && !P.ride) {
      const ty = Math.floor((P.y + P.h + 1) / TILE);
      const a = Math.floor((P.x + 1) / TILE), b = Math.floor((P.x + P.w - 2) / TILE);
      for (let tx = a; tx <= b; tx++) if (tileAt(tx, ty) === T.CRUMBLE) startCrumble(tx, ty);
    }

    // Run cycle distance + footstep dust/sound on contact frames
    if (P.onGround && Math.abs(P.vx) > 0.1) {
      const before = Math.floor(P.dist / 6);
      P.dist += Math.abs(P.vx);
      const after = Math.floor(P.dist / 6);
      if (after !== before && (after % 3 === 0)) {
        if (Math.abs(P.vx) > 2.6) fx('dust', P.x + P.w / 2 - P.face * 4, P.y + P.h, { n: 1, dir: -P.face });
        Sound.play('step');
      }
    }
    if (P.onGround) G.combo = 0;
    updateScarf(P);
  }

  function onLand(P, vy) {
    if (vy > 3) {
      P.landT = vy > 6 ? 8 : 5;
      fx('dust', P.x + P.w / 2 - 4, P.y + P.h, { n: 2, dir: -1 });
      fx('dust', P.x + P.w / 2 + 4, P.y + P.h, { n: 2, dir: 1 });
      Sound.play('land', vy);
      if (vy > 6.5) addTrauma(0.08);
    }
  }

  function tileInteractions(P) {
    const x0 = Math.floor((P.x + 1) / TILE), x1 = Math.floor((P.x + P.w - 2) / TILE);
    const y0 = Math.floor((P.y + 1) / TILE), y1 = Math.floor((P.y + P.h - 1) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = tileAt(tx, ty);
        if (t === T.COIN) {
          setTile(tx, ty, T.EMPTY);
          collectCoin(tx * TILE + 8, ty * TILE + 8);
        } else if (t === T.LAVA && P.y + P.h > ty * TILE + 5) {
          killPlayer('lava');
          return;
        }
      }
    }
    // Spikes: under the feet or pressed against the sides
    const feet = Math.floor((P.y + P.h + 1) / TILE);
    let spiked = false;
    if (P.onGround) for (let tx = x0; tx <= x1; tx++) if (tileAt(tx, feet) === T.SPIKE) spiked = true;
    const by0 = Math.floor(P.y / TILE), by1 = Math.floor((P.y + P.h - 1) / TILE);
    for (let ty = by0; ty <= by1 && !spiked; ty++) {
      if (tileAt(Math.floor((P.x - 1) / TILE), ty) === T.SPIKE || tileAt(Math.floor((P.x + P.w) / TILE), ty) === T.SPIKE) spiked = true;
    }
    if (spiked) {
      hurtPlayer({ x: P.x + P.w / 2 - P.face * 4, w: 0 });
      if (!P.dead && P.invuln > 0) P.vy = -5.5;
    }
  }

  function bumpCeiling(P) {
    const ty = Math.floor((P.y - 1) / TILE);
    let tx = Math.floor((P.x + P.w / 2) / TILE);
    if (!isSolid(tx, ty)) {
      const l = Math.floor(P.x / TILE), rr = Math.floor((P.x + P.w - 1) / TILE);
      tx = isSolid(l, ty) ? l : rr;
    }
    const t = tileAt(tx, ty);
    const key = tx + ',' + ty;
    const th = G.theme;
    if (t === T.QBLOCK) {
      setTile(tx, ty, T.USED);
      G.bumps.set(key, 12);
      spawnEntity('coinPop', tx * TILE + 3, ty * TILE - 14);
      collectCoin(tx * TILE + 8, ty * TILE - 8, true);
      fx('sparks', tx * TILE + 8, ty * TILE, { colors: ['#ffd04a', '#fff6d0'], n: 6, up: true });
      Sound.play('rune');
    } else if (t === T.BRICK) {
      setTile(tx, ty, T.EMPTY);
      Sound.play('brick');
      fx('shards', tx * TILE + 8, ty * TILE + 8, { color: th.brick, color2: th.brickLight, color3: th.brickDark });
      fx('debris', tx * TILE + 8, ty * TILE + 8, { colors: [th.brickLight, th.mortar], n: 6 });
      G.hitstop = Math.max(G.hitstop, 2);
      addTrauma(0.12);
    } else {
      G.bumps.set(key, 12);
      Sound.play('bump');
      fx('dust', P.x + P.w / 2, P.y, { n: 2 });
    }
    const zone = { x: tx * TILE, y: ty * TILE - 6, w: TILE, h: 6 };
    for (const e of G.entities) if (!e.dead && !e.remove && e.B.onBump && overlap(e, zone)) e.B.onBump(e, W);
    if (tileAt(tx, ty - 1) === T.COIN) {
      setTile(tx, ty - 1, T.EMPTY);
      collectCoin(tx * TILE + 8, (ty - 1) * TILE + 8);
    }
  }

  function startCrumble(tx, ty) {
    const key = tx + ',' + ty;
    if (!G.crumbles.has(key)) { G.crumbles.set(key, { tx, ty, t: 0, state: 'shake' }); Sound.play('creak'); }
  }

  function updateTileFx() {
    for (const [key, t] of G.bumps) { if (t <= 1) G.bumps.delete(key); else G.bumps.set(key, t - 1); }
    for (const [key, c] of G.crumbles) {
      c.t++;
      if (c.state === 'shake' && c.t % 6 === 0) fx('debris', c.tx * TILE + 8, c.ty * TILE + 14, { colors: [G.theme.blockDark || '#555'], n: 1, speed: 0.4 });
      if (c.state === 'shake' && c.t >= 26) {
        setTile(c.tx, c.ty, T.EMPTY);
        c.state = 'gone'; c.t = 0;
        Sound.play('crumble');
        fx('debris', c.tx * TILE + 8, c.ty * TILE + 8, { colors: [G.theme.block, G.theme.blockDark, G.theme.semi], n: 10, speed: 1.5 });
      } else if (c.state === 'gone' && c.t >= 260) {
        if (!overlap(G.player, { x: c.tx * TILE, y: c.ty * TILE, w: TILE, h: TILE })) {
          setTile(c.tx, c.ty, T.CRUMBLE);
          G.crumbles.delete(key);
          fx('puff', c.tx * TILE + 8, c.ty * TILE + 8, { color: G.theme.particle, n: 5 });
        }
      }
    }
  }

  function collectCoin(x, y, fromBlock) {
    G.coins++;
    G.hudPulse = 10;
    Sound.play('coin');
    if (!fromBlock) fx('sparks', x, y, { colors: ['#ffcf3f', '#fff4b8', '#ffffff'], n: 5, g: 0, speed: 1.4 });
    if (G.run) {
      G.run.lifeCoins++;
      if (G.run.lifeCoins >= COINS_PER_LIFE) {
        G.run.lifeCoins -= COINS_PER_LIFE;
        G.run.lives++;
        Sound.play('oneUp');
        fx('text', G.player.x + 6, G.player.y - 8, { text: '+1 LIFE', color: '#a6dc5c' });
      }
    }
  }

  function hurtPlayer(src) {
    const P = G.player;
    if (P.dead || P.invuln > 0 || G.state !== 'play') return;
    P.hp--;
    Sound.play('hurt');
    addTrauma(0.45);
    G.hitstop = Math.max(G.hitstop, 6);
    fx('sparks', P.x + P.w / 2, P.y + P.h / 2, { colors: ['#ff5a4a', '#ffffff'], n: 10 });
    if (P.hp <= 0) { killPlayer('hit'); return; }
    P.invuln = 100;
    P.hurtT = 22;
    P.vy = -4.6; P.onGround = false; P.ride = null; P.jumping = false;
    if (P.crouch) { P.crouch = false; P.y -= 5; P.h = 15; }
    const sx = src && src.x != null ? src.x + (src.w || 0) / 2 : P.x;
    P.vx = (P.x + P.w / 2 < sx ? -1 : 1) * 2.2;
  }

  function killPlayer(reason) {
    const P = G.player;
    if (P.dead || G.state !== 'play') return;
    P.dead = true; P.deadT = 0; P.hp = 0; P.ride = null; P.deathReason = reason;
    P.deathVx = P.vx;
    if (P.crouch) { P.crouch = false; P.y -= 5; P.h = 15; }
    Sound.stopMusic();
    Sound.play('die');
    G.hitstop = reason === 'pit' ? 0 : 16;
    addTrauma(reason === 'pit' ? 0.2 : 0.6);
    if (reason === 'lava') fx('sparks', P.x + P.w / 2, P.y + P.h, { colors: ['#ffd04a', '#ff5a1a', '#a8200a'], n: 24, speed: 3, up: true });
    G.state = 'dying';
    G.stateT = 0;
  }

  function updateDeath(P) {
    P.deadT++;
    if (P.deadT === 1 && P.deathReason !== 'pit') {
      // the courier bursts into pixels; the scarf is left to drift
      fx('pixels', P.x + P.w / 2, P.y + P.h / 2, { colors: ['#f0b443', '#b5702b', '#2b8a7c', '#ffe1c0', '#3a3666'], n: 34 });
      fx('ring', P.x + P.w / 2, P.y + P.h / 2, { color: '#ffffff' });
      P.hidden = true;
      scarf.free = true;
    }
    if (scarf.free) updateScarfFree();
    if (P.deadT === 54) startFade('out', 30);
    if (P.deadT === 86) loseLife();
  }

  function bouncePlayer(vy) {
    const P = G.player;
    if (vy != null) P.vy = input.jump ? Math.min(vy, PHYS.stompHeld) : vy;
    else P.vy = input.jump ? PHYS.stompHeld : PHYS.stomp;
    P.onGround = false; P.coyote = 0; P.ride = null;
    P.jumping = !!input.jump;
  }

  // ---------- the scarf: a short verlet rope tied at the neck ----------
  const SCARF_N = 7, SCARF_SEG = 2.0;
  const scarf = { pts: [], free: false };
  function neckPos(P) {
    const name = P.anim || 'idle';
    const n = A.HERO_NECK[name] || [5, 8];
    const sx = P.x - 2, sy = P.y + P.h - 16;
    const ax = P.face > 0 ? n[0] : 15 - n[0];
    return { x: sx + ax + 0.5, y: sy + n[1] + 0.5 };
  }
  function resetScarf(P) {
    const a = neckPos(P);
    scarf.free = false;
    scarf.pts = [];
    for (let i = 0; i < SCARF_N; i++) scarf.pts.push({ x: a.x - P.face * i * SCARF_SEG, y: a.y + i * 0.5, px: a.x - P.face * i * SCARF_SEG, py: a.y + i * 0.5 });
  }
  function stepRope(wind, grav, speed) {
    const flutter = 0.05 + Math.min(4, speed || 0) * 0.035;
    const pts = scarf.pts;
    for (let i = scarf.free ? 0 : 1; i < pts.length; i++) {
      const p = pts[i];
      const vx = (p.x - p.px) * 0.9, vy = (p.y - p.py) * 0.9;
      p.px = p.x; p.py = p.y;
      const wave = Math.sin(G.frame * 0.42 + i * 1.1) * flutter * i;
      p.x += vx + wind + wave;
      p.y += vy + grav + Math.cos(G.frame * 0.37 + i * 0.8) * flutter * 0.5 * i;
    }
    for (let it = 0; it < 3; it++) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const diff = (d - SCARF_SEG) / d;
        if (i === 1 && !scarf.free) { b.x -= dx * diff; b.y -= dy * diff; }
        else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
      }
    }
    // The scarf rests on the ground instead of sinking into it.
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (solidPx(p.x, p.y)) {
        p.y = Math.floor(p.y / TILE) * TILE - 0.5;
        p.px = p.x - (p.x - p.px) * 0.5;
        p.py = p.y;
      }
    }
  }
  function updateScarf(P) {
    if (!scarf.pts.length) resetScarf(P);
    const a = neckPos(P);
    scarf.pts[0].x = a.x; scarf.pts[0].y = a.y;
    // a light breeze always lifts the tail behind the courier
    stepRope(P.windX * 0.35 - P.face * 0.05, 0.13, Math.hypot(P.vx, P.vy));
  }
  function updateScarfFree() {
    if (!scarf.pts.length) return;
    stepRope(0.05, -0.03, 1);
  }
  function drawScarf(camX, camY) {
    const pts = scarf.pts;
    if (pts.length < 2) return;
    const O = (G.theme && G.theme.outline) || A.OUTLINE;
    const samples = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
      for (let s = 0; s < steps; s++) samples.push({ x: a.x + (b.x - a.x) * (s / steps), y: a.y + (b.y - a.y) * (s / steps), i });
    }
    const thick = (i) => (i < pts.length - 2 ? 2 : 1);
    for (const s of samples) { const t = thick(s.i); ctx.fillStyle = O; ctx.fillRect(Math.round(s.x - camX) - 1, Math.round(s.y - camY) - 1, t + 2, t + 2); }
    for (const s of samples) {
      const t = thick(s.i);
      ctx.fillStyle = (s.i % 3 === 2) ? '#a52a3a' : '#e8443a';
      ctx.fillRect(Math.round(s.x - camX), Math.round(s.y - camY), t, t);
    }
  }

  // =========================================================
  // LEVEL & RUN FLOW
  // =========================================================
  function placePlayer(respawned) {
    let x, y;
    if (G.checkpoint) { x = G.checkpoint.x; y = G.checkpoint.y - 15; }
    else { x = G.start.x * TILE + 2; y = (G.start.y + 1) * TILE - 15; }
    G.player = makePlayer(x, y);
    G.player.onGround = true;
    if (respawned) G.player.invuln = 90;
    G.look = 24;
    resetScarf(G.player);
    updateCamera(true);
  }

  function loadLevel(i) {
    const def = L.LEVELS[i];
    if (!def) throw new Error('Level ' + i + ' does not exist');
    const b = L.makeBuilder(def.cols);
    def.build(b);
    G.levelIndex = i;
    G.def = def;
    G.cols = def.cols;
    G.baseGrid = b.grid;
    G.grid = b.grid.map((r) => r.slice());
    G.spawns = b.spawns;
    G.start = b.start;
    G.themeKey = def.theme;
    G.theme = L.THEMES[def.theme];
    G.tileset = A.buildTileset(def.theme, G.theme);
    const blocked = new Set();
    for (const s of b.spawns) for (let dx = -1; dx <= 2; dx++) blocked.add((s.tx + dx) + ',' + s.ty);
    G.decor = A.decorate(G.grid, G.cols, ROWS, def.theme, (tx, ty) => G.grid[ty][tx] === T.EMPTY && !blocked.has(tx + ',' + ty) && !(tx <= b.start.x + 1 && tx >= b.start.x - 1));
    G.bumps.clear();
    G.crumbles.clear();
    particles.length = 0;
    G.time = 0;
    G.coins = 0;
    G.combo = 0;
    G.checkpoint = null;
    G.bossActive = false;
    G.bossBar = null;
    G.arena = null;
    G.camMin = 0;
    G.message = null;
    G.result = null;
    G.hitstop = 0;
    shake.trauma = 0;
    buildEntities();
    placePlayer(false);
  }

  function beginIntro(respawned) {
    G.state = 'intro';
    G.stateT = 0;
    G.introLen = respawned ? 56 : 120;
    G.introRespawn = !!respawned;
    G.fade = null;
    ui.close();
  }

  function startPlay() {
    G.state = 'play';
    ui.close();
    Sound.music(G.bossActive ? 'boss' : G.def.music);
  }

  function startRun(levelIndex) {
    if (fading()) return;
    Sound.unlock();
    Sound.play('confirm');
    G.attract = false;
    G.run = { lives: START_LIVES, scoreTotal: 0, coinsTotal: 0, timeTotal: 0, startLevel: levelIndex + 1, reached: levelIndex + 1, cleared: false, lifeCoins: 0 };
    Sound.stopMusic();
    startFade('out', 16, () => {
      loadLevel(levelIndex);
      beginIntro(false);
    });
  }

  function loseLife() {
    G.run.lives--;
    if (G.run.lives <= 0) { gameOver(); return; }
    for (const c of G.crumbles.values()) setTile(c.tx, c.ty, T.CRUMBLE);
    G.crumbles.clear();
    if (G.arena) for (let ty = 2; ty <= 11; ty++) setTile(G.arena.door, ty, G.baseGrid[ty][G.arena.door]);
    G.bossActive = false;
    G.bossBar = null;
    G.arena = null;
    G.camMin = 0;
    particles.length = 0;
    buildEntities();
    placePlayer(true);
    beginIntro(true);
  }

  function recordProgress(levelId, score) {
    const best = progress.best[levelId] || 0;
    if (score > best) progress.best[levelId] = score;
    progress.unlocked = clamp(Math.max(progress.unlocked, levelId + 1), 1, L.LEVELS.length);
    store.set('spd.progress', progress);
  }

  function tallyLevel() {
    const secs = Math.floor(G.time);
    const coinPts = G.coins * 500;
    const timePts = Math.max(0, 10000 - secs * 50);
    const score = levelScore(G.coins, secs);
    const prevBest = progress.best[G.def.id] || 0;
    G.result = { coins: G.coins, secs, coinPts, timePts, score, best: score > prevBest };
    G.run.scoreTotal += score;
    G.run.coinsTotal += G.coins;
    G.run.timeTotal += secs;
    G.run.reached = Math.max(G.run.reached, G.def.id);
    recordProgress(G.def.id, score);
  }

  function completeLevel(goal) {
    if (G.state !== 'play') return;
    const P = G.player;
    G.state = 'clear';
    G.stateT = 0;
    G.clearPhase = 'drop';
    G.goal = goal;
    if (P.crouch) { P.crouch = false; P.y -= 5; P.h = 15; }
    P.vx = 0; P.invuln = 0; P.face = 1; P.ride = null; P.windX = 0;
    P.x = Math.min(P.x, goal.x - P.w - 1);
    Sound.stopMusic();
    Sound.play('flag');
    addTrauma(0.2);
    tallyLevel();
  }

  function updateClear() {
    const P = G.player;
    G.stateT++;
    if (G.goal && G.goal.B.update) G.goal.B.update(G.goal, W);
    if (G.clearPhase === 'drop') {
      P.vy = Math.min(P.vy + PHYS.gravityDown, PHYS.maxFall);
      if (moveY(P, P.vy) === 1) { P.vy = 0; P.onGround = true; G.clearPhase = 'cheer'; G.stateT = 0; Sound.play('levelClear'); }
      else P.onGround = false;
    } else if (G.clearPhase === 'cheer') {
      if (G.stateT === 30 || G.stateT === 70) fx('sparks', G.goal.x + 2, G.goal.y + G.goal.h - 100, { colors: ['#ffd46a', '#fff6d0', '#e8443a', '#66f0e8'], n: 24, speed: 2.6, g: 0.04 });
      if (G.stateT > 130) {
        G.clearPhase = 'done';
        G.state = 'tally';
        ui.open('tally', { result: G.result, total: G.run.scoreTotal, def: G.def });
      }
    }
    updateScarf(P);
  }

  function startBoss(door) {
    G.bossActive = true;
    G.arena = { door, x0: (door + 1) * TILE, x1: (G.cols - 1) * TILE };
    for (let ty = 2; ty <= 11; ty++) setTile(door, ty, T.STONE);
    for (let ty = 2; ty <= 11; ty += 3) fx('debris', door * TILE + 8, ty * TILE + 8, { colors: [G.theme.block, G.theme.blockDark], n: 3 });
    G.camMin = door * TILE;
    addTrauma(0.5);
    Sound.play('crumble');
    Sound.music('boss');
    W.message(L.BOSS_NAME + ' WAKES');
  }

  function bossDefeated() {
    G.state = 'victoryAnim';
    G.stateT = 0;
    G.run.cleared = true;
    Sound.stopMusic();
    Sound.play('victory');
    G.bossBar = null;
    tallyLevel();
  }

  function gameOver() {
    G.state = 'gameover';
    const coins = G.run.coinsTotal + G.coins;
    const time = G.run.timeTotal + Math.floor(G.time);
    const score = G.run.scoreTotal + G.coins * 500; // partial credit: no time bonus for an unfinished world
    G.run.reached = Math.max(G.run.reached, G.def.id);
    G.fade = null;
    Sound.stopMusic();
    Sound.play('gameOver');
    const data = { level: G.run.reached, coins, time, score, status: '' };
    ui.open('gameover', data);
    submitRun({ level: G.run.reached, coins, time, score, cleared: false }, data);
  }

  function showVictory() {
    G.state = 'victory';
    const r = G.run;
    const data = { coins: r.coinsTotal, time: r.timeTotal, score: r.scoreTotal, status: '' };
    ui.open('victory', data);
    Sound.music('title');
    submitRun({ level: L.LEVELS.length, coins: r.coinsTotal, time: r.timeTotal, score: r.scoreTotal, cleared: true }, data);
  }

  async function submitRun(entry, data) {
    if (!Board || entry.score <= 0) { data.status = ''; return; }
    data.status = 'SAVING SCORE…';
    try {
      const res = await Board.submitScore(entry);
      data.status = res.remote ? 'POSTED TO THE GLOBAL BOARD'
        : res.reason === 'signed-out' ? 'SAVED ON THIS DEVICE · SIGN IN TO GO GLOBAL'
          : res.reason === 'not-configured' ? 'SAVED ON THIS DEVICE'
            : 'SAVED ON THIS DEVICE · UPLOAD WILL RETRY';
    } catch (err) {
      console.error('[game] score submit failed:', err);
      data.status = 'COULD NOT SAVE THE SCORE';
    }
  }

  function togglePause() {
    if (G.state === 'play') {
      G.state = 'pause';
      Sound.play('pause');
      Sound.duckMusic(true);
      ui.open('pause');
    } else if (G.state === 'pause') {
      G.state = 'play';
      Sound.duckMusic(false);
      ui.close();
    }
  }

  function quitToTitle() {
    if (fading()) return;
    Sound.duckMusic(false);
    G.run = null;
    startFade('out', 14, enterTitle);
  }

  function enterTitle() {
    G.attract = true;
    loadLevel(0);
    G.player.dead = true;
    G.player.hidden = true;
    G.player.x = -4000;
    G.cam.x = 0;
    G.state = 'title';
    ui.open('title');
    startFade('in', 20);
    if (audioStarted) Sound.music('title'); else Sound.stopMusic();
  }

  function updateCamera(snap) {
    const P = G.player;
    if (!P || G.attract) return;
    const maxX = Math.max(G.camMin, G.cols * TILE - VIEW_W);
    // Look-ahead eases towards the way you're heading; it never snaps on a turn.
    const moving = Math.abs(P.vx) > 0.6;
    const lookTarget = moving ? P.face * (24 + Math.min(12, Math.abs(P.vx) * 4)) : P.face * 16;
    G.look += (lookTarget - G.look) * (moving ? 0.035 : 0.02);
    const target = clamp(P.x + P.w / 2 - VIEW_W / 2 + G.look, G.camMin, maxX);
    if (snap) G.cam.x = target;
    else {
      const d = target - G.cam.x;
      G.cam.x += clamp(d * 0.14, -7, 7);
    }
    G.cam.x = clamp(G.cam.x, G.camMin, maxX);
  }

  // ---------- transitions (dithered fades) ----------
  function startFade(dir, dur, cb) {
    G.fade = { dir, t: 0, dur, cb };
  }
  // An 'out' fade ends in 'hold' (solid black) until the next scene clears it.
  function updateFade() {
    const f = G.fade;
    if (!f || f.dir === 'hold') return;
    f.t++;
    if (f.t >= f.dur) {
      const cb = f.cb;
      G.fade = f.dir === 'out' ? { dir: 'hold', t: 0, dur: 1 } : null;
      if (cb) cb();
    }
  }
  const fading = () => !!(G.fade && (G.fade.dir === 'out' || G.fade.dir === 'hold'));

  // =========================================================
  // UPDATE
  // =========================================================
  function ambient() {
    const key = G.themeKey;
    if ((key === 'lava') && G.frame % 7 === 0) fx('ember', G.cam.x + Math.random() * VIEW_W, VIEW_H + 4, { n: 1 });
    if (key === 'fortress' && G.frame % 11 === 0) addP({ k: 'spark', x: G.cam.x + Math.random() * VIEW_W, y: VIEW_H + 2, vx: 0, vy: -0.5, g: -0.004, life: 120, max: 120, c: '#c0a8ff', flicker: true });
    if (key === 'cave' && G.frame % 13 === 0) addP({ k: 'spark', x: G.cam.x + Math.random() * VIEW_W, y: 30 + Math.random() * 160, vx: (Math.random() - 0.5) * 0.2, vy: -0.08, g: 0, life: 160, max: 160, c: Math.random() < 0.5 ? '#66f0e8' : '#e46ad8', flicker: true });
    if (key === 'grass' && G.frame % 40 === 0) addP({ k: 'spark', x: G.cam.x + Math.random() * VIEW_W, y: 140 + Math.random() * 40, vx: (Math.random() - 0.5) * 0.4, vy: -0.05, g: 0, life: 200, max: 200, c: '#fff6b0', flicker: true });
  }

  function fireworks() {
    const x = G.cam.x + 40 + Math.random() * (VIEW_W - 80);
    const y = 40 + Math.random() * 80;
    const palettes = [['#e8443a', '#ffd04a'], ['#66f0e8', '#ffffff'], ['#a6dc5c', '#fff6b0'], ['#f0a0c4', '#9a62ff']];
    fx('sparks', x, y, { colors: palettes[(Math.random() * palettes.length) | 0], n: 34, speed: 3, g: 0.04 });
    fx('ring', x, y, { color: '#ffffff' });
    Sound.play('firework');
  }

  function update() {
    G.frame++;
    syncInput();
    updateFade();
    ui.update();
    if (G.hitstop > 0 && (G.state === 'play' || G.state === 'dying' || G.state === 'victoryAnim')) {
      G.hitstop--;
      updateShake();
      jumpPressedEdge = false;
      return;
    }
    switch (G.state) {
      case 'title': {
        const maxX = G.cols * TILE - VIEW_W;
        G.cam.x += 0.45;
        if (G.cam.x > maxX) G.cam.x = 0;
        updateEntities();
        cleanupEntities();
        ambient();
        break;
      }
      case 'intro':
        G.stateT++;
        updateScarf(G.player);
        if (G.stateT >= G.introLen || (G.introRespawn && G.stateT > 20 && jumpPressedEdge)) startPlay();
        break;
      case 'play':
        G.time += 1 / 60;
        updateTileFx();
        G.player.windX = 0;
        updateEntities();
        updatePlayer();
        interact();
        cleanupEntities();
        updateCamera();
        ambient();
        if (G.hudPulse > 0) G.hudPulse--;
        break;
      case 'dying':
        updatePlayer();
        break;
      case 'clear':
        updateClear();
        updateCamera();
        break;
      case 'victoryAnim': {
        G.stateT++;
        const P = G.player;
        P.windX = 0;
        updateEntities();
        // the courier lands and celebrates; no input needed
        P.vx *= 0.85;
        P.vy = Math.min(P.vy + PHYS.gravityDown, PHYS.maxFall);
        moveX(P, P.vx);
        if (moveY(P, P.vy) === 1) { P.vy = 0; P.onGround = true; } else P.onGround = false;
        updateScarf(P);
        cleanupEntities();
        updateCamera();
        if (G.stateT % 20 === 0 && G.stateT < 240) fireworks();
        if (G.stateT === 290) showVictory();
        break;
      }
      case 'victory':
        if (G.frame % 45 === 0) fireworks();
        break;
      default:
        break;
    }
    if (G.state !== 'pause') updateParticles();
    updateShake();
    if (G.message && G.state !== 'pause' && --G.message.t <= 0) G.message = null;
    jumpPressedEdge = false;
  }

  // =========================================================
  // RENDER
  // =========================================================
  function heroFrame(P) {
    let name;
    if (G.state === 'clear' && G.clearPhase !== 'drop') name = 'cheer';
    else if (G.state === 'victoryAnim' && P.onGround) name = ((G.frame >> 4) & 1) ? 'cheer' : 'idle';
    else if (P.hurtT > 0) name = 'hurt';
    else if (P.crouch) name = 'crouch';
    else if (!P.onGround) name = P.vy < -PHYS.apexBand ? 'jump' : (P.vy <= PHYS.apexBand ? 'apex' : 'fall');
    else if (P.landT > 0) name = 'land';
    else if (P.skidding) name = 'skid';
    else if (Math.abs(P.vx) > 0.15) name = 'run' + (Math.floor(P.dist / 6) % 6);
    else {
      P.idleT++;
      const blink = (P.idleT % 190) > 182;
      name = blink ? 'blink' : (((P.idleT >> 5) & 1) ? 'idleB' : 'idle');
    }
    if (name !== 'idle' && name !== 'idleB' && name !== 'blink') P.idleT = 0;
    P.anim = name;
    return name;
  }

  function drawPlayer(camX, camY) {
    const P = G.player;
    if (!P || G.attract) return;
    // invulnerable blink: courier and scarf vanish together
    const blinkOff = !P.hidden && P.invuln > 0 && !P.dead && P.hurtT <= 0 && ((G.frame >> 2) & 1) === 0;
    if (!P.hidden) heroFrame(P);
    if (scarf.free || (!P.hidden && !blinkOff)) drawScarf(camX, camY);
    if (P.hidden || blinkOff) return;
    // skid faces the direction of travel (leaning back against it)
    const face = P.skidding ? Math.sign(P.vx) : P.face;
    A.sprite(ctx, 'hero', A.HERO_FRAMES.indexOf(P.anim), Math.round(P.x) - 2 - camX, Math.round(P.y) + P.h - 16 - camY, {
      flip: face < 0, outline: G.theme.outline, flash: P.hurtT > 16,
    });
  }

  function groundMask(tx, ty) {
    const g = (x, y) => {
      if (x < 0 || x >= G.cols) return true;
      if (y >= ROWS || y < 0) return true;
      return G.grid[y][x] === T.GROUND;
    };
    return (g(tx, ty - 1) ? 1 : 0) | (g(tx + 1, ty) ? 2 : 0) | (g(tx, ty + 1) ? 4 : 0) | (g(tx - 1, ty) ? 8 : 0);
  }

  function drawTiles(camX, camY, lights) {
    const ts = G.tileset;
    const th = G.theme;
    const x0 = Math.max(0, Math.floor(camX / TILE));
    const x1 = Math.min(G.cols - 1, x0 + Math.ceil(VIEW_W / TILE) + 1);
    for (let ty = 0; ty < ROWS; ty++) {
      const row = G.grid[ty];
      for (let tx = x0; tx <= x1; tx++) {
        const t = row[tx];
        if (!t) continue;
        const key = tx + ',' + ty;
        let sx = tx * TILE - camX;
        let sy = ty * TILE - camY;
        const bump = G.bumps.get(key);
        if (bump) sy -= Math.round(Math.sin((bump / 12) * Math.PI) * 5);
        switch (t) {
          case T.GROUND: ctx.drawImage(ts.ground(groundMask(tx, ty), ((tx * 7 + ty * 3) ^ (tx >> 2)) & 3), sx, sy); break;
          case T.BRICK: ctx.drawImage(ts.brick, sx, sy); break;
          case T.QBLOCK: ctx.drawImage(ts.rune[((G.frame >> 3) + tx) % 4], sx, sy); if (lights) lights.push({ x: sx + 8, y: sy + 8, r: 26, k: 0.7 }); break;
          case T.USED: ctx.drawImage(ts.used, sx, sy); break;
          case T.STONE: ctx.drawImage(ts.stone, sx, sy); break;
          case T.PIPE: {
            let n = 0;
            while (tileAt(tx - 1 - n, ty) === T.PIPE) n++;
            const left = n % 2 === 0;
            const lip = tileAt(tx, ty - 1) !== T.PIPE;
            ctx.drawImage(ts.pipe[(lip ? 'lip' : 'body') + (left ? 'L' : 'R')], sx, sy);
            break;
          }
          case T.SPIKE: ctx.drawImage(ts.spike, sx, sy); break;
          case T.SEMI: ctx.drawImage(ts.semi, sx, sy); break;
          case T.CRUMBLE: {
            const c = G.crumbles.get(key);
            if (c && c.state === 'shake') { sx += ((G.frame >> 1) & 1) ? 1 : -1; sy += c.t > 18 ? 1 : 0; }
            ctx.drawImage(ts.crumble, sx, sy);
            break;
          }
          case T.LAVA: A.lava(ctx, sx, sy, tileAt(tx, ty - 1) !== T.LAVA, G.frame, camX, th); if (lights) lights.push({ x: sx + 8, y: sy + 4, r: 30 }); break;
          case T.COIN: A.coin(ctx, sx, sy, G.frame + tx * 3); if (lights) lights.push({ x: sx + 8, y: sy + 8, r: 16, k: 0.75 }); break;
          case T.CRYSTAL: {
            ctx.drawImage(ts.crystal[(tx + ty) % 2], sx, sy);
            if (lights) lights.push({ x: sx + 8, y: sy + 6, r: 40 + Math.sin(G.frame * 0.05 + tx) * 3 });
            break;
          }
          default: break;
        }
      }
    }
  }

  function drawDecor(camX, camY) {
    const th = G.theme;
    for (const d of G.decor) {
      const sx = d.tx * TILE - camX;
      if (sx < -32 || sx > VIEW_W + 16) continue;
      if (G.grid[d.ty][d.tx] !== T.EMPTY || G.grid[d.ty + 1][d.tx] !== T.GROUND) continue; // ground broke / changed
      A.decor(ctx, d, sx, d.ty * TILE - camY, G.frame, th);
    }
  }

  function drawEntity(e, camX, camY) {
    if (!e.B.draw) return;
    if (e.type !== 'risingLava' && e.type !== 'wind' && (e.x > camX + VIEW_W + 140 || e.x + e.w < camX - 140)) return;
    try {
      e.B.draw(e, W, ctx, Math.round(e.x) - camX, Math.round(e.y) - camY);
    } catch (err) {
      console.error('[game] entity draw failed:', e.type, err);
      e.remove = true;
    }
  }

  function render() {
    if (!G.theme) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ui.draw(ctx);
      return;
    }
    const baseCam = Math.round(G.cam.x);
    const camX = baseCam + shake.x;
    const camY = shake.y;
    A.drawBackground(ctx, G.themeKey, G.theme, baseCam, G.frame);
    const lights = G.theme.darkness ? [] : null;
    drawTiles(camX, camY, lights);
    drawDecor(camX, camY);
    const front = [];
    for (const e of G.entities) {
      if (e.type === 'risingLava' || e.type === 'wind') front.push(e);
      else drawEntity(e, camX, camY);
      if (lights && e.B.light) { const l = e.B.light(e); if (l) lights.push({ x: l.x - camX, y: l.y - camY, r: l.r }); }
      if (lights && (e.type === 'fireball' || e.type === 'drip' || e.type === 'leaper')) lights.push({ x: e.x - camX + e.w / 2, y: e.y - camY + e.h / 2, r: 26 });
    }
    drawPlayer(camX, camY);
    for (const e of front) drawEntity(e, camX, camY);
    drawParticles(camX, camY);
    if (lights) {
      const P = G.player;
      if (P && !G.attract && !P.hidden) lights.push({ x: P.x + P.w / 2 - camX, y: P.y + P.h / 2 - camY, r: 84 + Math.sin(G.frame * 0.08) * 3 });
      else if (G.attract) lights.push({ x: VIEW_W / 2, y: VIEW_H / 2, r: 210 });
      A.lighting(ctx, lights, G.theme.darkness);
    }
    if (G.state !== 'title') ui.drawHud(ctx);
    ui.draw(ctx);
    drawTransition();
  }

  function drawTransition() {
    if (G.state === 'intro') {
      // iris opens around the courier
      const P = G.player;
      const k = Math.min(1, G.stateT / (G.introRespawn ? 26 : 40));
      const cx = Math.round(P.x + P.w / 2 - Math.round(G.cam.x)), cy = Math.round(P.y + P.h / 2);
      const r = Math.round(k * k * 420);
      ctx.fillStyle = '#000';
      for (let y = 0; y < VIEW_H; y++) {
        const dy = y - cy;
        if (Math.abs(dy) >= r) { ctx.fillRect(0, y, VIEW_W, 1); continue; }
        const half = Math.floor(Math.sqrt(r * r - dy * dy));
        ctx.fillRect(0, y, Math.max(0, cx - half), 1);
        ctx.fillRect(cx + half, y, VIEW_W - cx - half, 1);
      }
      ui.drawIntroCard(ctx, G.def, G.stateT, G.introLen, G.run ? G.run.lives : START_LIVES, G.introRespawn);
    }
    const f = G.fade;
    if (f) {
      const k = f.dir === 'hold' ? 1 : f.dir === 'out' ? f.t / f.dur : 1 - f.t / f.dur;
      A.ditherFill(ctx, k, 0, 0, VIEW_W, VIEW_H, '#000000');
    }
  }

  // =========================================================
  // SCREEN SCALING — whole-pixel scaling when the window allows it
  // =========================================================
  function fitScreen() {
    const wrap = $('game-wrap');
    if (!wrap) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const fit = Math.min(vw / VIEW_W, vh / VIEW_H);
    let s = fit;
    if (settings.scale === 'sharp' && fit >= 2) s = Math.floor(fit);
    wrap.style.width = Math.floor(VIEW_W * s) + 'px';
    wrap.style.height = Math.floor(VIEW_H * s) + 'px';
    document.documentElement.style.setProperty('--px', s + 'px');
    document.body.classList.toggle('crt', !!settings.crt);
  }
  window.addEventListener('resize', fitScreen);
  window.addEventListener('orientationchange', () => setTimeout(fitScreen, 120));

  function toggleFullscreen() {
    const fail = () => ui.toast('FULLSCREEN IS NOT AVAILABLE HERE', true);
    try {
      const p = !document.fullscreenElement
        ? (document.documentElement.requestFullscreen && document.documentElement.requestFullscreen())
        : (document.exitFullscreen && document.exitFullscreen());
      if (p && p.catch) p.catch(fail);
      else if (!p && !document.documentElement.requestFullscreen) fail();
    } catch (err) { fail(); }
  }

  // =========================================================
  // UI wiring
  // =========================================================
  const api = {
    G, L, A, Board, Sound, settings, progress, fmtTime, reducedMotion,
    get lastDevice() { return lastDevice; },
    startRun,
    resume: () => { if (G.state === 'pause') togglePause(); },
    restart() {
      if (!G.run || fading()) return;
      Sound.duckMusic(false);
      Sound.stopMusic();
      startFade('out', 14, () => { loadLevel(G.levelIndex); beginIntro(false); });
    },
    quit: quitToTitle,
    next() {
      if (G.state !== 'tally' || fading()) return;
      const next = G.levelIndex + 1;
      if (next >= L.LEVELS.length) { showVictory(); return; }
      startFade('out', 16, () => { loadLevel(next); beginIntro(false); });
    },
    retry() { startRun(G.run ? G.run.startLevel - 1 : 0); },
    saveSettings() { saveSettings(); fitScreen(); },
    toggleFullscreen,
    get unlocked() { return progress.unlocked; },
  };
  const ui = window.UI.create(api, canvas);

  // Start title music on the first user gesture (browsers block autoplay).
  let audioStarted = false;
  function firstGesture() {
    if (audioStarted) return;
    audioStarted = true;
    Sound.unlock();
    if (G.state === 'title') Sound.music('title');
    window.removeEventListener('pointerdown', firstGesture);
    window.removeEventListener('keydown', firstGesture);
  }
  window.addEventListener('pointerdown', firstGesture);
  window.addEventListener('keydown', firstGesture);

  // Pause and silence while the tab is in the background.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (G.state === 'play' && !frozen) togglePause();
      Sound.suspend();
    } else {
      Sound.resume();
    }
  });
  window.addEventListener('unhandledrejection', (ev) => console.warn('[game] unhandled rejection:', ev.reason));

  // =========================================================
  // MAIN LOOP & BOOT
  // =========================================================
  let lastTime = performance.now();
  let acc = 0;
  let consecutiveErrors = 0;
  function frame(now) {
    acc += Math.min(250, now - lastTime);
    lastTime = now;
    try {
      let steps = 0;
      while (acc >= STEP_MS && steps < 5) { if (!frozen) update(); acc -= STEP_MS; steps++; }
      if (steps >= 5) acc = 0;
      render();
      consecutiveErrors = 0;
    } catch (err) {
      consecutiveErrors++;
      console.error('[game] frame error:', err);
      if (consecutiveErrors > 30) {
        ui.toast('THE GAME HIT AN ERROR. PLEASE RELOAD.', true);
        return;
      }
    }
    requestAnimationFrame(frame);
  }

  function boot() {
    try {
      if (new URLSearchParams(location.search).has('unlockall')) progress.unlocked = L.LEVELS.length;
      fitScreen();
      setupTouch();
      if (Board) {
        Board.onChange((s) => ui.authChanged(s));
        Board.init().catch((err) => console.warn('[game] leaderboard init failed:', err));
      }
      const loading = $('loading');
      if (loading) loading.remove();
      enterTitle();
    } catch (err) {
      console.error('[game] boot failed:', err);
      const l = $('loading');
      if (l) l.textContent = 'FAILED TO START. CHECK THE CONSOLE.';
      return;
    }
    requestAnimationFrame(frame);
  }

  // Debug hook for the browser console.
  window.SPD = {
    G,
    PHYS,
    startRun,
    freeze(on) { frozen = on !== false; },
    loadLevel: (i) => { G.run = G.run || { lives: START_LIVES, scoreTotal: 0, coinsTotal: 0, timeTotal: 0, startLevel: i + 1, reached: i + 1, cleared: false, lifeCoins: 0 }; G.attract = false; loadLevel(i); beginIntro(false); },
    // Advance the simulation n fixed steps with optional held keys, e.g. SPD.step(60, { right: true }).
    step(n, keys) {
      Object.assign(keyState, keys || {});
      for (let i = 0; i < (n || 1); i++) update();
      render();
      for (const k in keys || {}) keyState[k] = false;
      const P = G.player;
      return { state: G.state, x: Math.round(P.x), y: Math.round(P.y), vx: +P.vx.toFixed(2), vy: +P.vy.toFixed(2), hp: P.hp, coins: G.coins, lives: G.run && G.run.lives, anim: P.anim };
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
