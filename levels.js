"use strict";

function bunker(x, y, rx, ry, angle = 0) {
  return makeHazard(x, y, rx, ry, angle, [
    [-.99,.02],[-.7,-.65],[-.21,-.83],[.21,-.54],[.66,-.73],[.99,-.21],
    [.77,.55],[.34,.90],[-.18,.67],[-.67,.77],[-.93,.41]
  ]);
}

function pond(x, y, rx, ry, angle = 0) {
  return makeHazard(x, y, rx, ry, angle, [
    [-.99,-.18],[-.83,-.60],[-.50,-.93],[-.13,-.76],[.37,-.83],[.80,-.45],
    [.96,.08],[.86,.45],[.51,.79],[.13,.72],[-.35,.92],[-.78,.58]
  ]);
}

function device(type, x, y, width, height, angle = 0) {
  return { type, x, y, width, height, angle, cos: Math.cos(angle), sin: Math.sin(angle) };
}

function makeLevels() {
  return [
    {
      name: "First Light",
      par: 1, limit: 3, sky: 0,
      hint: "Drag back from the ball and release to putt.",
      tee: { x: 245, y: 315 }, cup: { x: 603, y: 264 },
      edge: [[153, 315], [205, 231], [354, 206], [482, 217], [612, 179], [701, 219],
        [735, 292], [682, 377], [529, 385], [394, 422], [229, 405], [155, 377]]
    },
    {
      name: "Willow Bend",
      par: 2, limit: 4, sky: 1,
      hint: "Lay up around the inside bunker before turning toward the flag.",
      tee: { x: 181, y: 424 }, cup: { x: 669, y: 173 },
      edge: [[103, 381], [186, 327], [360, 325], [449, 295], [517, 198], [602, 110],
        [711, 101], [783, 149], [782, 230], [655, 273], [632, 356], [527, 459],
        [398, 495], [198, 504], [97, 462]],
      sand: [bunker(460, 359, 52, 28, -.43)]
    },
    {
      name: "Kingfisher Run",
      par: 2, limit: 3, sky: 2,
      hint: "Bank off the red bumper, or take the long way around the pond.",
      tee: { x: 173, y: 361 }, cup: { x: 719, y: 328 },
      edge: [[90, 323], [194, 225], [311, 205], [363, 119], [488, 111], [556, 170],
        [698, 217], [816, 264], [826, 380], [725, 446], [583, 448], [477, 492],
        [305, 486], [174, 463], [90, 414]],
      sand: [bunker(557, 426, 34, 20, .1)],
      water: [pond(455, 320, 111, 66, -.07)],
      bumper: { x: 434, y: 185, angle: -.11 }
    },
    {
      name: "Jetstream",
      par: 2, limit: 3, sky: 0,
      hint: "Roll over the boost pad’s green chevrons to pick up speed.",
      tee: { x: 144, y: 459 }, cup: { x: 747, y: 148 },
      edge: [[71, 432], [142, 371], [271, 352], [390, 267], [519, 212], [665, 86],
        [801, 75], [841, 137], [810, 226], [643, 287], [510, 357], [340, 453], [194, 518], [79, 514]],
      sand: [bunker(546, 298, 56, 24, -.36), bunker(751, 194, 32, 15, -.25)],
      devices: [device("boost", 336, 358, 67, 42, -.43)]
    },
    {
      name: "Trestle Crossing",
      par: 2, limit: 3, sky: 0,
      hint: "Aim down the middle of the bridge, then turn toward the flag.",
      tee: { x: 151, y: 345 }, cup: { x: 727, y: 236 },
      edge: [[88, 288], [163, 221], [292, 223], [387, 244], [510, 233], [628, 158],
        [760, 174], [820, 251], [808, 350], [726, 400], [535, 412], [410, 446],
        [260, 444], [127, 420], [82, 369]],
      sand: [bunker(654, 345, 38, 24, -.35)],
      water: [pond(436, 328, 87, 157, -.09)],
      devices: [device("bridge", 435, 324, 210, 50, -.074)]
    },
    {
      name: "Crosswind Bend",
      par: 3, limit: 4, sky: 1,
      hint: "Send a shot through the wind streaks to curve up the bend.",
      tee: { x: 149, y: 459 }, cup: { x: 739, y: 155 },
      edge: [[82, 417], [182, 371], [344, 369], [405, 334], [451, 229], [526, 125],
        [679, 62], [798, 86], [835, 164], [759, 226], [632, 245], [584, 300],
        [592, 412], [493, 500], [236, 524], [85, 492]],
      sand: [bunker(366, 480, 52, 18), bunker(634, 155, 40, 21, -.22)],
      rocks: [{ x: 537, y: 407, r: 16 }],
      devices: [device("fan", 467, 372, 168, 107, -1.39)]
    },
    {
      name: "Switchback",
      par: 5, limit: 6, sky: 1,
      hint: "Stage your shots at the ends of the three lanes.",
      tee: { x: 159, y: 485 }, cup: { x: 775, y: 132 },
      edge: [[97, 124], [146, 78], [773, 78], [824, 106], [824, 153], [773, 188],
        [242, 188], [225, 211], [225, 256], [248, 276], [735, 276], [793, 304],
        [808, 476], [755, 528], [181, 541], [108, 499], [112, 457], [163, 425],
        [628, 425], [658, 406], [658, 375], [634, 364], [146, 364], [97, 326]],
      sand: [bunker(476, 505, 52, 17, -.02), bunker(523, 299, 44, 16, -.13), bunker(627, 159, 43, 14, .1)],
      rocks: [{ x: 738, y: 371, r: 13 }],
      devices: [device("boost", 398, 468, 67, 33), device("boost", 393, 129, 65, 32)]
    },
    {
      name: "Twin Channels",
      par: 3, limit: 4, sky: 2,
      hint: "Cross the first bridge, then line up the narrower second deck.",
      tee: { x: 125, y: 403 }, cup: { x: 789, y: 160 },
      edge: [[68, 353], [173, 274], [277, 277], [441, 243], [530, 216], [651, 119],
        [794, 92], [843, 161], [812, 241], [703, 260], [631, 323], [533, 380],
        [422, 456], [183, 483], [76, 455]],
      sand: [bunker(443, 397, 32, 17, .32), bunker(722, 218, 28, 15, -.18)],
      water: [pond(310, 365, 61, 141, -.08), pond(578, 294, 56, 128, -.10)],
      devices: [
        device("bridge", 309, 381, 155, 46, -.14),
        device("bridge", 578, 296, 145, 43, -.55)
      ]
    },
    {
      name: "Lantern Loop",
      par: 4, limit: 5, sky: 2,
      hint: "Use the bank and the wind to come back around the loop.",
      tee: { x: 149, y: 156 }, cup: { x: 168, y: 454 },
      edge: [[80, 122], [173, 80], [414, 100], [599, 78], [735, 108], [809, 177],
        [829, 334], [771, 445], [636, 515], [424, 527], [178, 512], [79, 474],
        [81, 425], [172, 373], [427, 398], [594, 371], [650, 326], [655, 247],
        [588, 199], [433, 233], [257, 227], [144, 222], [78, 191]],
      sand: [bunker(477, 156, 43, 25, -.30), bunker(757, 387, 22, 41, -.32)],
      water: [pond(532, 462, 61, 38, .11)],
      rocks: [{ x: 744, y: 259, r: 18 }],
      devices: [device("fan", 730, 280, 136, 94, 1.31), device("boost", 332, 452, 59, 37, Math.PI)]
    },
    {
      name: "Cloudbreak",
      par: 3, limit: 3, sky: 2,
      hint: "The pad sets up the bridge. Use the fan to turn toward the upper green.",
      tee: { x: 137, y: 486 }, cup: { x: 752, y: 128 },
      edge: [[76, 412], [156, 368], [320, 370], [387, 331], [477, 290], [537, 261],
        [553, 145], [640, 86], [741, 60], [812, 84], [831, 143], [779, 191],
        [680, 214], [659, 305], [610, 358], [543, 434], [426, 505], [206, 540], [83, 522]],
      sand: [bunker(225, 423, 34, 21, -.17), bunker(693, 176, 32, 17, .25)],
      water: [pond(447, 408, 73, 150, .18)],
      rocks: [{ x: 587, y: 326, r: 14 }, { x: 664, y: 126, r: 12 }],
      devices: [
        device("boost", 298, 442, 59, 42, -.30),
        device("bridge", 446, 404, 183, 41, -.30),
        device("fan", 569, 315, 140, 78, -1.11)
      ]
    }
  ].map(level => ({
    sand: [], water: [], rocks: [], devices: [],
    ...level,
    edge: roundTrackEdge(level.edge)
  }));
}
