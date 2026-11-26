import { CFG } from './config.js';

export function parseShot(search = window.location.search) {
  const query = new URLSearchParams(search);
  const shot = query.get('shot');
  if (!['start','play','end'].includes(shot)) return null;
  const rawSeed = Number(query.get('seed') ?? CFG.seed);
  const seed = Number.isFinite(rawSeed) ? rawSeed >>> 0 : CFG.seed;
  const common = { mode: 'flying', shot, seed, heading: 0, damage: 0, stall: false, messageTime: 0 };
  const scenes = {
    start: { x: 0, y: CFG.world.floor + CFG.physics.clearance, z: 150, speed: 0,
      pitch: 0, bank: 0, throttle: 0.16, fuel: 100, ringIndex: 0, score: 0, elapsed: 0, gear: true, grounded: true, verticalSpeed: 0,
      camera: { back: 160, above: 68, pitch: -0.16 } },
    play: { x: -35, y: 270, z: 4230, speed: 79, pitch: 0.025, bank: -0.19,
      heading: 0.025, throttle: 0.76, fuel: 73, ringIndex: 3, score: 3630, elapsed: 62, gear: false, grounded: false, verticalSpeed: 1.2 },
    end: { x: 0, y: 79, z: 9820, speed: 44, pitch: -0.035, bank: 0,
      throttle: 0.29, fuel: 42, ringIndex: 8, score: 9840, elapsed: 154, gear: true, grounded: false, verticalSpeed: -2.1 },
  };
  return { ...common, ...scenes[shot] };
}
