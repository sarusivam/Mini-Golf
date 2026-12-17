"use strict";

const holes = [
  {
    name: "First Light",
    description: "Find your swing on an open green.",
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
    description: "Bank around the bend and mind the bunker.",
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
    description: "Pick a line around the pond to reach the final flag.",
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
const landscape = document.createElement("canvas");
landscape.width = canvas.width;
landscape.height = canvas.height;
const scenery = landscape.getContext("2d");

const ui = Object.fromEntries([
  "hole-number", "hole-name", "hole-description", "hole-picker", "strokes", "par", "status",
  "power-value", "power-meter", "reset", "result", "result-title", "result-summary", "advance"
].map(id => [id, document.getElementById(id)]));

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
let notice = "";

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
  const ground = scenery.createLinearGradient(0, 0, w, h);
  ground.addColorStop(0, "#365a43");
  ground.addColorStop(1, "#274532");
  scenery.fillStyle = ground;
  scenery.fillRect(0, 0, w, h);
  const path = polygonPath(hole.edge);

  // Tree clusters sit well clear of the playable surface.
  for (let i = 0; i < 125; i++) {
    const tree = { x: random() * w, y: random() * h };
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
  scenery.translate(w / 2, h / 2);
  scenery.rotate(-.43);
  scenery.fillStyle = "#d7eaa429";
  for (let x = -650; x < 650; x += 72) scenery.fillRect(x, -570, 35, 1140);
  scenery.restore();

  for (let i = 0; i < 18000; i++) {
    scenery.fillStyle = i % 2 === 0 ? "#f5f2c60c" : "#0d27150d";
    scenery.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random());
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

function draw() {
  ctx.drawImage(landscape, 0, 0);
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

  const { x, y } = hole.cup;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 53);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fff1ce";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 1, y - 53);
  ctx.lineTo(x + 31, y - 44);
  ctx.lineTo(x + 1, y - 34);
  ctx.closePath();
  ctx.fillStyle = "#ed8859";
  ctx.fill();
}

function setPower(value) {
  const percent = Math.round(value * 100);
  ui["power-meter"].value = percent;
  ui["power-value"].textContent = percent + "%";
}

function resetAim() {
  if (aiming && canvas.hasPointerCapture(aiming.id)) canvas.releasePointerCapture(aiming.id);
  aiming = null;
  keyboardAim = null;
  setPower(0);
}

function updatePicker() {
  Array.from(ui["hole-picker"].children).forEach((button, index) => {
    const score = scores[index];
    button.setAttribute("aria-current", String(index === holeIndex));
    button.setAttribute("aria-label", "Hole " + (index + 1) + ", " + holes[index].name + (score === null ? "" : ", best " + score));
    button.textContent = String(index + 1).padStart(2, "0") + (score === null ? "" : " ✓");
  });
}

function loadHole(index) {
  holeIndex = index;
  hole = holes[index];
  strokes = 0;
  phase = "ready";
  notice = "";
  Object.assign(ball, hole.tee, { vx: 0, vy: 0 });
  resetAim();
  ui["hole-number"].textContent = "HOLE " + String(index + 1).padStart(2, "0") + " / 03";
  ui["hole-name"].textContent = hole.name;
  ui["hole-description"].textContent = hole.description;
  ui.par.textContent = hole.par;
  ui.strokes.textContent = strokes;
  ui.status.textContent = "Ready to putt";
  ui.result.hidden = true;
  updatePicker();
  drawLandscape();
  draw();
}

function sinkBall() {
  phase = "sunk";
  if (scores[holeIndex] === null || strokes < scores[holeIndex]) scores[holeIndex] = strokes;
  updatePicker();
  const nextHole = holes.findIndex((_, offset) => scores[(holeIndex + 1 + offset) % holes.length] === null);
  const finished = nextHole === -1;
  const total = scores.reduce((sum, score) => sum + score, 0);
  const par = holes.reduce((sum, level) => sum + level.par, 0);
  const relative = strokes - hole.par;
  const labels = { "-2": "Eagle!", "-1": "Birdie!", 0: "Par!", 1: "Bogey!" };
  ui["result-title"].textContent = finished ? "Course complete" : strokes === 1 ? "Hole in one!" : labels[relative] ?? "Holed out!";
  ui["result-summary"].textContent = finished
    ? total + " total strokes · Course par " + par
    : strokes + (strokes === 1 ? " stroke" : " strokes") + " · Par " + hole.par;
  ui.advance.textContent = finished ? "Play another round" : "Next hole";
  ui.advance.onclick = () => {
    if (finished) scores.fill(null);
    loadHole(finished ? 0 : (holeIndex + 1 + nextHole) % holes.length);
    canvas.focus({ preventScroll: true });
  };
  ui.status.textContent = finished ? "Course complete" : "Ball holed";
  ui.result.hidden = false;
  ui.advance.focus({ preventScroll: true });
}

function shoot(aim) {
  if (aim.power < .045) return;
  shotStart = { x: ball.x, y: ball.y };
  ball.vx = Math.cos(aim.angle) * aim.power * MAX_SPEED;
  ball.vy = Math.sin(aim.angle) * aim.power * MAX_SPEED;
  phase = "rolling";
  resetAim();
  ui.strokes.textContent = ++strokes;
  ui.status.textContent = "Ball rolling";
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
    ui.status.textContent = notice;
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
    ui.status.textContent = notice;
    return;
  }
  ball.vx *= remaining / speed;
  ball.vy *= remaining / speed;
}

function canvasPoint(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - bounds.left) * canvas.width / bounds.width,
    y: (event.clientY - bounds.top) * canvas.height / bounds.height
  };
}

function dragShot(event) {
  const point = canvasPoint(event);
  const dx = aiming.origin.x - point.x;
  const dy = aiming.origin.y - point.y;
  aiming.shot = { angle: Math.atan2(dy, dx), power: Math.min(1, Math.hypot(dx, dy) / MAX_PULL) };
  setPower(aiming.shot.power);
  draw();
}

canvas.addEventListener("pointerdown", event => {
  if (phase !== "ready" || aiming || event.button !== 0) return;
  const point = canvasPoint(event);
  const hitRadius = 20 * canvas.width / canvas.clientWidth;
  if (distance(point, ball) > hitRadius) return;
  event.preventDefault();
  canvas.focus({ preventScroll: true });
  keyboardAim = null;
  aiming = { id: event.pointerId, origin: point, shot: { angle: 0, power: 0 } };
  canvas.setPointerCapture(event.pointerId);
  setPower(0);
  ui.status.textContent = "Aiming";
  draw();
});

canvas.addEventListener("pointermove", event => {
  if (event.pointerId === aiming?.id) dragShot(event);
});

canvas.addEventListener("pointerup", event => {
  if (event.pointerId !== aiming?.id) return;
  dragShot(event);
  const shot = aiming.shot;
  resetAim();
  shoot(shot);
  if (phase === "ready") ui.status.textContent = notice || "Ready to putt";
  draw();
});

function cancelPointer(event) {
  if (event.pointerId !== aiming?.id) return;
  resetAim();
  ui.status.textContent = notice || "Ready to putt";
  draw();
}

canvas.addEventListener("pointercancel", cancelPointer);
canvas.addEventListener("lostpointercapture", cancelPointer);

canvas.addEventListener("keydown", event => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Escape"].includes(event.key)) return;
  event.preventDefault();
  if (phase !== "ready" || aiming) return;
  if (event.key === "Escape") {
    resetAim();
    ui.status.textContent = notice || "Ready to putt";
    draw();
    return;
  }
  keyboardAim ??= { angle: Math.atan2(hole.cup.y - ball.y, hole.cup.x - ball.x), power: .4 };
  switch (event.key) {
    case "ArrowLeft": keyboardAim.angle -= Math.PI / 60; break;
    case "ArrowRight": keyboardAim.angle += Math.PI / 60; break;
    case "ArrowUp": keyboardAim.power = Math.min(1, keyboardAim.power + .05); break;
    case "ArrowDown": keyboardAim.power = Math.max(.05, keyboardAim.power - .05); break;
    case " ": shoot(keyboardAim); return;
  }
  ui.status.textContent = "Aiming";
  setPower(keyboardAim.power);
  draw();
});

for (let index = 0; index < holes.length; index++) {
  const button = document.createElement("button");
  button.type = "button";
  button.addEventListener("click", () => loadHole(index));
  ui["hole-picker"].append(button);
}
ui.reset.addEventListener("click", () => {
  loadHole(holeIndex);
  canvas.focus({ preventScroll: true });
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
requestAnimationFrame(frame);
