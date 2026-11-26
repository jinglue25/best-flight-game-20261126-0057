import { CFG } from './config.js';
import { mulberry32, range, smooth } from './random.js';

export function buildWorld(seed = CFG.seed) {
  const rng = mulberry32(seed), phase = rng() * Math.PI * 2;
  const riverX = z => 115 * Math.sin(z / 1100 + 0.5) + 55 * Math.sin(z / 430);
  const runways = [
    { x: 0, z: 480, y: CFG.world.floor, width: CFG.world.runwayWidth, length: CFG.world.runwayLength, number: '36', name: 'ALDER FIELD' },
    { x: 0, z: 10650, y: CFG.world.floor, width: CFG.world.runwayWidth, length: CFG.world.runwayLength, number: '36', name: 'NORTH PASS' },
  ];
  function heightAt(x, z) {
    const valley = Math.abs(x - 75 * Math.sin(z / 1500));
    const rise = Math.pow(Math.max(0, valley - 275) / 1350, 1.25);
    const ridges = 660 + 220 * Math.sin(z / 680 + phase + x / 900) + 130 * Math.sin(z / 270 - x / 510);
    let h = CFG.world.floor + rise * ridges + smooth((valley - 130) / 500) * (18 + 16 * Math.sin(x / 130 + z / 210));
    for (const r of runways) {
      const edge = Math.max(Math.abs(x - r.x) - r.width * 0.7, Math.abs(z - r.z) - r.length * 0.55);
      h = r.y + (h - r.y) * smooth(edge / 180);
    }
    return h;
  }
  const rings = Array.from({ length: CFG.ringCount }, (_, i) => {
    const z = 1550 + i * 1060;
    return { x: Math.sin(i * 1.05) * 215, y: 235 + Math.sin(i * 0.85) * 85, z, radius: 94 };
  });
  const trees = [];
  for (let i = 0; i < 1150; i++) {
    const x = range(rng, -2100, 2100), z = range(rng, -800, 12100), y = heightAt(x, z);
    const onRunway = runways.some(r => Math.abs(x-r.x) < 125 && Math.abs(z-r.z) < r.length/2+110);
    if (y < 740 && Math.abs(x-riverX(z)) > 45 && !onRunway)
      trees.push({ x, y, z, height: range(rng, 17, 43), shade: rng() });
  }
  const buildings = [];
  for (const r of runways) {
    for (let i = 0; i < 4; i++) {
      const x = -160 - (i % 2) * 90, z = r.z - 230 + i * 145;
      buildings.push({ x, y: heightAt(x,z), z, w: range(rng, 30, 49), d: range(rng, 36, 65), h: range(rng, 16, 25) });
    }
  }
  return { seed, phase, heightAt, riverX, rings, runways, trees, buildings };
}
