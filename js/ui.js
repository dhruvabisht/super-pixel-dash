/* =========================================================
   ui.js — every menu, the HUD, banners and toasts, drawn on
   the game canvas with the pixel font so the interface sits on
   the same pixel grid as the world.
   UI.create(api, canvas) → ui. game.js owns the state machine;
   this file only draws screens and turns input into api calls.
   ========================================================= */
(function () {
  'use strict';

  const F = window.PixelFont;
  const VIEW_W = 384;
  const VIEW_H = 224;

  // Interface palette: ink and plum panels, warm paper text, the
  // courier's hood gold for focus, scarf red for warnings.
  const C = {
    ink: '#1b1322', deep: '#140e1b', panel: '#251b34', panel2: '#30233f', edge: '#4a3a62', edgeHi: '#6c5a8a',
    text: '#f4ecd8', dim: '#a497b8', faint: '#6a5d80', gold: '#f0b443', goldHi: '#ffe08a',
    teal: '#5fd0bf', red: '#e8443a', green: '#a6dc5c', silver: '#c8d0dc', bronze: '#d08a52',
  };

  function px(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function text(ctx, s, x, y, o) {
    o = o || {};
    return F.draw(ctx, s, x, y, { color: o.color || C.text, align: o.align, outline: o.outline, shadow: o.shadow, spacing: o.spacing });
  }

  // Small bitmap icons: '.' empty, letters index the palette. A 1px ink outline is added.
  const ICONS = {
    hood: { rows: ['.HHHH.', 'HHHHHH', 'HFFFFH', 'HFEFEH', 'hFFFFh', '.hhhh.'], pal: { H: '#f0b443', h: '#b5702b', F: '#ffe1c0', E: '#2a1a30' } },
    lock: { rows: ['.KKK.', 'K...K', 'K...K', 'GGGGG', 'GGdGG', 'GGdGG', 'GGGGG'], pal: { K: '#a497b8', G: '#f0b443', d: '#6a3a1a' } },
    star: { rows: ['..Y..', '..Y..', 'YYYYY', '.YYY.', '.Y.Y.'], pal: { Y: '#ffe08a' } },
  };
  const iconCache = {};
  function icon(ctx, name, x, y) {
    let c = iconCache[name];
    if (!c) {
      const def = ICONS[name];
      const w = def.rows[0].length, h = def.rows.length;
      c = document.createElement('canvas');
      c.width = w + 2; c.height = h + 2;
      const g = c.getContext('2d');
      const on = (xx, yy) => yy >= 0 && yy < h && xx >= 0 && xx < w && def.rows[yy][xx] !== '.';
      g.fillStyle = C.ink;
      for (let yy = -1; yy <= h; yy++) for (let xx = -1; xx <= w; xx++) {
        if (on(xx, yy)) continue;
        if (on(xx - 1, yy) || on(xx + 1, yy) || on(xx, yy - 1) || on(xx, yy + 1)) g.fillRect(xx + 1, yy + 1, 1, 1);
      }
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        const k = def.rows[yy][xx];
        if (k === '.') continue;
        g.fillStyle = def.pal[k];
        g.fillRect(xx + 1, yy + 1, 1, 1);
      }
      iconCache[name] = c;
    }
    ctx.drawImage(c, x - 1, y - 1);
  }

  // Panels have notched corners, a 1px ink rim, a lit top edge and a dark lip.
  function panel(ctx, x, y, w, h) {
    px(ctx, x + 2, y, w - 4, h, C.ink);
    px(ctx, x + 1, y + 1, w - 2, h - 2, C.ink);
    px(ctx, x, y + 2, w, h - 4, C.ink);
    px(ctx, x + 2, y + 1, w - 4, h - 2, C.edge);
    px(ctx, x + 1, y + 2, w - 2, h - 4, C.edge);
    px(ctx, x + 2, y + 2, w - 4, h - 4, C.panel);
    px(ctx, x + 3, y + 1, w - 6, 1, C.edgeHi);
    px(ctx, x + 2, y + h - 3, w - 4, 1, C.deep);
  }
  function heading(ctx, s, x, y, w) {
    // label tab sitting on the panel's top edge
    const tw = F.measure(s) + 12;
    const tx = Math.round(x + w / 2 - tw / 2);
    px(ctx, tx + 1, y - 5, tw - 2, 12, C.ink);
    px(ctx, tx, y - 4, tw, 10, C.ink);
    px(ctx, tx + 1, y - 4, tw - 2, 10, C.gold);
    px(ctx, tx + 1, y - 4, tw - 2, 1, C.goldHi);
    px(ctx, tx + 1, y + 5, tw - 2, 1, '#b5702b');
    text(ctx, s, tx + tw / 2, y - 2, { color: C.ink, align: 'center' });
  }
  function rule(ctx, x, y, w) {
    for (let i = 0; i < w; i += 2) px(ctx, x + i, y, 1, 1, C.edge);
  }

  // Tiny 5x5 mirrored identicon per player name, at 2x.
  const avatarCache = new Map();
  function avatar(ctx, name, x, y) {
    let c = avatarCache.get(name);
    if (!c) {
      let h = 2166136261;
      for (const ch of String(name)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
      const hues = ['#f0b443', '#5fd0bf', '#e8443a', '#a6dc5c', '#9a7ae0', '#f0a0c4', '#6ab0f0'];
      const col = hues[(h >>> 0) % hues.length];
      c = document.createElement('canvas');
      c.width = 12; c.height = 12;
      const g = c.getContext('2d');
      g.fillStyle = C.ink; g.fillRect(0, 0, 12, 12);
      g.fillStyle = C.panel2; g.fillRect(1, 1, 10, 10);
      g.fillStyle = col;
      let bits = h >>> 3;
      for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 3; xx++) {
        if (bits & 1) { g.fillRect(1 + xx * 2, 1 + yy * 2, 2, 2); g.fillRect(1 + (4 - xx) * 2, 1 + yy * 2, 2, 2); }
        bits >>>= 1;
      }
      avatarCache.set(name, c);
    }
    ctx.drawImage(c, x, y);
  }

  function create(api, canvas) {
    const { G, L, A, Board, Sound, settings, fmtTime } = api;
    const sr = document.getElementById('sr');
    const nameInput = document.getElementById('name-input');

    const ui = {
      current: null,
      data: null,
      sel: 0,
      t: 0,
      stack: [],
      hits: [],
      toastMsg: null,
      toastT: 0,
      toastErr: false,
      scores: null,
      scoreScroll: 0,
      auth: Board ? { status: Board.status(), user: Board.user(), error: null } : null,
      authMsg: '',
      authBusy: false,
      editing: false,
      confirmQuit: false,
      hpShown: 3,
      hpFlash: 0,
      ghostHp: null,
      tally: null,
      thumbs: {},
    };

    // ---------- helpers ----------
    const announce = (s) => { if (sr) sr.textContent = s; };
    const okWord = () => (api.lastDevice === 'gamepad' ? 'A' : api.lastDevice === 'touch' ? 'TAP' : 'ENTER');
    const backWord = () => (api.lastDevice === 'gamepad' ? 'B' : api.lastDevice === 'touch' ? '◀ BACK' : 'ESC');
    const sfx = (n, a) => Sound.play(n, a);
    const onOff = (b) => (b ? 'ON' : 'OFF');
    const signedIn = () => !!(ui.auth && ui.auth.user);
    const playerName = () => (signedIn() ? ui.auth.user.name.toUpperCase() : (Board ? Board.getGuestName() : 'GUEST'));

    function thumb(key) {
      if (!ui.thumbs[key]) ui.thumbs[key] = A.thumbnail(key, L.THEMES[key], 168, 98);
      return ui.thumbs[key];
    }

    // ---------- screen definitions ----------
    // Each screen: items(data) → [{ label, value?, act?, left?, right?, disabled? }], draw(ctx), back()
    const S = {};

    S.title = {
      items: () => [
        { label: 'START GAME', act: () => api.startRun(0) },
        { label: 'WORLDS', act: () => push('worlds') },
        { label: 'HIGH SCORES', act: () => push('scores') },
        { label: 'OPTIONS', act: () => push('options') },
        { label: signedIn() ? 'PLAYER: ' + truncate(playerName(), 10) : 'PLAYER', act: () => push('login') },
      ],
      back() {},
      draw(ctx) {
        const bob = Math.round(Math.sin(ui.t * 0.05) * 1.5);
        const sup = F.logo('SUPER', 2, { fill: C.teal, light: '#b8f4ea', dark: '#2b8a7c', outline: C.ink, depth: 1 });
        const logo = F.logo('PIXEL DASH', 4, { fill: C.gold, light: C.goldHi, dark: '#b5702b', outline: C.ink, depth: 3, deep: '#6a3a1a' });
        const lx = Math.round(VIEW_W / 2 - logo.width / 2);
        ctx.drawImage(sup, lx + 2, 9 + bob);
        ctx.drawImage(logo, lx, 27 + bob);
        text(ctx, 'FIVE WORLDS. ONE KILNWARDEN.', VIEW_W / 2, 70, { color: C.text, outline: C.ink, align: 'center' });

        const pw = 150, ph = 76, pxl = Math.round(VIEW_W / 2 - pw / 2), py = 100;
        panel(ctx, pxl, py, pw, ph);
        drawMenu(ctx, pxl, py + 8, pw, 12, { center: true });

        // the courier stands on the menu, scarf in the wind
        const hx = pxl + pw - 30, hy = py - 16;
        const blink = (ui.t % 200) > 192;
        const frame = blink ? 'blink' : ((ui.t >> 5) & 1 ? 'idleB' : 'idle');
        drawWindScarf(ctx, hx + 10, hy + (frame === 'idleB' ? 9 : 8), 1);
        A.sprite(ctx, 'hero', A.HERO_FRAMES.indexOf(frame), hx, hy, { flip: true, outline: C.ink });

        // footer
        icon(ctx, 'hood', 8, VIEW_H - 13);
        text(ctx, truncate(playerName(), 16), 18, VIEW_H - 13, { color: signedIn() ? C.gold : C.dim, outline: C.ink });
        if (signedIn()) text(ctx, 'ONLINE', 18 + F.measure(truncate(playerName(), 16)) + 6, VIEW_H - 13, { color: C.green, outline: C.ink });
        text(ctx, '↑↓ CHOOSE  ' + okWord() + ' SELECT', VIEW_W - 8, VIEW_H - 13, { color: C.dim, outline: C.ink, align: 'right' });
      },
    };

    S.worlds = {
      items: () => L.LEVELS.map((lv, i) => ({
        label: lv.name,
        disabled: () => i + 1 > api.unlocked,
        act: () => api.startRun(i),
      })),
      back: pop,
      draw(ctx) {
        A.ditherFill(ctx, 0.5, 0, 0, VIEW_W, VIEW_H, '#000000');
        panel(ctx, 12, 14, 360, 196);
        heading(ctx, 'SELECT WORLD', 12, 14, 360);
        const items = ui.items;
        for (let i = 0; i < items.length; i++) {
          const y = 34 + i * 26;
          const locked = items[i].disabled();
          const on = ui.sel === i;
          if (on) { A.ditherFill(ctx, 0.5, 22, y - 4, 150, 22, C.panel2); px(ctx, 22, y - 4, 2, 22, C.gold); }
          // world number chip
          px(ctx, 30, y - 1, 15, 15, C.ink);
          px(ctx, 31, y, 13, 13, locked ? C.panel2 : on ? C.gold : C.edge);
          text(ctx, String(i + 1), 38, y + 3, { color: locked ? C.faint : on ? C.ink : C.text, align: 'center' });
          if (locked) {
            text(ctx, '? ? ?', 52, y + 3, { color: C.faint });
            icon(ctx, 'lock', 150, y + 2);
          } else {
            text(ctx, items[i].label, 52, y, { color: on ? C.goldHi : C.text });
            const best = api.progress.best[i + 1];
            text(ctx, best ? 'BEST ' + String(best).padStart(6, '0') : 'NOT CLEARED', 52, y + 9, { color: best ? C.dim : C.faint });
            if (best) icon(ctx, 'star', 154, y + 4);
          }
          ui.hits.push({ x: 22, y: y - 4, w: 150, h: 22, i });
        }
        // preview
        const lv = L.LEVELS[ui.sel];
        const locked = items[ui.sel].disabled();
        const X = 186, Y = 30;
        px(ctx, X - 1, Y - 1, 170, 100, C.ink);
        ctx.drawImage(thumb(lv.theme), X, Y);
        if (locked) {
          A.ditherFill(ctx, 0.75, X, Y, 168, 98, C.deep);
          icon(ctx, 'lock', X + 82, Y + 40);
        }
        px(ctx, X, Y, 168, 1, 'rgba(255,255,255,0.25)');
        text(ctx, 'WORLD ' + lv.id, X, Y + 106, { color: C.dim });
        text(ctx, locked ? 'LOCKED' : lv.name, X, Y + 116, { color: locked ? C.faint : C.gold });
        const blurb = locked ? 'CLEAR WORLD ' + (lv.id - 1) + ' TO OPEN THIS ONE.' : lv.blurb.toUpperCase() + '.';
        F.wrap(blurb, 168).slice(0, 3).forEach((line, k) => text(ctx, line, X, Y + 128 + k * 10, { color: C.dim }));
        if (!locked) text(ctx, '▶ ' + okWord() + ' TO PLAY', X + 168, Y + 166, { color: (ui.t >> 4) & 1 ? C.text : C.dim, align: 'right' });
        backButton(ctx, 22, 196);
      },
    };

    S.scores = {
      items: () => [],
      back: pop,
      draw(ctx) {
        A.ditherFill(ctx, 0.5, 0, 0, VIEW_W, VIEW_H, '#000000');
        panel(ctx, 12, 14, 360, 196);
        heading(ctx, 'HIGH SCORES', 12, 14, 360);
        const sc = ui.scores;
        // source badge
        const badge = !sc || sc.loading ? 'LOADING' : sc.source === 'global' ? 'GLOBAL' : 'THIS DEVICE';
        const bw = F.measure(badge) + 8;
        px(ctx, 362 - bw, 24, bw, 11, C.ink);
        px(ctx, 363 - bw, 25, bw - 2, 9, sc && sc.source === 'global' ? '#2b8a7c' : C.edge);
        text(ctx, badge, 362 - bw / 2, 26, { align: 'center' });

        const cols = [{ x: 24, l: '#' }, { x: 52, l: 'PLAYER' }, { x: 190, l: 'WORLD' }, { x: 232, l: 'COINS' }, { x: 278, l: 'TIME' }, { x: 360, l: 'SCORE', r: true }];
        for (const c of cols) text(ctx, c.l, c.x, 40, { color: C.faint, align: c.r ? 'right' : 'left' });
        rule(ctx, 22, 50, 340);

        const top = 56, rowH = 12, rows = 11;
        if (!sc || sc.loading) {
          text(ctx, 'FETCHING SCORES' + '...'.slice(0, ((ui.t >> 4) % 4)), VIEW_W / 2, 110, { color: C.dim, align: 'center' });
        } else if (!sc.entries.length) {
          text(ctx, 'NO RUNS ON THE BOARD YET.', VIEW_W / 2, 104, { color: C.dim, align: 'center' });
          text(ctx, 'FINISH A RUN TO SET THE FIRST ONE.', VIEW_W / 2, 116, { color: C.faint, align: 'center' });
        } else {
          const me = signedIn() ? ui.auth.user.uid : null;
          const guest = Board ? Board.getGuestName() : '';
          const max = Math.max(0, sc.entries.length - rows);
          ui.scoreScroll = Math.max(0, Math.min(max, ui.scoreScroll));
          for (let r = 0; r < rows; r++) {
            const i = r + ui.scoreScroll;
            const e = sc.entries[i];
            if (!e) break;
            const y = top + r * rowH;
            const mine = (me && e.uid === me) || (!e.uid && e.name === guest);
            if (mine) A.ditherFill(ctx, 0.5, 22, y - 2, 340, 11, C.panel2);
            const rankCol = i === 0 ? C.gold : i === 1 ? C.silver : i === 2 ? C.bronze : C.dim;
            text(ctx, String(i + 1), 24, y, { color: rankCol });
            avatar(ctx, e.name, 38, y - 2);
            text(ctx, truncate(e.name.toUpperCase(), 20), 52, y, { color: mine ? C.goldHi : C.text });
            text(ctx, e.cleared ? '★' : String(e.level), 200, y, { color: e.cleared ? C.gold : C.dim, align: 'center' });
            text(ctx, String(e.coins), 232, y, { color: C.dim });
            text(ctx, fmtTime(e.time), 278, y, { color: C.dim });
            const s = String(e.score).padStart(7, '0');
            const lead = s.length - String(e.score).length;
            const w = F.measure(s);
            text(ctx, s.slice(0, lead), 360 - w, y, { color: C.faint });
            text(ctx, s.slice(lead), 360, y, { color: mine ? C.goldHi : C.text, align: 'right' });
          }
          if (max > 0) {
            // scroll track
            const th = Math.max(8, Math.round((rows / sc.entries.length) * 130));
            const ty = top - 2 + Math.round((ui.scoreScroll / max) * (130 - th));
            px(ctx, 366, top - 2, 1, 130, C.edge);
            px(ctx, 365, ty, 3, th, C.gold);
          }
          if (sc.error) text(ctx, truncate('OFFLINE: ' + sc.error.toUpperCase(), 52), VIEW_W / 2, 186, { color: C.red, align: 'center' });
        }
        backButton(ctx, 22, 196);
        button(ctx, 'REFRESH', 362, 196, 'right', refreshScores);
      },
    };

    S.options = {
      items: () => [
        { label: 'MUSIC', value: () => onOff(Sound.musicOn()), act: () => { Sound.setMusicOn(!Sound.musicOn()); if (Sound.musicOn() && G.state === 'title') Sound.music('title'); } },
        { label: 'SOUND FX', value: () => onOff(Sound.sfxOn()), act: () => Sound.setSfxOn(!Sound.sfxOn()) },
        { label: 'SCREEN SHAKE', value: () => onOff(settings.shake), act: () => { settings.shake = !settings.shake; api.saveSettings(); } },
        { label: 'SCANLINES', value: () => onOff(settings.crt), act: () => { settings.crt = !settings.crt; api.saveSettings(); } },
        { label: 'PIXEL SCALE', value: () => (settings.scale === 'sharp' ? 'WHOLE' : 'STRETCH'), act: () => { settings.scale = settings.scale === 'sharp' ? 'fit' : 'sharp'; api.saveSettings(); } },
        { label: 'FULLSCREEN', value: () => onOff(!!document.fullscreenElement), act: () => api.toggleFullscreen() },
        { label: 'CONTROLS', act: () => push('controls') },
        { label: 'BACK', act: () => back() },
      ],
      back: pop,
      draw(ctx) {
        A.ditherFill(ctx, 0.5, 0, 0, VIEW_W, VIEW_H, '#000000');
        const w = 220, h = 124, x = Math.round(VIEW_W / 2 - w / 2), y = 48;
        panel(ctx, x, y, w, h);
        heading(ctx, 'OPTIONS', x, y, w);
        drawMenu(ctx, x, y + 12, w, 13, { values: true });
        const tip = {
          'PIXEL SCALE': 'WHOLE KEEPS EVERY PIXEL SQUARE.',
          'SCANLINES': 'A LIGHT CRT LINE PATTERN.',
          'SCREEN SHAKE': 'IMPACTS SHAKE THE CAMERA.',
        }[ui.items[ui.sel].label];
        if (tip) text(ctx, tip, VIEW_W / 2, y + h + 8, { color: C.dim, outline: C.ink, align: 'center' });
      },
    };

    S.controls = {
      items: () => [],
      back: pop,
      draw(ctx) {
        A.ditherFill(ctx, 0.5, 0, 0, VIEW_W, VIEW_H, '#000000');
        panel(ctx, 12, 14, 360, 196);
        heading(ctx, 'HOW TO PLAY', 12, 14, 360);
        const rows = [
          ['MOVE', '← → / A D', 'STICK / D-PAD', 'DRAG LEFT'],
          ['JUMP', 'SPACE / ↑ / Z', 'A', 'A BUTTON'],
          ['RUN', 'SHIFT / X', 'X / B / RT', 'PUSH FAR'],
          ['CROUCH', '↓ / S', 'DOWN', 'DRAG DOWN'],
          ['PAUSE', 'P / ESC', 'START', 'II'],
        ];
        const cx = [24, 82, 188, 286];
        ['', 'KEYBOARD', 'GAMEPAD', 'TOUCH'].forEach((h, i) => text(ctx, h, cx[i], 30, { color: C.faint }));
        rule(ctx, 22, 40, 340);
        rows.forEach((r, k) => {
          const y = 46 + k * 11;
          text(ctx, r[0], cx[0], y, { color: C.gold });
          for (let i = 1; i < 4; i++) text(ctx, r[i], cx[i], y, { color: C.text });
        });
        rule(ctx, 22, 104, 340);
        const th = L.THEMES.grass;
        A.sprite(ctx, 'walker', (ui.t >> 3) & 1, 26, 110, { palette: th.enemy.walker, outline: C.ink });
        text(ctx, 'LAND ON MOSSLINGS AND FLITTERS TO STOMP THEM.', 50, 115, { color: C.text });
        A.sprite(ctx, 'spiny', (ui.t >> 3) & 1, 26, 129, { palette: th.enemy.spiny, outline: C.ink });
        text(ctx, 'THORNBACKS CANNOT BE STOMPED. GO AROUND.', 50, 134, { color: C.text });
        ctx.drawImage(G.tileset ? G.tileset.rune[(ui.t >> 3) % 4] : thumb('grass'), 0, 0, 16, 16, 26, 147, 16, 16);
        text(ctx, 'BONK RUNE BLOCKS FROM BELOW FOR COINS.', 50, 152, { color: C.text });
        text(ctx, 'HOLD JUMP TO GO HIGHER. LET GO TO DROP SOONER.', 50, 166, { color: C.dim });
        text(ctx, 'SCORE = COINS × 500 + 10000 − SECONDS × 50', VIEW_W / 2, 182, { color: C.faint, align: 'center' });
        backButton(ctx, 22, 196);
      },
    };

    S.login = {
      items: () => {
        const list = [];
        if (Board && Board.isConfigured()) {
          if (signedIn()) list.push({ label: 'SIGN OUT', act: doSignOut, disabled: () => ui.authBusy });
          else list.push({ label: 'SIGN IN WITH GOOGLE', act: doSignIn, disabled: () => ui.authBusy });
        }
        if (!signedIn()) list.push({ label: 'GUEST NAME', value: () => (ui.editing ? nameInput.value + ((ui.t >> 4) & 1 ? '_' : ' ') : Board ? Board.getGuestName() : 'GUEST'), act: startEdit });
        list.push({ label: 'BACK', act: () => back() });
        return list;
      },
      back: pop,
      draw(ctx) {
        A.ditherFill(ctx, 0.5, 0, 0, VIEW_W, VIEW_H, '#000000');
        const w = 260, h = 132, x = Math.round(VIEW_W / 2 - w / 2), y = 44;
        panel(ctx, x, y, w, h);
        heading(ctx, 'PLAYER', x, y, w);
        let lines;
        if (!Board || !Board.isConfigured()) lines = ['ONLINE SCORES ARE OFF IN THIS BUILD.', 'YOUR RUNS ARE SAVED ON THIS DEVICE.'];
        else if (signedIn()) lines = ['SIGNED IN AS ' + truncate(ui.auth.user.name.toUpperCase(), 18), 'FINISHED RUNS GO TO THE GLOBAL BOARD.'];
        else lines = ['SIGN IN TO POST RUNS TO THE GLOBAL', 'BOARD. GUEST RUNS STAY ON THIS DEVICE.'];
        lines.forEach((l, i) => text(ctx, l, VIEW_W / 2, y + 14 + i * 10, { color: i === 0 ? C.text : C.dim, align: 'center' }));
        rule(ctx, x + 10, y + 38, w - 20);
        drawMenu(ctx, x, y + 46, w, 14, { values: true, center: false });
        if (ui.authMsg) F.wrap(ui.authMsg.toUpperCase(), w - 20).slice(0, 2).forEach((l, i) => text(ctx, l, VIEW_W / 2, y + h - 24 + i * 10, { color: ui.authErr ? C.red : C.teal, align: 'center' }));
        if (ui.editing) text(ctx, 'TYPE A NAME, THEN ENTER', VIEW_W / 2, y + h + 8, { color: C.dim, outline: C.ink, align: 'center' });
      },
    };

    S.pause = {
      items: () => [
        { label: 'RESUME', act: () => api.resume() },
        { label: 'RESTART WORLD', act: () => api.restart() },
        { label: 'OPTIONS', act: () => push('options') },
        { label: ui.confirmQuit ? 'QUIT? PRESS AGAIN' : 'QUIT TO TITLE', act: () => { if (ui.confirmQuit) api.quit(); else { ui.confirmQuit = true; refreshItems(); } } },
      ],
      back: () => api.resume(),
      draw(ctx) {
        A.ditherFill(ctx, 0.5, 0, 0, VIEW_W, VIEW_H, '#000000');
        const w = 170, h = 74, x = Math.round(VIEW_W / 2 - w / 2), y = 66;
        panel(ctx, x, y, w, h);
        heading(ctx, 'PAUSED', x, y, w);
        drawMenu(ctx, x, y + 12, w, 13, { center: true });
        if (G.def) text(ctx, 'WORLD ' + G.def.id + '  ' + G.def.name, VIEW_W / 2, y + h + 8, { color: C.text, outline: C.ink, align: 'center' });
      },
    };

    S.tally = {
      items: () => [],
      back() {},
      ok() {
        const T = ui.tally;
        if (!T.done) { T.step = 99; T.done = true; sfx('menuSelect'); return; }
        sfx('confirm');
        api.next();
      },
      draw(ctx) {
        const T = ui.tally;
        const r = ui.data.result;
        A.ditherFill(ctx, Math.min(0.5, ui.t / 40), 0, 0, VIEW_W, VIEW_H, '#000000');
        const w = 244, h = 112, x = Math.round(VIEW_W / 2 - w / 2), y = 52;
        const slide = Math.max(0, 14 - ui.t) * 3;
        panel(ctx, x, y + slide, w, h);
        heading(ctx, 'WORLD ' + ui.data.def.id + ' CLEAR', x, y + slide, w);
        const yy = y + slide;
        const rows = [
          ['COINS', r.coins + ' × 500', r.coinPts],
          ['TIME ' + fmtTime(r.secs), 'BONUS', r.timePts],
          ['WORLD SCORE', '', r.score],
          ['RUN TOTAL', '', ui.data.total],
        ];
        rows.forEach((row, i) => {
          if (i > T.step) return;
          const ry = yy + 16 + i * 14 + (i >= 2 ? 6 : 0);
          const v = i === T.step && !T.done ? Math.round(row[2] * T.k) : row[2];
          text(ctx, row[0], x + 14, ry, { color: i >= 2 ? C.gold : C.text });
          if (row[1]) text(ctx, row[1], x + 120, ry, { color: C.dim });
          text(ctx, String(v), x + w - 14, ry, { color: i >= 2 ? C.goldHi : C.text, align: 'right' });
          if (i === 2 && r.best && (T.done || T.step > 2)) {
            const bx = x + 102;
            px(ctx, bx, ry - 2, 50, 11, C.ink);
            px(ctx, bx + 1, ry - 1, 48, 9, (ui.t >> 3) & 1 ? C.red : '#b8302a');
            text(ctx, 'NEW BEST', bx + 25, ry, { align: 'center' });
          }
        });
        rule(ctx, x + 12, yy + 44, w - 24);
        if (T.done) {
          const nextLast = G.levelIndex + 1 >= L.LEVELS.length;
          text(ctx, okWord() + ' · ' + (nextLast ? 'FINISH' : 'NEXT WORLD'), VIEW_W / 2, yy + h - 14, { color: (ui.t >> 4) & 1 ? C.text : C.dim, align: 'center' });
        }
      },
    };

    S.gameover = {
      items: () => [
        { label: 'TRY AGAIN', act: () => api.retry() },
        { label: 'TITLE', act: () => api.quit() },
      ],
      back() {},
      draw(ctx) {
        A.ditherFill(ctx, Math.min(0.85, ui.t / 30), 0, 0, VIEW_W, VIEW_H, '#000000');
        if (ui.t < 20) return;
        const logo = F.logo('GAME OVER', 3, { fill: C.red, light: '#ff9a8a', dark: '#8a2028', outline: C.ink, depth: 2, deep: '#4a1018' });
        ctx.drawImage(logo, Math.round(VIEW_W / 2 - logo.width / 2), 30);
        const d = ui.data;
        statRows(ctx, [['REACHED', 'WORLD ' + d.level], ['COINS', String(d.coins)], ['TIME', fmtTime(d.time)], ['SCORE', String(d.score)]], 76);
        if (d.status) text(ctx, d.status, VIEW_W / 2, 134, { color: C.teal, align: 'center' });
        const w = 140, x = Math.round(VIEW_W / 2 - w / 2);
        panel(ctx, x, 148, w, 40);
        drawMenu(ctx, x, 156, w, 13, { center: true });
      },
    };

    S.victory = {
      items: () => [
        { label: 'PLAY AGAIN', act: () => api.retry() },
        { label: 'TITLE', act: () => api.quit() },
      ],
      back() {},
      draw(ctx) {
        A.ditherFill(ctx, Math.min(0.5, ui.t / 40), 0, 0, VIEW_W, VIEW_H, '#000000');
        const logo = F.logo('THE KILN IS COLD', 2, { fill: C.gold, light: C.goldHi, dark: '#b5702b', outline: C.ink, depth: 2, deep: '#6a3a1a' });
        ctx.drawImage(logo, Math.round(VIEW_W / 2 - logo.width / 2), 22);
        text(ctx, 'THE KILNWARDEN IS DOWN. ALL FIVE WORLDS CLEARED.', VIEW_W / 2, 48, { color: C.text, outline: C.ink, align: 'center' });
        const d = ui.data;
        const k = Math.min(1, ui.t / 90);
        statRows(ctx, [['COINS', String(d.coins)], ['TIME', fmtTime(d.time)], ['FINAL SCORE', String(Math.round(d.score * k))]], 70);
        if (d.status) text(ctx, d.status, VIEW_W / 2, 118, { color: C.teal, outline: C.ink, align: 'center' });
        const w = 140, x = Math.round(VIEW_W / 2 - w / 2);
        panel(ctx, x, 140, w, 40);
        drawMenu(ctx, x, 148, w, 13, { center: true });
        text(ctx, 'THANKS FOR PLAYING', VIEW_W / 2, 200, { color: C.dim, outline: C.ink, align: 'center' });
      },
    };

    // ---------- shared drawing ----------
    function truncate(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

    function drawMenu(ctx, x, y, w, rowH, o) {
      o = o || {};
      ui.items.forEach((it, i) => {
        const ry = y + i * rowH;
        const on = ui.sel === i;
        const dis = it.disabled && it.disabled();
        if (on) {
          A.ditherFill(ctx, 0.5, x + 4, ry - 3, w - 8, rowH - 1, C.panel2);
          px(ctx, x + 4, ry - 3, 2, rowH - 1, C.gold);
        }
        const col = dis ? C.faint : on ? C.goldHi : C.text;
        const nudge = on ? ((ui.t >> 3) & 1) : 0;
        if (o.values && it.value) {
          text(ctx, it.label, x + 14, ry, { color: col });
          const v = it.value();
          if (on) {
            text(ctx, '◀ ' + v + ' ▶', x + w - 12, ry, { color: C.gold, align: 'right' });
          } else text(ctx, v, x + w - 12 - F.measure('▶ '), ry, { color: v === 'OFF' ? C.faint : C.dim, align: 'right' });
        } else if (o.center) {
          text(ctx, it.label, x + w / 2, ry, { color: col, align: 'center' });
          if (on) {
            const lw = F.measure(it.label);
            text(ctx, '▶', x + w / 2 - lw / 2 - 10 + nudge, ry, { color: C.gold });
          }
        } else {
          text(ctx, it.label, x + 14, ry, { color: col });
        }
        ui.hits.push({ x: x + 4, y: ry - 3, w: w - 8, h: rowH - 1, i });
      });
    }

    function statRows(ctx, rows, y) {
      const w = 200, x = Math.round(VIEW_W / 2 - w / 2);
      rows.forEach((r, i) => {
        const ry = y + i * 11;
        text(ctx, r[0], x, ry, { color: C.dim, outline: C.ink });
        for (let d = x + F.measure(r[0]) + 4; d < x + w - F.measure(r[1]) - 4; d += 3) px(ctx, d, ry + 6, 1, 1, C.faint);
        text(ctx, r[1], x + w, ry, { color: i === rows.length - 1 ? C.goldHi : C.text, outline: C.ink, align: 'right' });
      });
    }

    function button(ctx, label, x, y, align, act) {
      const w = F.measure(label) + 10;
      const bx = align === 'right' ? x - w : x;
      const hover = ui.hoverBtn === label;
      px(ctx, bx, y - 3, w, 12, C.ink);
      px(ctx, bx + 1, y - 2, w - 2, 10, hover ? C.edgeHi : C.edge);
      text(ctx, label, bx + w / 2, y, { color: hover ? C.goldHi : C.text, align: 'center' });
      ui.hits.push({ x: bx, y: y - 3, w, h: 12, act, btn: label });
    }
    function backButton(ctx, x, y) { button(ctx, '◀ ' + (api.lastDevice === 'gamepad' ? 'B' : api.lastDevice === 'touch' ? 'BACK' : 'ESC'), x, y, 'left', () => back()); }

    function drawWindScarf(ctx, nx, ny, dir) {
      const pts = [];
      for (let i = 0; i < 11; i++) pts.push([nx + dir * i, ny + Math.round(Math.sin(ui.t * 0.16 - i * 0.55) * Math.min(i, 5) * 0.35 + i * 0.12)]);
      for (const [x, y] of pts) px(ctx, x - 1, y - 1, 4, 4, C.ink);
      pts.forEach(([x, y], i) => px(ctx, x, y, i < 8 ? 2 : 1, i < 8 ? 2 : 1, i % 3 === 2 ? '#a52a3a' : '#e8443a'));
    }

    // ---------- HUD ----------
    function drawHud(ctx) {
      if (!G.run || G.attract || !G.player) return;
      const st = G.state;
      if (st === 'gameover' || st === 'victory' || st === 'title') return;
      const P = G.player;
      // hearts
      if (P.hp < ui.hpShown) { ui.hpFlash = 24; }
      ui.hpShown = P.hp;
      if (ui.hpFlash > 0) ui.hpFlash--;
      for (let i = 0; i < 3; i++) {
        const full = i < P.hp;
        let hy = 6;
        if (!full && i === P.hp && ui.hpFlash > 0) hy += (ui.hpFlash & 2) ? -1 : 1;
        A.heartIcon(ctx, 7 + i * 10, hy, full);
      }
      // lives
      icon(ctx, 'hood', 42, 6);
      text(ctx, '×' + G.run.lives, 51, 6, { outline: C.ink });
      // coins (pulse on pickup)
      const pulse = G.hudPulse > 0;
      A.coinIcon(ctx, 150, 6 - (pulse ? 1 : 0));
      text(ctx, String(G.coins).padStart(3, '0'), 159, 6 - (G.hudPulse > 6 ? 1 : 0), { color: pulse ? C.goldHi : C.text, outline: C.ink });
      // clock
      A.clockIcon(ctx, 192, 6);
      text(ctx, fmtTime(G.time), 202, 6, { outline: C.ink });
      // world tag + score (leading zeros dimmed)
      text(ctx, 'W' + (G.def ? G.def.id : 1), 250, 6, { color: C.dim, outline: C.ink });
      const score = G.run.scoreTotal + (G.state === 'clear' || G.state === 'tally' ? 0 : G.coins * 500);
      const s = String(score).padStart(7, '0');
      const lead = s.length - String(score).length;
      const w = F.measure(s);
      text(ctx, s.slice(0, lead), 378 - w, 6, { color: C.faint, outline: C.ink });
      text(ctx, s.slice(lead), 378, 6, { outline: C.ink, align: 'right' });

      // boss bar
      const B = G.bossBar;
      if (B && G.bossActive) {
        if (ui.ghostHp == null || ui.ghostHp < B.hp) ui.ghostHp = B.hp;
        ui.ghostHp += (B.hp - ui.ghostHp) * 0.06;
        const bw = 160, bx = Math.round(VIEW_W / 2 - bw / 2), by = 210;
        text(ctx, L.BOSS_NAME, VIEW_W / 2, by - 11, { color: C.text, outline: C.ink, align: 'center' });
        px(ctx, bx - 2, by - 2, bw + 4, 9, C.ink);
        px(ctx, bx - 1, by - 1, bw + 2, 7, C.edge);
        px(ctx, bx, by, bw, 5, C.deep);
        const gw = Math.round((ui.ghostHp / B.max) * bw);
        const hw = Math.round((B.hp / B.max) * bw);
        px(ctx, bx, by, gw, 5, '#ffffff');
        const col = B.phase >= 3 ? '#ffe27a' : B.phase === 2 ? '#ff7a2a' : '#e8443a';
        px(ctx, bx, by, hw, 5, col);
        px(ctx, bx, by, hw, 1, 'rgba(255,255,255,0.45)');
        for (let i = 1; i < B.max; i++) px(ctx, bx + Math.round((i / B.max) * bw), by, 1, 5, C.ink);
      } else ui.ghostHp = null;

      // banner message
      const M = G.message;
      if (M) {
        const t = 150 - M.t;
        const inK = Math.min(1, t / 10), outK = Math.min(1, M.t / 10);
        const k = Math.min(inK, outK);
        const bw = Math.round(VIEW_W * k);
        const by = 48;
        px(ctx, Math.round(VIEW_W / 2 - bw / 2), by - 1, bw, 15, C.ink);
        A.ditherFill(ctx, 0.5, Math.round(VIEW_W / 2 - bw / 2), by, bw, 13, '#3a1a1a');
        if (k > 0.9) text(ctx, M.text, VIEW_W / 2, by + 3, { color: C.goldHi, align: 'center' });
      }
    }

    function drawIntroCard(ctx, def, t, len, lives, respawn) {
      if (respawn) {
        if (t > 44) return;
        const y = 98;
        icon(ctx, 'hood', VIEW_W / 2 - 14, y);
        text(ctx, '× ' + lives, VIEW_W / 2 - 4, y, { outline: C.ink });
        return;
      }
      const out = Math.max(0, t - (len - 18)) / 18;
      const bandH = 74;
      const y0 = 62;
      const w = Math.round(VIEW_W * (1 - out * out));
      if (w <= 0) return;
      const x0 = Math.round(VIEW_W / 2 - w / 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, w, VIEW_H);
      ctx.clip();
      px(ctx, 0, y0, VIEW_W, bandH, '#000000');
      A.ditherFill(ctx, 0.5, 0, y0 - 4, VIEW_W, 4, '#000000');
      A.ditherFill(ctx, 0.5, 0, y0 + bandH, VIEW_W, 4, '#000000');
      text(ctx, 'WORLD ' + def.id, VIEW_W / 2, y0 + 8, { color: C.dim, align: 'center' });
      const logo = F.logo(def.name, 2, { fill: C.gold, light: C.goldHi, dark: '#b5702b', outline: C.ink, depth: 1 });
      ctx.drawImage(logo, Math.round(VIEW_W / 2 - logo.width / 2), y0 + 20);
      text(ctx, def.blurb.toUpperCase(), VIEW_W / 2, y0 + 42, { color: C.dim, align: 'center' });
      icon(ctx, 'hood', VIEW_W / 2 - 12, y0 + 58);
      text(ctx, '× ' + lives, VIEW_W / 2 - 2, y0 + 58, { color: C.text });
      ctx.restore();
    }

    // ---------- toasts ----------
    function toast(msg, isErr) {
      ui.toastMsg = msg; ui.toastT = 150; ui.toastErr = !!isErr;
      announce(msg);
    }
    function drawToast(ctx) {
      if (!ui.toastMsg || ui.toastT <= 0) return;
      const w = F.measure(ui.toastMsg) + 14;
      const x = Math.round(VIEW_W / 2 - w / 2);
      const k = Math.min(1, ui.toastT / 10, (150 - ui.toastT) / 6);
      const y = Math.round(VIEW_H - 4 - 15 * k);
      px(ctx, x, y, w, 13, C.ink);
      px(ctx, x + 1, y + 1, w - 2, 11, ui.toastErr ? '#5a1a22' : C.panel2);
      text(ctx, ui.toastMsg, VIEW_W / 2, y + 3, { color: ui.toastErr ? '#ffb0a0' : C.text, align: 'center' });
    }

    // ---------- navigation ----------
    function refreshItems() {
      const def = S[ui.current];
      ui.items = def ? def.items(ui.data) : [];
      if (ui.sel >= ui.items.length) ui.sel = Math.max(0, ui.items.length - 1);
    }
    function firstEnabled() {
      for (let i = 0; i < ui.items.length; i++) if (!(ui.items[i].disabled && ui.items[i].disabled())) return i;
      return 0;
    }
    function open(name, data) {
      ui.current = name;
      ui.data = data || null;
      ui.t = 0;
      ui.confirmQuit = false;
      ui.hoverBtn = null;
      refreshItems();
      ui.sel = name === 'worlds' ? Math.max(0, Math.min(ui.items.length - 1, (api.unlocked || 1) - 1)) : firstEnabled();
      if (name === 'scores') refreshScores();
      if (name === 'tally') { ui.tally = { step: 0, k: 0, done: false }; }
      if (name === 'login') { ui.authMsg = ''; ui.authErr = false; }
      const labels = { title: 'Title screen', worlds: 'Select a world', scores: 'High scores', options: 'Options', controls: 'How to play', login: 'Player', pause: 'Paused', tally: 'World clear', gameover: 'Game over', victory: 'You win' };
      announce((labels[name] || name) + (ui.items[ui.sel] ? '. ' + ui.items[ui.sel].label : ''));
    }
    function push(name) {
      ui.stack.push({ name: ui.current, data: ui.data, sel: ui.sel });
      sfx('menuSelect');
      open(name);
    }
    function pop() {
      endEdit(true);
      const prev = ui.stack.pop();
      if (!prev) return;
      open(prev.name, prev.data);
      ui.sel = prev.sel;
      refreshItems();
    }
    function back() {
      const def = S[ui.current];
      if (!def) return;
      sfx('menuBack');
      def.back();
    }
    function close() {
      endEdit(false);
      ui.current = null;
      ui.stack = [];
    }
    function move(d) {
      const n = ui.items.length;
      if (!n) return;
      let i = ui.sel;
      for (let k = 0; k < n; k++) {
        i = (i + d + n) % n;
        if (!(ui.items[i].disabled && ui.items[i].disabled()) || ui.current === 'worlds') break;
      }
      if (i !== ui.sel) { ui.sel = i; sfx('menuMove'); announce(ui.items[i].label + (ui.items[i].value ? ' ' + ui.items[i].value() : '')); }
    }
    function activate() {
      const def = S[ui.current];
      if (def && def.ok) { def.ok(); return; }
      const it = ui.items[ui.sel];
      if (!it) return;
      if (it.disabled && it.disabled()) { sfx('bump'); return; }
      if (it.value) sfx('toggle'); else if (!it.label.startsWith('START') && it.label !== 'BACK') sfx('menuSelect');
      it.act();
      refreshItems();
      if (it.value) announce(it.label + ' ' + it.value());
    }

    function nav(k) {
      if (!ui.current || ui.editing) return;
      ui.confirmQuit = ui.confirmQuit && k === 'ok';
      if (ui.current === 'pause') refreshItems();
      if (ui.current === 'scores' && (k === 'up' || k === 'down')) { ui.scoreScroll += k === 'up' ? -1 : 1; return; }
      if (k === 'up') move(-1);
      else if (k === 'down') move(1);
      else if (k === 'left' || k === 'right') {
        const it = ui.items[ui.sel];
        if (it && it.value) { sfx('toggle'); it.act(); refreshItems(); announce(it.label + ' ' + it.value()); }
        else if (ui.current === 'worlds' || ui.current === 'gameover' || ui.current === 'victory') move(k === 'left' ? -1 : 1);
      } else if (k === 'ok') activate();
      else if (k === 'back') back();
    }

    function key(ev) {
      if (!ui.current) return false;
      const c = ev.code;
      const map = {
        ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
        Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', KeyZ: 'ok', KeyK: 'ok',
        Escape: 'back', Backspace: 'back', KeyX: 'back',
      };
      if (c === 'KeyR' && ui.current === 'scores') { refreshScores(); return true; }
      const k = map[c];
      if (!k) return false;
      if (ev.repeat && (k === 'ok' || k === 'back')) return true;
      nav(k);
      return true;
    }

    function pointer(type, x, y) {
      if (!ui.current || ui.editing) return;
      const hit = ui.hits.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h);
      if (type === 'move') {
        ui.hoverBtn = hit && hit.btn ? hit.btn : null;
        if (hit && hit.i != null && hit.i !== ui.sel && ui.items[hit.i]) {
          const it = ui.items[hit.i];
          if (!(it.disabled && it.disabled()) || ui.current === 'worlds') { ui.sel = hit.i; sfx('menuMove'); }
        }
        canvas.style.cursor = hit ? 'pointer' : '';
        return;
      }
      if (hit && hit.act) { hit.act(); return; }
      if (hit && hit.i != null) {
        if (ui.current === 'worlds' && ui.sel !== hit.i) { ui.sel = hit.i; sfx('menuMove'); return; }
        ui.sel = hit.i;
        activate();
        return;
      }
      if (ui.current === 'tally') activate();
    }

    function wheel(dy) {
      if (ui.current === 'scores') ui.scoreScroll += dy > 0 ? 1 : -1;
    }

    // ---------- account ----------
    async function doSignIn() {
      if (ui.authBusy) return;
      ui.authBusy = true; ui.authMsg = 'OPENING GOOGLE SIGN-IN…'; ui.authErr = false;
      try {
        const u = await Board.signIn();
        ui.authMsg = u ? 'SIGNED IN. RUNS NOW GO GLOBAL.' : '';
      } catch (e) {
        ui.authMsg = (e && e.message) || 'SIGN-IN FAILED'; ui.authErr = true;
      }
      ui.authBusy = false;
      if (ui.current === 'login') refreshItems();
    }
    async function doSignOut() {
      if (ui.authBusy) return;
      ui.authBusy = true;
      try { await Board.signOut(); ui.authMsg = 'SIGNED OUT.'; ui.authErr = false; }
      catch (e) { ui.authMsg = (e && e.message) || 'SIGN-OUT FAILED'; ui.authErr = true; }
      ui.authBusy = false;
      if (ui.current === 'login') { refreshItems(); ui.sel = 0; }
    }
    function startEdit() {
      if (!nameInput || !Board) return;
      ui.editing = true;
      nameInput.value = Board.getGuestName() === 'GUEST' ? '' : Board.getGuestName();
      nameInput.focus();
      try { nameInput.setSelectionRange(nameInput.value.length, nameInput.value.length); } catch (e) { /* ignore */ }
    }
    function endEdit(commit) {
      if (!ui.editing) return;
      ui.editing = false;
      if (commit && Board) {
        const n = Board.setGuestName(nameInput.value);
        toast('NAME SET: ' + n);
      }
      if (document.activeElement === nameInput) nameInput.blur();
      refreshItems();
    }
    if (nameInput) {
      nameInput.addEventListener('input', () => {
        const clean = nameInput.value.toUpperCase().replace(/[^A-Z0-9 \-.!_]/g, '').slice(0, 12);
        if (clean !== nameInput.value) nameInput.value = clean;
      });
      nameInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); endEdit(true); sfx('menuSelect'); }
        else if (ev.key === 'Escape') { ev.preventDefault(); endEdit(false); sfx('menuBack'); }
        ev.stopPropagation();
      });
      nameInput.addEventListener('blur', () => endEdit(true));
    }

    async function refreshScores() {
      if (!Board) { ui.scores = { loading: false, source: 'local', entries: [], error: 'LEADERBOARD UNAVAILABLE' }; return; }
      if (ui.scores && ui.scores.loading) return;
      ui.scores = { loading: true, entries: [] };
      ui.scoreScroll = 0;
      try {
        const res = await Board.fetchTop(50);
        ui.scores = { loading: false, source: res.source, entries: res.entries || [], error: res.error || null };
        announce('High scores, ' + ui.scores.entries.length + ' entries');
      } catch (e) {
        ui.scores = { loading: false, source: 'local', entries: [], error: (e && e.message) || 'COULD NOT LOAD SCORES' };
      }
    }

    // ---------- frame hooks ----------
    function update() {
      ui.t++;
      if (ui.toastT > 0) ui.toastT--;
      const playing = ['play', 'intro', 'dying', 'clear', 'victoryAnim'].includes(G.state);
      document.body.classList.toggle('playing', playing);
      if (ui.current === 'tally' && ui.tally && !ui.tally.done && ui.t > 16) {
        const T = ui.tally;
        T.k = Math.min(1, T.k + 1 / 28);
        if (ui.t % 3 === 0) sfx('tick');
        if (T.k >= 1) {
          T.step++; T.k = 0;
          if (T.step > 3) { T.done = true; sfx('tallyEnd'); }
        }
      }
    }

    function draw(ctx) {
      ui.hits = [];
      if (ui.current && S[ui.current]) {
        if (ui.current === 'pause' || ui.current === 'login') refreshItems();
        S[ui.current].draw(ctx);
      }
      drawToast(ctx);
    }

    function authChanged(s) {
      ui.auth = { status: s.status, user: s.user, error: s.error };
      if (ui.current === 'login' || ui.current === 'title') refreshItems();
    }

    function toggleMute() {
      const anyOn = Sound.musicOn() || Sound.sfxOn();
      Sound.setMusicOn(!anyOn);
      Sound.setSfxOn(!anyOn);
      if (!anyOn && G.state === 'title') Sound.music('title');
      if (!anyOn && (G.state === 'play' || G.state === 'pause') && G.def) Sound.music(G.bossActive ? 'boss' : G.def.music);
      toast(anyOn ? 'SOUND OFF  (M)' : 'SOUND ON');
      if (ui.current) refreshItems();
    }

    Object.assign(ui, {
      open, close, nav, key, pointer, wheel, update, draw, drawHud, drawIntroCard, toast, authChanged, toggleMute,
      isOpen: () => !!ui.current,
    });
    return ui;
  }

  window.UI = { create };
})();
