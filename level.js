'use strict';
// nota: mapas de los niveles, editas las filas, guardas y recargas la pagina sin tocar game.js
// son 3 secciones de 18 columnas y la barra | solo separa secciones
// cada nivel necesita exactamente 2 paredes (W), 3 tubos (T, uno por zona), 1 gema (G) y 1 meta (X)
// techo: v = picos del techo, T = tubo
// aire: o = moneda arriba con agua alta, c = moneda en el piso
// enemigos: C = cangrejo, B = pelicano y el largo del tramo es su rango de patrulla
// trampas (fila trap, opcional): r = placa de la reja, R = reja que cae (se empareja con la placa mas cercana de su seccion),
// s = placa de la oleada, S = boca de la oleada (se empareja con la placa s mas cercana de su seccion)
// historia del gato (opcional): story: { poster: [seccion, col], prints: [[seccion, col_ini, col_fin], ...], cat: true }
//   poster = cartel de se busca, prints = huellas mojadas (solo salen sobre piso #, una cada 2 col), cat = el gato esperando junto a la meta
// opciones del nivel: shark: true enciende al tiburon, chase: true hace que persiga (acecha, avisa y embiste), dash: true activa el dash bajo el agua
// suelo: # = piso, ^ = fosa de picos, G = pilar de la gema dentro de una fosa, W = pared,
// P = tapon, p = tapon ya puesto, F = bandera de checkpoint, X = meta

// nota: velocidad de los enemigos en px por segundo
const ENEMY_SPEED = { crab: 55, pelican: 75 };

const LEVEL_DEFS = {
  tutorial: {
    story: { poster: [0, 3], prints: [[2, 2, 18]] },
    startHigh: [false, false, true],   // nota: zonas separadas por las paredes, true empieza con agua alta
    shark: false,
    map: {
      // seccion 1          seccion 2          seccion 3
      //        123456789012345678 123456789012345678 123456789012345678
      ceil:   '.T..........T.....|..................|....vvv..T....vvv.',
      air:    '...oooo...........|...ooooo..........|....ccc.oooo......',
      enemy:  '.........CCCCC....|.............BBBB.|..................',
      ground: 'F#P##W############|FP#^^G^^#p#W######|FP#####P^^^^P####X'
    }
  },
  // nota: nivel 2 tipo Limbo, despues de la pared 1 hay una reja que cae (placa en la col 10, reja en la 14)
  // y un tunel corto de picos con una oleada de agua que se carga (placa en la col 16, boca en la 17, picos 17-18)
  // el cangrejo se quito de este nivel para que el jugador solo lea las trampas, vuelve en el nivel 3
  level2: {
    story: { prints: [[0, 2, 18], [1, 2, 18], [2, 2, 18]] },
    startHigh: [false, false, true],
    shark: false,
    map: {
      //        123456789012345678 123456789012345678 123456789012345678
      ceil:   '.T..............vv|........T.........|....vvv..T....vvv.',
      air:    '..oooo.......c..c.|...ooooo..........|....ccc.oooo......',
      enemy:  '..................|.............BBBB.|..................',
      trap:   '.........r...R.sS.|..................|..................',
      ground: 'F#P#W#############|FP#^^G^^#p#W######|FP#####P^^^^P####X'
    }
  },
  // nota: nivel 3, la zona final empieza con agua alta, el tiburon persigue y el jugador puede hacer dash bajo el agua
  level3: {
    story: { prints: [[2, 2, 18]], cat: true },
    startHigh: [false, false, true],
    shark: true, chase: true, dash: true,
    map: {
      //        123456789012345678 123456789012345678 123456789012345678
      ceil:   'T.......T.........|..................|........T.....vvv.',
      air:    '...........oooo...|..................|..............ccc.',
      enemy:  '........CCC.......|.......BBBBB......|..................',
      ground: 'F#P#W##P###^^G^###|F###W#############|F###^^^^####P####X'
    }
  }
};

// nota: lee un mapa y arma las listas que usa game.js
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
              coins: [], enemies: [], flags: [], goal: null, gem: null, gates: [], surges: [], story: { poster: null, prints: [], cat: false } };

  // nota: busca tramos seguidos del mismo simbolo dentro de una seccion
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
    }
  }
  // nota: trampas, cada reja o boca busca la placa mas cercana de su misma seccion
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
  // nota: historia del gato, las huellas solo caen sobre piso (#) y una de cada dos columnas
  const st = def.story;
  if (st) {
    if (st.poster) L.story.poster = { s: st.poster[0], c: st.poster[1] };
    (st.prints || []).forEach(function (r) {
      for (let c = r[1]; c <= r[2]; c += 2) if (rows.ground.charAt(r[0] * COLS + c - 1) === '#') L.story.prints.push({ s: r[0], c: c });
    });
    L.story.cat = !!st.cat;
  }
  if (!L.goal) throw new Error('level.js: falta la meta (X) en la fila ground');
  if (!L.gem) throw new Error('level.js: falta la gema (G) en la fila ground');
  if (L.walls.length !== 2) throw new Error('level.js: cada nivel necesita exactamente 2 paredes (W) y tiene ' + L.walls.length);
  if (L.pipes.length !== 3) throw new Error('level.js: cada nivel necesita exactamente 3 tubos (T) y tiene ' + L.pipes.length);
  L.startHigh = def.startHigh; L.shark = !!def.shark; L.chase = !!def.chase; L.dash = !!def.dash;
  return L;
}

// nota: nivel activo, game.js lo cambia con applyLevel()
let LEVEL = buildLevel(LEVEL_DEFS.tutorial);
let START_HIGH = LEVEL.startHigh;
function selectLevel(id) {
  if (!LEVEL_DEFS[id]) throw new Error('level.js: no existe el nivel ' + id);
  LEVEL = buildLevel(LEVEL_DEFS[id]); START_HIGH = LEVEL.startHigh;
  return LEVEL;
}
