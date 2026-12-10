# Game code notes

## Layers

Dependencies point down this list; nothing in `core`, `world`, `towers`, `enemies` or `sim` touches the DOM, `window` or `location` at runtime: the verifier runs them in Node.

| Folder | Holds |
|---|---|
| `core/` | `state.ts` (the one state object `S`, `resetState`), `types.ts`, `events.ts` (sim → UI), `storage.ts`, `history.ts` (every finished run, on-device), `dmath.ts` (engine-exact math for the rules), `util.ts` |
| `config/` | `palette.ts` (colours), `tuning.ts` (every gameplay/feel number) |
| `geometry/` | pure polyline helpers |
| `world/` | `road.ts` (growth, positions), `terrain.ts` (lakes, mountains, grass), `buildSpots.ts`, `house.ts` (the house plan, seeded; the gun's spot) |
| `towers/` | registry `index.ts`, one folder per type exporting a `TowerDef`; `stats`, `placement`, `upgrades`, `branches`, `targeting` |
| `enemies/` | registry `index.ts`, one folder per type exporting an `EnemyDef`; `spawn`, `movement`, `lifecycle`, `damage`; diggers' tunnels in `digger/tunnels.ts` |
| `sim/` | `run.ts` (`newRun`, `simStep`), `log.ts` (player actions, logged), `update.ts` (`step`, `tickAlways`), `waves.ts` (break → wave), `progression.ts` (wave reward), `combat.ts`, `effects.ts`, `version.ts` (rules hash) |
| `render/` | `canvas`, `camera`, `draw.ts` (frame order), one file per thing drawn |
| `ui/` | shared UI: `Screen.tsx` (every overlay screen), `Count.tsx` (rolling numbers), `hooks.ts` (`useGameTick`: re-render on `changed`; `useOnline`), `UserMenu.tsx`; game UI logic the React parts call: `hud` (events, drop menus), `popover` (menu layout, per frame), `timeMenu`, `settingsMenu`, `devMenu`, `tray` (tower icons), `view.ts` (pick, drag, edit mode) |
| `game/` | the in-game React UI (browser only): `Stage`, `Hud`, `Popover`, `Tray`, `DevMenu` |
| `routes/` | TanStack Start routes: one per screen, server-rendered |
| `input/` | `pointer` (canvas gestures), `drag` (towers), `modes` (overview ⇄ edit), `keyboard` |
| `online/` | server functions (`api.ts`: sign-in email, runs, ranks, tuning; `session.ts`; `board.ts`), the browser's account store (`client.ts`), `Account.tsx`, `You.tsx` (Stats), `tune.ts` (the live tuning set) |
| `auth/` | Better Auth: `auth.server.ts` (config), `email.server.ts` (Resend), `client.ts` |
| `db/` | `prisma.server.ts`: the one Prisma client |
| `tuning/` | the public tuning page's chart and data (`routes/tuning.tsx`, `/tuning`): how the live tuning moves |
| `server/` | Node only: `replay.ts` (replays a run from seed + log), `worker.ts` (the verifier service over `pg`, runs the tuner), `tuner.ts` (live tuning), `check.ts` (CLI) |
| `audio/` | synthesized sound (Web Audio, no files): `engine.ts` (context, limiter, mute, throttle), `sounds.ts` (one recipe per moment), `index.ts` (event → sound) |
| `app/game.ts` | `newGame`, game over, frame loop, `window.game` dev handle; `app/bridge.ts`: which screen shows (`ui.path`, `ui.leave`) |

## Adding a type

- Tower: new folder `towers/<type>/index.ts` exporting a `TowerDef` (`act` runs when it may fire), add it to `TOWERS` and `TOWER_ORDER`, add the type to `TowerType`. The tray draws each tower's icon with the map's own `drawTower` into a small canvas (`drawInto` in `render/canvas` points `ctx` at it), so new types need no swatch.
- Enemy: new folder `enemies/<type>/index.ts` exporting an `EnemyDef` (`shape`, optional `intro`, hooks like `beforeMove`, `onDeath`), add it to `ENEMIES` and `EnemyType`.

## Coordinates

- World units are road cells; the depot is at (0,0). Cell keys are `key(x, y)` = `"x,y"`.
- `cam` = { x, y, z } (z = pixels per cell). Sizes fixed on screen are divided by `cam.z` (the 16px `CORNER_RADIUS_PX`).

## Simulation

- `S` is reassigned by `resetState()`; import it, never copy it.
- The sim emits `changed`, `banner`, `depotHit`, `gameOver`, plus sound moments (`fire`, `kill`, `impact`, `placed`, `goal`, `dug`, …) in `core/events.ts`; the UI and audio listen. A tower counts as having fired when `act` raised its cooldown, so new tower types get a `fire` event for free (give them a recipe in `audio/sounds.ts` `fireSounds`).
- Deterministic: the game moves only in fixed steps (`simStep`, `STEP` = 1/60 s, counted in `S.tick`); `app/game.ts` runs as many as each frame's time holds (twice as many in fast mode). Nothing the sim reads may come from rendering, frame timing or `Math.random` (cosmetic effects only): the verifier replays the run from `S.seed` and `S.log` and must land on the same road. New road drawing out (`S.drawnLength`) is part of `step`, since it gates the next wave.
- Player actions go through `sim/log.ts` (`place`, `move`, `sell`, `upgrade`, `repair`, `sonic`, `nextWave`): each applies the action with the game's checks and logs `[tick, code, …]` (towers named by their cell, the house by (0, 0)). UI code never calls `placeTower`, `startUpgrade` etc. directly, or the run won't replay. Pause and speed aren't logged: they don't change the steps.
- Rules code uses `core/dmath.ts` (`sin`, `cos`, `atan2`, `hypot`, `ipow`) instead of `Math.sin`, `cos`, `atan2`, `hypot`, `pow` or `**`: those may differ in the last bit between engines (an iPhone run is replayed in Node). `+ - * /`, `Math.sqrt`, `floor`, `round`, `min`, `max`, `abs` are exact everywhere. Drawing code (`drawOver`, `render/`) and cosmetic effects can use Math.*.
- The house gun fires from `gunTop` (world/house.ts: the seeded plan and the floors standing at the current lives), not from where it's drawn.
- The run ends inside the step that takes the last life (`S.phase = 'over'` in `enemies/lifecycle.ts`), then `gameOver` is emitted.
- `app/game.ts` freezes the steps on every route but `/play`, while the pause dialog is open (`ui.leave`), the first-run tutorial asks for something (`tutorialHolds`), a tower is dragged, or paused. An open tower or house menu does not freeze the game. `tickAlways` (effects, `S.clock`) still runs.
- Two clocks: `S.time` stops with the simulation; `S.clock` always runs. Build feedback that must play while paused (tower pop-ins, the range ring after placing) uses `S.clock`; nothing in the rules may.

## Waves and coins

Design goal: fair, never boring, and good decisions visibly pay (see `docs/balance-levers.md`).

- Runs are seeded (`core/rng.ts`): `S.seed` (or `?seed=` in the URL) drives terrain, `S.rng.road` (road growth) and `S.rng.waves` (wave rolls, spawn gaps). Cosmetic randomness stays `Math.random`.
- `S.waveState` is `'break'` or `'wave'`. The starting road is drawn from the start. Only the first break has a countdown (`FIRST_BREAK`, to place the first towers); after that `WAVE_BREAK` is 0, so the next wave starts as soon as the new road has drawn out. Banners queue (`BANNER_GAP` in `ui/hud.ts`) so the cleared banner isn't cut off by the next wave's.
- Waves are rolled ahead: `planWave(n)` → `S.next`, at the wave's own tier (n − 1). Launching a wave appends its enemies to `S.plan` (`PlanEntry`: type, wave, HP factor); `spawnNext` takes from `S.queue` (swarm followers) first, then `S.plan`, and sets `S.spawnTier`/`S.waveHp` from the entry, so a wave sent early still spawns at its own strength.
- The curve is a sawtooth: base size `WAVE_BASE + WAVE_GROWTH·n`; every `RUSH_EVERY`th wave a rush (bigger, mostly one known type), a boss every `BOSS_EVERY`th, and a breather after either (fewer, softer: `S.waveHp`). Newcomers open their wave.
- `S.tier` = waves cleared: it sets `difficulty()` and which types join (`intro.tier`).
- Next wave (`sendWave`: N key or the time menu) works any time: in a break it promises one coin per `EARLY_EVERY` s left (added to `S.premium`); during a wave it stacks, and every wave on the map is paid ×`stackMult(k)` (+`STACK_MULT` per extra wave, at most `STACK_CAP`) when the map is cleared. `sendPremium()` is the extra the next send would add (the badge). Nothing is paid until the map is cleared (lost if you fall). The break timer and dev menu call `startWave`.
- A wave's coins come as its health comes off (`sim/purse.ts`): launching wave n opens a purse of `waveCoins(n)` and the wave's total health (every planned enemy at its tier, plus the followers it brings: `EnemyDef.followers`). Each enemy remembers its wave (`e.wave`, from `S.spawnWave`); `hurt` (and the sonic bomb) credit the health that came off, and the purse pays floor(coins × removed / total), so a 20-coin wave pays its first coin at 5% gone. Health that reaches the house never pays.
- Map cleared → `wavesCleared()` closes the purses (their total is the banner's "earned") and adds `CLEAN_BONUS` per wave if nothing reached the house (`S.leaked`), the stack bonus (`stackBonus`), the break premium, and road growth; one banner.
- Time button (`ui/timeMenu.ts`): a gold pie grows through the break like a clock (`tickClock`, per frame) and, during a wave, shows what is left of the running wave(s) (`enemiesLeft() / S.wavePeak`), shrinking as enemies fall; its centre the wave number (the coming one during a break; dark while paused), a badge the early-send coins; tapping it opens Pause · Play · Fast · Next wave. Fast is `S.speed = 2`: `update()` runs `step` twice per frame. Keys: P/Esc pause, F fast, N next wave.
- Coins are the only currency. Towers: dragged out of the tray, `placeTower` charges `cost`. Upgrades: `upgradeCost` = ceil(tower cost × `UPGRADE_GROWTH`^(level − 1)), `level` counting every branch (Dot 2·4·6·10·17…); the house counts as cost 2. Income is deliberately tight: `waveCoins` = 3 + n/2 (paid as damage lands), `CLEAN_BONUS` 1. Upgrades have no ceiling: every branch can be bought again and again at the climbing price; drawings stop growing at `SHOWN_MAX` (`towers/branches.ts`, `shown()`), and so does the gun's height and barrel the sim fires from. House health (`S.lives`): starts at `LIVES` (100); an enemy reaching it takes its `damage` × `HIT_SCALE` × its health share (`hp / maxHp`: a wounded enemy hits softer; the same share scales what it takes off the wall). The house menu's health upgrade (`healDepot`; towers repair instead, see Tower health) adds `HEALTH_UP` for `healCost()` = `HEAL_COST` + upgrades bought this run, with no ceiling: past 100 it is a stronger house. `S.maxLives` stays the start value, the reference for the floors and the alarm. Every price shows as the same gold badge, grey when you can't afford it.
- `t.spent` counts everything paid for a tower; selling gives back half.

## Live tuning

- Three global knobs (`core/tune.ts`, read from `S.tune`): `coins` × `waveCoins`, `hp` × `baseHp`, `hit` × the lives an enemy takes off the house. One set for everyone; never per player.
- Each set is a `tunes` row (id = version, newest unretired one is live). `online/tune.ts` fetches it at start (`liveTune`) and caches it for offline play; `newGame` passes `currentTune()` to `newRun`. A run keeps `S.tune.id` in its replay (`runs.tune_id`) and the verifier replays it with that row. Runs on a set retired more than 3 days ago are `version`.
- The tuner (`server/tuner.ts`, run hourly by `server/worker.ts`) judges the live set from its verified runs on the current `SIM_VERSION`: at least `MIN_RUNS` runs and `MIN_HOURS` live, then the median wave should sit in `MEDIAN_BAND` (coins/hp move) and the 90th percentile in `TOP_BAND` (hit moves), at most `MAX_STEP` per change. It writes through `advance_tune` (SQL, in `prisma/migrations/…_game_rules`), with a plain-words reason.
- `/tuning` (`routes/tuning.tsx`, server-rendered React + SVG) is the public page: knobs over time, waves per set against the bands, where runs end, the changelog. It reads the `tune_stats()` / `tune_deaths()` SQL functions on the server; no player data.
- Debug a verdict on a tuned run: add the row's set as `"tune": { "id", "coins", "hp", "hit" }` to the run JSON for `pnpm verify-run`.

## Tower and house menu

- Tapping a tower or the house opens its menu; from the overview the same tap also zooms into edit mode. The camera centres the item and its menu together (`focusItem`: the arc and labels' span, `menuSpan`), so both sit mid-screen. Every wave start zooms back out (`overview`, on `waveStart`), unless a tower is being dragged. Zooming out by itself (overview, the road growing, selling) stops at `AUTO_SPAN` cells across the screen's shorter side (`fitTarget` in `render/camera.ts`), in place over the part of the map the camera is on; pinch, the wheel and the cog's Fit map (`overview(true)`) still go out to the whole map. The menu (`ui/popover.ts`): icon buttons on an arc round it, each with a `.lbl`-style label and a price badge. On open the arc's heading is picked from 24 angles (`arcCost`): buttons and labels off the road, other towers and the screen edges, else right, then left; it is kept while open. Each label sits on the outside, the side its button lies to (`.pb.tl` = left). Selling is in the menu (its badge, bottom left, shows the coins back) and zooms back out to the whole map; there is no delete mode.
- On open the menu is laid out hidden and waits for the camera to land (`cameraMoving`; `moveCamera` to where the camera already is doesn't glide, so it comes out at once); then one timeline (`motion.menuIn`): the discs fly out from the item's centre one after another (icons and price badges popping as they go), and once every disc is in place the labels follow quickly. Neighbouring buttons sit `SPACING` apart; arc headings where a label would run into another button or label cost most. A picked house shows its slow zone (and the gun's reach) as range fills. The picked item's range grows out from its centre (`pickGrowth`, `S.clock`) as soon as it is picked, during the camera's travel. With a menu open, tapping another tower or the house closes it and opens that one; tapping anything else just closes it.
- Buttons sit on the arc via `left`/`top`, never `translate`: GSAP owns their transform and would absorb a translate, doubling the offset mid-animation. The arc is placed where the camera is heading (`cameraGoal`), so it doesn't chase the camera while it centres. The camera then centres the box of item, buttons and labels (`menuSpan`) in the free screen between HUD and tray.
- `setParts` rebuilds a button only when its icon, label or badge presence changes; prices update in place, so a coin change mid-entrance doesn't flicker.
- The house shows no lives number; its floors show the damage. Once damaged it pulses red on the ground under it (`drawAlarm` in `render/depot.ts`), one pulse per beat of the sim's `alarm` event (`tickAlarm`: every 1.8 s just dented, every 0.3 s near the end), deeper red with danger; the alarm makes no sound.
- Sonic bomb (house menu, `SONIC_COST`, `sim/sonic.ts`): one shockwave rolls out from the house over `SONIC_TIME` s (`S.shock`, `tickShock` in `step`) and wipes every enemy and gunner shot it passes; enemies still to spawn keep coming. Drawn last, over everything (`render/shock.ts`): a wide soft band with two echoes. Tapping it closes the menu and zooms out to the whole map; the wave leaves the house `SONIC_LEAD` s later (× `S.speed`), once the view is there, with the boom.
- Walls: each level adds `WALL_PER_LEVEL` wall points (`S.wall`/`S.wallMax`) and rebuilds the wall. While it stands, enemies stop at it (`DEPOT_RADIUS + WALL_GAP`): each hit takes one step × the enemy's health share off the wall, the house only `WALL_LEAK` of its lives damage, with no shake. Walls are apart from health: once a wall is torn down (`wallTorn`: every point lost), the Walls button says Rebuild and builds it up again at its level, in stages like an upgrade, for that level's price (`job.rebuild`); otherwise it upgrades, with no ceiling.
- The wall is drawn with the ground (`drawDepotWalls`, before the shadow layer), so the house's shadow falls across it; its own shadow goes on the shared layer (`castRingShadow`), so overlapping shadows don't darken twice.
- Drawn by `drawDepotWalls`: a ring round the house's hull, closed over the road, taller and thicker per level, battlements at level 3. It stays whole and sinks with each hit (height = `wall / wallMax`, eased); battlements only at full height.
- House upgrades build themselves up instead of a progress bar (`building(b)` = job progress, `stage()` splits it into steps): walls rise course by course to the next level, battlements last; the gun is raised base → head → barrel (a later level pulls the barrel in, swells the head, runs it out again); the slow zone just grows to its next size. The slow zone is a fill, no border.
- The gun has its own spot in each house plan (`SHAPES[].gun`, on the ground floor's roof, well in from the edges); the house is turned so that spot faces the road, and the upper floors shrink if they'd stand over it on screen (`gunFits`).
- The gun is built like a tower (`drawGun`): a dark stack of round floors, one per level and a bit wider each level, with a light eye turned to its target, on a flat light pad. Shots start at its edge (`guardBarrel`).
- The house has four floors (`look.floors`) and tears down as lives drop (`floorsStanding` in world/house.ts; `render/depot.ts` eases toward it): each floor breaks in three steps, top floor first, twelve steps in all; the ground floor keeps its last third. The health upgrade builds it back (all standing at `LIVES` or more). The plan is picked from the run's seed, so a replay has the same house and the same gun spot.

## Road

- `growRoad(n)`: self-avoiding DFS; never crosses itself, avoids terrain, keeps `ROAD_MIN_RUN` straight cells before a turn and then keeps going straight with `ROAD_STRAIGHT` chance per cell (long runs, few turns).
- Turns are cut at 45°: `roadPos(d)` and `roadOutline(D)` share that geometry, so enemies walk the drawn road.
- Drawn as one polygon (`widen` + `addRoundedPolygon`) with per-corner radii: the outside of a turn is wider by the road width so the road keeps its width round bends.
- New road animates out (`S.drawnLength`) before enemies spawn from its end.

## Enemies

- `e.dist` counts cells from the depot along the road (falls as they advance); `e.remaining` is cells left whichever way they go.
- `placeOnPath` eases `e.angle` toward the path heading at `TURN_RATE`, so bodies turn through corners.
- Finished tunnels split traffic: other enemies alternate between tunnel and road (not through a standing gate).

## Terrain

- The world is split into `REGION`-cell regions; some hold one lake, mountain or grass area (heavy-tailed size, some very big), kept off the region border so objects never touch.
- Every object is one octagon (`Octagon`: a box with its four corners cut at 45°, on the half-cell grid), so at most 8 sides, straight or diagonal like the road. Width, height and each corner cut are rolled per object, from boxy to nearly round.
- Levels 1–3 are octagons of their own (`innerOf`): each side moved in by its own amount (so a level sits off-centre) and its own corner cuts, raised where needed to stay clear inside the level around it. Lakes shallow→deep, mountains base→ridge→snow, grass meadow→woods. Small objects have fewer levels.
- `terrainSample` (half-cell points) counts how many levels hold a point; `terrainAt(x, y)` is the cell-level answer for blocking terrain ('lake' | 'mtn' | 0): any of the cell's 9 samples. Grass never blocks. Road avoids lakes and mountains; diggers tunnel through mountains, not lakes; nothing is built on either.
- Drawn as the octagon outlines with soft corners (`objectOutlines`, cached per object).

## Diggers and gates

- `planDig` picks the tunnel from road index `entry` to `exit` that skips the most tower coverage (`threatMap`, weighted by each tower's `threat`). `route` is Dijkstra around coverage over (cell, heading) states: each turn costs `TUNNEL_TURN` cells, so tunnels run straight with few turns. Road cells cost `ROAD_UNDER` extra: a tunnel may pass under the road (drawn before it) but never follows it; those cells stay out of `S.tunnelCells`. Walked and drawn along `tunnelCurve(t)`: the grid points smoothed (one per cell, so `dug`/`wear` indices hold) with a slight wobble; the renderer runs a Catmull-Rom spline through them, and the floor carries a hashed speckle of pebbles. Not every dig heads for the house: `SHORTCUT_SHARE` of them (seeded roll) plan with `minExit = SHORTCUT_EXIT`, so the tunnel cuts between two stretches of road and comes back out on it (falling back to the house if no shortcut pays). A dig toward the house never breaks into it: no tunnel cell lies within `TUNNEL_KEEP` of the house, and it comes out on the nearest road cell to the house that a paying tunnel can reach (`canExitAt`, exits tried from the house outward). The "Diggers!" banner says which.
- At most one new tunnel per wave (`S.digWave`), and none while any gate stands in a tunnel (`mayDig`). All diggers work the one active dig and take `DIG_ARMOR` damage while digging. A dig left unworked for `DIG_IDLE` s with no digger alive is dropped; gates on it go too, everything paid for them back.
- A tower placed on a planned cell re-routes the dig (`rerouteAround`), and is refused if no route is left.
- Gates (`towers/gate`) are the counter: not shooters. Dragged from the tray, they snap only to a free dug tunnel cell (not under the road; `gateSpot`, `snapToTunnel` in `input/drag`; while dragging, those cells show a short bar instead of the build dots). The tray's gate slot is hidden until a digger has dug a cell a gate can stand on (`gateAvailable`), then slides in from the right (`motion.slideIn`); it slides out again when the last tunnel goes. Several may stand in one tunnel, at least `GATE_GAP` apart (and outside `DEPOT_CLEAR`), so walls and posts never clash; the post picks the other side if its own is on the road, a tower or another gate, and build spots under a gate's post are kept free (`gateReserved`). Only diggers force a gate: a digger stops at the first standing gate ahead (`gateAhead`, `GATE_STOP` short of it) and pounds it (`poundGate`): one step lower per `GATE_POUND` s it keeps at it (each digger there on its own; `e.pound`). It stands still in the open meanwhile, without its dig armour, so the gate's guns and nearby towers can kill it first (diggers are weak: `hp` 0.5); once the gate is torn down it walks on. Everything else skips a tunnel with a standing gate, and one already inside turns round at the gate (`e.backing`) and walks back out to the road at the tunnel's entry. At 0 the gate is torn down and stands open until rebuilt: like the house wall, its Heal button then says Rebuild (`gateTorn`; same price as a repair, logged as one) and starts a job (`job.rebuild`, `upgradeTime`) during which the wall rises and a step of health comes back each time it reaches one (`job.restored`), so it blocks again from the first step; blows on the way still count. A damaged gate that still stands heals at once. Its branches (`GATE_BRANCHES`): Armor, +`GATE_HP_UP` steps per level (a deeper, taller wall), and Guns: a freestanding lookout post left or right of the wall (`gunMount`: side by a hash of the cell, the other side if that one is on the road), a round stem with a round deck and a turret on it (taller and one more barrel per level): it keeps firing as the wall sinks, but goes with the wall when it is torn down and comes back with the rebuild. It shoots the frontmost enemy in reach from where the gate stands (`towerStats` gives a gate range/damage only from its Guns level). Starts at `GATE_HP`.
- A gate's cell is its key, but it stands on the drawn curve, which bends off cell centres: `standAt(t)` (taps, the menu, the camera, hurt badges) and `tunnelSpot(tunnel, i)` give that point. Drawn by `render/gate.ts`: a bulky plated wall across the tunnel between two round pillars out past its walls (`gatePosts`, `GATE_SPAN`). Like the house wall it stays whole and sinks a step per hit (height = health share, eased); broken, it lies grey and low.

## Tower health

- The Healer (`towers/healer`, octagon, green) shoots nothing: each pulse gives `damage` health back to every hurt tower in range, broken ones too (they fire again), never torn-down gates (those are rebuilt). Its Power upgrade reads "+55% heal" (`TowerDef.upgradeText`); diggers ignore it (`threat` 0).

- Towers have `hp`/`maxHp` (`TOWER_HP`). Gunner shots jam a tower and take `GUNNER_HIT`; at 0 it is broken (`towerBroken`): it holds fire, gunners ignore it, and it draws greyed out until repaired.
- Every hit floats the health lost off what was hit (`hurt` event → `motion.hurt`): the grey spent-coin badge, popping in at its bottom edge and rising as it fades; quick hits add up in one badge. The house shows its lives left instead (`motion.livesLeft`), a red badge a step bigger (`.delta.lives`) sitting above it; every hit pops a new badge over the one before.
- Heal/Repair is in every tower's menu: `repairCost` = missing hp / `REPAIR_PER_COIN`, rounded up, added to `t.spent`. At full health the button has no price and is disabled. The house's button is the +`HEALTH_UP` health upgrade instead, always on offer.

## Runs and sync

- Every finished run (not dev-assisted) goes into `core/history.ts` (localStorage `runHistory`, newest first, 500 kept) before anything else, with an id made on the device; guests keep a history and offline play loses nothing. Read fresh on every call, so tabs don't clobber each other. `record.best` is the device's best road (start and game-over screens).
- A run has no `sync` until it is posted; `flushRuns` (`online/client.ts`) posts all pending runs to the signed-in account (`postRuns`, a server function) (on sign-in or session restore, after each run, and on the browser's `online` event) and stamps them with the user id, so another account on the same device never inherits them. Duplicates on `(user_id, client_id)` are skipped, so a retry after a lost reply is harmless.
- Each run carries its replay (`seed`, `sim` = `SIM_VERSION`, `ticks`, `log`), dropped from the device once posted. The server never trusts the claimed road: the verifier (`server/worker.ts`, a container beside the web one, straight to Postgres) takes `verify = 'pending'` runs, replays them (`server/replay.ts`) and sets `verify` (`ok`, `mismatch`, `invalid`, `version`, `nolog`). Only `ok` runs raise `profiles.best_road` (the `road_on_run` trigger), so only they reach the board; the rest stay in the player's history. Clients never write `verify`: `postRuns` sets every run `pending` (or `nolog`).
- `SIM_VERSION` is a hash of the sim folders' source (`tools/simVersion.ts`, baked in by Vite): a run is only replayed by a verifier with the same rules, so any rules change makes runs played on the old client `version` (off the board). Both images come from one commit, so the served game and the verifier always match.
- Debug a verdict: save the row's `seed, sim, ticks, log, road, wave` as JSON and run `pnpm build && pnpm verify-run run.json`.
- The Stats sheet (`online/You.tsx`): guests see the runs not on any account (and their best); signed-in players see the account's runs plus any still pending, each bar's tip saying whether it is on the board.
- Schema changes are additive: the `migrate` container applies `prisma/migrations/` on every deploy before the new web starts, and the running version must keep working against the new schema.

## Accounts

- Better Auth (`auth/auth.server.ts`), sessions in cookies (a year, renewed daily). Sign-in: `requestSignIn` (`online/api.ts`) asks Better Auth for a magic link and an email OTP, collects both (`collecting`) and sends one email (`auth/email.server.ts`, Resend). The link (`/api/auth/magic-link/verify`) lands on `/profile` signed in; the code is checked by `authClient.signIn.emailOtp`. A new user gets a profile (`databaseHooks`). Throttle: one email per address a minute.
- The root route's loader (`fetchSession`) reads the session on the server, so every page renders signed in; `seedSession` gives the browser the same state before hydration, `refreshSession` asks again after signing in or out. On the server, components read the session from `SessionContext` (module state there is shared by every request).
- Roles: `profiles.role` 'dev' unlocks the dev floater: `update profiles set role = 'dev' where id = '…';`.

## Screens

- Every screen is a route (`src/routes/_game/`): `/` menu, `/play` the game (paused or over too), `/leaderboard`, `/about`, `/stats` (the player's runs), `/profile` (`/sign-in` for a guest; each redirects to the other as the session changes). The server renders the screen; the game (canvas, HUD, tray) loads after hydration (`game/Stage.tsx`, lazy, client only). The public tuning page is `/tuning`. The user menu (`ui/UserMenu.tsx`, top right: Stats · Profile · Sign out; a guest sees just a Sign in button) shows on every screen but the game.
- Screens (`ui/Screen.tsx`) fade in when opened in the browser, never on the first page (the server rendered it); a closing one leaves a copy that fades out over the next. The game's own dialogs (pause, game over) are Screens inside `Stage`.
- In-game React re-renders on the sim's `changed` (`useGameTick`) and reads `S` directly. Per-frame work stays imperative: the time button's pie (`tickClock`) and the tower menu's placement (`positionPopover`) write to the DOM by id; React never sets a changing text child under a NumberFlow (`Count` renders the first value only).

- Menu (`/`): title, best road (the server knows it from the `roadBest` cookie and the profile), Play. The new map waits blurred and frozen behind it.
- First-run tutorial (`ui/onboarding.ts`, `game/Onboarding.tsx`): the first time `/play` shows for a player, on their first run itself: what coins are (Next) → drag the Dot onto the map (only the Dot can be dragged) → tap it → pick an upgrade → watch it build → tap the house → upgrade it → watch it build → what waves and the time button are (Got it) → "You're ready" · Start, and the run carries on with the Dot, upgrades and coins as they are. The start coins cover it. Each step advances on the action itself; Skip ends it. The game holds still while a step asks for something (`tutorialHolds`) and runs during the two watch steps, so the upgrades build in real steps and the run replays and posts like any other. Seen is stored on the account (`profiles.onboarded_at`, `markOnboarded`) so a player gets it once on any device; guests keep it in localStorage (`onboarded`), carried to the account on sign-in. It never mentions diggers. The tray's tooltips are off while it shows.
- Tray tooltips (`game/Tray.tsx` `Specs`): hovering a tower (mouse) or focusing it shows a small dark bubble: its name, what it does in plain words, and its price. No numbers table.
- HUD: coins (a gold coin) and the time button centred at the top, the cog in the top-right corner. No score during play; the road length shows on game over.
- Counts animate: every number in the DOM (coins, wave, badges, prices) goes through `ui/Count.tsx` (`setCount`, NumberFlow), never text. The coin and wave buttons themselves never move: only the number rolls (1.2 s) and the difference floats off (`motion.count`: a rise floats up, a drop sinks grey).
- Dev floater (`ui/devMenu.ts`, `game/DevMenu.tsx`): a round button bottom right (localhost, or a profile with role 'dev'; D toggles it). Game cheats (coins, health, win wave, spawn) set `S.devUsed`; account actions don't. In dev it lists the seeded players and signs in as one with no email (`devSignIn`: a code made and used on the server, dev builds only); at load it signs in as the last pick, player 1 (dev) by default, until you sign out.

## Sound

- Audio starts on the first tap or key (browser rule). Mute (cog menu or M) is saved in localStorage.
- Sounds come from sim events, so they stop with the simulation. `allow(name, gap)` throttles each sound; notes come from one pentatonic scale so overlaps stay pleasant.

## Style

- Readable names, one concern per file, comments explain why.
- TypeScript is loose for now (`noImplicitAny` and `strictNullChecks` off).
