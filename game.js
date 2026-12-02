'use strict';
// Main game: each plug opens or closes its own drain, and water.js simulates how the water rises or falls.

// Experiment events are sent to Supabase (the key below is the public, publishable one).
const SUPABASE_URL = 'https://ypiwvlgwhfuiclkgrazm.supabase.co';       
const SUPABASE_ANON_KEY = 'sb_publishable_K2bL9fvwQbz4zDlhRSPBpA_d65ANGnt';  

const GAME_VERSION = 'v2.0-dev';   // Stored in every logged event so results can be compared before and after a change.
const GRAVITY = 1200;
const SPEED = 180;
const JUMP_V = -385;
const COYOTE_S = 0.09;   // Coyote time: grace period to still jump right after leaving a ledge.
const BUFFER_S = 0.12;   // Jump buffer: a jump pressed slightly before landing is still accepted.
const PLUG_LOCK = 900;
const HP_MAX = 2, HURT_MS = 1500;

const T = 40, W = 960, H = 540, GY = 440;
let SC, NSEC, LW;
const HIGH_H = 3 * T, LOW_H = 3;
const WALL_H = HIGH_H + 36;
const CLIMB_MAX = 58;
const PW = 28, PH = 36;
const SPIKE_H = 26;
// Sea mine (chained spiked mine): drawn by drawMine(G, x, time) and lethal as a 'mine' hazard. Currently off.
const MINE_R = 13, MINE_CHAIN = 16, MINE_UNDER_GATE = false;
const MINE_FLOOR_CHAIN = 10, MINE_HIT = 14;   // Floor mines (object row, M): short chain so they can be jumped; MINE_HIT is half the side of the damage box.
const CLOSE_MAX_H = 22;   // Above this water height a drain can no longer be plugged.
const SWIM_ENTER = 0.35, SWIM_EXIT = 0.25;
const TREAD_HIT_W = 1.3, TREAD_HIT_DEEP = 22;
// Damage box while treading water upright follows the drawing from head to feet. TREAD_DMG_W is its width relative to the body, TREAD_DMG_PAD the margin per side in px.
const TREAD_DMG_W = 1.05, TREAD_DMG_PAD = 2;
let SHARK_ON = false;   // Switched on per level with shark: true in level.js.
const SHARK_DEN = { s: 2, c: 7 };
// Level 2 traps, times in seconds (the gate and the surge are built in level.js from the trap row).
const PUSH_V = 70;   // Speed of a crate while the player pushes it.
const GATE_RATTLE = 0.85, GATE_FALL = 0.12, GATE_DOWN = 2.2, GATE_RISE = 0.9, GATE_UP_Y = GY - 150;
// Underwater dash (only in levels with dash: true) and chasing shark, times in seconds.
const DASH_V = 560, DASH_T = 0.2, DASH_CD = 2.2, DASH_SAFE = 0.12;   // Dash speed, duration, cooldown and grace time (no damage) after it ends.
const CHASE_V = 140, CHASE_FAST = 172, TELE_T = 0.8, BITE_T = 0.30, BITE_V = 480, TELE_RANGE = 170, CHASE_REST = 2.2;   // Chasing shark: speeds, warning time, bite time and speed, warning range and rest time between bites.
// Its cruise and top speeds stay below the player's SPEED (180), so the player can always outrun it, use a crate as a refuge, or dash past a lunge.
const SHARK_FIRST_CD = 1.5, SHARK_RETURN_CD = 2.5;   // Seconds the player must swim in the shark's zone before it comes out of its den, and before it returns after hiding.
const DASH_KEYS = { dx: 'X', dz: 'Z', dk: 'K', dl: 'L', dc: 'C', dsh: 'SHIFT' };   // Several dash keys exist because Shift gets dropped by many keyboards when other keys are held.
let DASH_ON = false, CHASE_ON = false;
const SURGE_CHARGE = 1.2, SURGE_DUR = 1.6, SURGE_Q = 200000, SURGE_COOL = 5;

let PITS, CEIL_SPIKES, CEIL_SOLIDS, ENEMIES, WALLS, PLUG_START_CLOSED, PLUGS, PIPES, GATES, SURGES;
let CRATES, WGATES, LINKS, TIMED_PLUGS, SEQ_PLUGS, SHARK_DENS, PLATS, MINES;
function plugStartsOpen(p) { return !START_HIGH[p.z] && !PLUG_START_CLOSED.some(function (q) { return q.s === p.s && q.c === p.c; }); }

// Experiment variant selected with ?cues=inconsistent (hazards change color and shape).
const params = new URLSearchParams(location.search);
const VARIANT = params.get('cues') === 'inconsistent' ? 'inconsistent' : 'consistent';
// Hitboxes are shown with the H key or with ?debug=hitboxes.
// Water gauge next to each plug. ?gauge=off disables it for before/after comparisons.
const GAUGE = params.get('gauge') !== 'off';
// Plug hint: if the player stays near a plug for HINT_AFTER seconds without pulling it, its ring pulses. ?hint=off disables it.
const HINT = params.get('hint') !== 'off', HINT_AFTER = 8, HINT_RANGE = 6 * T;
let SHOW_HIT = params.get('debug') === 'hitboxes';
try { if (localStorage.getItem('tw_hitboxes') === '1') SHOW_HIT = true; } catch (e) {}
function setHit(v) {
  SHOW_HIT = !!v;
  try { localStorage.setItem('tw_hitboxes', SHOW_HIT ? '1' : '0'); } catch (e) {}
  const cb = document.getElementById('hit-opt'); if (cb) cb.checked = SHOW_HIT;
  const sc = typeof GAME !== 'undefined' && GAME && GAME.scene.scenes[0];
  if (!SHOW_HIT && sc && sc.dbgG) sc.dbgG.clear();
}
let SHOW_TIMER = false;
try { if (localStorage.getItem('tw_timer') === '1') SHOW_TIMER = true; } catch (e) {}
function setTimerOpt(v) {
  SHOW_TIMER = !!v;
  try { localStorage.setItem('tw_timer', SHOW_TIMER ? '1' : '0'); } catch (e) {}
  const cb = document.getElementById('timer-opt'); if (cb) cb.checked = SHOW_TIMER;
}
const SID = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const PALETTE = [0xe63946, 0xf4a261, 0x9b5de5, 0x2a9d8f, 0x8d99ae];
const SHAPES = ['tri', 'dot', 'block'];
function hazardStyle() {
  if (VARIANT === 'consistent') return { color: 0xe63946, shape: 'tri' };
  return { color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
           shape: SHAPES[Math.floor(Math.random() * SHAPES.length)] };
}

// URL options ?warn=off and ?sound=off.
const WARN = params.get('warn') !== 'off';
if (params.get('look') === 'color') document.body.classList.add('color');   // ?look=color restores the original colors.

// Sound is generated with WebAudio. The M key mutes it.
const SFX = (function () {
  const enabled = params.get('sound') !== 'off';
  let ctx = null, master = null, sfxBus = null, mBus = null, mTimer = null, mStep = 0, mNext = 0, noiseBuf = null, amb = null, muted = false;
  const num = function (k, d) { try { const v = parseFloat(localStorage.getItem(k)); return isNaN(v) ? d : v; } catch (e) { return d; } };
  let mVol = num('tidewater_music', 0.25), sVol = num('tidewater_sfx', 0.8);
  const last = {};
  try { muted = localStorage.getItem('tidewater_muted') === '1'; } catch (e) {  }

  function ensure() {
    if (ctx || !enabled) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = sVol; sfxBus.connect(master);
      const len = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  function can(name, ms) { const n = performance.now(); if (last[name] && n - last[name] < ms) return false; last[name] = n; return true; }
  function tone(freq, dur, type, vol, t0, slideTo) {
    if (!ctx) return;
    const t = ctx.currentTime + (t0 || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, f0, f1, t0, q) {
    if (!ctx || !noiseBuf) return;
    const t = ctx.currentTime + (t0 || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  function startAmbient() {
    if (amb || !ctx) return;
    const mk = function (type, freq, q) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      g.gain.value = 0; s.connect(f); f.connect(g); g.connect(sfxBus); s.start();
      return g;
    };
    amb = { rumble: mk('lowpass', 260), hiss: mk('bandpass', 1500, 0.7) };
  }

  const CH = [[110, 165, 220], [87.31, 130.81, 174.61], [130.81, 196, 261.63], [98, 146.83, 196]];
  function mnote(f, dur, vol, t) {
    const o = ctx.createOscillator(), e = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.5, dur / 3)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(mBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function msched() {
    while (mNext < ctx.currentTime + 1.5) {
      const bar = Math.floor(mStep / 8) % 4, i = mStep % 8, ch = CH[bar];
      if (i === 0) ch.forEach(function (f) { mnote(f, 7.5, 0.3, mNext); });
      mnote(ch[i % 3] * (i % 2 ? 4 : 2), 1.1, 0.12, mNext);
      mStep++; mNext += 1.0;
    }
  }
  function startMusic() {
    if (!ctx || mTimer) return;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(master);
    mBus = ctx.createGain(); mBus.gain.value = mVol; mBus.connect(lp);
    mNext = ctx.currentTime + 0.2; msched(); mTimer = setInterval(msched, 500);
  }
  const api = {
    available: enabled && !!(window.AudioContext || window.webkitAudioContext),
    onToggle: null,
    musicVol: function () { return mVol; },
    sfxVol: function () { return sVol; },
    setMusicVol: function (v) { mVol = v; try { localStorage.setItem('tidewater_music', v); } catch (e) {  } if (mBus) mBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
    setSfxVol: function (v) { sVol = v; try { localStorage.setItem('tidewater_sfx', v); } catch (e) {  } if (sfxBus) sfxBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
    isMuted: function () { return muted; },
    unlock: function () {
      const c = ensure(); if (!c) return;
      if (c.state === 'suspended') c.resume();
      startAmbient(); startMusic();
    },
    toggle: function () {
      muted = !muted;
      try { localStorage.setItem('tidewater_muted', muted ? '1' : '0'); } catch (e) {  }
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.6, ctx.currentTime, 0.03);
      if (api.onToggle) api.onToggle();
    },
    ambience: function (inWater, pipeNear) {
      if (!amb || !ctx) return;
      const t = ctx.currentTime;
      amb.rumble.gain.setTargetAtTime(0.03 + (inWater ? 0.05 : 0), t, 0.4);
      amb.hiss.gain.setTargetAtTime(0.01 + 0.05 * pipeNear + (inWater ? 0.01 : 0), t, 0.25);
    },
    jump: function () { tone(330, 0.12, 'square', 0.05, 0, 640); },
    land: function () { if (can('land', 120)) noise(0.09, 0.14, 520, 160, 0, 0.8); },
    splash: function () { if (can('splash', 250)) { noise(0.38, 0.28, 2600, 500, 0, 0.8); tone(520, 0.14, 'sine', 0.06, 0.02, 220); } },
    stroke: function () { if (can('stroke', 380)) tone(300 + Math.random() * 120, 0.09, 'sine', 0.04, 0, 540); },
    dash: function () { if (can('dash', 150)) { noise(0.2, 0.22, 3400, 500, 0, 1); tone(160, 0.2, 'sine', 0.08, 0, 640); } },
    meow: function () { if (can('meow', 800)) { tone(520, 0.22, 'triangle', 0.07, 0, 780); tone(780, 0.24, 'triangle', 0.06, 0.2, 470); } },
    ready: function () { if (can('ready', 300)) { tone(660, 0.07, 'sine', 0.04); tone(990, 0.09, 'sine', 0.04, 0.07); } },
    climb: function () { if (can('climb', 300)) { noise(0.3, 0.22, 2200, 700, 0, 0.8); tone(240, 0.18, 'triangle', 0.08, 0, 520); } },
    pull: function (toHigh) {
      tone(190, 0.07, 'square', 0.09, 0, 120);
      if (toHigh) { noise(1.5, 0.2, 260, 1900, 0.05, 0.9); tone(150, 1.2, 'sine', 0.05, 0.05, 320); }
      else { noise(1.2, 0.2, 1900, 220, 0.05, 0.9); tone(320, 1.0, 'sine', 0.05, 0.05, 110); }
    },
    blocked: function () { tone(140, 0.15, 'triangle', 0.13, 0, 85); },
    coin: function () { tone(988, 0.08, 'square', 0.06); tone(1319, 0.2, 'square', 0.06, 0.07); },
    gem: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.11, i * 0.07); }); },
    flag: function () { tone(660, 0.12, 'triangle', 0.1); tone(880, 0.24, 'triangle', 0.1, 0.1); },
    warn: function () { if (can('warn', 900)) { tone(880, 0.07, 'square', 0.05); tone(880, 0.07, 'square', 0.05, 0.13); } },
    die: function () { tone(440, 0.5, 'sawtooth', 0.12, 0, 70); noise(0.35, 0.22, 1400, 150, 0, 0.7); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i === 4 ? 0.5 : 0.18, 'triangle', 0.12, i * 0.11); }); },
    clack: function (v) { if (!(v > 0.03)) return; if (can('clack', 130)) { noise(0.06, 0.5 * v, 3400, 1500, 0, 3); tone(2100, 0.05, 'square', 0.1 * v, 0, 900); } },
    flap: function (v) { if (!(v > 0.03)) return; if (can('flap', 220)) noise(0.16, 0.22 * v, 500, 180, 0, 0.8); },
    caw: function (v) { if (!(v > 0.03)) return; if (can('caw', 1500)) { tone(560, 0.28, 'sawtooth', 0.09 * v, 0, 300); tone(580, 0.22, 'square', 0.04 * v, 0.1, 330); } },
    skitter: function (v) { if (!(v > 0.03)) return; if (can('skitter', 170)) { noise(0.05, 0.35 * v, 2400, 4200, 0, 3); tone(1500 + Math.random() * 500, 0.03, 'square', 0.05 * v, 0, 800); } },
    drip: function (v) { if (!(v > 0.04)) return; if (can('drip', 90)) { [0, 0.17, 0.36].forEach(function (d, i) { tone(1500 - i * 140, 0.07, 'sine', 0.08 * v / (1 + i * 1.7), d, 700); }); } },
    step: function (wet) { if (!can('step', 140)) return; if (wet) { noise(0.13, 0.2, 1800, 500, 0, 0.8); tone(380 + Math.random() * 80, 0.06, 'sine', 0.03, 0, 200); } else noise(0.06, 0.12, 900, 300, 0, 1.2); },
    hurt: function () { tone(300, 0.2, 'sawtooth', 0.1, 0, 110); noise(0.16, 0.2, 1600, 300, 0, 0.8); },
    beat: function () { if (can('beat', 500)) { tone(70, 0.14, 'sine', 0.22, 0, 45); tone(62, 0.12, 'sine', 0.16, 0.17, 40); } },
    zap: function () { if (can('zap', 200)) noise(0.09, 0.1, 5200, 2400, 0, 2); },
    rattle: function () { if (can('rattle', 110)) { noise(0.09, 0.16, 2800, 1200, 0, 2); tone(170 + Math.random() * 40, 0.06, 'square', 0.04, 0, 110); } },
    slam: function () { noise(0.4, 0.4, 900, 120, 0, 0.8); tone(90, 0.35, 'sawtooth', 0.2, 0, 40); },
    gurgle: function () { if (can('gurgle', 130)) { noise(0.12, 0.18, 700, 300, 0, 0.8); tone(220 + Math.random() * 80, 0.08, 'sine', 0.05, 0, 120); } },
    surge: function () { noise(0.9, 0.35, 1200, 200, 0, 0.7); tone(80, 0.6, 'sine', 0.2, 0, 50); },
    ui: function () { tone(700, 0.05, 'square', 0.05); }
  };
  if (enabled) ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, api.unlock, { passive: true }); });
  return api;
})();

const colx = (s, c) => (s * SC + c - 1) * T;

const NZ = 3;
let ZB;
const zoneOf = function (x) { return x < ZB[1] ? 0 : (x < ZB[2] ? 1 : 2); };

// Loads the chosen level and recomputes everything that depends on the map before the scene is created.
function applyLevel(id) {
  selectLevel(id);
  SC = LEVEL.secCols; NSEC = LEVEL.sections; LW = SC * NSEC * T;
  PITS = LEVEL.pits; CEIL_SPIKES = LEVEL.ceil; CEIL_SOLIDS = LEVEL.ceil; ENEMIES = LEVEL.enemies;
  WALLS = LEVEL.walls; PLUG_START_CLOSED = LEVEL.plugsClosed; PLUGS = LEVEL.plugs; PIPES = LEVEL.pipes; GATES = LEVEL.gates; SURGES = LEVEL.surges;
  CRATES = LEVEL.crates || []; WGATES = LEVEL.wgates || []; LINKS = LEVEL.links || [];
  PLATS = LEVEL.plats || []; MINES = LEVEL.mines || [];
  TIMED_PLUGS = LEVEL.timedPlugs || []; SEQ_PLUGS = LEVEL.seqPlugs || [];
  SHARK_DENS = (LEVEL.sharkDens && LEVEL.sharkDens.length) ? LEVEL.sharkDens : [SHARK_DEN];
  SHARK_ON = LEVEL.shark; DASH_ON = LEVEL.dash; CHASE_ON = LEVEL.chase;
  ZB = [0, colx(WALLS[0].s, WALLS[0].c) + T / 2, colx(WALLS[1].s, WALLS[1].c) + T / 2, LW];
  PLUGS.forEach(function (p) { p.z = zoneOf(colx(p.s, p.c) + T / 2); });
}
applyLevel('tutorial');

// Every event is saved locally and sent to Supabase.
function log(type, data) {
  const row = { session_id: SID, variant: VARIANT, type: type, data: Object.assign({ level: CURRENT_LEVEL.id, ver: GAME_VERSION }, data || {}), t: Math.round(performance.now()) };
  try {
    const a = JSON.parse(localStorage.getItem('tidewater_events') || '[]');
    a.push(row);
    localStorage.setItem('tidewater_events', JSON.stringify(a.slice(-500)));
  } catch (e) {  }
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    fetch(SUPABASE_URL + '/rest/v1/tidewater_events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY,
                 Authorization: 'Bearer ' + SUPABASE_ANON_KEY, Prefer: 'return=minimal' },
      body: JSON.stringify(row), keepalive: true
    }).catch(function () {});
  }
}

const TOUCH = { left: false, right: false, jump: false, pull: false, dash: false };
function bindTouch() {
  if (!('ontouchstart' in window) && !(window.matchMedia && matchMedia('(pointer: coarse)').matches)) return;
  const kh = document.getElementById('keys'); if (kh) kh.style.display = 'none';
  const box = document.getElementById('touch');
  box.style.display = 'flex';
  [['t-left', 'left'], ['t-right', 'right'], ['t-jump', 'jump'], ['t-pull', 'pull'], ['t-dash', 'dash']].forEach(function (p) {
    const el = document.getElementById(p[0]); if (!el) return;
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); TOUCH[p[1]] = true; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
      el.addEventListener(ev, function () { if (p[1] !== 'pull' && p[1] !== 'dash') TOUCH[p[1]] = false; });
    });
  });
}

function bindMute() {
  const el = document.getElementById('mute'); if (!el) return;
  if (!SFX.available) { el.style.display = 'none'; return; }
  const paint = function () { (el.querySelector('.ico') || el).textContent = SFX.isMuted() ? '\uD83D\uDD07' : '\uD83D\uDD0A'; el.title = SFX.isMuted() ? 'Sound off (M)' : 'Sound (M)'; };
  SFX.onToggle = paint; paint();
  el.addEventListener('click', function (e) { SFX.unlock(); SFX.toggle(); e.currentTarget.blur(); });
}

function mixColor(c1, c2, k) {
  const a = Phaser.Display.Color.IntegerToRGB(c1), b = Phaser.Display.Color.IntegerToRGB(c2);
  return Phaser.Display.Color.GetColor(Math.round(a.r + (b.r - a.r) * k), Math.round(a.g + (b.g - a.g) * k), Math.round(a.b + (b.b - a.b) * k));
}

function rumble(ms, mag) {
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const a = pads[i] && pads[i].vibrationActuator;
      if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: mag, weakMagnitude: mag });
    }
  } catch (e) {  }
}

// Gamepad buttons: 0 = A, 1 = B, 2 = X, 3 = Y, 8 = Select, 9 = Start.
const PADUI = {
  active: false, type: 'xbox', prev: [], blockUntil: 0, hooks: null, badges: [],
  GL: { xbox: { confirm: 'A', back: 'B', pull: 'X', restart: 'Y', menu: 'MENU', view: 'VIEW', dash: 'RB' },
        ps: { confirm: '\u2715', back: '\u25CB', pull: '\u25A1', restart: '\u25B3', menu: 'OPT', view: 'SHARE', dash: 'R1' } },
  COL: { xbox: { confirm: '#2ea043', back: '#d1343b', pull: '#2f6fe0', restart: '#c99a10', menu: '#4b5563', view: '#4b5563' },
         ps: { confirm: '#4f8ff7', back: '#e0505a', pull: '#d96aa0', restart: '#2fb36a', menu: '#4b5563', view: '#4b5563' } },
  glyph: function (k) { return this.GL[this.type][k]; },
  color: function (k) { return this.COL[this.type][k]; },
  badge: function (el, k) {
    if (!el) return;
    const b = document.createElement('span'); b.className = 'gpb'; b.dataset.k = k; el.appendChild(b); this.badges.push(b);
  },
  paint: function () { const me = this; this.badges = this.badges.filter(function (b) { return b.isConnected; }); this.badges.forEach(function (b) { b.textContent = me.glyph(b.dataset.k); b.style.setProperty('--c', me.color(b.dataset.k)); }); },
  set: function (a) { if (this.active !== a) { this.active = a; document.body.classList.toggle('pad', a); } },
  handle: function (edge) {
    const h = this.hooks; if (!h) return;
    const st = h.state(), now = performance.now();
    const dx = ((edge(15) || edge(103)) ? 1 : 0) - ((edge(14) || edge(102)) ? 1 : 0), dy = ((edge(13) || edge(101)) ? 1 : 0) - ((edge(12) || edge(100)) ? 1 : 0);
    if (edge(8) && SFX.available) { SFX.unlock(); SFX.toggle(); }
    if (st.screen !== 'game' || st.panel) {
      if (dx || dy) h.nav(dx, dy);
      if (edge(0) || (edge(9) && !st.panel)) { this.blockUntil = now + 300; h.ok(); }
      else if (edge(1) || (edge(9) && st.panel)) { this.blockUntil = now + 300; h.back(); }
      else if (edge(2) && st.screen === 'title' && !st.panel) h.openPanel(true);
      return;
    }
    if (edge(9)) { if (ENDUI.open) h.exit(); else h.openPanel(true); }
  },
  start: function () {
    const me = this;
    window.addEventListener('keydown', function () { me.set(false); }, true);
    ['mousedown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, function () { me.set(false); }, { passive: true }); });
    function tick() {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp = null;
      for (let i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
      if (gp) {
        const type = /054c|playstation|dualshock|dualsense|wireless controller|ps4|ps5/.test((gp.id || '').toLowerCase()) ? 'ps' : 'xbox';
        if (type !== me.type) { me.type = type; me.paint(); }
        const cur = [];
        for (let i = 0; i < 17; i++) cur[i] = !!(gp.buttons[i] && gp.buttons[i].pressed);
        if (cur.some(Boolean) || Math.abs(gp.axes[0] || 0) > 0.5 || Math.abs(gp.axes[1] || 0) > 0.5) me.set(true);
        const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
        cur[100] = ay < -0.55; cur[101] = ay > 0.55; cur[102] = ax < -0.55; cur[103] = ax > 0.55;
        me.handle(function (i) { return cur[i] && !me.prev[i]; });
        me.prev = cur;
      } else me.prev = [];
      requestAnimationFrame(tick);
    }
    tick();
  }
};

const LEVELS = [
  { id: 'tutorial', name: 'Tutorial', desc: 'Practice zones with signs: move, crates, spikes, plugs, gates, dash and a harmless shark. Nothing counts here.', ready: true, practice: true },
  { id: 'level1', name: 'Level 1', desc: 'Pull the plugs, swim the flooded tunnel and follow the cat.', ready: true, req: 'tutorial' },
  { id: 'level2', name: 'Level 2', desc: 'Crate parkour, sea mines, sluice gates and plug sequences. Time every flood.', ready: true, req: 'level1' },
  { id: 'level3', name: 'Level 3', desc: 'The deep hunt. Dash past the shark and bring the cat home.', ready: true, req: 'level2' }
];
let CURRENT_LEVEL = LEVELS[0];
// Progressive unlock: a level opens once the level named in its req field has been cleared (saved progress).
function levelById(id) { return LEVELS.filter(function (l) { return l.id === id; })[0]; }
function levelUnlocked(lv, prog) {
  if (!lv.ready) return false;
  if (!lv.req) return true;
  const p = (prog || loadProgress())[lv.req];
  return !!(p && p.done);
}
function loadProgress() { try { return JSON.parse(localStorage.getItem('tidewater_progress') || '{}'); } catch (e) { return {}; } }
function saveProgress(id, st) {
  try {
    const p = loadProgress(), o = p[id] || {};
    p[id] = { done: true, best: o.best ? Math.min(o.best, st.time) : st.time, deaths: o.deaths === undefined ? st.deaths : Math.min(o.deaths, st.deaths), gem: !!(o.gem || st.gem) };
    localStorage.setItem('tidewater_progress', JSON.stringify(p));
  } catch (e) {  }
}
function fmtTime(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
let toastTimer = null, titleTimer = null;
function showToast(txt) {
  const el = document.getElementById('toast'); if (!el) return;
  el.textContent = txt; el.classList.add('show'); clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
}
// Level title banner shown on entering a level, and the controls hint text (#keys).
function showLevelTitle(title, sub, delayMs) {
  const el = document.getElementById('lvltitle'); if (!el) return;
  el.querySelector('h2').textContent = title;
  el.querySelector('p').textContent = sub || '';
  el.classList.remove('show');
  clearTimeout(titleTimer);
  titleTimer = setTimeout(function () {
    el.classList.add('show');
    titleTimer = setTimeout(function () { el.classList.remove('show'); }, 2500);
  }, delayMs || 150);
}
const SHOW_KEYS_HINT = false;
function updateKeysHint(padSeen) {
  const kh = document.getElementById('keys'); if (!kh) return;
  if (!SHOW_KEYS_HINT) { kh.style.display = 'none'; kh.textContent = ''; return; }   // Controls hint is hidden by default. Set SHOW_KEYS_HINT to true to show it again.
  if ('ontouchstart' in window || (window.matchMedia && matchMedia('(pointer: coarse)').matches)) { kh.style.display = 'none'; return; }
  let txt = 'Move: A/D or \u2190/\u2192 \u00B7 Jump: W/\u2191/Space \u00B7 Pull: E/S/\u2193' + (DASH_ON ? ' \u00B7 Dash: X/Shift' : '') + ' \u00B7 R restart \u00B7 M mute \u00B7 Esc settings';
  if (padSeen) txt += ' \u00B7 \uD83C\uDFAE Stick/D-pad move \u00B7 A jump \u00B7 X/B pull' + (DASH_ON ? ' \u00B7 RB/RT dash' : '') + ' \u00B7 Y restart';
  kh.style.display = ''; kh.textContent = txt;
}

// End screen with the question about whether the level felt fair.
const ENDUI = { open: false, sel: 0, rated: false };
function markSel() {
  Array.prototype.forEach.call(document.querySelectorAll('#rate button'), function (b) {
    b.classList.toggle('sel', !ENDUI.rated && Number(b.dataset.v) === ENDUI.sel);
  });
}
function padEnd(P) {
  if (!ENDUI.open) return;
  if (P.restart) { document.getElementById('again').click(); return; }
  if (!ENDUI.rated) {
    if (P.lEdge || P.rEdge) ENDUI.sel = ENDUI.sel === 0 ? 3 : Phaser.Math.Clamp(ENDUI.sel + (P.rEdge ? 1 : -1), 1, 5);
    markSel();
    if (P.ok && ENDUI.sel > 0) document.querySelector('#rate button[data-v="' + ENDUI.sel + '"]').click();
  } else if (P.ok) document.getElementById('again').click();
}
// Formats a time as m:ss.d.
function fmtClock(ms) { const t = Math.floor(ms / 100) / 10, m = Math.floor(t / 60); return m + ':' + ('0' + Math.floor(t % 60)).slice(-2) + '.' + Math.round((t % 1) * 10); }
// End screen with cards for time, failed attempts, gem and coins. The previous best is read before saving the new result.
function fillEndStats(stats) {
  const best = stats.prevBest, isNew = best === undefined || best === null || stats.time < best, tie = best !== undefined && best !== null && stats.time === best;
  const lastLevel = LEVELS.indexOf(CURRENT_LEVEL) === LEVELS.length - 1, prog = loadProgress();
  const real = LEVELS.filter(function (l) { return !l.practice; }), gemsDone = real.filter(function (l) { return prog[l.id] && prog[l.id].gem; }).length;
  const tile = function (cls, label, val, sub) { return '<div class="tile ' + cls + '"><small>' + label + '</small><b>' + val + '</b><em>' + (sub || '') + '</em></div>'; };
  let html = '<div class="tiles">' +
    tile(isNew && best !== undefined && best !== null ? 'new' : '', 'Time', '<span data-count="' + stats.ms + '" data-kind="time">' + fmtClock(stats.ms) + '</span>', best === undefined || best === null ? 'First clear' : isNew ? 'New best!' : tie ? 'Same as best' : 'Best ' + fmtClock(best * 1000)) +
    tile('', 'Failed attempts', '<span data-count="' + stats.deaths + '" data-kind="int">' + stats.deaths + '</span>', stats.deaths === 0 ? 'Clean run' : '') +
    tile(stats.gem ? 'gem on' : 'gem off', 'Gem', stats.gem ? '\u25C6' : '\u25C7', (stats.gem ? 'Found (' + gemsDone + '/' + real.length + ' in all levels)' : 'Missed (' + gemsDone + '/' + real.length + ' in all levels)') + (stats.bonusTotal ? ' \u00B7 bonus ' + stats.bonus + '/' + stats.bonusTotal : '')) +
    tile('', 'Coins', stats.coins + '/' + stats.coinTotal, stats.coins === stats.coinTotal ? 'All of them' : '') + '</div>';
  if (lastLevel && real.every(function (l) { return prog[l.id] && prog[l.id].done; })) {
    let t = 0, d = 0; real.forEach(function (l) { t += prog[l.id].best || 0; d += prog[l.id].deaths || 0; });
    html += '<div class="endtot">All levels: ' + fmtClock(t * 1000) + ' total of best times \u00B7 ' + d + ' failed attempts \u00B7 ' + gemsDone + '/' + real.length + ' gems</div>';
  }
  document.getElementById('end-stats').innerHTML = html;
  document.getElementById('end-title').textContent = lastLevel ? 'The cat is safe!' : 'Level complete!';
  // Numbers count up to their final value.
  if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    Array.prototype.forEach.call(document.querySelectorAll('#end-stats [data-count]'), function (el) {
      const to = Number(el.dataset.count), t0 = performance.now(), dur = 700;
      (function step(now) { const k = Math.min(1, (now - t0) / dur), v = to * (1 - Math.pow(1 - k, 3)); el.textContent = el.dataset.kind === 'time' ? fmtClock(v) : String(Math.round(v)); if (k < 1) requestAnimationFrame(step); })(t0);
    });
  }
}

function showEnd(stats, again) {
  const end = document.getElementById('end');
  fillEndStats(stats);
  const rate = document.getElementById('rate-wrap');
  const thanks = document.getElementById('thanks');
  rate.style.display = 'block'; thanks.style.display = 'none';
  end.style.display = 'flex';
  ENDUI.open = true; ENDUI.sel = 0; ENDUI.rated = false; markSel();
  Array.prototype.forEach.call(document.querySelectorAll('#rate button'), function (b) {
    b.onclick = function () {
      SFX.ui(); log('rating', { fairness: Number(b.dataset.v) });
      rate.style.display = 'none'; thanks.style.display = 'block';
      ENDUI.rated = true; markSel();
    };
  });
  document.getElementById('again').onclick = function () { ENDUI.open = false; end.style.display = 'none'; again(); };
  // Button to go to the next level, if it exists and is unlocked.
  const nextBtn = document.getElementById('end-next');
  const idx = LEVELS.indexOf(CURRENT_LEVEL), nxt = LEVELS[idx + 1];
  nextBtn.style.display = nxt && levelUnlocked(nxt) ? '' : 'none';
  nextBtn.onclick = function () { if (window.__playLevel) window.__playLevel(nxt.id); };
}

function drawSpikes(g, x, y, w, dir, st, alpha) {
  g.fillStyle(st.color, alpha === undefined ? 1 : alpha);
  const n = Math.max(1, Math.round(w / (T * 0.5))), step = w / n;
  for (let i = 0; i < n; i++) {
    const x0 = x + i * step;
    if (st.shape === 'tri') g.fillTriangle(x0, y, x0 + step, y, x0 + step / 2, y + dir * SPIKE_H);
    else if (st.shape === 'dot') g.fillCircle(x0 + step / 2, y + dir * (SPIKE_H / 2 - 4), step / 2 - 1);
    else g.fillRect(x0 + 3, dir < 0 ? y - SPIKE_H : y, step - 6, SPIKE_H);
  }
}

const INK = 0x070b10, RIM = 0x2a3d4a, EYE = 0xdfe8ee;
function rimEllipse(G, cx, cy, rx, ry, a0, a1, w, alpha) {
  G.lineStyle(w || 1.5, RIM, alpha === undefined ? 0.9 : alpha); G.beginPath();
  for (let i = 0; i <= 14; i++) { const a = a0 + (a1 - a0) * i / 14; const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry; if (i === 0) G.moveTo(px, py); else G.lineTo(px, py); }
  G.strokePath();
}
function eyeGlow(G, x, y, r) { G.fillStyle(EYE, 0.14); G.fillCircle(x, y, r * 2.8); G.fillStyle(EYE, 1); G.fillCircle(x, y, r); G.fillStyle(INK, 1); }

function drawCrab(G, c, gy, time) {
  const x = c.x, wet = c.wet, sp = c.sp, d = c.dir, TAU = Math.PI * 2;
  const bob = Math.sin(c.ph * 2) * 0.9 * sp + Math.sin(time / 420) * 0.35 * wet;
  const cy = gy - 13 - c.lift - bob, A = 4.6 * Math.min(1, sp * 1.2);
  const shake = c.shake > 0 ? Math.sin(time / 22) * 1.6 * c.shake : 0, bx = x + shake;
  G.fillStyle(INK, 1);
  for (let s = -1; s <= 1; s += 2) {
    const side = s < 0 ? 0 : 1;
    for (let i = 0; i < 3; i++) {
      const phi = c.ph + i * 2.1 + (s > 0 ? Math.PI : 0), sw = Math.sin(phi);
      const idle = (1 - Math.min(1, sp * 2)) * Math.sin(time / 650 + i * 1.7 + side * 2.2) * 0.9;
      const lift = Math.max(0, sw) * (2.6 + wet * 3.4) * (0.3 + 0.7 * Math.min(1, sp * 1.5)) + Math.max(0, idle);
      const spread = 1 + 0.12 * wet + (c.hop > 0 ? 0.18 : 0);
      const sx = bx + s * (9 + i * 2.5), sy = cy + 3 + i * 0.8;
      const kx = bx + s * (19 + i * 5) * spread, ky = cy - 9 - (2 - i) * 2.2 - lift - wet * 1.8;
      const fx = bx + s * (26 + i * 6) * spread - d * Math.cos(phi) * A, fy = gy - 1 - lift * 0.7 - c.lift * 0.55;
      G.lineStyle(3.2 - i * 0.3, INK, 1); G.lineBetween(sx, sy, kx, ky); G.lineBetween(kx, ky, fx, fy);
      G.fillCircle(kx, ky, 1.9);
    }
    const r = c.cl[side], gr = c.gr[side], op = c.op[side], sway = Math.sin(time / 520 + side * 2.4) * wet * 1.6;
    let ex = bx + s * (19 + r * 2), ey = cy - 4 - r * 7, px = bx + s * (24 + r * 3), py = cy - 12 - r * 12 + sway;
    ex += (bx + s * 11 - ex) * gr; ey += (cy - 5 - ey) * gr; px += (bx + s * 5 - px) * gr; py += (cy - 5 - py) * gr;
    G.lineStyle(4.6, INK, 1); G.lineBetween(bx + s * 12, cy + 1, ex, ey); G.lineBetween(ex, ey, px, py + 3);
    G.fillCircle(ex, ey, 3);
    const mc = ((s > 0 ? 235 : 305) - s * r * 28 + s * gr * 50) * Math.PI / 180, gap = (22 + op * 30) * Math.PI / 180, a0 = mc + gap, a1 = mc - gap + TAU, pts = [{ x: px, y: py }];
    for (let i = 0; i <= 22; i++) { const t = i / 22, th = a0 + (a1 - a0) * t, rr = 8.5 + 7 * (Math.pow(1 - t, 7) + Math.pow(t, 7)); pts.push({ x: px + Math.cos(th) * rr, y: py + Math.sin(th) * rr }); }
    G.fillStyle(INK, 1); G.fillPoints(pts, true);
    G.lineStyle(1.2, RIM, 0.85); G.beginPath();
    for (let i = 3; i <= 14; i++) { const q = pts[i + 1]; if (i === 3) G.moveTo(q.x, q.y); else G.lineTo(q.x, q.y); } G.strokePath();
  }
  const lean = d * 1.6 * sp;
  G.fillStyle(INK, 1); G.fillEllipse(bx, cy, 38, 18); G.fillEllipse(bx + lean, cy - 3, 30, 14);
  rimEllipse(G, bx + lean * 0.5, cy - 1, 18, 9, Math.PI + 0.25, 2 * Math.PI - 0.25, 1.4, 0.8);
  G.lineStyle(1, RIM, 0.55); G.lineBetween(bx - 6, cy - 8, bx - 3, cy + 1); G.lineBetween(bx + 6, cy - 8, bx + 3, cy + 1);
  const mf = Math.sin(time / 90) * 0.6; G.lineStyle(1.2, RIM, 0.5); G.lineBetween(bx - 2.5, cy + 3, bx - 1.6 + mf, cy + 6); G.lineBetween(bx + 2.5, cy + 3, bx + 1.6 - mf, cy + 6);
  for (let s = -1; s <= 1; s += 2) {
    const up = 5 + 7 * c.eyeUp, tx = bx + s * 5 + c.look * 2.4 + s * c.eyeUp * 1.2, ty = cy - 6 - up;
    G.lineStyle(2, INK, 1); G.lineBetween(bx + s * 4, cy - 6, tx, ty); eyeGlow(G, tx, ty - 0.6, 1.7);
  }
  G.lineStyle(3, INK, 1);
}

function crabInit(e) {
  Object.assign(e, { mode: 'pause', mt: 0.6, ph: 0, sp: 0, wet: 0, lift: 0, look: 0, eyeUp: 0.5, cl: [0, 0], gr: [0, 0], op: [0, 0], shake: 0,
    bubbles: [], pops: [], puffs: [], bt: 1.2, hop: 0, hopT: 3 + Math.random() * 3, idle: 'none', idleSide: 1, stepT: 0, clackLast: 0 });
}

function birdInit(e) {
  Object.assign(e, { fd: 1, fp: 0, flap: 0, fmode: 'flap', ft: 1.2, head: 0.3, pitch: 0, pst: 'fly', drops: [], rings: [], dropT: 0, flaps: 0 });
}

const BIRD_WALL_GAP = 64;   // Minimum distance from the pelican's center to a wall, so even its wings do not cross it.
const BIRD_GATE_GAP = 40;   // Distance the pelican keeps from a water gate.
let BIRD_CUTS = [];   // X centers of the water gates. The pelican cannot cross them or see the player on the other side.
function birdSegIdx(x) { let n = 0; for (let i = 0; i < BIRD_CUTS.length; i++) if (x > BIRD_CUTS[i]) n++; return n; }
function birdBounds(z, sg) {
  const b = { lo: ZB[z] + (z === 0 ? 0 : T / 2) + BIRD_WALL_GAP, hi: ZB[z + 1] - (z === NZ - 1 ? 0 : T / 2) - BIRD_WALL_GAP };
  if (sg === undefined) return b;
  for (let k = 0; k < BIRD_CUTS.length; k++) {
    const c = BIRD_CUTS[k]; if (c <= b.lo || c >= b.hi) continue;
    if (k < sg) b.lo = Math.max(b.lo, c + T / 2 + BIRD_GATE_GAP); else b.hi = Math.min(b.hi, c - T / 2 - BIRD_GATE_GAP);
  }
  return b;
}
const BIRD_SIGHT = 380;   // Distance (px) at which the pelican sees a player swimming in its zone.
const BIRD_K = 1.3;   // Pelican scale. The damage box uses the same value.
// Shark drawing: dark silhouette (INK) with a light rim (RIM), a glowing eye and a tail that waves with a sine,
// moving fins, and a jaw that opens gradually while warning and snaps open on the bite (k goes from 0 to 1 over each phase).
function drawShark(G, x, y, d, st, time, a, k) {
  const tele = st === 'tele', bite = st === 'bite', hunting = st === 'chase' || tele || bite, t = time / 1000;
  const om = bite ? 26 : tele ? 20 : hunting ? 9 : 5, amp = bite ? 2.2 : tele ? 3.2 : hunting ? 4.6 : 2.6;
  let jaw = 0.06 + 0.03 * Math.sin(t * 3);   // While swimming the mouth is almost closed and 'breathes' slightly.
  if (tele) jaw = 0.1 + 0.55 * k * k;
  if (bite) jaw = k < 0.15 ? 0.1 + 0.75 * (k / 0.15) : (k < 0.7 ? 0.85 : 0.85 * (1 - (k - 0.7) / 0.3) + 0.05);
  const recoil = tele ? -9 * k : 0, shake = tele ? Math.sin(time / 28) * 1.2 * k : 0, tilt = bite ? -0.12 : (tele ? 0.06 * k : 0);
  G.save(); G.translateCanvas(x + d * recoil, y + shake); G.scaleCanvas(d, 1); G.rotateCanvas(tilt);
  const wag = function (lx) { const s = Phaser.Math.Clamp((22 - lx) / 62, 0, 1.2); return amp * s * s * Math.sin(t * om - s * 3.2); };
  const flap = Math.sin(t * om * 0.7), sway = Math.sin(t * om * 0.5) * 1.3;
  const rot = function (lx, ly, ang) { const dx = lx - 22, dy = ly - 5, c = Math.cos(ang), s = Math.sin(ang); return { x: 22 + dx * c - dy * s, y: 5 + dx * s + dy * c }; };
  const R = hunting ? 1 : 0.8;
  // back pectoral fin, tail and small fins
  G.fillStyle(INK, a * 0.85); G.fillTriangle(10, 10, 1, 10, -9 - flap, 25 + flap * 2);
  const tw = wag(-38), tw2 = wag(-58);
  G.fillStyle(INK, a);
  G.fillPoints([{ x: -28, y: -5 + wag(-28) }, { x: -44, y: -2.5 + tw }, { x: -44, y: 2.5 + tw }, { x: -28, y: 5 + wag(-28) }], true);
  G.fillTriangle(-40, -3 + tw, -64, -25 + tw2 * 1.5, -49, -1 + tw);
  G.fillTriangle(-40, 3 + tw, -57, 19 + tw2 * 1.5, -48, 1 + tw);
  G.fillTriangle(-17, -11 + wag(-17), -26, -10 + wag(-26), -25, -18 + wag(-25));
  G.fillTriangle(-19, 10 + wag(-19), -28, 9 + wag(-28), -28, 16 + wag(-28));
  // body
  const top = [[-38, -4], [-24, -9], [-8, -14], [10, -15], [22, -13]];
  G.fillPoints(top.concat([[22, 5], [22, 9.5], [10, 12], [-8, 12], [-24, 8], [-38, 4]]).map(function (q) { return { x: q[0], y: q[1] + wag(q[0]) }; }), true);
  // large dorsal fin (sways)
  const tipY = hunting ? -37 : -31;
  G.fillPoints([{ x: 9, y: -14 }, { x: 4, y: -26 }, { x: -9 + sway, y: tipY }, { x: -6, y: -24 }, { x: -13, y: -14.5 }], true);
  // mouth: dark red gap when open, then both jaws and the teeth
  const up = [[22, -13], [27, -12], [38, -6], [47, 0], [47, 2.5], [22, 5]].map(function (q) { return rot(q[0], q[1], -jaw * 0.5); });
  const lo = [[22, 5], [47, 2.5], [45, 5.5], [36, 9.5], [22, 9.5]].map(function (q) { return rot(q[0], q[1], jaw); });
  if (jaw > 0.14) { G.fillStyle(0x4a0f18, a); G.fillPoints([rot(22, 5, 0), rot(47, 2.5, -jaw * 0.5), rot(47, 2.5, jaw)], true); }
  G.fillStyle(INK, a); G.fillPoints(up, true); G.fillPoints(lo, true);
  if (jaw > 0.2) {
    G.fillStyle(EYE, 0.95 * a);
    for (let i = 0; i < 5; i++) {
      const u = 0.12 + i * 0.19, bx = 47 - u * 25, by = 2.5 + u * 2.5, tu = rot(bx, by, -jaw * 0.5), tl = rot(bx, by, jaw);
      const au = rot(bx - 2.6, by + 4.8, -jaw * 0.5), bu = rot(bx + 2.6, by + 4.8, -jaw * 0.5), cu = rot(bx, by + 5.2 + 1.4, -jaw * 0.5);
      G.fillTriangle(tu.x - 1.7, tu.y, tu.x + 1.7, tu.y, cu.x, cu.y);
      const cl = rot(bx, by - 5.6, jaw);
      G.fillTriangle(tl.x - 1.7, tl.y, tl.x + 1.7, tl.y, cl.x, cl.y);
    }
  } else { G.lineStyle(1, RIM, 0.9 * a); G.lineBetween(46, 2.5, 22, 5); }
  // front pectoral fin
  G.fillStyle(INK, a); G.fillTriangle(14, 10, 3, 11, -8 + flap * 1.5, 27 + flap * 2.5);
  G.lineStyle(1.2, RIM, 0.55 * a); G.lineBetween(14, 10, -8 + flap * 1.5, 27 + flap * 2.5);
  // light rim on the back and fin, gills
  G.lineStyle(1.3, RIM, 0.85 * a); G.beginPath(); G.moveTo(-38, -4 + wag(-38));
  top.forEach(function (q) { G.lineTo(q[0], q[1] + wag(q[0])); }); G.lineTo(27, -12); G.lineTo(38, -6); G.lineTo(47, 0); G.strokePath();
  G.lineBetween(9, -14, 4, -26); G.lineBetween(4, -26, -9 + sway, tipY);
  G.lineStyle(1.1, RIM, 0.6 * a); for (let i = 0; i < 3; i++) G.lineBetween(15 - i * 4.2, -7, 13 - i * 4.2, 2.5);
  // eye: dim white while swimming, red when warning or biting
  const ex = 32, ey = -6.5;
  if (tele || bite) { G.fillStyle(0xff3b3b, 0.28 * a); G.fillCircle(ex, ey, 7.5); G.fillStyle(0xff3b3b, a); G.fillCircle(ex, ey, 2.7); }
  else { G.fillStyle(EYE, 0.14 * a); G.fillCircle(ex, ey, 5.5); G.fillStyle(EYE, a); G.fillCircle(ex, ey, 1.9); }
  if (bite) { G.lineStyle(1.5, 0xffffff, 0.35 * a); for (let i = 0; i < 3; i++) G.lineBetween(-46 - i * 6, -8 + i * 8, -78 - i * 10, -8 + i * 8); }   // Speed lines behind the shark during the lunge.
  G.restore();
}
function drawBird(G, ox, oy, d, st, time, b) {
  G.save(); G.translateCanvas(ox, oy); G.scaleCanvas(BIRD_K, BIRD_K); if (b && st !== 'dive' && st !== 'stay') G.rotateCanvas(-d * b.pitch); const x = 0, y = 0;
  drawBirdLocal(G, x, y, d, st, time, b); G.restore();
}
function drawBirdLocal(G, x, y, d, st, time, b) {
  const flap = b ? b.flap : Math.sin(time / (st === 'warn' ? 50 : 150));
  G.fillStyle(INK, 1);
  if (st === 'dive' || st === 'stay') {
    if (st === 'dive') { G.lineStyle(1, 0xcfe8ff, 0.4); G.lineBetween(x - 7, y - 30, x - 7, y - 58); G.lineBetween(x + 7, y - 34, x + 7, y - 66); G.lineBetween(x, y - 28, x, y - 52); }
    G.fillStyle(INK, 1);
    G.fillTriangle(x - 4, y - 8, x + 4, y - 8, x, y - 26);
    G.fillEllipse(x, y - 2, 15, 26);
    G.fillTriangle(x - 6, y - 10, x - 17, y - 22, x - 5, y + 8); G.fillTriangle(x + 6, y - 10, x + 17, y - 22, x + 5, y + 8);
    G.lineStyle(1.3, RIM, 0.8); G.lineBetween(x - 17, y - 22, x - 5, y + 8); G.lineBetween(x + 17, y - 22, x + 5, y + 8);
    G.fillStyle(INK, 1); G.fillRect(x - 2.5, y + 8, 5, 10);
    G.fillCircle(x, y + 20, 5);
    G.fillTriangle(x - 3.5, y + 22, x + 3.5, y + 22, x, y + 40); G.fillTriangle(x - 1, y + 36, x + 1, y + 36, x + 3, y + 42);
    eyeGlow(G, x + d * 2.5, y + 19, 1.3);
    return;
  }
  const hgt = 0.62 + 0.38 * flap;
  const FEATH = [[2, 0], [0, -14], [-9, -37], [-20, -30], [-18, -26], [-26, -22], [-21, -19], [-30, -13], [-23, -11], [-28, -5], [-18, -3], [-14, 2]];
  const wing = function (ox, oy, sc, lag) {
    const pts = FEATH.map(function (q, i) { const tip = i >= 2 && i <= 9; return { x: ox + d * q[0] * sc, y: oy + q[1] * sc * hgt + (tip ? lag : 0) }; });
    G.fillStyle(INK, 1); G.fillPoints(pts, true);
    G.lineStyle(1.3, RIM, 0.75); G.lineBetween(pts[0].x, pts[0].y, pts[1].x, pts[1].y); G.lineBetween(pts[1].x, pts[1].y, pts[2].x, pts[2].y);
  };
  wing(x + d * 9, y - 4, 0.8, 2 - flap * 2);
  G.fillStyle(INK, 1);
  G.fillTriangle(x - d * 12, y - 2, x - d * 12, y + 5, x - d * 34, y + 10 + flap * 1.5);
  G.fillTriangle(x - d * 16, y, x - d * 16, y + 3, x - d * 36, y + 4);
  G.fillEllipse(x, y, 34, 15);
  rimEllipse(G, x, y, 17, 7.5, Math.PI + 0.3, 2 * Math.PI - 0.5, 1.3, 0.7);
  const hd = b ? b.head : 0, hx = -hd * 2, hy = hd * 7;
  G.lineStyle(5, INK, 1); G.lineBetween(x + d * 11, y - 2, x + d * (19 + hx), y - 9 + hy);
  G.fillStyle(INK, 1); G.fillCircle(x + d * (21 + hx), y - 10 + hy, 5);
  G.fillTriangle(x + d * (24 + hx), y - 13 + hy, x + d * (24 + hx), y - 7 + hy, x + d * (36 + hx * 0.4), y - 6 + hy * 1.5);
  G.fillTriangle(x + d * (31 + hx * 0.5), y - 7 + hy * 1.3, x + d * (36 + hx * 0.4), y - 6 + hy * 1.5, x + d * (33 + hx * 0.4), y - 1 + hy * 1.7);
  eyeGlow(G, x + d * (22 + hx), y - 11 + hy, 1.4);
  wing(x + d * 1, y - 3, 1.05, -flap * 2);
}

// Visual-only decoration, skipped with ?look=color.
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function drawWeb(g, x, y, r, sx, sy, alpha) {
  const a = alpha === undefined ? 0.26 : alpha, N = 5, R = 5, ang = [];
  for (let i = 0; i <= N; i++) ang.push(i / N * Math.PI / 2);
  g.lineStyle(1, 0xb9c8d4, a);
  for (let i = 0; i <= N; i++) g.lineBetween(x, y, x + Math.cos(ang[i]) * r * sx, y + Math.sin(ang[i]) * r * sy);
  for (let k = 1; k <= R; k++) {
    const rr = r * k / R * (0.78 + 0.22 * (k / R));
    for (let i = 0; i < N; i++) {
      const x0 = x + Math.cos(ang[i]) * rr * sx, y0 = y + Math.sin(ang[i]) * rr * sy, x1 = x + Math.cos(ang[i + 1]) * rr * sx, y1 = y + Math.sin(ang[i + 1]) * rr * sy;
      const mx = (x0 + x1) / 2 - (x0 + x1 - 2 * x) * 0.035, my = (y0 + y1) / 2 - (y0 + y1 - 2 * y) * 0.035;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(mx, my); g.lineTo(x1, y1); g.strokePath();
    }
  }
}
function drawBranch(g, x, y, ang, len, w, rnd) {
  const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
  g.lineStyle(w, 0x050d14, 0.95); g.lineBetween(x, y, x2, y2);
  if (len < 9) return;
  const n = len > 40 ? 3 : 2;
  for (let i = 0; i < n; i++) drawBranch(g, x2 - Math.cos(ang) * len * 0.15 * i, y2 - Math.sin(ang) * len * 0.15 * i, ang + (rnd() - 0.5) * 1.3, len * (0.55 + rnd() * 0.2), Math.max(1, w * 0.68), rnd);
}
function drawBones(g, x, y, k) {
  const BONE = 0xd5e0e4, DARK = 0x07131b, ys = y - 10, L = 74;
  const X = function (d) { return x + d * k; };
  g.fillStyle(0x03080c, 0.4); g.fillEllipse(X(L / 2), y - 1, L + 6, 5);
  g.lineStyle(2.4, BONE, 0.92); g.lineBetween(X(15), ys, X(L - 10), ys);
  g.fillStyle(BONE, 0.95);
  for (let i = 0; i < 12; i++) g.fillCircle(X(19 + i * 4.4), ys, 1.7);
  g.lineStyle(1.6, BONE, 0.85);
  for (let i = 0; i < 11; i++) {
    const bx = 18 + i * 4.4, h = 3 + 7.5 * Math.pow(Math.sin(Math.PI * (i + 0.6) / 11.4), 0.9);
    g.lineBetween(X(bx), ys, X(bx + 2.2), ys - h * 0.75); g.lineBetween(X(bx + 2.2), ys - h * 0.75, X(bx + 5), ys - h);
    g.lineBetween(X(bx), ys, X(bx + 2.2), ys + h * 0.75); g.lineBetween(X(bx + 2.2), ys + h * 0.75, X(bx + 5), ys + h);
  }
  g.lineStyle(1.2, BONE, 0.7);
  for (let i = 0; i < 6; i++) { const bx = 24 + i * 6; g.lineBetween(X(bx), ys - 11 + Math.abs(i - 2.5) * 0.9, X(bx + 2), ys - 15 + Math.abs(i - 2.5) * 0.9); }
  const tx = L - 10;
  g.lineStyle(1.8, BONE, 0.9); g.lineBetween(X(tx), ys, X(L + 2), ys - 11); g.lineBetween(X(tx), ys, X(L + 2), ys + 11); g.lineBetween(X(L + 2), ys - 11, X(L - 4), ys);  g.lineBetween(X(L + 2), ys + 11, X(L - 4), ys);
  g.lineStyle(1, BONE, 0.65); g.lineBetween(X(tx + 2), ys, X(L), ys - 6); g.lineBetween(X(tx + 2), ys, X(L), ys + 6); g.lineBetween(X(tx), ys, X(L + 1), ys);
  g.fillStyle(BONE, 0.2); g.fillEllipse(X(8), ys, 20, 17);
  g.lineStyle(2, BONE, 0.95); g.strokeEllipse(X(8), ys, 20, 17);
  g.lineBetween(X(-2), ys + 1, X(6), ys + 6); g.lineBetween(X(-2), ys - 1, X(5), ys - 5);
  g.lineStyle(1.4, BONE, 0.8); g.beginPath(); g.moveTo(X(14), ys - 7); g.lineTo(X(11), ys); g.lineTo(X(14), ys + 7); g.strokePath();
  g.fillStyle(DARK, 1); g.fillCircle(X(5), ys - 2, 3.1); g.lineStyle(1.2, BONE, 0.9); g.strokeCircle(X(5), ys - 2, 3.4);
}
function chainLinks(g, x0, y0, len, sway, time, ph) {
  const n = Math.floor(len / 9);
  g.lineStyle(1.6, 0x2d4352, 0.9);
  for (let i = 0; i < n; i++) {
    const t = i / n, ox = Math.sin(time / 1500 + ph) * sway * t * t, y = y0 + i * 9;
    g.strokeEllipse(x0 + ox, y + 4, i % 2 ? 3 : 5, 8);
  }
  const tx = x0 + Math.sin(time / 1500 + ph) * sway, ty = y0 + n * 9;
  g.fillStyle(0x16222c, 1); g.fillTriangle(tx - 5, ty + 2, tx + 5, ty + 2, tx, ty + 14);
  g.lineStyle(1.4, 0x3c5565, 0.9); g.beginPath(); g.moveTo(tx - 5, ty + 2); g.lineTo(tx, ty + 14); g.lineTo(tx + 5, ty + 2); g.strokePath();
}

function drawSlime(g, x, y, w, rnd) {
  g.fillStyle(0x2f5a3a, 0.55); g.fillRect(x, y - 5, w, 5);
  for (let i = 0; i < w / 7; i++) { const sx = x + 3 + i * 7 + rnd() * 3, h = 6 + rnd() * 12; g.lineStyle(1.6, 0x3d7a4c, 0.6); g.lineBetween(sx, y - 3, sx + (rnd() - 0.5) * 6, y - 3 - h); }
  g.fillStyle(0xcfd8d2, 0.5);
  for (let i = 0; i < w / 9; i++) g.fillCircle(x + 4 + i * 9 + rnd() * 4, y - 8 - rnd() * 5, 1.4 + rnd());
}
function drawShell(g, x, y, k) {
  g.fillStyle(0xb8b2a0, 0.6); g.fillEllipse(x, y - 3, 10, 7); g.lineStyle(1, 0x5f6258, 0.8);
  for (let i = -1; i <= 1; i++) g.lineBetween(x, y, x + i * 3, y - 6);
}
function drawNet(g, x, y, w, h) {
  g.lineStyle(1, 0x6f8591, 0.5);
  for (let i = 0; i <= 6; i++) g.lineBetween(x + i * w / 6, y - 2, x + i * w / 6 + 6, y - h);
  for (let j = 1; j <= 3; j++) g.lineBetween(x + j * 2, y - j * h / 3, x + w + j * 2, y - j * h / 3 + (j % 2 ? 2 : -2));
}
function drawArch(g, x, w, gy) {
  g.fillStyle(0x0a1d29, 1); g.fillRect(x, 0, 26, gy); g.fillRect(x + w - 26, 0, 26, gy); g.fillRect(x, 0, w, 34);
  g.fillStyle(0x1c3a4a, 0.8); g.fillRect(x, 34, w, 3); g.fillRect(x + 26, 0, 2, gy); g.fillRect(x + w - 28, 0, 2, gy);
}
function drawStain(g, x, y, w, h) {
  g.fillStyle(0x040c12, 0.22); g.fillEllipse(x, y, w, h); g.fillStyle(0x040c12, 0.14); g.fillEllipse(x + 4, y + h * 0.4, w * 0.6, h * 0.9);
}
function drawGrate(g, x, y, w, h) {
  g.fillStyle(0x03080c, 0.9); g.fillRect(x, y, w, h); g.lineStyle(2, 0x6b4a32, 0.75);
  for (let i = 0; i <= w; i += 8) g.lineBetween(x + i, y, x + i, y + h);
  g.lineStyle(2, 0x6b4a32, 0.6); g.strokeRect(x, y, w, h);
}

const HERO_H = 78;
// Per-frame scale. The jump, pull and celebrate frames were drawn with a smaller character than idle/run/swim (the hair is 0.84-0.94 of the idle one), so they are scaled up to keep the character the same size.
const HERO_FIX = { jump1: 1.10, jump2: 1.06, jump3: 1.02, pull0: 1.06, pull1: 1.06, pull2: 1.08, done0: 1.12, done1: 1.15 };
const PULL_T = 700;

function pu0(sc, time) { return (time - sc.pullAt) / PULL_T; }

class Level extends Phaser.Scene {
  constructor() { super('Level'); }

  preload() { Object.keys(HERO_IMGS).forEach(function (k) { this.load.image('h_' + k, HERO_IMGS[k]); }, this); }

  addDecor() {
    this.decorOn = !document.body.classList.contains('color');
    if (!this.decorOn) return;
    const rnd = mulberry(7), back = this.add.graphics().setDepth(0.3), far = this.add.graphics().setDepth(0.4), webs = this.add.graphics().setDepth(0.95), floorG = this.add.graphics().setDepth(2.7), slime = this.add.graphics().setDepth(2.75);
    for (let x = 0; x < LW; x += 360) drawArch(back, x + 60, 200, GY);
    for (let i = 0; i < 16; i++) drawStain(back, 40 + i * (LW / 16) + rnd() * 90, 70 + rnd() * 240, 60 + rnd() * 70, 40 + rnd() * 50);
    for (let s = 0; s < NSEC; s++) {
      drawGrate(back, colx(s, 1) + 190 + (s === 1 ? 20 : 0), 52, 46, 22);
    }
    back.fillStyle(0x4a3424, 0.7);
    [[0, 150], [1, 120], [2, 160]].forEach(function (p) { const x = colx(p[0], 1) + 300; back.fillRect(x, p[1], 260, 9); back.fillStyle(0x6b4a32, 0.8); back.fillRect(x - 3, p[1] - 2, 6, 13); back.fillRect(x + 257, p[1] - 2, 6, 13); back.fillStyle(0x4a3424, 0.7); });
    for (let i = 0; i < 5; i++) { const x = 150 + i * (LW / 5) + rnd() * 120; drawBranch(far, x, -4, Math.PI / 2 + (rnd() - 0.5) * 0.3, 22 + rnd() * 22, 2 + rnd(), rnd); }
    [[0, 1, 60], [colx(1, 1), 1, 55], [colx(1, SC) + T, -1, 55], [LW, -1, 50]].forEach(function (w) { drawWeb(webs, w[0], 0, w[2], w[1], 1, 0.2); });
    // Floor decoration (fish bones, shells, nets) was removed because it cluttered the view and added nothing.
    WALLS.forEach(function (wl) { drawSlime(slime, colx(wl.s, wl.c) - 6, GY, T + 12, rnd); });
    PITS.forEach(function (p) { drawSlime(slime, colx(p.s, p.a) - 22, GY, 22, rnd); drawSlime(slime, colx(p.s, p.b) + T, GY, 22, rnd); });
    const tints = [[0x0b0f12, 0.28, null], [0x0f2a1c, 0.16, null], [0x58b4e8, 0.07, 'add']];
    for (let s = 0; s < NZ; s++) {
      const r = this.add.rectangle(ZB[s], 0, ZB[s + 1] - ZB[s], H, tints[s][0], tints[s][1]).setOrigin(0).setDepth(1.3);
      if (tints[s][2]) r.setBlendMode(Phaser.BlendModes.ADD);
    }
    const mx = LW - 20;
    [[260, 0.07], [190, 0.08], [120, 0.1], [60, 0.14]].forEach(function (c) { this.add.circle(mx, GY - 60, c[0], 0xcfeeff, c[1]).setBlendMode(Phaser.BlendModes.ADD).setDepth(1.35); }, this);
    this.decorG = this.add.graphics().setDepth(0.9);
    this.fogG = this.add.graphics().setDepth(1.2);
    this.dripG = this.add.graphics().setDepth(1.8);
    this.chains = [[colx(0, 3) + 12, 45], [colx(0, 16), 36], [colx(1, 6) + 8, 54], [colx(2, 12) + 10, 40]];
    this.spiders = [[colx(0, 6) + 20, 24], [colx(1, 14) + 12, 20]];
    this.drips = [[colx(0, 5) + 14, 2300], [colx(0, 13) + 5, 3100], [colx(1, 4) + 9, 2700], [colx(1, 9) + 12, 3500], [colx(2, 9) + 20, 2900], [colx(2, 11) + 8, 3300]].map(function (d, i) { return { x: d[0], per: d[1], off: i * 480, z: zoneOf(d[0]) }; });
  }

  updateDecor(time) {
    if (!this.decorOn) return;
    const g = this.decorG; g.clear();
    this.chains.forEach(function (c, i) { chainLinks(g, c[0], 0, c[1], 3 + (i % 3), time, i * 1.7); }, this);
    this.spiders.forEach(function (sp, i) {
      const x = sp[0], y = sp[1] + Math.sin(time / 900 + i * 2) * 2;
      g.lineStyle(1, 0xb9c8d4, 0.35); g.lineBetween(x, 0, x, y);
      g.fillStyle(0x03080c, 1); g.fillCircle(x, y, 3.2); g.fillCircle(x, y + 5, 2.2);
      g.lineStyle(1.1, 0x03080c, 1);
      for (let j = -1; j <= 1; j += 2) for (let k = 0; k < 4; k++) { const ky = y - 2 + k * 2.6; g.lineBetween(x, ky, x + j * 7, ky - 3 + (k % 2) * 4); g.lineBetween(x + j * 7, ky - 3 + (k % 2) * 4, x + j * 9, ky + 3); }
      g.fillStyle(0xdfe8ee, 0.8); g.fillCircle(x - 1, y - 0.5, 0.7); g.fillCircle(x + 1, y - 0.5, 0.7);
    });
    const f = this.fogG; f.clear();
    for (let i = 0; i < 4; i++) {
      const sp = (i % 2 ? 1 : -0.7) * 0.008, x = ((i * 700 + time * sp) % (LW + 600) + LW + 600) % (LW + 600) - 300;
      f.fillStyle(0xb7d3e4, 0.012); f.fillEllipse(x, GY - 30 - (i % 2) * 40, 380, 34);
    }
    const d = this.dripG; d.clear();
    this.drips.forEach(function (dr) {
      const ph = ((time + dr.off) % dr.per) / dr.per, sy = this.surfAt(dr.x), fall = 0.45;
      if (ph >= fall && !dr.snd) { dr.snd = true; SFX.drip(Phaser.Math.Clamp(1 - Math.abs(this.player.x - dr.x) / 650, 0, 1)); } else if (ph < fall) dr.snd = false;
      if (ph < fall) { const t = ph / fall, y = sy * t * t; d.fillStyle(0xbfe0f2, 0.7); d.fillEllipse(dr.x, y, 2.4, 5); }
      else if (ph < fall + 0.25) { const t = (ph - fall) / 0.25; d.lineStyle(1.2, 0xdff1ff, 0.55 * (1 - t)); d.strokeEllipse(dr.x, sy + 1, 6 + t * 26, 2 + t * 5); }
    }, this);
  }

  surfAt(x) { return GY - this.W.at(x); }
  lvlAt(x) { return this.W.level(x); }

  create() {
    this.startTime = this.time.now;
    this.deaths = 0; this.coinCount = 0; this.gem = false;
    this.dead = false; this.done = false; this.checkpoint = 0;
    this.hp = HP_MAX; this.hurtUntil = 0; this.knockUntil = 0; this.knockV = 0;
    this.coyote = 0; this.buffer = 0; this.lastPull = 0;
    // Walls and pillars cut the water: it reaches them but does not pass, so it cannot lift the player over them.
    const doorDam = LEVEL.goal.s < NSEC - 1 ? [{ s: LEVEL.goal.s, c: LEVEL.goal.c }] : [];   // If there is a section after the door, the water stays on this side of it.
    this.W = makeWater(LW, LOW_H, HIGH_H, WALLS.concat(PLATS, doorDam).map(function (wl) { return [colx(wl.s, wl.c), colx(wl.s, wl.c) + T]; }));
    for (let z = 0; z < NZ; z++) this.W.fill(ZB[z], ZB[z + 1], START_HIGH[z] ? 1 : 0);
    this.zOpen = [0, 0, 0];
    this.hazards = []; this.coinObjs = []; this.plugObjs = []; this.ceilObjs = []; this.wasFloat = false; this.lastAmb = 0;

    this.physics.world.setBounds(0, 0, LW, H + 300);
    this.cameras.main.setBounds(0, 0, LW, H);
    const bg = this.add.graphics().setDepth(0), NB = 14;
    for (let i = 0; i < NB; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(new Phaser.Display.Color(8, 24, 36), new Phaser.Display.Color(24, 62, 80), NB, i);
      bg.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1); bg.fillRect(0, i * H / NB, LW, H / NB + 1);
    }
    if (document.body.classList.contains('color')) {   // Control group with the original background.
      bg.fillStyle(0x0c2431, 1);
      for (let x = 0; x < LW; x += 160) bg.fillRect(x + 20, 0, 36, GY);
      bg.lineStyle(1, 0x2a5c72, 0.28);
      for (let y = 40; y < GY; y += 40) bg.lineBetween(0, y, LW, y);
    }
    for (let s = 0; s < NSEC; s++) [4, 16].forEach(function (c) {
      const lx = colx(s, c) + T / 2;
      const cone = this.add.graphics().setDepth(0.5).setBlendMode(Phaser.BlendModes.ADD);
      cone.fillStyle(0xffd9a0, 0.05); cone.fillTriangle(lx, 18, lx - 130, GY, lx + 130, GY);
      [70, 44, 22].forEach(function (r) { this.add.circle(lx, 20, r, 0xffc46b, 0.07).setBlendMode(Phaser.BlendModes.ADD).setDepth(0.6); }, this);
      const l = this.add.graphics().setDepth(0.7);
      l.fillStyle(0x3b4a57, 1); l.fillRect(lx - 10, 0, 20, 10); l.fillStyle(0xffe2a8, 1); l.fillRoundedRect(lx - 8, 10, 16, 8, 3);
    }, this);

    const solids = this.physics.add.staticGroup(); this.solidsG = solids;
    const addSolid = function (scene, x, y, w, h, color, depth) {
      const r = scene.add.rectangle(x, y, w, h, color).setOrigin(0).setDepth(depth || 2);
      scene.physics.add.existing(r, true);
      solids.add(r);
      return r;
    };

    const isPit = function (s, c) { return PITS.some(function (p) { return p.s === s && c >= p.a && c <= p.b; }); };
    let runStart = null;
    for (let gc = 0; gc <= NSEC * SC; gc++) {
      const s = Math.floor(gc / SC), c = (gc % SC) + 1;
      const ground = gc < NSEC * SC && !isPit(s, c);
      if (ground && runStart === null) runStart = gc;
      if (!ground && runStart !== null) {
        const len = gc - runStart;
        addSolid(this, runStart * T, GY, len * T, H - GY, 0x2b3a4a);
        this.add.rectangle(runStart * T, GY, len * T, 6, 0x84a98c).setOrigin(0).setDepth(2.5);
        this.add.rectangle(runStart * T, GY, len * T, 2, 0xcdeac0).setOrigin(0).setDepth(2.6);
        const sg = this.add.graphics().setDepth(2.4); sg.lineStyle(1, 0x1c2835, 0.9);
        for (let x = runStart * T + T; x < (runStart + len) * T; x += T) sg.lineBetween(x, GY + 6, x, H);
        sg.lineBetween(runStart * T, GY + 70, (runStart + len) * T, GY + 70);
        runStart = null;
      }
    }
    const spikeG = this.add.graphics().setDepth(3);
    this.warnG = this.add.graphics().setDepth(3.2);
    PITS.forEach(function (p) {
      const x = colx(p.s, p.a), w = (p.b - p.a + 1) * T;
      addSolid(this, x, GY + T, w, H - GY - T, 0x1b2a38);
      const st = hazardStyle();
      drawSpikes(spikeG, x, GY + T, w, -1, st);
      this.hazards.push({ r: new Phaser.Geom.Rectangle(x + 4, GY + T - SPIKE_H, w - 8, SPIKE_H), kind: 'floor' });
    }, this);
    addSolid(this, colx(LEVEL.gem.s, LEVEL.gem.c), GY, T, T, 0x3d405b, 2.5);

    WALLS.forEach(function (wl) {
      const x = colx(wl.s, wl.c);
      addSolid(this, x, GY - WALL_H, T, WALL_H, 0x6b705c, 2.5);
      this.add.rectangle(x, GY - WALL_H, T, 4, 0xa3a98f).setOrigin(0).setDepth(2.6);
      const wg = this.add.graphics().setDepth(2.6); wg.lineStyle(1, 0x4a4e40, 0.9);
      for (let y = GY - 40; y > GY - WALL_H + 8; y -= 40) wg.lineBetween(x, y, x + T, y);
      wg.lineStyle(2, 0x2f4a3a, 0.55);
      wg.lineBetween(x + 2, GY - WALL_H + 5, x + T - 2, GY - WALL_H + 5);
    }, this);

    CEIL_SOLIDS.forEach(function (c) {
      addSolid(this, colx(c.s, c.a), GY - 5 * T, (c.b - c.a + 1) * T, T, 0x1b2a38, 2.5);
    }, this);
    CEIL_SPIKES.forEach(function (c) {
      const x = colx(c.s, c.a), w = (c.b - c.a + 1) * T, yb = GY - 4 * T;
      const st = hazardStyle();
      drawSpikes(spikeG, x, yb, w, 1, st);
      this.hazards.push({ r: new Phaser.Geom.Rectangle(x + 4, yb, w - 8, SPIKE_H), kind: 'ceil' });
      const near = SURGES.some(function (v) { return v.s === c.s && Math.abs(v.c - (c.a + c.b) / 2) <= 5; });   // Ceiling spikes that warn together with the surge.
      this.ceilObjs.push({ x: x, w: w, yb: yb, z: zoneOf(x + w / 2), st: st, warned: false, surge: near });
    }, this);

    // Stone pillars (plat row) for the crate parkour, and spiked sea mines on the floor (M).
    this.platRects = [];
    PLATS.forEach(function (pl) {
      const x = colx(pl.s, pl.c), h = pl.h * T, y = GY - h;
      addSolid(this, x, y, T, h, 0x3d4a57, 2.5);
      this.platRects.push({ x: x, y: y, w: T, h: h });
      const pg = this.add.graphics().setDepth(2.6);
      pg.fillStyle(0x4f5f6d, 1); pg.fillRect(x + 2, y + 6, T - 4, h - 6);
      pg.lineStyle(1, 0x2a3641, 0.95);
      for (let yy = y + T; yy < GY; yy += T) pg.lineBetween(x, yy, x + T, yy);
      pg.lineBetween(x + T / 2, y + 6, x + T / 2, y + Math.min(T, h));
      pg.fillStyle(0x84a98c, 1); pg.fillRect(x, y, T, 6); pg.fillStyle(0xcdeac0, 1); pg.fillRect(x, y, T, 2);
      pg.lineStyle(2, 0x1c2835, 0.9); pg.strokeRect(x, y, T, h);
    }, this);
    this.mines = MINES.map(function (m) {
      const mx = colx(m.s, m.c) + T / 2, cy = GY - MINE_FLOOR_CHAIN - MINE_R;
      this.hazards.push({ r: new Phaser.Geom.Rectangle(mx - MINE_HIT, cy - MINE_HIT, MINE_HIT * 2, MINE_HIT * 2), kind: 'mine' });
      return { x: mx };
    }, this);

    // Level 2 traps: the gate falls and the surge charges before it erupts.
    this.trapG = this.add.graphics().setDepth(3.3);
    this.surgeBusy = false; this.surgeAt = -1e9;
    this.gates = GATES.map(function (g) {
      const gx = colx(g.s, g.c), sol = addSolid(this, gx, 0, T, GY, 0x3a4550, 2.4).setVisible(false);
      sol.body.enable = false;
      if (MINE_UNDER_GATE) this.hazards.push({ r: new Phaser.Geom.Rectangle(gx + T / 2 - MINE_R + 3, GY - MINE_CHAIN - MINE_R * 2 + 3, MINE_R * 2 - 6, MINE_R * 2 - 6), kind: 'mine' });
      return { s: g.s, x: gx, px: colx(g.s, g.pc) + T / 2, st: 'up', t: 0, bottom: GATE_UP_Y, armed: true, sol: sol, hz: hazardStyle() };
    }, this);
    this.surges = SURGES.map(function (v) {
      return { s: v.s, x: colx(v.s, v.c) + T / 2, px: colx(v.s, v.pc) + T / 2, st: 'idle', t: 0 };
    }, this);

    this.waterG = this.add.graphics().setDepth(1.5);
    this.foamG = this.add.graphics().setDepth(1.62);
    this.dotG = this.add.graphics().setDepth(1.7);
    this.waveG = this.add.graphics().setDepth(1.65);
    this.floatingNow = false; this.floatSec = 0; this.sink = 0;
    this.climb = null; this.pushT = 0; this.swimSticky = false;
    this.pullAt = -9999; this.pullPlug = null; this.deadSince = 0; this.squash = 0; this.bounce = 0; this.wasGrounded = true; this.lastVy = 0; this.lastDust = 0; this.lead = 0;

    this.plugG = this.add.graphics().setDepth(3.5);
    this.linkPulses = []; this.seqNext = 1; this.seqDone = false; this.seqFailAt = 0;
    PLUGS.forEach(function (p) {
      const cx = colx(p.s, p.c) + T / 2;
      const hint = this.add.circle(cx, GY - 45, 9, 0x2f80ed, 0.35).setStrokeStyle(3, 0xbfe3ff).setDepth(6).setVisible(false);
      const td = TIMED_PLUGS.filter(function (tp) { return tp.s === p.s && tp.c === p.c; })[0];
      let sq = 0;
      SEQ_PLUGS.forEach(function (sp, idx) { if (sp[0] === p.s && sp[1] === p.c) sq = idx + 1; });
      const open = plugStartsOpen(p);
      this.plugObjs.push({
        s: p.s, z: p.z, cx: cx, c: p.c, hint: hint, by: GY - 15, open: open, lock: 0, lockDur: 1,
        timedDur: td ? td.dur : 0, timedEnd: (!open && td) ? this.time.now + td.dur * 1000 : 0, lastTick: 0,
        seqIdx: sq, linkPartner: null
      });
    }, this);
    LINKS.forEach(function (lk) {
      const findP = function (s, c) { return this.plugObjs.filter(function (o) { return o.s === s && o.c === c; })[0]; }.bind(this);
      const a = findP(lk[0], lk[1]), b = findP(lk[2], lk[3]);
      if (a && b) { a.linkPartner = b; b.linkPartner = a; }
    }, this);

    // Floating crates and gates that react to the water level.
    this.objG = this.add.graphics().setDepth(2.95);
    this.crates = CRATES.map(function (cr) {
      const cx = colx(cr.s, cr.c) + T / 2, w = 36, h = 32;
      const rect = this.add.rectangle(cx, GY - h / 2, w, h, 0x7c5836).setDepth(2.9).setAlpha(0);
      this.physics.add.existing(rect);
      rect.body.setAllowGravity(false).setImmovable(true).setSize(w, h);
      return { s: cr.s, c: cr.c, x: cx, w: w, h: h, z: zoneOf(cx), rect: rect, bob: Math.random() * 6 };
    }, this);
    this.wgates = WGATES.map(function (wg) {
      const gx = colx(wg.s, wg.c), sol = addSolid(this, gx, 0, T, GY, 0x3a4550, 2.4).setVisible(false);
      return { s: wg.s, c: wg.c, x: gx, z: zoneOf(gx + T / 2), open: 0, bottom: GY, wasOpen: false, sol: sol };
    }, this);
    BIRD_CUTS = this.wgates.map(function (wg) { return wg.x + T / 2; }).sort(function (a, b) { return a - b; });

    this.gaugeG = this.add.graphics().setDepth(2.9);
    this.gaugeHud = this.add.graphics().setScrollFactor(0).setDepth(10); this.gaugeA = 0;   // Single water gauge fixed on screen, only visible near a plug.
    this.stuckT = 0; this.hintPlug = null;
    this.pipeX = []; this.pipeL = [];
    for (let s = 0; s < PIPES.length; s++) {
      const x = colx(PIPES[s].s, PIPES[s].c), pg = this.add.graphics().setDepth(1);
      this.pipeX.push(x + 91); this.pipeL.push(x);
      pg.fillStyle(0x1f5fbf, 1); pg.fillRect(x + 3, 0, 24, 44);
      pg.fillStyle(0x2f80ed, 1); pg.fillRect(x + 5, 0, 20, 46);
      pg.fillStyle(0xbfe3ff, 0.4); pg.fillRect(x + 8, 0, 4, 40);
      pg.fillStyle(0x3b4a57, 1); pg.fillRect(x - 6, 0, 42, 6);
      pg.fillStyle(0x1f5fbf, 1); pg.fillRect(x, 38, 100, 22); pg.fillRect(x + 78, 58, 26, 18);
      pg.fillStyle(0x2f80ed, 1); pg.fillRect(x, 40, 100, 18); pg.fillRect(x + 80, 58, 22, 14);
      pg.fillStyle(0xbfe3ff, 0.4); pg.fillRect(x, 43, 100, 4);
      pg.fillStyle(0x9ad0ff, 1); pg.fillRect(x, 12, 30, 6); pg.fillRect(x, 28, 30, 5); pg.fillRect(x + 76, 72, 30, 6);
    }
    this.flowG = this.add.graphics().setDepth(1.4);
    this.lastSplash = 0;
    this.addDecor();

    const addCoin = function (scene, s, c, y) {
      if (WALLS.some(function (wl) { return wl.s === s && wl.c === c; })) y = Math.min(y, GY - WALL_H - 20);
      const o = scene.add.circle(colx(s, c) + T / 2, y, 8, 0xffd166).setStrokeStyle(2, 0xfff3b0).setDepth(3);
      scene.coinObjs.push(o);
    };
    LEVEL.coins.forEach(function (k) { addCoin(this, k.s, k.c, k.low ? GY - 14 : k.mid ? GY - 80 : GY - HIGH_H - 20); }, this);
    this.gemObj = this.add.rectangle(colx(LEVEL.gem.s, LEVEL.gem.c) + T / 2, GY - 18, 16, 16, 0x9b5de5).setAngle(45)
      .setStrokeStyle(2, 0xd9b8ff).setDepth(3);
    // Extra gems (letter g in the air row), green to tell them apart from the main gem.
    this.bonusObjs = (LEVEL.bonusGems || []).map(function (bg) {
      const o = this.add.rectangle(colx(bg.s, bg.c) + T / 2, GY - bg.h * T - 20, 14, 14, 0x3ddc97).setAngle(45).setStrokeStyle(2, 0xbaffe3).setDepth(3);
      this.tweens.add({ targets: o, y: o.y - 5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      return { o: o, got: false };
    }, this);
    this.bonusGot = 0;

    this.flagG = this.add.graphics().setDepth(3);
    this.flagX = LEVEL.flags.map(function (f) { return colx(f.s, f.c) + 8; });
    this.flagAnim = this.flagX.map(function () { return 0; });
    this.goalX = colx(LEVEL.goal.s, LEVEL.goal.c) + 12;
    this.goalOpen = 0;
    this.buildStory(); this.buildSigns();

    this.en = ENEMIES.map(function (e) { const x0 = colx(e.s, e.a), x1 = colx(e.s, e.b) + T; const o = { t: e.t, v: e.v, x0: x0, x1: x1, x: x0 + 20, dir: 1, st: 'fly', tm: 2 + Math.random() * 2, y: 0 }; if (e.t === 'crab') crabInit(o); else { birdInit(o); o.z = zoneOf(x0 + 20); o.sg = birdSegIdx(x0 + 20); const bb = birdBounds(o.z, o.sg); o.x0 = Math.max(o.x0, bb.lo - 20); o.x1 = Math.min(o.x1, bb.hi + 20); if (o.x1 - o.x0 < 200) o.x0 = Math.max(bb.lo - 20, o.x1 - 200); o.x = Phaser.Math.Clamp(o.x, bb.lo, bb.hi); } return o; });
    this.crabG = this.add.graphics().setDepth(1.45);
    this.enG = this.add.graphics().setDepth(4);
    this.sharkDens = SHARK_DENS.map(function (d) { return colx(d.s, d.c) + T / 2; });
    this.shark = { dx: this.sharkDens[0], z: zoneOf(this.sharkDens[0]), x: 0, y: 0, d: 1, st: 'hide', tm: 0, cd: 3, rest: 0, a: 1 };
    if (!document.body.classList.contains('color')) {
      if (!this.textures.exists('lamp')) {
        const tex = this.textures.createCanvas('lamp', 512, 512), cx = tex.getContext(), gr = cx.createRadialGradient(256, 256, 0, 256, 256, 256);
        gr.addColorStop(0, 'rgba(2,8,14,0)'); gr.addColorStop(0.45, 'rgba(2,8,14,0)'); gr.addColorStop(0.75, 'rgba(2,8,14,0.2)'); gr.addColorStop(1, 'rgba(2,8,14,0.4)');   // Vignette: more light around the player.
        cx.fillStyle = gr; cx.fillRect(0, 0, 512, 512); tex.refresh();
      }
      this.lamp = this.add.image(W / 2, H / 2, 'lamp').setScrollFactor(0).setDepth(9).setDisplaySize(2300, 2300);
    }
    this.player = this.add.rectangle(this.flagX[0] + 40, GY - 30, PW, PH, 0xe9ecef).setDepth(5).setAlpha(0);
    this.physics.add.existing(this.player);
    this.player.body.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, solids);
    this.crates.forEach(function (cr) { this.physics.add.collider(this.player, cr.rect); }, this);
    this.deathScaleX = 1; this.deathScaleY = 1; this.deathAngle = 0;
    this.eyes = this.add.rectangle(0, 0, 5, 7, 0x111111).setDepth(6).setAlpha(0);
    this.skin = this.add.graphics().setDepth(5);
    this.heroK = HERO_H / HERO_META.idle0.h;
    this.spr = this.add.image(0, 0, 'h_idle0').setOrigin(0.5, 1).setScale(this.heroK).setDepth(4.9);
    this.sprW = this.add.image(0, 0, 'h_sw14w').setOrigin(0.5, 1).setScale(this.heroK).setDepth(4.95).setVisible(false);
    this.facing = 1;
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    if (!this.textures.exists('vig')) {
      const tx = this.textures.createCanvas('vig', W, H), c = tx.getContext();
      const gr = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
      gr.addColorStop(0, 'rgba(3,12,20,0)'); gr.addColorStop(1, 'rgba(3,12,20,0.4)');
      c.fillStyle = gr; c.fillRect(0, 0, W, H); tx.refresh();
    }
    this.add.image(0, 0, 'vig').setOrigin(0).setScrollFactor(0).setDepth(9);
    const pill = this.add.graphics().setScrollFactor(0).setDepth(9.5);
    pill.fillStyle(0x06121a, 0.6); pill.fillRoundedRect(10, 8, 168, 32, 16);
    this.add.circle(24, 24, 8, 0xffd166).setScrollFactor(0).setDepth(10);
    this.coinText = this.add.text(40, 14, '0', { fontFamily: 'Trebuchet MS, system-ui, sans-serif', fontSize: '20px', color: '#fff' }).setScrollFactor(0).setDepth(10);
    this.deathIcon = this.add.circle(104, 24, 8, 0xe63946).setScrollFactor(0).setDepth(10);
    this.deathText = this.add.text(120, 14, '0', { fontFamily: 'Trebuchet MS, system-ui, sans-serif', fontSize: '20px', color: '#fff' }).setScrollFactor(0).setDepth(10);
    if (LEVEL.practice) { this.deathIcon.setVisible(false); this.deathText.setVisible(false); }   // Tutorial: failures are not counted.

    this.timerText = this.add.text(190, 14, '0:00.0', { fontFamily: 'Trebuchet MS, system-ui, sans-serif', fontSize: '20px', color: '#cfe8ff' }).setScrollFactor(0).setDepth(10).setVisible(false);
    this.finalMs = null;

    this.hpG = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.drawHp();

    const kb = this.input.keyboard;
    this.dbgG = null;
    kb.on('keydown-H', function () { setHit(!SHOW_HIT); });
    this.keys = kb.addKeys({ left: 'LEFT', right: 'RIGHT', a: 'A', d: 'D', up: 'UP', w: 'W', space: 'SPACE', e: 'E', down: 'DOWN', s: 'S', r: 'R', m: 'M' });
    this.dashKeys = DASH_ON ? kb.addKeys(DASH_KEYS) : null;
    this.dashT = 0; this.dashCd = 0; this.dashSafe = 0; this.dashDir = 1; this.dashFlash = 0;
    { const tb = document.getElementById('t-dash'); if (tb) tb.style.display = DASH_ON ? '' : 'none'; }
    this.dashG = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.dashTxt = this.add.text(48, 80, '', { fontFamily: 'Trebuchet MS, system-ui, sans-serif', fontSize: '13px', color: '#cfe8ff' }).setScrollFactor(0).setDepth(10).setVisible(false);
    this.dashUsed = false; this.dashTeachAlpha = 0;
    this.jumpWas = false;
    updateKeysHint(this.padSeen);

    // Opening cat cutscene in the Tutorial, and the title banner shown on entering each level.
    this.cutscene = null; this.cutT = 0; this.cutG = this.add.graphics().setDepth(6.2);
    this.hearts = [];
    const skipBtn = document.getElementById('cutskip');
    if (skipBtn) skipBtn.onclick = function () { this.skipCutscene(); }.bind(this);
    if (LEVEL.story.intro && !window.__skipIntroOnce) {
      this.startIntro();
    } else {
      window.__skipIntroOnce = false;
      if (skipBtn) skipBtn.style.display = 'none';
      showLevelTitle(CURRENT_LEVEL.name, CURRENT_LEVEL.desc, 120);
    }

    log('session_start', { ua: navigator.userAgent.slice(0, 80), warn: WARN, sound: SFX.available, look: document.body.classList.contains('color') ? 'color' : 'tragic' });
  }

  update(time, delta) {
    const dt = Math.min(delta, 50) / 1000;

    // A pipe pours water only if every plug in its stretch is plugged in.
    const W = this.W, zOpen = [0, 0, 0], srcs = [], sinks = [];
    this.plugObjs.forEach(function (p) {
      if (!p.open && p.timedDur && p.timedEnd > 0) {
        const remS = (p.timedEnd - time) / 1000;
        if (remS > 0 && remS <= 3 && time - (p.lastTick || 0) > 850) { p.lastTick = time; SFX.rattle(); }
        if (remS <= 0) {
          p.open = true; p.mode = 'buoy'; p.pt0 = time; p.kick = 1; p.timedEnd = 0; p.lock = time + PLUG_LOCK; p.lockDur = PLUG_LOCK;
          SFX.pull(false); this.burst(p.cx, GY - 8, 0xffd166, 8, 34, -50);
          log('plug_timeout', { section: p.s + 1 });
        }
      }
      if (p.open) { zOpen[p.z]++; sinks.push({ x: p.cx, q: WATER.QOUT }); }
    }, this);
    for (let z = 0; z < NZ; z++) if (!zOpen[z]) srcs.push({ x: this.pipeX[z], q: WATER.QIN * ((this.sharkDens || []).some(function (dn) { return zoneOf(dn) === z; }) ? 2 : 1) });   // The shark zone is long, so its pipe pours twice as much water.
    this.surges.forEach(function (v) { if (v.st === 'erupt') srcs.push({ x: v.x, q: SURGE_Q }); });   // The surge pours water through its vent.
    this.zOpen = zOpen;
    W.step(dt, srcs, sinks);
    this.updateObjects(dt, time);
    if (this.gaugeG) {
      this.gaugeG.clear();
      const gh = this.gaugeHud; gh.clear();
      // Gauge of the nearest plug: appears when the player gets close and fades when they leave.
      let near = null, nd = 1e9;
      if (GAUGE && !this.cutscene && !this.done) this.plugObjs.forEach(function (p) { const d = Math.abs(p.cx - this.player.x); if (d < nd) { nd = d; near = p; } }, this);
      const want = near && nd < 4 * T ? Phaser.Math.Clamp((4 * T - nd) / T, 0, 1) : 0;
      this.gaugeA += (want - this.gaugeA) * Math.min(1, dt * 8);
      if (near && this.gaugeA > 0.02) {
        const a = this.gaugeA, bw = 12, bh = 120, gx = this.cameras.main.width - 34, top = 96, lv = Phaser.Math.Clamp(this.lvlAt(near.cx), 0, 1), fh = lv * bh;
        gh.fillStyle(0x06121a, 0.6 * a); gh.fillRoundedRect(gx - 3, top - 3, bw + 6, bh + 6, 4);
        gh.fillStyle(lv > 0.85 ? 0xffd166 : 0x58b4e8, 0.95 * a); gh.fillRect(gx, top + bh - fh, bw, fh);
        gh.lineStyle(1.5, 0xdff1ff, 0.85 * a); gh.strokeRect(gx, top, bw, bh);
        gh.fillStyle(0xdff1ff, 0.95 * a); gh.fillTriangle(gx - 9, top, gx - 2, top - 4, gx - 2, top + 4);
        gh.fillTriangle(gx - 9, top + bh, gx - 2, top + bh - 4, gx - 2, top + bh + 4);
      }
    }
    const wg = this.waterG; wg.clear();
    this.waveG.clear(); this.foamG.clear();
    for (let i = 0; i < W.N;) {
      if (W.solid[i]) { i++; continue; }
      let j = i; while (j < W.N && !W.solid[j]) j++;
      const x0 = i * W.CW, x1 = j * W.CW;
      wg.fillStyle(0x2f80ed, 0.45);
      for (let x = x0; x < x1; x += 10) {
        const xa = x, xb = Math.min(x + 10, x1), ha = W.at(Math.min(xa + 0.01, x1)), hb = W.at(Math.max(xb - 0.01, x0));
        const la = Math.min(1, Math.max(0, (ha - LOW_H) / (HIGH_H - LOW_H))), lb = Math.min(1, Math.max(0, (hb - LOW_H) / (HIGH_H - LOW_H)));
        wg.fillPoints([{ x: xa, y: GY - ha }, { x: xb, y: GY - hb }, { x: xb, y: GY + T * Math.min(1, lb * 3) }, { x: xa, y: GY + T * Math.min(1, la * 3) }], true);
      }
      [[3, 0.9, 0, 0], [2, 0.35, 1.6, 7]].forEach(function (L) {
        this.waveG.lineStyle(L[0], 0x9ad0ff, L[1]); this.waveG.beginPath();
        for (let x = x0; x <= x1 + 11; x += 12) {
          const xx = Math.min(x, x1), hx = W.at(Math.max(x0 + 0.01, Math.min(xx, x1 - 0.01)));
          const amp = 2.2 * (0.35 + 0.65 * Math.min(1, (hx - LOW_H) / 30));
          const yy = GY - hx + L[3] * Math.min(1, (hx - LOW_H) / 20) + Math.sin(xx * 0.03 + time / 380 + L[2]) * amp;
          if (x === x0) this.waveG.moveTo(xx, yy); else this.waveG.lineTo(xx, yy);
        }
        this.waveG.strokePath();
      }, this);
      i = j;
    }
    for (let i = 1; i < W.N; i++) {
      if (W.solid[i - 1] || W.solid[i]) continue;
      const hh = Math.max(W.h[i - 1], W.h[i]), v = W.f[i] / Math.max(hh, 1);
      if (Math.abs(v) < 45 || hh < LOW_H + 6) continue;
      const sy = GY - hh, a = Math.min(0.7, Math.abs(v) / 300), off = ((time * v * 0.0012) % 24 + 24) % 24;
      this.foamG.lineStyle(2, 0xdff1ff, a);
      for (let k = -1; k < 1; k++) { const xx = i * W.CW + k * 24 + off - 12; this.foamG.lineBetween(xx, sy + 5, xx + Math.sign(v) * 9, sy + 5); }
    }
    this.plugG.clear();
    const plg = this.plugG;
    // Conduit pipes between linked plug pairs.
    LINKS.forEach(function (lk) {
      const a = this.plugObjs.filter(function (o) { return o.s === lk[0] && o.c === lk[1]; })[0];
      const b = this.plugObjs.filter(function (o) { return o.s === lk[2] && o.c === lk[3]; })[0];
      if (!a || !b) return;
      const yTop = GY - WALL_H - 18;
      plg.lineStyle(2.5, 0x38bdf8, 0.35);
      plg.beginPath(); plg.moveTo(a.cx, GY - 10); plg.lineTo(a.cx, yTop); plg.lineTo(b.cx, yTop); plg.lineTo(b.cx, GY - 10); plg.strokePath();
    }, this);
    for (let i = this.linkPulses.length - 1; i >= 0; i--) {
      const lp = this.linkPulses[i]; lp.t += dt * 1.9;
      if (lp.t >= 1) { this.linkPulses.splice(i, 1); continue; }
      const yTop = GY - WALL_H - 18, u = lp.t;
      let lx, ly;
      if (u < 0.25) { lx = lp.x0; ly = (GY - 10) + (yTop - (GY - 10)) * (u / 0.25); }
      else if (u < 0.75) { lx = lp.x0 + (lp.x1 - lp.x0) * ((u - 0.25) / 0.5); ly = yTop; }
      else { lx = lp.x1; ly = yTop + ((GY - 10) - yTop) * ((u - 0.75) / 0.25); }
      plg.fillStyle(0x7dd3fc, 0.95); plg.fillCircle(lx, ly, 5);
      plg.fillStyle(0xffffff, 0.7); plg.fillCircle(lx, ly, 2.2);
    }
    this.plugObjs.forEach(function (p) {
      const plugged = !p.open, cx = p.cx, surf = this.surfAt(p.cx);
      p.kick = (p.kick || 0) * 0.88; p.deny = (p.deny || 0) * 0.9;
      p.by = surf - 4 + Math.sin(time / 500 + cx) * 1.5 + p.kick * 9;
      plg.fillStyle(0x040b10, 1); plg.fillRoundedRect(cx - 19, GY, 38, 5, 2);
      const inX = cx, inY = GY - 8, outX = cx + 27, outY = GY - 4.5, ease = function (u) { return u * u * (3 - 2 * u); };
      const tt = (time - (p.pt0 === undefined ? -1e9 : p.pt0)) / PULL_T, H = this.handPos;
      let px = plugged ? inX : outX, py = plugged ? inY : outY, sw = plugged ? 42 : 30, sh = plugged ? 16 : 9;
      if (tt >= 0 && tt < 1 && p.mode === 'buoy') {
        const u = ease(tt); px = inX + (outX - inX) * u; py = inY + (outY - inY) * u - Math.sin(Math.PI * tt) * 14;
        sw = 42 - 12 * u; sh = 16 - 7 * u;
      } else if (tt >= 0 && tt < 1 && p.mode === 'plug' && H) {
        const carryX = H.x, carryY = H.y + 9.5;
        if (tt < 0.25) { const u = ease(tt / 0.25); px = outX + (carryX - outX) * u; py = outY + (carryY - outY) * u; sw = 30 + 6 * u; sh = 9 + 4 * u; }
        else if (tt < 0.7) { px = carryX; py = carryY; sw = 36; sh = 13; }
        else { const u = ease((tt - 0.7) / 0.3); px = carryX + (inX - carryX) * u; py = carryY + (inY - carryY) * u; sw = 36 + 6 * u; sh = 13 + 3 * u; }
      }
      const ax = px, ay = py - sh / 2;
      const bx = cx, byy = p.by + 11;
      const dist = Math.hypot(bx - ax, byy - ay), slack = Math.max(0, HIGH_H + 8 - dist), bulge = Math.min(34, slack * 0.4);
      plg.lineStyle(3, 0x9ad0ff, 0.95); plg.beginPath(); plg.moveTo(ax, ay);
      for (let i = 1; i <= 14; i++) {
        const t = i / 14, sb = Math.sin(Math.PI * t) * bulge;
        plg.lineTo(ax + (bx - ax) * t + sb * 0.5 * (1 + 0.3 * Math.sin(t * 11)), ay + (byy - ay) * t - sb * 0.9);
      }
      plg.strokePath();
      plg.fillStyle(0x1f5fbf, 1); plg.fillRoundedRect(px - sw / 2, py - sh / 2, sw, sh, 5);
      plg.fillStyle(0x2f80ed, 1); plg.fillRoundedRect(px - sw / 2, py - sh / 2, sw, sh * 0.72, 4);
      plg.fillStyle(0xbfe3ff, 0.5); plg.fillRect(px - sw / 2 + 5, py - sh / 2 + 2, sw * 0.45, 3);
      plg.lineStyle(2.2, 0xffd166, 1); plg.strokeCircle(px, py - sh / 2 - 3.5, 4);
      const bcx = cx + Math.sin(time / 25) * 4 * p.deny, wz = p, rem = Math.max(0, p.lock - time);
      const isLink = !!p.linkPartner, isTimed = p.timedDur > 0, isSeq = p.seqIdx > 0;
      const bodyCol = isLink ? 0x0e7490 : isTimed ? 0xb45309 : isSeq ? 0x6d28d9 : 0x1f5fbf;
      const topCol = isLink ? 0x06b6d4 : isTimed ? 0xf59e0b : isSeq ? 0x8b5cf6 : 0x2f80ed;
      plg.fillStyle(bodyCol, 1); plg.fillCircle(bcx, p.by, 13);
      plg.fillStyle(topCol, 1); plg.fillCircle(bcx, p.by - 1, 12);
      plg.fillStyle(0xbfe3ff, 0.9); plg.fillRect(bcx - 12, p.by - 3, 24, 5);
      plg.fillStyle(0xffffff, 0.7); plg.fillCircle(bcx - 5, p.by - 6, 3);
      if (isLink) { plg.lineStyle(2, 0x67e8f9, 0.85); plg.strokeCircle(bcx, p.by, 15.5); }
      if (!p.open && isTimed && p.timedEnd > time) {
        const tf = Phaser.Math.Clamp((p.timedEnd - time) / (p.timedDur * 1000), 0, 1);
        const tCol = tf < 0.25 ? (Math.floor(time / 120) % 2 ? 0xe63946 : 0xffd166) : tf < 0.5 ? 0xffd166 : 0x58b4e8;
        plg.fillStyle(0x06121a, 0.7); plg.fillCircle(bcx, p.by - 28, 11);
        plg.lineStyle(3.2, tCol, 1); plg.beginPath();
        plg.arc(bcx, p.by - 28, 8.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * tf, false); plg.strokePath();
      }
      if (isSeq) {
        const n = p.seqIdx, sp = 9, sx0 = cx - ((n - 1) * sp) / 2, sy = GY - 34;
        const fail = time < this.seqFailAt, lit = this.seqDone || !p.open;
        for (let q = 0; q < n; q++) {
          plg.fillStyle(fail ? 0xe63946 : lit ? 0x52b788 : 0xd9b8ff, 0.95);
          plg.fillCircle(sx0 + q * sp, sy, 3.1);
          plg.lineStyle(1, 0x06121a, 0.9); plg.strokeCircle(sx0 + q * sp, sy, 3.1);
        }
      }
      if (rem > 0) {
        plg.fillStyle(0x000000, 0.3); plg.fillCircle(bcx, p.by, 13);
        plg.lineStyle(3, p.deny > 0.1 ? 0xe63946 : 0xffd166, 0.95); plg.beginPath();
        plg.arc(bcx, p.by, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - rem / wz.lockDur), false); plg.strokePath();
      }
      plg.lineStyle(2, 0x9ad0ff, 0.5); plg.strokeEllipse(cx, surf + 1, 34, 6);
      if (p.kick > 0.05) { plg.lineStyle(2, 0xffffff, p.kick * 0.8); plg.strokeEllipse(cx, surf + 1, 34 + (1 - p.kick) * 60, 6 + (1 - p.kick) * 14); }
      if (!plugged && this.W.at(cx) > LOW_H + 2) {
        for (let i = 0; i < 3; i++) {
          const r = 22 - ((time / 28 + i * 7.5) % 22);
          plg.lineStyle(2, 0xdff1ff, Math.min(0.8, r / 22)); plg.strokeEllipse(cx, surf + 2, r * 2, r * 0.45);
        }
      }
    }, this);
    this.flowG.clear();
    for (let s = 0; s < NZ; s++) {
      const fx = this.pipeX[s], top = 76, bot = this.surfAt(this.pipeX[s]) + 2, len = bot - top;
      const px = this.pipeL[s], L1 = 49, L2 = 76, L3 = 24, tot = L1 + L2 + L3;
      this.flowG.fillStyle(0xdff1ff, 0.75);
      for (let k = 0; k < 6; k++) {
        const u = (time * 0.12 + k * (tot / 6)) % tot;
        if (u < L1) this.flowG.fillRect(px + 12, u, 6, 8);
        else if (u < L1 + L2) this.flowG.fillRect(px + 15 + (u - L1), 46, 8, 6);
        else this.flowG.fillRect(px + 88, 49 + (u - L1 - L2), 6, 8);
      }
      const filling = !this.zOpen[s] && this.lvlAt(this.pipeX[s]) < 0.999, sw = filling ? 28 : (this.zOpen[s] ? 12 : 18);
      this.flowG.fillStyle(0x2f80ed, 0.85); this.flowG.fillRect(fx - sw / 2, top, sw, len);
      if (filling) { this.flowG.fillStyle(0xdff1ff, 0.5); this.flowG.fillCircle(fx, 78, 11 + Math.sin(time / 80) * 2); }
      this.flowG.fillStyle(0xbfe3ff, 0.55);
      for (let k = 0; k <= len / 28; k++) {
        const yy = top + ((time * 0.4 + k * 28) % len);
        this.flowG.fillRect(fx - sw / 2 + 3 + (k % 3) * (sw / 4), yy, 3, Math.min(14, bot - yy));
      }
      this.flowG.fillStyle(0xffffff, 0.35); this.flowG.fillEllipse(fx, bot, 50 + (filling ? 26 : 0), 9);
      this.flowG.fillStyle(0xffffff, 0.7);
      for (let j = 0; j < 5; j++) this.flowG.fillCircle(fx + Math.sin(time / 90 + j * 2) * 15, bot - 1 + Math.cos(time / 110 + j) * 2, 4 + (j % 2) * 2);
    }
    if (time - this.lastSplash > 70) {
      this.lastSplash = time;
      for (let s = 0; s < NZ; s++) {
        const filling = !this.zOpen[s] && this.lvlAt(this.pipeX[s]) < 0.999;
        if (filling || Math.random() < 0.5) this.burst(this.pipeX[s] + (Math.random() - 0.5) * (filling ? 22 : 14), this.surfAt(this.pipeX[s]), 0xdff1ff, filling ? 3 : 2, filling ? 60 : 46, filling ? -34 : -26);
      }
    }
    this.dotG.clear(); this.dotG.lineStyle(2, 0x9ad0ff, 0.8);
    PLUGS.forEach(function (p) {
      if (this.lvlAt(colx(p.s, p.c) + T / 2) > 0.5) return;
      const x0 = colx(p.s, p.c) - T, y = GY - HIGH_H;
      for (let x = x0; x < x0 + 3 * T; x += 14) this.dotG.lineBetween(x, y, x + 7, y);
    }, this);

    this.warnG.clear();
    if (WARN) {
      const ppx = this.player.x;
      this.ceilObjs.forEach(function (o) {
        const lv = Math.max(this.lvlAt(o.x + 8), this.lvlAt(o.x + o.w / 2), this.lvlAt(o.x + o.w - 8));
        const active = (!this.zOpen[o.z] && lv > 0.02) || lv > 0.8 || (o.surge && this.surgeBusy);
        if (!active) { o.warned = false; return; }
        const gap = Math.max(o.x - ppx, ppx - (o.x + o.w), 0), close = gap < 7 * T;
        const pulse = 0.5 + 0.5 * Math.sin(time / (close ? 90 : 300)), on = Math.floor(time / (close ? 150 : 420)) % 2 === 0;
        const tipY = o.yb + SPIKE_H, bot = GY - HIGH_H + 6;
        this.warnG.fillStyle(o.st.color, 0.16 + 0.32 * pulse * (close ? 1 : 0.6));
        this.warnG.fillRect(o.x + 2, tipY, o.w - 4, bot - tipY);
        if (on) drawSpikes(this.warnG, o.x, o.yb, o.w, 1, { color: 0xffffff, shape: o.st.shape }, close ? 0.85 : 0.5);
        if (close) this.alertT = time + 400;
        if (close && !o.warned) { o.warned = true; SFX.warn(); }
      }, this);
    }
    if (time - this.lastAmb > 150) {
      this.lastAmb = time;
      let pd = 1e9; for (let i = 0; i < this.pipeX.length; i++) pd = Math.min(pd, Math.abs(this.player.x - this.pipeX[i]));
      SFX.ambience(this.floatingNow, Phaser.Math.Clamp(1 - pd / 450, 0, 1));
    }

    this.timerText.setVisible(SHOW_TIMER);
    if (SHOW_TIMER) {
      const ms = this.finalMs !== null ? this.finalMs : Math.max(0, this.time.now - this.startTime), tt = Math.floor(ms / 100) / 10;
      this.timerText.setText(Math.floor(tt / 60) + ':' + ('0' + Math.floor(tt % 60)).slice(-2) + '.' + Math.round((tt % 1) * 10));
    }
    this.updateDecor(time);
    this.drawFlagsAndGoal(time);
    this.updateSigns(dt);
    this.drawCat(time);
    this.drawTraps(time);
    this.drawDash(time);
    this.drawSkin(time);
    const PAD = this.readPad();
    if (Phaser.Input.Keyboard.JustDown(this.keys.m)) SFX.toggle();
    if (this.cutscene) { this.updateCutscene(dt, time, PAD); return; }
    if (this.done) { padEnd(PAD); return; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.r) || PAD.restart) { window.__skipIntroOnce = true; this.scene.restart(); return; }
    if (this.dead) return;

    const b = this.player.body, k = this.keys;
    let dir = 0;
    if (k.left.isDown || k.a.isDown || TOUCH.left || PAD.left) dir -= 1;
    if (k.right.isDown || k.d.isDown || TOUCH.right || PAD.right) dir += 1;
    const wallTop = GY - WALL_H;
    // Safety net against passing through walls (dash or frame drops): if the body ends up inside a wall without climbing, it is pushed out on the side it came from.
    if (!this.climb) {
      const self = this;
      WALLS.forEach(function (wl) {
        const wx = colx(wl.s, wl.c);
        const cxp = (b.left + b.right) / 2;
        if (cxp > wx + 4 && cxp < wx + T - 4 && b.bottom > wallTop + 16) {
          const fromLeft = (self.prevPX === undefined ? self.player.x : self.prevPX) < wx + T / 2;
          b.reset(fromLeft ? wx - PW / 2 - 1 : wx + T + PW / 2 + 1, self.player.y);
          self.dashT = 0;
        }
      });
    }
    this.prevPX = this.player.x;
    if (this.climb) {
      const c = this.climb, over = Math.abs(this.player.x - (c.wx + T / 2)) < 12;
      if (c.ladder) {   // Ladder-like climb up the wall from the floor to go back to the previous zone.
        dir = c.side; this.coyote = 0; this.buffer = 0; b.setVelocityY(-170);
        if (b.bottom <= wallTop - 4) { c.ladder = false; c.t0 = time; b.setVelocityY(-150); }
        else if (time > c.t0 + 3000) this.climb = null;
      } else if ((b.blocked.down && time > c.t0 + 150) || time > c.t0 + 900) { if (b.blocked.down) { this.squash = 0.7; this.burst(this.player.x, this.player.y + PH / 2, 0xcdd9e3, 4, 30, -6); } this.climb = null; }
      else if (!over) dir = c.side;
    }
    b.setVelocityX(time < this.knockUntil ? this.knockV : dir * SPEED);
    this.inputDir = dir;
    if (dir) this.facing = dir;
    if (!dir && this.pullPlug && time - this.pullAt >= 0 && time - this.pullAt < PULL_T * 0.6) {
      const m3 = HERO_META.jump3, off = this.pullPlug.mode === 'plug' ? (m3.hand[0] - m3.ax) * this.heroK : 24;
      b.setVelocityX(Phaser.Math.Clamp((this.pullPlug.sx - this.facing * off - this.player.x) * 10, -110, 110));
    }
    this.lead += ((dir ? dir * 80 : this.facing * 30) - this.lead) * 0.04;
    this.cameras.main.setFollowOffset(-this.lead, 0);

    const sec = Phaser.Math.Clamp(Math.floor(this.player.x / (SC * T)), 0, NSEC - 1);
    const zn = zoneOf(this.player.x);
    const pLvl = this.lvlAt(this.player.x), surf = this.surfAt(this.player.x);
    if (this.climb || pLvl < SWIM_EXIT) this.swimSticky = false;   // Hysteresis, so the player does not flip between swimming and walking constantly.
    // Standing on a crate does not count as swimming, so the player can jump from it even if it floats.
    const onCrate = this.crates.some(function (cr) { const top = cr.rect.y - cr.h / 2; return b.bottom >= top - 6 && b.bottom <= top + 6 && b.right > cr.rect.x - cr.w / 2 && b.left < cr.rect.x + cr.w / 2 && b.velocity.y > -60; });
    if (onCrate) this.swimSticky = false;
    const hopping = time < (this.crateHopUntil || 0);   // Jump from the water onto a crate: the player is not floated again during the impulse.
    const floating = !this.climb && !onCrate && !hopping && ((pLvl >= SWIM_ENTER && b.bottom >= surf - 6) || (pLvl >= SWIM_EXIT && !!this.swimSticky));
    if (floating) this.swimSticky = true;
    if (floating && !this.wasFloat) { SFX.splash(); this.burst(this.player.x, surf, 0xdff1ff, 10, 70, -34); this.burst(this.player.x, surf, 0x9ad0ff, 4, 40, -18); }
    this.wasFloat = floating;
    b.setAllowGravity(!floating); this.floatingNow = floating; this.floatSec = zn;
    if (floating) {
      // Pillars cannot be swum past: next to a pillar the water no longer lifts the player, and a pillar blocks anyone floating less than 48 px above its top (a crate is needed).
      let swimTo = surf - 3 + 10 * (1 - pLvl);
      this.pillarBlock = 0;
      for (let i = 0; i < this.platRects.length; i++) {
        const pl = this.platRects[i];
        if (b.bottom <= pl.y - 48) continue;   // Far above the pillar (very high water): the player swims past it.
        const px0 = this.player.x, near = Math.abs(px0 - (pl.x + pl.w / 2)) < pl.w / 2 + PW / 2 + 12;
        if (near) swimTo = Math.max(swimTo, b.bottom);
        if (pl.x >= px0 && pl.x - px0 < PW / 2 + 16) this.pillarBlock = 1;
        else if (pl.x + pl.w <= px0 && px0 - (pl.x + pl.w) < PW / 2 + 16) this.pillarBlock = -1;
      }
      b.setVelocityY(Phaser.Math.Clamp((swimTo - b.bottom) * 8, -180, 180));
      this.coyote = 0;
    }

    // Underwater dash: a short push in the facing direction, with a cooldown and a moment of shark immunity.
    if (DASH_ON) {
      const dk = this.dashKeys, JD = Phaser.Input.Keyboard.JustDown;
      const dashPress = JD(dk.dx) || JD(dk.dz) || JD(dk.dk) || JD(dk.dl) || JD(dk.dc) || JD(dk.dsh) || TOUCH.dash || PAD.dash;
      TOUCH.dash = false;
      const wasCd = this.dashCd;
      if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt);
      if (wasCd > 0 && this.dashCd === 0) { this.dashFlash = time + 450; SFX.ready(); }
      if (dashPress && this.dashT <= 0 && this.dashCd <= 0 && floating && !this.climb && time >= this.knockUntil) {
        this.dashT = DASH_T; this.dashCd = DASH_CD; this.dashDir = dir || this.facing || 1; this.facing = this.dashDir;
        this.dashSafe = time + DASH_T * 1000 + DASH_SAFE * 1000;
        if (!this.dashUsed) { this.dashUsed = true; this.dashFlash = time + 500; this.burst(this.player.x, surf - 16, 0x7dd3fc, 12, 80, -30); }
        SFX.dash(); rumble(60, 0.25); log('dash', { section: sec + 1, x: Math.round(this.player.x) });
        this.burst(this.player.x, surf, 0xdff1ff, 8, 60, -20);
      }
      if (this.dashT > 0) {
        this.dashT -= dt;
        b.setVelocityX(this.dashDir * DASH_V); this.inputDir = this.dashDir;
        if (this.dashT > 0 && Math.random() < 0.9) this.burst(this.player.x - this.dashDir * 14, this.player.y + 8, 0xdff1ff, 1, 20, -6);
        if (!floating) this.dashT = 0;
      }
    }

    if (floating && this.pillarBlock && Math.sign(b.velocity.x) === this.pillarBlock) b.setVelocityX(0);   // A dash also stops against a pillar.
    let wallNear = null;
    if (floating && dir && !this.climb) {
      this.climbs.forEach(function (cl) {
        const wx = cl.wx;
        if (dir > 0 && b.right > wx - 16 && b.right < wx + 6) wallNear = { wx: wx, side: 1, top: cl.top };
        if (dir < 0 && b.left < wx + T + 16 && b.left > wx + T - 6) wallNear = { wx: wx, side: -1, top: cl.top };
      });
    }
    this.pushT = (wallNear && surf - wallNear.top <= CLIMB_MAX) ? this.pushT + dt : 0;
    if (wallNear && surf - wallNear.top <= CLIMB_MAX && (this.pushT > 0.14 || this.buffer > 0)) {
      const rise = (b.bottom - wallNear.top) + 10;
      this.climb = { wx: wallNear.wx, side: wallNear.side, t0: time, top: wallNear.top };
      b.setAllowGravity(true);
      b.setVelocityY(-Math.sqrt(2 * this.physics.world.gravity.y * rise));
      this.buffer = 0; this.pushT = 0; this.floatingNow = false; this.coyote = 0; this.facing = wallNear.side;
      this.burst(this.player.x, surf, 0xdff1ff, 8, 50, -26);
      SFX.climb(); log('climb', { section: sec + 1 });
    }

    // Going back to the previous zone: pressed against the wall on its lower side with high water on the other side, the player climbs the wall like a ladder.
    this.ladderT = this.ladderT || 0;
    let ladderWall = null;
    if (!this.climb && !floating && dir < 0 && b.blocked.down && !this.dead && time >= this.knockUntil) {
      WALLS.forEach(function (wl) {
        const wx = colx(wl.s, wl.c);
        if (b.left < wx + T + 10 && b.left > wx + T - 6) { const lvO = this.lvlAt(wx - 8); if (WALL_H - HIGH_H * lvO <= CLIMB_MAX) ladderWall = wx; }
      }, this);
    }
    this.ladderT = ladderWall !== null ? this.ladderT + dt : 0;
    if (ladderWall !== null && this.ladderT > 0.25) {
      this.climb = { wx: ladderWall, side: -1, t0: time, ladder: true };
      this.ladderT = 0; this.facing = -1; this.coyote = 0; this.buffer = 0;
      this.burst(this.player.x, this.player.y + PH / 2, 0xcdd9e3, 4, 30, -6);
      SFX.climb(); log('climb', { section: sec + 1, back: true });
    }

    const jumpDown = k.up.isDown || k.w.isDown || k.space.isDown || TOUCH.jump || PAD.jump;
    if (jumpDown && !this.jumpWas) this.buffer = BUFFER_S; else this.buffer -= dt;
    this.jumpWas = jumpDown;
    if (b.blocked.down || b.touching.down) this.coyote = COYOTE_S; else this.coyote -= dt;
    // Swimming next to a floating crate, jumping lifts the player on top of it.
    if (this.buffer > 0 && floating && !this.climb && time >= this.knockUntil) {
      const cr = this.crates.filter(function (c) {
        const top = c.rect.y - c.h / 2, dx = Math.abs(c.rect.x - this.player.x);
        return dx < c.w / 2 + b.width / 2 + 16 && b.bottom - top > -6 && b.bottom - top < 70;
      }, this)[0];
      if (cr) {
        this.crateHopUntil = time + 450; this.swimSticky = false; this.wasFloat = false;
        b.setAllowGravity(true); b.setVelocityY(JUMP_V); this.buffer = 0; this.coyote = 0;
        this.squash = -0.6; this.burst(this.player.x, surf, 0xdff1ff, 8, 60, -30); SFX.jump(); log('crate_hop', { section: sec + 1 });
      }
    }
    if (this.buffer > 0 && this.coyote > 0 && !floating && !this.climb) {
      b.setVelocityY(JUMP_V); this.buffer = 0; this.coyote = 0;
      this.squash = -0.6; this.burst(this.player.x, this.player.y + PH / 2, 0xcdd9e3, 4, 34, -6); SFX.jump();
    }

    const grounded = b.blocked.down;
    if (grounded && !this.wasGrounded && this.lastVy > 220) { SFX.land(); this.squash = 1; this.burst(this.player.x, this.player.y + PH / 2, 0xcdd9e3, this.lastVy > 420 ? 12 : 6, this.lastVy > 420 ? 64 : 44, -8); }
    this.wasGrounded = grounded; this.lastVy = b.velocity.y;
    if (dir && time - this.lastDust > 150 && (grounded || floating)) {
      this.lastDust = time;
      if (floating) { this.burst(this.player.x - dir * 10, surf, 0xdff1ff, 2, 22, -8); SFX.stroke(); }
      else this.burst(this.player.x - dir * 8, this.player.y + PH / 2, 0xb8c4d0, 1, 14, -6);
    }
    if (dir && grounded && !floating && time - (this.lastStep || 0) > 270) {
      this.lastStep = time; const wetFt = this.lvlAt(this.player.x) > 0.02;
      SFX.step(wetFt); if (wetFt) this.burst(this.player.x, surf, 0xdff1ff, 2, 18, -8);
    }
    if (floating && this.buffer > 0) { this.bounce = 1; this.buffer = 0; this.burst(this.player.x, surf, 0xdff1ff, 5, 36, -20); }

    // Counts how long the player has been near a plug that was never pulled.
    this.hintPlug = null;
    if (HINT && !this.dead && !this.done) {
      let best = HINT_RANGE;
      this.plugObjs.forEach(function (p) { const dd = Math.abs(this.player.x - p.cx); if (!p.pulled && dd < best) { best = dd; this.hintPlug = p; } }, this);
    }
    if (this.hintPlug) { this.stuckT += dt; if (this.stuckT > HINT_AFTER && !this.hintLogged) { this.hintLogged = true; log('hint_shown', { section: this.hintPlug.s + 1 }); } }
    else this.stuckT = 0;

    let near = null;
    for (let i = 0; i < this.plugObjs.length; i++) {
      const p = this.plugObjs[i], d = Math.abs(this.player.x - p.cx);
      const hot = this.hintPlug === p && this.stuckT > HINT_AFTER;
      p.hint.setPosition(p.cx, p.by - 84); p.hint.setVisible(d < T * 1.1 || hot);
      if (hot) { const k = 0.5 + 0.5 * Math.sin(time / 170); p.hint.setScale(1.3 + 0.7 * k); if (!p.hint.hot) { p.hint.setStrokeStyle(3, 0xffd166); p.hint.hot = true; } }
      else if (p.hint.hot) { p.hint.setScale(1); p.hint.setStrokeStyle(3, 0xbfe3ff); p.hint.hot = false; }
      const wetBlock = p.open && this.W.at(p.cx) - LOW_H > CLOSE_MAX_H;   // A plug cannot be closed while water is coming out.
      const locked = time < p.lock || wetBlock, col = locked ? 0x6b7280 : 0x2f80ed;
      if (p.hint.hcol !== col) { p.hint.setFillStyle(col, 0.35); p.hint.hcol = col; }
      if (d < T * 1.1) near = p;
    }
    const pull = Phaser.Input.Keyboard.JustDown(k.e) || Phaser.Input.Keyboard.JustDown(k.down) ||
                 Phaser.Input.Keyboard.JustDown(k.s) || TOUCH.pull || PAD.pull;
    TOUCH.pull = false;
    if (pull && near && time - this.lastPull > 250) {
      this.lastPull = time;
      near.pulled = true; this.stuckT = 0; this.hintLogged = false;
      const wasPlugged = !near.open, wetBlock = near.open && this.W.at(near.cx) - LOW_H > CLOSE_MAX_H;
      const seqLocked = false;   // Disabled: a completed sequence used to lock the plugs so the water could not be lowered.
      if (time < near.lock || wetBlock || seqLocked) {
        near.deny = 1; rumble(40, 0.2); SFX.blocked(); log('plug_blocked', { section: near.s + 1, wet: wetBlock });
      } else if (near.seqIdx > 0 && !wasPlugged && near.seqIdx !== this.seqNext) {
        // Wrong order in a plug sequence (B5): the sequence resets.
        this.seqFailAt = time + 650; this.seqNext = 1; near.deny = 1;
        SFX.blocked(); rumble(80, 0.3);
        this.plugObjs.forEach(function (op) {
          if (op.seqIdx > 0 && !op.open) {
            op.open = true; op.mode = 'buoy'; op.pt0 = time; op.kick = 1; op.lock = time + PLUG_LOCK; op.lockDur = PLUG_LOCK;
            this.burst(op.cx, GY - 8, 0xe63946, 6, 30, -40);
          }
        }, this);
        log('seq_fail', { section: near.s + 1, got: near.seqIdx });
      } else {
        near.mode = wasPlugged ? 'buoy' : 'plug'; near.pt0 = time;
        near.sx = wasPlugged ? near.cx : near.cx + 27;
        near.open = wasPlugged; SFX.pull(!near.open);
        near.lockDur = PLUG_LOCK; near.lock = time + near.lockDur;
        if (!near.open && near.timedDur) near.timedEnd = time + near.timedDur * 1000;
        else if (near.open) near.timedEnd = 0;
        if (near.seqIdx > 0 && !near.open) {
          this.seqNext++;
          if (this.seqNext > SEQ_PLUGS.length) {
            this.seqDone = true; SFX.gem();
            this.burst(near.cx, GY - 24, 0x52b788, 12, 60, -50);
          } else SFX.ready();
        } else if (near.seqIdx > 0 && near.open) {
          if (this.seqDone) { this.seqDone = false; this.seqNext = near.seqIdx; } else this.seqNext = Math.max(1, near.seqIdx);
        }
        if (near.linkPartner) {
          const lp = near.linkPartner;
          lp.open = !near.open; lp.mode = lp.open ? 'buoy' : 'plug'; lp.pt0 = time;
          lp.kick = 1; lp.lockDur = PLUG_LOCK; lp.lock = time + PLUG_LOCK;
          this.linkPulses.push({ x0: near.cx, x1: lp.cx, t: 0 });
          this.burst(lp.cx, !lp.open ? lp.by : GY - 8, 0x67e8f9, 8, 36, -50);
        }
        log('plug_pull', { section: near.s + 1, to: near.open ? 'low' : 'high', open: near.open });
        this.burst(near.cx, !near.open ? near.by : GY - 8, 0x9ad0ff, 8, 34, -50);
        rumble(90, 0.35); near.kick = 1; this.bounce = 0.25; this.pullAt = time; this.pullPlug = near; this.pullSwim = this.floatingNow;
        const dxp = near.sx - this.player.x; if (Math.abs(dxp) > 3) this.facing = dxp > 0 ? 1 : -1; this.cameras.main.shake(70, 0.002);
      }
    }

    const pb = this.damageBox();
    if (this.lamp) {
      const c = this.cameras.main; this.lamp.setPosition(this.player.x - c.scrollX, this.player.y - c.scrollY - 20);
      if (this.flNext === undefined) { this.flNext = time + 4000; this.flUntil = 0; }
      const alert = time < (this.alertT || 0), hiW = this.lvlAt(this.player.x) > 0.85;
      if (time > this.flNext) { this.flUntil = time + 160 + Math.random() * 240; this.flNext = time + (alert ? 700 : hiW ? 3500 : 8000) * (0.6 + Math.random() * 0.8); SFX.zap(); }
      let f = 0.012 * Math.sin(time / 130) * Math.sin(time / 71);
      if (time < this.flUntil) f += (Math.sin(time / 21) > 0 ? 0.2 : 0.05) * (alert ? 1.3 : 1);
      this.lamp.setDisplaySize(2300 * (1 - f), 2300 * (1 - f));
    }
    if (this.hp === 1) { this.drawHp(time); if (time - (this.lastBeat || 0) > 950) { this.lastBeat = time; SFX.beat(); } }
    if (this.updateEnemies(dt, pb, sec, time)) return;
    if (this.updateTraps(dt, time, pb, sec)) return;
    for (let i = 0; i < this.hazards.length; i++) {
      if (Phaser.Geom.Intersects.RectangleToRectangle(pb, this.hazards[i].r)) { this.die(this.hazards[i].kind === 'ceil' && time - this.surgeAt < 6000 ? 'surge_spikes' : this.hazards[i].kind + '_spikes', sec); return; }
    }
    if (b.y > H + 40) { this.die('fall', sec); return; }

    for (let i = this.coinObjs.length - 1; i >= 0; i--) {
      const c = this.coinObjs[i];
      // A coin is picked up when it touches the player's enlarged body (extra margin on top, so it can be reached with the head when jumping), not only the center.
      const pbd = this.player.body, cpx = Phaser.Math.Clamp(c.x, pbd.left - 6, pbd.right + 6), cpy = Phaser.Math.Clamp(c.y, pbd.top - 14, pbd.bottom + 6);
      if (Phaser.Math.Distance.Between(cpx, cpy, c.x, c.y) < 12) {
        this.coinObjs.splice(i, 1); this.coinCount++; this.coinText.setText(String(this.coinCount)); SFX.coin();
        this.burst(c.x, c.y, 0xffd166, 7, 46, -24);
        this.tweens.add({ targets: c, y: c.y - 26, scale: 1.6, alpha: 0, duration: 280, ease: 'Back.out', onComplete: function () { c.destroy(); } });
      }
    }
    this.bonusObjs.forEach(function (bg) {
      if (bg.got || Phaser.Math.Distance.Between(this.player.x, this.player.y, bg.o.x, bg.o.y) >= 28) return;
      bg.got = true; this.bonusGot++; SFX.gem(); log('gem', { bonus: true });
      const gm = bg.o; this.tweens.killTweensOf(gm);
      this.burst(gm.x, gm.y, 0xbaffe3, 12, 64, -32);
      this.tweens.add({ targets: gm, y: gm.y - 30, scale: 1.8, angle: 225, alpha: 0, duration: 380, ease: 'Quad.out', onComplete: function () { gm.destroy(); } });
    }, this);
    if (!this.gem && Phaser.Math.Distance.Between(this.player.x, this.player.y, this.gemObj.x, this.gemObj.y) < 28) {
      this.gem = true; SFX.gem(); log('gem', {});
      const gm = this.gemObj;
      this.burst(gm.x, gm.y, 0xd9b8ff, 14, 70, -35);
      this.tweens.add({ targets: gm, y: gm.y - 34, scale: 1.9, angle: 225, alpha: 0, duration: 420, ease: 'Quad.out', onComplete: function () { gm.destroy(); } });
    }

    for (let s = 0; s < NSEC; s++) if (this.player.x > this.flagX[s] && s > this.checkpoint) {
      this.checkpoint = s; this.flagAnim[s] = 1; SFX.flag(); const healed = this.hp < HP_MAX;
      if (healed) { this.hp = HP_MAX; this.drawHp(); }
      this.burst(this.flagX[s] + 10, GY - 54, 0x52b788, 12, 70, -40);
    }
    this.eyes.setPosition(this.player.x + this.facing * 5, this.player.y - 6);
    if (this.player.x > this.goalX - 14) this.finish();   // The door is at the bottom, so floating players reach the edge of the grate.
  }

  readPad() {
    const P = { left: false, right: false, jump: false, pull: false, dash: false, restart: false, ok: false, lEdge: false, rEdge: false };
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (let i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
    const prev = this.padPrev || {}, cur = {};
    if (gp) {
      const bt = function (i) { return !!(gp.buttons[i] && gp.buttons[i].pressed); };
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      P.left = ax < -0.35 || bt(14); P.right = ax > 0.35 || bt(15);
      P.jump = bt(0) || bt(12);
      cur.pull = bt(2) || bt(1) || bt(13) || ay > 0.7;
      cur.dash = bt(5) || bt(7) || bt(4) || bt(6);   // RB, RT, LB or LT (the triggers arrive as buttons 6 and 7).
      cur.restart = bt(3); cur.ok = bt(0); cur.l = P.left; cur.r = P.right;
      P.pull = cur.pull && !prev.pull; P.dash = cur.dash && !prev.dash; P.restart = cur.restart && !prev.restart; P.ok = cur.ok && !prev.ok;
      P.lEdge = cur.l && !prev.l; P.rEdge = cur.r && !prev.r;
      if (performance.now() < PADUI.blockUntil) { P.pull = P.restart = P.ok = P.jump = P.dash = false; }   // Ignore the button that closed the menu.
      if (!this.padSeen) {
        this.padSeen = true;
        updateKeysHint(true);
      }
    }
    this.padPrev = cur;
    return P;
  }

  heroFrame(time, b, grounded, spd) {
    if (this.dead) return 'dead';
    if (this.done) return 'done' + (Math.floor(time / 260) % 2);
    if (time < (this.hurtPose || 0) && !this.climb) return 'jump2';
    const pu = (time - this.pullAt) / PULL_T;
    if (this.pullPlug && pu >= 0 && pu < 1) {
      if (this.pullPlug.mode === 'buoy' && this.pullSwim) return 'sw' + SWIM_REACH;
      if (this.pullPlug.mode === 'plug' && pu < 0.25) return 'jump3';
      return 'pull' + (pu < 0.5 ? 0 : pu < 0.75 ? 1 : 2);
    }
    if (this.climb) {
      const top = this.climb.top !== undefined ? this.climb.top : GY - WALL_H, bt = b.bottom;
      if (bt > top + 24) return b.velocity.y < -60 ? 'jump1' : 'jump2';
      if (bt > top - 4) return 'pull0';
      return 'jump3';
    }
    if (this.floatingNow) {
      const dtS = Math.min(50, time - (this.swimT || time)); this.swimT = time;
      const moving = spd > 0.05 || !!this.inputDir;
      if (moving) this.swimMoveT = time;
      if (time - (this.swimMoveT || 0) > 350) return 'sw' + TREAD_FRAMES[Math.floor(time / TREAD_MS) % TREAD_FRAMES.length];
      this.swimPh = (this.swimPh || 0) + dtS / (moving ? 83 : 150);
      return 'sw' + (Math.floor(this.swimPh) % SWIM_FRAMES);
    }
    if (!grounded) return b.velocity.y < -100 ? 'jump1' : 'jump2';
    if (this.squash > 0.25) return 'jump3';
    if (time < (this.pushUntil || 0)) return 'vr' + (Math.floor(time / 1000 * 8) % RUN_FRAMES);   // Pushing a crate: slower, heavier steps.
    if (spd > 0.05) return 'vr' + (Math.floor(time / 1000 * 14) % RUN_FRAMES);
    return 'idle' + (Math.floor(time / 600) % 2);
  }

  drawSkin(time) {
    const g = this.skin, p = this.player, b = p.body;
    g.clear();
    if (this.floatingNow) this.sink += (11 - this.sink) * 0.15; else if (b.blocked.down) this.sink = 0; else this.sink *= 0.85;
    this.squash *= 0.86; this.bounce *= 0.88;
    const grounded = b.blocked.down, spd = Math.min(1, Math.abs(b.velocity.x) / SPEED);
    const bob = this.floatingNow ? Math.sin(time / 420) * 1.5 : 0;
    const feetY = p.y + PH / 2 + this.sink + bob - this.bounce * 9;
    if (this.dead) { if (!this.deadSince) this.deadSince = time; } else this.deadSince = 0;
    if (grounded) { g.fillStyle(0x000000, 0.2); g.fillEllipse(p.x, p.y + PH / 2 + 1, 38, 6); }
    const name = this.heroFrame(time, b, grounded, spd), m = HERO_META[name], K = ((/^sw/.test(name) && m.wl && !m.tread) ? this.heroK * SWIM_SCALE : this.heroK) * (HERO_FIX[name] || 1);
    const f = this.facing >= 0 ? 1 : -1;
    this.spr.setTexture('h_' + name).setFlipX(f < 0);
    // Push pose: the body leans toward the crate and pulses slightly with the effort. It is stronger on land than in water.
    const pushing = !this.dead && time < (this.pushUntil || 0);
    this.pushLean = (this.pushLean || 0) + ((pushing ? (this.floatingNow ? 7 : 11) : 0) - (this.pushLean || 0)) * 0.25;
    const effort = this.pushLean > 0.5 ? 1 - 0.02 * Math.sin(time / 90) * (this.pushLean / 11) : 1;
    const sxk = K * (this.dead ? this.deathScaleX : 1), syk = K * (this.dead ? this.deathScaleY : 1) * effort;
    this.spr.setOrigin(f > 0 ? m.ax / m.w : 1 - m.ax / m.w, 1).setScale(sxk, syk).setAngle(this.dead ? this.deathAngle : f * this.pushLean);
    const swimming = /^sw/.test(name), sfc = this.surfAt(this.player.x);
    this.dmgInfo = { m: m, K: K, f: f, swimming: swimming, sfc: sfc };
    const wide = swimming && !this.climb, bw = wide ? Math.max(PW, (m.bw || m.w) * K * (m.tread ? TREAD_HIT_W * 0.85 : 0.8)) : PW;
    const bo = PW / 2 + (wide ? f * ((m.bcx !== undefined ? m.bcx : m.w / 2) - m.ax) * K : 0) - bw / 2;
    if (wide) {
      const L = p.x + bo - PW / 2, R = L + bw;
      WALLS.forEach(function (wl) {
        const wx = colx(wl.s, wl.c);
        if (R > wx && L < wx + T) { const dl = R - wx, dr = wx + T - L; p.x += dl < dr ? -dl : dr; }
      });
    }
    if (Math.abs(b.width - bw) > 0.5 || Math.abs(b.offset.x - bo) > 0.5) { b.setSize(bw, PH, false); b.setOffset(bo, 0); }
    let sy = swimming ? sfc + (m.wl ? (m.h - m.wl) * K + bob * 0.4 : 9 + bob) : feetY;
    if (m.tread) sy = Math.min(sy, GY);
    this.dmgInfo.feet = sy;   // Where the feet are drawn this frame. The damage box of the upright swim starts here.
    const blink = !this.dead && time < this.hurtUntil && Math.floor(time / 90) % 2 === 0 ? 0.35 : 1;
    this.spr.setAlpha(blink); this.sprW.setAlpha(blink);
    const tc = (this.dead || time < (this.hurtFlash || 0)) ? 0xff8a8a : 0xffffff;
    this.spr.setPosition(p.x, sy).setTint(tc);
    if (m.tread) {
      const row = Math.max(0, Math.min(m.h, m.h - (sy - sfc) / K)), W = this.sprW;
      this.spr.setVisible(row > 0.5); if (row > 0.5) this.spr.setCrop(0, 0, m.w, row);
      W.setVisible(row < m.h - 0.5);
      if (row < m.h - 0.5) W.setTexture('h_' + name + 'w').setFlipX(f < 0).setOrigin(this.spr.originX, 1).setScale(K).setPosition(p.x, sy).setTint(tc).setCrop(0, row, m.w, m.h - row);
    } else { this.spr.setVisible(true); if (this.spr.isCropped) this.spr.setCrop(); this.sprW.setVisible(false); }
    this.handPos = null;
    if (m.hand && this.pullPlug && !this.dead && pu0(this, time) >= 0 && pu0(this, time) < 1) {
      const baseY = swimming && m.wl ? sfc + (m.h - m.wl) * K + bob * 0.4 : feetY;
      const hx = p.x + f * (m.hand[0] - m.ax) * K, hy = baseY - (m.h - m.hand[1]) * K;
      this.handPos = { x: hx, y: hy };
      if (this.pullPlug.mode === 'buoy') {
        const bx = this.pullPlug.cx, by = this.pullPlug.by - 11;
        const len = Math.hypot(hx - bx, hy - by), n = Math.max(2, Math.round(len / 4.5));
        const slack = Math.max(0, 7 - 6 * Math.sin(Math.PI * Math.min(1, pu0(this, time))));
        for (let i = 0; i <= n; i++) {
          const t = i / n, x = bx + (hx - bx) * t, y = by + (hy - by) * t + Math.sin(Math.PI * t) * slack;
          g.fillStyle(0x262a36, 1); g.fillCircle(x, y, 2.7);
          g.fillStyle(i % 2 ? 0xdfe6f2 : 0x8e97ab, 1); g.fillCircle(x, y - 0.3, 1.5);
        }
        g.lineStyle(2.2, 0xffd166, 1); g.strokeCircle(hx, hy, 4.2);
        g.lineStyle(1, 0x7a5c12, 0.8); g.strokeCircle(hx, hy, 5.3);
      }
    }
    if (this.floatingNow) {
      const sf = this.surfAt(this.player.x), hw = swimming ? (m.wl ? m.w * K / 2 : 50) : 24, bot = swimming ? (m.wl ? sf + (m.h - m.wl) * K + bob * 0.4 : sf + 10 + bob) : feetY;
      if (bot > sf + 2 && !(swimming && m.wl)) { g.fillStyle(0x2f80ed, 0.5); g.fillRoundedRect(p.x - hw, sf, hw * 2, bot - sf + 1, { tl: 0, tr: 0, bl: 8, br: 8 }); }
      g.lineStyle(2, 0x9ad0ff, 0.7); g.strokeEllipse(p.x, sf + 1, hw * 2 + 14 + Math.sin(time / 200) * 5, 8);
    }
  }

  burst(x, y, color, n, spread, rise) {
    for (let i = 0; i < n; i++) {
      const c = this.add.circle(x, y, 2 + Math.random() * 3, color, 0.9).setDepth(7);
      this.tweens.add({ targets: c, x: x + (Math.random() - 0.5) * spread, y: y + rise + (Math.random() - 0.5) * spread * 0.6,
        alpha: 0, duration: 450 + Math.random() * 350, ease: 'Quad.out', onComplete: function () { c.destroy(); } });
    }
  }

  crabPuff(e, n, big) {
    for (let i = 0; i < n; i++) e.puffs.push({ x: e.x + (Math.random() - 0.5) * 40, y: GY - 2 - Math.random() * 3, vx: (Math.random() - 0.5) * 14, vy: -(5 + Math.random() * 9), r: (big ? 3 : 2) + Math.random() * 2, t: 0 });
  }

  updateCrab(e, dt, time, G) {
    const R = Math.random, clamp = Phaser.Math.Clamp, px = this.player.x, dx = px - e.x, sy = this.surfAt(e.x);
    const wet = clamp((GY - sy - 6) / 26, 0, 1), prevWet = e.wet; e.wet = wet;
    const near = Math.abs(dx) < 230, prox = Math.max(0, 1 - Math.abs(dx) / 700) * (1 - 0.5 * wet);
    if (prevWet < 0.35 && wet >= 0.35 && e.mode !== 'startle') { e.mode = 'startle'; e.mt = 0.8; this.crabPuff(e, 6, true); for (let i = 0; i < 6; i++) e.bubbles.push({ x: e.x + (R() - 0.5) * 20, y: GY - 16, vy: -(30 + R() * 25), r: 1.2 + R() * 2.2, ph: R() * 6 }); SFX.clack(prox); }
    if (prevWet > 0.3 && wet <= 0.3 && wet < prevWet) e.shake = 0.6;
    e.shake = Math.max(0, e.shake - dt);
    let hopLift = 0;
    if (e.hop > 0) { e.hop -= dt; hopLift = 13 * Math.sin(Math.PI * clamp(1 - e.hop / 0.75, 0, 1)); if (e.hop <= 0) { e.hop = 0; this.crabPuff(e, 3, false); } }
    else if (wet > 0.9 && (e.mode === 'walk' || e.mode === 'pause')) { e.hopT -= dt; if (e.hopT <= 0) { e.hop = 0.75; e.hopT = 4 + R() * 4; } }
    e.mt -= dt;
    const wm = 1 - 0.45 * wet;
    let tsp = 0, stHop = 0;
    if (e.mode === 'walk') { tsp = 1; if (e.mt <= 0) { e.mode = 'pause'; e.mt = (0.45 + R() * 0.9) * wm; e.idle = ['groom', 'wave', 'look', 'none'][Math.floor(R() * 4)]; e.idleSide = R() < 0.5 ? 0 : 1; } }
    else if (e.mode === 'pause') { if (e.mt <= 0) { if (near && R() < (wet < 0.3 ? 0.7 : 0.35)) { e.mode = 'threat'; e.mt = 1 + R() * 0.6; } else { e.mode = 'walk'; e.mt = 0.9 + R() * 1.0; } } }
    else if (e.mode === 'threat') { if (e.mt <= 0) { e.mode = 'walk'; e.mt = 0.9 + R() * 1.0; } }
    else if (e.mode === 'turn') { if (e.mt <= 0) { e.dir = -e.dir; e.mode = 'walk'; e.mt = 0.9 + R() * 1.0; } }
    else if (e.mode === 'startle') { stHop = 6 * Math.sin(Math.PI * clamp(1 - e.mt / 0.8, 0, 1)) * (e.mt > 0 ? 1 : 0); if (e.mt <= 0) { e.mode = 'walk'; e.mt = 0.9 + R() * 1.0; } }
    e.sp += (tsp - e.sp) * Math.min(1, dt * (tsp > e.sp ? 7 : 11));
    const mv = e.sp * e.v * 1.45 * (1 + 0.18 * wet) * dt * e.dir;
    e.x += mv;
    if (e.x > e.x1 - 20) { e.x = e.x1 - 20; if (e.mode === 'walk') { e.mode = 'turn'; e.mt = 0.4; } }
    else if (e.x < e.x0 + 20) { e.x = e.x0 + 20; if (e.mode === 'walk') { e.mode = 'turn'; e.mt = 0.4; } }
    e.ph += Math.abs(mv) * 0.35 + (e.hop > 0 ? dt * 14 : 0);
    e.lift = wet * 2.6 + hopLift + stHop;
    e.stepT += Math.abs(mv);
    if (e.stepT > 9) { e.stepT -= 9; if (wet < 0.5) SFX.skitter(prox); else if (R() < 0.8) this.crabPuff(e, 1, false); }
    const flo = wet * (0.35 + 0.12 * Math.sin(time / 480)), clT = [flo, flo], grT = [0, 0], opT = [0.1, 0.1];
    let eyeT = 0.45 + 0.35 * wet, lookT = near ? clamp(dx / 70, -1, 1) : Math.sin(time / 900 + e.x0) * 0.7;
    if (e.mode === 'walk') { clT[0] += 0.1 + 0.1 * Math.sin(e.ph) * e.sp; clT[1] += 0.1 + 0.1 * Math.sin(e.ph + Math.PI) * e.sp; if (!near) lookT = e.dir * 0.8; }
    else if (e.mode === 'pause') {
      const i = e.idleSide;
      if (e.idle === 'groom') { grT[i] = 0.7 + 0.3 * Math.sin(time / 120); opT[i] = 0.45 + 0.45 * Math.sin(time / 120); }
      else if (e.idle === 'wave') { clT[i] = 0.8 + 0.2 * Math.sin(time / 170); opT[i] = 0.3 + 0.3 * Math.sin(time / 170 + 1); }
      else if (e.idle === 'look') { lookT = Math.sin(time / 380) * 1.1; eyeT = 0.9; }
    } else if (e.mode === 'threat') {
      clT[0] = clT[1] = 1; eyeT = 1; opT[0] = 0.5 + 0.5 * Math.sin(time / 55); opT[1] = 0.5 + 0.5 * Math.sin(time / 55 + 2.4);
      if (e.op[0] > 0.8 && !e.clk) { e.clk = true; SFX.clack(prox); } else if (e.op[0] < 0.3) e.clk = false;
    } else if (e.mode === 'turn') { clT[0] = clT[1] = 0.55; eyeT = 0.9; opT[0] = opT[1] = 0.3; }
    else if (e.mode === 'startle') { clT[0] = clT[1] = 1; eyeT = 1; opT[0] = opT[1] = 1; }
    if (e.hop > 0) { clT[0] = clT[1] = 0.85; opT[0] = opT[1] = 0.6; }
    for (let i = 0; i < 2; i++) { e.cl[i] += (clT[i] - e.cl[i]) * Math.min(1, dt * 10); e.gr[i] += (grT[i] - e.gr[i]) * Math.min(1, dt * 10); e.op[i] += (opT[i] - e.op[i]) * Math.min(1, dt * 18); }
    e.eyeUp += (eyeT - e.eyeUp) * Math.min(1, dt * 9); e.look += (lookT - e.look) * Math.min(1, dt * 8);
    if (wet > 0.6) { e.bt -= dt; if (e.bt <= 0) { const n = 1 + (R() < 0.4 ? 1 : 0); for (let i = 0; i < n; i++) e.bubbles.push({ x: e.x + e.dir * 3 + (R() - 0.5) * 3, y: GY - 15 - e.lift - i * 4, vy: -(26 + R() * 18), r: 1.2 + R() * 2, ph: R() * 6 }); e.bt = (e.mode === 'threat' ? 0.2 : 0.5) + R() * 1.1; } }
    for (let i = e.bubbles.length - 1; i >= 0; i--) {
      const b = e.bubbles[i]; b.y += b.vy * dt; b.x += Math.sin(time / 230 + b.ph) * 10 * dt;
      if (b.y <= sy + 2) { e.pops.push({ x: b.x, y: sy + 1, t: 0 }); e.bubbles.splice(i, 1); }
    }
    for (let i = e.pops.length - 1; i >= 0; i--) { e.pops[i].t += dt; if (e.pops[i].t > 0.4) e.pops.splice(i, 1); }
    for (let i = e.puffs.length - 1; i >= 0; i--) { const p = e.puffs[i]; p.t += dt / 0.9; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 3; if (p.t >= 1) e.puffs.splice(i, 1); }
    drawCrab(this.crabG, e, GY, time);
    e.puffs.forEach(function (p) { G.fillStyle(0x93a3a8, 0.35 * (1 - p.t)); G.fillCircle(p.x, p.y, p.r); });
    e.bubbles.forEach(function (b) { G.lineStyle(1, 0xdff1ff, 0.8); G.strokeCircle(b.x, b.y, b.r); G.fillStyle(0xffffff, 0.5); G.fillCircle(b.x - b.r * 0.3, b.y - b.r * 0.3, 0.6); });
    e.pops.forEach(function (p) { G.lineStyle(1.2, 0xdff1ff, 0.6 * (1 - p.t / 0.4)); G.strokeEllipse(p.x, p.y, 6 + p.t * 50, 2 + p.t * 8); });
    G.fillStyle(0x070b10, 1); G.lineStyle(3, 0x070b10, 1);
  }

  birdVis(e, dt, time, yS, prox) {
    const R = Math.random, k = function (r) { return Math.min(1, dt * r); };
    e.fd += (e.dir - e.fd) * k(6);
    e.fmode = 'flap';
    const rate = e.st === 'warn' ? 20 : (e.st === 'rise' ? 13 : 8.5);
    if (e.fmode === 'flap') e.fp += rate * dt;
    const tgt = e.fmode === 'glide' ? 0.55 + 0.1 * Math.sin(time / 700) : Math.sin(e.fp);
    e.flap += (tgt - e.flap) * k(e.fmode === 'glide' ? 5 : 30);
    const bobY = e.fmode === 'glide' ? Math.sin(time / 1300) * 2 : Math.cos(e.fp) * (e.st === 'rise' ? 3.5 : 2.2);
    const pT = e.st === 'rise' ? 0.38 : (e.st === 'warn' ? 0.18 : (e.fmode === 'glide' ? -0.12 : 0.05 * Math.cos(e.fp)));
    e.pitch += (pT - e.pitch) * k(6);
    const hT = e.st === 'warn' ? 1 : (e.fmode === 'glide' ? 0.45 : 0.25);
    e.head += (hT - e.head) * k(7);
    const n = Math.floor((e.fp + Math.PI / 2) / (Math.PI * 2));
    if (n !== e.flaps) { e.flaps = n; if (e.fmode === 'flap') SFX.flap(prox); }
    if (e.st === 'warn' && e.pst !== 'warn') SFX.caw(prox);
    if (e.st === 'stay' && e.pst !== 'stay') e.rings.push({ x: e.x, y: yS, t: 0 });
    if (e.st === 'rise' && e.pst === 'stay') { e.rings.push({ x: e.x, y: yS, t: 0 }); e.dropT = 0.7; }
    e.pst = e.st;
    if (e.dropT > 0) { e.dropT -= dt; if (R() < dt * 30) e.drops.push({ x: e.x + (R() - 0.5) * 26, y: e.y + 4, vx: (R() - 0.5) * 12, vy: 10 + R() * 20 }); }
    for (let i = e.drops.length - 1; i >= 0; i--) { const d = e.drops[i]; d.vy += 260 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y >= yS) { e.rings.push({ x: d.x, y: yS, t: 0.45, small: true }); e.drops.splice(i, 1); } }
    for (let i = e.rings.length - 1; i >= 0; i--) { e.rings[i].t += dt; if (e.rings[i].t > 0.8) e.rings.splice(i, 1); }
    return { flap: e.flap, head: e.head, pitch: e.pitch, bobY: bobY };
  }

  updateEnemies(dt, pb, sec, time) {   // Water decides when enemies are dangerous.
    const G = this.enG; G.clear(); this.crabG.clear();
    this.progEl = this.progEl || document.getElementById('prog-dot');
    if (this.progEl) this.progEl.style.left = Math.min(100, Math.max(0, this.player.x / LW * 100)) + '%';
    this.hitRects = [];
    const hits = this.hitRects;
    const hit = function (cx, cy, w, h) { const r = new Phaser.Geom.Rectangle(cx - w / 2 + 4, cy - h / 2 + 4, w - 8, h - 8); hits.push(r); return Phaser.Geom.Intersects.RectangleToRectangle(pb, r); };
    const patrol = function (e) { e.x += e.dir * e.v * dt; if (e.x > e.x1 - 20) { e.x = e.x1 - 20; e.dir = -1; } else if (e.x < e.x0 + 20) { e.x = e.x0 + 20; e.dir = 1; } };
    const patrolR = function (e) {
      e.turnT = (e.turnT === undefined ? 0 : e.turnT) - dt;
      if (e.turnT <= 0) { e.turnT = 1.5 + Math.random() * 2.5; if (Math.random() < 0.5) e.dir *= -1; e.vm = 0.6 + Math.random() * 0.9; }
      e.x += e.dir * e.v * (e.vm === undefined ? 1 : e.vm) * dt;
      if (e.x > e.x1 - 20) { e.x = e.x1 - 20; e.dir = -1; } else if (e.x < e.x0 + 20) { e.x = e.x0 + 20; e.dir = 1; }
    };
    // The pelican sees a player swimming in its zone, follows and dives at them (it used to dive at random).
    const birdFollow = function (e, tx, mult) {
      const bb = birdBounds(e.z === undefined ? zoneOf(e.x) : e.z, e.sg), lo = bb.lo, hiB = bb.hi;
      const dxb = tx - e.x; e.dir = dxb > 0 ? 1 : -1;
      e.x = Phaser.Math.Clamp(e.x + e.dir * Math.min(e.v * mult * dt, Math.abs(dxb)), lo, hiB);
    };
    const patrolSoft = function (e) {   // After a chase it flies back to its patrol range without teleporting.
      if (e.x > e.x1 - 20 + 0.5 || e.x < e.x0 + 20 - 0.5) { e.dir = e.x > e.x1 - 20 ? -1 : 1; e.x += e.dir * e.v * 1.4 * dt; } else patrolR(e);
    };
    const pxB = this.player.x, pzB = zoneOf(pxB), pSg = birdSegIdx(pxB), playerSwims = !this.dead && this.floatingNow;
    const S = this.shark, den = S.dx;
    if (SHARK_ON) {   // Floor dens where the shark lives: it comes out of them and goes back in when it loses sight of the player.
      (this.sharkDens || [den]).forEach(function (dx) {
        G.fillStyle(0x24323f, 1); G.fillEllipse(dx, GY + 1, 66, 20);
        G.fillStyle(0x010305, 1); G.fillEllipse(dx, GY + 2, 54, 14);
        G.fillStyle(0x0a1219, 1); G.fillEllipse(dx, GY + 4, 36, 7);
      });
    }
    G.fillStyle(0x070b10, 1); G.lineStyle(3, 0x070b10, 1);
    for (let i = 0; i < this.en.length; i++) {
      const e = this.en[i], z = zoneOf(e.x), hi = this.lvlAt(e.x);
      if (e.t === 'crab') {
        this.updateCrab(e, dt, time, G);
        if (hit(e.x, GY - 15 - e.lift, 64, 30) && this.hurt('crab', sec, time, e.x)) return true;
      } else {
        const yFly = GY - HIGH_H - 90, yS = this.surfAt(e.x) + 4; e.tm -= dt;
        if (e.st === 'warn') this.alertT = time + 400;
        if (e.st === 'fly') {
          const sees = playerSwims && hi > 0.85 && pzB === z && pSg === e.sg && Math.abs(pxB - e.x) < BIRD_SIGHT;
          if (sees) birdFollow(e, pxB, 1.9); else patrolSoft(e);
          e.y = yFly + Math.sin(time / 300 + e.x0) * 5;
          if (e.tm <= 0) {
            if (sees && Math.abs(pxB - e.x) < 70) { e.st = 'warn'; e.tm = 0.8; e.lastDive = e.x; }
            else if (!sees && hi > 0.85 && Math.random() < 0.7 && Math.abs(e.x - (e.lastDive === undefined ? -1e9 : e.lastDive)) > 45) { e.st = 'warn'; e.tm = 0.7 + Math.random() * 0.3; e.lastDive = e.x; }
            else e.tm = sees ? 0.1 : 0.4 + Math.random() * 1.4;
          }
        }
        else if (e.st === 'warn') { e.y = yFly + Math.sin(time / 60) * 3; if (playerSwims && hi > 0.85 && pzB === z && pSg === e.sg && e.tm > 0.4) birdFollow(e, pxB, 1.5); if (e.tm <= 0) { e.st = 'dive'; e.tm = 0.3; } }
        else if (e.st === 'dive') { const p = 1 - Math.max(0, e.tm) / 0.3; e.y = yFly + (yS - yFly) * p * p; if (e.tm <= 0) { e.st = 'stay'; e.tm = 0.35; SFX.splash(); this.burst(e.x, yS, 0x9ad0ff, 8, 60, -60); } }
        else if (e.st === 'stay') { e.y = yS; if (e.tm <= 0) { e.st = 'rise'; e.tm = 0.7; } }
        else { patrolSoft(e); e.y = yFly + (yS - yFly) * (Math.max(0, e.tm) / 0.7); if (e.tm <= 0) { e.st = 'fly'; e.tm = (playerSwims && pzB === z && pSg === e.sg && Math.abs(pxB - e.x) < BIRD_SIGHT) ? 1.2 + Math.random() : 2 + Math.random() * 2.5; } }
        { const bb = birdBounds(e.z === undefined ? z : e.z, e.sg); e.x = Phaser.Math.Clamp(e.x, bb.lo, bb.hi); }   // Final clamp: no state lets the pelican cross a wall.
        const x = e.x, y = e.y, d = e.dir, diving = e.st === 'dive' || e.st === 'stay';
        if (e.st === 'warn') { G.lineStyle(2, 0xcfe8ff, 0.5); G.strokeEllipse(x, yS, 44 + Math.sin(time / 90) * 8, 8); G.lineStyle(3, 0x070b10, 1); }
        const bv = this.birdVis(e, dt, time, yS, Math.max(0, 1 - Math.abs(this.player.x - e.x) / 700));
        e.rings.forEach(function (r) { const a = 0.6 * (1 - r.t / 0.8); G.lineStyle(r.small ? 1 : 1.6, 0xdff1ff, a); G.strokeEllipse(r.x, r.y, (r.small ? 4 : 10) + r.t * (r.small ? 30 : 100), 2 + r.t * (r.small ? 4 : 12)); });
        e.drops.forEach(function (q) { G.fillStyle(0x9ad0ff, 0.85); G.fillCircle(q.x, q.y, 1.3); });
        G.lineStyle(3, 0x070b10, 1);
        drawBird(G, x, y + (diving ? 0 : bv.bobY), e.fd, e.st, time, bv);
        if (diving && hit(x, y + 12, 34, 92)) { this.die('pelican', sec); return true; }
      }
    }
    if (!SHARK_ON) { this.drawHitboxes(); return false; }
    const hi2 = this.lvlAt(den), swimNear = this.floatingNow && this.floatSec === 2 && Math.abs(this.player.x - den) < 520, sf = this.surfAt(den), depth = sf + 46;
    if (CHASE_ON) return this.updateChase(dt, pb, sec, time, hit);
    if (hi2 < 0.85 && S.st !== 'hide') { S.st = 'hide'; S.cd = 3; }
    S.tm -= dt;
    if (S.st === 'hide') { if (hi2 > 0.85 && swimNear) S.cd -= dt; if (S.cd <= 0) { S.st = 'stalk'; S.x = den; S.y = GY - 4; S.tm = 2.2; SFX.stroke(); } }
    else if (S.st === 'stalk') {
      const px = this.player.x; S.d = px > S.x ? 1 : -1; S.x += S.d * Math.min(190 * dt, Math.abs(px - S.x)); S.y += (depth - S.y) * Math.min(1, dt * 3);
      if (Math.abs(px - S.x) < 60 || S.tm <= 0) { S.st = 'lunge'; S.tm = 0.75; S.tx = S.x; }
    } else if (S.st === 'lunge') {
      const p = 1 - Math.max(0, S.tm) / 0.75; S.x = S.tx; S.y = depth - (depth - (sf - 70)) * Math.sin(Math.PI * p);
      if (p > 0.15 && !S.splashed) { S.splashed = true; SFX.splash(); this.burst(S.x, sf, 0x9ad0ff, 8, 70, -70); }
      if (S.tm <= 0) { S.st = 'return'; S.splashed = false; }
    } else if (S.st === 'return') {
      S.d = den > S.x ? 1 : -1; S.x += S.d * Math.min(230 * dt, Math.abs(den - S.x));
      S.y += ((Math.abs(den - S.x) < 14 ? GY + 10 : depth) - S.y) * Math.min(1, dt * 4);
      if (Math.abs(den - S.x) < 3 && S.y > GY - 6) { S.st = 'hide'; S.cd = 4 + Math.random() * 2.5; }
    }
    if (S.st !== 'hide') {
      const x = S.x, y = S.y, d = S.d, lunge = S.st === 'lunge', a = S.st === 'stalk' || S.st === 'return' ? 0.6 : 1;
      G.fillStyle(0x070b10, a);
      G.fillEllipse(x, y, 64, 22); G.fillTriangle(x - d * 28, y, x - d * 48, y - 14, x - d * 48, y + 14);
      G.fillTriangle(x - d * 6, y - 8, x + d * 10, y - 8, x - d * 2, y - 26);
      G.fillTriangle(x + d * 4, y + 8, x + d * 16, y + 8, x + d * 4, y + 20);
      if (S.st === 'stalk') { G.fillStyle(0x070b10, 1); G.fillTriangle(x - d * 6, sf + 2, x + d * 10, sf + 2, x - d * 2, sf - 16); }
      G.fillStyle(0xdfe8ee, 1); G.fillCircle(x + d * 18, y - 3, 2);
      if (lunge) { for (let t = 0; t < 4; t++) G.fillTriangle(x + d * (14 + t * 4), y + 5, x + d * (17 + t * 4), y + 5, x + d * (15.5 + t * 4), y + 11); }
      if (lunge && !LEVEL.practice && y < sf + 30 && hit(x, y, 60, 26)) { this.die('shark', sec); return true; }
    }
    this.drawHitboxes();
    return false;
  }

  // Cat story: bright wet paw prints, animated intro and the cat next to the goal (C1, A7, C6).
  // Tutorial signs: a short text panel that fades in when the player is close to its column.
  buildSigns() {
    this.signs = (LEVEL.signs || []).map(function (sg) {
      const x = colx(sg.s, sg.c) + T / 2, y = GY - 150;
      const g = this.add.graphics().setDepth(5.5).setAlpha(0);
      const tx = this.add.text(x, y, '', { fontFamily: 'Trebuchet MS, system-ui, sans-serif', fontSize: '15px', color: '#e6f4ff', align: 'center', lineSpacing: 3 }).setOrigin(0.5).setDepth(5.6).setAlpha(0);
      return { sg: sg, x: x, y: y, g: g, tx: tx, a: 0, last: '' };
    }, this);
  }
  signText(t) {
    const pad = !!this.padSeen;
    return t.replace(/\{move\}/g, pad ? 'stick / D-pad' : 'A D or arrows').replace(/\{jump\}/g, pad ? 'A' : 'W, up or space')
      .replace(/\{pull\}/g, pad ? 'X or B' : 'E or down').replace(/\{dash\}/g, pad ? 'RB / RT' : 'X or Shift');
  }
  updateSigns(dt) {
    if (!this.signs || !this.signs.length) return;
    const px = this.player.x, hide = this.cutscene || this.done;
    let best = null;   // Only the closest sign is shown, so two signs never overlap.
    this.signs.forEach(function (s) { if (Math.abs(px - s.x) < 100 && (!best || Math.abs(px - s.x) < Math.abs(px - best.x))) best = s; });
    this.signs.forEach(function (s) {
      const near = !hide && s === best;
      s.a = Phaser.Math.Clamp(s.a + (near ? 4 : -3) * dt, 0, 1);
      if (s.a <= 0 && !near) { s.g.setAlpha(0); s.tx.setAlpha(0); return; }
      const txt = this.signText(s.sg.text);
      if (txt !== s.last) { s.last = txt; s.tx.setText(txt); }
      // The panel is kept inside the level; the arrow still points at the sign's own column.
      const w = s.tx.width + 26, h = s.tx.height + 16, cx = Phaser.Math.Clamp(s.x, w / 2 + 10, LW - w / 2 - 10);
      const ax = Phaser.Math.Clamp(s.x, cx - w / 2 + 14, cx + w / 2 - 14);
      s.tx.setPosition(cx, s.y).setAlpha(s.a); s.g.setAlpha(s.a);
      s.g.clear(); s.g.fillStyle(0x06121a, 0.85); s.g.fillRoundedRect(cx - w / 2, s.y - h / 2, w, h, 8);
      s.g.lineStyle(2, 0x9ad0ff, 0.9); s.g.strokeRoundedRect(cx - w / 2, s.y - h / 2, w, h, 8);
      s.g.fillStyle(0x9ad0ff, 0.9); s.g.fillTriangle(ax - 7, s.y + h / 2 + 1, ax + 7, s.y + h / 2 + 1, ax, s.y + h / 2 + 9);
    }, this);
  }

  buildStory() {
    const st = LEVEL.story, g = this.add.graphics().setDepth(0.95); this.storyG = g;
    this.catG = this.add.graphics().setDepth(4.5); this.catSeen = false; this.catMeowed = false;
    this.catAfterDoor = !!st.endCinema;   // The door leads to the full-screen final cinematic, so the cat is not drawn in the level.
    this.catX = st.cat && !this.catAfterDoor ? this.goalX - 46 : null;
    // The 4-tile tower at the end of the shark water holds the water back, and the shark does not go past it.
    const towers = PLATS.filter(function (pl) { return pl.h >= 4 && zoneOf(colx(pl.s, pl.c)) === NZ - 1; }).map(function (pl) { return colx(pl.s, pl.c); });
    this.sharkMaxX = towers.length ? Math.min.apply(null, towers) - 60 : Infinity;
    // Things that can be climbed by swimming with high water: the 2 walls and the final tower.
    this.climbs = WALLS.map(function (wl) { return { wx: colx(wl.s, wl.c), top: GY - WALL_H }; }).concat(PLATS.filter(function (pl) { return pl.h >= 4 && zoneOf(colx(pl.s, pl.c)) === NZ - 1; }).map(function (pl) { return { wx: colx(pl.s, pl.c), top: GY - pl.h * T }; }));
    if (this.catAfterDoor && LEVEL.shark) this.add.text(colx(Math.min.apply(null, LEVEL.sharkDens.map(function (dn) { return dn.s; })), 1), GY - 200, 'Stand on a crate to hide from the shark', { fontFamily: 'Trebuchet MS, system-ui, sans-serif', fontSize: '15px', color: '#cfe8ff' }).setAlpha(0.75).setDepth(5);
    this.catJumpY = 0; this.catFaceOverride = null;
    st.prints.forEach(function (p, i) {
      const x = colx(p.s, p.c) + T / 2 + (i % 2 ? 7 : -7), y = GY + 9 + (i % 2 ? 4 : -2);
      g.fillStyle(0x58b4e8, 0.25); g.fillEllipse(x, y - 1, 15, 10);
      g.fillStyle(0xdff1ff, 0.85); g.fillEllipse(x, y, 10, 7);   // More visible paw pad.
      [[-5.5, -5], [-2, -7], [2, -7], [5.5, -5]].forEach(function (t) { g.fillCircle(x + t[0] + 1, y + t[1] + 1.5, 2.0); });
    });
  }

  drawCatAt(g, x, y, face, sw, h, blink, glow, body) {
    const bc = body || 0x070b10;
    g.fillStyle(bc, 1);
    g.fillEllipse(x, y - 12 - h / 2, 22, 26 + h);                          // body
    g.fillCircle(x + face * 2, y - 30 - h, 9);                              // head
    g.fillTriangle(x + face * 2 - 8, y - 34 - h, x + face * 2 - 5, y - 44 - h, x + face * 2 - 1, y - 36 - h);
    g.fillTriangle(x + face * 2 + 8, y - 34 - h, x + face * 2 + 5, y - 44 - h, x + face * 2 + 1, y - 36 - h);
    g.lineStyle(4, bc, 1); g.beginPath(); g.moveTo(x - face * 9, y - 6);   // swaying tail
    g.lineTo(x - face * 18, y - 10 - h); g.lineTo(x - face * 20 + sw * 0.4, y - 22 - h - (h > 0 ? 8 : 0)); g.lineTo(x - face * 16 + sw, y - 30 - h - (h > 0 ? 10 : 0)); g.strokePath();
    if (!blink) {
      g.fillStyle(0xe3f06a, 1); g.fillCircle(x + face * 2 - 3.5, y - 31 - h, 2.0); g.fillCircle(x + face * 2 + 3.5, y - 31 - h, 2.0);
      g.fillStyle(bc, 1); g.fillRect(x + face * 2 - 4, y - 33 - h, 1, 4); g.fillRect(x + face * 2 + 3, y - 33 - h, 1, 4);
    }
    g.fillStyle(0xe3f06a, glow || 0.14); g.fillCircle(x + face * 2, y - 31 - h, 16);
  }

  drawCat(time) {
    const g = this.catG; g.clear(); if (this.catX === null) return;
    const px = this.player.x, d = this.catX - px, near = Math.abs(d) < 170, up = !!this.done, x = this.catX, y = GY - (this.catJumpY || 0);
    if (near && !this.catSeen && !this.cutscene) { this.catSeen = true; SFX.meow(); log('cat_seen', {}); }
    if (up && !this.catMeowed) { this.catMeowed = true; SFX.meow(); }
    const face = this.catFaceOverride || (px < x ? -1 : 1), sw = Math.sin(time / (up ? 160 : 520)) * (up ? 9 : 5), h = up ? 6 : 0;
    const blink = !up && Math.floor(time / 2600) % 7 === 0 && (time % 2600) < 130;
    this.drawCatAt(g, x, y, face, sw, h, blink, up ? 0.22 : 0.12);
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const hr = this.hearts[i]; hr.t += 0.025;
      if (hr.t >= 1) { this.hearts.splice(i, 1); continue; }
      const hx = hr.x + Math.sin(hr.t * 6) * 5, hy = hr.y - hr.t * 42, a = 1 - hr.t;
      g.fillStyle(0xff6b8b, a);
      g.fillCircle(hx - 3, hy, 3.2); g.fillCircle(hx + 3, hy, 3.2);
      g.fillTriangle(hx - 6, hy + 1, hx + 6, hy + 1, hx, hy + 7);
    }
  }

  // Dash icon next to the health bar, plus a teaching animation the first time (C5).
  drawDash(time) {
    const g = this.dashG, t = this.dashTxt; g.clear();
    if (!DASH_ON) { t.setVisible(false); return; }
    const cx = 28, cy = 84, r = 13, wet = this.floatingNow, cd = this.dashCd, ready = cd <= 0;
    const key = PADUI.active ? PADUI.glyph('dash') : 'X / Shift';
    const teach = SHOW_KEYS_HINT && !this.dashUsed && !this.cutscene && !this.dead && !this.done;   // The dash text and arrow also explain controls, so they are turned off with SHOW_KEYS_HINT.
    if (teach && wet) {
      const pulse = 0.5 + 0.5 * Math.sin(time / 140);
      t.setText('Dash  ' + key + '  \u27A4').setVisible(true).setAlpha(0.75 + 0.25 * pulse);
      g.lineStyle(2.5, 0x7dd3fc, 0.4 + 0.5 * pulse); g.strokeCircle(cx, cy, r + 5 + pulse * 4);
      // Animated arrow next to the underwater player until the first dash.
      const sx = this.player.x - this.cameras.main.scrollX + this.facing * (34 + pulse * 14);
      const sy = this.player.y - this.cameras.main.scrollY - 24;
      g.lineStyle(2.5, 0x7dd3fc, 0.85);
      for (let k = 0; k < 2; k++) {
        const ax = sx + this.facing * k * 9;
        g.lineBetween(ax, sy - 6, ax + this.facing * 6, sy);
        g.lineBetween(ax + this.facing * 6, sy, ax, sy + 6);
      }
    } else {
      t.setVisible(false);
    }
    g.fillStyle(0x06121a, 0.6); g.fillCircle(cx, cy, r + 3);
    const lit = ready && wet, col = ready ? (wet ? 0x58b4e8 : 0x4a6a80) : 0x7a8a96;
    if (!ready) {
      const p = 1 - cd / DASH_CD;
      g.fillStyle(0x2a3b47, 1); g.fillCircle(cx, cy, r);
      g.fillStyle(0x58b4e8, 0.9); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p, false); g.closePath(); g.fillPath();
      g.fillStyle(0x06121a, 1); g.fillCircle(cx, cy, r - 4);
    } else { g.fillStyle(col, lit ? 0.35 : 0.2); g.fillCircle(cx, cy, r - 1); }
    g.lineStyle(2, ready ? (lit ? 0xdff1ff : 0x6f8696) : 0x7a8a96, 1); g.strokeCircle(cx, cy, r);
    const ac = ready ? (lit ? 0xffffff : 0x8ea2b0) : 0x8ea2b0;
    g.fillStyle(ac, 1); g.fillTriangle(cx + 7, cy, cx + 1, cy - 5, cx + 1, cy + 5);
    g.fillRect(cx - 7, cy - 1.5, 8, 3);
    if (time < this.dashFlash) { const k = (this.dashFlash - time) / 450; g.lineStyle(3, 0xffffff, k); g.strokeCircle(cx, cy, r + 3 + (1 - k) * 8); }
  }

  // Floating crates (B1) and water-level gates (B4).
  updateObjects(dt, time) {
    const G = this.objG; if (!G) return; G.clear();
    this.crates.forEach(function (cr) {
      this.pushCrate(cr, dt, time);
      const surf = this.surfAt(cr.rect.x), lv = this.lvlAt(cr.rect.x);
      const bob = lv > 0.15 ? Math.sin(time / 340 + cr.bob) * 2.2 : 0;
      const targetCenterY = Math.min(GY - cr.h / 2, surf - 6 + bob);
      const dy = targetCenterY - cr.rect.y;
      cr.rect.body.setVelocityY(Phaser.Math.Clamp(dy * 12, -260, 260));
      const x = cr.rect.x, y = cr.rect.y, hw = cr.w / 2, hh = cr.h / 2;
      // Push animation: the crate tilts toward the push direction, shakes and hops while it moves.
      cr.lean = (cr.lean || 0) + ((cr.moving ? (cr.dir || 1) * 0.1 : 0) - (cr.lean || 0)) * Math.min(1, dt * 14);
      const wob = cr.moving ? Math.sin(time / 45) * 0.035 : 0, hop = cr.moving ? -Math.abs(Math.sin(time / 95)) * 2 : 0;
      G.save(); G.translateCanvas(x, y + hh + hop); G.rotateCanvas(cr.lean + wob);
      const bx = -hw, by = -cr.h;
      G.fillStyle(0x4b321d, 1); G.fillRoundedRect(bx, by, cr.w, cr.h, 3);
      G.fillStyle(0x7c5836, 1); G.fillRoundedRect(bx + 2, by + 2, cr.w - 4, cr.h - 4, 2);
      G.lineStyle(2, 0x2f1e10, 0.9);
      G.lineBetween(bx + 3, by + hh, bx + cr.w - 3, by + hh);
      G.lineBetween(bx + 2, by + 2, bx + cr.w - 2, by + cr.h - 2);
      G.lineStyle(2, 0x9aa5ad, 0.85); G.strokeRoundedRect(bx, by, cr.w, cr.h, 3);
      G.fillStyle(0xbfe3ff, 0.25); G.fillRect(bx + 3, by + 2, cr.w - 6, 3);
      G.restore();
      if (lv > 0.12) { G.lineStyle(1.8, 0x9ad0ff, 0.65); G.strokeEllipse(x, surf + 1, cr.w + 10, 6); }
    }, this);
    this.wgates.forEach(function (wg) {
      const lv = this.lvlAt(wg.x + T / 2);
      const targetOpen = Phaser.Math.Clamp((lv - 0.32) / 0.34, 0, 1);
      wg.open += (targetOpen - wg.open) * Math.min(1, dt * 6);
      wg.bottom = GY - wg.open * (HIGH_H + 22);
      const nowOpen = wg.bottom < GY - 54;
      wg.sol.body.enable = !nowOpen;
      if (nowOpen !== wg.wasOpen) { wg.wasOpen = nowOpen; SFX.rattle(); }
      const gx = wg.x, bt = wg.bottom;
      G.fillStyle(0x16222c, 1); G.fillRect(gx - 3, 0, T + 6, 10);
      G.fillStyle(0x233442, 0.9); G.fillRect(gx + 3, 0, T - 6, bt);
      G.lineStyle(3, 0x58b4e8, 0.75); G.lineBetween(gx + 6, Math.max(10, bt - 10), gx + T - 6, Math.max(10, bt - 10));
      G.lineStyle(2, 0x7a8791, 0.9); G.strokeRect(gx + 3, 0, T - 6, bt);
      // Side float tube connected to the gate, to show that the water lifts it.
      const fx = gx - 12, fy = GY - lv * HIGH_H - 6;
      G.fillStyle(0x06121a, 0.65); G.fillRect(fx - 4, GY - HIGH_H - 12, 8, HIGH_H + 12);
      G.lineStyle(1.5, 0x9ad0ff, 0.6); G.strokeRect(fx - 4, GY - HIGH_H - 12, 8, HIGH_H + 12);
      G.lineStyle(1.5, 0xdff1ff, 0.55); G.lineBetween(fx, fy, fx, 14); G.lineBetween(fx, 14, gx + T / 2, 14);
      G.fillStyle(nowOpen ? 0x52b788 : 0x58b4e8, 1); G.fillCircle(fx, fy, 6);
    }, this);
  }

  // The player pushes a crate by walking into it. On high water it floats and crosses pits; on low water it stops at a ledge.
  pushCrate(cr, dt, time) {
    const r = cr.rect, hw = cr.w / 2, pb = this.player.body, dirIn = this.inputDir || 0, lv = this.lvlAt(r.x);
    const floating = lv > 0.35;
    const pitAt = function (x) { return PITS.some(function (p) { const x0 = colx(p.s, p.a), x1 = colx(p.s, p.b) + T; return x > x0 - 4 && x < x1 + 4; }); };
    const blocked = function (nx, scene) {
      if (nx - hw < 0 || nx + hw > LW) return true;
      if (WALLS.some(function (wl) { const wx = colx(wl.s, wl.c); return nx + hw > wx && nx - hw < wx + T; })) return true;
      if (scene.wgates.some(function (wg) { return wg.open < 0.85 && nx + hw > wg.x && nx - hw < wg.x + T; })) return true;
      if (scene.platRects.some(function (pl) { return nx + hw > pl.x && nx - hw < pl.x + pl.w && r.y + cr.h / 2 > pl.y + 2; })) return true;   // A crate cannot go inside a pillar.
      if (!floating && pitAt(nx)) return true;
      if (scene.catAfterDoor && nx + hw > scene.goalX - 6) return true;   // Crates cannot pass the door.
      return false;
    };
    cr.moving = false;
    if (dirIn && !this.dead && !this.cutscene && !this.done) {
      const dx = r.x - this.player.x, side = dx > 0 ? 1 : -1;
      const vOverlap = pb.bottom > r.y - cr.h / 2 + 14 && pb.top < r.y + cr.h / 2 - 8;   // If the player is already above the crate (jumping), it is not pushed.
      if (side === dirIn && Math.abs(dx) < hw + pb.width / 2 + 7 && vOverlap) {
        const nx = r.x + dirIn * PUSH_V * dt;
        if (!blocked(nx, this)) { r.x = nx; cr.moving = true; cr.dir = dirIn; this.pushUntil = time + 140; }   // Keeps the player's push pose on for a moment, so it does not flicker between frames.
      }
    }
    // If the water drops while a crate is over a pit, it slides to the nearest edge.
    if (!floating && pitAt(r.x)) {
      const p = PITS.filter(function (q) { const x0 = colx(q.s, q.a), x1 = colx(q.s, q.b) + T; return r.x > x0 - 4 && r.x < x1 + 4; })[0];
      const mid = (colx(p.s, p.a) + colx(p.s, p.b) + T) / 2; r.x += (r.x < mid ? -1 : 1) * 140 * dt;
    }
    if (cr.moving && time - (cr.lastDust || 0) > 110) { cr.lastDust = time; this.burst(r.x - cr.dir * hw, r.y + cr.h / 2 - 2, 0xb8c4d0, 1, 14, -8); }
    // Underwater the push leaves a trail of bubbles instead of dust.
    if (cr.moving && this.floatingNow && time - (cr.lastBubble || 0) > 160) { cr.lastBubble = time; this.burst(r.x - dirIn * hw, r.y + cr.h / 4, 0xbfe3ff, 1, 12, -20); }
    if (cr.moving && time - (cr.lastPush || 0) > 260) {
      cr.lastPush = time; SFX.step(false); this.burst(r.x - dirIn * hw, r.y + cr.h / 2, 0xb8c4d0, 2, 18, -6);
      if (!cr.pushLogged) { cr.pushLogged = true; log('crate_push', { section: cr.s + 1 }); }
    }
  }

  // Animated checkpoint flags and exit arch (C3).
  drawFlagsAndGoal(time) {
    const g = this.flagG; if (!g) return; g.clear();
    this.flagX.forEach(function (x, i) {
      const active = this.checkpoint >= i;
      this.flagAnim[i] = Math.max(0, (this.flagAnim[i] || 0) - 0.03);
      const lift = Math.sin(this.flagAnim[i] * Math.PI) * 10;
      const wv = Math.sin(time / (active ? 170 : 420) + i) * (active ? 5 : 2);
      g.fillStyle(0xdddddd, 1); g.fillRect(x, GY - 72, 4, 72);
      g.fillStyle(active ? 0x52b788 : 0x2c4b3f, 1);
      g.fillTriangle(x + 4, GY - 70 - lift, x + 4, GY - 46 - lift, x + 36, GY - 58 - lift + wv);
      if (active) { g.fillStyle(0xa7f3d0, 0.25); g.fillCircle(x + 12, GY - 58, 18); }
    }, this);
    const gx = this.goalX;
    this.goalOpen += ((this.done ? 1 : 0) - this.goalOpen) * 0.08;
    g.fillStyle(0x162430, 1); g.fillRoundedRect(gx - 10, GY - 92, 46, 92, { tl: 22, tr: 22, bl: 0, br: 0 });
    g.lineStyle(3, 0xffd166, 0.8); g.strokeRoundedRect(gx - 10, GY - 92, 46, 92, { tl: 22, tr: 22, bl: 0, br: 0 });
    const barDrop = (1 - this.goalOpen) * 72;
    if (barDrop > 2) {
      g.fillStyle(0x2d4352, 0.9); g.fillRect(gx - 4, GY - 84, 34, barDrop);
      g.lineStyle(2, 0x7a8791, 0.9);
      for (let bx = 2; bx <= 28; bx += 8) g.lineBetween(gx - 4 + bx, GY - 84, gx - 4 + bx, GY - 84 + barDrop);
    }
    if (this.goalOpen > 0.1) {
      g.fillStyle(0xffe9a8, 0.35 * this.goalOpen); g.fillRoundedRect(gx - 4, GY - 84, 34, 84, { tl: 16, tr: 16, bl: 0, br: 0 });
    }
    const gwv = Math.sin(time / 200) * 4;
    g.fillStyle(0xdddddd, 1); g.fillRect(gx, GY - 72, 4, 72);
    g.fillStyle(0xffd60a, 1); g.fillTriangle(gx + 4, GY - 70, gx + 4, GY - 46, gx + 34, GY - 58 + gwv);
  }

  // Opening cinematic where the cat escapes through a broken grate (C1).
  // Full-screen cinematic before the Tutorial (street in the rain, the cat goes into the sewer). It is skipped with Space, E, A or the button.
  startIntro() {
    this.cutscene = 'intro'; this.cutT = 0;
    this.cin = { meow: false, clink: false, rattle: false, slam: false, splash: false, shake: false, run: 0 };
    this.player.body.reset(72, GY - PH - 2);
    this.player.body.setAllowGravity(false); this.player.body.setVelocity(0, 0);
    this.cinG = this.add.graphics().setScrollFactor(0).setDepth(60);
    this.cinCatRim = this.add.graphics().setScrollFactor(0).setDepth(60.9);
    this.cinCat = this.add.graphics().setScrollFactor(0).setDepth(61);
    this.cinHero = this.add.image(0, 0, 'h_idle0').setScrollFactor(0).setDepth(62).setOrigin(0.5, 1);
    const tf = { fontFamily: 'Trebuchet MS, system-ui, sans-serif', color: '#e8f1f8' };
    this.cinText = this.add.text(480, 513, '', Object.assign({ fontSize: '22px' }, tf)).setScrollFactor(0).setDepth(66).setOrigin(0.5);
    this.cinBub = this.add.text(0, 0, '', Object.assign({ fontSize: '24px', fontStyle: 'italic' }, tf)).setScrollFactor(0).setDepth(66).setOrigin(0.5);
    this.cinFade = this.add.rectangle(480, 270, 960, 540, 0x000000, 1).setScrollFactor(0).setDepth(67);
    this.cinFlash = this.add.rectangle(480, 270, 960, 540, 0xdff1ff, 0).setScrollFactor(0).setDepth(65);
    const sk = document.getElementById('cutskip'); if (sk) sk.style.display = 'block';
    const kh = document.getElementById('keys'); if (kh) kh.style.display = 'none';
  }

  endCinema() {
    ['cinG', 'cinCatRim', 'cinCat', 'cinHero', 'cinText', 'cinBub', 'cinFade', 'cinFlash'].forEach(function (k) { if (this[k]) { this[k].destroy(); this[k] = null; } }, this);
    updateKeysHint(this.padSeen);
  }

  skipCutscene() {
    if (!this.cutscene) return;
    const kind = this.cutscene;
    this.cutscene = null; this.cutG.clear();
    const sk = document.getElementById('cutskip'); if (sk) sk.style.display = 'none';
    if (kind === 'intro') {
      this.endCinema();
      this.player.body.setAllowGravity(true);
      this.player.body.reset(this.flagX[0] + 40 - PW / 2, GY - PH - 2);
      showLevelTitle(CURRENT_LEVEL.name, CURRENT_LEVEL.desc, 60);
    } else if (kind === 'outro') {
      if (this.outroCinema) { this.outroCinema = false; this.endCinema(); }
      this.openEndScreen();
    }
  }

  // Final full-screen cinematic, like the tutorial one: the same street at dawn, the cat waits under the street lamp and they are reunited.
  startOutroCinema() {
    this.cutscene = 'outro'; this.cutT = 0; this.outroCinema = true;
    this.done = true; this.finalMs = this.time.now - this.startTime;
    this.floatingNow = false; this.swimSticky = false;
    this.player.body.setVelocity(0, 0); this.player.body.setAllowGravity(false);
    this.cin = { grate: false, step: 0, meow1: false, meow2: false, hug: false, purr: false };
    this.cinG = this.add.graphics().setScrollFactor(0).setDepth(60);
    this.cinCatRim = this.add.graphics().setScrollFactor(0).setDepth(60.9);
    this.cinCat = this.add.graphics().setScrollFactor(0).setDepth(61);
    this.cinHero = this.add.image(0, 0, 'h_idle0').setScrollFactor(0).setDepth(62).setOrigin(0.5, 1);
    const tf = { fontFamily: 'Trebuchet MS, system-ui, sans-serif', color: '#e8f1f8' };
    this.cinText = this.add.text(480, 513, '', Object.assign({ fontSize: '22px' }, tf)).setScrollFactor(0).setDepth(66).setOrigin(0.5);
    this.cinBub = this.add.text(0, 0, '', Object.assign({ fontSize: '24px', fontStyle: 'italic' }, tf)).setScrollFactor(0).setDepth(66).setOrigin(0.5);
    this.cinFade = this.add.rectangle(480, 270, 960, 540, 0x000000, 1).setScrollFactor(0).setDepth(67);
    this.cinFlash = this.add.rectangle(480, 270, 960, 540, 0xdff1ff, 0).setScrollFactor(0).setDepth(65).setVisible(false);
    const sk = document.getElementById('cutskip'); if (sk) sk.style.display = 'block';
    const kh = document.getElementById('keys'); if (kh) kh.style.display = 'none';
  }

  updateOutroCinema(dt, time) {
    const t = this.cutT, g = this.cinG, c = this.cin; if (!g) return;
    const W_ = 960, H_ = 540, GYc = 410, lx = 720, ox = 150;
    const clamp = Phaser.Math.Clamp, k = clamp((t - 2.5) / 6, 0, 1);   // k = how far the dawn has progressed.
    g.clear();
    // sky: night to dawn
    for (let i = 0; i < 18; i++) {
      const night = mixColor(0x0a1626, 0x25445f, i / 17), dawn = mixColor(0x1d3557, 0xf4b676, i / 17);
      g.fillStyle(mixColor(night, dawn, k), 1); g.fillRect(0, i * 24, W_, 25);
    }
    g.fillStyle(0xffd9a0, 0.28 * k); g.fillCircle(430, GYc - 10, 150 * k + 20);
    g.fillStyle(0xfff0c8, 0.9 * k); g.fillCircle(430, GYc - 4 - 40 * k, 26);
    for (let i = 0; i < 14; i++) {
      const bx = i * 72 - 10, bh = 90 + ((i * 47) % 7) * 22;
      g.fillStyle(mixColor(0x0d1a27, 0x2a3a52, k), 1); g.fillRect(bx, GYc - bh, 64, bh);
      for (let w = 0; w < 6; w++) if ((i * 13 + w * 7) % 5 === 0) { g.fillStyle(0xffd98a, (0.18 + 0.08 * Math.sin(time / 700 + i + w)) * (1 - 0.6 * k)); g.fillRect(bx + 8 + (w % 3) * 18, GYc - bh + 14 + Math.floor(w / 3) * 26, 8, 10); }
    }
    g.fillStyle(mixColor(0x13212d, 0x3a4a5c, k), 1); g.fillRect(0, GYc, W_, H_ - GYc); g.fillStyle(mixColor(0x2a3f52, 0x7a8ea0, k), 1); g.fillRect(0, GYc, W_, 3);
    g.fillStyle(0x1d3345, 0.35); for (let q = 0; q < 6; q++) g.fillRect(40 + q * 160, GYc + 30 + (q % 3) * 22, 90, 2);
    // street lamp: same as the opening cinematic, switched off at dawn
    const lampA = 1 - 0.75 * k;
    g.fillStyle(0xffe9a8, 0.07 * lampA); g.fillTriangle(lx, 150, lx - 150, GYc, lx + 150, GYc);
    g.fillStyle(0xffe9a8, 0.1 * lampA); g.fillTriangle(lx, 150, lx - 90, GYc, lx + 90, GYc);
    g.fillStyle(0xffe9a8, 0.12 * lampA); g.fillEllipse(lx, GYc + 8, 280, 24);
    g.fillStyle(0x0b141c, 1); g.fillRect(lx - 4, 150, 8, GYc - 150); g.fillRect(lx - 18, 142, 36, 10);
    g.fillStyle(0xfff2c4, 0.95 * lampA); g.fillCircle(lx, 154, 5); g.fillStyle(0xffe9a8, 0.2 * lampA); g.fillCircle(lx, 154, 16);
    // sewer exit on the left: a wall with an open pipe
    g.fillStyle(0x16222d, 1); g.fillRect(0, GYc - 130, ox - 10, 132);
    g.fillStyle(0x24323f, 1); g.fillRect(ox - 22, GYc - 130, 12, 132);
    g.fillStyle(0x010305, 1); g.fillRoundedRect(8, GYc - 104, ox - 44, 106, { tl: 38, tr: 38, bl: 0, br: 0 });
    g.lineStyle(2, 0x3a4c5b, 1); g.strokeRoundedRect(8, GYc - 104, ox - 44, 106, { tl: 38, tr: 38, bl: 0, br: 0 });
    g.fillStyle(0x58b4e8, 0.4); g.fillRect(14, GYc - 3, ox - 56, 3);   // thread of water coming out of the pipe
    // characters
    const ease = function (u) { return u * u * (3 - 2 * u); };
    let hxp = 70, name = (Math.floor(t / 0.9) % 2) ? 'idle1' : 'idle0', walking = false;
    if (t >= 1.0 && t < 3.6) { hxp = 70 + (t - 1.0) * 150; walking = true; }
    else if (t >= 3.6 && t < 5.4) hxp = 70 + 2.6 * 150;
    else if (t >= 5.4 && t < 6.3) { hxp = 460 + (t - 5.4) * 150; walking = true; }
    else if (t >= 6.3) hxp = 460 + 0.9 * 150;
    if (walking) name = 'vr' + (Math.floor(t * 14) % RUN_FRAMES);
    const m = HERO_META[name];
    this.cinHero.setTexture('h_' + name).setOrigin(m.ax / m.w, 1).setScale(this.heroK * 1.3 * (HERO_FIX[name] || 1)).setPosition(hxp, GYc + 2).setAngle(0).setVisible(t >= 0.9);
    // cat
    const cc = this.cinCat, rim = this.cinCatRim; cc.clear(); rim.clear();
    let cx = lx, cy = GYc, face = t < 5.0 ? 1 : -1, h = 0, held = false;
    if (t >= 5.5 && t < 6.7) { const u = (t - 5.5) / 1.2; cx = lx - (lx - (hxp + 70)) * ease(u); cy = GYc - Math.abs(Math.sin(u * Math.PI * 4)) * 16; h = 6; }
    else if (t >= 6.7 && t < 7.4) { const u = (t - 6.7) / 0.7, x0 = hxp + 70, x1 = hxp + 20; cx = x0 + (x1 - x0) * ease(u); cy = GYc - 36 * ease(u) - Math.sin(u * Math.PI) * 46; h = 6; }
    else if (t >= 7.4) { cx = hxp + 20; cy = GYc - 36; held = true; }
    const sw = Math.sin(time / (held ? 120 : 400)) * (held ? 8 : 5);
    this.drawCatAt(rim, 0, 0, 1, sw, h, true, 0.01, mixColor(0x8fb0c8, 0xd9c4a8, k));
    rim.setPosition(cx, cy).setScale(1.3 * 1.1 * face, 1.3 * 1.1);
    this.drawCatAt(cc, 0, 0, 1, sw, h, held && Math.floor(time / 700) % 2 === 0, held ? 0.2 : 0.06, mixColor(0x0b121a, 0x2a2420, k));
    cc.setPosition(cx, cy).setScale(1.3 * face, 1.3);
    // rain that stops
    const rain = clamp(1 - (t - 1.5) / 2.2, 0, 1);
    if (rain > 0) {
      g.lineStyle(1.2, 0xaed4ee, 0.32 * rain);
      for (let i = 0; i < 110; i++) { const rx = ((i * 83) % 1000 + time * 0.12) % 1000 - 20, ry = ((i * 61) % 560 + time * 0.9) % 560 - 10; g.lineBetween(rx, ry, rx - 4, ry + 16); }
    }
    // hearts
    if (t > 7.5) for (let i = 0; i < 9; i++) {
      const ph = (((t - 7.5) * 0.7) + i * 0.29) % 1, hx = hxp + 14 + Math.sin(i * 2.3 + ph * 6) * 26, hy = GYc - 100 - ph * 64, a = Math.min(1, ph * 6) * (1 - ph);
      g.fillStyle(0xff6b8b, a); g.fillCircle(hx - 4, hy, 4.2); g.fillCircle(hx + 4, hy, 4.2); g.fillTriangle(hx - 8, hy + 1, hx + 8, hy + 1, hx, hy + 10);
    }
    // cinema bars
    g.fillStyle(0x000000, 1); g.fillRect(0, 0, W_, 54); g.fillRect(0, H_ - 54, W_, 54);
    // subtitles and speech bubbles
    const sub = function (a, b) { return t > a && t < b ? Math.min(1, (t - a) / 0.4, (b - t) / 0.4) : 0; };
    let line = '', al = 0;
    if (sub(1.2, 3.8) > 0) { line = 'The drain led back to the street.'; al = sub(1.2, 3.8); }
    else if (sub(4.3, 6.9) > 0) { line = 'And under the old lamp\u2026 someone was waiting.'; al = sub(4.3, 6.9); }
    else if (sub(8.0, 11.6) > 0) { line = 'Found you. Don\u2019t ever run off again.'; al = sub(8.0, 11.6); }
    this.cinText.setText(line).setAlpha(al);
    const bubA = sub(3.9, 4.9), bubB = sub(5.1, 6.1);
    this.cinBub.setText(bubA > 0 ? '!' : (bubB > 0 ? 'Meow!' : '')).setAlpha(Math.max(bubA, bubB)).setPosition(bubA > 0 ? hxp + 8 : cx - 30, bubA > 0 ? GYc - 118 : GYc - 84);
    // sounds at the right moments
    if (t > 1.0 && !c.grate) { c.grate = true; SFX.rattle(); }
    if (walking && time - c.step > 270) { c.step = time; SFX.step(true); }
    if (t > 5.0 && !c.meow1) { c.meow1 = true; SFX.meow(); }
    if (t > 6.7 && !c.meow2) { c.meow2 = true; SFX.meow(); }
    if (t > 7.4 && !c.hug) { c.hug = true; SFX.splash(); }
    this.cinFade.setAlpha(t < 0.8 ? 1 - t / 0.8 : (t > 12.6 ? Math.min(1, (t - 12.6) / 0.8) : 0));
    if (t >= 13.6) this.skipCutscene();
  }

  startOutro() {
    if (this.catAfterDoor) { this.startOutroCinema(); return; }
    this.cutscene = 'outro'; this.cutT = 0;
    this.done = true; this.finalMs = this.time.now - this.startTime;
    this.player.body.setVelocity(0, 0); this.player.body.setAllowGravity(!!this.catAfterDoor);   // If the cat is after the door, the player falls to the floor and walks.
    this.floatingNow = false; this.swimSticky = false; this.reunion = null;
    SFX.meow();
    const sk = document.getElementById('cutskip'); if (sk) sk.style.display = 'block';
  }

  updateCutscene(dt, time, PAD) {
    this.cutT += dt;
    const kb = this.keys, JD = Phaser.Input.Keyboard.JustDown;
    if (JD(kb.space) || JD(kb.e) || PAD.ok || PAD.pull) { this.skipCutscene(); return; }
    const g = this.cutG; g.clear();
    if (this.cutscene === 'intro') {
      this.updateCinema(dt, time);
    } else if (this.cutscene === 'outro') {
      const t = this.cutT;
      if (this.outroCinema) { this.updateOutroCinema(dt, time); return; }
      if (this.catX !== null && this.catAfterDoor) {
        // 1) the door opens, 2) the player walks toward the cat, 3) the cat jumps and hearts appear.
        const bd = this.player.body, target = this.catX - 34;
        this.floatingNow = false; this.swimSticky = false;
        if (t < 1.4) bd.setVelocityX(0);
        else if (this.player.x < target - 2) { bd.setVelocityX(Math.min(150, (target - this.player.x) * 4 + 40)); this.facing = 1; }
        else {
          bd.setVelocityX(0); this.facing = 1;
          if (this.reunion === null) { this.reunion = t; SFX.meow(); log('cat_found', {}); }
        }
        if (this.reunion !== null) {
          const u = t - this.reunion;
          this.catJumpY = Math.abs(Math.sin(u * 5.2)) * 22;
          if (Math.random() < dt * 5) this.hearts.push({ x: this.catX - 10 + (Math.random() - 0.5) * 24, y: GY - 48, t: 0 });
          if (u >= 2.8) this.skipCutscene();
        }
        if (t > 16) this.skipCutscene();
      } else if (this.catX !== null) {
        this.player.x += (this.catX - 28 - this.player.x) * Math.min(1, dt * 4);
        this.facing = 1;
        this.catJumpY = Math.abs(Math.sin(t * 5.2)) * 22;
        if (Math.random() < dt * 4.5) this.hearts.push({ x: this.catX - 10 + (Math.random() - 0.5) * 24, y: GY - 48, t: 0 });
      }
      if (t >= 2.2) this.skipCutscene();
    }
  }

  updateCinema(dt, time) {
    const t = this.cutT, g = this.cinG, c = this.cin; if (!g) return;
    const W_ = 960, H_ = 540, GYc = 410, lx = 240, dx0 = 760, ease = function (u) { return u * u * (3 - 2 * u); };
    g.clear();
    // sky, buildings with windows and wet street
    for (let i = 0; i < 18; i++) { g.fillStyle(mixColor(0x0a1626, 0x25445f, i / 17), 1); g.fillRect(0, i * 24, W_, 25); }
    for (let i = 0; i < 14; i++) {
      const bx = i * 72 - 10, bh = 90 + ((i * 47) % 7) * 22;
      g.fillStyle(0x0d1a27, 1); g.fillRect(bx, GYc - bh, 64, bh);
      for (let w = 0; w < 6; w++) if ((i * 13 + w * 7) % 5 === 0) { g.fillStyle(0xffd98a, 0.18 + 0.08 * Math.sin(time / 700 + i + w)); g.fillRect(bx + 8 + (w % 3) * 18, GYc - bh + 14 + Math.floor(w / 3) * 26, 8, 10); }
    }
    g.fillStyle(0x13212d, 1); g.fillRect(0, GYc, W_, H_ - GYc); g.fillStyle(0x2a3f52, 1); g.fillRect(0, GYc, W_, 3);
    g.fillStyle(0x1d3345, 0.35); for (let k = 0; k < 6; k++) g.fillRect(40 + k * 160, GYc + 30 + (k % 3) * 22, 90, 2);
    // street lamp
    const fl = (Math.sin(time / 90) * Math.sin(time / 37) > 0.93) ? 0.5 : 1;
    g.fillStyle(0xffe9a8, 0.07 * fl); g.fillTriangle(lx, 150, lx - 150, GYc, lx + 150, GYc);
    g.fillStyle(0xffe9a8, 0.1 * fl); g.fillTriangle(lx, 150, lx - 90, GYc, lx + 90, GYc);
    g.fillStyle(0xffe9a8, 0.12 * fl); g.fillEllipse(lx, GYc + 8, 280, 24);
    g.fillStyle(0x0b141c, 1); g.fillRect(lx - 4, 150, 8, GYc - 150); g.fillRect(lx - 18, 142, 36, 10);
    g.fillStyle(0xfff2c4, 0.95 * fl); g.fillCircle(lx, 154, 5); g.fillStyle(0xffe9a8, 0.2 * fl); g.fillCircle(lx, 154, 16);
    // sewer: the grate gives way in the last part
    const hole = Phaser.Math.Clamp((t - 10.2) / 1.0, 0, 1), hx = dx0 - 48 - hole * 44, hw = 96 + hole * 88, hh = 14 + hole * 30;
    if (t > 4.2 && t < 8.6) { g.fillStyle(0x58b4e8, 0.1 + 0.06 * Math.sin(time / 120)); g.fillEllipse(dx0, GYc + 12, 150, 26); }
    g.fillStyle(0x010305, 1); g.fillRoundedRect(hx, GYc + 6, hw, hh, 4);
    if (t > 4.4 && t < 5.7 && Math.floor(t * 6) % 7 !== 0) { g.fillStyle(0xdfe8ee, 0.85); g.fillCircle(dx0 - 12, GYc + 13, 2.4); g.fillCircle(dx0 + 12, GYc + 13, 2.4); }   // two eyes in the dark
    if (hole < 0.15) { g.lineStyle(2, 0x5b6b78, 0.95); for (let bx = -40; bx <= 40; bx += 10) g.lineBetween(dx0 + bx, GYc + 6, dx0 + bx, GYc + 20); }
    g.lineStyle(2, 0x2c3b47, 1); g.strokeRoundedRect(hx, GYc + 6, hw, hh, 4);
    if (hole > 0 && hole < 1) { g.fillStyle(0x2c3b47, 1); for (let k = 0; k < 6; k++) g.fillRect(dx0 - 60 + k * 22 + Math.sin(k * 3) * 6, GYc + 2 - Math.abs(Math.sin(t * 9 + k)) * 12 * (1 - hole), 6, 4); }
    // cat
    const cc = this.cinCat; cc.clear();
    let cx = 330, cy = GYc, sx = 1, sy = 1, h = 0, face = t < 4.2 ? -1 : 1, show = t < 9.2;
    if (t >= 5.4 && t < 6.2) { h = -3 + Math.sin(time / 40) * 1.2; }
    if (t >= 6.2 && t < 8.5) { const u = (t - 6.2) / 2.3; cx = 330 + (dx0 - 330) * u; cy = GYc - Math.abs(Math.sin(u * Math.PI * 7)) * 18; h = 6; }
    if (t >= 8.5) { const q = Math.min(1, (t - 8.5) / 0.7); cx = dx0; cy = GYc + 8 * q; sy = 1 - 0.85 * q; sx = 1 + 0.4 * q; h = 6; }
    const rim = this.cinCatRim; rim.clear();
    if (show) {   // light outline so the cat's silhouette reads against the night.
      this.drawCatAt(rim, 0, 0, 1, Math.sin(time / 150) * 7, h, true, 0.01, 0x8fb0c8);
      rim.setPosition(cx, cy).setScale(1.3 * 1.1 * sx * face, 1.3 * 1.1 * sy).setVisible(true);
      this.drawCatAt(cc, 0, 0, 1, Math.sin(time / 150) * 7, h, false, 0.06, 0x0b121a);
      cc.setPosition(cx, cy).setScale(1.3 * sx * face, 1.3 * sy).setVisible(true);
    } else { cc.setVisible(false); rim.setVisible(false); }
    // hero
    const K = this.heroK * 1.3, hero = this.cinHero; let name = (Math.floor(t / 0.9) % 2) ? 'idle1' : 'idle0', hxp = 250, hyp = GYc + 2, rot = 0, hv = t < 11.9;
    if (t >= 6.5 && t < 8.9) { hxp = 250 + (t - 6.5) * 190; name = 'vr' + (Math.floor((t - 6.5) * 14) % RUN_FRAMES); }
    else if (t >= 8.9) hxp = 250 + 2.4 * 190;
    if (t >= 10.5) { const f = t - 10.5; hyp = GYc + 2 + 450 * f * f; rot = f * 3.2; name = 'jump2'; hxp += f * 40; }
    const m = HERO_META[name]; hero.setTexture('h_' + name).setOrigin(m.ax / m.w, 1).setScale(K * (HERO_FIX[name] || 1)).setPosition(hxp, hyp).setAngle(rot * 57.3).setVisible(hv);
    // rain on top
    g.lineStyle(1.2, 0xaed4ee, 0.32);
    for (let i = 0; i < 110; i++) { const rx = ((i * 83) % 1000 + time * 0.12) % 1000 - 20, ry = ((i * 61) % 560 + time * 0.9) % 560 - 10; g.lineBetween(rx, ry, rx - 4, ry + 16); }
    g.fillStyle(0xaed4ee, 0.22); for (let i = 0; i < 16; i++) { const k = ((time / 260 + i * 0.37) % 1); g.fillEllipse(((i * 151) % 900) + 30, GYc + 12 + (i % 5) * 20, 4 + k * 12, 1 + k * 2); }
    // cinema bars
    g.fillStyle(0x000000, 1); g.fillRect(0, 0, W_, 54); g.fillRect(0, H_ - 54, W_, 54);
    // subtitles and speech bubbles
    const sub = function (a, b) { return t > a && t < b ? Math.min(1, (t - a) / 0.4, (b - t) / 0.4) : 0; };
    let line = '', al = 0;
    if (sub(0.9, 3.9) > 0) { line = 'A rainy night. At least my cat is with me.'; al = sub(0.9, 3.9); }
    else if (sub(4.3, 6.3) > 0) { line = 'Then something stirred in the drain\u2026'; al = sub(4.3, 6.3); }
    else if (sub(9.2, 10.3) > 0) { line = 'She went down there.'; al = sub(9.2, 10.3); }
    this.cinText.setText(line).setAlpha(al);
    const bub = sub(6.6, 7.8) > 0 ? 'Wait!' : (sub(10.2, 10.9) > 0 ? '!' : '');
    this.cinBub.setText(bub).setAlpha(Math.max(sub(6.6, 7.8), sub(10.2, 10.9))).setPosition(hxp + 8, GYc - 118);
    // sounds and effects at the right moments
    if (t > 5.4 && !c.meow) { c.meow = true; SFX.meow(); }
    if (t > 4.4 && !c.clink) { c.clink = true; SFX.rattle(); }
    if (t > 8.5 && !c.rattle) { c.rattle = true; SFX.rattle(); }
    if (t > 9.1 && !c.slam) { c.slam = true; SFX.stroke(); }
    if (t > 10.3 && !c.shake) { c.shake = true; SFX.slam(); this.cameras.main.shake(500, 0.006); rumble(200, 0.5); }
    if (t > 11.9 && !c.splash) { c.splash = true; SFX.splash(); }
    if (t >= 6.5 && t < 8.9 && time - c.run > 270) { c.run = time; SFX.step(true); }
    this.cinFlash.setAlpha(t > 11.9 ? Math.max(0, 0.9 - (t - 11.9) * 2.4) : 0);
    this.cinFade.setAlpha(t < 0.8 ? 1 - t / 0.8 : (t > 12.4 ? Math.min(1, (t - 12.4) / 0.8) : 0));
    if (t >= 13.3) this.skipCutscene();
  }

  // Chasing shark: swims near the surface, warns (fin + ring + red eye) and lunges. The dash dodges it.
  updateChase(dt, pb, sec, time, hit) {
    const S = this.shark, px = this.player.x, G = this.enG;
    const sfAt = function (sc, x) { return sc.surfAt(x); };
    const hiP = this.lvlAt(px), pz = zoneOf(px);
    const densAll = this.sharkDens || [S.dx], densHere = densAll.filter(function (d) { return zoneOf(d) === pz; });
    const sharkZ = S.st === 'hide' ? (densHere.length ? pz : -1) : (S.z !== undefined ? S.z : 2);   // It only appears in a zone that has a den.
    const inZone = this.floatingNow && this.floatSec === sharkZ && hiP > 0.6;
    S.tm -= dt; S.rest -= dt;
    if (S.st === 'hide') {
      if (inZone) S.cd -= dt;
      if (S.cd <= 0) {
        const dens = densHere.length ? densHere : densAll;
        S.dx = dens.reduce(function (a, b) { return Math.abs(b - px) < Math.abs(a - px) ? b : a; });
        S.z = zoneOf(S.dx); S.away = 0;
        S.st = 'chase'; S.x = S.dx; S.a = 1; S.dep = 1; S.lost = 0; S.rest = S.restMax = 1.8; S.dodged = false; SFX.stroke(); log('shark_appear', { section: sec + 1 });
      }
    } else {
      const wl = this.lvlAt(S.x);
      const sinkNow = function (sc) {   // Swims to the nearest den in its zone and goes into it.
        S.st = 'fade'; S.fph = 'go'; S.fT = 0;
        const dz = densAll.filter(function (dd) { return zoneOf(dd) === S.z; }), cand = dz.length ? dz : [S.dx];
        S.fden = cand.reduce(function (a, b2) { return Math.abs(b2 - S.x) < Math.abs(a - S.x) ? b2 : a; });
      };
      if (S.st !== 'fade' && wl < 0.4) sinkNow(this);   // Without water the shark sinks and leaves.
      if (S.st !== 'fade') S.dep = Math.max(0, (S.dep === undefined ? 0 : S.dep) - dt / 0.7);   // When it appears it rises from the bottom.
      if (S.st === 'fade') {
        if (S.fph === 'go') {
          const dd = S.fden - S.x; S.d = dd > 0 ? 1 : -1; S.fT += dt;
          S.x += S.d * Math.min(220 * dt, Math.abs(dd)); S.dep = Math.max(0, (S.dep || 0) - dt / 0.5);
          if (Math.abs(dd) < 3 || S.fT > 3) { S.fph = 'dive'; S.tm = 0.8; SFX.splash(); this.burst(S.x, GY - 2, 0x9ad0ff, 8, 60, -30); }
        } else {
          S.dep = Phaser.Math.Clamp(1 - S.tm / 0.8, 0, 1);
          if (S.tm <= 0) { S.st = 'hide'; S.cd = SHARK_RETURN_CD; S.a = 1; S.dep = 0; }
        }
      }
      else if (S.st === 'chase') {
        const dist = Math.abs(px - S.x); S.d = px > S.x ? 1 : -1;
        const v = CHASE_V + (CHASE_FAST - CHASE_V) * Phaser.Math.Clamp((dist - 200) / 200, 0, 1);
        S.x += S.d * Math.min(v * dt, this.floatingNow ? Math.max(0, dist - 55) : dist);   // It no longer overlaps the player between bites.
        // If it loses sight of the player (they left the water or its zone), it dives to the bottom instead of disappearing.
        if (this.floatingNow && pz === S.z) S.lost = 0; else { S.lost = (S.lost || 0) + dt; if (S.lost > 1.2) sinkNow(this); }
        if (this.floatingNow && pz === S.z && dist < TELE_RANGE && S.rest <= 0 && S.dep < 0.2) { S.st = 'tele'; S.tm = TELE_T; S.d = px > S.x ? 1 : -1; S.dodged = false; SFX.warn(); this.alertT = time + 400; }
      } else if (S.st === 'tele') {
        S.x += S.d * 30 * dt;
        if (S.tm <= 0) { S.st = 'bite'; S.tm = BITE_T; SFX.splash(); this.burst(S.x, sfAt(this, S.x), 0x9ad0ff, 8, 70, -70); }
      } else if (S.st === 'bite') {
        S.x += S.d * BITE_V * dt;
        if (S.tm <= 0) { S.st = 'chase'; S.rest = S.restMax = CHASE_REST; }
      }
    }
    if (S.st === 'hide') { this.drawHitboxes(); return false; }
    {   // The shark never leaves its zone: walls are T wide and the body with tail is about 52 px to each side.
      const zs = S.z !== undefined ? S.z : 2;
      const lo = ZB[zs] + (zs === 0 ? 0 : T / 2) + 52, hiS = ZB[zs + 1] - (zs === NZ - 1 ? 0 : T / 2) - 52;
      S.x = Phaser.Math.Clamp(S.x, lo, this.catAfterDoor && zs === NZ - 1 ? Math.min(hiS, this.sharkMaxX) : hiS);   // It does not go past the tower either.
    }
    const sf = sfAt(this, S.x), x = S.x, d = S.d, bite = S.st === 'bite', tele = S.st === 'tele';
    const yBase = Math.min(sf + 10, GY - 12) + (bite ? -4 : 0), dep = S.dep || 0, y = yBase + dep * Math.max(0, GY + 3 - yBase);
    S.a = dep > 0.8 ? Math.max(0, (1 - dep) / 0.2) : 1;
    S.y = y;
    const a = (S.st === 'chase' ? 0.8 : 1) * S.a;
    if (tele) {   // White ring on the surface, red eye and lunge line.
      const k = 1 - S.tm / TELE_T;
      G.lineStyle(2, 0xffffff, 0.35 + 0.5 * k); G.strokeEllipse(x, sf + 1, 90 + k * 30, 10 + k * 4);
      G.lineStyle(2, 0xff5a5a, 0.5 + 0.4 * Math.sin(time / 40)); G.strokeEllipse(x + d * 60, sf + 1, 36 + (1 - k) * 28, 6);
      G.lineStyle(2.5, 0xff5a5a, 0.75); G.lineBetween(x + d * 28, sf - 2, x + d * (44 + k * 46), sf - 2);
      G.fillStyle(0xff5a5a, 0.85); G.fillTriangle(x + d * (44 + k * 46), sf - 6, x + d * (44 + k * 46), sf + 2, x + d * (54 + k * 46), sf - 2);
    }
    // Dark animated shark, drawn with drawShark (INK silhouette like the pelican).
    const hunting = S.st === 'chase' || tele;
    G.fillStyle(0xff3b3b, (hunting ? 0.07 : 0.03) * S.a); G.fillEllipse(x, y, 130, 46);
    drawShark(G, x, y, d, S.st, time, (S.st === 'chase' ? 0.92 : 1) * S.a, tele ? 1 - S.tm / TELE_T : (bite ? 1 - S.tm / BITE_T : 0));
    if (hunting && dep < 0.6 && S.fph !== 'go') {   // Foam wake on the surface while hunting.
      G.lineStyle(2, 0xffffff, 0.5 * S.a); G.strokeEllipse(x - d * 28, sf + 1, 48, 6); G.lineStyle(2, 0xffffff, 0.28 * S.a); G.strokeEllipse(x - d * 56, sf + 1, 84, 8);
    }
    if (S.st === 'chase' && dep < 0.5 && S.restMax) {   // Circle above the shark that fills while it recharges. Full and red means it is about to attack.
      const prog = Phaser.Math.Clamp(1 - S.rest / S.restMax, 0, 1), cx = x, cy = sf - 48, rr = 10;
      const col = prog < 0.5 ? 0xdfe8ee : (prog < 0.85 ? 0xffb347 : 0xff5a5a);
      G.fillStyle(0x070b10, 0.45); G.fillCircle(cx, cy, rr + 2);
      G.lineStyle(2, 0xffffff, 0.3); G.strokeCircle(cx, cy, rr);
      G.lineStyle(3, col, 0.95); G.beginPath(); G.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog, false); G.strokePath();
      if (prog >= 1) { G.fillStyle(0xff5a5a, 0.55 + 0.35 * Math.sin(time / 60)); G.fillCircle(cx, cy, rr - 3); }
    }
    // The shark hurts the swimmer on contact (bite, warning or chase) using the damage box that follows the drawing.
    if (this.floatingNow && pz === S.z && S.st !== 'fade' && dep < 0.3) {
      const hitS = hit(x + d * 6, sf + 10, 92, 40);
      if (hitS) {
        if (this.dashT > 0 || time < this.dashSafe) {
          if (bite && !S.dodged) { S.dodged = true; this.burst(this.player.x, sf, 0xffffff, 8, 70, -30); log('shark_dodge', { section: sec + 1 }); }
        } else if (!S.dodged && !LEVEL.practice && this.hurt('shark', sec, time, x)) return true;   // If this lunge was already dodged, it does not hurt when the dash ends.
      }
    }
    this.drawHitboxes();
    return false;
  }

  resetTraps() {
    this.crates.forEach(function (cr) { if (cr.rect.x > this.flagX[this.checkpoint] - T) { cr.rect.x = cr.x; cr.moving = false; } }, this);
    this.gates.forEach(function (g) { g.st = 'up'; g.t = 0; g.bottom = GATE_UP_Y; g.armed = true; g.sol.body.enable = false; });
    this.surges.forEach(function (v) { v.st = 'idle'; v.t = 0; });
    this.surgeBusy = false;
  }

  // Advances the gate and the surge. Returns true if the player died.
  updateTraps(dt, time, pb, sec) {
    const b = this.player.body, onGround = b.blocked.down && !this.floatingNow, px = this.player.x, hits = this.hitRects || (this.hitRects = []);
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i], on = onGround && Math.abs(px - g.px) < T / 2;
      if (g.st === 'up') {
        if (!g.armed) { if (Math.abs(px - g.px) > 3 * T) g.armed = true; }
        else if (on) { g.st = 'rattle'; g.t = 0; log('trap_trigger', { kind: 'gate', section: g.s + 1 }); SFX.rattle(); }
      } else if (g.st === 'rattle') {
        g.t += dt; SFX.rattle();
        if (Math.random() < 0.5) this.burst(g.x + Math.random() * T, GATE_UP_Y - 6, 0x9aa5ad, 1, 14, 22);
        if (g.t >= GATE_RATTLE) { g.st = 'fall'; g.t = 0; }
      } else if (g.st === 'fall') {
        g.t += dt; const u = Math.min(1, g.t / GATE_FALL); g.bottom = GATE_UP_Y + (GY - GATE_UP_Y) * u * u;
        const r = new Phaser.Geom.Rectangle(g.x + 4, 0, T - 8, g.bottom); hits.push(r);
        if (Phaser.Geom.Intersects.RectangleToRectangle(pb, r)) { this.die('gate', sec); return true; }
        if (u >= 1) {
          g.st = 'down'; g.t = 0; g.bottom = GY; g.sol.body.enable = true; SFX.slam(); rumble(120, 0.5);
          this.cameras.main.shake(160, 0.005); this.burst(g.x + T / 2, GY - 2, 0xb8c4d0, 12, 80, -20);
        }
      } else if (g.st === 'down') {
        g.t += dt; if (g.t >= GATE_DOWN) { g.st = 'rise'; g.t = 0; SFX.rattle(); }
      } else if (g.st === 'rise') {
        g.t += dt; const u = Math.min(1, g.t / GATE_RISE); g.bottom = GY + (GATE_UP_Y - GY) * u * (2 - u);
        if (g.bottom < GY - 100) g.sol.body.enable = false;   // The gate still counts as a wall until the player fits under it.
        if (u >= 1) { g.st = 'up'; g.bottom = GATE_UP_Y; g.armed = false; g.sol.body.enable = false; }
      }
    }
    let busy = false;
    for (let i = 0; i < this.surges.length; i++) {
      const v = this.surges[i], on = onGround && Math.abs(px - v.px) < T / 2;
      if (v.st === 'idle') {
        if (on) { v.st = 'charge'; v.t = 0; log('trap_trigger', { kind: 'surge', section: v.s + 1 }); SFX.gurgle(); }
      } else if (v.st === 'charge') {
        v.t += dt; busy = true; SFX.gurgle();
        if (v.t >= SURGE_CHARGE) {
          v.st = 'erupt'; v.t = 0; this.surgeAt = time; SFX.surge(); rumble(300, 0.5); this.cameras.main.shake(300, 0.004);
          log('surge_erupt', { section: v.s + 1 });
        }
      } else if (v.st === 'erupt') {
        v.t += dt; busy = true;
        this.burst(v.x + (Math.random() - 0.5) * 18, GY - 10, 0xdff1ff, 2, 50, -90);
        if (v.t >= SURGE_DUR) { v.st = 'cool'; v.t = 0; }
      } else if (v.st === 'cool') {
        v.t += dt; if (v.t > SURGE_COOL && Math.abs(px - v.px) > 3 * T) v.st = 'idle';
      }
    }
    this.surgeBusy = busy;
    return false;
  }

  // Spiked mine hanging from a chain anchored to the floor, it sways slightly (kept but off, see MINE_UNDER_GATE).
  drawMine(G, mx, time, by, chain) {
    if (by === undefined) by = GY; if (chain === undefined) chain = MINE_CHAIN;
    const sway = Math.sin(time / 520) * 1.5, cx = mx + sway, cy = by - chain - MINE_R;
    G.fillStyle(0x040b10, 1); G.fillRect(mx - 9, by - 3, 18, 3);
    G.fillStyle(0x56626e, 1); G.fillRect(mx - 6, by - 6, 12, 3);
    G.lineStyle(2, 0x7a8791, 1);
    for (let i = 0; i < 3; i++) { const ly = by - 8 - i * 4.5; G.strokeEllipse(mx + sway * (i / 3), ly, i % 2 ? 3 : 6, 5); }
    G.fillStyle(0xe63946, 1);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8, nx = Math.cos(a), ny = Math.sin(a), px = -ny, py = nx;
      const bx = cx + nx * (MINE_R - 2), by = cy + ny * (MINE_R - 2), tx = cx + nx * (MINE_R + 9), ty = cy + ny * (MINE_R + 9);
      G.fillTriangle(bx + px * 4, by + py * 4, bx - px * 4, by - py * 4, tx, ty);
    }
    G.fillStyle(0x2b3640, 1); G.fillCircle(cx, cy, MINE_R);
    G.fillStyle(0x4a5a68, 0.9); G.fillCircle(cx - 4, cy - 4, 4);
    G.lineStyle(2, 0x0b1218, 1); G.strokeCircle(cx, cy, MINE_R);
  }

  // Draws the plates, the gate and the surge vent, in red or blue like the other cues.
  drawTraps(time) {
    const G = this.trapG; if (!G) return; G.clear();
    this.mines.forEach(function (m) { this.drawMine(G, m.x, time, GY, MINE_FLOOR_CHAIN); }, this);
    this.gates.forEach(function (g) {
      const pressed = g.st !== 'up' || !g.armed;
      g.press = (g.press || 0) + ((pressed ? 1 : 0) - (g.press || 0)) * 0.25;
      const py = 5 - 3 * g.press;
      G.fillStyle(0x040b10, 1); G.fillRect(g.px - 20, GY, 40, 4);
      G.fillStyle(pressed ? 0x6b4a32 : 0xb08968, 1); G.fillRect(g.px - 18, GY - py, 36, py);
      G.fillStyle(0xe63946, g.st === 'up' ? 0.9 : 0.4); G.fillRect(g.px - 4, GY - py, 8, Math.max(2, py - 2));   // red danger mark
      if (MINE_UNDER_GATE) this.drawMine(G, g.x + T / 2, time);
      const sh = g.st === 'rattle' ? Math.sin(time / 28) * 2 : 0, gx = g.x + sh, bt = g.bottom;
      if (g.st === 'rattle' || g.st === 'fall') {   // red zone on the floor, same as the ceiling spike warning
        const k = 0.5 + 0.5 * Math.sin(time / 60);
        G.fillStyle(0xe63946, 0.14 + 0.3 * k); G.fillRect(g.x, GATE_UP_Y, T, GY - GATE_UP_Y);
      }
      G.fillStyle(0x1c2630, 1); G.fillRect(gx - 3, 0, T + 6, 10);
      G.fillStyle(0x16202a, 0.55); G.fillRect(gx + 2, 0, T - 4, bt);
      G.lineStyle(3, 0x56626e, 1);
      for (let bx = 5; bx < T; bx += 8) G.lineBetween(gx + bx, 0, gx + bx, bt);
      G.lineStyle(4, 0x3c4853, 1); G.lineBetween(gx, bt - 34, gx + T, bt - 34); G.lineBetween(gx, bt - 90, gx + T, bt - 90);
      G.lineStyle(2, 0x7a8791, 0.8); G.lineBetween(gx, bt - 36, gx + T, bt - 36);
    }, this);
    this.surges.forEach(function (v) {
      const pressed = v.st === 'charge' || v.st === 'erupt' || v.st === 'cool';
      v.press = (v.press || 0) + ((pressed ? 1 : 0) - (v.press || 0)) * 0.25;
      const py = 5 - 3 * v.press;
      G.fillStyle(0x040b10, 1); G.fillRect(v.px - 20, GY, 40, 4);
      G.fillStyle(pressed ? 0x1a4f8a : 0x2f80ed, 1); G.fillRect(v.px - 18, GY - py, 36, py);
      G.fillStyle(0xbfe3ff, 0.8); G.fillRect(v.px - 4, GY - py, 8, Math.max(2, py - 2));
      const sh = v.st === 'charge' ? Math.sin(time / 30) * (1 + v.t) : 0;
      G.fillStyle(0x040b10, 1); G.fillRoundedRect(v.x - 20, GY - 3, 40, 7, 2);
      G.fillStyle(0x3b4a57, 1); G.fillRect(v.x - 17 + sh, GY - 8, 34, 6);
      G.lineStyle(2, 0x9ad0ff, 0.9); for (let bx = -12; bx <= 12; bx += 8) G.lineBetween(v.x + bx + sh, GY - 8, v.x + bx + sh, GY - 2);
      if (v.st === 'charge') {   // Charge ring above the vent: it fills and goes from blue to yellow.
        const f = Math.min(1, v.t / SURGE_CHARGE), cy = GY - 52;
        G.fillStyle(0x06121a, 0.7); G.fillCircle(v.x, cy, 17);
        G.lineStyle(5, f > 0.7 ? 0xffd166 : 0x58b4e8, 1); G.beginPath(); G.arc(v.x, cy, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f, false); G.strokePath();
        G.fillStyle(0xdff1ff, 0.5 + 0.3 * Math.sin(time / 60)); G.fillCircle(v.x, GY - 14 - f * 6, 3 + f * 3);
      } else if (v.st === 'erupt') {
        const k = 0.8 + 0.2 * Math.sin(time / 40), top = GY - HIGH_H - 40, wd = 22 * k;
        G.fillStyle(0x2f80ed, 0.6); G.fillRect(v.x - wd / 2, top, wd, GY - top);
        G.fillStyle(0xdff1ff, 0.55); G.fillRect(v.x - wd / 4, top, wd / 2, GY - top);
      }
    }, this);
  }

  resetEnemies() {
    this.en.forEach(function (e) { e.x = e.x0 + 20; e.dir = 1; e.st = 'fly'; e.tm = 2 + Math.random() * 2; e.y = 0; if (e.t === 'crab') crabInit(e); else birdInit(e); });
    Object.assign(this.shark, { st: 'hide', cd: CHASE_ON ? SHARK_FIRST_CD : 3, tm: 0, splashed: false, rest: 0, a: 1, dep: 0, lost: 0 });
  }

  damageBox() {   // The damage box follows the drawing.
    const p = this.player, b = p.body, d = this.dmgInfo;
    if (!d) return new Phaser.Geom.Rectangle(b.x + 3, b.y + 3, b.width - 6, b.height - 6);
    const m = d.m, K = d.K;
    if (d.swimming && m.tread && d.feet !== undefined) {   // Treading water upright: the box covers the whole drawing (head to feet) with a small margin.
      const w = (m.bw || m.w) * K * TREAD_DMG_W, cx = p.x + d.f * ((m.bcx !== undefined ? m.bcx : m.w / 2) - m.ax) * K;
      const top = d.feet - m.h * K + TREAD_DMG_PAD, bot = d.feet - TREAD_DMG_PAD;
      return new Phaser.Geom.Rectangle(cx - w / 2, top, w, Math.max(8, bot - top));
    }
    if (d.swimming) {
      const tr = !!m.tread, w = (m.bw || m.w) * K * (tr ? TREAD_HIT_W : 0.8), cx = p.x + d.f * ((m.bcx !== undefined ? m.bcx : m.w / 2) - m.ax) * K, top = d.sfc - (m.wl || m.h / 2) * K - (tr ? 6 : 0);
      return new Phaser.Geom.Rectangle(cx - w / 2, top, w, d.sfc + (tr ? TREAD_HIT_DEEP : 6) - top);
    }
    const w = Math.max(18, Math.min(30, m.w * K * 0.6)), h = m.h * K * 0.88;
    return new Phaser.Geom.Rectangle(p.x - w / 2, b.bottom - h, w, h);
  }

  drawHitboxes() {
    if (!SHOW_HIT) return;
    const D = this.dbgG || (this.dbgG = this.add.graphics().setDepth(40)); D.clear();
    D.lineStyle(1.5, 0x4aa3ff, 1); this.solidsG.getChildren().forEach(function (o) { if (o.body) D.strokeRect(o.body.x, o.body.y, o.body.width, o.body.height); });
    D.lineStyle(1.5, 0xff3b3b, 1); this.hazards.forEach(function (h) { D.strokeRect(h.r.x, h.r.y, h.r.width, h.r.height); });
    D.lineStyle(1.5, 0xff9f1a, 1); (this.hitRects || []).forEach(function (r) { D.strokeRect(r.x, r.y, r.width, r.height); });
    const b = this.player.body;
    D.lineStyle(1.5, 0x39ff7a, 1); D.strokeRect(b.x, b.y, b.width, b.height);
    const db = this.damageBox(); D.lineStyle(1.5, 0xffe14a, 1); D.strokeRect(db.x, db.y, db.width, db.height);
  }

  drawHp(t) {
    const g = this.hpG; g.clear();
    const lo = this.hp === 1; if (lo !== this.lowF) { this.lowF = lo; document.body.classList.toggle('lowhp', lo); }
    const pul = lo && t ? 0.55 + 0.45 * Math.sin(t / 140) : 1;
    g.fillStyle(0x06121a, 0.6); g.fillRoundedRect(10, 44, 168, 16, 8);
    for (let i = 0; i < HP_MAX; i++) {
      g.fillStyle(i < this.hp ? 0xe63946 : 0x3a1c22, i < this.hp ? pul : 1); g.fillRoundedRect(15 + i * 81, 48, 77, 8, 4);
      if (i < this.hp) { g.fillStyle(0xff8a93, 0.5 * pul); g.fillRect(19 + i * 81, 49, 69, 2); }
    }
  }

  // Returns true if the player died.
  hurt(cause, sec, time, fromX) {
    if (time < this.hurtUntil) return false;
    this.hp--; this.drawHp();
    if (this.hp <= 0) { this.die(cause, sec); return true; }
    this.hurtUntil = time + HURT_MS;
    const away = this.player.x >= fromX ? 1 : -1;
    this.knockUntil = time + 220; this.knockV = away * 260; this.hurtFlash = time + 240; this.hurtPose = time + 280;
    this.player.body.setVelocityY(-230);
    this.cameras.main.shake(120, 0.004); rumble(120, 0.4); SFX.hurt();
    this.burst(this.player.x, this.player.y, 0xe63946, 6, 40, -14);
    log('hurt', { cause: cause, section: sec + 1, hp: this.hp });
    return false;
  }

  die(cause, sec) {
    if (this.dead || this.done) return;
    this.dead = true; if (!LEVEL.practice) this.deaths++; this.hp = 0; this.drawHp();
    this.deathText.setText(String(this.deaths));
    SFX.die(); document.body.classList.add('dead');
    log('death', { cause: cause, section: sec + 1, x: Math.round(this.player.x), n: this.deaths });
    this.player.setFillStyle(0xe63946); this.eyes.setVisible(false);
    this.player.body.setVelocity(0, 0); this.player.body.setAllowGravity(false);
    this.cameras.main.shake(180, cause === 'gate' ? 0.008 : 0.004); rumble(240, 0.6);
    // Different death animations depending on the cause (C4).
    if (cause === 'gate') {
      this.deathScaleX = 1.5; this.deathScaleY = 0.25; this.deathAngle = 0;
      this.burst(this.player.x, GY - 6, 0x9aa5ad, 14, 90, -12);
      this.burst(this.player.x, GY - 6, 0xe63946, 10, 70, -18);
    } else if (cause === 'shark') {
      this.deathScaleX = 0.85; this.deathScaleY = 0.85; this.deathAngle = -this.facing * 32;
      this.burst(this.player.x, this.surfAt(this.player.x), 0x9ad0ff, 16, 100, -50);
      this.burst(this.player.x, this.player.y, 0xe63946, 14, 80, -25);
      const ring = this.add.circle(this.player.x, this.surfAt(this.player.x), 8, 0xe63946, 0).setStrokeStyle(3, 0xff5a5a).setDepth(7);
      this.tweens.add({ targets: ring, scale: 4.5, alpha: 0, duration: 480, onComplete: function () { ring.destroy(); } });
    } else if (cause === 'surge_spikes' || cause === 'ceil_spikes' || cause === 'floor_spikes' || cause === 'mine_spikes') {
      this.deathScaleX = 1.15; this.deathScaleY = 0.75; this.deathAngle = this.facing * 18;
      this.burst(this.player.x, this.player.y, 0xe63946, 16, 85, cause === 'floor_spikes' ? -45 : 35);
      this.burst(this.player.x, this.player.y, 0xffffff, 8, 55, -20);
    } else {
      this.deathScaleX = 1; this.deathScaleY = 0.9; this.deathAngle = -this.facing * 22;
      this.burst(this.player.x, this.player.y, 0xe63946, 12, 70, -20); this.burst(this.player.x, this.player.y, 0xeef3f8, 8, 50, -30);
    }
    this.time.delayedCall(620, this.respawn, [], this);
  }

  respawn() {
    document.body.classList.remove('dead');
    this.resetEnemies(); this.resetTraps(); this.dashT = 0; this.dashCd = 0; this.dashSafe = 0;
    this.deathScaleX = 1; this.deathScaleY = 1; this.deathAngle = 0;
    // Returns to the last flag and resets the water.
    const fxc = this.flagX[this.checkpoint];
    for (let z = 0; z < NZ; z++) {
      if (ZB[z + 1] > fxc) {
        // If the only plug of the zone is behind the flag (already plugged), the water is not reset. Otherwise the water would drain and the plug would reopen behind the player, with no way to refill the last section.
        const zp = this.plugObjs.filter(function (p) { return p.z === z; });
        if (zp.some(function (p) { return p.cx < fxc; }) && !zp.some(function (p) { return p.cx >= fxc; })) continue;
        this.W.fill(ZB[z], ZB[z + 1], START_HIGH[z] ? 1 : 0); this.W.f.fill(0);
        this.plugObjs.forEach(function (p) {
          if (p.z === z && p.cx >= fxc) { p.open = plugStartsOpen(p); p.lock = 0; p.timedEnd = (!p.open && p.timedDur) ? this.time.now + p.timedDur * 1000 : 0; }
        }, this);
      }
    }
    { const sq = this.plugObjs.filter(function (p) { return p.seqIdx > 0; });
      if (sq.length && !sq.some(function (p) { return !p.open; })) { this.seqDone = false; this.seqNext = 1; } }   // Reset seqDone together with the plugs, otherwise it stayed true and blocked everything.
    if (!this.seqDone) this.seqNext = 1;
    this.player.setFillStyle(0xe9ecef); this.eyes.setVisible(true);
    const rx = this.flagX[this.checkpoint] + 40, ry = GY - PH / 2 - 2;
    this.player.body.reset(rx - PW / 2, GY - PH - 2);
    const rp = this.add.circle(rx, ry, 10, 0x9ad0ff, 0).setStrokeStyle(3, 0xdff1ff, 0.9).setDepth(7);
    this.tweens.add({ targets: rp, scale: 3.4, alpha: 0, duration: 420, ease: 'Quad.out', onComplete: function () { rp.destroy(); } });
    this.burst(rx, ry, 0xdff1ff, 10, 50, -25);
    this.dead = false; this.swimSticky = false;
    this.hp = HP_MAX; this.hurtUntil = 0; this.knockUntil = 0; this.hurtPose = 0; this.hurtFlash = 0; this.drawHp();
  }

  openEndScreen() {
    const stats = { time: Math.round(this.finalMs / 1000), deaths: this.deaths, gem: this.gem, coins: this.coinCount, bonus: this.bonusGot, bonusTotal: this.bonusObjs.length };
    const old = loadProgress()[CURRENT_LEVEL.id], prevBest = old && old.best !== undefined ? old.best : null;   // The previous best, read before saving.
    SFX.win(); log('goal', stats); saveProgress(CURRENT_LEVEL.id, stats); document.body.classList.remove('lowhp');
    showEnd(Object.assign({ ms: this.finalMs, prevBest: prevBest, coinTotal: LEVEL.coins.length }, stats), function () { window.__skipIntroOnce = true; this.scene.restart(); }.bind(this));
  }

  finish() {
    if (this.done) return;
    if (LEVEL.story.cat) { this.startOutro(); return; }
    this.done = true; this.finalMs = this.time.now - this.startTime;
    this.player.body.setVelocity(0, 0); this.player.body.setAllowGravity(false);
    this.time.delayedCall(420, this.openEndScreen, [], this);
  }
}

bindTouch(); bindMute();
let GAME = null;
function startGame() {
  if (GAME) return;
  GAME = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: W, height: H, backgroundColor: '#0b1d2a',
    physics: { default: 'arcade', arcade: { gravity: { y: GRAVITY }, debug: false } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: Level
  });
}
function setPaused(p) {   // Pauses the level while the settings are open.
  if (!GAME || !GAME.scene.scenes[0]) return;
  const sc = GAME.scene.scenes[0].scene;
  if (p && !sc.isPaused()) sc.pause(); else if (!p && sc.isPaused()) sc.resume();
}
function bindMenu() {
  const $ = function (id) { return document.getElementById(id); };
  const title = $('title'), levels = $('levels'), panel = $('panel'), mus = $('vol-music'), sfx = $('vol-sfx'), mt = $('mute-opt'), ht = $('hit-opt'), tmr = $('timer-opt');
  mus.value = Math.round(SFX.musicVol() * 100); sfx.value = Math.round(SFX.sfxVol() * 100); mt.checked = SFX.isMuted();
  ht.checked = SHOW_HIT; ht.addEventListener('change', function () { setHit(ht.checked); });
  tmr.checked = SHOW_TIMER; tmr.addEventListener('change', function () { setTimerOpt(tmr.checked); });
  mus.addEventListener('input', function () { SFX.unlock(); SFX.setMusicVol(mus.value / 100); });
  sfx.addEventListener('input', function () { SFX.unlock(); SFX.setSfxVol(sfx.value / 100); });
  mt.addEventListener('change', function () { if (mt.checked !== SFX.isMuted()) SFX.toggle(); });
  const prevToggle = SFX.onToggle; SFX.onToggle = function () { if (prevToggle) prevToggle(); mt.checked = SFX.isMuted(); };

  const bubs = $('bubs');
  for (let n = 0; n < 18; n++) {
    const b = document.createElement('i'), sz = 4 + Math.random() * 12;
    b.style.cssText = 'left:' + (Math.random() * 100) + '%;width:' + sz + 'px;height:' + sz + 'px;animation-duration:' + (9 + Math.random() * 12) + 's;animation-delay:-' + (Math.random() * 20) + 's';
    bubs.appendChild(b);
  }

  let screen = 'title', panelOpen = false, controlsOpen = false, lastCard = 0;
  const sel = { title: 0, levels: 0, panel: 0, controls: 0 };
  const visible = function (el) { return el.offsetParent !== null || el.getClientRects().length > 0; };
  const lists = {
    title: function () { return [$('play'), $('title-ctl'), $('title-cfg')]; },
    controls: function () { return [$('ctl-close')]; },
    levels: function () { return Array.prototype.slice.call(document.querySelectorAll('#cards .card')).concat([$('lv-back')]); },
    panel: function () { return [mus, sfx, mt, ht, tmr, $('panel-ctl'), $('panel-menu'), $('panel-close')].filter(visible); }
  };
  const cur = function () { return controlsOpen ? 'controls' : panelOpen ? 'panel' : screen; };
  function paintSel() {
    Array.prototype.forEach.call(document.querySelectorAll('.msel'), function (e) { e.classList.remove('msel'); });
    const k = cur(); if (k === 'game') return;
    const el = lists[k]()[sel[k]]; if (!el) return;
    (el.tagName === 'INPUT' ? el.closest('label') || el : el).classList.add('msel');
  }
  function nav(dx, dy) {
    const k = cur(); if (k === 'game') return;
    const l = lists[k](); let i = sel[k];
    if (k === 'panel') {
      const el = l[i];
      if (dy) i = Phaser.Math.Clamp(i + dy, 0, l.length - 1);
      else if (dx && el.type === 'range') { el.value = Math.max(0, Math.min(100, Number(el.value) + dx * 10)); el.dispatchEvent(new Event('input')); }
      else if (dx && el.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('change')); }
    } else if (k === 'levels') {
      const n = l.length;
      if (dx) i = Phaser.Math.Clamp(i + dx, 0, n - 1);
      else if (dy > 0) i = n - 1;
      else if (dy < 0 && i === n - 1) i = lastCard;
      if (i < n - 1) lastCard = i;
    } else i = Phaser.Math.Clamp(i + (dy || dx), 0, l.length - 1);
    if (i !== sel[k]) SFX.ui();
    sel[k] = i; paintSel();
  }
  function ok() {
    const k = cur(); if (k === 'game') return;
    const el = lists[k]()[sel[k]]; if (!el) return;
    if (el.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('change')); }
    else if (el.type !== 'range') el.click();
  }
  function setScreen(sc) {
    screen = sc;
    title.style.display = sc === 'title' ? 'flex' : 'none'; levels.style.display = sc === 'levels' ? 'flex' : 'none';
    document.body.classList.toggle('ingame', sc === 'game');
    if (sc === 'levels') renderCards();
    paintSel();
  }
  function openPanel(o) {
    panelOpen = o; panel.style.display = o ? 'flex' : 'none';
    $('panel-menu').style.display = screen === 'game' ? '' : 'none';
    setPaused(o); if (o) { sel.panel = 0; SFX.ui(); }
    paintSel();
  }
  // Controls reference card, opened from the title menu or the settings panel.
  function openControls(o) { controlsOpen = o; $('ctl').style.display = o ? 'flex' : 'none'; if (o) { sel.controls = 0; SFX.ui(); } paintSel(); }
  function back() { if (controlsOpen) openControls(false); else if (panelOpen) openPanel(false); else if (screen === 'levels') { SFX.ui(); setScreen('title'); } }
  function exitToMenu() {
    if (panelOpen) { panelOpen = false; panel.style.display = 'none'; setPaused(false); }
    ENDUI.open = false; $('end').style.display = 'none';
    if (GAME) { GAME.destroy(true); GAME = null; }
    document.body.classList.remove('dead', 'lowhp'); $('toast').classList.remove('show'); $('lvltitle').classList.remove('show');
    const sk = $('cutskip'); if (sk) sk.style.display = 'none';
    SFX.ambience(false, 0); setScreen('levels');
  }

  function renderCards() {
    const wrap = $('cards'), prog = loadProgress(); wrap.innerHTML = '';
    LEVELS.forEach(function (lv, i) {
      const p = prog[lv.id], el = document.createElement('button');
      const open = levelUnlocked(lv, prog);
      el.className = 'card' + (open ? '' : ' locked'); el.dataset.id = lv.id;
      const meta = !lv.ready ? '\uD83D\uDD12 Coming soon' : !open ? '\uD83D\uDD12 Clear ' + levelById(lv.req).name + ' to unlock' : p ? '\u2713 ' + fmtTime(p.best) + ' \u00B7 ' + p.deaths + ' fails' + (p.gem ? ' \u00B7 \u25C6' : '') : 'Not played yet';
      el.innerHTML = '<span class="num">' + (i === 0 ? 'T' : i) + '</span><h3>' + lv.name + '</h3><p>' + lv.desc + '</p><span class="meta">' + meta + '</span>';
      el.addEventListener('click', function () { startLevel(lv.id); });
      el.addEventListener('mouseenter', function () { sel.levels = i; lastCard = i; paintSel(); });
      PADUI.badge(el, 'confirm'); wrap.appendChild(el);
    });
    PADUI.paint();
  }
  function startLevel(id) {
    const lv = LEVELS.filter(function (l) { return l.id === id; })[0]; if (!lv) return;
    if (!levelUnlocked(lv)) {
      SFX.blocked(); const el = document.querySelector('.card[data-id="' + id + '"]');
      if (el) { el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny'); }
      return;
    }
    window.__skipIntroOnce = false;
    CURRENT_LEVEL = lv; applyLevel(lv.id); setScreen('game'); SFX.unlock(); SFX.ui(); startGame();
  }

  window.__playLevel = function (id) { exitToMenu(); startLevel(id); };
  $('cfg').addEventListener('click', function (e) { openPanel(!panelOpen); e.currentTarget.blur(); });
  $('panel-close').addEventListener('click', function () { openPanel(false); });
  $('panel-menu').addEventListener('click', exitToMenu);
  $('end-menu').addEventListener('click', exitToMenu);
  $('title-cfg').addEventListener('click', function () { openPanel(true); });
  $('title-ctl').addEventListener('click', function () { openControls(true); });
  $('panel-ctl').addEventListener('click', function () { openControls(true); });
  $('ctl-close').addEventListener('click', function () { openControls(false); });
  $('play').addEventListener('click', function () { SFX.unlock(); SFX.ui(); setScreen('levels'); });
  $('lv-back').addEventListener('click', back);
  [$('play'), $('title-ctl'), $('title-cfg')].forEach(function (el, i) { el.addEventListener('mouseenter', function () { sel.title = i; paintSel(); }); });
  [mus, sfx, mt, ht, tmr, $('panel-ctl'), $('panel-menu'), $('panel-close')].forEach(function (el) { el.addEventListener('mouseenter', function () { const l = lists.panel(), i = l.indexOf(el); if (i >= 0) { sel.panel = i; paintSel(); } }); });

  window.addEventListener('keydown', function (e) {
    const k = e.key;
    if (k === 'Escape') {
      if (controlsOpen) openControls(false); else if (panelOpen) openPanel(false); else if (screen === 'levels') back(); else if (screen === 'game') openPanel(true);
      e.preventDefault(); return;
    }
    if (screen === 'game' && !panelOpen) return;
    const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (dirs[k]) { e.preventDefault(); nav(dirs[k][0], dirs[k][1]); return; }
    if (k === 'Enter' || k === ' ') { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); SFX.unlock(); ok(); return; }
    if (screen === 'title' && !panelOpen && k.length === 1) { SFX.unlock(); SFX.ui(); setScreen('levels'); }
  });

  PADUI.hooks = { nav: nav, ok: ok, back: back, openPanel: openPanel, exit: exitToMenu, state: function () { return { screen: screen, panel: panelOpen }; } };
  PADUI.badge($('cfg'), 'menu'); PADUI.badge($('mute'), 'view'); PADUI.badge($('play'), 'confirm'); PADUI.badge($('title-cfg'), 'pull');
  PADUI.badge($('lv-back'), 'back'); PADUI.badge($('panel-close'), 'back'); PADUI.badge($('again'), 'confirm'); PADUI.badge($('end-menu'), 'menu');
  PADUI.paint(); PADUI.start(); setScreen('title');
}
bindMenu();
