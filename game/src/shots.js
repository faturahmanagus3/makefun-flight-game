// Deterministic screenshot scenes selected with ?shot=start|play|end.
export function applyShot(sim, world, mode) {
  if (!mode) return false;
  sim.state = 'flying';
  if (mode === 'start') {
    sim.throttle = 0.25; sim.message = 'Ready for takeoff - first ring ahead.';
  } else if (mode === 'play') {
    const ring = world.rings[3];
    sim.ringIndex = 3; sim.phase = 'rings'; sim.score = 1800; sim.elapsed = 74;
    sim.x = ring.x - 560; sim.y = ring.y - 660; sim.alt = ring.alt - 30;
    sim.heading = Math.atan2(ring.x - sim.x, ring.y - sim.y);
    sim.speedKt = 112; sim.throttle = 0.72; sim.bank = 0.34; sim.pitch = 0.08; sim.onGround = false; sim.fuel = 68;
    sim.message = 'Ring 4 ahead - bank toward the glow.';
  } else if (mode === 'end') {
    const b = world.runwayB;
    sim.ringIndex = world.rings.length; sim.phase = 'landing'; sim.score = 4800; sim.elapsed = 168;
    sim.x = b.x; sim.y = b.y - 1190; sim.alt = 150; sim.heading = 0;
    sim.speedKt = 74; sim.throttle = 0.32; sim.bank = 0; sim.pitch = -0.04; sim.onGround = false; sim.fuel = 31; sim.vsFpm = -240;
    sim.message = 'On final for North Bay - slow, aligned, gentle.';
  }
  return true;
}
