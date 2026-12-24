// main.js — Senja Archipelago: the game loop and the state machine.
// Title → playing → won / lost. Owns the canvas, the camera, boarding,
// delivering and ember pickups; the modules do the work, this wires them.

import { VIEW, WORLD, POST_OFFICE, DOCKS, QUEST } from './config.js';
import { buildWorld } from './world.js';
import { createInput } from './input.js';
import { createPlayer, updatePlayer } from './player.js';
import { createBoat, updateBoat, canBoard, findLandingSpot } from './boat.js';
import { createQuest, updateQuestClock, tryDeliver, collectEmber, duskProgress } from './quest.js';
import { createAudio } from './audio.js';
import { makeCamera, updateCamera, drawScene, drawTitleScreen, drawEndScreen, spawnBurst, spawnWake } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const world = buildWorld();
const input = createInput();
const audio = createAudio();
const camera = makeCamera();

let player = createPlayer(POST_OFFICE.x, POST_OFFICE.y);
let quest = createQuest();
let boats = DOCKS.map((d) => createBoat(d.boatX, d.boatY));
let mode = 'title'; // 'title' | 'playing' | 'won' | 'lost'
let sailing = false;
let sailedBoat = null;
let showMap = false;
let time = 0;
let prompt = null;
let lastTime = performance.now();

/** Start a fresh run from the Lantern Post. */
function startRun() {
  player = createPlayer(POST_OFFICE.x, POST_OFFICE.y);
  quest = createQuest();
  boats = DOCKS.map((d) => createBoat(d.boatX, d.boatY));
  sailing = false;
  sailedBoat = null;
  showMap = false;
  prompt = null;
  mode = 'playing';
  audio.start();
  updateCameraSnap();
}

/** Put the camera on the player at once (no glide on a fresh start). */
function updateCameraSnap() {
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, player.x - VIEW.width / 2));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, player.y - VIEW.height / 2));
}

/** The title screen's start button, in canvas pixels. */
function startButtonRect() {
  return { x: VIEW.width / 2 - 130, y: 380, w: 260, h: 58 };
}

function endButtonRect() {
  return { x: VIEW.width / 2 - 140, y: 440, w: 280, h: 54 };
}

function canvasPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (VIEW.width / rect.width),
    y: (clientY - rect.top) * (VIEW.height / rect.height),
  };
}

function inside(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

/** What should the bottom-centre prompt say right now? */
function computePrompt() {
  if (mode !== 'playing' || showMap) return null;
  const px = sailing && sailedBoat ? sailedBoat.x : player.x;
  const py = sailing && sailedBoat ? sailedBoat.y : player.y;
  if (!sailing) {
    const shrine = quest.shrines.find((s) => !s.delivered && Math.hypot(px - s.x, py - s.y) <= QUEST.shrineRadius);
    if (shrine) return `Press E — deliver the lantern to ${shrine.name}`;
    const boat = boats.find((b) => canBoard(b, px, py));
    if (boat) return 'Press E — board the sailboat';
    const dock = world.nearestDock(px, py, 120);
    if (dock) return `${dock.name} — a sailboat waits in the water`;
  } else {
    const landing = findLandingSpot(px, py, world.canWalkAt);
    if (landing) return 'Press E — step ashore';
  }
  return null;
}

/** Handle the E key: deliver, board, or step ashore. */
function handleInteract() {
  if (mode !== 'playing') return;
  const px = sailing && sailedBoat ? sailedBoat.x : player.x;
  const py = sailing && sailedBoat ? sailedBoat.y : player.y;
  if (sailing) {
    const landing = findLandingSpot(px, py, world.canWalkAt);
    if (landing) {
      player.x = landing.x;
      player.y = landing.y;
      player.vx = 0;
      player.vy = 0;
      sailing = false;
      sailedBoat = null;
      audio.playSplash();
    }
    return;
  }
  const delivered = tryDeliver(quest, px, py);
  if (delivered) {
    audio.playDeliver();
    spawnBurst(delivered.x, delivered.y - 20, '#ffd76a', 34);
    if (quest.state === 'won') {
      mode = 'won';
      audio.playWin();
    }
    return;
  }
  const boat = boats.find((b) => canBoard(b, px, py));
  if (boat) {
    sailing = true;
    sailedBoat = boat;
    boat.moored = false;
    player.x = boat.x;
    player.y = boat.y;
    audio.playSplash();
  }
}

/** Pick up any ember the courier walks over. */
function collectNearbyEmbers() {
  for (const ember of world.embers) {
    if (ember.taken) continue;
    if (Math.hypot(player.x - ember.x, player.y - ember.y) < 26) {
      ember.taken = true;
      collectEmber(quest);
      audio.playEmber();
      spawnBurst(ember.x, ember.y, '#ffcf5e', 10);
    }
  }
}

function update(dt) {
  time += dt;
  if (mode === 'title') {
    // The title screen pans over the world; a click on Start begins.
    const click = input.takeClick();
    if (click) {
      const p = canvasPoint(click.x, click.y);
      if (inside(p, startButtonRect())) startRun();
    }
    if (input.wasPressed('confirm')) startRun();
    return;
  }
  if (mode === 'won' || mode === 'lost') {
    const click = input.takeClick();
    if (click) {
      const p = canvasPoint(click.x, click.y);
      if (inside(p, endButtonRect())) startRun();
    }
    if (input.wasPressed('confirm')) startRun();
    return;
  }

  // Playing.
  if (input.wasPressed('map') || input.wasPressed('close')) showMap = !showMap;
  if (showMap) {
    input.endFrame();
    return;
  }
  if (input.wasPressed('interact')) handleInteract();

  if (sailing && sailedBoat) {
    updateBoat(sailedBoat, input, world.canSailAt, dt);
    player.x = sailedBoat.x;
    player.y = sailedBoat.y;
    if (Math.hypot(sailedBoat.vx, sailedBoat.vy) > 60) {
      sailedBoat.wakeTimer -= dt;
      if (sailedBoat.wakeTimer <= 0) {
        spawnWake(sailedBoat.x - Math.cos(sailedBoat.angle) * 24, sailedBoat.y - Math.sin(sailedBoat.angle) * 24);
        sailedBoat.wakeTimer = 0.08;
      }
    }
  } else {
    const wasDashing = player.dashTimer > 0;
    updatePlayer(player, input, world.canWalkAt, dt);
    if (!wasDashing && player.dashTimer > 0) audio.playDash();
    collectNearbyEmbers();
  }

  updateQuestClock(quest, dt);
  if (quest.state === 'lost') {
    mode = 'lost';
    audio.playLose();
  }
  prompt = computePrompt();
  updateCamera(camera, player.x, player.y);
}

function draw() {
  const mouse = input.pointerPosition();
  const rect = canvas.getBoundingClientRect();
  const mouseCanvas = {
    x: (mouse.x - rect.left) * (VIEW.width / rect.width),
    y: (mouse.y - rect.top) * (VIEW.height / rect.height),
  };
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (mode === 'title') {
    drawTitleScreen(ctx, { world, camera, time, mouse: mouseCanvas });
    return;
  }
  const scene = {
    world,
    camera,
    player,
    boats,
    quest,
    time,
    dusk: duskProgress(quest),
    sailing,
    showMap,
    prompt,
    mouse: mouseCanvas,
  };
  drawScene(ctx, scene);
  if (mode === 'won' || mode === 'lost') drawEndScreen(ctx, scene);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  input.endFrame();
  requestAnimationFrame(frame);
}

// Screenshot presets (?shot=map|route|landmark|boat) jump straight into a
// composed scene; the parent takes the screenshots from these.
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  applyShot(shot, { world, quest, boats });
  mode = 'playing';
  audio.start = () => {}; // shots are silent stills; no gesture has happened
  // Place the courier where the preset says, and open the map for ?shot=map.
  const preset = window.__shotPreset;
  if (preset) {
    if (preset.player) {
      player.x = preset.player.x;
      player.y = preset.player.y;
    }
    if (preset.sailing && preset.boat) {
      sailing = true;
      sailedBoat = preset.boat;
      player.x = preset.boat.x;
      player.y = preset.boat.y;
    }
    if (preset.showMap) showMap = true;
    updateCameraSnap();
  }
}

updateCameraSnap();
requestAnimationFrame(frame);
