/* =========================================================
   audio.js — the game's synth. Pulse waves with real duty
   cycles, a stepped triangle bass, LFSR noise for drums and
   grit, and a four-channel step sequencer. Every melody and
   jingle here was written for this game.
   No audio files. Exposes window.Sound.
   ========================================================= */
(function () {
  'use strict';

  const PREFS_KEY = 'spd.audio';
  const LEGACY_MUTE_KEY = 'spd.muted';
  const prefs = { music: true, sfx: true };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) Object.assign(prefs, JSON.parse(raw));
    else if (localStorage.getItem(LEGACY_MUTE_KEY) === '1') { prefs.music = false; prefs.sfx = false; }
  } catch (e) { /* storage blocked */ }
  const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ } };

  const MUSIC_VOL = 0.26;
  const DUCK_VOL = 0.07;
  let ctx = null;
  let master, sfxBus, musicBus, echoIn;
  let whiteBuf, metalBuf;
  const waves = {};
  let ducked = false;

  // ---------- context ----------
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { console.warn('[audio] AudioContext unavailable:', e); return null; }
      master = ctx.createGain();
      master.gain.value = 0.85;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.12;
      // A gentle low-pass takes the fizz off raw pulse waves.
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 9000;
      master.connect(tone).connect(comp).connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = prefs.sfx ? 0.55 : 0;
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = prefs.music ? MUSIC_VOL : 0;
      musicBus.connect(master);
      // Shared feedback echo (cave lead, checkpoint bell)
      echoIn = ctx.createGain();
      const d = ctx.createDelay(1);
      d.delayTime.value = 0.27;
      const fb = ctx.createGain();
      fb.gain.value = 0.38;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2200;
      echoIn.connect(d);
      d.connect(damp).connect(fb).connect(d);
      damp.connect(musicBus);

      // Pulse waves at 12.5%, 25% and 50% duty, built from Fourier series.
      for (const duty of [0.125, 0.25, 0.5]) {
        const n = 48;
        const re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
        waves['p' + duty] = ctx.createPeriodicWave(re, im);
      }
      // A 16-step quantised triangle (the gritty chip bass sound).
      {
        const N = 32, samples = [];
        for (let i = 0; i < N; i++) { const ph = i / N; const tri = ph < 0.5 ? -1 + 4 * ph : 3 - 4 * ph; samples.push(Math.round(tri * 7.5) / 7.5); }
        const n = 32, re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) {
          let a = 0, b = 0;
          for (let i = 0; i < N; i++) { a += samples[i] * Math.cos((2 * Math.PI * k * i) / N); b += samples[i] * Math.sin((2 * Math.PI * k * i) / N); }
          re[k] = (2 / N) * a; im[k] = (2 / N) * b;
        }
        waves.tri = ctx.createPeriodicWave(re, im);
      }
      // Noise: long-period LFSR (hiss) and short-period LFSR (metallic buzz).
      whiteBuf = lfsrBuffer(false);
      metalBuf = lfsrBuffer(true);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function lfsrBuffer(short) {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let reg = 1;
    const hold = 3; // samples per shift: keeps the grain chunky
    let v = 1;
    for (let i = 0; i < len; i++) {
      if (i % hold === 0) {
        const bit = (reg ^ (reg >> (short ? 6 : 1))) & 1;
        reg = (reg >> 1) | (bit << 14);
        v = (reg & 1) ? 1 : -1;
      }
      data[i] = v;
    }
    return buf;
  }

  // ---------- voices ----------
  // wave: 'p0.125' | 'p0.25' | 'p0.5' | 'tri' | 'sine' | 'sawtooth'
  function tone(o) {
    const c = ensure();
    if (!c) return;
    const t0 = (o.when != null ? o.when : c.currentTime) + (o.delay || 0);
    const dur = o.dur || 0.1;
    const osc = c.createOscillator();
    const g = c.createGain();
    const w = o.wave || 'p0.5';
    if (waves[w]) osc.setPeriodicWave(waves[w]); else osc.type = w;
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + (o.slideT || dur));
    if (o.detune) osc.detune.setValueAtTime(o.detune, t0);
    if (o.vib) {
      const lfo = c.createOscillator();
      const lg = c.createGain();
      lfo.frequency.value = o.vibRate || 6;
      lg.gain.setValueAtTime(0, t0);
      lg.gain.linearRampToValueAtTime(o.vib, t0 + Math.min(0.18, dur * 0.5));
      lfo.connect(lg).connect(osc.frequency);
      lfo.start(t0); lfo.stop(t0 + dur + 0.05);
    }
    const vol = o.vol || 0.2;
    const atk = o.attack || 0.003;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    if (o.sustain) {
      // flat-ish note with a short release (music)
      g.gain.setValueAtTime(vol, Math.max(t0 + atk, t0 + dur - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    } else {
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    }
    osc.connect(g).connect(o.bus || sfxBus);
    if (o.echo) g.connect(echoIn);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(o) {
    const c = ensure();
    if (!c) return;
    const t0 = (o.when != null ? o.when : c.currentTime) + (o.delay || 0);
    const dur = o.dur || 0.1;
    const src = c.createBufferSource();
    src.buffer = o.metal ? metalBuf : whiteBuf;
    src.loop = true;
    if (o.rate) src.playbackRate.setValueAtTime(o.rate, t0);
    if (o.rateEnd) src.playbackRate.exponentialRampToValueAtTime(o.rateEnd, t0 + dur);
    const f = c.createBiquadFilter();
    f.type = o.filter || 'lowpass';
    f.frequency.setValueAtTime(o.freq || 4000, t0);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t0 + dur);
    if (o.q) f.Q.value = o.q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t0 + (o.attack || 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(o.bus || sfxBus);
    src.start(t0, Math.random() * 0.8);
    src.stop(t0 + dur + 0.02);
  }

  // ---------- notes ----------
  const SEMI = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  function nf(name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) return 0;
    const s = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (parseInt(m[3], 10) - 4) * 12;
    return 440 * Math.pow(2, s / 12);
  }
  // Play a list of notes in sequence; null = rest.
  function seq(notes, step, o) {
    notes.forEach((n, i) => { if (n) tone(Object.assign({ freq: nf(n), dur: step * 1.05, delay: i * step }, o)); });
  }

  // ---------- sound effects ----------
  const SFX = {
    // movement
    jump() {
      tone({ wave: 'p0.25', freq: 210, slide: 560, slideT: 0.09, dur: 0.13, vol: 0.13 });
      tone({ wave: 'p0.125', freq: 420, slide: 1120, slideT: 0.09, dur: 0.1, vol: 0.04, delay: 0.004 });
    },
    bigJump() { tone({ wave: 'p0.25', freq: 160, slide: 900, slideT: 0.2, dur: 0.24, vol: 0.14, vib: 30, vibRate: 18 }); },
    step() { noise({ dur: 0.025, vol: 0.05, filter: 'bandpass', freq: 1400 + Math.random() * 900, q: 1.4 }); },
    land(vy) {
      const k = Math.min(1, ((vy || 4) - 3) / 4);
      noise({ dur: 0.07 + k * 0.06, vol: 0.1 + k * 0.12, freq: 900, freqEnd: 140 });
      tone({ wave: 'tri', freq: 120, slide: 55, dur: 0.08, vol: 0.12 + k * 0.15 });
    },
    skid() { noise({ dur: 0.16, vol: 0.09, filter: 'highpass', freq: 2600, freqEnd: 1200, attack: 0.01 }); },
    // pickups
    coin() {
      seq(['C6', 'E6'], 0.028, { wave: 'p0.125', vol: 0.13 });
      tone({ wave: 'p0.125', freq: nf('G6'), dur: 0.22, vol: 0.12, delay: 0.056, vib: 14, vibRate: 11 });
      tone({ wave: 'p0.5', freq: nf('G7'), dur: 0.05, vol: 0.02, delay: 0.056 });
    },
    rune() {
      tone({ wave: 'tri', freq: 330, slide: 165, dur: 0.07, vol: 0.3 });
      noise({ dur: 0.04, vol: 0.12, filter: 'bandpass', freq: 1800, q: 3 });
    },
    oneUp() { seq(['G5', 'B5', 'D6', 'G6', null, 'A6'], 0.055, { wave: 'p0.25', vol: 0.12 }); tone({ wave: 'p0.125', freq: nf('B6'), dur: 0.3, vol: 0.08, delay: 0.33, vib: 12, vibRate: 9 }); },
    checkpoint() {
      seq(['D5', 'A5', 'D6'], 0.07, { wave: 'tri', vol: 0.3, echo: true });
      tone({ wave: 'p0.125', freq: nf('F#6'), dur: 0.5, vol: 0.06, delay: 0.21, echo: true, vib: 8 });
    },
    // combat
    stomp() {
      tone({ wave: 'p0.5', freq: 380, slide: 95, dur: 0.1, vol: 0.16 });
      noise({ dur: 0.06, vol: 0.2, freq: 1600, freqEnd: 300 });
    },
    stompStep() { tone({ wave: 'tri', freq: 180, slide: 90, dur: 0.06, vol: 0.2 }); },
    stompCombo(n) {
      const semis = [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, Math.max(0, (n || 2) - 2))];
      const f = nf('E5') * Math.pow(2, semis / 12);
      tone({ wave: 'p0.125', freq: f, dur: 0.12, vol: 0.1, delay: 0.03 });
      tone({ wave: 'p0.125', freq: f * 1.5, dur: 0.16, vol: 0.08, delay: 0.07 });
    },
    bump() { tone({ wave: 'tri', freq: 150, slide: 80, dur: 0.09, vol: 0.32 }); noise({ dur: 0.04, vol: 0.06, freq: 600 }); },
    brick() {
      noise({ dur: 0.22, vol: 0.3, freq: 3200, freqEnd: 260 });
      noise({ dur: 0.12, vol: 0.18, metal: true, freq: 2400, freqEnd: 400, delay: 0.02 });
      tone({ wave: 'tri', freq: 140, slide: 50, dur: 0.14, vol: 0.25 });
    },
    hurt() {
      tone({ wave: 'p0.25', freq: 520, slide: 130, dur: 0.24, vol: 0.14, vib: 40, vibRate: 22 });
      tone({ wave: 'p0.5', freq: 510, slide: 125, dur: 0.24, vol: 0.06, detune: 25 });
      noise({ dur: 0.1, vol: 0.12, freq: 2000, freqEnd: 300 });
    },
    die() {
      // a hop, then the air goes out
      seq(['C5', 'G5'], 0.07, { wave: 'p0.25', vol: 0.14 });
      tone({ wave: 'p0.25', freq: nf('F5'), slide: nf('C3'), slideT: 0.9, dur: 0.95, vol: 0.13, delay: 0.2, vib: 18, vibRate: 7 });
      tone({ wave: 'tri', freq: nf('F3'), slide: nf('C2'), slideT: 0.9, dur: 0.95, vol: 0.22, delay: 0.2 });
    },
    swoop() { tone({ wave: 'p0.125', freq: 1500, slide: 420, dur: 0.32, vol: 0.06, vib: 50, vibRate: 14 }); },
    clank() {
      noise({ dur: 0.12, vol: 0.22, metal: true, filter: 'bandpass', freq: 2600, q: 4 });
      tone({ wave: 'p0.5', freq: 870, dur: 0.12, vol: 0.06 });
      tone({ wave: 'p0.5', freq: 1270, dur: 0.1, vol: 0.04 });
    },
    // world
    creak() { tone({ wave: 'sawtooth', freq: 92, slide: 70, dur: 0.22, vol: 0.06, vib: 6, vibRate: 30 }); },
    crumble() { noise({ dur: 0.32, vol: 0.22, freq: 1000, freqEnd: 110 }); tone({ wave: 'tri', freq: 90, slide: 45, dur: 0.2, vol: 0.18 }); },
    fireball() { noise({ dur: 0.18, vol: 0.14, filter: 'bandpass', freq: 700, freqEnd: 2600, q: 2 }); },
    barrel() { tone({ wave: 'tri', freq: 105, slide: 66, dur: 0.11, vol: 0.28 }); noise({ dur: 0.05, vol: 0.06, freq: 500 }); },
    drip() { tone({ wave: 'sine', freq: 1500, slide: 600, dur: 0.1, vol: 0.12 }); tone({ wave: 'sine', freq: 2200, slide: 1500, dur: 0.05, vol: 0.04, delay: 0.09 }); },
    wind() { noise({ dur: 1.3, vol: 0.09, filter: 'bandpass', freq: 380, freqEnd: 1500, q: 1.2, attack: 0.3 }); },
    lava() { noise({ dur: 0.45, vol: 0.12, freq: 340, freqEnd: 90 }); tone({ wave: 'sine', freq: 70, slide: 40, dur: 0.35, vol: 0.1 }); },
    flag() {
      tone({ wave: 'p0.25', freq: 260, slide: 1040, slideT: 0.45, dur: 0.5, vol: 0.1 });
      seq(['E6', 'B6', 'E7'], 0.05, { wave: 'p0.125', vol: 0.05, delay: 0.45 });
    },
    // boss
    bossHit() {
      tone({ wave: 'sawtooth', freq: 170, slide: 38, dur: 0.42, vol: 0.24 });
      noise({ dur: 0.3, vol: 0.3, freq: 1600, freqEnd: 90 });
      noise({ dur: 0.18, vol: 0.14, metal: true, filter: 'bandpass', freq: 1800, q: 3 });
    },
    bossRoar() {
      tone({ wave: 'sawtooth', freq: 82, slide: 52, dur: 0.95, vol: 0.22, vib: 9, vibRate: 11 });
      tone({ wave: 'p0.25', freq: 123, slide: 78, dur: 0.95, vol: 0.08, vib: 9, vibRate: 13 });
      noise({ dur: 0.9, vol: 0.16, freq: 700, freqEnd: 150, attack: 0.08 });
    },
    shockwave() { tone({ wave: 'tri', freq: 72, slide: 34, dur: 0.48, vol: 0.42 }); noise({ dur: 0.38, vol: 0.26, freq: 520, freqEnd: 60 }); },
    explosion() { noise({ dur: 0.65, vol: 0.36, freq: 1900, freqEnd: 55 }); tone({ wave: 'tri', freq: 90, slide: 30, dur: 0.5, vol: 0.3 }); },
    firework() {
      noise({ dur: 0.08, vol: 0.06, filter: 'highpass', freq: 3000 });
      noise({ dur: 0.55, vol: 0.18, freq: 3200, freqEnd: 180, delay: 0.08 });
      tone({ wave: 'p0.125', freq: 900 + Math.random() * 900, slide: 260, dur: 0.4, vol: 0.04, delay: 0.08 });
    },
    // interface
    menuMove() { tone({ wave: 'p0.125', freq: 1180, dur: 0.035, vol: 0.07 }); },
    menuSelect() { seq(['A5', 'E6'], 0.04, { wave: 'p0.25', vol: 0.08 }); },
    menuBack() { seq(['E6', 'A5'], 0.04, { wave: 'p0.25', vol: 0.07 }); },
    toggle() { tone({ wave: 'p0.25', freq: 990, dur: 0.05, vol: 0.08 }); tone({ wave: 'p0.25', freq: 1320, dur: 0.05, vol: 0.06, delay: 0.035 }); },
    confirm() {
      seq(['D5', 'A5', 'D6'], 0.045, { wave: 'p0.25', vol: 0.1 });
      tone({ wave: 'tri', freq: nf('D3'), dur: 0.2, vol: 0.25 });
    },
    pause() { seq(['B5', 'F#5', 'B5'], 0.05, { wave: 'p0.125', vol: 0.09 }); },
    tick() { tone({ wave: 'p0.125', freq: 1700, dur: 0.018, vol: 0.05 }); },
    tallyEnd() { seq(['G5', 'D6'], 0.05, { wave: 'p0.25', vol: 0.1 }); },
    // jingles
    levelClear() {
      const s = 0.1;
      seq(['G4', 'C5', 'E5', 'G5', null, 'F5', 'A5', 'C6', null, 'B5', null, 'D6', 'C6'], s, { wave: 'p0.25', vol: 0.12, sustain: true });
      seq(['E4', 'G4', 'C5', 'E5', null, 'C5', 'F5', 'A5', null, 'G5', null, 'B5', 'G5'], s, { wave: 'p0.125', vol: 0.05, sustain: true });
      seq(['C3', null, 'G3', null, 'F3', null, 'C4', null, 'G3', null, 'G2', null, 'C3'], s, { wave: 'tri', vol: 0.3, sustain: true });
      noise({ dur: 0.6, vol: 0.05, filter: 'highpass', freq: 6000, delay: 1.2, attack: 0.05 });
    },
    gameOver() {
      const s = 0.2;
      seq(['E5', null, 'D5', null, 'C5', 'B4', null, 'A4', null, null, 'G#4', 'A4'], s, { wave: 'p0.25', vol: 0.11, sustain: true, vib: 6 });
      seq(['A2', null, null, null, 'F2', null, null, null, 'E2', null, null, 'A2'], s, { wave: 'tri', vol: 0.3, sustain: true });
    },
    victory() {
      const s = 0.13;
      seq(['C5', null, 'C5', 'D5', 'E5', null, 'G5', null, 'F5', 'E5', 'D5', null, 'E5', 'G5', 'C6', null, null, null], s, { wave: 'p0.25', vol: 0.12, sustain: true });
      seq(['G4', null, 'G4', 'B4', 'C5', null, 'E5', null, 'D5', 'C5', 'B4', null, 'C5', 'E5', 'G5', null, null, null], s, { wave: 'p0.125', vol: 0.05, sustain: true });
      seq(['C3', null, 'G3', null, 'A2', null, 'E3', null, 'F2', null, 'G2', null, 'C3', 'G3', 'C4', null, null, null], s, { wave: 'tri', vol: 0.3, sustain: true });
    },
  };

  // =========================================================
  // MUSIC
  // Tracks are 8th-note steps: a note, '-' rest, '~' hold, '|' bar line (ignored).
  // arp: chord names cycled as fast 3-note arpeggios. drums: k kick, s snare,
  // h hat, o open hat, '-' rest. Songs loop their section order.
  // =========================================================
  const CHORDS = {
    C: [0, 4, 7], Cm: [0, 3, 7], D: [2, 6, 9], Dm: [2, 5, 9], E: [4, 8, 11], Em: [4, 7, 11], F: [5, 9, 12], Fm: [5, 8, 12],
    G: [7, 11, 14], Gm: [7, 10, 14], A: [9, 13, 16], Am: [9, 12, 16], B: [11, 15, 18], Bm: [11, 14, 18], Bb: [10, 14, 17], Ab: [8, 12, 15],
  };

  const SONGS = {
    // The courier's theme: D mixolydian, unhurried
    title: {
      bpm: 116, lead: 'p0.25', leadVol: 0.12,
      sections: {
        A: {
          lead: 'A4 ~ D5 ~ E5 F#5 ~ E5 | G5 ~ ~ E5 C5 ~ D5 ~ | B4 ~ D5 G5 ~ F#5 E5 D5 | A4 ~ ~ ~ - - F#4 G4 | A4 ~ D5 ~ E5 F#5 ~ A5 | G5 ~ E5 ~ G5 ~ C6 ~ | B5 ~ A5 F#5 D5 ~ B4 ~ | C#5 ~ E5 ~ A5 ~ ~ ~',
          bass: 'D2 ~ D3 - A2 ~ D3 - | C2 ~ C3 - G2 ~ C3 - | G2 ~ G3 - D3 ~ G3 - | D2 ~ D3 - A2 ~ A2 - | D2 ~ D3 - A2 ~ D3 - | C2 ~ C3 - G2 ~ C3 - | B1 ~ B2 - F#2 ~ B2 - | A1 ~ A2 - E2 ~ A2 C#3',
          arp: 'D ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | D ~ ~ ~ ~ ~ ~ ~ | D ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~ | Bm ~ ~ ~ ~ ~ ~ ~ | A ~ ~ ~ ~ ~ ~ ~',
          drums: 'k - h - s - h - | k - h k s - h - | k - h - s - h - | k - h k s - s h | k - h - s - h - | k - h k s - h - | k - h - s - h - | k - h k s s s o',
        },
      },
      order: 'A',
    },
    // Grassland: bouncy G major
    overworld: {
      bpm: 144, lead: 'p0.25', leadVol: 0.12, swing: 0.08,
      sections: {
        A: {
          lead: 'D5 - G5 - B5 ~ A5 G5 | E5 ~ ~ G5 - E5 D5 - | C5 - E5 - G5 ~ A5 G5 | F#5 ~ ~ ~ A5 - F#5 - | D5 - G5 - B5 ~ D6 B5 | C6 ~ B5 ~ G5 ~ E5 ~ | E5 - G5 - F#5 - A5 - | G5 ~ ~ ~ - - D5 -',
          bass: 'G2 - D3 - G2 - D3 - | E2 - B2 - E2 - B2 - | C3 - G2 - C3 - G2 - | D3 - A2 - D3 - F#2 - | G2 - D3 - G2 - D3 - | E2 - B2 - E2 - B2 - | C3 - G2 - D3 - A2 - | G2 - D3 - G2 - - -',
          arp: 'G ~ ~ ~ ~ ~ ~ ~ | Em ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~ | D ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | Em ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ D ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~',
          drums: 'k - h - s - h k | k - h - s - h - | k - h - s - h k | k - h - s h s - | k - h - s - h k | k - h - s - h - | k - h k s - h k | k - s - s s s o',
        },
        B: {
          lead: 'E5 ~ G5 ~ C6 ~ B5 A5 | A5 ~ ~ ~ F#5 ~ D5 ~ | D5 ~ F#5 ~ B5 ~ A5 F#5 | G5 ~ ~ ~ E5 ~ ~ ~ | E5 G5 C6 ~ E6 ~ D6 C6 | D6 ~ ~ ~ A5 ~ F#5 ~ | G5 ~ B5 ~ D6 ~ B5 ~ | G5 ~ ~ ~ - - D5 -',
          bass: 'C3 - G3 - C3 - G3 - | D3 - A3 - D3 - A2 - | B2 - F#3 - B2 - F#3 - | E2 - B2 - E3 - B2 - | C3 - G3 - C3 - G3 - | D3 - A3 - D3 - A2 - | G2 - D3 - G2 - D3 - | G2 - D3 - G2 - - -',
          arp: 'C ~ ~ ~ ~ ~ ~ ~ | D ~ ~ ~ ~ ~ ~ ~ | Bm ~ ~ ~ ~ ~ ~ ~ | Em ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~ | D ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~',
          drums: 'k - h - s - h - | k - h k s - h - | k - h - s - h - | k - h k s - h - | k - h - s - h - | k - h k s - h - | k - h - s - h k | k - s - s s s o',
        },
      },
      order: 'AABA',
    },
    // Crystal Cavern: slow A minor, triangle lead through the echo
    cave: {
      bpm: 92, lead: 'tri', leadVol: 0.26, echo: true, arpVol: 0.025,
      sections: {
        A: {
          lead: 'E5 ~ ~ ~ A5 ~ ~ ~ | G5 ~ E5 ~ D5 ~ ~ ~ | C5 ~ ~ ~ F5 ~ E5 ~ | C5 ~ ~ ~ - - - - | D5 ~ ~ ~ G5 ~ ~ ~ | B5 ~ A5 ~ G5 ~ ~ ~ | E5 ~ ~ ~ B4 ~ ~ ~ | G#4 ~ ~ ~ - - B4 -',
          bass: 'A2 ~ ~ ~ ~ ~ ~ ~ | A2 ~ ~ ~ E2 ~ ~ ~ | F2 ~ ~ ~ ~ ~ ~ ~ | F2 ~ ~ ~ C3 ~ ~ ~ | G2 ~ ~ ~ ~ ~ ~ ~ | G2 ~ ~ ~ D3 ~ ~ ~ | E2 ~ ~ ~ ~ ~ ~ ~ | E2 ~ ~ ~ B2 ~ ~ ~',
          arp: 'Am ~ ~ ~ ~ ~ ~ ~ | Am ~ ~ ~ ~ ~ ~ ~ | F ~ ~ ~ ~ ~ ~ ~ | F ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | Em ~ ~ ~ ~ ~ ~ ~ | E ~ ~ ~ ~ ~ ~ ~',
          drums: 'k - - - h - - - | - - - - h - - - | k - - - h - - - | - - - - h - - h | k - - - h - - - | - - - - h - - - | k - - - h - - - | - - - - h - h -',
        },
      },
      order: 'A',
    },
    // Sky Kingdom: F lydian, the raised fourth keeps it floating
    sky: {
      bpm: 126, lead: 'p0.125', leadVol: 0.14, swing: 0.06,
      sections: {
        A: {
          lead: 'C5 ~ F5 ~ A5 ~ G5 A5 | B5 ~ ~ ~ G5 ~ D5 ~ | E5 ~ A5 ~ C6 ~ B5 A5 | G5 ~ ~ ~ E5 ~ C5 ~ | F5 ~ A5 ~ C6 ~ D6 C6 | B5 ~ D6 ~ B5 ~ G5 ~ | A5 ~ F5 ~ D5 ~ F5 ~ | E5 ~ ~ ~ G5 ~ ~ ~',
          bass: 'F2 - C3 - F3 - C3 - | G2 - D3 - G3 - D3 - | A2 - E3 - A3 - E3 - | C3 - G2 - C3 - E3 - | F2 - C3 - F3 - C3 - | G2 - D3 - G3 - D3 - | D3 - A2 - D3 - F3 - | C3 - G2 - C3 - - -',
          arp: 'F ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | Am ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~ | F ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | Dm ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~',
          drums: 'k - h - s - h - | k - h - s - h h | k - h - s - h - | k - h k s - h - | k - h - s - h - | k - h - s - h h | k - h - s - h - | k - h k s s h o',
        },
      },
      order: 'A',
    },
    // Lava Castle: D harmonic minor, driving
    lava: {
      bpm: 150, lead: 'p0.5', leadVol: 0.1,
      sections: {
        A: {
          lead: 'A4 ~ D5 ~ F5 ~ E5 D5 | C#5 ~ D5 ~ A4 ~ ~ ~ | Bb4 ~ D5 ~ F5 ~ G5 F5 | E5 ~ ~ ~ C#5 ~ A4 ~ | D5 F5 A5 ~ G5 F5 E5 F5 | D5 ~ ~ ~ A5 ~ ~ ~ | Bb5 ~ A5 G5 F5 ~ E5 D5 | C#5 ~ E5 ~ A5 ~ G5 E5',
          bass: 'D2 D2 D3 D2 D2 D3 D2 C3 | D2 D2 D3 D2 D2 D3 D2 A2 | Bb1 Bb1 Bb2 Bb1 Bb1 Bb2 Bb1 F2 | A1 A1 A2 A1 A1 A2 A1 C#2 | D2 D2 D3 D2 D2 D3 D2 C3 | D2 D2 D3 D2 D2 D3 D2 F2 | G1 G1 G2 G1 G1 G2 G1 Bb1 | A1 A1 A2 A1 A1 A2 C#2 E2',
          arp: 'Dm ~ ~ ~ ~ ~ ~ ~ | Dm ~ ~ ~ ~ ~ ~ ~ | Bb ~ ~ ~ ~ ~ ~ ~ | A ~ ~ ~ ~ ~ ~ ~ | Dm ~ ~ ~ ~ ~ ~ ~ | Dm ~ ~ ~ ~ ~ ~ ~ | Gm ~ ~ ~ ~ ~ ~ ~ | A ~ ~ ~ ~ ~ ~ ~',
          drums: 'k h s h k k s h | k h s h k k s h | k h s h k k s h | k h s h k s s s | k h s h k k s h | k h s h k k s h | k h s h k k s h | k s k s s s s o',
        },
      },
      order: 'A',
    },
    // Iron Fortress: E minor march
    fortress: {
      bpm: 128, lead: 'p0.25', leadVol: 0.11,
      sections: {
        A: {
          lead: 'E4 ~ ~ G4 ~ ~ B4 ~ | C5 ~ ~ ~ B4 ~ G4 ~ | E4 ~ ~ G4 ~ ~ B4 ~ | D#5 ~ ~ ~ F#5 ~ ~ ~ | E5 ~ ~ ~ D5 ~ B4 ~ | C5 ~ E5 ~ G5 ~ ~ ~ | A5 ~ G5 ~ E5 ~ C5 ~ | B4 ~ ~ ~ D#5 ~ F#5 ~',
          bass: 'E2 - E2 - E2 - G2 F#2 | C2 - C2 - C2 - E2 D2 | E2 - E2 - E2 - G2 F#2 | B1 - B1 - B1 - D#2 F#2 | E2 - E2 - E2 - G2 F#2 | C2 - C2 - C2 - E2 G2 | A1 - A1 - A1 - C2 E2 | B1 - B1 - B1 - B1 -',
          arp: 'Em ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~ | Em ~ ~ ~ ~ ~ ~ ~ | B ~ ~ ~ ~ ~ ~ ~ | Em ~ ~ ~ ~ ~ ~ ~ | C ~ ~ ~ ~ ~ ~ ~ | Am ~ ~ ~ ~ ~ ~ ~ | B ~ ~ ~ ~ ~ ~ ~',
          drums: 'k - s - k k s - | k - s - k k s - | k - s - k k s - | k - s s k s s s | k - s - k k s - | k - s - k k s - | k - s - k k s - | k s k s s s s o',
        },
      },
      order: 'A',
    },
    // The Kilnwarden: C minor, fast and heavy
    boss: {
      bpm: 168, lead: 'p0.5', leadVol: 0.1,
      sections: {
        A: {
          lead: 'C5 - C5 Eb5 - G5 - Eb5 | Ab5 ~ ~ ~ G5 ~ Eb5 ~ | F5 - F5 Bb5 - D5 - F5 | G5 ~ ~ ~ B4 ~ D5 ~ | C6 - Bb5 G5 - Eb5 - G5 | Ab5 ~ G5 ~ F5 ~ Eb5 ~ | F5 ~ Ab5 ~ C6 ~ B5 ~ | B5 ~ D6 ~ G5 ~ ~ ~',
          bass: 'C2 C2 C3 C2 C2 C3 C2 C3 | Ab1 Ab1 Ab2 Ab1 Ab1 Ab2 Ab1 Ab2 | Bb1 Bb1 Bb2 Bb1 Bb1 Bb2 Bb1 Bb2 | G1 G1 G2 G1 G1 G2 B1 D2 | C2 C2 C3 C2 C2 C3 C2 C3 | Ab1 Ab1 Ab2 Ab1 Ab1 Ab2 Ab1 Ab2 | F1 F1 F2 F1 F1 F2 Ab1 C2 | G1 G1 G2 G1 G1 G2 G1 G2',
          arp: 'Cm ~ ~ ~ ~ ~ ~ ~ | Ab ~ ~ ~ ~ ~ ~ ~ | Bb ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~ | Cm ~ ~ ~ ~ ~ ~ ~ | Ab ~ ~ ~ ~ ~ ~ ~ | Fm ~ ~ ~ ~ ~ ~ ~ | G ~ ~ ~ ~ ~ ~ ~',
          drums: 'k h s h k k s h | k h s h k k s h | k h s h k k s h | k h s h k s s s | k h s h k k s h | k h s h k k s h | k h s h k k s h | k s k s s s s o',
        },
      },
      order: 'A',
    },
  };

  function tokens(str) { return str.replace(/\|/g, ' ').trim().split(/\s+/); }
  function parseNotes(str) {
    const tk = tokens(str);
    const events = [];
    tk.forEach((t, i) => {
      if (t === '~') { if (events.length) events[events.length - 1].len++; }
      else if (t !== '-') events.push({ step: i, v: t, len: 1 });
    });
    return { events, length: tk.length };
  }
  const compiled = {};
  function compile(name) {
    if (compiled[name]) return compiled[name];
    const song = SONGS[name];
    const order = song.order.split('');
    const out = { song, steps: [], length: 0 };
    let offset = 0;
    for (const key of order) {
      const sec = song.sections[key];
      const lead = parseNotes(sec.lead), bass = parseNotes(sec.bass), arp = parseNotes(sec.arp || '');
      const drums = sec.drums ? tokens(sec.drums) : [];
      const len = lead.length;
      for (let i = 0; i < len; i++) out.steps.push({ lead: [], bass: [], arp: [], drum: drums[i] || '-' });
      for (const e of lead.events) out.steps[offset + e.step].lead.push(e);
      for (const e of bass.events) out.steps[offset + e.step].bass.push(e);
      for (const e of arp.events) out.steps[offset + e.step].arp.push(e);
      offset += len;
    }
    out.length = offset;
    compiled[name] = out;
    return out;
  }

  const music = { name: null, timer: null, nextTime: 0, step: 0, data: null };

  function scheduleStep(st, t, stepDur, song) {
    const bus = musicBus;
    for (const e of st.lead) {
      tone({ wave: song.lead, freq: nf(e.v), dur: stepDur * e.len * 0.92, vol: song.leadVol, when: t, bus, attack: 0.006, sustain: true, vib: e.len >= 3 ? 5 : 0, vibRate: 5.5, echo: song.echo });
      // a quiet detuned double makes the lead feel wider without a second melody
      if (!song.echo) tone({ wave: 'p0.125', freq: nf(e.v), dur: stepDur * e.len * 0.8, vol: song.leadVol * 0.22, when: t + 0.012, bus, sustain: true, detune: 8 });
    }
    for (const e of st.bass) tone({ wave: 'tri', freq: nf(e.v), dur: stepDur * e.len * 0.9, vol: 0.4, when: t, bus, attack: 0.005, sustain: true });
    for (const e of st.arp) {
      const iv = CHORDS[e.v];
      if (!iv) continue;
      const root = nf('C5');
      const total = stepDur * e.len;
      const tick = 1 / 40; // 3-note cycle at 40 notes per second
      const n = Math.floor(total / tick);
      for (let k = 0; k < n; k++) {
        tone({ wave: 'p0.125', freq: root * Math.pow(2, iv[k % 3] / 12), dur: tick * 0.95, vol: song.arpVol || 0.03, when: t + k * tick, bus, attack: 0.002, sustain: true });
      }
    }
    const d = st.drum;
    if (d === 'k') { tone({ wave: 'sine', freq: 140, slide: 42, dur: 0.11, vol: 0.55, when: t, bus }); noise({ dur: 0.02, vol: 0.08, freq: 1200, when: t, bus }); }
    else if (d === 's') { noise({ dur: 0.11, vol: 0.22, freq: 2400, freqEnd: 900, when: t, bus }); tone({ wave: 'tri', freq: 220, slide: 120, dur: 0.06, vol: 0.18, when: t, bus }); }
    else if (d === 'h') noise({ dur: 0.028, vol: 0.06, metal: true, filter: 'highpass', freq: 7000, when: t, bus });
    else if (d === 'o') noise({ dur: 0.16, vol: 0.06, metal: true, filter: 'highpass', freq: 6500, when: t, bus });
  }

  function scheduler() {
    if (!ctx || !music.data) return;
    const { song, steps, length } = music.data;
    const stepDur = 60 / song.bpm / 2;
    while (music.nextTime < ctx.currentTime + 0.14) {
      const s = music.step % length;
      // light swing: off-beats land a touch late
      const sw = s % 2 === 1 ? stepDur * (song.swing || 0) : 0;
      scheduleStep(steps[s], music.nextTime + sw, stepDur, song);
      music.nextTime += stepDur;
      music.step++;
    }
  }

  function playMusic(name) {
    if (music.name === name && music.timer) return;
    stopMusic();
    music.name = name;
    if (!prefs.music) return; // remembered, starts when music is switched on
    const c = ensure();
    if (!SONGS[name] || !c) return;
    music.data = compile(name);
    music.step = 0;
    music.nextTime = c.currentTime + 0.06;
    music.timer = setInterval(scheduler, 25);
    scheduler();
  }

  function stopMusic() {
    if (music.timer) clearInterval(music.timer);
    music.timer = null;
    music.data = null;
    music.name = null;
  }

  function setBus(bus, on, vol) {
    if (bus && ctx) bus.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, 0.03);
  }

  window.Sound = {
    unlock: ensure,
    play(name, arg) {
      if (!prefs.sfx) return;
      const fn = SFX[name];
      if (!fn || !ensure()) return;
      try { fn(arg); } catch (e) { console.warn('[audio] sfx failed:', name, e); }
    },
    music(name) { try { playMusic(name); } catch (e) { console.warn('[audio] music failed:', e); } },
    stopMusic,
    musicOn: () => prefs.music,
    sfxOn: () => prefs.sfx,
    setMusicOn(on) {
      prefs.music = !!on; savePrefs();
      setBus(musicBus, prefs.music, ducked ? DUCK_VOL : MUSIC_VOL);
      const n = music.name;
      if (!prefs.music) { stopMusic(); music.name = n; } // remember the song for later
      else if (n && !music.timer) playMusic(n);
    },
    setSfxOn(on) { prefs.sfx = !!on; savePrefs(); setBus(sfxBus, prefs.sfx, 0.55); },
    // Pause/resume the whole graph while the tab is hidden.
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    duckMusic(on) {
      ducked = !!on;
      if (musicBus && ctx && prefs.music) musicBus.gain.setTargetAtTime(on ? DUCK_VOL : MUSIC_VOL, ctx.currentTime, 0.05);
    },
  };
})();
