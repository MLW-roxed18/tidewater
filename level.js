'use strict';
// Level maps. Edit the rows, save and reload the page; game.js does not need to change.
//
// Layout: sections are 18 columns wide (level 2 has 5 sections) and a '|' only separates sections.
// Every level needs exactly 2 walls (W), 3 pipes (T, one per zone), 1 gem (G) and 1 goal (X).
//
// Row symbols
//   floor:   # = floor, ^ = spike pit, G = gem pillar inside a pit, W = wall,
//            P = plug, p = plug already plugged in, F = checkpoint flag, X = goal
//   ceiling: v = ceiling spikes, T = pipe
//   air:     o = coin up high (reached with high water), m = coin at jump height (for dry zones),
//            c = coin on the floor, g = bonus gem (see below)
//   enemies: C = crab, B = pelican (the length of the run is its patrol range)
//
// Optional rows
//   trap: r = plate of the falling gate, R = falling gate (paired with the nearest r plate in its section),
//         s = plate of the water surge, S = surge vent (paired with the nearest s plate in its section)
//   obj:  K = floating crate (rises with the water), D = water-level gate (opens with high water),
//         M = spiked sea mine on the floor (does not explode, it only hurts: jump over it)
//   plat: 1 to 4 = stone pillar of that height in tiles. A 1-tile pillar can be jumped, a 2-tile pillar needs a K crate,
//         and a 4-tile pillar is a dam that holds the high water and is climbed by a 2-3-4 staircase.
//   air (g): bonus gem, placed on top of the pillar in the same column. It is not needed to win.
//
// Optional level settings
//   story: { intro: true, prints: [[section, colStart, colEnd], ...], cat: true, endCinema: true }
//          intro = opening animation where the cat escapes through the grate, prints = wet paw prints,
//          cat = the cat waiting next to the goal, endCinema = touching the goal starts the full-screen final cinematic
//          (the cat is then not drawn in the level)
//   shark: true turns the shark on, chase: true makes it chase (stalk, warn and lunge), dash: true enables the underwater dash
//   practice: true = Tutorial mode (deaths are not counted and the shark is harmless). signs: [{ s, c, text }] = short signs shown when the player is close.
//             {move} {jump} {pull} {dash} in a sign change with keyboard or gamepad.
//   extra puzzles: links: [[s1, c1, s2, c2], ...], timedPlugs: [{ s, c, dur }, ...], seqPlugs: [[s, c], ...], sharkDens: [[s, c], ...]

// Enemy speed in px per second.
const ENEMY_SPEED = { crab: 55, pelican: 75 };

const LEVEL_DEFS = {
  // Tutorial: playable practice zones, one idea each, with signs. Deaths do not count and the shark is harmless here.
  //   1. Move, jump, crate and pillar, floor spikes, plug and wall   2. Plug, water-level gate and gem pit
  //   3. Dash and a harmless shark   4. Drain the water to pass the ceiling spikes
  tutorial: {
    practice: true,
    story: { intro: true, prints: [[0, 2, 17], [1, 2, 17], [2, 2, 17], [3, 2, 17]] },
    startHigh: [false, false, true],
    shark: true, chase: true, dash: true,
    sharkDens: [[2, 9]],
    signs: [
      { s: 0, c: 2,  text: "Follow the cat's paw prints.\nMove: {move}   Jump: {jump}" },
      { s: 0, c: 5,  text: "Walk into a crate to push it.\nJump on the crate, then on the pillar." },
      { s: 0, c: 10, text: "Floor spikes hurt.\nJump over them." },
      { s: 0, c: 14, text: "Stand next to the plug and press {pull}.\nPlugged in, the water rises." },
      { s: 0, c: 16, text: "Float up with the high water\nto climb the wall." },
      { s: 1, c: 3,  text: "Plug this one in too.\nThe gate opens when the water is high." },
      { s: 1, c: 10, text: "At high water you swim over the spikes.\nThe gem sits in the pit." },
      { s: 2, c: 2,  text: "Underwater, dash with {dash}.\nIt makes you safe for a moment." },
      { s: 2, c: 9,  text: "A practice shark lives here.\nIt cannot hurt you in the Tutorial." },
      { s: 3, c: 2,  text: "Ceiling spikes hurt at high water.\nPull the plug ({pull}) to drain it." },
      { s: 3, c: 15, text: "The door is just ahead.\nYou can fail here: nothing is counted." }
    ],
    map: {
      // section 1         section 2          section 3          section 4
      //        123456789012345678 123456789012345678 123456789012345678 123456789012345678
      ceil: '.............T....|.T................|.T................|........vvvv......',
      air: '.cc......mm...oo..|.o.m.oooo.o..oo...|..ooo.oo...oooo...|...ooo.........cc.',
      enemy: '..................|..................|..................|..................',
      obj: '...K..............|...........D......|..................|..................',
      plat: '......2...........|..................|..................|..................',
      ground: 'F########^^##P##W#|FP##^^G^^######W##|F##########^######|FP##############X#'
    }
  },
  // Level 1 (the old Tutorial): the cat escapes in the Tutorial intro, so this one has no opening cutscene.
  level1: {
    story: { prints: [[0, 6, 18], [1, 2, 18], [2, 2, 18]] },
    startHigh: [false, false, true],   // Zones separated by the walls. true means the zone starts with high water.
    shark: false,
    map: {
      // section 1         section 2          section 3
      //        123456789012345678 123456789012345678 123456789012345678
      ceil:   '.T..........T.....|..................|....vvv..T....vvv.',
      air:    '...oooo...........|...ooooo..........|....ccc.oooo......',
      enemy:  '.........CCCCC....|.............BBBB.|..................',
      ground: 'F#P##W############|FP#^^G^^#p#W######|FP#####P^^^^P####X'
    }
  },
  // Level 2 redesign: each section is unique (floating crate + gate + timed plug, water-level gate + gem, plug sequence + surge).
  level2: {
    story: { prints: [[0, 2, 18], [1, 2, 18], [2, 2, 18], [3, 2, 18], [4, 2, 18]] },
    startHigh: [false, true, false],
    shark: false,
    timedPlugs: [{ s: 1, c: 3, dur: 13 }],
    seqPlugs: [[4, 3], [4, 9], [4, 14]],
    // Level 2 is longer: sections 1 and 4 are crate parkour (to climb the pillars) with mines, and section 4 also has a crab.
    map: {
      //        123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678
      ceil:   '..................|.T................|.T................|..................|.......T..vv......',
      air:    '..........cc......|.......oooo.......|....ooooo.........|...........c.c....|.............ooo..',
      enemy:  '..................|..................|.........BBBB.....|...CC.............|....CCCC..........',
      trap:   '..................|....r...R.........|..................|..................|..........sS......',
      obj:    '.....K.....M.K....|.........K........|...........D......|.....K......M.....|..................',
      plat:   '......22......234.|..................|..................|......234.........|..................',
      ground: 'F#######^^########|F#P#######^^^###W#|Fp##^^G^^######W##|F########^^###^^##|F#P#####P####P^^#X'
    }
  },
  // Level 3: dash in zone 1, crate parkour and pillars with bonus gems (sections 2 and 3), a timed plug + gem, and the shark and cat finale.
  // Sections: 1 dash, 2-3 new parkour, 4 timed plug, 5 shark (the second half adds 3 more sections before the shark finale).
  level3: {
    story: { prints: [[0, 3, 17], [1, 2, 12], [2, 2, 18], [3, 2, 18], [4, 2, 18], [5, 2, 18], [6, 2, 16], [7, 2, 17], [8, 2, 17], [9, 2, 16], [10, 2, 16]], cat: true, endCinema: true },
    startHigh: [true, false, false],
    shark: true, chase: true, dash: true,
    timedPlugs: [{ s: 6, c: 3, dur: 12 }],
    links: [[6, 15, 7, 3]],
    sharkDens: [[7, 10], [8, 3], [8, 17], [9, 16], [10, 3], [10, 10]],   // Columns are 1-based, in the middle of a flat stretch of floor.
    map: {
      //        123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678
      ceil:   'T.................|..................|..................|..................|..................|..................|.T................|........T.........|..................|..................|..................',
      air:    '....ooo...ooo.....|........g.cc......|..cc...........g..|.....oo.....oo..c.|.......goo......c.|..m.m.m.....oo....|...........ooo....|.....ooo..ooo.....|.......ooo..ooo...|.....ooo...ooo....|...ooo.....ooo....',
      enemy:  '......BBBB........|..................|..................|........CC........|..................|........CC........|............CCC...|..................|..................|..................|..................',
      obj:    '..........K.......|....K.............|....M.......K.....|...K......K.......|..K...........M...|..........K...K...|..........D.......|.........K.....D..|....K...K.....K...|...K.........K....|....K..K...K......',
      plat:   '..................|.......23.........|.......1......222.|....2......2......|......23..........|...........2...234|..................|..................|..................|..................|...............4..',
      ground: 'F###^^^#####^^p#W#|F###########^^####|F#######^^^#######|F####^^#####^^####|F#######^^########|F#^#^#^#####^^####|F#P##^^G^^####p#W#|F#P##^^^###^^^####|F#####^^###^^^####|F####^^^###^^#####|F####^^#####^^###X'
    }
  }
};

// Reads a map and builds the lists that game.js uses.
function buildLevel(def) {
  const LEVEL_MAP = def.map;
  const rows = {};
  Object.keys(LEVEL_MAP).forEach(function (k) { rows[k] = LEVEL_MAP[k].replace(/[|\s]/g, ''); });
  const SECTIONS = LEVEL_MAP.ground.split('|').length;
  const COLS = rows.ground.length / SECTIONS;
  Object.keys(rows).forEach(function (k) {
    if (rows[k].length !== COLS * SECTIONS) throw new Error('level.js: la fila "' + k + '" mide ' + rows[k].length + ' y deberia medir ' + COLS * SECTIONS);
  });

  const L = { sections: SECTIONS, secCols: COLS, pits: [], walls: [], plugs: [], plugsClosed: [], ceil: [], pipes: [],
              coins: [], bonusGems: [], enemies: [], flags: [], goal: null, gem: null, gates: [], surges: [], crates: [], wgates: [], plats: [], mines: [],
              links: def.links || [], timedPlugs: def.timedPlugs || [], seqPlugs: def.seqPlugs || [],
              sharkDens: (def.sharkDens || []).map(function (d) { return { s: d[0], c: d[1] }; }),
              story: { intro: false, poster: null, prints: [], cat: false } };

  // Finds consecutive runs of the same symbol inside a section.
  function runs(row, s, chars, fn) {
    let a = null;
    for (let c = 1; c <= COLS + 1; c++) {
      const ch = c <= COLS ? row.charAt(s * COLS + c - 1) : '';
      const inside = c <= COLS && chars.indexOf(ch) >= 0;
      if (inside && a === null) a = c;
      if (!inside && a !== null) { fn(a, c - 1, row.charAt(s * COLS + a - 1)); a = null; }
    }
  }

  for (let s = 0; s < SECTIONS; s++) {
    runs(rows.ground, s, '^G', function (a, b) { L.pits.push({ s: s, a: a, b: b }); });
    runs(rows.ceil, s, 'v', function (a, b) { L.ceil.push({ s: s, a: a, b: b }); });
    runs(rows.enemy, s, 'C', function (a, b) { L.enemies.push({ t: 'crab', s: s, a: a, b: b, v: ENEMY_SPEED.crab }); });
    runs(rows.enemy, s, 'B', function (a, b) { L.enemies.push({ t: 'pelican', s: s, a: a, b: b, v: ENEMY_SPEED.pelican }); });
    for (let c = 1; c <= COLS; c++) {
      const i = s * COLS + c - 1, g = rows.ground.charAt(i), a = rows.air.charAt(i), t = rows.ceil.charAt(i);
      if (g === 'W') L.walls.push({ s: s, c: c });
      if (g === 'P' || g === 'p') { L.plugs.push({ s: s, c: c }); if (g === 'p') L.plugsClosed.push({ s: s, c: c }); }
      if (g === 'F') L.flags.push({ s: s, c: c });
      if (g === 'X') L.goal = { s: s, c: c };
      if (g === 'G') L.gem = { s: s, c: c };
      if (t === 'T') L.pipes.push({ s: s, c: c });
      if (a === 'o') L.coins.push({ s: s, c: c, low: false });
      if (a === 'c') L.coins.push({ s: s, c: c, low: true });
      if (a === 'm') L.coins.push({ s: s, c: c, low: false, mid: true });
      if (a === 'g') { const ph = rows.plat ? rows.plat.charAt(i) : '.'; L.bonusGems.push({ s: s, c: c, h: (ph >= '1' && ph <= '4') ? +ph : 0 }); }
    }
  }
  // Traps: each gate or vent looks for the nearest plate in its own section.
  if (rows.trap) {
    for (let s = 0; s < SECTIONS; s++) {
      const found = { r: [], R: [], s: [], S: [] };
      for (let c = 1; c <= COLS; c++) { const ch = rows.trap.charAt(s * COLS + c - 1); if (found[ch]) found[ch].push(c); }
      const pair = function (targets, plates, name, out) {
        targets.forEach(function (c) {
          if (!plates.length) throw new Error('level.js: ' + name + ' en la seccion ' + (s + 1) + ' columna ' + c + ' no tiene placa');
          const pc = plates.reduce(function (a, b) { return Math.abs(b - c) < Math.abs(a - c) ? b : a; });
          out.push({ s: s, c: c, pc: pc });
        });
      };
      pair(found.R, found.r, 'la reja (R)', L.gates);
      pair(found.S, found.s, 'la boca (S)', L.surges);
    }
  }
  // Optional objects (K = floating crate, D = water-level gate).
  if (rows.obj) {
    for (let s = 0; s < SECTIONS; s++) {
      for (let c = 1; c <= COLS; c++) {
        const ch = rows.obj.charAt(s * COLS + c - 1);
        if (ch === 'K') L.crates.push({ s: s, c: c });
        if (ch === 'D') L.wgates.push({ s: s, c: c });
        if (ch === 'M') L.mines.push({ s: s, c: c });
      }
    }
  }
  // Stone pillars (plat row). The number is the height in tiles.
  if (rows.plat) {
    for (let s = 0; s < SECTIONS; s++) {
      for (let c = 1; c <= COLS; c++) {
        const ch = rows.plat.charAt(s * COLS + c - 1);
        if (ch >= '1' && ch <= '4') L.plats.push({ s: s, c: c, h: +ch });
      }
    }
  }
  // Cat story: paw prints only fall on floor (#), one every two columns.
  const st = def.story;
  if (st) {
    L.story.intro = !!st.intro;
    if (st.poster) L.story.poster = { s: st.poster[0], c: st.poster[1] };
    (st.prints || []).forEach(function (r) {
      for (let c = r[1]; c <= r[2]; c += 2) if (rows.ground.charAt(r[0] * COLS + c - 1) === '#') L.story.prints.push({ s: r[0], c: c });
    });
    L.story.cat = !!st.cat;
    L.story.endCinema = !!st.endCinema;
  }
  if (!L.goal) throw new Error('level.js: falta la meta (X) en la fila ground');
  if (!L.gem) throw new Error('level.js: falta la gema (G) en la fila ground');
  if (L.walls.length !== 2) throw new Error('level.js: cada nivel necesita exactamente 2 paredes (W) y tiene ' + L.walls.length);
  if (L.pipes.length !== 3) throw new Error('level.js: cada nivel necesita exactamente 3 tubos (T) y tiene ' + L.pipes.length);
  L.signs = def.signs || []; L.practice = !!def.practice;
  L.startHigh = def.startHigh; L.shark = !!def.shark; L.chase = !!def.chase; L.dash = !!def.dash;
  return L;
}

// Active level. game.js changes it with applyLevel().
let LEVEL = buildLevel(LEVEL_DEFS.tutorial);
let START_HIGH = LEVEL.startHigh;
function selectLevel(id) {
  if (!LEVEL_DEFS[id]) throw new Error('level.js: no existe el nivel ' + id);
  LEVEL = buildLevel(LEVEL_DEFS[id]); START_HIGH = LEVEL.startHigh;
  return LEVEL;
}
