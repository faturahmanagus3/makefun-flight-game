// Rendering: pseudo-3D projection, terrain, plane, rings, HUD and lit instruments.
import { clamp, headingDeg, angleDelta, lerp } from './config.js';
import { runwayEndpoints } from './world.js';

export class Renderer {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); }
  resize() { this.canvas.width = window.innerWidth; this.canvas.height = window.innerHeight; }
  camTilt(sim) { return sim.onGround ? 0.03 : 0.17; }
  horizonY(sim) {
    const H = this.canvas.height;
    return H * 0.46 + sim.pitch * H * 0.16 - this.camTilt(sim) * H * 1.05;
  }
  project(sim, x, y, alt) {
    const camBack = 150, camUp = 95;
    const fx = Math.sin(sim.heading), fy = Math.cos(sim.heading);
    const rx = fy, ry = -fx;
    const camX = sim.x - fx * camBack, camY = sim.y - fy * camBack, camAlt = sim.alt + camUp;
    const dx = x - camX, dy = y - camY;
    const fwd = dx * fx + dy * fy, right = dx * rx + dy * ry, up = alt - camAlt;
    const W = this.canvas.width, H = this.canvas.height;
    const focal = H * 1.05, horizon = H * 0.46 + sim.pitch * H * 0.16;
    if (fwd < 18) return null;
    const s = focal / fwd;
    // Camera looks slightly down in flight, so the island fills the lower frame.
    const lifted = up + fwd * this.camTilt(sim);
    return { x: W / 2 + right * s, y: horizon - lifted * s - sim.bank * right * s * 0.12, s, fwd };
  }
  poly(points, fill, stroke) {
    const c = this.ctx; if (points.some((p) => !p)) return;
    c.beginPath(); points.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }
  quad(sim, x, y, w, h, rot, alt, fill) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const pts = [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([px,py]) => this.project(sim, x + px*cs - py*sn, y + px*sn + py*cs, alt));
    this.poly(pts, fill);
  }
  disc(sim, x, y, r, alt, fill) {
    const p = this.project(sim, x, y, alt); if (!p) return;
    const c = this.ctx; c.beginPath(); c.ellipse(p.x, p.y, Math.max(1, r * p.s), Math.max(1, r * p.s * 0.42), 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
  }
  draw(sim, world, shotMode) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const horizon = this.horizonY(sim);
    const sky = c.createLinearGradient(0, 0, 0, horizon + 60);
    sky.addColorStop(0, '#7ec3ee'); sky.addColorStop(1, '#dff3ff');
    c.fillStyle = sky; c.fillRect(0, 0, W, horizon + 60);
    c.fillStyle = '#2d7fb8'; c.fillRect(0, horizon + 20, W, H - horizon);
    this.drawTiles(sim, world); this.drawRiverRoads(sim, world); this.drawFeatures(sim, world);
    this.drawRunway(sim, world.runwayA); this.drawRunway(sim, world.runwayB);
    this.drawRings(sim, world); this.drawPlane(sim);
    this.drawHud(sim, world);
    if (sim.state === 'title' && !shotMode) this.drawTitle(sim);
    if (sim.state === 'paused') this.overlay('PAUSED', 'Press P or Space to resume.');
    if (sim.state === 'success') this.drawEnd(sim, true);
    if (sim.state === 'crashed') this.drawEnd(sim, false);
    if (shotMode) this.caption(shotMode);
  }
  drawTiles(sim, world) {
    const items = [];
    for (const t of world.tiles) {
      const p = this.project(sim, t.x + t.s / 2, t.y + t.s / 2, 0);
      if (p && p.fwd < 5200) items.push({ t, fwd: p.fwd });
    }
    items.sort((a, b) => b.fwd - a.fwd);
    for (const { t } of items) {
      const fill = !t.inside ? null : t.beach ? '#e8d189' : t.field >= 0 ? ['#c9b458','#a8c256','#8fbf6a','#d6a94e'][Math.floor(t.field * 4) % 4] : (t.shade > 0.5 ? '#69ad57' : '#5da050');
      if (!fill) continue;
      const pts = [[t.x,t.y],[t.x+t.s,t.y],[t.x+t.s,t.y+t.s],[t.x,t.y+t.s]].map(([x,y]) => this.project(sim, x, y, 0));
      this.poly(pts, fill);
    }
  }
  drawRiverRoads(sim, world) {
    const c = this.ctx;
    const strokePath = (pts, width, color) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = this.project(sim, pts[i].x, pts[i].y, 2), b = this.project(sim, pts[i+1].x, pts[i+1].y, 2);
        if (!a || !b) continue; c.strokeStyle = color; c.lineWidth = Math.max(1, width * a.s); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    };
    strokePath(world.river, 52, '#3f9fd8');
    world.roads.forEach((r) => strokePath(r, 20, '#9a938a'));
  }
  drawFeatures(sim, world) {
    const items = [];
    world.fields.forEach((f) => items.push({ k: 'f', o: f }));
    world.forests.forEach((f) => items.push({ k: 't', o: f }));
    world.blocks.forEach((f) => items.push({ k: 'b', o: f }));
    items.forEach((it) => { const p = this.project(sim, it.o.x, it.o.y, 0); it.fwd = p ? p.fwd : -1; });
    items.filter((i) => i.fwd > 0).sort((a, b) => b.fwd - a.fwd).forEach((it) => {
      if (it.k === 'f') this.quad(sim, it.o.x, it.o.y, it.o.w, it.o.h, it.o.rot, 1, ['#d8bc55','#b7cc62','#93c46d','#e0aa4d'][it.o.hue]);
      else if (it.k === 't') { this.disc(sim, it.o.x, it.o.y, it.o.r, 4, it.o.shade > 0.5 ? '#2f7d3a' : '#3b8a42'); this.disc(sim, it.o.x, it.o.y, it.o.r * 0.6, 16, '#47a04f'); }
      else {
        const top = this.project(sim, it.o.x, it.o.y, it.o.h);
        this.quad(sim, it.o.x, it.o.y, it.o.w, it.o.w * 0.8, 0.3, 2, '#8d857c');
        if (top) { const c = this.ctx; c.fillStyle = ['#d9d2c4','#c8beb0','#e6ddcb'][Math.floor(it.o.shade * 3) % 3]; c.fillRect(top.x - it.o.w * top.s / 2, top.y - 4, Math.max(2, it.o.w * top.s), Math.max(2, it.o.w * top.s * 0.5)); }
      }
    });
  }
  drawRunway(sim, r) {
    const e = runwayEndpoints(r), c = this.ctx;
    this.quad(sim, r.x, r.y, r.width, r.length, r.heading, 3, '#4b4f55');
    this.quad(sim, r.x, r.y, 6, r.length * 0.92, r.heading, 4, '#f5f2e8');
    for (let i = -4; i <= 4; i++) this.quad(sim, r.x + e.fx * i * 95, r.y + e.fy * i * 95, r.width * 0.55, 26, r.heading, 4, '#3d4046');
    const p = this.project(sim, r.x, r.y - r.length / 2 - 60, 4);
    if (p && p.fwd < 4200) { c.fillStyle = '#fff'; c.font = `bold ${Math.max(11, 15 * p.s * 10)}px sans-serif`; c.textAlign = 'center'; }
  }
  drawRings(sim, world) {
    const c = this.ctx;
    world.rings.forEach((ring, i) => {
      if (i < sim.ringIndex) return;
      const active = i === sim.ringIndex;
      const pts = [];
      for (let k = 0; k <= 22; k++) {
        const a = (k / 22) * Math.PI * 2;
        pts.push(this.project(sim, ring.x + Math.cos(a) * ring.r, ring.y, ring.alt + Math.sin(a) * ring.r));
      }
      if (pts.some((p) => !p)) return;
      c.beginPath(); pts.forEach((p, j) => j ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
      c.strokeStyle = active ? '#ffd83d' : 'rgba(120,220,255,0.75)'; c.lineWidth = active ? 7 : 4;
      c.shadowColor = active ? '#ffdf5e' : 'transparent'; c.shadowBlur = active ? 18 : 0; c.stroke(); c.shadowBlur = 0;
    });
  }
  drawPlane(sim) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const cx = W / 2, cy = H * 0.62 + sim.pitch * 22, s = Math.min(W, H) / 560;
    c.save(); c.translate(cx, cy); c.rotate(sim.bank * 0.55); c.scale(s, s);
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(0, 58, 86, 13, 0, 0, Math.PI * 2); c.fill();
    // Wings, tail, fuselage in chase view.
    c.fillStyle = '#e4572e'; c.beginPath(); c.moveTo(-118, 12); c.lineTo(0, -8); c.lineTo(118, 12); c.lineTo(96, 30); c.lineTo(-96, 30); c.closePath(); c.fill();
    c.fillStyle = '#f2a541'; c.beginPath(); c.moveTo(-52, -42); c.lineTo(0, -18); c.lineTo(52, -42); c.lineTo(42, -24); c.lineTo(-42, -24); c.closePath(); c.fill();
    const grad = c.createLinearGradient(0, -70, 0, 42); grad.addColorStop(0, '#fdfdfd'); grad.addColorStop(1, '#b9c6d2');
    c.fillStyle = grad; c.beginPath(); c.ellipse(0, -2, 30, 62, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#224d6b'; c.beginPath(); c.ellipse(0, -34, 17, 24, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e4572e'; c.fillRect(-4, -78, 8, 24);
    // Propeller blur at the nose (bottom in chase view is the tail; blur disc spins at front/top).
    const spin = sim.propSpin;
    c.strokeStyle = 'rgba(30,30,30,0.55)'; c.lineWidth = 4;
    for (let i = 0; i < 3; i++) { const a = spin + i * 2.09; c.beginPath(); c.moveTo(0, -62); c.lineTo(Math.cos(a) * 24, -62 + Math.sin(a) * 24); c.stroke(); }
    c.beginPath(); c.arc(0, -62, 26, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2; c.stroke();
    c.restore();
  }
  panel(x, y, w, h, title) {
    const c = this.ctx; c.fillStyle = 'rgba(10,22,34,0.82)'; c.beginPath(); c.roundRect(x, y, w, h, 10); c.fill();
    c.strokeStyle = 'rgba(140,210,255,0.5)'; c.stroke();
    if (title) { c.fillStyle = '#9fd8ff'; c.font = 'bold 11px sans-serif'; c.textAlign = 'left'; c.fillText(title, x + 10, y + 16); }
  }
  drawHud(sim, world) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const wind = sim.windAt(sim.time);
    // Dashboard strip.
    c.fillStyle = 'rgba(8,16,24,0.88)'; c.fillRect(0, H - 118, W, 118);
    c.fillStyle = '#23384c'; c.fillRect(0, H - 118, W, 3);
    this.panel(14, 14, 238, 118);
    c.fillStyle = '#9fd8ff'; c.font = 'bold 10px sans-serif'; c.textAlign = 'left'; c.fillText('M I S S I O N', 24, 32);
    c.fillStyle = '#fff'; c.font = 'bold 17px sans-serif';
    const phaseName = { takeoff: 'TAKE OFF', rings: 'FLY THE RINGS', landing: 'LAND AT NORTH BAY' }[sim.phase] || sim.phase.toUpperCase();
    c.fillText(phaseName, 24, 56);
    c.font = '13px sans-serif'; c.fillStyle = '#d7ecff';
    c.fillText(`Score  ${sim.score}`, 24, 80);
    c.fillText(`Rings  ${sim.ringIndex} / ${world.rings.length}`, 24, 100);
    c.fillText(`Time  ${Math.floor(sim.elapsed)}s`, 24, 120);
    // Message line.
    c.fillStyle = 'rgba(10,22,34,0.78)'; c.beginPath(); c.roundRect(W / 2 - 330, 14, 660, 34, 8); c.fill();
    c.fillStyle = '#ffe27a'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillText(sim.message || '', W / 2, 36);
    // Readouts bottom.
    const items = [
      ['AIRSPEED', `${Math.round(sim.speedKt)} kt`], ['ALTITUDE', `${Math.max(0, Math.round(sim.alt))} ft`],
      ['HEADING', `${String(Math.round(headingDeg(sim.heading))).padStart(3, '0')} deg`],
      ['VERT SPD', `${Math.round(sim.vsFpm)} fpm`], ['THROTTLE', `${Math.round(sim.throttle * 100)}%`],
      ['WIND', `${Math.round(wind.kt)} kt`],
    ];
    items.forEach((it, i) => {
      const x = 18 + i * 118;
      c.fillStyle = '#8fb9d9'; c.font = 'bold 10px sans-serif'; c.textAlign = 'left'; c.fillText(it[0], x, H - 92);
      c.fillStyle = '#fff'; c.font = 'bold 20px sans-serif'; c.fillText(it[1], x, H - 66);
    });
    // Wind arrow.
    const wx = 18 + 5 * 118 + 62, wy = H - 30;
    c.save(); c.translate(wx, wy); c.rotate(wind.dir - sim.heading); c.fillStyle = '#7ee2a8';
    c.beginPath(); c.moveTo(0, -11); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.restore();
    // Fuel bar.
    c.fillStyle = '#8fb9d9'; c.font = 'bold 10px sans-serif'; c.fillText('FUEL', W - 236, H - 92);
    c.fillStyle = '#31465c'; c.fillRect(W - 236, H - 82, 210, 16);
    c.fillStyle = sim.fuel < 22 ? '#ef5350' : '#66bb6a'; c.fillRect(W - 236, H - 82, 210 * sim.fuel / 100, 16);
    c.fillStyle = '#fff'; c.font = 'bold 13px sans-serif'; c.fillText(`${Math.round(sim.fuel)}%`, W - 236, H - 46);
    if (!sim.onGround && sim.speedKt < 54) { c.fillStyle = '#ff5252'; c.font = 'bold 18px sans-serif'; c.textAlign = 'center'; c.fillText('STALL', W / 2, H - 132); }
    this.drawCompass(sim); this.drawAttitude(sim); this.drawDial(sim, W - 118, H - 196, 52, sim.speedKt / 185, `${Math.round(sim.speedKt)}`, 'KT');
    this.drawRingGuide(sim, world);
  }
  drawCompass(sim) {
    const c = this.ctx, W = this.canvas.width;
    c.fillStyle = 'rgba(10,22,34,0.8)'; c.beginPath(); c.roundRect(W / 2 - 150, 58, 300, 26, 7); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center';
    for (let k = -4; k <= 4; k++) {
      const deg = ((Math.round(headingDeg(sim.heading) / 15) * 15 + k * 15) % 360 + 360) % 360;
      const label = deg % 90 === 0 ? ['N','E','S','W'][deg / 90] : String(deg);
      c.fillText(label, W / 2 + k * 34, 76);
    }
    c.fillStyle = '#ffd83d'; c.beginPath(); c.moveTo(W / 2, 86); c.lineTo(W / 2 - 6, 96); c.lineTo(W / 2 + 6, 96); c.closePath(); c.fill();
  }
  drawAttitude(sim) {
    const c = this.ctx, x = 66, y = this.canvas.height - 196, r = 52;
    c.save(); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip();
    c.translate(x, y); c.rotate(-sim.bank * 0.7);
    const py = sim.pitch * 42;
    c.fillStyle = '#3a9ad9'; c.fillRect(-r, -r + py, r * 2, r * 2);
    c.fillStyle = '#8a5a2b'; c.fillRect(-r, py, r * 2, r * 2);
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r, py); c.lineTo(r, py); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.5;
    [-20, -10, 10, 20].forEach((o) => { c.beginPath(); c.moveTo(-11, py + o); c.lineTo(11, py + o); c.stroke(); });
    c.restore();
    c.strokeStyle = '#cfe8ff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = '#ffd83d'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 20, y); c.lineTo(x - 6, y); c.moveTo(x + 6, y); c.lineTo(x + 20, y); c.stroke();
    c.fillStyle = '#9fd8ff'; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.fillText('ATTITUDE', x, y + r + 14);
  }
  drawDial(sim, x, y, r, frac, value, unit) {
    const c = this.ctx;
    c.fillStyle = '#10222f'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#cfe8ff'; c.lineWidth = 3; c.stroke();
    for (let i = 0; i <= 10; i++) { const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10; c.beginPath(); c.moveTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8)); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
    const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    c.strokeStyle = '#ff7043'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12)); c.stroke();
    c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.textAlign = 'center'; c.fillText(value, x, y + 24);
    c.fillStyle = '#9fd8ff'; c.font = 'bold 9px sans-serif'; c.fillText(unit === 'KT' ? 'SPEED KT' : unit, x, y + r + 14);
  }
  drawRingGuide(sim, world) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const target = sim.phase === 'landing' ? { x: world.runwayB.x, y: world.runwayB.y - world.runwayB.length / 2, alt: 0, label: 'RUNWAY' } : sim.nextRing;
    if (!target || sim.state !== 'flying') return;
    const p = this.project(sim, target.x, target.y, target.alt || 300);
    const dist = Math.round(Math.hypot(sim.x - target.x, sim.y - target.y));
    const bearing = Math.atan2(target.x - sim.x, target.y - sim.y);
    const rel = angleDelta(bearing, sim.heading);
    if (!p || p.x < 30 || p.x > W - 30 || p.y < 60 || p.y > H - 140) {
      const ax = W / 2 + Math.sin(rel) * 150, ay = 150;
      c.save(); c.translate(ax, ay); c.rotate(rel); c.fillStyle = '#ffd83d';
      c.beginPath(); c.moveTo(0, -16); c.lineTo(10, 10); c.lineTo(0, 4); c.lineTo(-10, 10); c.closePath(); c.fill(); c.restore();
      c.fillStyle = '#fff'; c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.fillText(`${target.label || 'RING'} ${dist} m`, ax, ay + 32);
    } else {
      c.fillStyle = '#ffd83d'; c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.fillText(`${dist} m`, p.x, Math.max(122, p.y - 90));
    }
  }
  drawTitle(sim) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    c.fillStyle = 'rgba(6,18,30,0.62)'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 52px sans-serif'; c.fillText('SKY COURIER', W / 2, H * 0.28);
    c.fillStyle = '#ffd83d'; c.font = 'bold 24px sans-serif'; c.fillText('I S L A N D   H O P', W / 2, H * 0.28 + 38);
    c.fillStyle = '#e8f4ff'; c.font = '17px sans-serif';
    const lines = [
      'Take off from South Field, fly every glowing ring in order, then land gently at North Bay.',
      'W / S - throttle up / down        Arrow Down / Up - pull up / push down (pitch)',
      'Arrow Left / Right or A / D - bank and turn        B - brake on the ground',
      'P or Space - pause        Enter - start / restart        Mouse click - start',
      'Rotate past 62 kt. Below 54 kt airborne you stall. Watch fuel and wind.',
    ];
    lines.forEach((l, i) => c.fillText(l, W / 2, H * 0.44 + i * 28));
    c.fillStyle = '#ffd83d'; c.font = 'bold 20px sans-serif'; c.fillText('Press ENTER or click to start', W / 2, H * 0.72);
  }
  overlay(title, sub) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    c.fillStyle = 'rgba(6,18,30,0.55)'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.textAlign = 'center'; c.fillText(title, W / 2, H / 2);
    c.font = '17px sans-serif'; c.fillText(sub, W / 2, H / 2 + 34);
  }
  drawEnd(sim, ok) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    c.fillStyle = 'rgba(6,18,30,0.66)'; c.beginPath(); c.roundRect(W / 2 - 270, H / 2 - 150, 540, 300, 14); c.fill();
    c.strokeStyle = ok ? '#7ee2a8' : '#ff8a80'; c.stroke();
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 34px sans-serif';
    c.fillText(ok ? 'DELIVERY COMPLETE' : 'FLIGHT FAILED', W / 2, H / 2 - 96);
    c.font = '16px sans-serif'; c.fillStyle = '#d7ecff';
    if (ok) {
      const b = sim.breakdown();
      const rows = [`Rings: ${sim.ringIndex} flown - ${b.rings} pts`, `Landing quality - ${b.landing} pts`, `Time bonus - ${b.time} pts`, `Touchdown: ${Math.round(sim.touchdown.speed)} kt, ${Math.round(sim.touchdown.vs)} fpm`];
      rows.forEach((r, i) => c.fillText(r, W / 2, H / 2 - 52 + i * 28));
      c.fillStyle = '#ffd83d'; c.font = 'bold 24px sans-serif'; c.fillText(`TOTAL SCORE  ${b.total}`, W / 2, H / 2 + 78);
    } else {
      c.fillText(sim.failReason || 'The flight ended early.', W / 2, H / 2 - 44);
      c.fillText(`Rings flown: ${sim.ringIndex}   Score so far: ${sim.score}`, W / 2, H / 2);
    }
    c.fillStyle = '#fff'; c.font = 'bold 17px sans-serif'; c.fillText('Press ENTER to fly again', W / 2, H / 2 + 122);
  }
  caption(mode) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    c.fillStyle = 'rgba(6,18,30,0.72)'; c.beginPath(); c.roundRect(W / 2 - 170, H - 152, 340, 28, 7); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center';
    c.fillText({ start: 'Lined up on South Field', play: 'Chasing the ring course', end: 'Final approach - North Bay' }[mode], W / 2, H - 133);
  }
}
