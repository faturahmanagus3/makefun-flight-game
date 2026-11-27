// Flight physics and the mission state machine: takeoff, rings, landing, scoring.
import { FLIGHT } from './config.js';
import { clamp, angleDelta } from './config.js';
import { distanceToRunway, isOverIsland } from './world.js';
import { mulberry32 } from './random.js';

export class FlightSim {
  constructor(world) {
    this.world = world;
    this.windRng = mulberry32(world.seed * 31 + 7);
    this.reset();
  }
  reset() {
    const a = this.world.runwayA;
    this.x = a.x; this.y = a.y - a.length / 2 + 90; this.alt = 0; this.heading = a.heading;
    this.speedKt = 0; this.throttle = 0; this.pitch = 0; this.bank = 0; this.vsFpm = 0;
    this.onGround = true; this.fuel = FLIGHT.startFuel; this.time = 0; this.elapsed = 0;
    this.ringIndex = 0; this.score = 0; this.ringTimes = [];
    this.phase = 'takeoff'; this.state = 'title'; this.message = 'Throttle up with W and roll down the runway.';
    this.windDir = this.windRng() * Math.PI * 2; this.windKt = 4 + this.windRng() * 6;
    this.touchdown = null; this.failReason = ''; this.propSpin = 0;
  }
  start() { if (this.state === 'title') { this.state = 'flying'; this.message = 'Rolling. Rotate past 62 kt with the Down arrow.'; } }
  get nextRing() { return this.world.rings[this.ringIndex] || null; }
  windAt(t) {
    const dir = this.windDir + Math.sin(t * 0.05) * 0.35;
    const kt = this.windKt + Math.sin(t * 0.11 + 1.7) * 2.2;
    return { dir, kt };
  }
  fail(reason) { this.state = 'crashed'; this.failReason = reason; }
  update(dt, input, audio) {
    if (this.state !== 'flying') { this.propSpin += dt * (2 + this.throttle * 20); return; }
    this.elapsed += dt; this.time += dt;
    this.throttle = clamp(this.throttle + input.throttleInput * dt * 0.55, 0, 1);
    const targetBank = input.bankInput * 0.95;
    this.bank += (targetBank - this.bank) * Math.min(1, dt * 5);
    const targetPitch = input.pitchInput * 0.55;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 4.5);
    this.propSpin += dt * (3 + this.throttle * 42);
    // Airspeed: thrust minus drag and pitch load.
    let accel = this.throttle * FLIGHT.maxThrustKtPerSec - this.speedKt * 0.055 - this.pitch * 10;
    if (this.onGround && input.brake) accel -= FLIGHT.brakeKtPerSec;
    if (this.onGround) accel -= 1.2;
    this.speedKt = clamp(this.speedKt + accel * dt, 0, FLIGHT.maxKt);
    this.fuel = Math.max(0, this.fuel - dt * FLIGHT.fuelPerSecAtFull * (0.25 + this.throttle));
    if (this.fuel <= 0) this.throttle = 0;
    // Banked turn.
    if (!this.onGround) this.heading += this.bank * dt * (0.55 + this.speedKt / 220);
    else if (this.speedKt > 8) this.heading += input.bankInput * dt * 0.25;
    // Vertical: lift versus stall.
    const stall = !this.onGround && this.speedKt < FLIGHT.stallKt;
    if (this.onGround) {
      this.vsFpm = 0;
      if (this.speedKt >= FLIGHT.rotateKt && this.pitch > 0.18) {
        this.onGround = false; this.phase = this.ringIndex < this.world.rings.length ? 'rings' : 'landing';
        this.message = 'Airborne! Chase the glowing ring.';
      }
    } else {
      const lift = clamp((this.speedKt - 38) / 70, 0, 1.25);
      // A stall sinks hard but recoverably: dive (push pitch down) and add power to climb out.
      let vs = this.pitch * FLIGHT.climbFpmAtFull * lift - (stall ? 760 : 90) + (this.throttle - 0.45) * 260;
      if (stall && this.pitch < -0.2) vs += 420; // nose-down recovery bonus
      if (stall) this.message = 'STALL - push the nose down and add power!';
      this.vsFpm += (vs - this.vsFpm) * Math.min(1, dt * 2.4);
      this.alt += (this.vsFpm / 60) * dt * 3.2; // world units read as feet on the HUD scale
    }
    // Move along heading, with a gentle wind drift.
    const wind = this.windAt(this.time);
    const spd = this.speedKt * 1.55;
    this.x += (Math.sin(this.heading) * spd + Math.sin(wind.dir) * wind.kt * 0.7) * dt;
    this.y += (Math.cos(this.heading) * spd + Math.cos(wind.dir) * wind.kt * 0.7) * dt;
    if (audio) audio.setEngine(this.onGround && this.speedKt < 2 ? 0.12 : this.throttle, !this.onGround);
    this.checkRing(audio);
    this.checkGround(audio);
    if (this.fuel <= 0 && !this.onGround && this.alt < 260 && this.phase !== 'landing') this.message = 'Fuel empty - glide for the north runway!';
  }
  checkRing(audio) {
    const ring = this.nextRing; if (!ring || this.onGround) return;
    const d = Math.hypot(this.x - ring.x, this.y - ring.y);
    const da = Math.abs(this.alt - ring.alt);
    if (d < ring.r + 40 && da < 150) {
      this.score += 600; this.ringIndex++; this.ringTimes.push(this.elapsed);
      if (audio) audio.ring();
      if (this.ringIndex >= this.world.rings.length) { this.phase = 'landing'; this.message = 'All rings done! Line up on North Bay runway, slow and gentle.'; }
      else this.message = `Ring ${this.ringIndex}/${this.world.rings.length} - next ring lit ahead.`;
    }
  }
  checkGround(audio) {
    if (this.onGround) {
      const a = distanceToRunway(this.world.runwayA, this.x, this.y);
      const b = distanceToRunway(this.world.runwayB, this.x, this.y);
      if (!a.onStrip && !b.onStrip && this.speedKt > 4) this.fail('You rolled off the runway and dug in.');
      if (Math.abs(this.x) > 3400 || Math.abs(this.y) > 3400) this.fail('You ran out of island on the ground roll.');
      return;
    }
    if (this.alt > 0) return;
    this.alt = 0;
    const b = distanceToRunway(this.world.runwayB, this.x, this.y);
    const a = distanceToRunway(this.world.runwayA, this.x, this.y);
    const onStrip = b.onStrip || a.onStrip;
    const strip = b.onStrip ? this.world.runwayB : this.world.runwayA;
    if (!onStrip) { this.fail(isOverIsland(this.world, this.x, this.y) ? 'You came down in the terrain short of a runway.' : 'You ditched in the sea.'); if (audio) audio.crash(); return; }
    const align = Math.abs(angleDelta(this.heading, strip.heading));
    const hard = this.vsFpm < -620, fast = this.speedKt > 92;
    if (align > 0.42) { this.fail('Touchdown badly misaligned with the runway.'); if (audio) audio.crash(); return; }
    if (hard) { this.fail('Hard touchdown - the gear collapsed.'); if (audio) audio.crash(); return; }
    if (fast) { this.fail('Touched down far too fast and overran.'); if (audio) audio.crash(); return; }
    if (this.phase !== 'landing' && strip === this.world.runwayA) { this.onGround = true; this.message = 'Back on South Field. Take off again and fly the rings.'; return; }
    if (this.phase !== 'landing') { this.onGround = true; this.message = 'Early landing at North Bay - fly the rings first next run.'; this.state = 'success'; this.touchdown = { align, speed: this.speedKt, vs: this.vsFpm, early: true }; return; }
    const quality = Math.max(0, 1 - align / 0.42) * 900 + Math.max(0, 1 - Math.abs(this.vsFpm) / 620) * 900 + Math.max(0, 1 - Math.abs(this.speedKt - 68) / 45) * 700;
    const timeBonus = Math.max(0, 900 - Math.floor(this.elapsed) * 2);
    this.touchdown = { align, speed: this.speedKt, vs: this.vsFpm, quality: Math.round(quality), timeBonus };
    this.score += Math.round(quality) + timeBonus;
    this.state = 'success'; this.onGround = true;
    if (audio) audio.success();
  }
  breakdown() {
    const rings = this.ringIndex * 600;
    return { rings, landing: this.touchdown && !this.touchdown.early ? this.touchdown.quality : 0, time: this.touchdown && !this.touchdown.early ? this.touchdown.timeBonus : 0, total: this.score };
  }
}
