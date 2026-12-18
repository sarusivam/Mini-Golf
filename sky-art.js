"use strict";

const skyPalettes = [
  {
    zenith: "#238fd6", middle: "#5dd2f3", horizon: "#bbf0ed",
    glow: "#ffda68", disc: "#ffed91", orb: [.78, .22], cloud: "#f4fff4", shade: "#9bdeed"
  },
  {
    zenith: "#6445a5", middle: "#e069a6", horizon: "#ffc87b",
    glow: "#ffac71", disc: "#ffe68f", orb: [.17, .65], cloud: "#ffcab9", shade: "#c87ab2"
  },
  {
    zenith: "#17234f", middle: "#324995", horizon: "#5c84c4",
    glow: "#91c6ff", disc: "#fff2b6", orb: [.19, .23], cloud: "#879be1", shade: "#5269b1"
  }
];

const cloudForms = [
  [.08, .30, .20, .091, .83],
  [.26, .54, .18, .066, .41],
  [.58, .17, .25, .096, .48],
  [.91, .36, .22, .094, .82],
  [.15, .78, .30, .125, .92],
  [.63, .72, .23, .105, .72],
  [.88, .85, .33, .108, .85]
];
let cloudShape;
const starColors = ["#fff4d724", "#fff4d750", "#fff4d77e", "#fff4d7b0", "#fff4d7df"];
let starPaths = [];

function skyEase(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function makeCloudShape() {
  const shape = new Path2D();
  shape.moveTo(-.82, .31);
  shape.bezierCurveTo(-1.08, .20, -.98, -.09, -.74, -.12);
  shape.bezierCurveTo(-.72, -.41, -.38, -.54, -.21, -.34);
  shape.bezierCurveTo(-.12, -.79, .38, -.8, .51, -.31);
  shape.bezierCurveTo(.75, -.45, .9, -.18, .85, -.07);
  shape.bezierCurveTo(1.12, -.04, 1.19, .25, .92, .34);
  shape.bezierCurveTo(.56, .45, -.16, .45, -.82, .31);
  shape.closePath();
  return shape;
}

function paintSunGlow(context, colors, width, height, index) {
  const x = width * colors.orb[0];
  const y = height * colors.orb[1];
  const unit = Math.min(width, height);
  const glowRadius = unit * (index === 2 ? .15 : .34);
  const glow = context.createRadialGradient(x, y, 1, x, y, glowRadius);
  glow.addColorStop(0, colors.glow + (index === 2 ? "85" : "cc"));
  glow.addColorStop(.34, colors.glow + "40");
  glow.addColorStop(1, colors.glow + "00");
  context.fillStyle = glow;
  context.fillRect(x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2);
  context.beginPath();
  context.arc(x, y, unit * (index === 2 ? .025 : .034), 0, Math.PI * 2);
  context.fillStyle = colors.disc;
  context.fill();
  context.lineWidth = 1.8;
  context.strokeStyle = index === 2 ? "#a9bdfa" : "#fff9c9";
  context.stroke();
  if (index === 2) {
    const radius = unit * .025;
    context.fillStyle = "#899eb438";
    for (const [dx, dy, size] of [[-.35, -.23, .35], [.22, .35, .30], [.38, -.24, .24]]) {
      context.beginPath();
      context.arc(x + dx * radius, y + dy * radius, radius * size, 0, Math.PI * 2);
      context.fill();
    }
  }
}

function prepareSky(width, height) {
  if (width < 1 || height < 1) return;
  cloudShape ??= makeCloudShape();
  starPaths = starColors.map(() => new Path2D());
  const random = courseRandom(10631);
  for (let i = 0; i < 93; i++) {
    const x = random() * width;
    const y = random() ** 1.3 * height;
    const radius = .34 + random() ** 3 * .95;
    const brightness = (.23 + random() * .7) * (1 - y / height * .65);
    const path = starPaths[Math.floor(brightness * starPaths.length)];
    path.moveTo(x + radius, y);
    path.arc(x, y, radius, 0, Math.PI * 2);
    path.closePath();
    if (i % 13 === 0) {
      path.moveTo(x - 3.9, y);
      path.quadraticCurveTo(x - .9, y - .6, x, y - 4.5);
      path.quadraticCurveTo(x + .7, y - .65, x + 3.9, y);
      path.quadraticCurveTo(x + .7, y + .7, x, y + 4.5);
      path.quadraticCurveTo(x - .7, y + .7, x - 3.9, y);
      path.closePath();
    }
  }
}

function paintSkyLayer(context, width, height, index) {
  const colors = skyPalettes[index];
  const horizon = context.createLinearGradient(0, 0, 0, height);
  horizon.addColorStop(0, colors.zenith);
  horizon.addColorStop(.56, colors.middle);
  horizon.addColorStop(1, colors.horizon);
  context.fillStyle = horizon;
  context.fillRect(0, 0, width, height);
  if (index === 2) {
    for (let i = 0; i < starPaths.length; i++) {
      context.fillStyle = starColors[i];
      context.fill(starPaths[i]);
    }
  }
  paintSunGlow(context, colors, width, height, index);
}

function drawClouds(context, width, height, time, colors, opacity) {
  for (const [index, form] of cloudForms.entries()) {
    const [position, elevation, span, depth, density] = form;
    const spread = Math.min(width * span * .57, height * .29);
    const size = Math.min(height * depth, spread * .66);
    const spanWithPadding = width + spread * 3;
    const x = (position * width + spread * 1.5 + time * (3 + index * .28)) % spanWithPadding - spread * 1.5;
    context.save();
    context.globalAlpha = opacity * density;
    context.translate(x, elevation * height);
    context.scale(index % 2 ? -spread : spread, size);
    context.fillStyle = colors.shade;
    context.fill(cloudShape);
    context.save();
    context.clip(cloudShape);
    context.translate(-.07, -.14);
    context.fillStyle = colors.cloud;
    context.fill(cloudShape);
    context.restore();
    context.restore();
  }
}

function paintSky(context, width, height, time, phase) {
  const first = Math.floor(phase);
  const second = Math.min(skyPalettes.length - 1, first + 1);
  const blend = phase - first;
  paintSkyLayer(context, width, height, first);
  if (blend > 0) {
    context.globalAlpha = blend;
    paintSkyLayer(context, width, height, second);
    context.globalAlpha = 1;
  }

  drawClouds(context, width, height, time, skyPalettes[first], 1 - blend);
  if (blend > 0) drawClouds(context, width, height, time, skyPalettes[second], blend);
}
