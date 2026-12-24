// minimap.js — the map of the whole archipelago, small in the corner and full on M.
// Drawn from the same elevation grid as the world, so the map always matches
// the terrain the player walks. Route, landmarks, shrines, docks and the player
// are marked on it.

import { WORLD, PALETTE } from './config.js';

let mapCanvas = null;

/** Pre-render the terrain thumbnail once, from the world's elevation grid. */
function buildMapCanvas(world, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  const img = c.createImageData(width, height);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const wx = (px / width) * WORLD.width;
      const wy = (py / height) * WORLD.height;
      const e = world.elevationAt(wx, wy);
      let r;
      let g;
      let b;
      if (e < WORLD.seaLevel) {
        const t = e / WORLD.seaLevel;
        r = Math.round(29 + (46 - 29) * t);
        g = Math.round(78 + (125 - 78) * t);
        b = Math.round(95 + (140 - 95) * t);
      } else if (e < WORLD.sandLevel) {
        r = 232; g = 201; b = 138;
      } else if (e < WORLD.cliffLevel) {
        const t = (e - WORLD.sandLevel) / (WORLD.cliffLevel - WORLD.sandLevel);
        r = Math.round(127 - 30 * t);
        g = Math.round(174 - 60 * t);
        b = Math.round(90 - 20 * t);
      } else {
        r = 138; g = 122; b = 104;
      }
      const i = (py * width + px) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  return canvas;
}

function toMap(x, y, rect) {
  return {
    x: rect.x + (x / WORLD.width) * rect.w,
    y: rect.y + (y / WORLD.height) * rect.h,
  };
}

/**
 * Draw the map into `rect` on `ctx`. `quest` supplies shrine states, `player`
 * and `boats` the moving dots. `full` switches the big map (with labels) on.
 */
export function drawMinimap(ctx, world, rect, quest, player, boats, sailing, full) {
  if (!mapCanvas) mapCanvas = buildMapCanvas(world, 200, 150);
  const { x, y, w, h } = rect;

  // Panel.
  ctx.save();
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x - 8, y - 8, w + 16, h + 16, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(mapCanvas, x, y, w, h);

  // The golden delivery route, dashed.
  ctx.strokeStyle = PALETTE.route;
  ctx.lineWidth = full ? 3 : 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  world.route.forEach((p, i) => {
    const m = toMap(p.x, p.y, rect);
    if (i === 0) ctx.moveTo(m.x, m.y);
    else ctx.lineTo(m.x, m.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  // Docks as small anchor squares.
  ctx.fillStyle = '#9fd8e8';
  for (const d of world.docks) {
    const m = toMap(d.x, d.y, rect);
    ctx.fillRect(m.x - 3, m.y - 3, 6, 6);
  }

  // Shrines: gold star when waiting, green check when delivered.
  for (const shrine of quest.shrines) {
    const m = toMap(shrine.x, shrine.y, rect);
    drawStar(ctx, m.x, m.y, full ? 8 : 6, shrine.delivered ? '#7ddc8a' : PALETTE.route);
  }

  // The Lantern Post, where the run began.
  const post = toMap(620, 1500, rect);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(post.x, post.y, full ? 6 : 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Boats as white hull dots.
  ctx.fillStyle = '#ffffff';
  for (const boat of boats) {
    const m = toMap(boat.x, boat.y, rect);
    ctx.beginPath();
    ctx.arc(m.x, m.y, full ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // The player: a bright dot with a pulsing ring.
  const p = toMap(player.x, player.y, rect);
  const pulse = 3 + Math.sin(Date.now() / 300) * 1.5;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, (full ? 7 : 5) + pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ff5e3a';
  ctx.beginPath();
  ctx.arc(p.x, p.y, full ? 6 : 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Labels on the full map only.
  if (full) {
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const l of world.landmarks) {
      const m = toMap(l.x, l.y, rect);
      ctx.fillStyle = 'rgba(20, 16, 32, 0.75)';
      const tw = ctx.measureText(l.name).width;
      ctx.fillRect(m.x + 10, m.y - 11, tw + 10, 22);
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(l.name, m.x + 15, m.y + 1);
    }
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('SENJA ARCHIPELAGO', x + 4, y - 22);
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('— golden line: delivery route   ★ shrine   ⚓ dock   ● you', x + 4, y + h + 26);
  } else {
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('MAP  (M)', x, y - 14);
  }
  ctx.restore();
}

/** A five-pointed star marker. */
function drawStar(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
