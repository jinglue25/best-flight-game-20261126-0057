export const CFG = Object.freeze({
  title: 'Ridgeline Run', seed: 74291, ringCount: 8,
  world: { length: 11200, halfWidth: 2600, grid: 150, drawDistance: 6500, near: 10, runwayLength: 960, runwayWidth: 100, floor: 32 },
  camera: { back: 118, above: 44, focal: 0.91, horizon: 0.39 },
  physics: {
    gravity: 9.81, maxSpeed: 125, cruiseSpeed: 87, stallSpeed: 31,
    takeoffSpeed: 39, landingSpeed: 56, safeSink: 3.5, safeHeading: 0.19,
    throttleRate: 0.25, fuelBurn: 0.22, bankMax: 0.88, pitchMax: 0.4,
    pitchRate: 0.52, response: 2.8, turnRate: 0.53, groundDrag: 0.016,
    clearance: 3, maxDt: 0.035, missionTime: 230,
  },
  scoring: { ring: 1000, timeBonus: 12, landing: 2500 },
  colors: {
    skyTop: '#163b60', skyBottom: '#b7d4cf', haze: '#a6bdba',
    grass: '#60724e', grassLight: '#73855c', rock: '#7b8581', snow: '#e0e8df',
    river: '#338e9e', riverLight: '#65b8be', runway: '#343e42',
    hud: '#b8f8e2', muted: '#7faaa7', amber: '#ffd480', red: '#ff7869',
    ring: '#81ffdc', ringInactive: '#9cbaa6',
  },
});
