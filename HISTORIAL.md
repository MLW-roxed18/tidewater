# Change log

Notes about what we added to the game, grouped by version. These are not instructions, just so we remember.

| Version | What it is |
|---|---|
| **v1.0** | The base game: Tutorial level, water, player, enemies, menus, data logging (Activities 01 to 03). |
| **v2.0** | Activity 05: Levels 2 and 3, new puzzles, underwater dash, chasing shark, cat story, end screen, cinematics. |
| **v3.0** | RA-05: improvements based on the playtest observations, longer levels, a playable Tutorial, itch.io release. |

---

# v1.0: Base game (Activities 01 to 03)

## Basics
- The level has 3 sections of 18 columns. It is made with Phaser 3 and needs no build step.
- Each plug opens or closes its own drain. The pipes always pour water, but they only raise the level if every plug in their stretch is in.
- The walls are 36 px taller than the high water, so the water never goes over them. With high water you can climb a wall by floating next to it.
- The plug on the right side of the pit in section 2 starts already in, so the player does not have to jump the pit. You can change this with the letter `p` in `level.js`.

## Water (`water.js`)
- The water has no fixed level. Each 20 px column has its own height, and the water flows from high to low.
- Tune it with `QIN` (pipes), `QOUT` (drains), `G` (wave speed) and `DAMP` (friction).
- An open drain can't be plugged while a lot of water is running over it (`CLOSE_MAX_H`).
- After pulling a plug you have to wait a moment (`PLUG_LOCK`).

## Player
- Jump: `JUMP_V` went from -353 to -385 so there is more room to jump over the crab. It was not raised more because the player still has to fit under the ceiling spikes.
- Health has 2 halves (`HP_MAX`). The crab takes half and everything else kills. After a hit there are 1.5 s without damage (`HURT_MS`).
- The player only swims if the water is at 35% or more (`SWIM_ENTER`) and stops swimming below 25% (`SWIM_EXIT`).
- If the player stands still in the water, they stand upright instead of swimming.
- The damage boxes follow the drawing. You can see them with the H key.

## Enemies
- Crab: walks on the ground, gets scared when the water reaches it, and raises its claws when you get close.
- Pelican: flies high. With high water it warns you and then dives.
- Shark: coded but turned off in v1.0 (`SHARK_ON = false`).
- When you die, the enemies go back to their start position.

## Cues and sound
- The ceiling spikes blink when the water is high, and a tick sounds when you get close.
- Sound and music are made with WebAudio, with no files. You can turn them down or off in Settings (M key).
- Touching a flag refills health and shows a flash.

## Style
- Dark drainage tunnel background, with a light around the player.
- The decoration has no collision: arches, grates, old pipes, algae, drips and cobwebs.

## Menus
- Title screen and level select. Settings with music, effects, mute, hitboxes and timer.
- Works with keyboard, mouse and gamepad (Xbox or PlayStation).

## URL options (Activity 01 experiment)
- `?cues=inconsistent`: the hazards change color and shape. Without it, they are all red.
- `?warn=off`: no warning on the ceiling spikes.
- `?look=color`: original colors, without the dark style.
- `?sound=off`: no sound.
- `?debug=hitboxes`: shows the hitboxes.

## Data logging
Events are saved in the browser (`localStorage['tidewater_events']`, the last 500) and sent to Supabase. Events: `session_start`, `plug_pull`, `death`, `hurt`, `gem`, `goal` and `rating`. Every event stores `GAME_VERSION`, so results can be compared before and after a change.

## Activity 03 changes
- The level is a text map in `level.js`. The physics constants are together at the top of `game.js`.
- The text was removed from the level: the "E" on the plugs (now a glowing ring), the checkpoint message and the level title.
- Optional timer in Settings.
- Vercel Speed Insights in `index.html`. It only loads when hosted (not on localhost), and an ad blocker may block it without affecting the game. An inline favicon avoids a `/favicon.ico` 404.

---

# v2.0: Levels 2 and 3 (Activity 05)

## Traps in Level 2 (optional `trap` row in `level.js`)
- **Falling gate (`r`/`R`):** stepping on the plate makes the gate shake and drop after 0.85 s (`GATE_RATTLE`). The floor under it blinks red. It kills if it lands on the player, stays down 2.2 s, rises, and does not arm again until the player is 3 tiles away.
- **Water surge (`s`/`S`):** stepping on the blue plate starts a charge ring above the vent. After 1.2 s (`SURGE_CHARGE`) the vent floods the zone for 1.6 s (`SURGE_DUR`, `SURGE_Q`). The player has to keep moving to get out before the water floats them into the ceiling spikes.
- New events: `trap_trigger`, `surge_erupt`. New death causes: `gate`, `surge_spikes`.

## Underwater dash and chasing shark (Level 3)
- Level 3 uses `chase: true` and `dash: true`.
- **Dash:** only while swimming. 0.2 s at 560 px/s (`DASH_V`, `DASH_T`), then 2.2 s recharge (`DASH_CD`). An icon under the health bar fills while it recharges. Keys: X, Z, K, L, C and Shift. Gamepad: RB, RT, LB, LT. Touch: a new button. The dash and 0.12 s after it cannot be bitten.
- **Shark:** appears after the player swims in its flooded zone and follows. When close it warns (white ring on the surface, red eye, beeps) and lunges. A bite takes 1 hp, so two bites kill. It sinks and leaves when the water drops under 40%.
- New events: `dash`, `shark_appear`, `shark_dodge`.

## Cat story
- Set per level with an optional `story` row: `prints`, `cat` (and later `intro`, `endCinema`). Everything is drawing only.
- Wet paw prints only fall on solid floor, one every two columns. The cat watches the player, blinks and meows when the player gets close. Event `cat_seen`.

## End screen
- Four cards: time (with "First clear", "New best!" or the previous best), failed attempts ("Clean run" at 0), gem (and how many were found in all levels) and coins. The numbers count up (not with reduced motion).
- The last level title is "The cat is safe!" with a total of best times, failed attempts and gems once every level is cleared.
- The fairness rating (1 to 5) did not change.

## Blocks A, B and C (v2.1)
- **Block A, design:** Level 2 redesigned in three sections (falling gate + floating crate + timed plug; flooded start + water-level gate + gem; plug sequence + crab + surge). Level 3 redesigned with a dash onboarding stretch, a timed plug + gate + gem, and a linked-plug + crate + 2-den shark arena. Shark chase tuned (`CHASE_V`, `CHASE_FAST`, `TELE_T`, `CHASE_REST`).
- **Block B, new puzzles:** floating crate `K` (rises with the water, acts as a platform); water-level gate `D` (opens as the water rises); linked plugs (`links`); timed plugs (`timedPlugs`, radial countdown); plug sequence (`seqPlugs`, plug in order 1, 2, 3).
- **Block C, animations:** animated cat escape intro, level title banner, plate depression, coin and gem pickup bursts, animated flags, distinct death animations per hazard, ripple on respawn, animated dash prompt and the cat reunion ending.

## Fixes after the first three playtests (v2.1 to v2.3c)
- **Crates:** they can be pushed by walking into them (`pushCrate`, `PUSH_V = 70`). With high water they float and cross pits like a raft. They go back to their place on respawn. The player can hop onto a crate and standing on one no longer counts as swimming.
- `fmtTime(ms)` of the end screen was renamed `fmtClock`, because it replaced `fmtTime(s)` of the level select and the best times looked wrong.
- **Layout (v2.2):** level select scrolls on short screens, the controls hint is bigger with a dark pill, and a message asks phones in portrait to rotate.
- **Pelican (v2.3):** it now sees a swimmer in its zone from `BIRD_SIGHT = 380` px, follows, warns for 0.8 s (it locks its position so it can be dodged) and dives. It never leaves its zone and flies back to its patrol range without teleporting.
- **Shark (v2.3):** it is clamped to its zone, only appears in a zone with a den, only bites when the player is in its zone, and gives up after 2.5 s if the player leaves. Any contact between its body and the swimmer's damage box hurts (unless dashing), with the 1.5 s protection after a hit.
- **Walls:** a safety net pushes the player back out of a wall after a dash or frame drops. The intended climb with high water is not affected.
- "Next level" button now has the same style as the other end buttons. Decoration that looked like holes (fish bones, shells, nets, dark ellipses) was removed. The shark rises from the bottom and sinks with a splash when it loses the player, and cannot hurt while deep.

## Polish (v2.4)
- The falling gate has smooth bars (no red spikes). Ceiling spikes of Level 2, section 3, moved one column to be above the surge plate and vent.
- A spiked sea mine chained to the floor (`drawMine`) was drawn and kept for later.
- Swimming next to a floating crate and jumping puts the player on top of it (`crate_hop`).
- One fixed water bar at the right edge shows the level of the nearest plug (appears within 4 tiles). No text.
- The controls hint at the bottom is hidden (`SHOW_KEYS_HINT = false`).
- **Pelican and water gate (v2.4e):** each water gate cuts the pelican's patrol into segments, so it does not cross the gate or see the player on the other side.
- **Plug sequence (v2.4f):** after dying, the sequence is reset together with the plugs. Completing the sequence no longer locks the plugs (one can be opened to lower the water). The goal triggers 14 px before the gate edge.
- **Visibility (v2.4h):** the lamp around the player shows further and the vignette is lighter (0.55 to 0.4). The pelican's blue outline was removed.

## Level 2 longer (v2.5)
- Level 2 goes from 3 to 5 sections. The two new ones are crate parkour: crate + 2-tile pillar, pit, mine and a low pillar (section 1); crab near the flag, crate + pillar, a coin island, a mine and another pit (section 4). The original sections kept their rows.
- New in `level.js`: row `plat` (stone pillars of 1 to 4 tiles) and `M` in row `obj` (sea mine, does not explode, only hurts: `mine_spikes`). Crates no longer pass through pillars (`platRects`).
- Internal fix: three loops iterated sections instead of zones (`NZ = 3`) and would have failed with more than three sections.

---

# v3.0: Improvements after observations (RA-05)

## Level 3 grows from 3 to 11 sections
- **Bonus gems (`g` in row `air`):** a green gem on top of the pillar in the same column. Not needed to win. The end screen shows `bonus n/m`; event `gem` with `bonus: true`.
- **Parkour sections (2, 3, 4, 5, 6):** crate + staircase of pillars with a bonus gem, mines, pits, crabs and coin pits. Measures: the crate is 32 px and the jump 62 px, so crate + jump reaches a 2-tile pillar (80 px); a 3-tile pillar (120 px) is reached from the 2-tile one.
- **Pillars cannot be skipped by swimming (v3.0c, v3.0d):** next to a pillar the water no longer lifts the player, and pillars cut the water like walls. Parkour sections before the pillars stay dry.
- **Long pillars hold the water (v3.0e):** `plat` accepts 1 to 4. A 4-tile pillar (160 px) is above the high water (120 px) and works as a dam, with a 2-3-4 staircase and a crate for the first step. Used in Level 2 section 1 and 4 and Level 3 section 6.
- **Dry-zone coins (v3.0f):** new letter `m` for a coin at jump height, for zones without water. Unreachable high coins were fixed with crate + pillar. Crates tilt, shake and puff dust when pushed.
- **Crab away from the flag (v3.0g):** Level 2 section 4 was shifted one tile so the crab does not kill the player right at the respawn.
- **Coins easier to grab (v3.0h):** the pickup uses the player's body enlarged by a few pixels instead of the center point (all levels).

## Shark zone and finale
- **Slower, fairer shark (v3.0i):** slower chase (`CHASE_V` 148 to 100), longer warning (`TELE_T` 0.55 to 0.8), longer rest between bites, a charge circle above it that fills while it recharges (white, orange, red), and dens drawn as holes it comes out of and returns to.
- **Hiding (v3.0j):** standing on a crate (or out of the water) does not count as swimming, so the shark cannot see or bite. A hint is written in the world: "Stand on a crate to hide from the shark".
- **Longer shark zone (v3.0j, v3.0n):** four sections (8 to 11). The tube of a zone with dens pours twice as much water. The shark appears sooner (`SHARK_FIRST_CD` 1.5 s, `SHARK_RETURN_CD` 2.5 s).
- **Tower (v3.0l):** a 4-tile stone tower closes the water at the end of the shark zone. The player climbs it by swimming against it, like the walls (`this.climbs`). The shark cannot go past it (`sharkMaxX`).
- **Respawn fix (v3.0m):** a zone whose plugs are all behind the checkpoint flag is not reset, so dying in the last section no longer leaves it dry.
- **New shark look (v3.0n, v3.0p):** `drawShark`, a dark animated silhouette like the other enemies (tail wave, fins, jaw that opens on warning and snaps on the bite, red eye). Movement and timings did not change.
- **Damage box fix (v3.0o):** when swimming upright the damage box goes from the head to the feet of the drawing (`TREAD_DMG_PAD`, `TREAD_DMG_W`).
- **One idea per section (v3.0q):** section 8 hide, section 9 pits and crates, section 10 dash arena (middle crate removed so the lunge must be dodged with the dash), section 11 crates and tower. No new plugs in the shark zone on purpose, because respawn would drain it again.

## Cinematics
- **Intro (v3.0b):** a full-screen cinematic of about 13 s before the Tutorial: rainy street, the cat runs into the storm drain, the player chases it. Letterbox bars, subtitles, sounds. Skip with Space, E, button A or the Skip button (`startIntro`, `updateCinema`, `endCinema`).
- **Ending (v3.0k):** a full-screen cinematic of about 13.6 s built the same way: dawn, the cat waits under the lamp and jumps into the player's arms (`startOutroCinema`, `updateOutroCinema`). It starts when the player touches the door of Level 3 (`story.endCinema: true`).

## Playable Tutorial and level order (v3.0r)
- **Level order:** Tutorial, Level 1, Level 2, Level 3. Each unlocks the next (`req` in `LEVELS`). The old Tutorial map is now `level1`, without the opening cutscene. The cards show T, 1, 2, 3.
- **New Tutorial, 4 short sections with one idea each:** (1) move, jump, crate + pillar, floor spikes, plug and wall; (2) plug, water-level gate and gem pit; (3) dash and a practice shark; (4) drain the water to pass the ceiling spikes, then the door. It keeps the paw prints and the opening cinematic.
- **Signs:** `signs: [{ s, c, text }]` in `level.js`. A short panel fades in near its column, one at a time. `{move}`, `{jump}`, `{pull}` and `{dash}` change with keyboard or gamepad.
- **Practice mode (`practice: true`):** failed attempts are not counted (the counter is hidden) and the shark cannot hurt. Finishing it saves progress and unlocks Level 1. Gem and time totals on the end screen skip the Tutorial.
- **Checked:** the four maps build; in a headless browser each plug raises its zone, the shark stayed harmless for 25 s, and draining and reaching the door finishes the Tutorial and unlocks Level 1.

## Release (v3.0)
- `GAME_VERSION` is `v3.0`, so events logged from now on can be compared with the ones from v2.0.
- README updated with the four levels, the controls and the version.
- Packaged for itch.io (HTML5, `index.html` at the root).
