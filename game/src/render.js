// Render — everything the player sees, drawn on one canvas: the coastal
// circuit (sea, sand, grass, palms, kerbed asphalt, chequered start line,
// boost pads), eight cars told apart by silhouette and colour, tyre marks
// and smoke, and a HUD that stays off the road.
import { CONFIG } from './config.js';
import { RaceState, formatTime } from './race.js';

const PALETTE = {
  grass: '#5da24a',
  grassDark: '#4c8a3d',
  sand: '#e8d39a',
  sea: '#1e7fa8',
  seaDeep: '#14607f',
  asphalt: '#3a3f46',
  asphaltEdge: '#2c3036',
  kerbRed: '#d93b3b',
  kerbWhite: '#f5f1e8',
  lineWhite: '#f5f1e8',
  hudBg: 'rgba(12, 18, 24, 0.82)',
  hudText: '#f5f1e8',
  hudAccent: '#ffb347',
};

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.palms = this.placePalms();
  }

  placePalms() {
    // Palm trees on the grass, kept clear of the asphalt by construction:
    // fixed spots chosen away from the centreline.
    const spots = [
      [90, 180], [260, 150], [420, 140], [640, 150], [900, 150], [1080, 170],
      [1240, 260], [90, 660], [1240, 650], [640, 660], [420, 690], [980, 690],
      [60, 350], [1240, 430], [560, 470], [700, 470], [880, 470],
    ];
    return spots.map(([x, y], i) => ({ x, y, lean: (i % 5) * 0.12 - 0.24, size: 13 + (i % 3) * 2 }));
  }

  drawScene(race) {
    const ctx = this.ctx;
    this.drawBackground(ctx);
    this.drawTrack(ctx);
    this.drawTyreMarks(ctx, race.player);
    this.drawCars(ctx, race);
    this.drawSmoke(ctx, race.player);
    this.drawHud(ctx, race);
    if (race.state === RaceState.MENU) this.drawMenu(ctx, race);
    if (race.state === RaceState.COUNTDOWN) this.drawCountdown(ctx, race);
    if (race.state === RaceState.FINISHED) this.drawResults(ctx, race);
    if (race.announcementTimer > 0 && race.state === RaceState.RACING) {
      this.drawAnnouncement(ctx, race.announcement);
    }
  }

  drawBackground(ctx) {
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    // Grass base with a subtle mow-stripe pattern.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PALETTE.grassDark;
    for (let y = 0; y < H; y += 48) ctx.fillRect(0, y, W, 24);
    // The sea along the south coast, with a sand beach between it and the
    // track's main straight.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, 648, W, 72);
    ctx.fillStyle = PALETTE.seaDeep;
    for (let x = 0; x < W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 668);
      ctx.quadraticCurveTo(x + 22, 660, x + 45, 668);
      ctx.quadraticCurveTo(x + 67, 676, x + 90, 668);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(0, 628, W, 20);
    // Palm trees.
    for (const palm of this.palms) this.drawPalm(ctx, palm);
  }

  drawPalm(ctx, palm) {
    ctx.save();
    ctx.translate(palm.x, palm.y);
    ctx.rotate(palm.lean);
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -16);
    ctx.stroke();
    ctx.fillStyle = '#2f7d33';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 9, -16 + Math.sin(a) * 5, 10, 3.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawTrack(ctx) {
    const t = this.track;
    const pts = t.samples;
    // Asphalt body.
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = CONFIG.trackHalfWidth * 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    // Outer edge line.
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = CONFIG.trackHalfWidth * 2 + 4;
    ctx.globalAlpha = 0.0;
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Centre dashes.
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    ctx.strokeStyle = 'rgba(245,241,232,0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white kerbs on the outside of the two hairpins and the S-bends.
    this.drawKerbRun(ctx, 0.62, 0.72);
    this.drawKerbRun(ctx, 0.30, 0.38);
    // Start/finish chequered line.
    this.drawStartLine(ctx);
    // Boost pads: cyan chevrons across the asphalt.
    for (const pad of t.boostPads) this.drawBoostPad(ctx, pad);
  }

  drawKerbRun(ctx, fromFrac, toFrac) {
    const t = this.track;
    const startIdx = Math.floor(fromFrac * t.count);
    const endIdx = Math.floor(toFrac * t.count);
    for (let i = startIdx; i < endIdx; i += 2) {
      const s = t.samples[i];
      const n = t.samples[(i + 1) % t.count];
      const ang = Math.atan2(n[1] - s[1], n[0] - s[0]);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const seg = Math.floor(i / 2) % 2 === 0;
      ctx.fillStyle = seg ? PALETTE.kerbRed : PALETTE.kerbWhite;
      const ox = s[0] + nx * (CONFIG.trackHalfWidth + 2);
      const oy = s[1] + ny * (CONFIG.trackHalfWidth + 2);
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(ang);
      ctx.fillRect(-4, -CONFIG.kerbWidth / 2, 12, CONFIG.kerbWidth);
      ctx.restore();
    }
  }

  drawStartLine(ctx) {
    const t = this.track;
    const p = t.pointAt(0);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const cell = 8;
    for (let row = -4; row < 4; row++) {
      for (let col = -2; col < 2; col++) {
        const dark = (row + col) % 2 === 0;
        ctx.fillStyle = dark ? '#111' : '#fff';
        const cx = p.x + Math.cos(p.angle) * col * cell + nx * row * cell;
        const cy = p.y + Math.sin(p.angle) * col * cell + ny * row * cell;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.angle);
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
  }

  drawBoostPad(ctx, pad) {
    const t = this.track;
    const p = t.pointAt(t.distanceAt(pad.sampleIndex));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = 'rgba(64, 224, 255, 0.85)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-14 + i * 12, -16);
      ctx.lineTo(-6 + i * 12, -16);
      ctx.lineTo(2 + i * 12, 0);
      ctx.lineTo(-6 + i * 12, 16);
      ctx.lineTo(-14 + i * 12, 16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawTyreMarks(ctx, player) {
    ctx.save();
    for (const mark of player.tyreMarks) {
      ctx.globalAlpha = Math.min(0.55, mark.life * 0.55);
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.arc(mark.x, mark.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSmoke(ctx, player) {
    ctx.save();
    for (const puff of player.smoke) {
      ctx.globalAlpha = Math.max(0, puff.life * 0.4);
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawCars(ctx, race) {
    // Draw the back of the field first so the leader sits on top.
    const sorted = [...race.cars].sort(
      (a, b) => race.totalProgressOf(a) - race.totalProgressOf(b),
    );
    for (const car of sorted) this.drawCar(ctx, car);
  }

  drawCar(ctx, car) {
    const d = car.driver;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const boost = car.boostTimer > 0;
    if (boost) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#40e0ff';
      ctx.beginPath();
      ctx.ellipse(-20, 0, 12, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(1, 2, 17, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#141414';
    const wheelY = car.driver.style === 'open' ? 10 : 8.5;
    for (const [wx, wy] of [[-10, -wheelY], [10, -wheelY], [-10, wheelY], [10, wheelY]]) {
      ctx.fillRect(wx - 4, wy - 2.5, 8, 5);
    }
    // Body by silhouette: coupe, hatch, open-wheeler, tourer.
    ctx.fillStyle = d.colour;
    if (d.style === 'open') {
      ctx.beginPath();
      ctx.moveTo(15, -6);
      ctx.lineTo(8, -9);
      ctx.lineTo(-12, -9);
      ctx.lineTo(-16, -4);
      ctx.lineTo(-16, 4);
      ctx.lineTo(-12, 9);
      ctx.lineTo(8, 9);
      ctx.lineTo(15, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      ctx.ellipse(2, 0, 6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.colour;
      ctx.fillRect(-18, -11, 3, 22);
    } else if (d.style === 'hatch') {
      ctx.beginPath();
      ctx.roundRect(-16, -9, 32, 18, 7);
      ctx.fill();
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      ctx.roundRect(-4, -7, 12, 14, 4);
      ctx.fill();
    } else if (d.style === 'tourer') {
      ctx.beginPath();
      ctx.roundRect(-17, -9.5, 34, 19, 4);
      ctx.fill();
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      ctx.roundRect(-6, -7.5, 14, 15, 3);
      ctx.fill();
      ctx.fillStyle = d.colour;
      ctx.fillRect(-19, -10.5, 3, 21);
    } else {
      // coupe
      ctx.beginPath();
      ctx.moveTo(17, -7);
      ctx.lineTo(10, -9.5);
      ctx.lineTo(-10, -9.5);
      ctx.lineTo(-16, -6);
      ctx.lineTo(-16, 6);
      ctx.lineTo(-10, 9.5);
      ctx.lineTo(10, 9.5);
      ctx.lineTo(17, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      ctx.ellipse(1, 0, 7, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Nose stripe + number.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(10, -2, 5, 4);
    ctx.restore();
  }

  // ---- HUD: top bar, position tower, minimap, speed ----

  drawHud(ctx, race) {
    const W = CONFIG.canvasWidth;
    ctx.save();
    // Top bar.
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(0, 0, W, 52);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.fillRect(0, 52, W, 3);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('CORAL COAST GP', 16, 27);
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`LAP ${race.playerLap}/${CONFIG.totalLaps}`, 430, 27);
    ctx.fillText(`P${race.playerPosition()}/8`, 560, 27);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`TIME ${formatTime(race.raceTime)}`, 730, 27);
    ctx.fillText(`BEST ${formatTime(race.bestLapTime)}`, 920, 27);
    ctx.textAlign = 'right';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = race.player.offTrack ? '#ff9d5c' : PALETTE.hudText;
    ctx.fillText(race.player.offTrack ? 'OFF TRACK!' : 'ON TRACK', W - 16, 27);
    ctx.restore();

    this.drawPositionTower(ctx, race);
    this.drawMinimap(ctx, race);
    this.drawSpeed(ctx, race);
  }

  drawPositionTower(ctx, race) {
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 24, 0.72)';
    ctx.fillRect(10, 66, 196, 8 * 24 + 10);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < race.positions.length; i++) {
      const entry = race.positions[i];
      const y = 66 + 12 + i * 24;
      const isPlayer = entry.car === race.player;
      ctx.fillStyle = entry.driver.colour;
      ctx.fillRect(18, y - 6, 12, 12);
      ctx.fillStyle = isPlayer ? PALETTE.hudAccent : PALETTE.hudText;
      ctx.textAlign = 'left';
      ctx.fillText(`${entry.position}`, 36, y);
      ctx.fillText(entry.driver.name, 56, y);
      ctx.textAlign = 'right';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = '#cfd6da';
      const gap = i === 0 ? 'LEADER' : `+${entry.gapSeconds.toFixed(1)}`;
      ctx.fillText(gap, 198, y);
      ctx.font = 'bold 13px system-ui, sans-serif';
    }
    ctx.restore();
  }

  drawMinimap(ctx, race) {
    const x0 = 12;
    const y0 = 596;
    const w = 190;
    const h = 108;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 24, 0.72)';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = '#8a9299';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const sx = w / CONFIG.canvasWidth;
    const sy = h / CONFIG.canvasHeight;
    const pts = this.track.samples;
    ctx.moveTo(x0 + pts[0][0] * sx, y0 + pts[0][1] * sy);
    for (let i = 1; i < pts.length; i += 4) ctx.lineTo(x0 + pts[i][0] * sx, y0 + pts[i][1] * sy);
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.driver.colour;
      ctx.beginPath();
      ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car === race.player ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (car === race.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CORAL COAST CIRCUIT', x0 + 4, y0 + 11);
    ctx.restore();
  }

  drawSpeed(ctx, race) {
    const W = CONFIG.canvasWidth;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 24, 0.72)';
    ctx.fillRect(W - 178, 596, 168, 108);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`${race.player.speedKmh()}`, W - 66, 640);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.fillText('km/h', W - 24, 640);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6da';
    if (race.player.boostTimer > 0) {
      ctx.fillStyle = '#40e0ff';
      ctx.fillText('BOOST!', W - 24, 676);
    } else if (race.player.drifting) {
      ctx.fillText('DRIFT', W - 24, 676);
    } else {
      ctx.fillText('LAP ' + race.playerLap + ' / ' + CONFIG.totalLaps, W - 24, 676);
    }
    ctx.restore();
  }

  drawAnnouncement(ctx, text) {
    ctx.save();
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.fillText(text, CONFIG.canvasWidth / 2, 150);
    ctx.restore();
  }

  drawCountdown(ctx, race) {
    const cx = CONFIG.canvasWidth / 2;
    const cy = 210;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 24, 0.85)';
    ctx.beginPath();
    ctx.roundRect(cx - 150, cy - 46, 300, 92, 14);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const lx = cx - 70 + i * 70;
      const lit = i < race.lightsLit;
      ctx.beginPath();
      ctx.arc(lx, cy, 26, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ff2e2e' : '#3a1515';
      ctx.fill();
      if (lit) {
        ctx.strokeStyle = '#ff7a7a';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LIGHTS OUT IN...', cx, cy - 62);
    ctx.restore();
  }

  drawMenu(ctx, race) {
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 14, 18, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(12, 18, 24, 0.92)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 330, 96, 660, 480, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudAccent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('CORAL COAST', W / 2, 160);
    ctx.fillText('GRAND PRIX', W / 2, 210);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('3 laps · 8 cars · one coastal circuit', W / 2, 252);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6da';
    ctx.fillText('Hairpins, an S-section and a long seaside straight.', W / 2, 282);
    ctx.fillText('Brake early, drift the hairpins, ride the cyan boost pads.', W / 2, 306);
    // The field, lined up by colour.
    let x = W / 2 - 7 * 36;
    for (const car of race.cars) {
      ctx.save();
      ctx.translate(x, 350);
      ctx.rotate(-Math.PI / 2);
      const fake = { driver: car.driver, boostTimer: 0, x: 0, y: 0, angle: 0 };
      this.drawCar(ctx, fake);
      ctx.restore();
      x += 72;
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → / A D steer · P pause · R restart', W / 2, 410);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 24px system-ui, sans-serif';
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) ctx.fillText('PRESS ENTER OR CLICK TO RACE', W / 2, 470);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#9aa4ab';
    ctx.fillText('You start last. The field stays close — fight for every place.', W / 2, 520);
    ctx.restore();
  }

  drawResults(ctx, race) {
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    const results = race.finalClassification();
    const playerEntry = results.find((r) => r.driver.name === 'YOU');
    ctx.save();
    ctx.fillStyle = 'rgba(8, 14, 18, 0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(12, 18, 24, 0.94)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 300, 70, 600, 540, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudAccent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('RACE RESULTS', W / 2, 128);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(
      playerEntry ? `YOU FINISHED P${playerEntry.position} OF 8` : 'RACE COMPLETE',
      W / 2,
      166,
    );
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6da';
    ctx.fillText(`Total time ${formatTime(race.raceTime)}   ·   Best lap ${formatTime(race.bestLapTime)}`, W / 2, 194);
    ctx.textAlign = 'left';
    ctx.font = '17px system-ui, sans-serif';
    let y = 232;
    for (const r of results) {
      const isPlayer = r.driver.name === 'YOU';
      ctx.fillStyle = isPlayer ? 'rgba(255,179,71,0.18)' : 'transparent';
      ctx.fillRect(W / 2 - 270, y - 18, 540, 30);
      ctx.fillStyle = r.driver.colour;
      ctx.fillRect(W / 2 - 260, y - 7, 14, 14);
      ctx.fillStyle = isPlayer ? PALETTE.hudAccent : PALETTE.hudText;
      ctx.fillText(`${r.position}`, W / 2 - 232, y);
      ctx.fillText(r.driver.name, W / 2 - 200, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#cfd6da';
      ctx.fillText(r.time !== null ? formatTime(r.time) : '—', W / 2 + 260, y);
      ctx.textAlign = 'left';
      y += 32;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('PRESS R TO RACE AGAIN', W / 2, y + 22);
    ctx.restore();
  }
}
