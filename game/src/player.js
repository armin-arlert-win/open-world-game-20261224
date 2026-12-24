// player.js — the lantern-courier on foot: movement, dash, collision, animation.
// The player has weight: acceleration, friction, a dash with a cooldown, and
// footsteps that bob. Collision is axis-separated so the player slides along shores.

import { PLAYER } from './config.js';

export function createPlayer(startX, startY) {
  return {
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    walkPhase: 0, // drives the leg swing
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    moving: false,
    lanternSwing: 0,
  };
}

/**
 * Step the player one frame. `canWalkAt` is the world's collision test.
 * Returns nothing; mutates the player in place.
 */
export function updatePlayer(player, input, canWalkAt, dt) {
  const move = input.moveVector();
  const running = input.isHeld('run');
  const speed = running ? PLAYER.runSpeed : PLAYER.walkSpeed;

  player.dashCooldown = Math.max(0, player.dashCooldown - dt);

  // Start a dash on Space, in the current move direction (or facing).
  if (input.wasPressed('dash') && player.dashCooldown <= 0 && player.dashTimer <= 0) {
    const dx = move.x !== 0 || move.y !== 0 ? move.x : player.facing;
    const dy = move.x !== 0 || move.y !== 0 ? move.y : 0;
    const len = Math.hypot(dx, dy) || 1;
    player.dashDirX = dx / len;
    player.dashDirY = dy / len;
    player.dashTimer = PLAYER.dashTime;
    player.dashCooldown = PLAYER.dashCooldown;
  }

  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    player.vx = player.dashDirX * PLAYER.dashSpeed;
    player.vy = player.dashDirY * PLAYER.dashSpeed;
  } else if (move.x !== 0 || move.y !== 0) {
    player.vx += move.x * PLAYER.accel * dt;
    player.vy += move.y * PLAYER.accel * dt;
    const v = Math.hypot(player.vx, player.vy);
    if (v > speed) {
      player.vx = (player.vx / v) * speed;
      player.vy = (player.vy / v) * speed;
    }
    if (move.x !== 0) player.facing = move.x > 0 ? 1 : -1;
  } else {
    // No input: friction bleeds speed away.
    const v = Math.hypot(player.vx, player.vy);
    if (v > 0) {
      const drop = PLAYER.friction * dt;
      if (drop >= v) {
        player.vx = 0;
        player.vy = 0;
      } else {
        player.vx -= (player.vx / v) * drop;
        player.vy -= (player.vy / v) * drop;
      }
    }
  }

  // Move one axis at a time so the player slides along obstacles instead of sticking.
  const nextX = player.x + player.vx * dt;
  if (canWalkAt(nextX, player.y, PLAYER.radius)) player.x = nextX;
  else player.vx = 0;
  const nextY = player.y + player.vy * dt;
  if (canWalkAt(player.x, nextY, PLAYER.radius)) player.y = nextY;
  else player.vy = 0;

  const speedNow = Math.hypot(player.vx, player.vy);
  player.moving = speedNow > 20;
  if (player.moving) player.walkPhase += dt * (speedNow / 22);
  player.lanternSwing += dt * 2.2;
}

/** Distance from the player to a point, in world pixels. */
export function distanceTo(player, x, y) {
  return Math.hypot(player.x - x, player.y - y);
}
