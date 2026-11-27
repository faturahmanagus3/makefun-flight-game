// World generation: island tiles, fields, forests, town, river, roads, runways and the ring course.
import { WORLD } from './config.js';
import { mulberry32, rngRange, rngInt } from './random.js';

function pointInIsland(x, y, wobble) {
  const d = Math.hypot(x, y);
  const ang = Math.atan2(y, x);
  const edge = WORLD.islandRadius + Math.sin(ang * 3 + wobble) * 220 + Math.sin(ang * 7 + wobble * 2) * 110;
  return d < edge;
}
export function runwayEndpoints(r) {
  const fx = Math.sin(r.heading), fy = Math.cos(r.heading);
  return { tail: { x: r.x - fx * r.length / 2, y: r.y - fy * r.length / 2 }, head: { x: r.x + fx * r.length / 2, y: r.y + fy * r.length / 2 }, fx, fy, rx: fy, ry: -fx };
}
export function distanceToRunway(r, x, y) {
  const e = runwayEndpoints(r);
  const dx = x - r.x, dy = y - r.y;
  const along = dx * e.fx + dy * e.fy, across = dx * e.rx + dy * e.ry;
  return { along, across, onStrip: Math.abs(across) <= r.width / 2 + 14 && Math.abs(along) <= r.length / 2 };
}
export function buildWorld(seed) {
  const rng = mulberry32(seed * 7919 + 13);
  const wobble = rng() * 6;
  const tiles = [];
  for (let gx = -WORLD.size / 2; gx < WORLD.size / 2; gx += WORLD.tile) {
    for (let gy = -WORLD.size / 2; gy < WORLD.size / 2; gy += WORLD.tile) {
      const cx = gx + WORLD.tile / 2, cy = gy + WORLD.tile / 2;
      const inside = pointInIsland(cx, cy, wobble);
      const beach = inside && !pointInIsland(cx * 1.16, cy * 1.16, wobble);
      const shade = rng();
      tiles.push({ x: gx, y: gy, s: WORLD.tile, inside, beach, shade, field: inside && rng() < 0.16 ? rng() : -1 });
    }
  }
  const forests = [], fields = [], blocks = [];
  for (let i = 0; i < 90; i++) {
    const x = rngRange(rng, -2300, 2300), y = rngRange(rng, -2300, 2300);
    if (pointInIsland(x, y, wobble)) forests.push({ x, y, r: rngRange(rng, 55, 150), shade: rng() });
  }
  for (let i = 0; i < 26; i++) {
    const x = rngRange(rng, -2100, 2100), y = rngRange(rng, -2100, 2100);
    if (pointInIsland(x, y, wobble)) fields.push({ x, y, w: rngRange(rng, 220, 460), h: rngRange(rng, 160, 340), rot: rng() * Math.PI, hue: rngInt(rng, 0, 3) });
  }
  // Town of little blocks near the island centre.
  for (let bx = -3; bx <= 3; bx++) for (let by = -2; by <= 2; by++) {
    if (rng() < 0.18) continue;
    blocks.push({ x: 180 + bx * 120 + rngRange(rng, -22, 22), y: 120 + by * 120 + rngRange(rng, -22, 22), w: rngRange(rng, 52, 84), h: rngRange(rng, 40, 110), shade: rng() });
  }
  const river = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; river.push({ x: -2100 + t * 3600 + Math.sin(t * 9 + seed) * 260, y: -1500 + t * 3300 }); }
  const roads = [
    [{ x: WORLD.runwayA.x, y: WORLD.runwayA.y }, { x: 0, y: -600 }, { x: 180, y: 120 }, { x: WORLD.runwayB.x, y: WORLD.runwayB.y }],
    [{ x: -1800, y: 500 }, { x: 180, y: 120 }, { x: 1900, y: -300 }],
  ];
  // Ring course: from south runway, weaving over town and river, to north runway.
  const rings = [];
  const base = [
    [-900, -700, 520], [-350, 150, 700], [450, 650, 820], [1150, 250, 760],
    [1550, 950, 880], [900, 1450, 700], [300, 1150, 620], [1050, 1050, 560],
  ];
  base.forEach((b, i) => rings.push({ x: b[0] + rngRange(rng, -90, 90), y: b[1] + rngRange(rng, -90, 90), alt: b[2] + rngRange(rng, -60, 60), r: 120, index: i }));
  return { seed, wobble, tiles, forests, fields, blocks, river, roads, rings, runwayA: WORLD.runwayA, runwayB: WORLD.runwayB };
}
export function isOverIsland(world, x, y) { return pointInIsland(x, y, world.wobble); }
