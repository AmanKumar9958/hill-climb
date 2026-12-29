import { getTerrainHeight } from "./terrain";
import { MAPS } from "./config";

const SCALE = 48;

export function renderGame(ctx, width, height, state, camera, controls = {}) {
  const map = MAPS[state.mapId] || MAPS.countryside;

  const targetX = state.chassis.x + 3.5;
  const targetY = state.chassis.y + 0.8;
  camera.x += (targetX - camera.x) * 0.12;
  camera.y += (targetY - camera.y) * 0.1;

  const toScreenX = (wx) => (wx - camera.x) * SCALE + width * 0.35;
  const toScreenY = (wy) => height * 0.62 - (wy - camera.y) * SCALE;
  const nowSec = performance.now() / 1000;

  // 1. Sky
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, map.skyTop);
  sky.addColorStop(1, map.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // 2. Sky Details (Stars & Earth on Moon, Sun/Clouds on Countryside & Desert)
  if (map.id === "moon") {
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    for (let i = 0; i < 45; i++) {
      const sx = (((i * 97 - camera.x * 3) % width) + width) % width;
      const sy = ((i * 53) % Math.max(120, height * 0.55)) + 16;
      const r = i % 3 === 0 ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const ex = width * 0.78;
    const ey = 110;
    ctx.fillStyle = "#2563eb";
    ctx.beginPath();
    ctx.arc(ex, ey, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(ex - 9, ey - 6, 12, 0, Math.PI * 2);
    ctx.arc(ex + 10, ey + 8, 9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    if (map.id === "desert") {
      ctx.fillStyle = "rgba(254, 240, 138, 0.9)";
      ctx.beginPath();
      ctx.arc(width * 0.8, 105, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle =
      map.id === "desert"
        ? "rgba(255, 247, 237, 0.55)"
        : "rgba(255, 255, 255, 0.78)";
    for (let i = -1; i < 8; i++) {
      const cx =
        (((i * 260 - camera.x * 10) % (width + 320)) + (width + 320)) %
        (width + 320) -
        160;
      const cy = 75 + (i % 3) * 42;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.arc(cx + 26, cy - 8, 32, 0, Math.PI * 2);
      ctx.arc(cx + 56, cy, 24, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Distant Hills
  ctx.fillStyle = map.farHillColor;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let sx = 0; sx <= width + 40; sx += 40) {
    const worldApprox = sx * 0.012 + camera.x * 0.18;
    const hy =
      height * 0.68 - Math.sin(worldApprox) * 55 - Math.cos(worldApprox * 0.5) * 30;
    ctx.lineTo(sx, hy);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // 4. Main Drivable Terrain
  for (const chunk of state.chunks) {
    const pts = chunk.points;
    if (pts.length < 2) continue;

    ctx.beginPath();
    ctx.moveTo(toScreenX(pts[0].x), toScreenY(pts[0].y));
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(toScreenX(pts[i].x), toScreenY(pts[i].y));
    }
    ctx.lineTo(toScreenX(pts[pts.length - 1].x), height + 100);
    ctx.lineTo(toScreenX(pts[0].x), height + 100);
    ctx.closePath();
    ctx.fillStyle = map.dirtColor;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(toScreenX(pts[0].x), toScreenY(pts[0].y));
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(toScreenX(pts[i].x), toScreenY(pts[i].y));
    }
    ctx.strokeStyle = map.surfaceColor;
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  // 5. Distance Signs & Checkpoints
  const firstSign = Math.max(50, Math.floor((camera.x - 15) / 50) * 50);
  const lastSign = Math.ceil((camera.x + 25) / 50) * 50;
  for (let m = firstSign; m <= lastSign; m += 50) {
    const sx = toScreenX(m);
    const sy = toScreenY(getTerrainHeight(m, map.id));
    const isCheckpoint = m % 200 === 0;

    if (isCheckpoint) {
      const passed = state.bestRunDistance >= m;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 95);
      ctx.stroke();

      ctx.fillStyle = passed ? "#22c55e" : "#2563eb";
      ctx.fillRect(sx, sy - 95, 76, 30);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(sx, sy - 95, 76, 30);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(`CP ${m}m`, sx + 38, sy - 76);
    } else {
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 44);
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2;
      ctx.fillRect(sx - 24, sy - 66, 48, 22);
      ctx.strokeRect(sx - 24, sy - 66, 48, 22);

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(`${m}m`, sx, sy - 51);
    }
  }

  // 6. Coins
  for (const coin of state.coins) {
    if (coin.collected) continue;
    const sx = toScreenX(coin.x);
    if (sx < -40 || sx > width + 40) continue;
    const bob = Math.sin(nowSec * 4 + coin.x) * 4;
    const sy = toScreenY(coin.y) + bob;

    const r = coin.value >= 100 ? 17 : 14;
    ctx.fillStyle = coin.value >= 100 ? "#f59e0b" : "#facc15";
    ctx.strokeStyle = "#92400e";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#78350f";
    ctx.font = "bold 11px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(coin.value), sx, sy + 0.5);
  }
  ctx.textBaseline = "alphabetic";

  // 7. Fuel Cans
  for (const can of state.fuelCans) {
    if (can.collected) continue;
    const sx = toScreenX(can.x);
    if (sx < -60 || sx > width + 60) continue;
    const bob = Math.sin(nowSec * 5 + can.x) * 4;
    const sy = toScreenY(can.y) + bob;

    ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
    ctx.beginPath();
    ctx.arc(sx, sy, 28 + Math.sin(nowSec * 6) * 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#991b1b";
    ctx.fillRect(sx - 10, sy - 24, 14, 6);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(sx + 6, sy - 25, 7, 7);

    ctx.fillStyle = "#dc2626";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx - 16, sy - 18, 32, 36, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fef08a";
    ctx.font = "bold 10px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("FUEL", sx, sy + 4);
  }

  // 8. Vehicle & Character
  const carSX = toScreenX(state.chassis.x);
  const carSY = toScreenY(state.chassis.y);
  const rearSX = toScreenX(state.rearWheel.x);
  const rearSY = toScreenY(state.rearWheel.y);
  const frontSX = toScreenX(state.frontWheel.x);
  const frontSY = toScreenY(state.frontWheel.y);
  const isDriverDown = state.isOut && state.outTitle === "DRIVER DOWN";

  if (state.vehicleId === "bicycle") {
    drawBicycleVehicle(ctx, {
      carSX,
      carSY,
      rearSX,
      rearSY,
      frontSX,
      frontSY,
      state,
      isDriverDown,
    });
  } else {
    const rearMountSX = toScreenX(state.rearMount.x);
    const rearMountSY = toScreenY(state.rearMount.y);
    const frontMountSX = toScreenX(state.frontMount.x);
    const frontMountSY = toScreenY(state.frontMount.y);

    drawJeepVehicle(ctx, {
      carSX,
      carSY,
      rearSX,
      rearSY,
      frontSX,
      frontSY,
      rearMountSX,
      rearMountSY,
      frontMountSX,
      frontMountSY,
      state,
      isDriverDown,
    });
  }

  // 9. Dirt / Sand / Moon Dust & Exhaust Puffs
  if (!camera.particles) camera.particles = [];

  if (!state.isOut && controls.gas && state.fuel > 0) {
    if (state.rearWheel.grounded && Math.random() < 0.75) {
      camera.particles.push({
        x: state.rearWheel.x - 0.3,
        y: state.rearWheel.y - state.rearWheel.radius + 0.1,
        vx: -2.5 - Math.random() * 3.5,
        vy: 1.5 + Math.random() * 2.5,
        r: 3 + Math.random() * 3,
        color:
          Math.random() < 0.5 ? map.particleColors[0] : map.particleColors[1],
        life: 0.45,
        maxLife: 0.45,
        gravity: map.id === "moon" ? 3 : 9,
      });
    }
    // Exhaust smoke only for Jeep (bicycles have no tailpipe!)
    if (state.exhaustPos && Math.random() < 0.4) {
      camera.particles.push({
        x: state.exhaustPos.x,
        y: state.exhaustPos.y,
        vx: -1.6 - Math.random() * 1.2,
        vy: 0.7 + Math.random() * 0.9,
        r: 5 + Math.random() * 4,
        color: "rgba(226, 232, 240, 0.7)",
        life: 0.55,
        maxLife: 0.55,
        gravity: -1.2,
      });
    }
  }

  for (const pt of camera.particles) {
    pt.life -= 1 / 60;
    pt.x += pt.vx * (1 / 60);
    pt.y += pt.vy * (1 / 60);
    pt.vy -= pt.gravity * (1 / 60);

    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(toScreenX(pt.x), toScreenY(pt.y), pt.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  camera.particles = camera.particles.filter((pt) => pt.life > 0);

  // 10. Floating Bonus Popups
  for (const p of state.popups) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    const px = toScreenX(p.x);
    const py = toScreenY(p.y);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "900 18px system-ui";
    ctx.textAlign = "center";
    ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
    ctx.lineWidth = 4;
    ctx.strokeText(p.text, px, py);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, px, py);
    ctx.restore();
  }
}

/* ==================== JEEP DRAWING ==================== */
function drawJeepVehicle(ctx, info) {
  const {
    carSX,
    carSY,
    rearSX,
    rearSY,
    frontSX,
    frontSY,
    rearMountSX,
    rearMountSY,
    frontMountSX,
    frontMountSY,
    state,
    isDriverDown,
  } = info;

  // Control arms
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(carSX, carSY + 6);
  ctx.lineTo(rearSX, rearSY);
  ctx.moveTo(carSX, carSY + 6);
  ctx.lineTo(frontSX, frontSY);
  ctx.stroke();

  // Tall yellow coil springs
  drawCoilSpring(ctx, rearMountSX, rearMountSY, rearSX, rearSY);
  drawCoilSpring(ctx, frontMountSX, frontMountSY, frontSX, frontSY);

  ctx.save();
  ctx.translate(carSX, carSY);
  ctx.rotate(-state.chassis.angle);

  // Driver seated inside jeep (matches physics headOffset -0.3, 1.18)
  drawCharacter(ctx, state.characterId, -0.3 * SCALE, -1.18 * SCALE, isDriverDown, false);

  // Roll cage bar
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-1.1 * SCALE, -0.35 * SCALE);
  ctx.lineTo(-0.85 * SCALE, -1.0 * SCALE);
  ctx.lineTo(0.45 * SCALE, -1.0 * SCALE);
  ctx.lineTo(0.8 * SCALE, -0.35 * SCALE);
  ctx.stroke();

  // Red jeep body
  ctx.fillStyle = "#dc2626";
  ctx.strokeStyle = "#7f1d1d";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-1.85 * SCALE, -0.42 * SCALE, 3.7 * SCALE, 0.84 * SCALE, 10);
  ctx.fill();
  ctx.stroke();

  // Stripe + headlight
  ctx.fillStyle = "#facc15";
  ctx.fillRect(-1.6 * SCALE, -0.05 * SCALE, 3.2 * SCALE, 0.14 * SCALE);
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(1.65 * SCALE, -0.25 * SCALE, 0.2 * SCALE, 0.25 * SCALE);

  ctx.restore();

  drawJeepWheel(ctx, rearSX, rearSY, state.rearWheel.radius * SCALE, state.rearWheel.angle);
  drawJeepWheel(ctx, frontSX, frontSY, state.frontWheel.radius * SCALE, state.frontWheel.angle);
}

/* ==================== BICYCLE DRAWING ==================== */
function drawBicycleVehicle(ctx, info) {
  const { carSX, carSY, rearSX, rearSY, frontSX, frontSY, state, isDriverDown } = info;

  // Draw thin spoked bicycle wheels first so the frame sits cleanly over the axles
  drawBikeWheel(ctx, rearSX, rearSY, state.rearWheel.radius * SCALE, state.rearWheel.angle);
  drawBikeWheel(ctx, frontSX, frontSY, state.frontWheel.radius * SCALE, state.frontWheel.angle);

  // Helper: convert local bike coordinates to world screen points
  const cos = Math.cos(-state.chassis.angle);
  const sin = Math.sin(-state.chassis.angle);
  const pt = (lx, ly) => ({
    x: carSX + (lx * cos - ly * sin) * SCALE,
    y: carSY + (lx * sin + ly * cos) * SCALE,
  });

  const crank = pt(-0.08, 0.42);     // Bottom bracket (pedals)
  const seatTop = pt(-0.34, -0.32);  // Saddle post top
  const headTube = pt(0.62, -0.34);  // Front steering tube
  const handleBar = pt(0.55, -0.62); // Handlebars

  // Chain (rear hub to crank)
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rearSX, rearSY);
  ctx.lineTo(crank.x, crank.y);
  ctx.stroke();

  // Front fork (headTube to front axle)
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(frontSX, frontSY);
  ctx.lineTo(headTube.x, headTube.y);
  ctx.lineTo(handleBar.x, handleBar.y);
  ctx.stroke();

  // Main sporty cyan diamond frame
  ctx.strokeStyle = "#06b6d4";
  ctx.lineWidth = 6;
  ctx.lineJoin = "round";
  ctx.beginPath();
  // Rear triangle
  ctx.moveTo(rearSX, rearSY);
  ctx.lineTo(seatTop.x, seatTop.y);
  ctx.lineTo(crank.x, crank.y);
  ctx.lineTo(rearSX, rearSY);
  // Front triangle
  ctx.moveTo(seatTop.x, seatTop.y);
  ctx.lineTo(headTube.x, headTube.y);
  ctx.lineTo(crank.x, crank.y);
  ctx.stroke();

  // Seat & Handlebar grips + Character in local bike space
  ctx.save();
  ctx.translate(carSX, carSY);
  ctx.rotate(-state.chassis.angle);

  // Saddle
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(-0.56 * SCALE, -0.46 * SCALE, 0.44 * SCALE, 0.14 * SCALE, 4);
  ctx.fill();

  // Handlebar grip
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0.45 * SCALE, -0.62 * SCALE);
  ctx.lineTo(0.68 * SCALE, -0.66 * SCALE);
  ctx.stroke();

  // Spinning pedal crank + leg animation
  const pedalAngle = -state.rearWheel.angle * 0.65;
  const pedalX = -0.08 * SCALE + Math.cos(pedalAngle) * 11;
  const pedalY = 0.42 * SCALE + Math.sin(pedalAngle) * 11;

  // Rider leg reaching down to the spinning pedal
  ctx.strokeStyle = state.characterId === "santa" ? "#b91c1c" : "#1e3a8a";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-0.24 * SCALE, -0.45 * SCALE);
  ctx.lineTo(pedalX, pedalY);
  ctx.stroke();

  // Rider arm reaching forward to handlebars
  ctx.strokeStyle = state.characterId === "santa" ? "#dc2626" : "#1d4ed8";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-0.12 * SCALE, -0.86 * SCALE);
  ctx.lineTo(0.55 * SCALE, -0.63 * SCALE);
  ctx.stroke();

  // Character seated on bicycle (matches physics headOffset -0.12, 1.28)
  drawCharacter(ctx, state.characterId, -0.12 * SCALE, -1.28 * SCALE, isDriverDown, true);

  // Crank gear & spinning pedal bar
  ctx.fillStyle = "#e2e8f0";
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-0.08 * SCALE, 0.42 * SCALE, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-0.08 * SCALE, 0.42 * SCALE);
  ctx.lineTo(pedalX, pedalY);
  ctx.stroke();

  ctx.restore();
}

/* ==================== CHARACTER DRAWING (RACER & SANTA) ==================== */
function drawCharacter(ctx, characterId, headX, headY, isDriverDown, isBike) {
  const torsoTop = headY + 0.24 * SCALE;
  const torsoH = isBike ? 0.56 * SCALE : 0.54 * SCALE;

  if (characterId === "santa") {
    // Red Santa Coat
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.roundRect(headX - 0.27 * SCALE, torsoTop, 0.54 * SCALE, torsoH, 6);
    ctx.fill();

    // White fur vertical coat trim
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(headX + 0.04 * SCALE, torsoTop, 0.1 * SCALE, torsoH);

    // Black belt + gold buckle
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(headX - 0.27 * SCALE, torsoTop + torsoH * 0.58, 0.54 * SCALE, 0.11 * SCALE);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(headX + 0.02 * SCALE, torsoTop + torsoH * 0.56, 0.14 * SCALE, 0.15 * SCALE);

    // Face
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(headX, headY, 0.27 * SCALE, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheek & eye
    ctx.fillStyle = "#fb7185";
    ctx.beginPath();
    ctx.arc(headX + 0.14 * SCALE, headY + 0.02 * SCALE, 0.05 * SCALE, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(headX + 0.12 * SCALE, headY - 0.06 * SCALE, 0.035 * SCALE, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy White Beard
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(headX + 0.08 * SCALE, headY + 0.16 * SCALE, 0.19 * SCALE, 0, Math.PI * 2);
    ctx.arc(headX + 0.22 * SCALE, headY + 0.14 * SCALE, 0.13 * SCALE, 0, Math.PI * 2);
    ctx.arc(headX - 0.04 * SCALE, headY + 0.15 * SCALE, 0.14 * SCALE, 0, Math.PI * 2);
    ctx.fill();

    // Red Santa Hat (swept back)
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(headX - 0.26 * SCALE, headY - 0.14 * SCALE);
    ctx.quadraticCurveTo(
      headX - 0.1 * SCALE,
      headY - 0.56 * SCALE,
      headX - 0.48 * SCALE,
      headY - 0.34 * SCALE
    );
    ctx.lineTo(headX + 0.26 * SCALE, headY - 0.14 * SCALE);
    ctx.closePath();
    ctx.fill();

    // White fur hat brim
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(headX - 0.3 * SCALE, headY - 0.22 * SCALE, 0.6 * SCALE, 0.12 * SCALE, 6);
    ctx.fill();

    // White Pom-Pom at tip of Santa hat
    ctx.beginPath();
    ctx.arc(headX - 0.48 * SCALE, headY - 0.32 * SCALE, 0.1 * SCALE, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic Racer: Blue racing suit + red helmet
    ctx.fillStyle = "#1d4ed8";
    ctx.beginPath();
    ctx.roundRect(headX - 0.24 * SCALE, torsoTop, 0.48 * SCALE, torsoH, 5);
    ctx.fill();

    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(headX, headY, 0.27 * SCALE, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(headX, headY - 0.04 * SCALE, 0.28 * SCALE, Math.PI, Math.PI * 2);
    ctx.fill();

    // Goggle visor
    ctx.fillStyle = "#e0f2fe";
    ctx.fillRect(headX + 0.06 * SCALE, headY - 0.11 * SCALE, 0.2 * SCALE, 0.1 * SCALE);
  }

  // Red impact halo if Driver Down happened
  if (isDriverDown) {
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(headX, headY, 0.44 * SCALE, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/* ==================== WHEELS & SPRINGS ==================== */
function drawJeepWheel(ctx, sx, sy, radiusPx, angle) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-angle);

  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx * 0.56, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * radiusPx * 0.56, Math.sin(a) * radiusPx * 0.56);
    ctx.stroke();
  }

  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx * 0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBikeWheel(ctx, sx, sy, radiusPx, angle) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-angle);

  // Outer rubber tire ring
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx - 3.5, 0, Math.PI * 2);
  ctx.stroke();

  // Inner metallic rim
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx - 7.5, 0, Math.PI * 2);
  ctx.stroke();

  // 8 thin wire spokes
  ctx.strokeStyle = "rgba(226, 232, 240, 0.85)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (radiusPx - 8), Math.sin(a) * (radiusPx - 8));
    ctx.stroke();
  }

  // Center hub
  ctx.fillStyle = "#06b6d4";
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCoilSpring(ctx, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const coils = 6;
  const coilWidth = 9;
  const pad = Math.min(8, len * 0.15);
  const usableLen = Math.max(4, len - pad * 2);

  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x1 + ux * pad, y1 + uy * pad);

  for (let i = 1; i <= coils * 2; i++) {
    const t = i / (coils * 2);
    const dist = pad + t * usableLen;
    const side = i === coils * 2 ? 0 : i % 2 === 1 ? coilWidth : -coilWidth;
    ctx.lineTo(x1 + ux * dist + px * side, y1 + uy * dist + py * side);
  }
  ctx.stroke();
}