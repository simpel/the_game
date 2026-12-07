// Gameplay and feel numbers in one place.

// camera
export const ZOOM_MAX = 120;
export const FIT_ZOOM_MAX = 56; // fitting the map never zooms in further than this
export const ZOOM_OUT_PAD = 4; // furthest zoom-out shows the map plus this many cells per side
export const CORNER_RADIUS_PX = 16; // soft corners on road and terrain, constant on screen

// map
export const START_ROAD = 12;
export const START_COINS = 8; // enough for four guns

// Waves
export const FIRST_BREAK = 10; // seconds before the first wave starts by itself
export const WAVE_BREAK = 10; // seconds between waves (the N key skips it)
export const WAVE_BASE = 6; // wave n has WAVE_BASE + WAVE_GROWTH * n enemies (swarm followers on top)
export const WAVE_GROWTH = 2;
export const BOSS_EVERY = 10; // every 10th wave brings a boss
export const DEPOT_CLEAR = 3.5; // no building this close to the depot
export const BUILD_REACH = 10; // towers go at most this many cells from the road (or a dug tunnel)
export const TERRAIN_CLEAR = 6; // terrain keeps this far from the depot
export const REGION = 22; // terrain regions (cells); at most one object each
export const OBJECT_CHANCE = 0.55; // of these: 30% lakes, 30% mountains, 40% grass

// road
export const ROAD_WIDTH = 0.82; // edge to edge
export const ROAD_SURFACE = 0.64; // the light surface inside the edge
export const ROAD_BORDER = (ROAD_WIDTH - ROAD_SURFACE) / 2; // one side's dark edge

// home base: a square house 1.5 road widths across
/** Centre to the house's outer edge (half its width). */
export const DEPOT_RADIUS = (2.2 * ROAD_WIDTH) / 2; // the house: room for four floors that step in clearly
export const HEAL_LIVES = 3; // the house's heal gives back this many lives (never past the max)…
export const HEAL_COST = 2; // …for this many coins, and repairs WALL_REPAIR of the wall
export const WALL_REPAIR = 3;
export const WALL_PER_LEVEL = 3; // wall steps each Walls level adds; every hit takes one
export const WALL_LEAK = 0.25; // share of a hit the house still takes while the wall stands
export const WALL_GAP = 0.85; // cells between the house and its wall (room for the wall's shadow); enemies stop at the wall
export const ALARM_AT = 0.4; // below this share of lives left, the base sounds an alarm that speeds up as lives drop

// enemies
export const ENTRY_HIDDEN = 0.5; // enemies spawn this far past the road's end and slide out from under it
export const TURN_RATE = 9; // rad/s an enemy's heading follows its path

// diggers
export const DIG_MIN_ROAD = 30; // diggers only show up once the road is this long
export const DIG_RATE = 1.6; // cells per second per digging digger
export const DIG_ARMOR = 0.5; // damage taken while digging
export const DIG_IDLE = 10; // seconds unworked (and no digger alive) before a tunnel caves in
export const THREAT_COST = 3; // one tower-covered cell is worth this many extra cells of tunnel

// input
export const TAP_PX = 24; // finger radius
export const DRAG_LIFT = 56; // the dragged tower floats this far above the finger
