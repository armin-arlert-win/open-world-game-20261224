// boat.js — the sailboat: boarding, sailing, disembarking.
// A boat only moves on water and glides (low friction). Board with E near a dock
// or near a moored boat; press E again near land to step ashore.

import { BOAT } from './config.js';

export function createBoat(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // the direction the bow points
    moored: true, // tied at a dock until the player boards
    bobPhase: 0,
    wakeTimer: 0,
  };
}

/** Step a sailed boat one frame. `canSailAt` is the world's water test. */
export function updateBoat(boat, input, canSailAt, dt) {
  const move = input.moveVector();
  boat.bobPhase += dt * 1.8;
  boat.wakeTimer -= dt;

  if (move.x !== 0 || move.y !== 0) {
    boat.vx += move.x * BOAT.accel * dt;
    boat.vy += move.y * BOAT.accel * dt;
    const v = Math.hypot(boat.vx, boat.vy);
    if (v > BOAT.sailSpeed) {
      boat.vx = (boat.vx / v) * BOAT.sailSpeed;
      boat.vy = (boat.vy / v) * BOAT.sailSpeed;
    }
    boat.angle = Math.atan2(boat.vy, boat.vx);
  } else {
    const v = Math.hypot(boat.vx, boat.vy);
    if (v > 0) {
      const drop = BOAT.friction * dt;
      if (drop >= v) {
        boat.vx = 0;
        boat.vy = 0;
      } else {
        boat.vx -= (boat.vx / v) * drop;
        boat.vy -= (boat.vy / v) * drop;
      }
    }
  }

  const nextX = boat.x + boat.vx * dt;
  if (canSailAt(nextX, boat.y, BOAT.radius)) boat.x = nextX;
  else boat.vx = 0;
  const nextY = boat.y + boat.vy * dt;
  if (canSailAt(boat.x, nextY, BOAT.radius)) boat.y = nextY;
  else boat.vy = 0;
}

/** Is the player close enough to board this boat? */
export function canBoard(boat, playerX, playerY) {
  return Math.hypot(boat.x - playerX, boat.y - playerY) <= BOAT.boardRange + 30;
}

/**
 * Find a dry spot to step ashore near (x, y): scan outward in rings until a
 * walkable point appears. Returns null when the shore is nowhere near.
 */
export function findLandingSpot(x, y, canWalkAt) {
  for (let r = 40; r <= 220; r += 20) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (canWalkAt(px, py, 14)) return { x: px, y: py };
    }
  }
  return null;
}
