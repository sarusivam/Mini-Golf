"use strict";

const holes = [
  {
    name: "First Light",
    par: 2,
    tee: { x: 231, y: 384 },
    cup: { x: 681, y: 219 },
    edge: [[120, 352], [192, 258], [334, 244], [480, 166], [704, 132],
      [782, 176], [789, 274], [710, 332], [521, 354], [369, 452], [207, 470], [137, 430]],
    sand: [{ x: 410, y: 367, rx: 61, ry: 29, angle: -.35 }],
    water: [],
    rocks: []
  },
  {
    name: "Willow Bend",
    par: 3,
    tee: { x: 183, y: 437 },
    cup: { x: 712, y: 159 },
    edge: [[103, 390], [186, 353], [471, 353], [515, 315], [515, 172], [586, 95],
      [721, 78], [793, 130], [796, 224], [686, 242], [655, 266], [655, 385],
      [573, 487], [202, 512], [109, 470]],
    sand: [{ x: 394, y: 446, rx: 67, ry: 29, angle: -.04 }, { x: 596, y: 244, rx: 18, ry: 49, angle: .15 }],
    water: [],
    rocks: []
  },
  {
    name: "Kingfisher Run",
    par: 2,
    tee: { x: 187, y: 343 },
    cup: { x: 698, y: 328 },
    edge: [[95, 306], [170, 225], [289, 191], [354, 130], [502, 128], [577, 187],
      [719, 216], [800, 273], [806, 372], [735, 450], [595, 461], [516, 500],
      [312, 497], [237, 454], [135, 429], [95, 374]],
    sand: [{ x: 612, y: 417, rx: 40, ry: 20, angle: -.16 }],
    water: [{ x: 434, y: 325, rx: 116, ry: 65, angle: -.04 }],
    rocks: [],
    bumperZone: { x: 418, y: 186, width: 98, height: 48, angle: -.08 }
  }
];

const canvas = document.querySelector("#green");
const ctx = canvas.getContext("2d");
const WORLD_WIDTH = 900;
const WORLD_HEIGHT = 600;
const LANDSCAPE_MARGIN = 400;
const landscape = document.createElement("canvas");
landscape.width = WORLD_WIDTH + 2 * LANDSCAPE_MARGIN;
landscape.height = WORLD_HEIGHT + 2 * LANDSCAPE_MARGIN;
const scenery = landscape.getContext("2d");

const liveStatus = document.querySelector("#status");
const view = { width: 0, height: 0, scale: 1, density: 1, portrait: false };
let controls = [];
let pressedControl;
let result;
let notice;

const BALL_RADIUS = 9;
const MAX_PULL = 152;
const MIN_POWER = .035;
const BUMPER_RADIUS = 7;
const BUMPER_HALF_LENGTH = 39;
const MAX_SPEED = 760;
const STEP = 1 / 120;
const scores = Array(holes.length).fill(null);
const ball = { x: 0, y: 0, vx: 0, vy: 0 };
let holeIndex;
let hole;
let strokes;
let phase;
let aiming;
let keyboardAim;
let shotStart;
let bumper;
let bumperSpent;
let placementArmed;
let pickup;
let effect;
let onSand;
let preview = [];

function polygonPath(points) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  path.closePath();
  return path;
}

function ellipse(context, shape, scale = 1) {
  context.beginPath();
  context.ellipse(shape.x, shape.y, shape.rx * scale, shape.ry * scale, shape.angle, 0, Math.PI * 2);
}

function insideEllipse(point, shape) {
  const dx = point.x - shape.x;
  const dy = point.y - shape.y;
  const cos = Math.cos(shape.angle);
  const sin = Math.sin(shape.angle);
  return ((dx * cos + dy * sin) / shape.rx) ** 2 + ((dy * cos - dx * sin) / shape.ry) ** 2 < 1;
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

function drawLandscape() {
  let seed = 1729 + holeIndex * 113;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const w = landscape.width;
  const h = landscape.height;
  scenery.setTransform(1, 0, 0, 1, 0, 0);
  const ground = scenery.createLinearGradient(0, 0, w, h);
  ground.addColorStop(0, "#365a43");
  ground.addColorStop(1, "#274532");
  scenery.fillStyle = ground;
  scenery.fillRect(0, 0, w, h);
  scenery.translate(LANDSCAPE_MARGIN, LANDSCAPE_MARGIN);
  const path = polygonPath(hole.edge);

  // Tree clusters sit well clear of the playable surface.
  for (let i = 0; i < 520; i++) {
    const tree = { x: random() * w - LANDSCAPE_MARGIN, y: random() * h - LANDSCAPE_MARGIN };
    const edge = nearestEdge(tree);
    if (edge.inside || edge.distance < 47) continue;
    const radius = 12 + 26 * random();
    scenery.beginPath();
    scenery.ellipse(tree.x + 6, tree.y + 9, radius + 2, radius * .83, -.2, 0, Math.PI * 2);
    scenery.fillStyle = "#172f2477";
    scenery.fill();

    for (let lobe = 0; lobe < 5; lobe++) {
      const angle = lobe * Math.PI * 2 / 5;
      scenery.beginPath();
      scenery.arc(tree.x + Math.cos(angle) * radius * .39, tree.y + Math.sin(angle) * radius * .39, radius * .69, 0, Math.PI * 2);
      scenery.fillStyle = ["#3e6748", "#375c40", "#40694a", "#31513a", "#3b6043"][lobe];
      scenery.fill();
    }
    scenery.beginPath();
    scenery.arc(tree.x - 4, tree.y - 4, radius * .56, 0, Math.PI * 2);
    scenery.fillStyle = "#52795480";
    scenery.fill();
  }

  scenery.lineJoin = "round";
  scenery.save();
  scenery.translate(0, 10);
  scenery.lineWidth = 30;
  scenery.strokeStyle = "#172e25a0";
  scenery.stroke(path);
  scenery.restore();
  scenery.lineWidth = 23;
  scenery.strokeStyle = "#577d42";
  scenery.stroke(path);
  scenery.lineWidth = 11;
  scenery.strokeStyle = "#365d36";
  scenery.stroke(path);
  scenery.fillStyle = "#90b763";
  scenery.fill(path);

  scenery.save();
  scenery.clip(path);
  scenery.translate(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
  scenery.rotate(-.43);
  scenery.fillStyle = "#d7eaa429";
  for (let x = -650; x < 650; x += 72) scenery.fillRect(x, -570, 35, 1140);
  scenery.restore();

  for (let i = 0; i < 48000; i++) {
    scenery.fillStyle = i % 2 === 0 ? "#f5f2c60c" : "#0d27150d";
    scenery.fillRect(random() * w - LANDSCAPE_MARGIN, random() * h - LANDSCAPE_MARGIN, 1 + random() * 2, 1 + random());
  }

  for (const sand of hole.sand) {
    ellipse(scenery, sand);
    scenery.fillStyle = "#d5b978";
    scenery.fill();
    scenery.lineWidth = 4;
    scenery.strokeStyle = "#c5a868";
    scenery.stroke();
    scenery.save();
    scenery.clip();
    for (let i = 0; i < 340; i++) {
      scenery.fillStyle = i % 2 === 0 ? "#fff1be66" : "#aa854b50";
      const radius = Math.max(sand.rx, sand.ry);
      scenery.fillRect(sand.x + (2 * random() - 1) * radius, sand.y + (2 * random() - 1) * radius, 2, 1);
    }
    scenery.restore();
  }

  for (const pond of hole.water) {
    ellipse(scenery, pond, 1.06);
    scenery.fillStyle = "#66894e";
    scenery.fill();
    ellipse(scenery, pond);
    const water = scenery.createLinearGradient(pond.x, pond.y - pond.ry, pond.x, pond.y + pond.ry);
    water.addColorStop(0, "#619d92");
    water.addColorStop(1, "#316963");
    scenery.fillStyle = water;
    scenery.fill();
    scenery.save();
    scenery.clip();
    for (let i = 0; i < 36; i++) {
      const x = pond.x + (2 * random() - 1) * pond.rx;
      const y = pond.y + (2 * random() - 1) * pond.ry;
      scenery.fillStyle = "#e2f2cb32";
      scenery.fillRect(x, y, 6 + random() * 23, 1.5);
    }
    scenery.restore();
  }

  for (const { x, y, r } of hole.rocks) {
    scenery.beginPath();
    scenery.arc(x + 4, y + 5, r, 0, Math.PI * 2);
    scenery.fillStyle = "#35553566";
    scenery.fill();
    scenery.beginPath();
    scenery.arc(x, y, r, 0, Math.PI * 2);
    scenery.fillStyle = "#6e8071";
    scenery.fill();
    scenery.beginPath();
    scenery.ellipse(x - r * .16, y - r * .17, r * .74, r * .61, -.35, 0, Math.PI * 2);
    scenery.fillStyle = "#a2aa89";
    scenery.fill();
  }

  scenery.beginPath();
  scenery.arc(hole.tee.x, hole.tee.y, 23, 0, Math.PI * 2);
  scenery.strokeStyle = "#eff1c589";
  scenery.lineWidth = 1.8;
  scenery.stroke();

  const { x, y } = hole.cup;
  scenery.beginPath();
  scenery.ellipse(x, y, 39, 31, -.3, 0, Math.PI * 2);
  scenery.fillStyle = "#d5e4a550";
  scenery.fill();
  scenery.beginPath();
  scenery.arc(x, y, 14, 0, Math.PI * 2);
  scenery.fillStyle = "#23432f";
  scenery.fill();
  scenery.lineWidth = 2.5;
  scenery.strokeStyle = "#eee9c2";
  scenery.stroke();
}

function fitViewport() {
  const { width, height } = canvas.getBoundingClientRect();
  view.width = width;
  view.height = height;
  view.density = Math.min(window.devicePixelRatio || 1, 2);
  view.portrait = height > width;
  view.scale = view.portrait
    ? Math.min(width / 550, height / WORLD_WIDTH)
    : Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
  canvas.width = Math.round(width * view.density);
  canvas.height = Math.round(height * view.density);
  if (aiming) resetAim();
  pickup = null;
  pressedControl = null;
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

function drawBumper() {
  const zone = hole.bumperZone;
  if (!zone) return;
  if (!bumperSpent) {
    const x = zone.x - zone.width / 2;
    const y = zone.y - zone.height / 2;
    ctx.save();
    ctx.setLineDash([5, 5]);
    panel(x, y, zone.width, zone.height, placementArmed || pickup ? "#ffe1a35c" : "#ffe1a329", "#fff0b3", 8);
    ctx.restore();
  }

  const dragging = pickup?.moved;
  const rail = dragging ? pickup.ghost : bumper;
  if (!rail) return;
  const valid = !dragging || pickup.candidate;
  const hit = valid ? bankPoint(rail) : null;
  if (hit && !preview.length && !bumperSpent) {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = "#fff2bdcf";
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(hit.x, hit.y);
    ctx.lineTo(hit.x + (hole.cup.x - hit.x) * .75, hit.y + (hole.cup.y - hit.y) * .75);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(hit.x, hit.y, 5, 0, Math.PI * 2);
    ctx.strokeStyle = "#fff2bd";
    ctx.stroke();
  }

  ctx.save();
  if (!valid) ctx.globalAlpha = .5;
  ctx.translate(rail.x, rail.y);
  ctx.rotate(rail.angle);
  const width = 2 * (BUMPER_HALF_LENGTH + BUMPER_RADIUS);
  panel(-width / 2, -BUMPER_RADIUS + 4, width, 2 * BUMPER_RADIUS, "#54361c66", null, BUMPER_RADIUS);
  ctx.lineWidth = 1.5;
  panel(-width / 2, -BUMPER_RADIUS, width, 2 * BUMPER_RADIUS, "#e9a155", "#754527", BUMPER_RADIUS);
  ctx.fillStyle = "#fff0b7";
  ctx.fillRect(-BUMPER_HALF_LENGTH + 4, -2, 2 * BUMPER_HALF_LENGTH - 8, 2);
  for (const x of [-BUMPER_HALF_LENGTH, BUMPER_HALF_LENGTH]) {
    ctx.beginPath();
    ctx.arc(x, 0, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = "#623b27";
    ctx.fill();
  }
  ctx.restore();
}

function drawShotGuide(aim) {
  for (const [index, point] of preview.entries()) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, point.contact || point.end === "cup" ? 4 : 2.8, 0, Math.PI * 2);
    ctx.globalAlpha = 1 - .58 * index / preview.length;
    ctx.fillStyle = point.end === "water" ? "#d0f2eb" : "#fff7d0";
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!aiming || !aim.power) return;
  const x = ball.x - Math.cos(aim.angle) * aim.power * MAX_PULL;
  const y = ball.y - Math.sin(aim.angle) * aim.power * MAX_PULL;
  ctx.beginPath();
  ctx.moveTo(ball.x, ball.y);
  ctx.lineTo(x, y);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#263b2ca8";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.strokeStyle = "#fff7d0";
  ctx.stroke();
}

function drawEffect() {
  if (!effect) return;
  const progress = effect.time / effect.duration;
  const colors = { wall: "#fff3cf", bumper: "#ffc976", sand: "#f7db9f", water: "#d3fff2", cup: "#fff5b5" };
  ctx.save();
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = colors[effect.kind];
  ctx.fillStyle = colors[effect.kind];
  ctx.lineWidth = 2;
  if (effect.kind === "sand") {
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const radius = 10 + progress * (15 + 3 * i);
      ctx.beginPath();
      ctx.arc(effect.x + Math.cos(angle) * radius, effect.y + Math.sin(angle) * radius, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.arc(effect.x, effect.y, 9 + progress * (effect.kind === "water" ? 31 : 20), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBall() {
  if (phase === "sunk" || phase === "splash") return;
  const progress = phase === "dropping" ? effect.time / effect.duration : 0;
  const x = ball.x + (hole.cup.x - ball.x) * progress;
  const y = ball.y + (hole.cup.y - ball.y) * progress;
  const radius = BALL_RADIUS * (1 - .95 * progress);

  ctx.beginPath();
  ctx.arc(x + 2, y + 4, radius + 1, 0, Math.PI * 2);
  ctx.fillStyle = "#28452d64";
  ctx.fill();
  const paint = ctx.createRadialGradient(x - radius * .33, y - radius * .44, 0, x, y, radius);
  paint.addColorStop(0, "#fffdf3");
  paint.addColorStop(1, "#e3e2d0");
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = paint;
  ctx.fill();
}

function draw() {
  if (!view.width || !view.height) return;
  ctx.setTransform(view.density, 0, 0, view.density, 0, 0);
  ctx.fillStyle = "#274532";
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.save();
  ctx.translate(view.width / 2, view.height / 2);
  if (view.portrait) ctx.rotate(Math.PI / 2);
  ctx.scale(view.scale, view.scale);
  ctx.translate(-WORLD_WIDTH / 2, -WORLD_HEIGHT / 2);
  ctx.drawImage(landscape, -LANDSCAPE_MARGIN, -LANDSCAPE_MARGIN);
  const aim = phase === "ready" ? aiming?.shot ?? keyboardAim : null;
  drawBumper();
  if (aim) drawShotGuide(aim);
  drawEffect();
  drawBall();

  ctx.restore();
  const { x, y } = screenPoint(hole.cup);
  const scale = view.scale;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 53 * scale);
  ctx.lineWidth = Math.max(1.5, 3 * scale);
  ctx.strokeStyle = "#fff1ce";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + scale, y - 53 * scale);
  ctx.lineTo(x + 31 * scale, y - 44 * scale);
  ctx.lineTo(x + scale, y - 34 * scale);
  ctx.closePath();
  ctx.fillStyle = "#ed8859";
  ctx.fill();

  drawHud(aim?.power ?? 0);
}

function text(label, x, y, font, color = "#fff8e4", align = "left", maxWidth) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y, maxWidth);
}

function panel(x, y, width, height, fill, border, radius = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (border) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
}

function control(id, label, x, y, width, action, selected = false, light = false) {
  const height = 44;
  controls.push({ id, x, y, width, height, action });
  const fill = selected ? "#f5e7b6" : light ? "#234735" : "#182f24e6";
  panel(x, y, width, height, fill, light ? null : "#e5e8cf66");
  text(label, x + width / 2, y + height / 2, "600 13px system-ui", selected ? "#243c2f" : "#fff8e4", "center");
}

function drawHud(power) {
  const { width, height } = view;
  const compact = width < 550;
  const inset = compact ? 14 : 26;
  const footerY = height - inset - 44;
  controls = [];

  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "#142b21d9");
  shade.addColorStop(Math.min(100 / height, .34), "#142b2100");
  shade.addColorStop(Math.max(1 - 115 / height, .66), "#142b2100");
  shade.addColorStop(1, "#142b21ef");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  text("HOLE " + String(holeIndex + 1).padStart(2, "0") + " / " + String(holes.length).padStart(2, "0"),
    inset, inset + 8, "700 12px system-ui", "#f5e7b6");
  text(hole.name, inset, inset + 33, (compact ? 25 : 34) + "px Georgia", "#fff8e4", "left", width - 2 * inset - 118);

  const scoreWidth = compact ? 100 : 130;
  const scoreX = width - inset - scoreWidth;
  panel(scoreX, inset, scoreWidth, 49, "#182f24e6", "#e5e8cf66");
  text("STROKES", scoreX + scoreWidth * .29, inset + 13, "700 9px system-ui", "#e2e8d0", "center");
  text("PAR", scoreX + scoreWidth * .77, inset + 13, "700 9px system-ui", "#e2e8d0", "center");
  text(strokes, scoreX + scoreWidth * .29, inset + 34, "21px Georgia", "#fff8e4", "center");
  text(hole.par, scoreX + scoreWidth * .77, inset + 34, "21px Georgia", "#fff8e4", "center");

  if (result) {
    drawResult();
    return;
  }

  holes.forEach((_, index) => {
    const label = String(index + 1) + (scores[index] === null ? "" : " ✓");
    control("hole-" + index, label, inset + index * 50, footerY, 44, () => loadHole(index), index === holeIndex);
  });
  control("restart", "↻  Restart", width - inset - 98, footerY, 98, () => loadHole(holeIndex));

  if (hole.bumperZone && phase === "ready" && !bumperSpent) {
    const label = bumper ? "Remove bumper" : "Bumper";
    const right = width - inset;
    control("bumper", label, right - 122, inset + 57, 122, togglePlacement, placementArmed);
  }

  const messageY = compact ? footerY - 18 : footerY + 22;
  if (power > 0) {
    const meterWidth = 118;
    const percent = Math.round(power * 100);
    text("POWER " + percent + "%", width / 2, messageY - 8, "700 11px system-ui", "#fff8e4", "center");
    panel((width - meterWidth) / 2, messageY + 2, meterWidth, 5, "#ffffff50");
    panel((width - meterWidth) / 2, messageY + 2, Math.max(1, meterWidth * power), 5, "#f5e7b6");
  } else if (notice) {
    text(notice, width / 2, messageY, "500 13px system-ui", "#fff8e4", "center", compact ? width - 28 : width - 360);
  }
}

function drawResult() {
  const { width, height } = view;
  const cardWidth = Math.min(350, width - 28);
  const cardY = (height - 170) / 2;
  ctx.fillStyle = "#142b21a8";
  ctx.fillRect(0, 0, width, height);
  panel((width - cardWidth) / 2, cardY, cardWidth, 170, "#fbf9f0", null, 16);
  text(result.title, width / 2, cardY + 37, "31px Georgia", "#243c2f", "center", cardWidth - 22);
  text(result.summary, width / 2, cardY + 75, "14px system-ui", "#506356", "center", cardWidth - 22);
  control("advance", result.action, width / 2 - 87, cardY + 105, 174, advance, false, true);
}

function announce(message) {
  liveStatus.textContent = message;
}

function resetAim() {
  if (aiming && canvas.hasPointerCapture(aiming.id)) canvas.releasePointerCapture(aiming.id);
  aiming = null;
  keyboardAim = null;
  preview = [];
}

function loadHole(index) {
  holeIndex = index;
  hole = holes[index];
  strokes = 0;
  phase = "ready";
  result = null;
  bumper = null;
  bumperSpent = false;
  placementArmed = false;
  pickup = null;
  pressedControl = null;
  effect = null;
  onSand = false;
  notice = hole.bumperZone ? "Drag the bumper into the highlighted zone" : "Drag back from the ball and release";
  Object.assign(ball, hole.tee, { vx: 0, vy: 0 });
  resetAim();
  announce("Hole " + (index + 1) + ", " + hole.name + ", par " + hole.par + ". Ready to putt.");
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

  result = {
    next,
    title: finished ? "Course complete" : strokes === 1 ? "Hole in one!" : labels[relative] ?? "Holed out!",
    summary: finished
      ? total + " total strokes · Course par " + par
      : strokes + (strokes === 1 ? " stroke" : " strokes") + " · Par " + hole.par,
    action: finished ? "Play another round" : "Next hole"
  };
  announce(result.title + " " + result.summary + ". Press Enter to " + result.action.toLowerCase() + ".");
}

function advance() {
  if (result.next === undefined) scores.fill(null);
  loadHole(result.next ?? 0);
}

function launchVelocity(aim) {
  // The shallow start to the curve gives short drags more room for adjustment.
  const power = aim.power;
  const speed = MAX_SPEED * (.38 * power + .62 * power ** 1.5);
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

// Applying the same step to a copy of the ball keeps the aim guide and the shot in sync.
function simulate(body, rail) {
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
  if (rail && pushOff(body, nearestOnBumper(body, rail), BUMPER_RADIUS + BALL_RADIUS, 1)) {
    contact = "bumper";
  }

  if (hole.water.some(pond => insideEllipse(body, pond))) return { end: "water" };
  const speed = Math.hypot(body.vx, body.vy);
  if (distance(body, hole.cup) < 12 && speed < 290) return { end: "cup" };

  const sand = hole.sand.some(bunker => insideEllipse(body, bunker));
  const friction = sand ? 4.1 : .92;
  const remaining = Math.max(0, speed * Math.exp(-friction * STEP) - (sand ? 64 : 28) * STEP);
  if (remaining < 3) return { end: "stop", sand, contact };
  body.vx *= remaining / speed;
  body.vy *= remaining / speed;
  return { sand, contact };
}

function guideFor(aim) {
  if (!aim || aim.power < MIN_POWER) return [];
  const sample = { ...ball, ...launchVelocity(aim) };
  const points = [];
  let previous = { ...sample };
  let marker = previous;
  let travelled = 0;
  for (let tick = 0; tick < 280 && travelled < 400; tick++) {
    const next = simulate(sample, bumper);
    travelled += distance(sample, previous);
    previous = { x: sample.x, y: sample.y };
    if (travelled >= 18 && (distance(marker, sample) >= 14 || next.contact || next.end)) {
      marker = { ...previous, contact: next.contact, end: next.end };
      points.push(marker);
    }
    if (next.end) break;
  }
  return points;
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

function playEffect(kind, point, duration) {
  effect = { kind, x: point.x, y: point.y, duration, time: 0 };
}

function settleBall(message) {
  ball.vx = 0;
  ball.vy = 0;
  bumper = null;
  phase = "ready";
  notice = message;
  announce(message);
}

function shoot(aim) {
  if (aim.power < MIN_POWER) return;
  shotStart = { x: ball.x, y: ball.y };
  Object.assign(ball, launchVelocity(aim));
  phase = "rolling";
  if (bumper) bumperSpent = true;
  placementArmed = false;
  effect = null;
  onSand = false;
  resetAim();
  strokes++;
  notice = "";
  announce("Stroke " + strokes + ". Ball rolling.");
  draw();
}

function stepBall() {
  const next = simulate(ball, bumper);
  if (next.end === "water" || next.end === "cup") {
    phase = next.end === "water" ? "splash" : "dropping";
    playEffect(next.end, next.end === "cup" ? hole.cup : ball, next.end === "cup" ? .24 : .32);
    bumper = null;
    return;
  }
  if (next.contact) playEffect(next.contact, ball, .19);
  else if (next.sand && !onSand) playEffect("sand", ball, .26);
  onSand = next.sand;
  if (next.end === "stop") settleBall("Ready to putt");
}

function tickEffect(elapsed) {
  if (!effect) return;
  effect.time += elapsed;
  if (effect.time < effect.duration) return;
  effect = null;
  if (phase === "splash") {
    Object.assign(ball, shotStart);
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

function bumperAt(point) {
  const zone = hole.bumperZone;
  if (!zone || bumperSpent) return null;
  const inside = Math.abs(point.x - zone.x) <= zone.width / 2 && Math.abs(point.y - zone.y) <= zone.height / 2;
  if (!inside) return null;
  const rail = { x: point.x, y: point.y, angle: zone.angle };
  return distance(ball, nearestOnBumper(ball, rail)) > BALL_RADIUS + BUMPER_RADIUS + 2 ? rail : null;
}

function isOverBumper(point) {
  return bumper && !bumperSpent &&
    distance(point, nearestOnBumper(point, bumper)) <= Math.max(BUMPER_RADIUS, 18 / view.scale);
}

function placeBumper(rail) {
  bumper = rail;
  placementArmed = false;
  resetAim();
  notice = bankPoint(rail) ? "Aim at the marked spot for the bank shot" : "Bumper placed. Drag it to adjust";
  announce(notice);
  draw();
}

function togglePlacement() {
  if (bumper) {
    bumper = null;
    placementArmed = false;
    notice = "Bumper removed. You can place it again";
  } else {
    placementArmed = !placementArmed;
    notice = placementArmed ? "Tap inside the highlighted zone" : "Drag the bumper into the highlighted zone";
  }
  resetAim();
  announce(notice);
  draw();
}

function dragShot(event) {
  const point = worldPoint(canvasPoint(event));
  const dx = aiming.origin.x - point.x;
  const dy = aiming.origin.y - point.y;
  aiming.shot = { angle: Math.atan2(dy, dx), power: Math.min(1, Math.hypot(dx, dy) / MAX_PULL) };
  preview = guideFor(aiming.shot);
}

function movePickup(event) {
  const point = canvasPoint(event);
  pickup.moved ||= distance(point, pickup.origin) > 5;
  const world = worldPoint(point);
  pickup.ghost = { x: world.x + pickup.offset.x, y: world.y + pickup.offset.y, angle: hole.bumperZone.angle };
  pickup.candidate = bumperAt(pickup.ghost);
}

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0 || aiming || pressedControl || pickup) return;
  const point = canvasPoint(event);
  const world = worldPoint(point);
  const button = controlAt(point);
  const overRail = phase === "ready" && !button && isOverBumper(world);
  const overZone = phase === "ready" && placementArmed && !button && bumperAt(world);
  if (button?.id === "bumper" || overRail || overZone) {
    resetAim();
    pickup = {
      id: event.pointerId,
      origin: point,
      offset: overRail ? { x: bumper.x - world.x, y: bumper.y - world.y } : { x: 0, y: 0 },
      fromTool: !!button,
      moved: false,
      candidate: overZone || null
    };
  } else if (button) {
    pressedControl = { id: button.id, pointerId: event.pointerId };
  } else {
    if (phase !== "ready" || distance(point, screenPoint(ball)) > Math.max(22, BALL_RADIUS * view.scale)) return;
    resetAim();
    placementArmed = false;
    aiming = { id: event.pointerId, origin: world, shot: { angle: 0, power: 0 } };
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
  if (event.pointerId === pickup?.id) {
    movePickup(event);
    canvas.style.cursor = "grabbing";
    draw();
    return;
  }
  const point = canvasPoint(event);
  const overBall = phase === "ready" && distance(point, screenPoint(ball)) <= Math.max(22, BALL_RADIUS * view.scale);
  canvas.style.cursor = controlAt(point) ? "pointer" : overBall || isOverBumper(worldPoint(point)) ? "grab" : "";
});

canvas.addEventListener("pointerup", event => {
  if (pickup?.id === event.pointerId) {
    movePickup(event);
    const { candidate, fromTool, moved } = pickup;
    pickup = null;
    canvas.style.cursor = "";
    if (candidate) placeBumper(candidate);
    else if (fromTool && !moved) togglePlacement();
    else draw();
    return;
  }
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
  if (event.pointerId === pickup?.id) {
    pickup = null;
    draw();
  }
  if (event.pointerId !== aiming?.id) return;
  resetAim();
  draw();
}

canvas.addEventListener("pointercancel", cancelPointer);
canvas.addEventListener("lostpointercapture", cancelPointer);

canvas.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  if (!["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "escape", "1", "2", "3", "r", "b", "enter"].includes(key)) return;
  event.preventDefault();
  if (key === "r") {
    loadHole(holeIndex);
    return;
  }
  if (["1", "2", "3"].includes(key)) {
    loadHole(Number(key) - 1);
    return;
  }
  if (key === "enter" && result) {
    advance();
    return;
  }
  if (phase !== "ready") return;
  if (key === "escape") {
    resetAim();
    pickup = null;
    placementArmed = false;
    draw();
    return;
  }
  if (key === "enter" || aiming || pickup) return;
  if (key === "b") {
    if (event.repeat || !hole.bumperZone || bumperSpent) return;
    if (bumper) togglePlacement();
    else {
      const rail = bumperAt(hole.bumperZone);
      if (rail) placeBumper(rail);
    }
    return;
  }

  const bank = bankPoint(bumper);
  const target = bank ?? hole.cup;
  keyboardAim ??= { angle: Math.atan2(target.y - ball.y, target.x - ball.x), power: bank ? .9 : .4 };
  switch (key) {
    case "arrowleft": keyboardAim.angle -= Math.PI / 90; break;
    case "arrowright": keyboardAim.angle += Math.PI / 90; break;
    case "arrowup": keyboardAim.power = Math.min(1, keyboardAim.power + .025); break;
    case "arrowdown": keyboardAim.power = Math.max(.05, keyboardAim.power - .025); break;
    case " ": shoot(keyboardAim); return;
  }
  preview = guideFor(keyboardAim);
  announce("Power " + Math.round(keyboardAim.power * 100) + " percent.");
  draw();
});

let lastTime;
let accumulator = 0;
function frame(time) {
  const elapsed = lastTime === undefined ? 0 : Math.min(.05, (time - lastTime) / 1000);
  const redraw = phase === "rolling" || effect;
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
  if (redraw) draw();
  lastTime = time;
  requestAnimationFrame(frame);
}

loadHole(0);
fitViewport();
new ResizeObserver(fitViewport).observe(canvas);
requestAnimationFrame(frame);
