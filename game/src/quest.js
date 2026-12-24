// quest.js — the delivery run: five lantern parcels, five shrines, one dusk.
// Tracks time left, deliveries, embers collected and the score. The run is won
// when the last parcel lands, lost when night falls first.

import { QUEST, LANDMARKS, POST_OFFICE, ROUTE } from './config.js';

export function createQuest() {
  // Shrines in route order, so the "next delivery" always follows the golden line.
  const routeOrder = new Map(ROUTE.map((p, i) => [`${p.x},${p.y}`, i]));
  const shrines = LANDMARKS.filter((l) => l.shrine)
    .sort((a, b) => routeOrder.get(`${a.x},${a.y}`) - routeOrder.get(`${b.x},${b.y}`))
    .map((l) => ({
      ...l,
      delivered: false,
    }));
  return {
    timeLeft: QUEST.timeLimit,
    parcelsLeft: QUEST.parcels,
    parcelsDelivered: 0,
    embers: 0,
    score: 0,
    shrines,
    state: 'playing', // 'playing' | 'won' | 'lost'
    message: null, // floating toast text
    messageTimer: 0,
    winTimeLeft: 0,
  };
}

/** The next shrine on the route that still waits for its parcel. */
export function nextShrine(quest) {
  return quest.shrines.find((s) => !s.delivered) ?? null;
}

/** Tick the dusk clock. Returns 'lost' the moment night falls. */
export function updateQuestClock(quest, dt) {
  if (quest.state !== 'playing') return;
  quest.timeLeft -= dt;
  if (quest.messageTimer > 0) quest.messageTimer -= dt;
  if (quest.timeLeft <= 0) {
    quest.timeLeft = 0;
    quest.state = 'lost';
  }
}

/**
 * Try to deliver at the player's position. Returns the shrine delivered to,
 * or null when no undelivered shrine is in reach.
 */
export function tryDeliver(quest, x, y) {
  if (quest.state !== 'playing') return null;
  for (const shrine of quest.shrines) {
    if (shrine.delivered) continue;
    if (Math.hypot(x - shrine.x, y - shrine.y) <= QUEST.shrineRadius) {
      shrine.delivered = true;
      quest.parcelsDelivered += 1;
      quest.parcelsLeft -= 1;
      quest.score += QUEST.parcelScore;
      quest.message = `Parcel delivered — ${shrine.name}! +${QUEST.parcelScore}`;
      quest.messageTimer = 3;
      if (quest.parcelsDelivered >= QUEST.parcels) {
        quest.state = 'won';
        quest.winTimeLeft = quest.timeLeft;
        quest.score += Math.round(quest.timeLeft) * QUEST.timeBonusPerSecond;
      }
      return shrine;
    }
  }
  return null;
}

/** Collect one ember (firefly). Worth a point and a little light. */
export function collectEmber(quest) {
  quest.embers += 1;
  quest.score += QUEST.emberValue;
}

/** How far the dusk has gone, 0 at golden hour, 1 at nightfall. */
export function duskProgress(quest) {
  return 1 - quest.timeLeft / QUEST.timeLimit;
}

/** Compass text for the HUD: where is the next shrine, and how far? */
export function questHint(quest, x, y) {
  const target = nextShrine(quest);
  if (!target) return 'All parcels delivered!';
  const dx = target.x - x;
  const dy = target.y - y;
  const dist = Math.round(Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx);
  const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const dir = dirs[Math.round(((angle + Math.PI / 8) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
  return `Next: ${target.name} — ${dist}m ${dir}`;
}

/** Reset the run to a fresh dusk (used by the restart key). */
export function resetQuest(quest) {
  const fresh = createQuest();
  Object.assign(quest, fresh);
  return quest;
}

export { POST_OFFICE };
