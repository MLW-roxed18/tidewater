# Change log

Notes about what we added to the game. These are not instructions, just so we remember.

## Basics
- The level has 3 sections of 18 columns. It is made with Phaser 3 and needs no build step.
- Each plug opens or closes its own drain. The pipes always pour water, but they only raise the level if every plug in their stretch is in.
- The walls are 36 px taller than the high water, so the water never goes over them. With high water you can climb a wall by floating next to it.
- The plug on the right side of the pit in section 2 starts already in, so the player does not have to jump the pit. You can change this with the letter `p` in `level.js`.

## Water (water.js)
- The water no longer has a fixed level. Each 20 px column has its own height, and the water flows from high to low.
- You can tune it with `QIN` (pipes), `QOUT` (drains), `G` (wave speed) and `DAMP` (friction).
- An open drain can't be plugged while a lot of water is running over it (`CLOSE_MAX_H`).
- After pulling a plug you have to wait a moment (`PLUG_LOCK`).

## Player
- Jump: `JUMP_V` went from -353 to -385 so there is more room to jump over the crab. We did not raise it more because the player still has to fit under the ceiling spikes.
- Health has 2 halves (`HP_MAX`). The crab takes half and everything else kills. After a hit there are 1.5 s without damage (`HURT_MS`).
- The player only swims if the water is at 35% or more (`SWIM_ENTER`) and stops swimming below 25% (`SWIM_EXIT`).
- If the player stands still in the water, they stand upright instead of swimming.
- The damage boxes follow the drawing. You can see them with the H key.

## Enemies
- Crab: walks on the ground, gets scared when the water reaches it, and raises its claws when you get close.
- Pelican: flies high. With high water it warns you and then dives.
- Shark: it is coded but turned off (`SHARK_ON = false`).
- When you die, the enemies go back to their start position.

## Cues and sound
- The ceiling spikes blink when the water is high, and a tick sounds when you get close.
- Sound and music are made with WebAudio, with no files. You can turn them down or off in Settings (M key).
- Touching a flag refills health and shows a flash.

## Style
- Dark drainage tunnel background, with a light around the player.
- The decoration has no collision: arches, grates, old pipes, algae, drips and cobwebs.

## Menus
- Title screen and level select. Right now only the Tutorial is available.
- Settings with music, effects, mute, hitboxes and timer.
- Works with keyboard, mouse and gamepad (Xbox or PlayStation).

## URL options (for the Activity 01 experiment)
- `?cues=inconsistent`: the hazards change color and shape. Without it, they are all red.
- `?warn=off`: no warning on the ceiling spikes.
- `?look=color`: original colors, without the dark style.
- `?sound=off`: no sound.
- `?debug=hitboxes`: shows the hitboxes.

## Data logging
The events are saved only in the browser, in `localStorage['tidewater_events']` (the last 500). Nothing is sent to any server.

Events: `session_start`, `plug_pull`, `death`, `hurt`, `gem`, `goal` and `rating`.

## Changes for Activity 03
- The level is now a text map in `level.js`.
- The physics constants are together at the top of `game.js`.
- We removed the text from the level: the "E" on the plugs (now it is a glowing ring), the checkpoint message and the level title.
- We added the optional timer in Settings.
- We added Vercel Speed Insights in `index.html`. It only loads when the game is hosted (not on localhost), and an ad blocker may block it without affecting the game. We also added an inline favicon so there is no `/favicon.ico` 404.

## Changes for Activity 05 (v2)
- Level 2 now has two Limbo-style traps, added with an optional `trap` row in `level.js` (`r`/`R` gate, `s`/`S` surge). Tutorial and Level 3 do not use it.
- Falling gate: stepping on the plate (col 10) makes the gate (col 14) shake and drop after 0.85 s (`GATE_RATTLE`). The floor under it blinks red during the warning. It kills if it lands on the player, stays down 2.2 s as a wall, rises, and does not arm again until the player is 3 tiles away.
- Water surge: stepping on the blue plate (col 16) starts a charge ring above the vent (col 17). After 1.2 s (`SURGE_CHARGE`) the vent floods the zone for 1.6 s (`SURGE_DUR`, `SURGE_Q`), and the ceiling spikes above it blink during the charge. The player has to keep moving to get out of the tunnel before the water floats them into the spikes.
- The crab was removed from Level 2. The first wall moved to column 5 so the player lands before the gate plate.
- New events: `trap_trigger` (`kind`: gate or surge), `surge_erupt`. New death causes: `gate` and `surge_spikes`.

## Changes for Activity 05, step 6 (v2)
- Level 3 now has `chase: true` and `dash: true` in `level.js`. Tutorial and Level 2 do not change.
- Underwater dash: only while swimming. It pushes the player 0.2 s at 560 px/s (`DASH_V`, `DASH_T`) and then recharges for 2.2 s (`DASH_CD`). The icon under the health bar fills while it recharges, flashes when it is ready and is dim when the player is not in the water.
- Keys: X, Z, K, L, C and Shift all work (`DASH_KEYS`). Shift alone did not work for the player because many keyboards drop Shift when arrows and jump are held together. Gamepad: RB, RT, LB, LT. Touch: a new button.
- Chasing shark: it appears 1.2 s after the player swims in the flooded zone and follows at 165 px/s (up to 225 when far). When it gets within 190 px it warns for 0.45 s (white ring on the surface, red eye, two beeps) and then lunges for 0.32 s. A bite takes 1 hp, so two bites kill. It sinks and leaves when the water drops under 40%.
- The dash and the 0.12 s after it cannot be bitten, and a dodged lunge cannot hurt anymore.
- New events: `dash`, `shark_appear`, `shark_dodge`. The death/hurt cause is `shark`.

## Changes for Activity 05, step 7 (v2)
- The cat story is set per level with an optional `story` row in `level.js`: `poster`, `prints` and `cat`. Everything is drawing only, it does not change how the levels play.
- Tutorial: a "missing cat" poster on the wall near the start and wet paw prints in the last section. Level 2: paw prints in all three sections. Level 3: paw prints in the last section and the cat sitting next to the goal flag.
- The paw prints only fall on solid floor, one every two columns. The cat watches the player, blinks, and meows when the player gets close and when the level ends. It stands and swishes its tail at the goal.
- New event: `cat_seen` (the player got within about 4 tiles of the cat).

## Changes for Activity 05, step 8 (v2)
- The end screen now shows four cards: time (m:ss.d, with "First clear", "New best!" or the previous best), failed attempts ("Clean run" at 0), the gem of the level (with how many of the 3 gems were found in all levels) and coins (found/total). The numbers count up when the screen opens. With reduced motion on, there is no animation.
- The best time used for the comparison is read before the new result is saved (`prevBest`).
- On the last level the title is "The cat is safe!" and there is a line with the total of best times, failed attempts and gems of all levels, once all three levels are cleared.
- The fairness rating (1 to 5) and the buttons did not change. The saved progress and the `goal` event did not change either.

## Changes for Blocks A, B, and C (v2.1)
- **Block A (Design & Level Fixes):**
  - Redesigned **Level 2** (`level.js`) with three distinct sections: Section 1 (falling gate + floating crate + timed plug), Section 2 (flooded start + water-level gate + gem), Section 3 (plug sequence 1-2-3 + crab + water surge).
  - Redesigned **Level 3** (`level.js`) with a dedicated Dash onboarding stretch in Section 1, a timed plug + water-level gate + gem in Section 2, and a linked-plug + floating crate + 2-den shark arena in Section 3 (removing the unfair ceiling spikes near the final plug and goal).
  - Tuned shark chase parameters (`CHASE_V = 148`, `CHASE_FAST = 205`, `TELE_T = 0.55`, `CHASE_REST = 1.15`), added directional lunge wake indicator, and restored `#keys` control hints in `index.html`.
- **Block B (New Puzzles):**
  - **Floating crate (`K`)**: rises with the water surface and acts as a moving platform.
  - **Water-level gate (`D`)**: opens via a visible counterweight float as the zone's water level rises.
  - **Linked plugs (`links`)**: toggling one plug flips its paired plug across zones with an animated conduit pulse.
  - **Timed plugs (`timedPlugs`)**: show a radial countdown ring and automatically pop open when time runs out.
  - **Plug sequence (`seqPlugs`)**: numbered pips require plugging in order `1 -> 2 -> 3` or reset on mistake.
- **Block C (Animations):**
  - Replaced the static wall poster with a skippable **animated cat escape intro** (`intro: true`) at the start of Tutorial and enlarged wet paw prints.
  - Enabled the **level title banner** (`#lvltitle`) on entering each level.
  - Added smooth plate depression, coin/gem pop-and-burst pickups, animated checkpoint flags, and an opening goal exit arch.
  - Added distinct death animations per hazard cause (`gate`, `shark`, spikes) and an expanding ripple on respawn, an animated underwater **Dash** tutorial prompt (`C5`), and a **cat reunion ending** (`C6`) at the end of Level 3.

## Fixes after the first playtest (v2.1)
- The crate can now be pushed by walking into it (`pushCrate`, `PUSH_V = 70`). With low water it stops at the edge of a pit. With high water it floats and can cross a pit like a raft. If the water drops while it is over a pit, it slides back to the nearest edge. It goes back to its place when the player respawns, and it cannot pass walls or closed water gates. New event: `crate_push`.
- `fmtTime(ms)` of the end screen was renamed `fmtClock`. Before, it replaced the `fmtTime(s)` of the level select and the best times looked wrong there.

## Layout fixes (v2.2)
- Level select no longer gets cut off on short screens (phone in landscape): the screen scrolls if needed, and below 430 px of height the title, cards and Back button are smaller so everything fits.
- The controls hint at the bottom is bigger, brighter and has a dark pill behind it, so it can be read over the level.
- On a phone held upright (portrait, under 700 px wide) a message asks to rotate to landscape, because the game is tiny in portrait.

## Fixes after playtest 2 (v2.3)
- **Pelican did not see the player (Level 3):** it used to dive at random inside its 4-tile patrol range, so it ignored a player swimming past. Now, if the player swims in the same zone with high water, the pelican sees them from `BIRD_SIGHT = 380` px, follows them, warns (0.8 s, it keeps tracking for the first 0.4 s and then locks its position so it can be dodged) and dives. It never leaves its zone, and after the chase it flies back to its patrol range without teleporting (`patrolSoft`). Without a player in sight it keeps the old random dives.
- **Shark crossed walls:** `S.x` followed the player with no limit. Now the shark is clamped to its zone (`ZB` minus half a wall and its body length), it only appears in a zone that has a den, it can only warn and bite when the player is in its zone, and it gives up (fades) after 2.5 s if the player leaves the zone.
- **Player crossed walls:** a safety net runs at the start of each frame: if the body ends up inside a wall without climbing (dash or frame drops), it is pushed back out to the side it came from and the dash is cancelled. The intended climb over a wall with high water is not affected.
- **Shark went through the player without hurting (v2.3b):** the shark only did damage during its 0.3 s bite, so before and after it (warning and chase) it overlapped the swimmer with no effect. Now any contact between the shark body and the swimmer's damage box (the box that follows the drawing) hurts, unless the player is dashing (dodge). The 1.5 s invulnerability after a hit still applies, so it cannot chain-bite. Between bites the shark stops 55 px from the player instead of sitting on top of them.

## Fixes after playtest 3 (v2.3c)
- **"Next level" button:** it had no CSS and showed as a plain white button. It now has the same style as "Play again" and "Level select" (`index.html`).
- **Decoration removed:** the fish-bone pile, the shells and the nets on the floor were removed, and so were the black ellipses drawn on the floor for the shark dens (they looked like strange holes). The shark still comes from the same places, now rising from the bottom of the water.
- **Shark hides instead of vanishing:** it now rises from the bottom when it appears and, when it loses the player (the player leaves the water or its zone for 1.2 s, or the water drops), it dives to the bottom with a small splash and then hides. It cannot hurt while it is deep (`dep >= 0.3`).
- **Crates can be jumped:** standing on a crate no longer counts as swimming (before, a floating crate kept the player in swim mode and the jump was disabled), and the crate no longer pushes when the player is above its top edge, so the player can hop onto it or over it.


## Reja lisa y mina guardada (v2.4)
- La reja que cae ya no lleva pinchos rojos, queda con barrotes lisos (sigue aplastando igual).
- Los picos del techo de la seccion 3 del nivel 2 se movieron una columna a la izquierda, ahora quedan sobre la placa y la boca de la oleada.
- Se diseno una mina con pinchos encadenada al piso (`drawMine`, `MINE_R`, `MINE_CHAIN`). Esta apagada (`MINE_UNDER_GATE = false`) y guardada para usarla en otro lugar.
- **Salto desde el agua hacia la caja (v2.4b):** nadando junto a una caja flotante, saltar te sube encima de ella (`crateHopUntil`, evento `crate_hop`). Antes en el agua el salto estaba bloqueado y la caja solo se empujaba.
- **Barra del agua unica (v2.4c):** se quitaron las barras que tenia cada tapon en el escenario. Ahora hay una sola barra fija en pantalla (borde derecho) con el nivel del agua del tapon mas cercano. Aparece al acercarte (menos de 4 casillas) y se desvanece al alejarte. Sin texto.
- **Controles ocultos (v2.4d):** se quito la linea de controles de abajo (`SHOW_KEYS_HINT = false` en `game.js`, ponlo en true para recuperarla).

## Pelicano y compuerta de agua (v2.4e)
- **Pelicano cruzaba la compuerta del nivel 2 y seguia viendo al jugador:** la compuerta de agua (`D`) esta dentro del tramo de patrulla del pelicano (zona 2) y solo las paredes (`W`) lo limitaban. Ahora cada compuerta de agua corta la zona en segmentos (`BIRD_CUTS`, `birdSegIdx`, `BIRD_GATE_GAP`): el pelicano no cruza la compuerta, y si el jugador esta al otro lado (otro segmento) lo pierde de vista y vuelve a sus picadas al azar. Si el tramo queda muy corto, la patrulla se alarga hacia el lado libre.

## Final del nivel 2: tapones en secuencia (v2.4f)
- **Al morir tras completar la secuencia quedaba bloqueado:** `seqDone` seguia en true aunque `respawn` reabria los tapones, y `seqLocked` negaba todo tirón. Ahora `respawn` reinicia la secuencia si sus tapones se reiniciaron.
- **Ya no se bloquean los tapones al completar la secuencia:** se puede abrir uno para bajar el agua (la secuencia se anula y hay que volver a tapar desde ese numero), asi no te quedas flotando sin poder bajar.
- **Meta:** se termina al llegar 14 px antes del borde de la reja (`goalX - 14`), porque flotando sobre agua alta la puerta queda abajo.

## Pelicano y zona mas visibles (v2.4h)
- Se quito el contorno azul del pelicano (v2.4g), se veia feo: vuelve a su dibujo oscuro de siempre.
- En su lugar se aclaro la zona: la linterna (`lamp`) deja ver mas lejos (borde 0.34/0.6 -> 0.2/0.4, centro claro hasta 0.45) y la viñeta baja de 0.55 a 0.4. Si se ve poco o demasiado, ajusta esos numeros en `create`.

## Nivel 2 mas largo: parkour con cajas y minas (v2.5)
- El nivel 2 pasa de 3 a **5 secciones**. Se agregaron dos secciones nuevas de parkour y las 3 originales quedaron identicas (se comprobo comparando las filas):
  1. **Seccion 1 (nueva, zona 1):** caja `K` junto a un pilar de 2 casillas. Se sube a la caja y de ahi al pilar, se salta la fosa, se salta una mina y hay un pilar bajo al final.
  2. **Seccion 4 (nueva, zona 3, antes de la secuencia de tapones):** un cangrejo cerca de la bandera, caja + pilar de 2 para saltar la fosa, una isla con monedas y una mina, y otra fosa.
  3. Las secciones originales pasan a ser la 2, 3 y 5. Se movieron los indices: `timedPlugs` a la seccion 1 (0-based) y `seqPlugs` a la 4.
- **Nuevo en `level.js`:** fila `plat` (pilares de piedra de 1 a 3 casillas: `1` se salta, `2` necesita subirse a una caja) y `M` en la fila `obj` (mina marina de pinchos en el piso).
- **Minas (`game.js`):** se uso la mina guardada (`drawMine`). No explota, solo pincha (muerte `mine_spikes`). Ahora `drawMine` acepta base y largo de cadena, y las del piso usan una cadena corta (`MINE_FLOOR_CHAIN`) con caja de dano de 28 px (`MINE_HIT`) para que se pueda saltar con margen.
- **Cajas:** ya no atraviesan los pilares (`platRects` en `pushCrate`), asi la caja queda pegada al pilar y sirve de escalon.
- **Arreglo interno:** 3 bucles recorrian `NSEC` (secciones) cuando eran por zona (`NZ = 3`): tintes de zona y tubos. Con mas de 3 secciones habrian fallado, ahora usan `NZ`.
- Pendiente: los cangrejos solo patrullan (no persiguen) y el pelicano solo pica con agua alta, asi que "huir" es esquivarlos o saltarlos. Si se quiere persecucion hay que programarla.

## Nivel 3 mas largo, mitad 1: parkour con cajas y gemas extra (v3.0a)
- **Gemas extra (`g` en la fila `air`):** nueva letra para poner una gema bonus (verde, con balanceo) encima del pilar de su misma columna de la fila `plat`. No hace falta para ganar. Se cuentan en `bonusGot` y la pantalla final las muestra junto a la gema (`bonus n/m`). Cada una manda el evento `gem` con `bonus: true`.
- **Nivel 3 pasa de 3 a 5 secciones** (la mitad 2 lo llevara a 8). Las 3 originales quedaron identicas, solo cambiaron de indice (el tapon con tiempo ahora esta en la seccion 3, el enlace de tapones y las cuevas del tiburon en la 4, base 0). Orden: 1 dash, **2 y 3 nuevas**, 4 tapon con tiempo + gema, 5 tiburon y gato.
  1. **Seccion 2 (nueva):** caja `K` + escalera de pilares de 2 y 3 casillas. Se empuja la caja al pilar, se sube a ella, al pilar de 2 y de ahi al de 3, donde esta la **gema extra**. Luego una fosa de 2.
  2. **Seccion 3 (nueva):** mina en el piso, pilar de 1 para saltar una fosa de 3 y una plataforma de 3 pilares de 2 casillas. Hay que empujar la caja para subir y arriba esta la **segunda gema extra**.
- Medidas: la caja mide 32 px y el salto 62 px, asi que caja + salto llega a 94 px y alcanza un pilar de 2 (80 px). El de 3 (120 px) se alcanza saltando desde el de 2 (+40 px).
- Pendiente (mitad 2): 3 secciones mas antes del tiburon y arreglar el comportamiento del tiburon.

## Cinematic intro and Level 3 second half (v3.0b)
- **The intro is now a separate full-screen cinematic** (about 13 s) before the Tutorial, not an animation inside the level. Rainy street with a street lamp: the player and his cat, two eyes light up in a storm drain, the cat runs and squeezes through the grate, the player chases it and the street gives way under him. It has letterbox bars, subtitles, a "Wait!" bubble and sounds. It can be skipped with Space, E, the A button or the Skip button. The cat has a light rim so it can be seen at night. The code is `startIntro`, `updateCinema` and `endCinema` in `game.js`.
- **Level 3 has 8 sections.** Three new ones were added between the old section 3 and the timed plug, all in the same water zone, so the plugs, the tube and the wall do not change:
  4. Crab and two pits of 2 tiles with coins above them.
  5. A crate that is pushed to a pillar of 2 and then a pillar of 3 with an extra gem, then a pit of 2 and a mine.
  6. Single-tile pits to hop, a crab, a step of 1 and a mine.
- The timed plug, the linked plugs, the shark dens and the paw prints moved 3 sections (`timedPlugs` s 6, `links` 6 and 7, `sharkDens` 7).
- `drawCatAt` has an optional body color so the cinematic cat can have a rim.
- The shark was not changed. It still needs a description of what fails.

## Fix: pillars could not be skipped by swimming (v3.0c)
- With water in the zone, a player who walked toward a pillar started to float up beside it, and with high water he swam over it, skipping the crate parkour in levels 2 and 3. Now, next to a pillar the water no longer lifts the player, and a pillar stops anyone who floats less than 48 px above its top (also against the dash). To pass he has to use the crate, as designed. If the water is higher than that (for example a 1-tile pillar under high water) he can still swim over it. The code is the `swimTo` and `pillarBlock` part of `update`.
- **The water now stops at the pillars (v3.0d).** The stone pillars cut the water like the walls do (`makeWater` gets them as solid ranges). The tubes of levels 2 and 3 are to the right of the pillars, so the water fills from the tube up to the last pillar and does not go over it. The parkour sections before the pillars stay dry, so the player no longer floats up beside a pillar by himself. The wall that has to be climbed and the plugs are still reachable (checked by filling each zone from its tube).

## Pilares largos que sostienen el agua (v3.0e)
- **Problema:** donde un pilar de 1 o 2 casillas cortaba el agua alta (3 casillas), el agua quedaba como un muro flotando en el aire por encima del pilar.
- **Pilares de hasta 4 casillas (`level.js`):** la fila `plat` ahora acepta `1` a `4`. Un pilar de 4 (160 px) queda por encima del agua alta (120 px) y la sostiene como un dique.
- **Escalera para subirlo:** cada dique lleva una escalera 2-3-4 y una caja `K` pegada para el primer escalon (caja 32 px + salto 62 px alcanza el 2; de ahi +40 px por escalon).
  1. Nivel 2, seccion 1 (el de la captura): pilares columnas 15, 16, 17 = 2, 3, 4. La caja paso a la columna 14 y la mina a la 12.
  2. Nivel 2, seccion 4: pilares columnas 6, 7, 8 = 2, 3, 4, caja en la columna 5. El cangrejo patrulla ahora las columnas 3 a 4 (antes 3 a 5) para no chocar con la caja.
  3. Nivel 3, seccion 6: pilares columnas 16, 17, 18 = 2, 3, 4, caja en la columna 15 (justo despues de la fosa de 2). Se quito la mina de la columna 17 porque quedaba dentro de la escalera.
- Se comprobo en el navegador que el agua queda contenida detras del pilar de 4 en los tres sitios. La subida se calculo con las medidas (no se probo a mano).

## Monedas altas sin agua y animacion de las cajas (v3.0f)
- **Monedas inalcanzables (nivel 3):** las monedas altas (`o`) solo se recogen nadando con agua alta, y en las secciones secas de parkour no hay agua. Se arreglo en las secciones 4 y 6 (base 1):
  1. **Seccion 4:** dos monedas dobles sobre fosas. Antes de cada fosa hay ahora una caja pegada a un pilar de 2 casillas; se sube a la caja, al pilar y se salta la fosa, y en el salto se recogen las monedas. El cangrejo patrulla 2 casillas (antes 4) para dejar sitio a la segunda caja.
  2. **Seccion 6:** igual para la moneda doble de la ultima fosa (caja + pilar de 2 en las columnas 11 y 12; el cangrejo patrulla 2 casillas en vez de 3). Las 3 monedas sobre fosas de 1 casilla pasan a la nueva letra `m`.
- **Letra `m` (fila `air`):** moneda a la altura de un salto normal (`GY - 80`), para zonas secas. No hace falta agua ni pilar.
- Las 2 monedas de la seccion 5 ya se alcanzaban saltando desde el pilar de 3, no se tocaron.
- **Animacion de las cajas (`game.js`, `updateObjects` y `pushCrate`):** al empujarlas se inclinan hacia donde van (`lean`), tiemblan un poco y dan saltitos, y sueltan polvo cada 110 ms. Al soltarlas vuelven a enderezarse.

## Cangrejo lejos de la bandera (v3.0g)
- Nivel 2, seccion 4: al reaparecer en la bandera el cangrejo quedaba casi encima y podia matar al jugador. La bandera no se puede mover mas atras (siempre es la columna 1 de su seccion), asi que se corrio todo lo demas una casilla a la derecha: cangrejo en las columnas 4 a 5, caja en la 6, pilares 2-3-4 en las columnas 7 a 9, fosa en las 10 y 11. La isla final queda de 3 casillas (mina en la 13, monedas en la 12 y la 14).

## Coins easier to grab (v3.0h)
- **Coin in Level 3 was hard to reach:** the high coins sit 140 px above the floor and the pickup only checked the distance from the player's center (24 px), so the head had to almost touch the coin. Now the pickup uses the player's body enlarged by 6 px on the sides, 14 px above the head and 6 px below the feet, and the coin counts as taken when it is within 12 px of that box. In practice a coin is collected when the head passes about 20 px below it. It applies to all coins in all levels. The coin position did not change.

## Slower shark, charge circle and hole (v3.0i)
- **Slower and later:** `CHASE_V` 148 -> 100, `CHASE_FAST` 205 -> 135, lunge speed 530 -> 480, warning `TELE_T` 0.55 -> 0.8 s, `TELE_RANGE` 195 -> 170, rest between bites `CHASE_REST` 1.15 -> 2.2 s. It also takes longer to come out: 3.5 s of the player swimming in its zone (`SHARK_FIRST_CD`), and 4 s to come back after hiding (`SHARK_RETURN_CD`).
- **Charge circle:** while the shark recharges (before it can attack) a small circle above it fills up (white, then orange, then red). When it is full and red it pulses, and the shark starts its warning as soon as the player is in range.
- **Hole in the floor:** the two dens are drawn again, now as a real hole with a rim. The shark comes out of the hole, and when it loses the player or the water drops it swims to the nearest hole of its zone and dives into it with a splash, instead of sinking where it is.

## Longer shark part and cat after the door (v3.0j)
- **Shark part is now 2 sections (sections 8 and 9, base 1):** the first one (section 8) is the old arena without the door. The new section 9 has 3 crates `K` (cols 5, 8 and 15), 6 high coins and a long flooded stretch with two spike pits. Nothing before them was shortened; the level goes from 8 to 10 sections. The shark dens are now `[[7,10],[8,3],[8,10]]` (base 1, in the middle of a flat floor stretch; before, two of them sat next to spike pits).
- **How to hide:** standing on a crate (or out of the water) does not count as swimming, so the shark cannot see or bite you; after 1.2 s it goes back to its hole. A small hint is written in the world at the start of section 8: "Stand on a crate to hide from the shark". Crates float with the water, so you have to find them and move between them.
- **The door now closes the water:** with a section after the door the door column is solid for the water, so the flooded shark area stays on this side and section 10 stays dry. The shark and the crates cannot pass the door.
- **Cat after the door (section 10):** the cat no longer waits next to the goal. Touching the door starts the cutscene: the door opens, the player drops to the floor and walks through to section 10, and when he reaches the cat it jumps and hearts come out (event `cat_found`). It still ends on the end screen after 2.8 s and can be skipped with space, E or A.
- Not tested in the browser: how long the water takes to fill the two sections (the tube is still only in section 8, col 8) and the walk to the cat should be checked by playing.

## Final cinematic like the tutorial's (v3.0k)
- **The ending is now a full-screen cinematic** (about 13.6 s), built the same way as the tutorial intro: cinema bars, subtitles, speech bubbles, fade in/out, sounds, and the same skip button (space, E or A). It replaces the short in-world walk to the cat that v3.0j had.
- **Story:** the drain at the left of the screen leads back to the same street as the intro. The boy comes out and walks right while the rain stops and the sky turns to dawn (the lamp dims). Under the same lamp the cat is waiting with her back to him. "!" over the boy, "Meow!", she turns, runs to him with little hops and jumps into his arms; hearts come out. Subtitles: "The drain led back to the street." / "And under the old lamp... someone was waiting." / "Found you. Don't ever run off again."
- **Code:** `startOutroCinema` and `updateOutroCinema` in `game.js`. It starts when the player touches the door (only for levels with a section after the door, i.e. Level 3). `skipCutscene` destroys the cinema objects and opens the end screen. Levels without a section after the door keep the old short outro.
- **Section 10 stays in the level** (dry floor after the door) but the player no longer walks through it; the cinematic replaces that walk. The cat is no longer visible in the world.
- **Checked:** the cinematic function was run from 0 to 14 s with stub objects (273 frames, no NaN or undefined, it ends by itself at 13.6 s). Not checked in a browser: how it looks.
- **Shark zone, water:** simulated with `water.js` and the real level data: with the door as a water barrier the zone fills in about 12.6 s (sections 8 and 9 reach high water, section 10 stays at 0.00). Without the door barrier the water would reach the cat section after about 20 s.

## Tower at the end of the water (v3.0l)
- **Problem (screenshot):** the water of the shark zone ended in a vertical cut in the air next to the door, because the door column was used as a water barrier.
- **A tower now closes the water:** section 9 (base 1) has a stone tower of 4 tiles (`plat` row, col 16) at the end of the flooded stretch, like the other dams. The water stops against it, and after the tower there are one dry floor tile and the door. Section 10 was removed (the full-screen cinematic replaces the walk to the cat), so the level has 9 sections again. The door column is no longer a water barrier.
- **How to pass the tower:** swim to it and push against it, and the player climbs it like the walls (the tower top is 40 px above the high water, within `CLIMB_MAX`), walks over the top and drops to the dry side, where the door is. New list `this.climbs` (the 2 walls and the tower) replaces the loop over `WALLS`; the climb pose uses `climb.top`.
- **Crates:** the last crate moved from col 15 to col 12 so it does not block the foot of the tower (a swimmer cannot go under a floating crate). Crates are now at cols 5, 8 and 12.
- **Shark:** it cannot go past the tower (`sharkMaxX`, 60 px before it).
- **Level flag:** `story.endCinema: true` (level 3) makes the door start the full-screen cinematic and hides the cat in the level. This replaces the check "section after the door".
- **Checked:** the water was simulated with `water.js` and the real data: it reaches high level up to the tower in about 12 s and the dry side stays at 0.00. Not checked in a browser: climbing the tower by hand.

## Fix: water of the last section disappeared after dying (v3.0m)
- **Problem (screenshot):** dying in section 9 (base 1) of Level 3 left that section dry. The respawn reset every zone from the checkpoint onwards, which also reopened the plug in section 8 (col 3), behind the checkpoint flag. With that plug open the tube never filled the zone again, and the player could not go back to close it.
- **Fix (`respawn`):** if a zone has plugs only behind the checkpoint flag (already solved) and none ahead of it, the zone is not reset: water and plugs stay as the player left them. In zones with plugs ahead of the flag, only those plugs are reset (the ones behind keep their state). Zones whose plugs are all ahead of the flag behave as before (Tutorial, Level 2 and the other sections of Level 3).
- Not checked in a browser: die in the last section and check that the water stays high.

## More striking shark, earlier appearance and a longer zone (v3.0n)
- **Appears sooner:** `SHARK_FIRST_CD` 3.5 -> 1.5 s (time swimming in its zone before it comes out) and `SHARK_RETURN_CD` 4 -> 2.5 s (time to come back after hiding).
- **New look (`updateChase`):** steel-blue body with a light belly, a bigger dorsal fin with a light edge, two-lobed tail, pectoral fin, gills, white eye with a dark pupil (red when it warns or bites), a faint red aura, and a foam wake behind the fin when it hunts at the surface. When it warns, the body and fins turn dark red. The bite shows teeth above and below. The charge circle moved up so it does not touch the bigger fin. The hitbox grew with the body: 80x36 -> 92x40.
- **Longer shark zone: 4 sections instead of 2 (sections 8 to 11, base 1):** two new sections between the old section 8 and the tower. Section 9: pits at cols 7-8 and 12-14, crates at cols 5, 9 and 15, 6 high coins. Section 10: pits at cols 6-8 and 12-13, crates at cols 4, 10 and 14, 6 high coins. The old last section (now 11) keeps the tower and the door. The level has 11 sections. Dens: `[[7,10],[8,3],[8,17],[9,16],[10,3],[10,10]]`, all on flat floor.
- **More water in the shark zone:** the tube of a zone with shark dens pours twice as much (`WATER.QIN * 2`). Simulated with `water.js` and the real map: the zone reaches high water at section 8 (base 1) after 5.5 s and up to the tower after about 17 s (with normal flow it would be 17 s and 26 s).
- **Checked:** the shark code was run for 40 s with stub objects: it comes out at 1.5 s and goes through chase, warning, bite and hiding (when the player stands on a crate) with no NaN or errors. Not checked in a browser: how the new look and the longer zone feel.

## Fix: damage box when swimming upright did not match the drawing (v3.0o)
- **Problem (screenshot with `?debug=hitboxes`):** when the player treads water upright, the yellow damage box started 6 px above the head and stopped at the knees (it ended at a fixed 22 px under the water line), so the legs and feet were outside the box while 6 px of empty air above the head were inside it.
- **Fix (`damageBox`):** in the upright swimming pose (`m.tread`) the box now goes from the top of the head to the feet of the drawing, with a 2 px margin on each side (`TREAD_DMG_PAD`). The feet position is saved every frame in `this.dmgInfo.feet`, so the box also follows the small bobbing of the swimmer. The width is now 1.05x the body (`TREAD_DMG_W`) instead of 1.3x, which was about 5 px wider than the body on each side. `TREAD_HIT_W` is kept for the physics body (walls and crates), so collisions with the level do not change.
- **Not changed on purpose:** the green box is the physics body, not the damage box. While swimming it only covers from the head to the water line, because that is the part that floats. The walking and jumping poses keep their damage box.
- **Checked:** run in a headless browser with `?debug=hitboxes`. Before: damage box 64 px high, feet 20 px outside. After: 74 px high, from the top of the head to the feet. No errors in the console. The floor spikes are 40 px under the floor line and the new bottom is never lower than the floor line, so they still cannot hurt a swimmer. With ceiling spikes the head touches them 6 px later (about 5% of the water height), so the danger zone is almost the same. Not checked: shark and pelican hits by hand.

## Darker, animated shark with a more striking bite (v3.0p)
- **Problem:** the shark (steel-blue body, light belly, red aura) did not look like the other enemies, which are dark silhouettes, and it was a static drawing.
- **New look (`drawShark`, new function next to `drawBird`):** the shark is now a near-black silhouette (`INK`) with a faint rim light on the back and the fin (`RIM`), like the pelican and the crab. The eye glows white while it swims and turns red when it warns and bites. The old blue/light-belly drawing and the red aura are gone (only a very faint red glow stays under it while it hunts).
- **Animation (like the pelican's wings):** the tail waves with a sine that travels along the body (`wag`), the two lobes of the tail fin follow it, the big dorsal fin sways, and the pectoral fin and the two small fins move. It swims faster and shakes more when it warns and bites.
- **Jaw and bite:**
  - Swimming: mouth almost closed, it "breathes" a little.
  - Warning (`tele`): the shark pulls back and shakes, and the jaw opens little by little while the eye turns red. The red charge arrow and ring are kept.
  - Bite: the jaw snaps wide open at once, with a dark red mouth and two rows of white teeth, the body tilts up as it lunges, and speed lines appear behind it. At the end of the 0.3 s the jaw closes.
- **Nothing else changed:** movement, timings (`CHASE_V`, `TELE_T`, `BITE_T`, ...), the damage box (92x40), the warning ring, the charge circle and the foam wake are the same, so the difficulty does not change.
- **Checked:** the shark was rendered in a headless browser in swimming, warning (early and late) and bite (open and closing) states, facing left and right, with no console errors. Not checked: how it feels while playing.

## More interaction in the shark zone, one idea per section (v3.0q)
- **Section 8 (hide):** unchanged. Crate refuges, the water-level door and the hint "Stand on a crate to hide from the shark".
- **Section 9:** the 2-tile pillar with a bonus gem was removed. A pillar shorter than the high water (3 tiles) cuts the water in the air and leaves the other side dry (screenshot). Section 9 is back to the original.
- **Section 10 (dash arena):** the middle crate (col 10) was removed. The nearest refuges are now the crates at cols 4 and 14, so the middle is open water where the shark's lunge has to be dodged with the dash.
- **Section 11:** unchanged (crates 5, 8, 12 and the tower).
- **On purpose, no new plugs in the shark zone:** `respawn` skips the water reset only when every plug of the zone is behind the checkpoint flag. A new plug after the last flag would drain the zone again every time the player dies there.
- **Checked:** the level builds (11 sections, 3 tubes, 2 walls) and Level 3 was loaded in a headless browser: no game errors; the pillar version was wrong and was removed. Not checked: how the dash arena feels while playing.

## New playable Tutorial; the old Tutorial is now Level 1 (v3.1)
- **Level order:** Tutorial -> Level 1 -> Level 2 -> Level 3, each one unlocks the next (`req` in `LEVELS`). The old Tutorial map is `level1` in `level.js`, without the opening cutscene. The cards show T, 1, 2, 3.
- **New Tutorial (4 short sections, one idea each):** 1) move, jump, crate + pillar, floor spikes, plug and wall; 2) plug, water-level gate and gem pit; 3) dash and a practice shark; 4) drain the water to pass the ceiling spikes, then the door. It keeps the cat paw prints and the opening cutscene.
- **Signs:** `signs: [{ s, c, text }]` in `level.js`. A short panel fades in near its column (only the closest one at a time). `{move}`, `{jump}`, `{pull}` and `{dash}` change with keyboard or gamepad.
- **Practice mode (`practice: true`):** failed attempts are not counted (the counter is hidden) and the shark cannot hurt. Finishing it saves progress and unlocks Level 1. Totals of gems and times on the end screen skip the Tutorial.
- **Checked:** the four maps build; in a headless browser each plug raises its zone, the shark stays harmless for 25 s, draining and the door finish the Tutorial and unlock Level 1. Not checked by hand: how the jumps over the pillar and the wall climb feel.
