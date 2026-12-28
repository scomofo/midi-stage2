/**
 * World Tour scenery. Only the static room is painted here, once per viewport
 * or venue change. The live light rig, performers and crowd composite above it.
 * The original poster is 1440 × 900, with the top 110 units reserved for the HUD.
 */
const WIDTH = 1440;
const HUD = 110;
const HEIGHT = 900 - HUD;

type Paint = string | CanvasGradient;
type Point = [number, number];
type Palette = readonly [string, string];
type Room = { colors: Palette; paint: (brush: Brush) => void; flownSpeakers: boolean };

const rooms: Record<string, Room> = {
  garage: { colors: ["#ffac62", "#48e1cc"], paint: garage, flownSpeakers: false },
  "neon-club": { colors: ["#fb487c", "#3de9ec"], paint: club, flownSpeakers: true },
  "music-hall": { colors: ["#ffa858", "#83acff"], paint: hall, flownSpeakers: true },
  amphitheater: { colors: ["#ff803e", "#ff497c"], paint: sunburst, flownSpeakers: false },
  "world-arena": { colors: ["#32defd", "#c46eff"], paint: stadium, flownSpeakers: true },
};

function roomFor(venueId: string) {
  return Object.hasOwn(rooms, venueId) ? rooms[venueId] : rooms.garage;
}

export function tourColors(venueId: string): Palette {
  return roomFor(venueId).colors;
}

export function createTourArt(
  venueId: string,
  w: number,
  h: number,
  dpr: number,
): HTMLCanvasElement {
  const surface = document.createElement("canvas");
  surface.width = Math.max(1, Math.round(w * dpr));
  surface.height = Math.max(1, Math.round(h * dpr));
  const ctx = surface.getContext("2d")!;
  ctx.scale(surface.width / WIDTH, surface.height / HEIGHT);
  ctx.translate(0, -HUD);
  const brush = makeBrush(ctx);
  const room = roomFor(venueId);
  room.paint(brush);
  paintStage(brush, room);
  return surface;
}

// Coordinate noise keeps every poster, mountain and wristband fixed on resize.
function noise(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function alpha(color: string, opacity: number) {
  return (
    color +
    Math.round(255 * Math.min(1, Math.max(0, opacity)))
      .toString(16)
      .padStart(2, "0")
  );
}

type Brush = ReturnType<typeof makeBrush>;

function makeBrush(ctx: CanvasRenderingContext2D) {
  function rect(x: number, y: number, w: number, h: number, color: Paint, radius = 0) {
    ctx.fillStyle = color;
    if (!radius) {
      ctx.fillRect(x, y, w, h);
      return;
    }
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }

  function gradient(x: number, y: number, x1: number, y1: number, ...colors: string[]) {
    const paint = ctx.createLinearGradient(x, y, x1, y1);
    colors.forEach((color, index) => paint.addColorStop(index / (colors.length - 1), color));
    return paint;
  }

  function finish(fill: Paint | null, stroke?: string, width = 1) {
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function polygon(points: Point[], fill: Paint | null, stroke?: string, width = 1) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    finish(fill, stroke, width);
  }

  function line(x: number, y: number, x1: number, y1: number, color: string, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x1, y1);
    finish(null, color, width);
  }

  function ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    fill: Paint,
    stroke?: string,
    width = 1,
  ) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    finish(fill, stroke, width);
  }

  function glow(x: number, y: number, w: number, h: number, color: string, intensity: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const paint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    paint.addColorStop(0, alpha(color, intensity));
    paint.addColorStop(0.29, alpha(color, intensity * 0.45));
    paint.addColorStop(0.65, alpha(color, intensity * 0.11));
    paint.addColorStop(1, alpha(color, 0));
    rect(-1, -1, 2, 2, paint);
    ctx.restore();
  }

  function wings(draw: (side: 0 | 1) => void) {
    for (const side of [0, 1] as const) {
      ctx.save();
      if (side) {
        ctx.translate(WIDTH, 0);
        ctx.scale(-1, 1);
      }
      draw(side);
      ctx.restore();
    }
  }

  function truss(
    x: number,
    y: number,
    x1: number,
    y1: number,
    width = 18,
    color = "#0a0c18",
    rim = "#46465b",
  ) {
    const length = Math.hypot(x1 - x, y1 - y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(y1 - y, x1 - x));
    for (const side of [-1, 1]) {
      const edge = (side * width) / 2;
      rect(0, edge - 2, length, 5, color);
      line(0, edge - 1.5, length, edge - 1.5, rim);
    }
    for (let offset = 0; offset < length - width; offset += width) {
      line(offset, -width * 0.5, offset + width, width * 0.5, color, 3);
      line(offset, width * 0.5, offset + width, -width * 0.5, color, 2);
    }
    ctx.restore();
  }

  function cable(x: number, y: number, x1: number, y1: number, sag: number, width = 2) {
    ctx.strokeStyle = "#090b11";
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + x1) / 2, (y + y1) / 2 + sag, x1, y1);
    ctx.stroke();
  }

  function light(x: number, y: number, radius: number) {
    glow(x, y, radius * 6, radius * 6, "#ffc36a", 0.7);
    glow(x, y, radius * 1.8, radius * 1.8, "#ffc36a", 0.7);
    ellipse(x, y, radius, radius, alpha("#fff3cf", 0.98));
  }

  return { ctx, rect, gradient, polygon, line, ellipse, glow, wings, truss, cable, light };
}

function garage(brush: Brush) {
  const { ctx, rect, gradient, polygon, line, ellipse, glow, wings, truss, cable, light } = brush;

  rect(0, 85, WIDTH, 380, gradient(0, 85, 0, 425, "#131b23", "#584035", "#362826", "#261c1e"));
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 24; j++) {
      const y = 118 + i * 23,
        x = -62 + 70 * j + (i % 2) * 34;
      rect(x, y, 68, 21, alpha("#140e1c", noise(i * 100 + j) * 0.45));
    }
  }
  rect(365, 161, 710, 268, "#090c10");
  for (let j = 0; j < 30; j++) {
    const y = 166 + j * 8.5;
    rect(377, y, 686, 8.5, gradient(0, y, 0, y + 8.5, "#374247", "#242930", "#1c2127", "#0d1518"));
  }
  for (let j = 0; j < 26; j++) rect(379 + 26 * j, 166, 14, 250, alpha("#050f17", noise(j) * 0.23));
  for (let j = 0; j < 13; j++) {
    const x = 382 + j * 52;
    rect(x, 174, 48, 44, "#17232b");
    rect(x + 2, 176, 44, 40, gradient(0, 176, 0, 217, "#376767", "#b5f7d7"));
    line(x + 23, 175, x + 23, 218, "#13232a", 3);
  }
  glow(720, 211, 610, 138, "#75ffd8", 0.48);
  // Bay number stencilled on the roll-up door.
  ctx.save();
  ctx.translate(720, 301);
  ctx.transform(1, 0, -0.16, 1, 0, 0);
  ctx.fillStyle = "#9fa88866";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '700 108px "IBM Plex Sans", sans-serif';
  ctx.letterSpacing = "-6px";
  ctx.fillText("02", 0, 0);
  ctx.restore();
  wings((k) => {
    for (const j of [55, 113, 330, 1100]) {
      rect(j, 110, 11, 307, "#181715");
      rect(j, 110, 2, 284, "#685039");
    }
    rect(146, 184, 168, 161, "#140f13");
    rect(151, 188, 158, 153, "#5f3828");
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(171 + (i % 3) * 49, 224 + Math.floor(i / 3) * 62);
      ctx.rotate(noise(i + 6) * 0.16 - 0.07);
      const c = ["#ff9a57", "#e9d8ab", "#79c3a3"][(i + k) % 3];
      rect(-24, -34, 51, 70, "#211115");
      rect(-22, -32, 47, 66, c);
      ellipse(1, -4, 20, 20, "#211623");
      for (let j = 0; j < 6; j++) rect(-18, 15 + j * 2.6, 36, 1.4, "#211623");
      for (let j = 0; j < 5; j++) rect(-17 + j * 7, -10, 4, noise(i + j) * 23, c);
      rect(-8, -34, 14, 5, "#928470");
      ctx.restore();
    }
    truss(0, 125, 481, 133, 21);
    cable(110, 126, 364, 122, 83, 3);
    cable(95, 125, 368, 125, 54);
    cable(270, 122, 486, 117, 117);
    for (const [x, y] of [
      [94, 218],
      [363, 205],
      [555, 162],
    ]) {
      line(x, 108, x, y, "#070b13", 3);
      polygon(
        [
          [x - 19, y],
          [x + 19, y],
          [x + 7, y - 13],
          [x - 7, y - 13],
        ],
        "#161519",
      );
      ellipse(x, y, 17, 3, "#fbab56");
      light(x, y + 3, 6);
      glow(x, y + 54, 91, 146, "#ff782e", 0.35);
    }
    for (let j = 0; j < 4; j++) rect(11, 248 + j * 24, 88, 15, "#151721");
  });
}

function club(brush: Brush) {
  const { rect, gradient, polygon, glow, wings, truss } = brush;

  rect(0, 85, WIDTH, 355, gradient(0, 115, 0, 420, "#121028", "#230b32", "#46234a", "#131735"));
  for (let i = 0; i < 44; i++) {
    const x = 29 + i * 32,
      y = 164 + noise(i) * 142;
    rect(x, y, 25, 420 - y, "#050a20");
    rect(x + 5, y + 5, 2, 396 - y, alpha(i % 2 ? "#23ceda" : "#f25299", 0.44));
    for (let j = 0; j < 8; j++)
      rect(x + 10, y + 5 + 9 * j, 11, 4, alpha("#13d4fb", noise(i * 7 + j) * 0.4));
  }
  wings((i) => {
    const c = i ? "#38f8ff" : "#ff357a";
    glow(220, 278, 370, 220, c, 0.4);
    for (let j = 0; j < 6; j++) {
      const a = 15 + j * 102,
        y = 102 + j * 21;
      const pts: Point[] = [
        [a, 414],
        [a, 279 + j * 13],
        [a + 185, y],
        [721, y],
      ];
      polygon(pts, null, alpha(c, 0.2), 14);
      polygon(pts, null, c, 4);
      polygon(pts, null, "#ffffff", 1.1);
    }
    truss(0, 189, 162, 108);
    truss(76, 440, 76, 111);
    for (let j = 0; j < 7; j++) rect(291 + j * 8, 238 - j * 9, 4, 151 + j * 9, alpha(c, 0.7));
  });
}

function hall(brush: Brush) {
  const { ctx, rect, gradient, ellipse, glow, wings, light } = brush;

  rect(0, 86, WIDTH, 370, gradient(0, 106, 0, 420, "#090e27", "#4e2840", "#271b27", "#181322"));
  // The organ pipes and brass arches are distinct even with the lights off.
  for (let i = 0; i < 170; i++) {
    const x = 132 + i * 7,
      y = 159 + 29 * Math.sin(i * 0.19) + 47 * Math.abs(Math.sin(i * 0.048));
    rect(x, y, 6, 270, gradient(x, 0, x + 6, 0, "#242134", "#ba784a", "#41303c", "#151528"));
  }
  wings(() => {
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = "#2b1d22";
      ctx.lineWidth = 41;
      ctx.beginPath();
      ctx.arc(720, 435, 335 + 46 * i, Math.PI, 2 * Math.PI);
      ctx.stroke();
      ctx.strokeStyle = "#d7a36d";
      ctx.lineWidth = 3;
      ctx.stroke();
      for (let j = 0; j < 28; j++) {
        const rad = 339 + 46 * i,
          a = j * 0.056;
        ellipse(720 - rad * Math.cos(a), 435 - rad * Math.sin(a), 2.3, 2.3, "#ffe19c");
      }
    }
    for (let j = 0; j < 15; j++) {
      const x = j * 19;
      rect(x, 102, 19, 340, gradient(x, 0, x + 19, 0, "#261326", "#6e2339", "#361326", "#1a1523"));
    }
    for (let i = 0; i < 3; i++) {
      const y = 178 + i * 98;
      for (let j = 0; j < 61; j++) {
        const x = j * 4,
          h = y + 51 * (x / 244) ** 2;
        rect(x, h, 4, 42, "#382537");
        rect(x, h, 4, 4, "#ecba78");
        rect(x, h + 37, 4, 3, "#996640");
        if (j % 4 === 0) ellipse(x, h + 21, 3, 9, "#b37649");
        if (j % 3 === 0) ellipse(x, h - 8, 4, 6, "#110e1b");
      }
    }
    for (const x of [233, 270, 309]) {
      rect(x, 128, 25, 312, gradient(x, 0, x + 25, 0, "#4c2c2d", "#bc8251", "#6f513e", "#201623"));
      for (let j = 0; j < 4; j++) {
        rect(x - 5, 141 + j * 5, 35, 3, "#cf9869");
        rect(x - 5, 379 + j * 6, 35, 3, "#a47350");
      }
      light(x + 14, 151, 3);
    }
    glow(243, 232, 138, 263, "#ffa02e", 0.38);
  });
  glow(720, 276, 278, 240, "#8396ff", 0.62);
}

function sunburst(brush: Brush) {
  const { rect, gradient, polygon, ellipse, glow, wings, truss, cable } = brush;

  rect(
    0,
    80,
    WIDTH,
    420,
    gradient(0, 85, 0, 429, "#24164a", "#9e396e", "#fd675a", "#ffa24d", "#fcca7d"),
  );
  glow(720, 363, 630, 295, "#ff9950", 0.85);
  for (let i = 0; i < 420; i++) {
    const x = WIDTH * noise(i),
      y = 110 + 163 * noise(i + 3);
    ellipse(
      x,
      y,
      0.35 + noise(i + 9) * 0.9,
      0.45 + noise(i + 9) * 0.7,
      alpha("#ffe9c6", 0.6 * (1 - (y - 110) / 162)),
    );
  }
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 75; i++) {
      const s = j * 1879 + i * 8,
        x = noise(s) * WIDTH,
        y = 153 + noise(s + 1) * 170,
        w = 15 + Math.pow(noise(s + 2), 2) * 265;
      polygon(
        [
          [x - w * 0.7, y + 3],
          [x, y],
          [x + w * 0.16, y - noise(s + 3) * 7],
          [x + w * 0.45, y],
          [x + w, y + 1],
        ],
        alpha(j ? "#ffcc86" : "#cb3b6f", noise(s + 4) * 0.36),
      );
    }
  }
  glow(720, 337, 321, 241, "#ffcf62", 0.7);
  ellipse(720, 331, 147, 147, gradient(720, 184, 720, 391, "#fff8ce", "#ffd579", "#ff7d3c"));
  for (let i = 0; i < 11; i++) {
    const y = 249 + i * 12,
      w = Math.sqrt(147 ** 2 - (y - 331) ** 2);
    rect(720 - w, y, w * 2, 1 + i * 0.7, alpha("#ff7c52", 0.72));
  }
  const ridges = ["#c44355", "#993455", "#6e2a54", "#461e48", "#231733"];
  for (let j = 0; j < ridges.length; j++) {
    const p: Point[] = [[0, 493]];
    for (let i = 0; i <= 240; i++) {
      const x = i * 6,
        side = Math.abs(x - 720) / 720,
        h =
          85 * side +
          26 * Math.sin(i * 0.086 + j * 82) +
          14 * Math.sin(i * 0.22 + 6 * j) +
          7 * Math.sin(i * 0.39 + j) +
          noise(381 * i + j) * 10;
      p.push([x, 354 + j * 23 - h]);
    }
    polygon([...p, [WIDTH, 493]], ridges[j]);
  }
  wings(() => {
    for (let x = 0; x < 232; x += 4) {
      const b = 396 - x * 0.014 + 8 * Math.sin(x * 0.046),
        h = noise(x + 783) * 37 + 17;
      polygon(
        [
          [x - 7, b],
          [x, b - h],
          [x + 7, b],
        ],
        "#171329",
      );
    }
    truss(40, 450, 101, 115, 33);
    truss(212, 441, 241, 116, 23);
    truss(0, 197, 343, 111, 24);
    cable(50, 140, 370, 112, 130);
    cable(101, 143, 380, 106, 91, 1);
    cable(265, 126, 489, 104, 52, 1);
  });
}

function stadium(brush: Brush) {
  const { ctx, rect, gradient, ellipse, glow, wings, truss } = brush;

  rect(0, 87, WIDTH, 365, gradient(0, 95, 0, 407, "#050b23", "#201652", "#422178", "#102342"));
  for (let i = 0; i < 430; i++)
    ellipse(
      WIDTH * noise(i),
      102 + noise(i * 2) * 230,
      1,
      1,
      alpha("#daefff", noise(i * 4) * 0.63),
    );
  // Three audience tiers. Leave a vertical aisle between seat blocks.
  const tierColors = ["#aad6ff", "#2564e8", "#7f37ea"];
  for (let k = 0; k < tierColors.length; k++) {
    const y = 150 + k * 74;
    for (let j = 0; j < 360; j++) {
      const x = j * 4,
        top = y + 109 * (1 - ((x - 720) / 720) ** 2);
      rect(x, top, 5, 76, "#0e1123");
      rect(x, top, 4, 5, tierColors[k]);
      if (j % 21 === 0) continue;
      for (let n = 0; n < 12; n++) {
        const seed = n * 9067 + j * 7 + k * 3;
        const c = noise(seed) > 0.95 ? "#f9faff" : noise(seed + 4) > 0.5 ? "#be5cff" : "#60b1ff";
        rect(
          x + noise(seed + 53),
          top + 9 + n * 5,
          1.9,
          2.1,
          alpha(c, 0.11 + noise(seed + 8) * 0.74),
        );
      }
    }
  }
  wings((i) => {
    truss(154, 429, 112, 108, 30);
    truss(0, 161, 235, 111, 31);
    truss(267, 425, 339, 112, 25);
    const c = i ? "#bd67ff" : "#21eeff";
    for (let j = 0; j < 6; j++) {
      const x = j * 11 + 370;
      rect(x, 152 + j * 13, 5, 249 - j * 13, c);
      glow(x, 240, 26, 162, c, 0.38);
    }
    for (let j = 0; j < 10; j++)
      for (let k = 0; k < 3; k++) {
        const x = 24 + j * 10,
          y = 130 + k * 8 + 29 * Math.sin(j * 0.09);
        ellipse(x, y, 3.5, 3, "#f3fcff");
        glow(x, y, 25, 15, "#8ad6ff", 0.59);
      }
    glow(178, 194, 360, 175, c, 0.35);
  });
  for (let i = 0; i < 4; i++) {
    ctx.lineWidth = i === 0 ? 10 : 2;
    ctx.strokeStyle = i === 0 ? "#a0e8ff" : i % 2 ? "#7e75ff" : "#c044fa";
    ctx.beginPath();
    ctx.ellipse(720, 365, 195 + 12 * i, 205 + 12 * i, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  glow(720, 324, 319, 200, "#775bff", 0.76);
}

function speaker(brush: Brush, x: number, y: number, scale: number) {
  const { ctx, rect, gradient, line, ellipse } = brush;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  for (let i = 0; i < 2; i++) {
    const q = i * 85;
    rect(-2, q - 2, 85, 88, "#090912", 3);
    rect(1, q, 79, 82, gradient(0, q, 80, q + 80, "#31303b", "#090c16", "#1b1c2b"), 3);
    rect(5, q + 5, 71, 72, "#0b0d16", 1);
    ellipse(40, q + 40, 29, 29, "#07080f", "#41404a", 1.5);
    ellipse(40, q + 40, 24, 24, gradient(13, q + 17, 60, q + 63, "#222531", "#080a11"));
    ellipse(40, q + 40, 11, 11, "#07080d", "#343542");
    for (let j = 0; j < 23; j++) line(6 + 3 * j, q + 6, 6 + 3 * j, q + 75, "#09091691", 1);
    rect(34, q + 74, 11, 3, "#86745f");
  }
  ctx.restore();
}

function paintStage(brush: Brush, room: Room) {
  const { ctx, rect, gradient, line, glow, wings, truss } = brush;

  // The back edge runs behind the drum riser. Keep the stage lip at
  // y=452 so section-change lights still land on the physical LED strip.
  const timber = room === rooms.garage || room === rooms.hall || room === rooms.amphitheater;
  rect(0, 348, WIDTH, 554, gradient(0, 348, 0, 650, "#121322", "#080811", "#070914"));
  rect(0, 349, WIDTH, 103, gradient(0, 349, 0, 452, "#0e101b", timber ? "#725048" : "#344161",
    timber ? "#3c2a2c" : "#16243d", "#0c0c19"));
  const count = timber ? 17 : 8;
  for (let i = -count; i <= count; i++) {
    const x = 720 + 740 * i / count;
    const end = x + (x - 720) * 0.31;
    line(x, 349, end, 452, "#00021199", 1.4);
    line(x + 1, 349, end + 2, 452, "#fee4db30", 0.8);
  }
  for (let j = 0; j < (timber ? 560 : 180); j++) {
    const x = noise(44 + j) * WIDTH;
    const y = 350 + 99 * noise(901 + j);
    const length = Math.min(451 - y, 2 + 17 * noise(576 + j));
    line(x, y, x + (x - 720) * length / 395, y + length, j % 2 ? "#00021239" : "#fff8da24", 0.7);
  }
  for (const y of [357, 370, 392, 424]) {
    line(0, y, WIDTH, y, "#02041266", 1);
    line(0, y + 1, WIDTH, y + 1, "#fff2df22", 0.8);
  }
  wings((i) => {
    const hue = room.colors[i];
    glow(281, 390, 358, 54, hue, 0.54);
    for (const x of [132, 261, 484, 606]) {
      glow(x, 377, 47, 68, hue, 0.34);
      for (let n = 0; n < 21; n++) {
        const offset = noise(x + n) - 0.5;
        const y = 362 + noise(x * n + 4) * 80;
        const left = x + (x - 720) * (y - 378) / 400 + offset * 89;
        line(left, y, left + 2 + 14 * noise(x + 5 * n), y, alpha(hue, 0.17 * (1 - Math.abs(offset))), 1.3);
      }
    }
    rect(0, 453, 720, 45, "#090912");
    rect(0, 452, 720, 2, alpha(hue, 0.63));
    for (let j = 0; j < 13; j++) {
      rect(55 * j, 457, 54, 18, "#1d1726");
      rect(55 * j, 461, 51, 4, alpha(hue, j % 3 === 1 ? 0.21 : 0.9));
    }
    rect(0, 477, 720, 161, gradient(0, 477, 0, 620, alpha(hue, 0.21), alpha(hue, 0)));
    truss(0, 113, 721, 113, 22, "#060918", "#191b27");
    if (room.flownSpeakers) {
      for (let j = 0; j < 6; j++) {
        ctx.save();
        ctx.translate(69 + j * 2.5, 118 + j * 22);
        ctx.rotate(-0.04 + j * 0.046);
        rect(-33, 0, 66, 23, "#070812", 3);
        rect(-30, 1, 59, 20, "#191a26");
        rect(-28, 3, 55, 16, "#0a0b16");
        rect(22, 3, 3, 15, alpha(hue, 0.32));
        ctx.restore();
      }
    }

    if (room === rooms.garage) {
      speaker(brush, 65, 284, 0.93);
      speaker(brush, 286, 331, 0.55);
    } else {
      speaker(brush, 126, 300, 0.8);
    }
    for (let j = 0; j < 7; j++) {
      const x = 221 + 72 * j;
      rect(x - 12, 374, 24, 14, "#090913", 4);
      rect(x - 10, 373, 20, 5, alpha(hue, 0.72), 2);
    }
  });
  rect(0, 97, WIDTH, 85, gradient(0, 98, 0, 182, "#070810ab", "#06081600"));
}
