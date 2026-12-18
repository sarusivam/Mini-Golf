"use strict";

const BRIDGE_RAIL_RADIUS = 3.3;

function deviceLocal(point, device) {
  const dx = point.x - device.x;
  const dy = point.y - device.y;
  return { x: dx * device.cos + dy * device.sin, y: dy * device.cos - dx * device.sin };
}

function insideDevice(point, device) {
  const local = deviceLocal(point, device);
  return Math.abs(local.x) <= device.width / 2 && Math.abs(local.y) <= device.height / 2;
}

function bridgeRailBounce(body, bridge) {
  const point = deviceLocal(body, bridge);
  const end = bridge.width / 2 - BRIDGE_RAIL_RADIUS;
  const x = Math.max(-end, Math.min(end, point.x));
  const side = Math.sign(point.y);
  const y = side * (bridge.height / 2 + BRIDGE_RAIL_RADIUS);
  const radius = BALL_RADIUS + BRIDGE_RAIL_RADIUS;
  if (!side || (point.x - x) ** 2 + (point.y - y) ** 2 >= radius ** 2) return false;
  return pushOff(body, {
    x: bridge.x + x * bridge.cos - y * bridge.sin,
    y: bridge.y + x * bridge.sin + y * bridge.cos
  }, radius, .76);
}

function applyItemForces(body, devices) {
  let contact;
  for (const state of devices) {
    const { item } = state;
    if (item.type === "bridge" || !insideDevice(body, item)) continue;
    if (item.type === "boost" && !state.used) {
      body.vx = body.vx * .70 + item.cos * 395;
      body.vy = body.vy * .70 + item.sin * 395;
      state.used = true;
      contact = "boost";
    } else if (item.type === "fan" && state.windTime < .64 && Math.hypot(body.vx, body.vy) > 36) {
      body.vx += item.cos * 570 * STEP;
      body.vy += item.sin * 570 * STEP;
      if (!state.windTime) contact = "fan";
      state.windTime += STEP;
    }
  }
  return contact;
}

function drawBridge(context, width, height) {
  panel(-width / 2, -height / 2, width, height, "#cc8658", "#633842", 4, 2.3);
  for (let board = -width / 2 + 5, i = 0; board < width / 2 - 7; board += 12, i++) {
    context.fillStyle = i % 2 ? "#eeb17a" : "#f9c28b";
    context.fillRect(board, -height / 2 + 1, Math.min(9.5, width / 2 - board - 2), height - 2);
  }

  const radius = BRIDGE_RAIL_RADIUS;
  const end = width / 2 - radius;
  const railY = height / 2 + radius;
  for (const y of [-railY, railY]) {
    context.save();
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(-end, y);
    context.lineTo(end, y);
    context.lineWidth = radius * 2;
    context.strokeStyle = "#202733";
    context.stroke();
    context.beginPath();
    context.moveTo(-end, y - .62);
    context.lineTo(end, y - .62);
    context.lineWidth = 2.9;
    context.strokeStyle = "#f35363";
    context.stroke();
    context.fillStyle = "#ffe6a0";
    for (const x of [-end, 0, end]) {
      context.beginPath();
      context.arc(x, y - .4, 1.25, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
}

function drawBoostPad(context, width, height, time) {
  const x = -width / 2;
  const y = -height / 2;
  panel(x, y, width, height, "#f44661", "#1d2633", 9, 4);
  panel(x + 5, y + 5, width - 10, height - 10, "#24313a", "#872c4d", 5, 1.7);
  const pulse = Math.floor(time * 5) % 3;
  const chevronHeight = Math.min(9.2, height * .22);
  for (let i = 0; i < 3; i++) {
    const offset = (i - 1) * width * .21;
    context.beginPath();
    context.moveTo(offset - 7, -chevronHeight);
    context.lineTo(offset + 2, -chevronHeight);
    context.lineTo(offset + 9, 0);
    context.lineTo(offset + 2, chevronHeight);
    context.lineTo(offset - 7, chevronHeight);
    context.lineTo(offset, 0);
    context.closePath();
    context.fillStyle = i === pulse ? "#eafe7e" : "#8de34e";
    context.fill();
  }
  context.strokeStyle = "#ffc89e";
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(x + 9, y + 2.7);
  context.lineTo(-x - 9, y + 2.7);
  context.stroke();
}

function drawFan(context, width, height, time) {
  const inlet = -width / 2;
  const outlet = width / 2;
  context.save();
  const airflow = new Path2D();
  airflow.roundRect(inlet, -height / 2, width, height, 11);
  context.clip(airflow);
  const haze = context.createLinearGradient(inlet, 0, outlet, 0);
  haze.addColorStop(0, "#91f2df3f");
  haze.addColorStop(.67, "#afffe521");
  haze.addColorStop(1, "#afffe500");
  context.fillStyle = haze;
  context.fillRect(inlet, -height / 2, width, height);

  context.lineCap = "round";
  for (let row = 0; row < 5; row++) {
    const y = (row - 2) * height * .16;
    for (let stream = 0; stream < 3; stream++) {
      const length = 24 + (row % 3) * 11 + (stream % 2) * 6;
      const repeat = width + length;
      const tip = inlet + (row * 29 + stream * repeat / 3 + time * (72 + row * 7)) % repeat;
      const tail = tip - length;
      const curve = Math.sin(time * 3.4 + row * 1.2 + stream * 2) * 3.5;
      const stroke = context.createLinearGradient(tail, 0, tip, 0);
      stroke.addColorStop(0, "#ecfff300");
      stroke.addColorStop(.54, "#d4fff1a0");
      stroke.addColorStop(.82, "#f7fff1df");
      stroke.addColorStop(1, "#f7fff100");
      context.strokeStyle = stroke;
      context.lineWidth = row % 2 ? 1.55 : 2.15;
      context.beginPath();
      context.moveTo(tail, y - curve);
      context.bezierCurveTo(tail + length * .42, y + curve, tip - length * .22, y + curve, tip, y);
      context.stroke();
    }
  }
  context.restore();

  panel(inlet - 8, -20, 25, 40, "#425464", "#202936", 6, 3.1);
  panel(inlet - 4, -15, 17, 30, "#263542", "#7497a1", 4, 1.5);
  context.save();
  context.translate(inlet + 4.5, 0);
  context.rotate(time * 13);
  for (let blade = 0; blade < 3; blade++) {
    context.rotate(2 * Math.PI / 3);
    context.beginPath();
    context.ellipse(4.3, 0, 4.2, 1.8, .35, 0, Math.PI * 2);
    context.fillStyle = "#a4f3dc";
    context.fill();
  }
  context.restore();
  context.beginPath();
  context.arc(inlet + 4.5, 0, 2, 0, Math.PI * 2);
  context.fillStyle = "#f7fbcd";
  context.fill();
}

function drawCourseDevice(context, item, time) {
  const { x, y, angle, width, height, type } = item;
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  if (type === "bridge") drawBridge(context, width, height);
  else if (type === "boost") drawBoostPad(context, width, height, time);
  else drawFan(context, width, height, time);
  context.restore();
}
