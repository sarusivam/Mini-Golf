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
    par: 4,
    tee: { x: 166, y: 408 },
    cup: { x: 730, y: 188 },
    edge: [[84, 363], [171, 268], [251, 250], [350, 154], [557, 108], [714, 100],
      [801, 144], [813, 240], [752, 336], [632, 377], [520, 455], [223, 501], [107, 462]],
    sand: [{ x: 499, y: 388, rx: 52, ry: 24, angle: -.38 }],
    water: [{ x: 454, y: 290, rx: 117, ry: 57, angle: -.43 }],
    rocks: [{ x: 327, y: 219, r: 23 }, { x: 612, y: 192, r: 28 }]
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
  const aim = aiming?.shot ?? keyboardAim;
  if (phase === "ready" && aim?.power > 0) {
    const length = 28 + 182 * aim.power;
    for (let along = 24; along < length; along += 15) {
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(aim.angle) * along, ball.y + Math.sin(aim.angle) * along, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = "#fff7d0";
      ctx.fill();
    }
    if (aiming) {
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(ball.x - Math.cos(aim.angle) * aim.power * MAX_PULL, ball.y - Math.sin(aim.angle) * aim.power * MAX_PULL);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#263b2cb0";
      ctx.stroke();
    }
  }

  if (phase !== "sunk") {
    ctx.beginPath();
    ctx.arc(ball.x + 2, ball.y + 4, BALL_RADIUS + 1, 0, Math.PI * 2);
    ctx.fillStyle = "#28452d64";
    ctx.fill();
    const paint = ctx.createRadialGradient(ball.x - 3, ball.y - 4, 1, ball.x, ball.y, BALL_RADIUS);
    paint.addColorStop(0, "#fffdf3");
    paint.addColorStop(1, "#e3e2d0");
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = paint;
    ctx.fill();
  }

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

  drawHud(phase === "ready" ? aim?.power ?? 0 : 0);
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
}

function loadHole(index) {
  holeIndex = index;
  hole = holes[index];
  strokes = 0;
  phase = "ready";
  result = null;
  notice = "Drag back from the ball and release";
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

function shoot(aim) {
  if (aim.power < .045) return;
  shotStart = { x: ball.x, y: ball.y };
  ball.vx = Math.cos(aim.angle) * aim.power * MAX_SPEED;
  ball.vy = Math.sin(aim.angle) * aim.power * MAX_SPEED;
  phase = "rolling";
  resetAim();
  strokes++;
  notice = "";
  announce("Stroke " + strokes + ". Ball rolling.");
  draw();
}

function bounce(nx, ny, restitution) {
  const approach = ball.vx * nx + ball.vy * ny;
  if (approach >= 0) return;
  ball.vx -= (1 + restitution) * approach * nx;
  ball.vy -= (1 + restitution) * approach * ny;
}

function stepBall() {
  ball.x += ball.vx * STEP;
  ball.y += ball.vy * STEP;

  const edge = nearestEdge(ball);
  if (!edge.inside || edge.distance < BALL_RADIUS) {
    // The course vertices are clockwise in canvas coordinates.
    const length = Math.hypot(edge.dx, edge.dy);
    let nx = -edge.dy / length;
    let ny = edge.dx / length;
    if (edge.inside && edge.distance > .001) {
      nx = (ball.x - edge.x) / edge.distance;
      ny = (ball.y - edge.y) / edge.distance;
    }
    ball.x = edge.x + nx * BALL_RADIUS;
    ball.y = edge.y + ny * BALL_RADIUS;
    bounce(nx, ny, .78);
  }

  for (const rock of hole.rocks) {
    const gap = distance(ball, rock);
    const radius = rock.r + BALL_RADIUS;
    if (gap >= radius || gap === 0) continue;
    const nx = (ball.x - rock.x) / gap;
    const ny = (ball.y - rock.y) / gap;
    ball.x = rock.x + radius * nx;
    ball.y = rock.y + radius * ny;
    bounce(nx, ny, .7);
  }

  if (hole.water.some(pond => insideEllipse(ball, pond))) {
    Object.assign(ball, shotStart, { vx: 0, vy: 0 });
    phase = "ready";
    notice = "Splash! Back to your last lie.";
    announce(notice);
    return;
  }

  const speed = Math.hypot(ball.vx, ball.vy);
  const cupDistance = distance(ball, hole.cup);
  if (cupDistance < 13 && speed < 270) {
    sinkBall();
    return;
  }
  const friction = hole.sand.some(sand => insideEllipse(ball, sand)) ? 4.1 : 1.05;
  const remaining = Math.max(0, speed * Math.exp(-friction * STEP) - 23 * STEP);
  if (remaining < 4) {
    ball.vx = 0;
    ball.vy = 0;
    phase = "ready";
    notice = "Ready to putt";
    announce(notice);
    return;
  }
  ball.vx *= remaining / speed;
  ball.vy *= remaining / speed;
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
    if (phase !== "ready" || distance(point, screenPoint(ball)) > Math.max(22, BALL_RADIUS * view.scale)) return;
    keyboardAim = null;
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
  shoot(shot);
  draw();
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
  if (!["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "escape", "1", "2", "3", "r", "enter"].includes(key)) return;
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
    draw();
    return;
  }
  if (key === "enter" || aiming) return;

  keyboardAim ??= { angle: Math.atan2(hole.cup.y - ball.y, hole.cup.x - ball.x), power: .4 };
  switch (key) {
    case "arrowleft": keyboardAim.angle -= Math.PI / 60; break;
    case "arrowright": keyboardAim.angle += Math.PI / 60; break;
    case "arrowup": keyboardAim.power = Math.min(1, keyboardAim.power + .05); break;
    case "arrowdown": keyboardAim.power = Math.max(.05, keyboardAim.power - .05); break;
    case " ": shoot(keyboardAim); return;
  }
  announce("Power " + Math.round(keyboardAim.power * 100) + " percent.");
  draw();
});

let lastTime;
let accumulator = 0;
function frame(time) {
  if (phase === "rolling" && lastTime !== undefined) {
    accumulator += Math.min(.05, (time - lastTime) / 1000);
    while (accumulator >= STEP && phase === "rolling") {
      stepBall();
      accumulator -= STEP;
    }
    draw();
  } else {
    accumulator = 0;
  }
  lastTime = time;
  requestAnimationFrame(frame);
}

loadHole(0);
fitViewport();
new ResizeObserver(fitViewport).observe(canvas);
requestAnimationFrame(frame);
