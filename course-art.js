"use strict";

function courseRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function outline(points, scale = 1) {
  const path = new Path2D();
  path.moveTo(points[0][0] * scale, points[0][1] * scale);
  for (const [x, y] of points.slice(1)) path.lineTo(x * scale, y * scale);
  path.closePath();
  return path;
}

function oval({ x, y, rx, ry, angle = 0 }, scale = 1) {
  const path = new Path2D();
  path.ellipse(x, y, rx * scale, ry * scale, angle, 0, Math.PI * 2);
  return path;
}

const sandFloorOffset = [1, 4.3];

function sandFloorPath(sand) {
  const floor = new Path2D();
  floor.addPath(outline(sand.outline, .91), new DOMMatrix().translate(...sandFloorOffset));
  return floor;
}

function sandFloorColor(context, { left, right, top, bottom }) {
  const [x, y] = sandFloorOffset;
  const color = context.createLinearGradient(left + x, top + y, right * .55 + x, bottom + y);
  color.addColorStop(0, "#e8b86b");
  color.addColorStop(.47, "#f8d990");
  color.addColorStop(1, "#ffe9ae");
  return color;
}

function paintSand(context, sand) {
  context.save();
  context.translate(sand.x, sand.y);
  context.rotate(sand.angle);
  const { left, right, top, bottom } = sand.bounds;
  const width = right - left;
  const height = bottom - top;
  const basin = outline(sand.outline);
  const lip = context.createLinearGradient(0, top, 0, bottom);
  lip.addColorStop(0, "#c28a46");
  lip.addColorStop(.58, "#e1ae64");
  lip.addColorStop(1, "#efc275");
  context.fillStyle = lip;
  context.fill(basin);
  context.strokeStyle = "#8e592d";
  context.lineWidth = 3.4;
  context.stroke(basin);
  context.clip(basin);

  context.save();
  const floor = sandFloorPath(sand);
  context.fillStyle = sandFloorColor(context, sand.bounds);
  context.fill(floor);
  context.clip(floor);
  context.translate(...sandFloorOffset);
  const rake = context.createLinearGradient(left, 0, right, 0);
  rake.addColorStop(0, "#b7834c00");
  rake.addColorStop(.28, "#b7834c4d");
  rake.addColorStop(.74, "#b7834c59");
  rake.addColorStop(1, "#b7834c00");
  context.strokeStyle = rake;
  context.lineWidth = 1;
  for (let row = 0; row < 5; row++) {
    const y = top + height * (.31 + row * .10);
    context.beginPath();
    context.moveTo(left + width * .09, y + 1.4);
    context.quadraticCurveTo(left + width * .46, y - 4, right - width * .08, y + 1.2);
    context.stroke();
  }
  context.restore();

  const random = courseRandom(Math.round(sand.x * 17 + sand.y * 3));
  const grains = Math.round(width * height * .008);
  for (let i = 0; i < grains; i++) {
    const x = left + random() * width;
    const y = top + random() * height;
    context.beginPath();
    context.arc(x, y, .45 + random() * .5, 0, Math.PI * 2);
    context.fillStyle = i % 3 === 0 ? "#fff4ca" : "#b0804f80";
    context.fill();
  }
  context.restore();
}

function paintSandTracks(context, tracks, opacity = 1) {
  for (const [sand, { path, grains, clip, floor }] of tracks) {
    context.save();
    context.globalAlpha *= opacity;
    context.translate(sand.x, sand.y);
    context.rotate(sand.angle);
    context.clip(clip);
    context.lineJoin = "round";
    context.lineCap = "round";

    // The ball flattens the rake marks using the same color as the surrounding sand.
    context.save();
    context.clip(floor);
    context.globalAlpha *= .62;
    context.lineWidth = 3.8;
    context.strokeStyle = sandFloorColor(context, sand.bounds);
    context.stroke(path);
    context.restore();

    context.globalCompositeOperation = "multiply";
    context.lineWidth = 4.1;
    context.strokeStyle = "#9e7a4e23";
    context.stroke(path);
    context.fillStyle = "#a87f4b44";
    context.fill(grains);

    context.save();
    context.translate(-.16, -.43);
    context.lineWidth = 1.9;
    context.strokeStyle = "#916e4529";
    context.stroke(path);
    context.restore();

    context.clip(floor);
    context.translate(.28, .91);
    context.globalCompositeOperation = "screen";
    context.lineWidth = 1;
    context.strokeStyle = "#ffe1aa3b";
    context.stroke(path);
    context.restore();
  }
}

function paintWater(context, pond, random) {
  context.save();
  context.translate(pond.x, pond.y);
  context.rotate(pond.angle);
  const { left, right, top, bottom } = pond.bounds;
  const bank = outline(pond.outline);
  context.fillStyle = "#2dbbac";
  context.fill(bank);
  context.lineWidth = 6;
  context.strokeStyle = "#174957";
  context.stroke(bank);
  context.clip(bank);

  const water = context.createLinearGradient(left * .6, top, right * .62, bottom);
  water.addColorStop(0, "#37d4df");
  water.addColorStop(.56, "#23a7db");
  water.addColorStop(1, "#2383ca");
  context.fillStyle = water;
  context.fillRect(left, top, right - left, bottom - top);
  context.lineWidth = 15;
  context.strokeStyle = "#6de9ce";
  context.stroke(bank);
  context.lineWidth = 5;
  context.strokeStyle = "#28b8ab";
  context.stroke(bank);

  for (let i = 0; i < 36; i++) {
    const x = left + (right - left) * random();
    const y = top + (bottom - top) * random();
    const length = 5 + random() ** 2 * 26;
    context.lineWidth = i % 3 ? 1.2 : 2.1;
    context.strokeStyle = i % 3 ? "#147db752" : "#b6fffab8";
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + length * .54, y - 2.3, x + length, y + .25);
    context.stroke();
  }
  context.restore();
}

function pondMotion(level) {
  return level.water.map(pond => {
    const random = courseRandom(4417);
    const { left, right, top, bottom } = pond.bounds;
    const ripples = Array.from({ length: 26 }, () => ({
      x: left + random() * (right - left),
      y: top + random() * (bottom - top),
      length: 5 + random() * 23,
      rate: .6 + random() * .7,
      phase: random() * Math.PI * 2
    }));
    const reeds = [];
    const bank = pond.outline;
    for (const grove of [.02, .24, .48, .68, .84]) {
      for (let i = 0; i < 13; i++) {
        const fraction = (1 + grove + (random() - .5) * .08) % 1;
        const [x, y] = bank[Math.floor(fraction * bank.length)];
        const offset = 1.013 + random() * .062;
        reeds.push({
          x: x * offset,
          y: y * offset,
          length: 2 + random() * 8,
          lean: (random() - .5) * 6,
          tone: i % 3 === 0 ? "#cfef68" : "#24865a"
        });
      }
    }
    return { pond, ripples, reeds, shore: outline(bank) };
  });
}

function paintPondMotion(context, pools, seconds, still) {
  for (const { pond, ripples, reeds, shore } of pools) {
    context.save();
    context.translate(pond.x, pond.y);
    context.rotate(pond.angle);
    context.lineCap = "round";
    if (!still) {
      context.save();
      context.clip(shore);
      context.lineWidth = 1;
      context.strokeStyle = "#d5fffe";
      for (const ripple of ripples) {
        const wave = seconds * ripple.rate + ripple.phase;
        const y = ripple.y + Math.sin(wave) * 4;
        const length = ripple.length * (.6 + .4 * Math.cos(wave) ** 2);
        context.globalAlpha = .05 + .19 * (.5 + .5 * Math.sin(wave - 1.2)) ** 2;
        context.beginPath();
        context.moveTo(ripple.x - length / 2, y);
        context.quadraticCurveTo(ripple.x, y - 1.8, ripple.x + length / 2, y);
        context.stroke();
      }
      context.restore();
    }
    context.lineWidth = .9;
    for (const reed of reeds) {
      const breeze = still ? 0 : Math.sin(seconds * 2.35 + reed.x * .05 + reed.y * .03) * reed.length * .26;
      context.beginPath();
      context.moveTo(reed.x, reed.y);
      context.quadraticCurveTo(reed.x + breeze * .23, reed.y - reed.length * .62,
        reed.x + reed.lean + breeze, reed.y - reed.length);
      context.strokeStyle = reed.tone;
      context.stroke();
    }
    context.restore();
  }
}

function paintTrackBorder(context, course, edge) {
  const perimeter = edge.reduce((length, [x, y], index) => {
    const [nextX, nextY] = edge[(index + 1) % edge.length];
    return length + Math.hypot(nextX - x, nextY - y);
  }, 0);
  const stripe = perimeter / (2 * Math.round(perimeter / 32));

  context.save();
  context.lineWidth = 20;
  context.strokeStyle = "#101116";
  context.stroke(course);
  context.lineWidth = 17;
  context.lineCap = "butt";
  context.strokeStyle = "#ffffff";
  context.setLineDash([stripe, stripe]);
  context.stroke(course);
  context.restore();
}

function paintRock(context, { x, y, r }) {
  context.fillStyle = "#2a342f55";
  context.fill(oval({ x: x + 4, y: y + 5, rx: r, ry: r * .9 }));
  const stone = context.createLinearGradient(x - r, y - r, x + r, y + r);
  stone.addColorStop(0, "#b0b1a1");
  stone.addColorStop(.55, "#828b7c");
  stone.addColorStop(1, "#566455");
  context.fillStyle = stone;
  context.fill(oval({ x, y, rx: r, ry: r }));
}

function paintCourse(context, level, index) {
  const random = courseRandom(4649 + index * 127);
  const course = outline(level.edge);
  context.lineJoin = "round";
  context.lineCap = "round";

  // The turf covers the inner half of the stroke, leaving the rail outside the play area.
  paintTrackBorder(context, course, level.edge);

  context.save();
  context.clip(course);
  context.fillStyle = "#67d33e";
  context.fill(course);
  for (const sand of level.sand) paintSand(context, sand);
  for (const pond of level.water) paintWater(context, pond, random);
  for (const rock of level.rocks) paintRock(context, rock);

  const { x, y } = level.cup;
  const cup = new Path2D();
  cup.arc(x, y, CUP_RADIUS, 0, Math.PI * 2);
  const inset = context.createLinearGradient(x - 8, y - 10, x + 8, y + 14);
  inset.addColorStop(0, "#121e29");
  inset.addColorStop(.74, "#192c35");
  inset.addColorStop(1, "#4d6787");
  context.fillStyle = inset;
  context.fill(cup);
  context.lineWidth = 2.4;
  context.strokeStyle = "#ecffb7";
  context.stroke(cup);

  context.fillStyle = "#ffefad";
  for (const offset of [-21, 21]) {
    context.beginPath();
    context.arc(level.tee.x + offset, level.tee.y + 3, 2.75, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}
