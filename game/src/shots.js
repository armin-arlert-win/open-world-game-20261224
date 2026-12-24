// shots.js — screenshot presets for ?shot=<name>.
// Each preset jumps the game into a composed scene so the maker can capture
// the cover and the supporting shots without playing through the whole run:
//   ?shot=map       the full map: route, landmarks, shrines, docks
//   ?shot=route     on the golden route at Ember Market, beacon ahead
//   ?shot=landmark  beside the Lighthouse of Senja at dusk
//   ?shot=boat      sailing the open water past the Coral Shrine
// No preset changes the game itself; they only place the courier and the clock.

export function applyShot(name, game) {
  const { world, quest, boats } = game;
  const lighthouse = world.landmarks.find((l) => l.id === 'lighthouse');
  const market = world.landmarks.find((l) => l.id === 'market');
  const preset = {};

  /** Mark the first `n` shrines delivered, so the HUD shows real progress. */
  const deliverFirst = (n) => {
    quest.shrines.slice(0, n).forEach((s) => {
      s.delivered = true;
    });
    quest.parcelsDelivered = n;
    quest.parcelsLeft = 5 - n;
    quest.score = n * 200;
  };

  switch (name) {
    case 'map':
      preset.player = { x: 2000, y: 1500 };
      preset.showMap = true;
      quest.timeLeft = 300;
      break;
    case 'route':
      preset.player = { x: market.x + 40, y: market.y + 90 };
      deliverFirst(1);
      quest.timeLeft = 290;
      break;
    case 'landmark':
      preset.player = { x: lighthouse.x - 90, y: lighthouse.y + 60 };
      deliverFirst(3);
      quest.timeLeft = 180;
      break;
    case 'boat': {
      const boat = boats[1]; // the East Dock boat, staged in open water south-east of its dock
      boat.x = 3500;
      boat.y = 1900;
      boat.angle = -Math.PI * 0.75; // bow up-left, sail catching the light
      preset.boat = boat;
      preset.sailing = true;
      preset.player = { x: boat.x, y: boat.y };
      deliverFirst(2);
      quest.timeLeft = 240;
      break;
    }
    default:
      preset.player = { x: 620, y: 1500 };
      break;
  }

  // main.js reads this once at load to place the courier.
  window.__shotPreset = preset;
  return preset;
}
