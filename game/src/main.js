// Bootstrap and fixed-timestep game loop for Sky Courier: Island Hop.
import { parseSeed, parseShot } from './config.js';
import { buildWorld } from './world.js';
import { FlightSim } from './flight.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { GameAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const seed = parseSeed(window.location.search);
const shotMode = parseShot(window.location.search);
const world = buildWorld(seed);
const sim = new FlightSim(world);
const input = new Input();
const audio = new GameAudio();
const isShot = applyShot(sim, world, shotMode);
if (isShot) sim.state = 'flying';

function resize() { renderer.resize(); }
window.addEventListener('resize', resize); resize();
canvas.addEventListener('pointerdown', () => { audio.ensure(); if (sim.state === 'title') sim.start(); });

let last = performance.now(), acc = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    if (input.takePressed('Enter')) {
      audio.ensure();
      if (sim.state === 'title') sim.start();
      else if (sim.state === 'success' || sim.state === 'crashed') { sim.reset(); sim.start(); }
    }
    if (input.takePressed('KeyP', 'Space')) {
      if (sim.state === 'flying') sim.state = 'paused';
      else if (sim.state === 'paused') sim.state = 'flying';
    }
    if (sim.state === 'paused') { /* frozen */ }
    else if (!isShot) sim.update(STEP, input, audio);
    else {
      // Screenshot scenes are frozen compositions: only the propeller animates.
      sim.propSpin += STEP * 24;
      if (shotMode === 'play') sim.bank = 0.34;
      if (shotMode === 'start') sim.throttle = 0.25;
    }
    input.endFrame();
  }
  renderer.draw(sim, world, shotMode);
}
requestAnimationFrame(frame);
