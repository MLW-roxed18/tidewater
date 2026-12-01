'use strict';
// nota: mapas de los niveles, editas las filas, guardas y recargas la pagina sin tocar game.js
// las secciones son de 18 columnas (el nivel 2 tiene 5) y la barra | solo separa secciones
// cada nivel necesita exactamente 2 paredes (W), 3 tubos (T, uno por zona), 1 gema (G) y 1 meta (X)
// techo: v = picos del techo, T = tubo
// aire: o = moneda arriba con agua alta, m = moneda a la altura de un salto (para zonas secas), c = moneda en el piso
// enemigos: C = cangrejo, B = pelicano y el largo del tramo es su rango de patrulla
// trampas (fila trap, opcional): r = placa de la reja, R = reja que cae (se empareja con la placa mas cercana de su seccion),
// s = placa de la oleada, S = boca de la oleada (se empareja con la placa s mas cercana de su seccion)
// objetos (fila obj, opcional): K = caja flotante (sube con el agua), D = compuerta de nivel de agua (abre con agua alta),
//   M = mina marina de pinchos en el piso (no explota, solo pincha: hay que saltarla)
// gema extra (fila air): g = gema bonus, se pone encima del pilar (fila plat) de su misma columna; no hace falta para ganar
// pilares (fila plat, opcional): 1 a 4 = bloque de piedra de esa altura en casillas (1 se salta, 2 necesita subirse a una caja K; un pilar de 4 es un dique que sostiene el agua alta y se sube por una escalera 2-3-4)
// historia del gato (opcional): story: { intro: true, prints: [[seccion, col_ini, col_fin], ...], cat: true, endCinema: true }
//   intro = animacion inicial donde el gato se escapa por la reja, prints = huellas mojadas, cat = el gato esperando junto a la meta, endCinema = al tocar la meta empieza la cinematica final de pantalla completa (el gato no se dibuja en el nivel)
// opciones del nivel: shark: true enciende al tiburon, chase: true hace que persiga (acecha, avisa y embiste), dash: true activa el dash bajo el agua
// puzzles extra: links: [[s1, c1, s2, c2], ...], timedPlugs: [{ s, c, dur }, ...], seqPlugs: [[s, c], ...], sharkDens: [[s, c], ...]
// suelo: # = piso, ^ = fosa de picos, G = pilar de la gema dentro de una fosa, W = pared,
// P = tapon, p = tapon ya puesto, F = bandera de checkpoint, X = meta

// nota: velocidad de los enemigos en px por segundo
const ENEMY_SPEED = { crab: 55, pelican: 75 };

const LEVEL_DEFS = {
  tutorial: {
    story: { intro: true, prints: [[0, 6, 18], [1, 2, 18], [2, 2, 18]] },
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
  // nota: nivel 2 redisenado: cada seccion es unica (caja flotante + reja + tapon con tiempo, compuerta por nivel de agua + gema, secuencia de tapones + oleada)
  level2: {
    story: { prints: [[0, 2, 18], [1, 2, 18], [2, 2, 18], [3, 2, 18], [4, 2, 18]] },
    startHigh: [false, true, false],
    shark: false,
    timedPlugs: [{ s: 1, c: 3, dur: 13 }],
    seqPlugs: [[4, 3], [4, 9], [4, 14]],
    // nota: v2.5 el nivel es mas largo: seccion 1 y 4 son de parkour con cajas (para subir a los pilares) y minas, la 4 ademas tiene un cangrejo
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
  // nota: nivel 3 v3.0 mitad 1: dash en zona 1, parkour con cajas y pilares con gemas extra (secciones 2 y 3), tapon con tiempo + gema, y el cierre con tiburon y gato
  // las secciones son: 1 dash, 2 y 3 parkour nuevo, 4 tapon con tiempo, 5 tiburon (la mitad 2 mete 3 secciones mas antes del tiburon)
  level3: {
    story: { prints: [[0, 3, 17], [1, 2, 12], [2, 2, 18], [3, 2, 18], [4, 2, 18], [5, 2, 18], [6, 2, 16], [7, 2, 17], [8, 2, 17], [9, 2, 16], [10, 2, 16]], cat: true, endCinema: true },
    startHigh: [true, false, false],
    shark: true, chase: true, dash: true,
    timedPlugs: [{ s: 6, c: 3, dur: 12 }],
    links: [[6, 15, 7, 3]],
    sharkDens: [[7, 10], [8, 3], [8, 17], [9, 16], [10, 3], [10, 10]],   // nota: columnas base 1, en el centro de un tramo de piso plano
    map: {
      //        123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678 123456789012345678
      ceil:   'T.................|..................|..................|..................|..................|..................|.T................|........T.........|..................|..................|..................',
      air:    '....ooo...ooo.....|........g.cc......|..cc...........g..|.....oo.....oo..c.|.......goo......c.|..m.m.m.....oo....|...........ooo....|.....ooo..ooo.....|.......ooo..ooo...|.....ooo...ooo....|...ooo.....ooo....',
      enemy:  '......BBBB........|..................|..................|........CC........|..................|........CC........|............CCC...|..................|..................|..................|..................',
      obj:    '..........K.......|....K.............|....M.......K.....|...K......K.......|..K...........M...|..........K...K...|..........D.......|.........K.....D..|....K...K.....K...|...K.....K...K....|....K..K...K......',
      plat:   '..................|.......23.........|.......1......222.|....2......2......|......23..........|...........2...234|..................|..................|..................|..................|...............4..',
      ground: 'F###^^^#####^^p#W#|F###########^^####|F#######^^^#######|F####^^#####^^####|F#######^^########|F#^#^#^#####^^####|F#P##^^G^^####p#W#|F#P##^^^###^^^####|F#####^^###^^^####|F####^^^###^^#####|F####^^#####^^###X'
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
              coins: [], bonusGems: [], enemies: [], flags: [], goal: null, gem: null, gates: [], surges: [], crates: [], wgates: [], plats: [], mines: [],
              links: def.links || [], timedPlugs: def.timedPlugs || [], seqPlugs: def.seqPlugs || [],
              sharkDens: (def.sharkDens || []).map(function (d) { return { s: d[0], c: d[1] }; }),
              story: { intro: false, poster: null, prints: [], cat: false } };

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
      if (a === 'm') L.coins.push({ s: s, c: c, low: false, mid: true });
      if (a === 'g') { const ph = rows.plat ? rows.plat.charAt(i) : '.'; L.bonusGems.push({ s: s, c: c, h: (ph >= '1' && ph <= '4') ? +ph : 0 }); }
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
  // nota: objetos opcionales (K = caja flotante, D = compuerta que depende del nivel de agua)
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
  // nota: pilares de piedra (fila plat), el numero es el alto en casillas
  if (rows.plat) {
    for (let s = 0; s < SECTIONS; s++) {
      for (let c = 1; c <= COLS; c++) {
        const ch = rows.plat.charAt(s * COLS + c - 1);
        if (ch >= '1' && ch <= '4') L.plats.push({ s: s, c: c, h: +ch });
      }
    }
  }
  // nota: historia del gato, las huellas solo caen sobre piso (#) y una de cada dos columnas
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
