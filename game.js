"use strict";

const holes = makeLevels();

const canvas = document.querySelector("#green");
const ctx = canvas.getContext("2d");
const WORLD_WIDTH = 900;
const WORLD_HEIGHT = 600;
const landscape = document.createElement("canvas");
const scenery = landscape.getContext("2d");
const liveStatus = document.querySelector("#status");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const view = { width: 0, height: 0, scale: 1, density: 1, pixelsX: 1, pixelsY: 1, portrait: false };
let controls = [];
let pressedControl;
let result;
let notice;

const BALL_RADIUS = 9;
const CUP_RADIUS = 14;
const MAX_PULL = 152;
const MIN_POWER = .035;
const BUMPER_RADIUS = 7;
const BUMPER_HALF_LENGTH = 39;
const BASE_MAX_SPEED = 760;
const FULL_POWER_BOOST = 175;
const STEP = 1 / 120;
const PUTTING_RADIUS = 74;
const FRINGE_WIDTH = 22;
const SAND_TRACK_FADE_SECONDS = 4;
const scores = Array(holes.length).fill(null);
const fadingSandTracks = [];
let sandTracks = new Map();
const ball = { x: 0, y: 0, vx: 0, vy: 0 };
let holeIndex;
let hole;
let strokes;
let phase;
let aiming;
let keyboardAim;
let shotStart;
let holeMenuOpen = false;
let shotDevices = [];
let effects = [];
let terminalEffect;
let pools = [];
let courseClip;
let motionTime = 0;
let ballSpin = 0;
let ballHeading = 0;
let onSand;
let skyPhase = 0;
let skyOrigin = 0;
let skyTween = 1;

function roundTrackEdge(corners) {
  const outline = [];
  for (let i = 0; i < corners.length; i++) {
    const [x, y] = corners[i];
    const [previousX, previousY] = corners[(i + corners.length - 1) % corners.length];
    const [nextX, nextY] = corners[(i + 1) % corners.length];
    const incoming = Math.hypot(previousX - x, previousY - y);
    const outgoing = Math.hypot(nextX - x, nextY - y);
    const trim = Math.min(62, incoming * .46, outgoing * .46);
    const startX = x + (previousX - x) * trim / incoming;
    const startY = y + (previousY - y) * trim / incoming;
    const endX = x + (nextX - x) * trim / outgoing;
    const endY = y + (nextY - y) * trim / outgoing;

    // Use one sampled curve for both the drawn rail and its collision surface.
    const steps = 10;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const a = (1 - t) ** 2;
      const b = 2 * t * (1 - t);
      const c = t ** 2;
      outline.push([a * startX + b * x + c * endX, a * startY + b * y + c * endY]);
    }
  }
  return outline;
}

function makeHazard(x, y, rx, ry, angle, anchors) {
  // Sample each hand-shaped curve once. Rendering and rules use the same boundary.
  const outline = [];
  const count = anchors.length;
  for (let i = 0; i < count; i++) {
    const previous = anchors[(i + count - 1) % count];
    const start = anchors[i];
    const end = anchors[(i + 1) % count];
    const next = anchors[(i + 2) % count];
    for (let step = 0; step < 8; step++) {
      const t = step / 8;
      const point = start.map((value, axis) => {
        const before = previous[axis];
        const after = end[axis];
        const beyond = next[axis];
        return value + .5 * t * ((after - before) + t *
          ((2 * before - 5 * value + 4 * after - beyond) +
            t * (3 * value - before - 3 * after + beyond)));
      });
      outline.push([point[0] * rx, point[1] * ry]);
    }
  }
  const xs = outline.map(point => point[0]);
  const ys = outline.map(point => point[1]);
  return {
    x, y, angle, outline, cos: Math.cos(angle), sin: Math.sin(angle),
    bounds: { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
  };
}

function hazardLocal(point, hazard) {
  const dx = point.x - hazard.x;
  const dy = point.y - hazard.y;
  return { x: dx * hazard.cos + dy * hazard.sin, y: dy * hazard.cos - dx * hazard.sin };
}

function insideHazard(point, hazard) {
  const { x, y } = hazardLocal(point, hazard);
  const { left, right, top, bottom } = hazard.bounds;
  if (x < left || x > right || y < top || y > bottom) return false;

  let inside = false;
  const edge = hazard.outline;
  for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
    const [ax, ay] = edge[j];
    const [bx, by] = edge[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

function sandDepth(point, bunker) {
  const { x, y } = hazardLocal(point, bunker);
  const points = bunker.outline;
  let nearestSquared = Infinity;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    const dx = bx - ax;
    const dy = by - ay;
    const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const squared = (x - ax - dx * along) ** 2 + (y - ay - dy * along) ** 2;
    nearestSquared = Math.min(nearestSquared, squared);
  }
  return Math.sqrt(nearestSquared);
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function nearestEdge(point) {
  let inside = false;
  let nearest;
  let bestDistance = Infinity;
  for (let i = 0; i < hole.edge.length; i++) {
    const [ax, ay] = hole.edge[i];
    const [bx, by] = hole.edge[(i + 1) % hole.edge.length];
    if ((ay > point.y) !== (by > point.y) && point.x < ax + (bx - ax) * (point.y - ay) / (by - ay)) {
      inside = !inside;
    }
    const dx = bx - ax;
    const dy = by - ay;
    const fraction = Math.max(0, Math.min(1, ((point.x - ax) * dx + (point.y - ay) * dy) / (dx * dx + dy * dy)));
    const x = ax + dx * fraction;
    const y = ay + dy * fraction;
    const squaredDistance = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (squaredDistance < bestDistance) {
      bestDistance = squaredDistance;
      nearest = { x, y, dx, dy };
    }
  }
  return { ...nearest, inside, distance: Math.sqrt(bestDistance) };
}

function setScreenTransform(context) {
  context.setTransform(view.pixelsX, 0, 0, view.pixelsY, 0, 0);
}

function applyWorldTransform(context) {
  context.translate(view.width / 2, view.height / 2);
  if (view.portrait) context.rotate(Math.PI / 2);
  context.scale(view.scale, view.scale);
  context.translate(-WORLD_WIDTH / 2, -WORLD_HEIGHT / 2);
}

function drawLandscape() {
  if (!view.width || !view.height) return;
  scenery.resetTransform();
  scenery.clearRect(0, 0, landscape.width, landscape.height);
  setScreenTransform(scenery);
  applyWorldTransform(scenery);
  paintCourse(scenery, hole, holeIndex);
}

function fitViewport() {
  const { width, height } = canvas.getBoundingClientRect();
  const density = Math.min(window.devicePixelRatio || 1, 2);
  if (width === view.width && height === view.height && density === view.density) return;
  view.width = width;
  view.height = height;
  view.density = density;
  view.portrait = height > width;
  view.scale = view.portrait
    ? Math.min(width / 550, height / WORLD_WIDTH)
    : Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
  canvas.width = Math.round(width * view.density);
  canvas.height = Math.round(height * view.density);
  view.pixelsX = width ? canvas.width / width : density;
  view.pixelsY = height ? canvas.height / height : density;
  landscape.width = canvas.width;
  landscape.height = canvas.height;
  if (aiming) resetAim();
  pressedControl = null;
  prepareSky(width, height);
  drawLandscape();
  draw();
}

function screenPoint(point) {
  const x = (point.x - WORLD_WIDTH / 2) * view.scale;
  const y = (point.y - WORLD_HEIGHT / 2) * view.scale;
  return {
    x: view.width / 2 + (view.portrait ? -y : x),
    y: view.height / 2 + (view.portrait ? x : y)
  };
}

function worldPoint(point) {
  const x = (point.x - view.width / 2) / view.scale;
  const y = (point.y - view.height / 2) / view.scale;
  return {
    x: WORLD_WIDTH / 2 + (view.portrait ? y : x),
    y: WORLD_HEIGHT / 2 + (view.portrait ? -x : y)
  };
}

function drawBumper(rail) {
  ctx.save();
  ctx.translate(rail.x, rail.y);
  ctx.rotate(rail.angle);
  const width = 2 * (BUMPER_HALF_LENGTH + BUMPER_RADIUS);
  panel(-width / 2 + 2, -BUMPER_RADIUS + 3, width, 2 * BUMPER_RADIUS, "#153f2c82", null, 5);
  const rubber = ctx.createLinearGradient(0, -BUMPER_RADIUS, 0, BUMPER_RADIUS);
  rubber.addColorStop(0, "#ff7776");
  rubber.addColorStop(.66, "#f9485e");
  rubber.addColorStop(1, "#ca254a");
  panel(-width / 2, -BUMPER_RADIUS, width, 2 * BUMPER_RADIUS, rubber, "#271f2b", 5, 2.4);
  ctx.fillStyle = "#ffed9d";
  ctx.fillRect(-BUMPER_HALF_LENGTH + 7, -3.4, 2 * BUMPER_HALF_LENGTH - 14, 1.8);
  for (const x of [-BUMPER_HALF_LENGTH, BUMPER_HALF_LENGTH]) {
    ctx.beginPath();
    ctx.arc(x, 0, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe479";
    ctx.fill();
  }
  ctx.restore();
}

function drawPullTrail(aim) {
  const length = aim.power * MAX_PULL;
  if (length <= BALL_RADIUS) return;

  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(aim.angle + Math.PI);

  const fade = ctx.createLinearGradient(0, 0, length, 0);
  fade.addColorStop(0, "#ffffff00");
  fade.addColorStop(Math.min(.62, BALL_RADIUS / length), "#fffffff0");
  fade.addColorStop(.72, "#ffffff65");
  fade.addColorStop(1, "#ffffff00");
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.moveTo(0, -4.8);
  ctx.quadraticCurveTo(length * .4, -3.6, length, 0);
  ctx.quadraticCurveTo(length * .4, 3.6, 0, 4.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const effectLooks = {
  launch: { stroke: "#f2e8c8", spread: 18, sparks: 3 },
  boost: { stroke: "#ffe16e", spread: 29, sparks: 8 },
  fan: { stroke: "#b7f9ff", spread: 23, sparks: 5 },
  wall: { stroke: "#ecdfb6", spread: 21, sparks: 4 },
  bumper: { stroke: "#ffcf84", spread: 26, sparks: 6 },
  sand: { stroke: "#e8d0a6", spread: 26, sparks: 13 },
  water: { stroke: "#d3f4ec", spread: 38, sparks: 14 },
  cup: { stroke: "#fff1ad", spread: 27, sparks: 6 }
};

function drawImpact(effect) {
  const { x, y, kind, angle, strength } = effect;
  const progress = effect.time / effect.duration;
  const eased = 1 - (1 - progress) ** 2;
  const { stroke, spread, sparks } = effectLooks[kind];

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = (1 - progress) * .78;
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;
  ctx.lineWidth = kind === "water" ? 1.9 : 1.5;
  if (kind !== "sand") {
    const rings = kind === "water" ? 3 : 1;
    for (let i = 0; i < rings; i++) {
      const radius = 7 + (eased - i * .20) * spread * strength;
      if (radius <= 0) continue;
      ctx.beginPath();
      ctx.arc(0, 0, reducedMotion.matches ? 16 : radius, 0, Math.PI * 2);
      ctx.stroke();
      if (reducedMotion.matches) break;
    }
  }

  if (!reducedMotion.matches) {
    if (kind === "sand") {
      const cloudX = -Math.cos(angle) * eased * 12 * strength;
      const cloudY = -Math.sin(angle) * eased * 12 * strength - 2;
      const radius = 3 + eased * 11 * strength;
      const dust = ctx.createRadialGradient(cloudX, cloudY, 0, cloudX, cloudY, radius);
      dust.addColorStop(0, "#eddbb773");
      dust.addColorStop(1, "#eddbb700");
      ctx.fillStyle = dust;
      ctx.fillRect(cloudX - radius, cloudY - radius, radius * 2, radius * 2);
      ctx.fillStyle = stroke;
    }
    for (let i = 0; i < sparks; i++) {
      const directed = kind === "launch" || kind === "sand";
      const ray = directed ? angle + Math.PI + (i / Math.max(1, sparks - 1) - .5) * 1.6 : i * 2.399 + angle;
      const travel = eased * spread * strength * (.54 + (i % 4) * .17);
      const lift = Math.sin(Math.PI * progress) * (kind === "water" ? 15 : kind === "sand" ? 7 * strength : 4);
      const size = (i % 3 === 0 ? 2.6 : 1.65) * (1 - progress * .6);
      ctx.beginPath();
      ctx.arc(Math.cos(ray) * travel, Math.sin(ray) * travel - lift, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBall() {
  if (phase === "sunk" || phase === "splash") return;
  const progress = phase === "dropping" ? sinkProgress() : 0;
  const x = ball.x + (hole.cup.x - ball.x) * progress;
  const y = ball.y + (hole.cup.y - ball.y) * progress;
  const radius = BALL_RADIUS * (1 - .93 * progress);

  ctx.beginPath();
  ctx.ellipse(x + 2, y + 4, radius + .8, radius * .76, .24, 0, Math.PI * 2);
  ctx.fillStyle = "#193f305f";
  ctx.fill();
  const paint = ctx.createRadialGradient(x - radius * .35, y - radius * .45, 0, x, y, radius * 1.1);
  paint.addColorStop(0, "#fffef4");
  paint.addColorStop(.66, "#fafff4");
  paint.addColorStop(1, "#b9dbee");
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.lineWidth = Math.min(1.35, radius * .2);
  ctx.strokeStyle = "#203943";
  ctx.stroke();

  if (radius < 4) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ballHeading);
  ctx.fillStyle = "#848d753e";
  const spin = reducedMotion.matches ? 0 : ballSpin;
  for (const offset of [-1.12, -.56, 0, .56, 1.12]) {
    const longitude = ((offset - spin) % 2.8 + 4.2) % 2.8 - 1.4;
    for (const latitude of [-.58, -.2, .2, .58]) {
      if (longitude ** 2 + latitude ** 2 > 1.25) continue;
      ctx.beginPath();
      ctx.ellipse(Math.sin(longitude) * radius * .86, latitude * radius, .57 + .21 * Math.cos(longitude), .66, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function sinkProgress() {
  if (reducedMotion.matches) return 1;
  return 1 - (1 - Math.min(1, terminalEffect.time / terminalEffect.duration)) ** 2;
}

function drawFlag() {
  const { x, y } = screenPoint(hole.cup);
  const still = reducedMotion.matches;
  const scoreTime = result?.achievement ? result.age : phase === "dropping" ? 0 : Infinity;
  const kick = !still && scoreTime < 1.2 ? Math.exp(-scoreTime * 3.5) : 0;
  const tilt = kick ? .17 * Math.sin(scoreTime * 22) * kick : 0;
  const breeze = still ? 0 : motionTime;
  const tip = still ? 0 : 2 * Math.sin(motionTime * 2.4) + 3.5 * kick;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(view.scale, view.scale);
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(36 + tilt * 30, 16);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#29341e60";
  ctx.stroke();
  ctx.rotate(tilt);

  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.quadraticCurveTo(-tilt * 19, -30, 0, -54);
  ctx.lineWidth = 4.3;
  ctx.strokeStyle = "#28342b";
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#fff4c8";
  ctx.stroke();

  function clothEdge(span, lower) {
    const wave = span * (Math.sin(span * 8 - breeze * (5 + kick * 2)) * (2.45 + kick * 3.2) +
      tip * span + (lower ? -.8 : 0));
    return { x: 1 + 32 * span, y: (lower ? -36 : -53) + wave };
  }

  const segments = 14;
  const cloth = ctx.createLinearGradient(1, 0, 33, 0);
  const root = clothEdge(0, false);
  ctx.beginPath();
  ctx.moveTo(root.x, root.y);
  for (let i = 0; i <= segments; i++) {
    const span = i / segments;
    const top = clothEdge(span, false);
    ctx.lineTo(top.x, top.y);
    const shade = 57 + 5 * Math.cos(span * 8 - breeze * (5 + kick * 2));
    cloth.addColorStop(span, "hsl(355 93% " + shade + "%)");
  }
  for (let i = segments; i >= 0; i--) {
    const bottom = clothEdge(i / segments, true);
    ctx.lineTo(bottom.x, bottom.y);
  }
  ctx.closePath();
  ctx.fillStyle = cloth;
  ctx.fill();
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = "#341a2e";
  ctx.stroke();
  ctx.restore();

  if (result?.achievement && !still && result.age < .85) drawScoreTag(x, y);
}

function drawScoreTag(x, y) {
  const age = result.age;
  const rise = 16 * (1 - Math.exp(-age * 7));
  const label = result.achievement;
  const position = Math.max(78, Math.min(view.width - 78, x));
  const labelY = Math.max(77, y - 68 * view.scale - rise);
  ctx.save();
  ctx.globalAlpha = Math.min(1, .48 + age * 8, (.85 - age) / .28);
  ctx.font = "800 12px system-ui";
  const width = ctx.measureText(label).width + 26;
  arcadePlate(position - width / 2, labelY - 13, width, 26, "#ffe275", 7);
  text(label, position, labelY, "800 12px system-ui", "#17212a", "center");
  ctx.restore();
}

function draw() {
  if (!view.width || !view.height) return;
  setScreenTransform(ctx);
  paintSky(ctx, view.width, view.height, reducedMotion.matches ? 0 : motionTime, skyPhase);
  const shade = ctx.createLinearGradient(0, 0, 0, view.height);
  shade.addColorStop(0, "#17232c78");
  shade.addColorStop(Math.min(126 / view.height, .34), "#14233600");
  shade.addColorStop(Math.max(1 - 126 / view.height, .66), "#14233600");
  shade.addColorStop(1, "#17232c60");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, view.width, view.height);

  // The cached course uses the same physical pixels as the live ball and effects.
  ctx.resetTransform();
  ctx.drawImage(landscape, 0, 0);
  setScreenTransform(ctx);
  ctx.save();
  applyWorldTransform(ctx);
  ctx.save();
  ctx.clip(courseClip);
  paintPondMotion(ctx, pools, motionTime, reducedMotion.matches);
  for (const item of hole.devices) {
    drawCourseDevice(ctx, item, reducedMotion.matches ? 0 : motionTime);
  }
  if (hole.bumper) drawBumper(hole.bumper);
  for (const { tracks, age } of fadingSandTracks) {
    const remaining = 1 - age / SAND_TRACK_FADE_SECONDS;
    paintSandTracks(ctx, tracks, remaining * remaining * (3 - 2 * remaining));
  }
  paintSandTracks(ctx, sandTracks);
  ctx.restore();
  const aim = phase === "ready" ? aiming?.shot ?? keyboardAim : null;
  if (aim) drawPullTrail(aim);
  for (const effect of effects) drawImpact(effect);
  drawBall();

  ctx.restore();
  drawFlag();
  drawHud(aim?.power ?? 0);
}

function text(label, x, y, font, color = "#fff8e4", align = "left", maxWidth) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y, maxWidth);
}

function panel(x, y, width, height, fill, border, radius = 10, borderWidth = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (border) {
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
}

function arcadePlate(x, y, width, height, fill, radius = 9) {
  panel(x + 1, y + 4, width, height, "#17232c", null, radius);
  panel(x, y, width, height, fill, "#17232c", radius, 2.4);
}

function control(id, label, x, y, width, action, selected = false, primary = false) {
  const height = 44;
  controls.push({ id, x, y, width, height, action });
  const red = primary || id === "restart";
  const fill = red ? "#da2549" : selected ? "#e4fa6c" : "#212d37";
  arcadePlate(x, y, width, height, fill);
  text(label, x + width / 2, y + height / 2, "800 13px system-ui", selected && !red ? "#17232c" : "#fffbeb", "center");
}

function toggleSound() {
  gameSound.toggle();
  announce(gameSound.muted ? "Sound muted." : "Sound on.");
  draw();
}

function drawHud(power) {
  const { width, height } = view;
  const compact = width < 550;
  const inset = compact ? 14 : 26;
  const footerY = height - inset - 44;
  controls = [];

  const holeLabel = "HOLE " + String(holeIndex + 1).padStart(2, "0") + " / " + String(holes.length).padStart(2, "0");
  panel(inset, inset - 2, 101, 23, "#202b35", "#13232a", 7, 2);
  text(holeLabel, inset + 50.5, inset + 10, "850 10px system-ui", "#ffe87d", "center");
  ctx.save();
  ctx.shadowColor = "#192939";
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 1.5;
  text(hole.name, inset, inset + 40, (compact ? "850 24" : "850 33") + "px system-ui",
    "#fffae7", "left", width - 2 * inset - 118);
  ctx.restore();

  const scoreWidth = compact ? 112 : 139;
  const scoreX = width - inset - scoreWidth;
  arcadePlate(scoreX, inset, scoreWidth, 49, "#fcf6d1");
  ctx.fillStyle = "#b7bca2";
  ctx.fillRect(scoreX + scoreWidth * .54, inset + 9, 1, 31);
  text("SHOTS LEFT", scoreX + scoreWidth * .27, inset + 13, "850 9px system-ui", "#344b43", "center");
  text("PAR", scoreX + scoreWidth * .77, inset + 13, "850 9px system-ui", "#344b43", "center");
  text(hole.limit - strokes, scoreX + scoreWidth * .27, inset + 34, "900 22px system-ui", "#202b35", "center");
  text(hole.par, scoreX + scoreWidth * .77, inset + 34, "900 22px system-ui", "#202b35", "center");

  if (result) drawResult();
  else if (holeMenuOpen) drawHoleMenu();
  const soundY = result || holeMenuOpen ? footerY : inset + 58;
  control("sound", gameSound.muted ? "Unmute" : "Mute", width - inset - 84, soundY, 84, toggleSound, gameSound.muted);
  if (result || holeMenuOpen) return;

  control("holes", "Holes", inset, footerY, 82, () => {
    holeMenuOpen = true;
    resetAim();
    draw();
  });
  control("restart", "↻  Restart", width - inset - 98, footerY, 98, () => loadHole(holeIndex));

  const messageY = compact ? footerY - 23 : footerY + 22;
  if (power > 0) {
    const meterWidth = 112;
    const percent = Math.round(power * 100);
    arcadePlate(width / 2 - 70, messageY - 17, 140, 33, "#202b35", 8);
    text("POWER " + percent + "%", width / 2, messageY - 7, "850 11px system-ui", "#fff8df", "center");
    panel((width - meterWidth) / 2, messageY + 4, meterWidth, 5, "#48535a", null, 3);
    panel((width - meterWidth) / 2, messageY + 4, Math.max(1, meterWidth * power), 5, "#e0f76a", null, 3);
  } else if (notice) {
    ctx.font = "650 12px system-ui";
    const span = Math.min(ctx.measureText(notice).width + 24, compact ? width - 28 : width - 350);
    panel((width - span) / 2, messageY - 13, span, 26, "#1b2a35e8", "#2d4045", 8);
    text(notice, width / 2, messageY, "650 12px system-ui", "#fff8df", "center", span - 16);
  }
}

function drawHoleMenu() {
  const { width, height } = view;
  const panelWidth = Math.min(344, width - 28);
  const x = (width - panelWidth) / 2;
  const y = (height - 225) / 2;
  ctx.fillStyle = "#142736ac";
  ctx.fillRect(0, 0, width, height);
  arcadePlate(x, y, panelWidth, 225, "#fff0b0", 14);
  text("Choose a hole", width / 2, y + 29, "850 23px system-ui", "#202b35", "center");
  const cell = (panelWidth - 30) / 5;
  for (const [index] of holes.entries()) {
    const label = String(index + 1) + (scores[index] === null ? "" : " ✓");
    control("hole-" + index, label, x + 15 + index % 5 * cell, y + 55 + Math.floor(index / 5) * 51,
      cell - 5, () => loadHole(index), index === holeIndex);
  }
  control("close-holes", "Back", width / 2 - 42, y + 168, 84, () => {
    holeMenuOpen = false;
    draw();
  });
}

function drawResult() {
  const { width, height } = view;
  const progress = reducedMotion.matches ? 1 : Math.min(1, Math.max(0, (result.age - .43) / .29));
  if (!progress) return;
  const ease = 1 - (1 - progress) ** 3;
  const cardWidth = Math.min(350, width - 28);
  const cardY = (height - 170) / 2 + 14 * (1 - ease);
  ctx.save();
  ctx.globalAlpha = progress;
  ctx.fillStyle = "#142b2196";
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = ease;
  arcadePlate((width - cardWidth) / 2, cardY, cardWidth, 170, "#fff0b0", 14);
  text(result.title, width / 2, cardY + 37, "900 30px system-ui", "#202b35", "center", cardWidth - 22);
  text(result.summary, width / 2, cardY + 75, "700 14px system-ui", "#455242", "center", cardWidth - 22);
  control("advance", result.action, width / 2 - 87, cardY + 105, 174, advance, false, true);
  ctx.restore();
}

function announce(message) {
  liveStatus.textContent = message;
}

function resetAim() {
  if (aiming && canvas.hasPointerCapture(aiming.id)) canvas.releasePointerCapture(aiming.id);
  aiming = null;
  keyboardAim = null;
}

function loadHole(index) {
  if (index !== holeIndex) {
    skyOrigin = skyPhase;
    skyTween = 0;
    if (reducedMotion.matches) {
      skyPhase = holes[index].sky;
      skyTween = 1;
    }
  }
  holeIndex = index;
  hole = holes[index];
  strokes = 0;
  phase = "ready";
  result = null;
  holeMenuOpen = false;
  shotDevices = [];
  pressedControl = null;
  effects = [];
  terminalEffect = null;
  pools = pondMotion(hole);
  courseClip = outline(hole.edge);
  ballSpin = 0;
  ballHeading = 0;
  onSand = null;
  sandTracks.clear();
  fadingSandTracks.length = 0;
  notice = hole.hint;
  Object.assign(ball, hole.tee, { vx: 0, vy: 0 });
  resetAim();
  announce("Hole " + (index + 1) + ", " + hole.name + ". " + hole.limit + " shots available. " + notice);
  drawLandscape();
  draw();
}

function sinkBall() {
  phase = "sunk";
  if (scores[holeIndex] === null || strokes < scores[holeIndex]) scores[holeIndex] = strokes;
  const order = holes.map((_, offset) => (holeIndex + 1 + offset) % holes.length);
  const next = order.find(index => scores[index] === null);
  const finished = next === undefined;
  const total = scores.reduce((sum, score) => sum + score, 0);
  const par = holes.reduce((sum, level) => sum + level.par, 0);
  const relative = strokes - hole.par;
  const labels = { "-2": "Eagle!", "-1": "Birdie!", 0: "Par!", 1: "Bogey!" };

  const achievement = strokes === 1 ? "Hole in one!" : labels[relative] ?? "Holed out!";
  result = {
    next,
    age: 0,
    achievement,
    title: finished ? "Course complete" : achievement,
    summary: finished
      ? total + " total strokes · Course par " + par
      : strokes + (strokes === 1 ? " stroke" : " strokes") + " · Par " + hole.par,
    action: finished ? "Play another round" : "Next hole"
  };
  announce(result.title + " " + result.summary + ". Press Enter to " + result.action.toLowerCase() + ".");
}

function advance() {
  if (result.retry) {
    loadHole(holeIndex);
    return;
  }
  if (result.next === undefined) scores.fill(null);
  loadHole(result.next ?? 0);
}

function launchVelocity(aim) {
  // The shallow start to the curve gives short drags more room for adjustment.
  const power = aim.power;
  const speed = BASE_MAX_SPEED * (.38 * power + .62 * power ** 1.5) + FULL_POWER_BOOST * power ** 4;
  return { vx: Math.cos(aim.angle) * speed, vy: Math.sin(aim.angle) * speed };
}

function nearestOnBumper(point, rail) {
  const dx = Math.cos(rail.angle);
  const dy = Math.sin(rail.angle);
  const along = (point.x - rail.x) * dx + (point.y - rail.y) * dy;
  const clamped = Math.max(-BUMPER_HALF_LENGTH, Math.min(BUMPER_HALF_LENGTH, along));
  return { x: rail.x + dx * clamped, y: rail.y + dy * clamped, along };
}

function bounce(body, nx, ny, restitution) {
  const approach = body.vx * nx + body.vy * ny;
  if (approach >= 0) return false;
  body.vx -= (1 + restitution) * approach * nx;
  body.vy -= (1 + restitution) * approach * ny;
  return true;
}

function pushOff(body, point, radius, restitution) {
  const gap = distance(body, point);
  if (gap >= radius || gap === 0) return false;
  const nx = (body.x - point.x) / gap;
  const ny = (body.y - point.y) / gap;
  body.x = point.x + radius * nx;
  body.y = point.y + radius * ny;
  return bounce(body, nx, ny, restitution);
}

function captureCup(body, startX, startY) {
  const dx = body.x - startX;
  const dy = body.y - startY;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return distance(body, hole.cup) < CUP_RADIUS;

  // Check the whole step so a fast shot can still be caught when it clips the cup.
  const fraction = Math.max(0, Math.min(1,
    ((hole.cup.x - startX) * dx + (hole.cup.y - startY) * dy) / lengthSquared));
  const x = startX + fraction * dx;
  const y = startY + fraction * dy;
  if ((x - hole.cup.x) ** 2 + (y - hole.cup.y) ** 2 >= CUP_RADIUS ** 2) return false;
  body.x = x;
  body.y = y;
  return true;
}

function simulate(body, devices) {
  const startX = body.x;
  const startY = body.y;
  body.x += body.vx * STEP;
  body.y += body.vy * STEP;
  let contact;

  const edge = nearestEdge(body);
  if (!edge.inside || edge.distance < BALL_RADIUS) {
    // The course vertices are clockwise in canvas coordinates.
    const length = Math.hypot(edge.dx, edge.dy);
    let nx = -edge.dy / length;
    let ny = edge.dx / length;
    if (edge.inside && edge.distance > .001) {
      nx = (body.x - edge.x) / edge.distance;
      ny = (body.y - edge.y) / edge.distance;
    }
    body.x = edge.x + nx * BALL_RADIUS;
    body.y = edge.y + ny * BALL_RADIUS;
    if (bounce(body, nx, ny, .78)) contact = "wall";
  }

  for (const rock of hole.rocks) {
    if (pushOff(body, rock, rock.r + BALL_RADIUS, .7)) contact = "wall";
  }
  if (hole.bumper && pushOff(body, nearestOnBumper(body, hole.bumper), BUMPER_RADIUS + BALL_RADIUS, 1)) {
    contact = "bumper";
  }
  for (const { item } of devices) {
    if (item.type === "bridge" && bridgeRailBounce(body, item)) contact = "wall";
  }

  const bounced = Boolean(contact);
  if (hole.water.some(pond => insideHazard(body, pond)) &&
    !devices.some(({ item }) => item.type === "bridge" && insideDevice(body, item))) {
    return { end: "water", bounced };
  }
  if (captureCup(body, startX, startY)) return { end: "cup", bounced };
  contact = applyItemForces(body, devices) ?? contact;
  const speed = Math.hypot(body.vx, body.vy);
  const cupDistance = distance(body, hole.cup);

  const sand = hole.sand.find(bunker => insideHazard(body, bunker));
  const fringe = Math.max(0, 1 - edge.distance / FRINGE_WIDTH);
  const shortGrass = Math.max(0, 1 - cupDistance / PUTTING_RADIUS);
  let drag = .92 + .33 * fringe - .15 * shortGrass;
  let resistance = 28 + 18 * fringe - 8 * shortGrass;
  if (sand) {
    const depth = sandDepth(body, sand);
    const coverage = Math.min(1, (depth + 2) / 9);
    const softness = Math.min(1, depth / 24);
    drag += coverage * (1.75 + 2.32 * softness);
    resistance += coverage * (29 + 60 * softness);
  }
  const decay = Math.exp(-drag * STEP);
  const remaining = Math.max(0, speed * decay - resistance * (1 - decay) / drag);
  if (remaining < 3) return { end: "stop", sand, contact, bounced };
  body.vx *= remaining / speed;
  body.vy *= remaining / speed;
  return { sand, contact, bounced };
}

function bankPoint(rail) {
  if (!rail) return null;
  const nx = -Math.sin(rail.angle);
  const ny = Math.cos(rail.angle);
  const side = Math.sign((ball.x - rail.x) * nx + (ball.y - rail.y) * ny);
  const face = {
    x: rail.x + side * nx * (BALL_RADIUS + BUMPER_RADIUS),
    y: rail.y + side * ny * (BALL_RADIUS + BUMPER_RADIUS)
  };
  const start = (ball.x - face.x) * nx + (ball.y - face.y) * ny;
  const finish = (hole.cup.x - face.x) * nx + (hole.cup.y - face.y) * ny;
  if (start * finish <= 0) return null;

  // Mirror the cup over the face the ball actually touches, offset by its radius.
  const fraction = start / (start + finish);
  const hit = {
    x: ball.x + fraction * (hole.cup.x - 2 * finish * nx - ball.x),
    y: ball.y + fraction * (hole.cup.y - 2 * finish * ny - ball.y)
  };
  return Math.abs(nearestOnBumper(hit, rail).along) < BUMPER_HALF_LENGTH - 2 ? hit : null;
}

function playEffect(kind, point, duration, angle = 0, strength = 1) {
  const effect = { kind, x: point.x, y: point.y, duration, angle, strength, time: 0 };
  effects.push(effect);
  return effect;
}

function recordSandTrack(sand) {
  const point = hazardLocal(ball, sand);
  const previous = sandTracks.get(sand);
  if (!previous) {
    const path = new Path2D();
    path.moveTo(point.x, point.y);
    sandTracks.set(sand, { path, grains: new Path2D(), clip: outline(sand.outline),
      floor: sandFloorPath(sand), last: point, segments: 0 });
    return;
  }
  if (sand !== onSand) {
    previous.path.moveTo(point.x, point.y);
    previous.last = point;
    return;
  }
  const dx = point.x - previous.last.x;
  const dy = point.y - previous.last.y;
  const length = Math.hypot(dx, dy);
  if (length < 2) return;
  previous.path.lineTo(point.x, point.y);

  const segment = previous.segments++;
  const side = segment % 2 ? 1 : -1;
  const offset = side * (1.6 + .32 * (segment % 4));
  const x = point.x - dx * .4 - dy * offset / length;
  const y = point.y - dy * .4 + dx * offset / length;
  const radius = .28 + (segment % 3) * .10;
  previous.grains.moveTo(x + radius, y);
  previous.grains.arc(x, y, radius, 0, Math.PI * 2);
  previous.last = point;
}

function fadeSandTracks() {
  if (!sandTracks.size) return;
  fadingSandTracks.push({ tracks: sandTracks, age: 0 });
  sandTracks = new Map();
}

function settleBall(message) {
  ball.vx = 0;
  ball.vy = 0;
  phase = "ready";
  fadeSandTracks();
  if (strokes >= hole.limit) {
    phase = "failed";
    result = { retry: true, age: 0, title: "Out of shots", summary: hole.name + " · " + hole.limit + " shot limit",
      action: "Retry hole" };
    announce(message + " Out of shots. Press Enter to retry.");
    return;
  }
  notice = message;
  announce(message);
}

function shoot(aim) {
  if (phase !== "ready" || strokes >= hole.limit || aim.power < MIN_POWER) return;
  gameSound.play("putt", aim.power);
  shotStart = { x: ball.x, y: ball.y };
  Object.assign(ball, launchVelocity(aim));
  phase = "rolling";
  shotDevices = hole.devices.map(item => ({ item, used: false, windTime: 0 }));
  effects = [];
  sandTracks.clear();
  onSand = hole.sand.find(bunker => insideHazard(ball, bunker));
  if (onSand) {
    recordSandTrack(onSand);
    playEffect("sand", ball, .32, aim.angle, .48 + aim.power * .62);
  } else {
    playEffect("launch", ball, .2, aim.angle, .55 + aim.power * .45);
  }
  resetAim();
  strokes++;
  notice = "";
  announce("Stroke " + strokes + ". " + (hole.limit - strokes) + " shots left. Ball rolling.");
  draw();
}

function stepBall() {
  const angle = Math.atan2(ball.vy, ball.vx);
  const speed = Math.hypot(ball.vx, ball.vy);
  ballHeading = angle;
  ballSpin = (ballSpin + speed * STEP / BALL_RADIUS) % 2.8;
  const next = simulate(ball, shotDevices);
  if (next.bounced) gameSound.play("wall", Math.min(1, speed / 600));
  if (next.contact === "boost") gameSound.play("boost");
  if (next.end === "water" || next.end === "cup") {
    if (next.end === "cup") gameSound.play("cup");
    phase = next.end === "water" ? "splash" : "dropping";
    fadeSandTracks();
    const point = next.end === "cup" ? hole.cup : ball;
    const duration = next.end === "cup" ? .29 : .41;
    terminalEffect = playEffect(next.end, point, reducedMotion.matches ? .12 : duration, angle);
    return;
  }
  if (next.contact) playEffect(next.contact, ball, .23, angle);
  if (next.sand) {
    recordSandTrack(next.sand);
    if (next.sand !== onSand) {
      playEffect("sand", ball, .33, angle, .38 + Math.min(1, speed / 440) * .72);
    }
  }
  onSand = next.sand;
  if (next.end === "stop") settleBall("Ready to putt");
}

function tickEffect(elapsed) {
  if (result) result.age += elapsed;
  for (let i = fadingSandTracks.length - 1; i >= 0; i--) {
    const trail = fadingSandTracks[i];
    trail.age += elapsed;
    if (trail.age >= SAND_TRACK_FADE_SECONDS) fadingSandTracks.splice(i, 1);
  }
  for (const effect of effects) effect.time += elapsed;
  if (effects.length) effects = effects.filter(effect => effect.time < effect.duration);

  if (!terminalEffect || terminalEffect.time < terminalEffect.duration) return;
  terminalEffect = null;
  if (phase === "splash") {
    Object.assign(ball, shotStart);
    ballSpin = 0;
    settleBall("Splash! Back to your last lie.");
  } else if (phase === "dropping") {
    sinkBall();
  }
}

function canvasPoint(event) {
  const bounds = canvas.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function controlAt(point) {
  return controls.find(({ x, y, width, height }) =>
    point.x >= x && point.x < x + width && point.y >= y && point.y < y + height);
}

function dragShot(event) {
  const point = worldPoint(canvasPoint(event));
  const dx = aiming.origin.x - point.x;
  const dy = aiming.origin.y - point.y;
  aiming.shot = { angle: Math.atan2(dy, dx), power: Math.min(1, Math.hypot(dx, dy) / MAX_PULL) };
}

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0 || aiming || pressedControl) return;
  const point = canvasPoint(event);
  const button = controlAt(point);
  if (button) {
    pressedControl = { id: button.id, pointerId: event.pointerId };
  } else {
    if (holeMenuOpen || phase !== "ready" || distance(point, screenPoint(ball)) > Math.max(22, BALL_RADIUS * view.scale)) return;
    resetAim();
    aiming = { id: event.pointerId, origin: worldPoint(point), shot: { angle: 0, power: 0 } };
  }
  event.preventDefault();
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
  draw();
});

canvas.addEventListener("pointermove", event => {
  if (event.pointerId === aiming?.id) {
    dragShot(event);
    draw();
    return;
  }
  const point = canvasPoint(event);
  const overBall = phase === "ready" && distance(point, screenPoint(ball)) <= Math.max(22, BALL_RADIUS * view.scale);
  canvas.style.cursor = controlAt(point) ? "pointer" : overBall ? "grab" : "";
});

canvas.addEventListener("pointerup", event => {
  if (pressedControl?.pointerId === event.pointerId) {
    const button = controlAt(canvasPoint(event));
    const previous = pressedControl;
    pressedControl = null;
    if (button?.id === previous.id) button.action();
    return;
  }
  if (event.pointerId !== aiming?.id) return;
  dragShot(event);
  const shot = aiming.shot;
  resetAim();
  if (shot.power >= MIN_POWER) shoot(shot);
  else draw();
});

function cancelPointer(event) {
  if (event.pointerId === pressedControl?.pointerId) pressedControl = null;
  if (event.pointerId !== aiming?.id) return;
  resetAim();
  draw();
}

canvas.addEventListener("pointercancel", cancelPointer);
canvas.addEventListener("lostpointercapture", cancelPointer);

canvas.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  const holeKey = /^[0-9]$/.test(key);
  if (!holeKey && !["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "escape", "m", "r", "s", "enter"].includes(key)) return;
  event.preventDefault();
  if (key === "s") {
    if (!event.repeat) toggleSound();
    return;
  }
  if (key === "r") {
    loadHole(holeIndex);
    return;
  }
  if (holeKey) {
    loadHole(key === "0" ? 9 : Number(key) - 1);
    return;
  }
  if ((key === "m" && !result) || (key === "escape" && holeMenuOpen)) {
    holeMenuOpen = !holeMenuOpen;
    resetAim();
    draw();
    return;
  }
  if (key === "enter" && result) {
    advance();
    return;
  }
  if (phase !== "ready" || holeMenuOpen) return;
  if (key === "escape") {
    resetAim();
    draw();
    return;
  }
  if (key === "enter" || aiming) return;

  const bank = hole.bumper && bankPoint(hole.bumper);
  const target = bank ?? hole.cup;
  keyboardAim ??= { angle: Math.atan2(target.y - ball.y, target.x - ball.x), power: bank ? .9 : .4 };
  switch (key) {
    case "arrowleft": keyboardAim.angle -= Math.PI / 90; break;
    case "arrowright": keyboardAim.angle += Math.PI / 90; break;
    case "arrowup": keyboardAim.power = Math.min(1, keyboardAim.power + .025); break;
    case "arrowdown": keyboardAim.power = Math.max(.05, keyboardAim.power - .025); break;
    case " ": shoot(keyboardAim); return;
  }
  announce("Power " + Math.round(keyboardAim.power * 100) + " percent.");
  draw();
});

let lastTime;
let accumulator = 0;
let lastAmbientFrame = 0;
function frame(time) {
  const elapsed = lastTime === undefined ? 0 : Math.min(.05, (time - lastTime) / 1000);
  const active = phase === "rolling" || fadingSandTracks.length > 0 || effects.length > 0 ||
    (result && result.age < 1.2);
  motionTime += elapsed;
  if (skyTween < 1) {
    skyTween = Math.min(1, skyTween + elapsed / 1.18);
    skyPhase = skyTween === 1 ? hole.sky : skyOrigin + (hole.sky - skyOrigin) * skyEase(0, 1, skyTween);
  }
  tickEffect(elapsed);
  if (phase === "rolling") {
    accumulator += elapsed;
    while (accumulator >= STEP && phase === "rolling") {
      stepBall();
      accumulator -= STEP;
    }
  } else {
    accumulator = 0;
  }
  if (active || (!reducedMotion.matches && time - lastAmbientFrame >= 31)) {
    draw();
    lastAmbientFrame = time;
  }
  lastTime = time;
  requestAnimationFrame(frame);
}

loadHole(0);
fitViewport();
new ResizeObserver(fitViewport).observe(canvas);
window.addEventListener("resize", fitViewport);
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    skyPhase = hole.sky;
    skyTween = 1;
  }
  draw();
});
requestAnimationFrame(frame);
