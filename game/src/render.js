// render.js — everything the eye sees: terrain, route, landmarks, courier, boat,
// particles, dusk light and the HUD. The world is pre-rendered once to an
// offscreen canvas; moving things (player, boat, fireflies, water shimmer)
// are drawn fresh every frame.

import { WORLD, PALETTE, VIEW, QUEST } from './config.js';
import { drawMinimap } from './minimap.js';

const TERRAIN_SCALE = 0.5; // terrain canvas is half the world size, drawn scaled up

/** Shade a base colour by a factor 0..1. */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

/**
 * Pre-render the whole archipelago to one offscreen canvas, cell by cell,
 * with a little deterministic variation so the ground never looks flat.
 */
export function buildTerrainCanvas(world) {
  const w = Math.ceil(WORLD.width * TERRAIN_SCALE);
  const h = Math.ceil(WORLD.height * TERRAIN_SCALE);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const cell = WORLD.tile * TERRAIN_SCALE;

  for (let row = 0; row < world.rows; row++) {
    for (let col = 0; col < world.cols; col++) {
      const e = world.elevation[row * world.cols + col];
      // Deterministic speckle from the cell's own coordinates.
      const v = 0.92 + 0.16 * Math.abs(Math.sin(col * 12.9898 + row * 78.233) % 1);
      let color;
      if (e < WORLD.seaLevel) {
        const t = e / WORLD.seaLevel;
        color = shade(t < 0.5 ? PALETTE.deepWater : PALETTE.shallowWater, 0.9 + 0.2 * t);
      } else if (e < WORLD.sandLevel) {
        color = shade(PALETTE.sand, v);
      } else if (e < WORLD.cliffLevel) {
        // Grass with patches of darker meadow.
        const meadow = Math.sin(col * 0.7 + row * 1.3) > 0.55;
        color = shade(meadow ? PALETTE.grassDark : PALETTE.grass, v);
      } else if (e < 0.92) {
        color = shade(PALETTE.cliff, v);
      } else {
        color = shade(PALETTE.mountain, v);
      }
      c.fillStyle = color;
      c.fillRect(col * cell, row * cell, cell + 1, cell + 1);
    }
  }

  // Soft shoreline: a pale rim where sand meets water.
  c.strokeStyle = 'rgba(255, 244, 200, 0.5)';
  c.lineWidth = 3;
  for (let row = 1; row < world.rows - 1; row++) {
    for (let col = 1; col < world.cols - 1; col++) {
      const e = world.elevation[row * world.cols + col];
      if (e >= WORLD.seaLevel && e < WORLD.sandLevel) {
        const left = world.elevation[row * world.cols + col - 1];
        if (left < WORLD.seaLevel) {
          c.beginPath();
          c.moveTo(col * cell, row * cell);
          c.lineTo(col * cell, (row + 1) * cell);
          c.stroke();
        }
      }
    }
  }
  return canvas;
}

/** The camera: top-left world coordinates of the visible window. */
export function makeCamera() {
  return { x: 0, y: 0 };
}

export function updateCamera(camera, focusX, focusY) {
  const tx = focusX - VIEW.width / 2;
  const ty = focusY - VIEW.height / 2;
  // Ease toward the target so the camera glides instead of snapping.
  camera.x += (tx - camera.x) * 0.12;
  camera.y += (ty - camera.y) * 0.12;
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, camera.x));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, camera.y));
}

// ---- particles: wake foam, delivery bursts, floating dust -------------------

const particles = [];

export function spawnBurst(x, y, color, count = 26) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 130;
    particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 0.7 + Math.random() * 0.5,
      age: 0,
      size: 2 + Math.random() * 3,
      color,
    });
  }
}

export function spawnWake(x, y) {
  particles.push({
    x: x + (Math.random() - 0.5) * 18,
    y: y + (Math.random() - 0.5) * 10,
    vx: (Math.random() - 0.5) * 12,
    vy: 8 + Math.random() * 10,
    life: 0.9,
    age: 0,
    size: 2 + Math.random() * 3,
    color: 'rgba(220, 245, 250, 0.7)',
  });
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
  }
}

function drawParticles(ctx, camera) {
  for (const p of particles) {
    const alpha = 1 - p.age / p.life;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - camera.x, p.y - camera.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- the golden delivery route ---------------------------------------------

function drawRoute(ctx, world, camera, quest, time) {
  ctx.save();
  ctx.strokeStyle = PALETTE.route;
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 14]);
  ctx.lineDashOffset = -time * 30; // the dashes flow toward the next shrine
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  world.route.forEach((p, i) => {
    const sx = p.x - camera.x;
    const sy = p.y - camera.y;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.stroke();
  ctx.restore();

  // A beacon of light over the next shrine, so the eye always knows the goal.
  const next = quest.shrines.find((s) => !s.delivered);
  if (next) {
    const sx = next.x - camera.x;
    const sy = next.y - camera.y;
    const pulse = 0.5 + Math.sin(time * 3) * 0.2;
    const grad = ctx.createLinearGradient(sx, sy - 260, sx, sy);
    grad.addColorStop(0, 'rgba(255, 215, 106, 0)');
    grad.addColorStop(1, `rgba(255, 215, 106, ${pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(sx - 8, sy - 260, 16, 260);
    ctx.fillStyle = PALETTE.route;
    ctx.beginPath();
    ctx.arc(sx, sy, 10 + Math.sin(time * 3) * 3, 0, Math.PI * 2);
    ctx.fill();
    // Name the goal only while it is on screen; off-screen, the edge arrow names it.
    if (sx > 0 && sx < VIEW.width && sy > 40 && sy < VIEW.height) {
      ctx.fillStyle = '#7a5a10';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEXT DELIVERY', sx, sy - 130);
    }
  }
}

// ---- landmarks: each one drawn by hand, so the horizon reads at a glance ----

function drawLandmark(ctx, landmark, camera, time, delivered) {
  const sx = landmark.x - camera.x;
  const sy = landmark.y - camera.y;
  if (sx < -260 || sx > VIEW.width + 260 || sy < -260 || sy > VIEW.height + 260) return;
  ctx.save();
  ctx.translate(sx, sy);

  // A soft glow marks every shrine that still waits for a parcel.
  if (landmark.shrine && !delivered) {
    const glow = ctx.createRadialGradient(0, -20, 4, 0, -20, 90);
    glow.addColorStop(0, 'rgba(255, 200, 90, 0.5)');
    glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -20, 90, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (landmark.kind) {
    case 'lighthouse': {
      // Striped tower on a rock, lamp sweeping the dusk.
      ctx.fillStyle = '#5d5348';
      ctx.beginPath();
      ctx.ellipse(0, 18, 70, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3ead2';
      ctx.fillRect(-22, -110, 44, 128);
      ctx.fillStyle = '#c65b3c';
      ctx.fillRect(-22, -88, 44, 18);
      ctx.fillRect(-22, -48, 44, 18);
      ctx.fillStyle = '#3a3348';
      ctx.fillRect(-26, -128, 52, 20);
      const beamAngle = time * 0.5;
      ctx.save();
      ctx.rotate(beamAngle);
      const beam = ctx.createLinearGradient(0, 0, 320, 0);
      beam.addColorStop(0, 'rgba(255, 240, 180, 0.5)');
      beam.addColorStop(1, 'rgba(255, 240, 180, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(320, -150);
      ctx.lineTo(320, -86);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(0, -118, 10 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'falls': {
      // A grey cliff with two white falls dropping into a pool.
      ctx.fillStyle = '#6e6258';
      ctx.beginPath();
      ctx.moveTo(-90, 40);
      ctx.lineTo(-70, -120);
      ctx.lineTo(70, -120);
      ctx.lineTo(90, 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a7a68';
      ctx.fillRect(-70, -120, 140, 26);
      for (const fx of [-32, 28]) {
        ctx.fillStyle = '#cfeef5';
        ctx.beginPath();
        ctx.moveTo(fx - 14, -118);
        ctx.lineTo(fx + 14, -118);
        ctx.lineTo(fx + 20, 30);
        ctx.lineTo(fx - 20, 30);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fx, -110);
        ctx.lineTo(fx + (Math.sin(time * 5 + fx) * 4), 28);
        ctx.stroke();
      }
      ctx.fillStyle = '#2e7d8c';
      ctx.beginPath();
      ctx.ellipse(0, 44, 86, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'market': {
      // Three stalls with striped awnings, crates and hanging lanterns.
      ctx.fillStyle = '#7a5c3e';
      ctx.fillRect(-110, -10, 220, 34);
      const awnings = ['#c65b3c', '#d9a441', '#5e8c6a'];
      awnings.forEach((color, i) => {
        const cx = -78 + i * 78;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx - 34, -34);
        ctx.lineTo(cx + 34, -34);
        ctx.lineTo(cx + 26, -8);
        ctx.lineTo(cx - 26, -8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(cx - 34, -34, 12, 26);
        ctx.fillRect(cx + 10, -34, 12, 26);
        ctx.fillStyle = '#8a6a2f';
        ctx.fillRect(cx - 30, -8, 60, 26);
        // A lantern hanging from each stall.
        ctx.strokeStyle = '#3a2c1c';
        ctx.beginPath();
        ctx.moveTo(cx, -8);
        ctx.lineTo(cx, 2);
        ctx.stroke();
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.arc(cx, 8, 6 + Math.sin(time * 3 + i) * 1, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'windmill': {
      // A stone tower with four turning sails.
      ctx.fillStyle = '#a89a80';
      ctx.beginPath();
      ctx.moveTo(-34, 40);
      ctx.lineTo(-22, -90);
      ctx.lineTo(22, -90);
      ctx.lineTo(34, 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7a5c3e';
      ctx.beginPath();
      ctx.moveTo(-22, -90);
      ctx.lineTo(0, -122);
      ctx.lineTo(22, -90);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.translate(0, -78);
      ctx.rotate(time * 0.7);
      ctx.fillStyle = '#f3ead2';
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillRect(-4, -64, 8, 60);
        ctx.fillRect(4, -58, 26, 5);
      }
      ctx.restore();
      ctx.fillStyle = '#3a3348';
      ctx.beginPath();
      ctx.arc(0, -78, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'coral': {
      // Pink and orange coral fans in the shallows around a shrine stone.
      ctx.fillStyle = '#2e7d8c';
      ctx.beginPath();
      ctx.ellipse(0, 20, 90, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      const corals = ['#ff7f6e', '#ffb347', '#ff9ecf', '#ff8a5c'];
      corals.forEach((color, i) => {
        const bx = -56 + i * 38;
        ctx.strokeStyle = color;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, 18);
        ctx.quadraticCurveTo(bx + (i % 2 === 0 ? -14 : 14), -20, bx + (i % 2 === 0 ? -22 : 22), -44 - i * 4);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx, -6);
        ctx.quadraticCurveTo(bx + 18, -26, bx + 26, -38);
        ctx.stroke();
      });
      ctx.fillStyle = '#e8e2d4';
      ctx.fillRect(-16, -34, 32, 44);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(0, -40, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'bell': {
      // A half-sunk bronze bell on a wooden frame, ringing softly in the surf.
      ctx.strokeStyle = '#5d4a33';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-34, 24);
      ctx.lineTo(-26, -44);
      ctx.moveTo(34, 24);
      ctx.lineTo(26, -44);
      ctx.moveTo(-26, -44);
      ctx.lineTo(26, -44);
      ctx.stroke();
      ctx.fillStyle = '#b08d3e';
      ctx.beginPath();
      ctx.moveTo(-18, -40);
      ctx.quadraticCurveTo(-26, 6, -20, 12);
      ctx.lineTo(20, 12);
      ctx.quadraticCurveTo(26, 6, 18, -40);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a6a2f';
      ctx.fillRect(-24, 10, 48, 6);
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(0, 22 + Math.sin(time * 2) * 2, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }

  // Name label above the landmark, and a delivered check on shrines.
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  const label = landmark.name + (landmark.shrine && delivered ? '  ✓' : '');
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(20, 16, 32, 0.72)';
  ctx.beginPath();
  ctx.roundRect(-tw / 2 - 8, -168, tw + 16, 24, 6);
  ctx.fill();
  ctx.fillStyle = landmark.shrine && delivered ? '#7ddc8a' : '#ffe9b0';
  ctx.fillText(label, 0, -151);
  ctx.restore();
}

/** The Lantern Post: a small house with a lantern sign, where the run starts. */
function drawPostOffice(ctx, camera, time) {
  const sx = 620 - camera.x;
  const sy = 1500 - camera.y;
  if (sx < -200 || sx > VIEW.width + 200 || sy < -200 || sy > VIEW.height + 200) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(-46, -40, 92, 66);
  ctx.fillStyle = '#a34d33';
  ctx.beginPath();
  ctx.moveTo(-56, -38);
  ctx.lineTo(0, -84);
  ctx.lineTo(56, -38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(-12, -24, 24, 24);
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = 2;
  ctx.strokeRect(-12, -24, 24, 24);
  ctx.strokeStyle = '#3a2c1c';
  ctx.beginPath();
  ctx.moveTo(58, -30);
  ctx.lineTo(74, -30);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(74, -20, 8 + Math.sin(time * 3) * 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  const label = 'Lantern Post';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(20, 16, 32, 0.72)';
  ctx.beginPath();
  ctx.roundRect(-tw / 2 - 8, -118, tw + 16, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(label, 0, -101);
  ctx.restore();
}

/** A wooden dock jutting into the water, with a moored boat beside it. */
function drawDock(ctx, dock, camera) {
  const sx = dock.x - camera.x;
  const sy = dock.y - camera.y;
  if (sx < -200 || sx > VIEW.width + 200 || sy < -200 || sy > VIEW.height + 200) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#7a5c3e';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(-8 + i * 4 - 26, -40 + i * 18, 60, 10);
  }
  ctx.fillStyle = '#5d4a33';
  ctx.fillRect(-30, -46, 8, 100);
  ctx.fillRect(22, -46, 8, 100);
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(dock.name, 0, -56);
  ctx.restore();
}

// ---- scatter: trees, rocks, flowers, embers --------------------------------

const FLOWER_COLORS = ['#ff8fb0', '#ffd76a', '#c9a7ff', '#ff9e6e', '#ffffff'];

function drawTreesAndRocks(ctx, world, camera, playerY, beforePlayer) {
  const inView = (x, y, r) => x > camera.x - r && x < camera.x + VIEW.width + r && y > camera.y - r && y < camera.y + VIEW.height + r;
  for (const t of world.trees) {
    if (!inView(t.x, t.y, 60)) continue;
    if (beforePlayer !== t.y < playerY) continue;
    const sx = t.x - camera.x;
    const sy = t.y - camera.y;
    const s = t.size;
    ctx.fillStyle = '#5d4a33';
    ctx.fillRect(sx - 3 * s, sy - 8 * s, 6 * s, 14 * s);
    if (t.kind === 'pine') {
      ctx.fillStyle = '#2f6b2e';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 52 * s);
      ctx.lineTo(sx - 20 * s, sy - 6 * s);
      ctx.lineTo(sx + 20 * s, sy - 6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3f7a3a';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 66 * s);
      ctx.lineTo(sx - 14 * s, sy - 28 * s);
      ctx.lineTo(sx + 14 * s, sy - 28 * s);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#4c8a3f';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.5;
        ctx.beginPath();
        ctx.ellipse(sx + Math.cos(a) * 22 * s, sy - 34 * s + Math.sin(a) * 10 * s, 20 * s, 7 * s, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#8a6a2f';
      ctx.beginPath();
      ctx.arc(sx, sy - 30 * s, 5 * s, 0, Math.PI * 2);
      ctx.arc(sx + 8 * s, sy - 24 * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const r of world.rocks) {
    if (!inView(r.x, r.y, 40)) continue;
    if (beforePlayer !== r.y < playerY) continue;
    const sx = r.x - camera.x;
    const sy = r.y - camera.y;
    ctx.fillStyle = '#6e6258';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 18 * r.size, 12 * r.size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a7a68';
    ctx.beginPath();
    ctx.ellipse(sx - 4 * r.size, sy - 4 * r.size, 9 * r.size, 6 * r.size, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlowers(ctx, world, camera) {
  for (const f of world.flowers) {
    const sx = f.x - camera.x;
    const sy = f.y - camera.y;
    if (sx < -10 || sx > VIEW.width + 10 || sy < -10 || sy > VIEW.height + 10) continue;
    ctx.fillStyle = FLOWER_COLORS[f.hue];
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f7a3a';
    ctx.fillRect(sx - 0.5, sy + 2, 1, 5);
  }
}

function drawEmbers(ctx, world, camera, time) {
  for (const e of world.embers) {
    if (e.taken) continue;
    const wobbleX = Math.sin(time * 1.4 + e.phase) * 10;
    const wobbleY = Math.cos(time * 1.1 + e.phase * 1.7) * 8;
    const sx = e.x + wobbleX - camera.x;
    const sy = e.y + wobbleY - camera.y;
    if (sx < -30 || sx > VIEW.width + 30 || sy < -30 || sy > VIEW.height + 30) continue;
    const glow = 0.5 + Math.sin(time * 4 + e.phase) * 0.3;
    const grad = ctx.createRadialGradient(sx, sy, 1, sx, sy, 18);
    grad.addColorStop(0, `rgba(255, 207, 94, ${glow})`);
    grad.addColorStop(1, 'rgba(255, 207, 94, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffcf5e';
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- the courier ------------------------------------------------------------

function drawPlayer(ctx, player, camera, time, sailing) {
  if (sailing) return; // the courier is aboard the boat; the boat is drawn instead
  const sx = player.x - camera.x;
  const sy = player.y - camera.y;
  const swing = Math.sin(player.walkPhase) * (player.moving ? 6 : 1.5);
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 2 : Math.sin(time * 2) * 0.8;

  ctx.save();
  ctx.translate(sx, sy - bob);
  ctx.scale(player.facing, 1);

  // Shadow.
  ctx.fillStyle = 'rgba(20, 16, 32, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 16 + bob, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs, swinging as the courier walks.
  ctx.strokeStyle = '#3a2c22';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, 2);
  ctx.lineTo(-3 + swing, 15);
  ctx.moveTo(3, 2);
  ctx.lineTo(3 - swing, 15);
  ctx.stroke();

  // Cloak.
  ctx.fillStyle = '#7a4a6e';
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.lineTo(10, -14);
  ctx.lineTo(13, 6);
  ctx.lineTo(-13, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d3552';
  ctx.fillRect(-10, -14, 20, 4);

  // Hooded head.
  ctx.fillStyle = '#7a4a6e';
  ctx.beginPath();
  ctx.arc(0, -22, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.arc(3, -21, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // The lantern, swinging from the courier's hand, glowing warm.
  const lampX = 12 + Math.sin(player.lanternSwing) * 3;
  const lampY = -4 + Math.cos(player.lanternSwing) * 2;
  const glow = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, 34);
  glow.addColorStop(0, 'rgba(255, 179, 71, 0.55)');
  glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lampX, lampY, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2c22';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, -8);
  ctx.lineTo(lampX, lampY - 4);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(lampX, lampY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(lampX, lampY, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ---- the sailboat -----------------------------------------------------------

function drawBoat(ctx, boat, camera, time) {
  const sx = boat.x - camera.x;
  const sy = boat.y - camera.y + Math.sin(boat.bobPhase) * 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(boat.angle + Math.PI / 2);
  ctx.scale(1.25, 1.25); // the boat reads at a glance, even shrunk in a screenshot

  // Shadow on the water.
  ctx.fillStyle = 'rgba(10, 30, 40, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hull.
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.quadraticCurveTo(20, -10, 16, 16);
  ctx.quadraticCurveTo(0, 26, -16, 16);
  ctx.quadraticCurveTo(-20, -10, 0, -30);
  ctx.fill();
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(-16, -6, 32, 6);

  // Mast and sail, catching the dusk wind.
  ctx.strokeStyle = '#5d4a33';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, -64);
  ctx.stroke();
  const billow = Math.sin(time * 2) * 3;
  ctx.fillStyle = '#f3ead2';
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.quadraticCurveTo(22 + billow, -44, 0, -28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c65b3c';
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.lineTo(14, -58);
  ctx.lineTo(0, -52);
  ctx.closePath();
  ctx.fill();

  // A lantern at the bow, so the boat is found after dark.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(0, -32, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- the full scene ----------------------------------------------------------

let terrainCanvas = null;

export function drawScene(ctx, scene) {
  const { world, camera, player, boats, quest, time, dusk } = scene;
  if (!terrainCanvas) terrainCanvas = buildTerrainCanvas(world);
  updateParticles(1 / 60);

  // Terrain.
  ctx.drawImage(
    terrainCanvas,
    camera.x * TERRAIN_SCALE, camera.y * TERRAIN_SCALE,
    VIEW.width * TERRAIN_SCALE, VIEW.height * TERRAIN_SCALE,
    0, 0, VIEW.width, VIEW.height,
  );

  // Animated water shimmer: a few glints drifting on the open sea.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 244, 200, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const gx = ((i * 397 + time * 12) % (WORLD.width + 400)) - 200;
    const gy = ((i * 211 + time * 7) % (WORLD.height + 300)) - 150;
    if (!world.isWaterAt(gx, gy)) continue;
    const sx = gx - camera.x;
    const sy = gy - camera.y;
    if (sx < -20 || sx > VIEW.width + 20 || sy < -20 || sy > VIEW.height + 20) continue;
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy);
    ctx.lineTo(sx + 8, sy);
    ctx.stroke();
  }
  ctx.restore();

  drawRoute(ctx, world, camera, quest, time);
  drawFlowers(ctx, world, camera);
  drawTreesAndRocks(ctx, world, camera, player.y, true);
  for (const landmark of world.landmarks) {
    const shrine = quest.shrines.find((s) => s.id === landmark.id);
    drawLandmark(ctx, landmark, camera, time, shrine ? shrine.delivered : false);
  }
  drawPostOffice(ctx, camera, time);
  for (const dock of world.docks) drawDock(ctx, dock, camera);
  drawEmbers(ctx, world, camera, time);

  // Boats, then the courier (or the sailed boat) with depth against the trees.
  for (const boat of boats) drawBoat(ctx, boat, camera, time);
  drawPlayer(ctx, player, camera, time, scene.sailing);
  drawTreesAndRocks(ctx, world, camera, player.y, false);
  drawParticles(ctx, camera);

  drawDuskLight(ctx, scene);
  drawHUD(ctx, scene);
  if (scene.showMap) drawFullMap(ctx, scene);
}

/** Dusk falls as the timer runs down: the world cools and the lantern matters. */
function drawDuskLight(ctx, scene) {
  const { player, camera, dusk } = scene;
  const px = player.x - camera.x;
  const py = player.y - camera.y;
  const dark = 0.12 + dusk * 0.5;
  const grad = ctx.createRadialGradient(px, py, 60, px, py, 620);
  grad.addColorStop(0, `rgba(12, 14, 48, ${dark * 0.15})`);
  grad.addColorStop(0.55, `rgba(12, 14, 48, ${dark * 0.55})`);
  grad.addColorStop(1, `rgba(8, 10, 40, ${dark})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A warm band on the horizon, strongest at golden hour.
  const horizon = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  horizon.addColorStop(0, 'rgba(255, 150, 60, 0)');
  horizon.addColorStop(1, `rgba(255, 150, 60, ${0.10 * (1 - dusk)})`);
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** An arrow at the screen edge pointing to the next shrine when it is off-screen. */
function drawOffscreenArrow(ctx, scene) {
  const { player, camera, quest } = scene;
  const next = quest.shrines.find((s) => !s.delivered);
  if (!next) return;
  const sx = next.x - camera.x;
  const sy = next.y - camera.y;
  if (sx > 0 && sx < VIEW.width && sy > 0 && sy < VIEW.height) return;
  const cx = Math.max(60, Math.min(VIEW.width - 60, sx));
  const cy = Math.max(90, Math.min(VIEW.height - 90, sy));
  const angle = Math.atan2(sy - cy, sx - cx);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.route;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -12);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0';
  const dist = Math.round(Math.hypot(next.x - player.x, next.y - player.y));
  // The label sits below the arrow, except near the bottom of the screen,
  // where it goes above so it never collides with the prompt or the hints.
  const labelY = cy > VIEW.height - 140 ? cy - 30 : cy + 28;
  ctx.fillText(`${next.name} · ${dist}m`, cx, labelY);
}

// ---- HUD --------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function drawHUD(ctx, scene) {
  const { quest, player, world, camera } = scene;
  const dusk = scene.dusk;

  // Quest panel, top-left.
  panel(ctx, 14, 14, 268, 108);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('🏮 Lantern Courier', 28, 40);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = quest.parcelsLeft > 0 ? '#ffe9b0' : '#7ddc8a';
  ctx.fillText(`Parcels: ${quest.parcelsDelivered} / ${QUEST.parcels} delivered`, 28, 64);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(`Embers: ${quest.embers}   Score: ${quest.score}`, 28, 88);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = '13px Georgia, serif';
  const next = quest.shrines.find((s) => !s.delivered);
  ctx.fillText(next ? `Next: ${next.name}` : 'All parcels delivered!', 28, 110);

  // Dusk clock, top-centre: a sun sinking toward the horizon.
  const cx = VIEW.width / 2;
  panel(ctx, cx - 130, 14, 260, 52);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Dusk ${formatTime(quest.timeLeft)}`, cx, 36);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.roundRect(cx - 110, 46, 220, 8, 4);
  ctx.fill();
  const sunX = cx - 110 + (1 - dusk) * 220;
  ctx.fillStyle = dusk > 0.85 ? '#c9d4ff' : '#ffb347';
  ctx.beginPath();
  ctx.arc(sunX, 50, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px Georgia, serif';
  ctx.fillText(dusk > 0.85 ? 'Night is near!' : 'before nightfall', cx, 62);

  // Minimap, top-right.
  drawMinimap(ctx, world, { x: VIEW.width - 214, y: 22, w: 200, h: 150 }, quest, player, scene.boats, scene.sailing, false);

  // Controls hint, bottom-left.
  ctx.textAlign = 'left';
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = 'rgba(255, 233, 176, 0.85)';
  ctx.fillText('WASD move · Shift run · Space dash · E interact / board boat · M map', 16, VIEW.height - 14);

  // Toast message, centre-top.
  if (quest.message && quest.messageTimer > 0) {
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(quest.message).width;
    ctx.fillStyle = 'rgba(20, 16, 32, 0.8)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - tw / 2 - 16, 82, tw + 32, 38, 10);
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(quest.message, VIEW.width / 2, 108);
  }

  // Context prompt, bottom-centre.
  if (scene.prompt) {
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(scene.prompt).width;
    ctx.fillStyle = 'rgba(20, 16, 32, 0.8)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - tw / 2 - 14, VIEW.height - 62, tw + 28, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(scene.prompt, VIEW.width / 2, VIEW.height - 39);
  }

  drawOffscreenArrow(ctx, scene);
}

/** The full-screen map overlay (M key). */
function drawFullMap(ctx, scene) {
  ctx.fillStyle = 'rgba(10, 8, 24, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawMinimap(
    ctx, scene.world,
    { x: 190, y: 90, w: 900, h: 540 },
    scene.quest, scene.player, scene.boats, scene.sailing, true,
  );
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('Press M or Esc to close the map', VIEW.width / 2, VIEW.height - 40);
}

// ---- title and end screens ---------------------------------------------------

export function drawTitleScreen(ctx, scene) {
  const { world, camera, time } = scene;
  if (!terrainCanvas) terrainCanvas = buildTerrainCanvas(world);
  // A slow pan across the archipelago behind the title.
  const panX = 1200 + Math.sin(time * 0.05) * 500;
  const panY = 900 + Math.cos(time * 0.04) * 300;
  ctx.drawImage(
    terrainCanvas,
    (panX - VIEW.width / 2) * TERRAIN_SCALE, (panY - VIEW.height / 2) * TERRAIN_SCALE,
    VIEW.width * TERRAIN_SCALE, VIEW.height * TERRAIN_SCALE,
    0, 0, VIEW.width, VIEW.height,
  );
  ctx.fillStyle = 'rgba(16, 12, 36, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.shadowColor = 'rgba(255, 179, 71, 0.8)';
  ctx.shadowBlur = 30;
  ctx.fillText('Senja Archipelago', VIEW.width / 2, 190);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillStyle = '#ffd76a';
  ctx.fillText('— Courier of the Lantern Isles —', VIEW.width / 2, 236);

  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = '#f3ead2';
  ctx.fillText('Five lantern parcels. Five far shrines. One dusk to cross the isles.', VIEW.width / 2, 300);
  ctx.fillText('Walk the golden route — or take a sailboat across the open water.', VIEW.width / 2, 330);

  // The start button.
  const bw = 260;
  const bh = 58;
  const bx = VIEW.width / 2 - bw / 2;
  const by = 380;
  const hover = scene.mouse.x >= bx && scene.mouse.x <= bx + bw && scene.mouse.y >= by && scene.mouse.y <= by + bh;
  ctx.fillStyle = hover ? '#e8a83c' : '#c98a2e';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#241a10';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('▶  Begin the Run', VIEW.width / 2, by + 38);

  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#c9b98a';
  ctx.fillText('WASD / arrows — move      Shift — run      Space — dash', VIEW.width / 2, 500);
  ctx.fillText('E — deliver · board boat      M — map      Click a shrine on the map to see it', VIEW.width / 2, 526);
  ctx.fillText('Deliver all 5 parcels before nightfall. Collect embers for score.', VIEW.width / 2, 552);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = 'rgba(201, 185, 138, 0.7)';
  ctx.fillText('An original game — art, music and world made for this bounty. No network, no libraries.', VIEW.width / 2, 690);
}

export function drawEndScreen(ctx, scene) {
  const { quest } = scene;
  const won = quest.state === 'won';
  ctx.fillStyle = won ? 'rgba(24, 20, 8, 0.72)' : 'rgba(8, 10, 32, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffe9a8' : '#c9d4ff';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText(won ? 'All Lanterns Lit!' : 'Night Has Fallen', VIEW.width / 2, 240);
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = '#f3ead2';
  if (won) {
    ctx.fillText(`Every shrine glows. The isles are safe tonight — with ${Math.round(quest.winTimeLeft)}s of dusk to spare.`, VIEW.width / 2, 300);
  } else {
    ctx.fillText(`The courier delivered ${quest.parcelsDelivered} of 5 parcels before the dark came down.`, VIEW.width / 2, 300);
    ctx.fillText('The lanterns will wait for another dusk.', VIEW.width / 2, 330);
  }
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(`Score: ${quest.score}    ·    Embers: ${quest.embers}    ·    Parcels: ${quest.parcelsDelivered}/5`, VIEW.width / 2, 390);

  const bw = 280;
  const bh = 54;
  const bx = VIEW.width / 2 - bw / 2;
  const by = 440;
  ctx.fillStyle = '#c98a2e';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#241a10';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('↻  Run It Again  (Enter)', VIEW.width / 2, by + 36);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#c9b98a';
  ctx.fillText('Senja Archipelago — Courier of the Lantern Isles', VIEW.width / 2, 560);
}
