// Gameplay and feel numbers in one place.

// camera
export const ZOOM_MAX = 120;
export const FIT_ZOOM_MAX = 56; // fitting the map never zooms in further than this
export const ZOOM_OUT_PAD = 4; // furthest zoom-out shows the map plus this many cells per side
export const CORNER_RADIUS_PX = 16; // soft corners on road and terrain, constant on screen

// map
export const START_ROAD = 12;
export const DEPOT_CLEAR = 3.5; // no building this close to the depot
export const BUILD_REACH = 10; // towers go at most this many cells from the road (or a dug tunnel)
export const TERRAIN_CLEAR = 6; // terrain keeps this far from the depot
export const REGION = 22; // terrain regions (cells); at most one object each
export const OBJECT_CHANCE = 0.4;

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
