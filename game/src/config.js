// Senja Archipelago — Courier of the Lantern Isles
// config.js — every tunable constant for the world, the player, the boat and the quest.
// One place to tune the game: nothing in here draws or moves anything.

export const WORLD = {
  width: 4000,
  height: 3000,
  tile: 40, // terrain grid cell, in world pixels
  seaLevel: 0.32, // elevation below this is water
  sandLevel: 0.36, // elevation below this is beach sand
  cliffLevel: 0.78, // elevation above this is rock / cliff
  seed: 20261224,
};

export const VIEW = {
  width: 1280,
  height: 720,
};

export const PLAYER = {
  radius: 14,
  walkSpeed: 170, // px per second on foot
  runSpeed: 250, // px per second while Shift is held
  dashSpeed: 520, // px per second during a dash
  dashTime: 0.18, // seconds a dash lasts
  dashCooldown: 0.9, // seconds between dashes
  accel: 1400, // how fast the player reaches full speed
  friction: 900, // how fast the player slows down
};

export const BOAT = {
  radius: 20,
  sailSpeed: 300, // px per second under sail
  accel: 500,
  friction: 260, // boats glide: low friction on water
  boardRange: 70, // how close the player must be to board
};

export const QUEST = {
  timeLimit: 360, // seconds of dusk before night falls
  parcels: 5, // lantern parcels to deliver
  shrineRadius: 64, // how close the player must be to deliver
  emberValue: 1, // score per ember (firefly) collected
  parcelScore: 200, // score per delivered parcel
  timeBonusPerSecond: 2, // score per second left when the last parcel lands
};

// Dusk palette — warm golds, ember orange, deep teal water.
export const PALETTE = {
  deepWater: '#1d4e5f',
  shallowWater: '#2e7d8c',
  sand: '#e8c98a',
  grass: '#7fae5a',
  grassDark: '#6b9a4b',
  forest: '#3f7a3a',
  cliff: '#8a7a68',
  rock: '#6e6258',
  mountain: '#5d5348',
  snow: '#e8e2d4',
  route: '#ffd76a',
  lanternGlow: '#ffb347',
  ember: '#ffcf5e',
  nightOverlay: 'rgba(16, 24, 64, 0.55)',
  hudPanel: 'rgba(20, 16, 32, 0.72)',
  hudText: '#ffe9b0',
  hudDim: '#c9b98a',
};

export const LANDMARKS = [
  { id: 'lighthouse', name: 'Lighthouse of Senja', x: 3560, y: 420, kind: 'lighthouse', shrine: true },
  { id: 'twinfalls', name: 'Twin Falls', x: 1980, y: 620, kind: 'falls', shrine: true },
  { id: 'market', name: 'Ember Market', x: 1450, y: 1560, kind: 'market', shrine: false },
  { id: 'windmill', name: 'Old Windmill', x: 2680, y: 1980, kind: 'windmill', shrine: true },
  { id: 'coral', name: 'Coral Shrine', x: 3300, y: 2260, kind: 'coral', shrine: true },
  { id: 'sunkenbell', name: 'Sunken Bell', x: 760, y: 2440, kind: 'bell', shrine: true },
];

// The courier's home post: where the run starts and the route begins.
export const POST_OFFICE = { x: 620, y: 1500, name: 'Lantern Post' };

// Docks stand on real shorelines (found on the generated map): the dock on dry
// land at the water's edge, its boat ~160px out in open sea.
export const DOCKS = [
  { id: 'dock-west', name: 'West Dock', x: 360, y: 1150, boatX: 200, boatY: 1150 },
  { id: 'dock-east', name: 'East Dock', x: 3540, y: 1620, boatX: 3700, boatY: 1620 },
  { id: 'dock-south', name: 'South Dock', x: 1520, y: 2140, boatX: 1520, boatY: 2300 },
];

// The golden delivery route, in order: post office, then each shrine.
export const ROUTE = [
  { x: 620, y: 1500 },
  { x: 1450, y: 1560 }, // Ember Market, a rest stop on the way
  { x: 1980, y: 620 }, // Twin Falls shrine
  { x: 2680, y: 1980 }, // Old Windmill shrine
  { x: 3300, y: 2260 }, // Coral Shrine
  { x: 760, y: 2440 }, // Sunken Bell shrine
  { x: 3560, y: 420 }, // Lighthouse of Senja shrine
];

export const EMBER_COUNT = 60; // fireflies scattered across the isles
export const TREE_COUNT = 420;
export const ROCK_COUNT = 130;
export const FLOWER_COUNT = 260;
