# Balance levers: making "I survived because I played well" true

Goal: the run feels **fair**, never **boring**, and the player can point at a **decision** that saved them (or lost them the run).

Status: steps 1–6 implemented on 2026-12-07 (heal uses a rising price; send-early lives in a time menu with Pause · Play · Fast · Next wave). Step 7 (data tuning) implemented on 2026-12-09 as live tuning: three global knobs moved hourly by the verifier from verified runs, public at `/engine` (see `src/CLAUDE.md`, Live tuning). Section 2 describes the game before those changes.

---

## 1. The three feelings, as testable rules

| Feeling               | Rule it turns into                                                                                                             | How we'd measure it                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| **Fair**              | Every loss is explainable: the threat was shown before it hit, and a counter existed and was affordable. Same seed → same run. | Players who die can name the cause. Deaths cluster on _decisions_, not on random spikes.                 |
| **Not boring**        | There is always a next decision worth thinking about. Pressure rises in waves (tension → relief), not in a flat ramp.          | Break time is used (not always skipped, not always waited out). No long stretch where nothing is bought. |
| **My actions matter** | Good play earns _more_ than bad play, not just "loses less". Two players on the same seed end up far apart.                    | Spread of results on one seed is wide; strong players' runs are long because of choices, not grinding.   |

The rest of the doc maps every lever in the game to these three rules.

---

## 2. Findings: where the current tuning works against those rules

Ranked by impact.

### 2.1 Heal is a flat 2 coins, usable mid-wave → leaks stop mattering (Not boring, Actions matter)

- `HEAL_COST = 2` for 3 lives + 3 wall, any time, no cooldown (`towers/upgrades.ts`).
- Income by wave 15 is ~170 coins total, by wave 25 ~400. A late leak costs less than one wave's income to undo.
- Effect: late game you don't lose because of a bad plan, you lose when leaks outpace tapping. Mistakes stop costing anything, so good decisions stop being visible.

### 2.2 Income ignores performance → playing well isn't rewarded (Actions matter)

- Coins come from `waveCoins(n) = 4 + n` and a +5 boss bounty. No coins per kill, no bonus for a clean wave, nothing for calling a wave early.
- A player who leaks half the wave earns exactly what a flawless player earns.
- Effect: the only feedback for good play is "didn't lose lives", which heal (2.1) erases.

### 2.3 Upgrades get cheap fast, so money stops being a constraint (Not boring)

- Each branch costs 1, 2, 3 coins: a fully upgraded tower (all 3 branches maxed) is tower cost + 18 coins.
- From ~wave 12 the player can afford everything they want each break; the limit becomes space, not choices.
- Upgrade value is roughly flat per coin (a maxed Dot ≈ 1.0 damage-per-second per coin vs 0.8 unupgraded), so there's no "upgrade or expand?" tension either.

### 2.4 The difficulty curve is a smooth ramp with one shape (Not boring, Fair)

Modelled from `spawn.ts` and `waves.ts` (wave n is played at tier n−1):

| Wave | HP per enemy | Enemies |           Wave HP | Total income so far | Wave HP per coin |
| ---: | -----------: | ------: | ----------------: | ------------------: | ---------------: |
|    1 |          2.1 |       8 |                17 |                   8 |              2.1 |
|    5 |          4.8 |      16 |                93 |                  34 |              2.7 |
|   10 |         10.0 |      26 |   335 (+boss 241) |                  89 |              3.8 |
|   15 |         17.2 |      36 |               794 |                 169 |              4.7 |
|   20 |         26.3 |      46 |  1552 (+boss 632) |                 274 |              5.7 |
|   30 |         50.5 |      66 | 4268 (+boss 1211) |                 559 |              7.6 |

- Enemy HP grows quadratically and count linearly, so wave HP grows ~cubically, while total income grows ~quadratically. The ratio rises smoothly from 2 to 7.6: a slow squeeze, no peaks and valleys.
- Spawn gap shrinks to its floor (×0.45) at tier 14; after that density only rises through count.
- Enemy speed barely changes (+1.5% per level), so the pressure is almost all HP.
- Bosses every 10 waves are the only spike, and nothing comes after them as relief.

### 2.5 Threats aren't announced ahead of time (Fair)

- The banner names _new_ types only as the wave starts. The break before it, where decisions happen, shows nothing about the next wave's mix.
- `pickType()` is weighted random per enemy, so two waves at the same tier can differ a lot (e.g. a cluster of tanks).
- Effect: a loss can come from a mix the player couldn't plan for, which reads as unfair, not as "I chose wrong".

### 2.6 Runs aren't seeded (Fair, for the leaderboard)

- Map terrain, road growth and enemy picks all use `Math.random()`. A run with lakes and mountains in good spots can score far more than the same play on a cramped map.
- The leaderboard compares runs that had different luck.

### 2.7 Counters exist but are soft (Actions matter, positive)

This part works and should be leaned on:

- **Armor** (`max(dmg·0.25, dmg − armor)`, armor scales with tier): Dot at 1 damage hits armor for 0.25 by mid game; Long (5) or Power upgrades cut through. A real "use the right tower" check.
- **Diggers** route around coverage; Gates counter them (they shut a tunnel until broken). Placement matters.
- **Swarms/splitters** favour Tesla; **fast** favours Frost + Dot; **menders** favour burst damage (Long).
- **Gunners** outrange the Dot and reach every build spot (`enemies/gunner`); only Long (range 5) outranges them.

---

## 3. All levers, grouped

### Pressure (how hard)

| Lever                       | Where                             | Now                    | Notes                   |
| --------------------------- | --------------------------------- | ---------------------- | ----------------------- |
| HP curve                    | `spawn.ts` `difficulty`, `baseHp` | `1+0.7t`, quadratic HP | Main knob.              |
| Wave size                   | `WAVE_BASE`, `WAVE_GROWTH`        | 6 + 2n                 | Linear.                 |
| Spawn gap                   | `spawnNext`                       | ×max(0.45, 1−0.04t)    | Floors at tier 14.      |
| Speed                       | `spawnEnemy`                      | +1.5%/level            | Barely used.            |
| Armor scaling               | `spawnEnemy`                      | ×(0.5+0.06·lv)         | The counter-check knob. |
| Type unlock tiers + weights | each `enemies/<type>` `intro`     | tiers 0–7              | Sets the mix.           |
| Boss                        | `BOSS_EVERY`, boss `hp`           | every 10, 24× HP       | The only spike.         |
| Leak damage                 | enemy `damage`                    | 1–5                    | Tank 3, boss 5.         |

### Resources (what the player has)

| Lever            | Where                  | Now                                        |
| ---------------- | ---------------------- | ------------------------------------------ |
| Start coins      | `START_COINS`          | 8                                          |
| Wave pay         | `waveCoins`            | 4 + n                                      |
| Boss bounty      | boss `onDeath`         | +5                                         |
| Tower costs      | `towers/<type>` `cost` | 2–4                                        |
| Upgrade cost     | `upgradeCost`          | level + 1                                  |
| Upgrade strength | `towerStats`           | +16% range, ×1.55 dmg, ×1.3 rate per level |
| Sell refund      | `refund`               | half                                       |
| Lives / heal     | `S.maxLives`, `HEAL_*` | 10 lives, 2 coins → 3 lives                |
| Walls            | `WALL_*`               | +3 per level, 25% leak                     |

### Space (where the player can act)

| Lever              | Where                     | Now            |
| ------------------ | ------------------------- | -------------- |
| Road gain per wave | `roadGain`                | 3 → 8 cells    |
| Build reach        | `BUILD_REACH`             | 3 cells        |
| Terrain density    | `OBJECT_CHANCE`, `REGION` | 55% of regions |
| Depot clear zone   | `DEPOT_CLEAR`             | 3.5            |

### Time (when the player acts)

| Lever              | Where                       | Now                               |
| ------------------ | --------------------------- | --------------------------------- |
| Pause between waves | `WAVE_PAUSE_*` (from road length), `FIRST_BREAK` | 4–18 s after the last enemy is out |
| Early call         | N key                       | no reward                         |
| Upgrade build time | `upgradeTime`               | 2 + 0.6·level s, tower holds fire |

### Information (what the player knows)

| Lever                   | Now                                                         |
| ----------------------- | ----------------------------------------------------------- |
| Next-wave preview       | none (newcomers named at wave start)                        |
| Enemy names/tips        | one line on intro                                           |
| Range rings, threat map | range ring after placing; digger plan visible while digging |

---

## 4. Recommended changes, in order

Each is small, uses existing systems, and targets one rule from section 1. Do them one at a time and play a few runs between.

### Step 1: Seed every run (Fair). ~1 hour

- One seeded RNG (e.g. mulberry32) in `core/` used by terrain, road, `pickType`, spawn jitter. Seed shown on game over.
- Opens: a **daily seed** leaderboard where everyone plays the same map. That's the fairest possible board, and it makes "I played better" literally comparable.

### Step 2: Show the next wave during the break (Fair, Actions matter). ~1–2 hours

- Roll the next wave's composition when the break starts (seeded), and show it as small enemy icons with counts in the HUD.
- Now every loss traces back to a visible threat and a choice made with that information.

### Step 3: Pay for good play (Actions matter). ~1 hour

Pick two, not all:

- **Clean-wave bonus**: +2 coins (or +1 per 5 waves) if nothing reached the house.
- **Early-call bonus**: pressing N pays coins for the seconds left (Kingdom Rush does this). Rewards confidence in your defence. Risk: you start the next wave less prepared.
- **Kill bounty on special types** (tank, boss, mender) instead of flat income: rewards building the right counter.

Move part of the flat `4 + n` into these so total income stays similar for average play: strong players earn more, weak players don't fall off a cliff.

### Step 4: Make heal a decision, not a tap (Not boring). ~30 min

Any one of:

- Heal only in the break.
- Heal cost rises with use: 2, 3, 4… per run (or resets slowly).
- Heal gives lives only (walls repaired by the Walls branch).

This brings back stakes for leaks without making the game harsher for players who rarely leak.

### Step 5: Reshape the curve into waves of tension (Not boring). ~1 hour

- Keep the overall ramp, add a **sawtooth**: every ~5th wave is a spike (more of one type, often the newest), the wave after it is a breather (~20% less HP, extra pay).
- Make spikes **themed** ("armor wave", "swarm wave") so the right counter matters and the preview from step 2 tells you which.
- Use speed and armor more, HP less, from ~wave 15, so late waves test tower _mix_, not just tower _count_.

### Step 6: Upgrade-vs-expand tension (Not boring). ~30 min

- Upgrade cost scaling with the tower's base cost (e.g. `cost × (level+1) / 2`) so maxing a Long is a real investment.
- Re-check that 4–5 well-placed, upgraded towers beat 10 scattered base ones. That's the "smart beats more" feeling.

### Step 7: Tune from data, globally (all three). After steps 1–3

- Log per wave: seed, coins in/out, lives lost, heals, early calls, towers by type, wave mix.
- Targets to tune toward:
  - Median run ends around wave 12–15; top 10% past 25.
  - Deaths spread across waves, with small peaks on spike waves, not a cliff at one wave.
  - On the daily seed, the spread between median and top player is wide (skill shows).
- Change the shared numbers (one curve for everyone). No hidden per-player adjustment: it would quietly break both the leaderboard and the "I earned this" feeling.

---

## 5. What not to do

- **Hidden per-player DDA** (rubber banding). It makes wins feel unearned and leaderboard scores incomparable.
- **Random spikes the player couldn't see coming.** Spikes are fine only when previewed.
- **More HP as the only late-game pressure.** It turns the game into "build more of the same".

---

## Sources

- Dynamic difficulty adjustment overview: [Wikipedia](https://en.wikipedia.org/wiki/Dynamic_game_difficulty_balancing)
- DDA in a castle-defence game: [Colwell & Glavin](https://arxiv.org/pdf/1806.04471)
- DDA by creep attributes in tower defence: [AICS 2017](https://ceur-ws.org/Vol-2086/AICS2017_paper_32.pdf)
- Generated waves: [NEAT wave generation](https://www.open-access.bcu.ac.uk/13568/1/A_NEAT_Approach_to_Wave_Generation_in_Tower_Defense_Games___IMET.pdf)
- Pacing, peaks and valleys: [Left 4 Dead AI systems (Booth, GDC 2009)](https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf), [The Discomfort Zone](https://www.gamedeveloper.com/design/the-discomfort-zone-the-hidden-potential-of-valve-s-ai-director)
- Meaningful decisions in TD: [Siege of Centauri dev journal](https://forums.sinsofasolarempire2.com/495008/siege-of-centauri-dev-journal-what-makes-a-good-tower-defense-game)
- Early wave call: [Kingdom Rush level design](https://www.gamedeveloper.com/design/kingdom-rush---the-wonderful-campaign-level-design), [Crush Link TD balance](https://medium.com/@gabvanfet/game-balance-of-the-tower-defense-genre-on-the-case-of-crush-link-td-a00bac3d0c00)
- Session data for balance: [Game Developer](https://gamedeveloper.com/design/using-game-session-data-to-balance)
- Bayesian tuning on players: [Khajah et al.](https://home.cs.colorado.edu/~mozer/Research/Selected%20Publications/reprints/KhajahRoadsLindseyLiuMozer2016.pdf)
