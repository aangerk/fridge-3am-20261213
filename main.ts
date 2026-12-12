// One Image: The Fridge at 3 A.M.
// Draws the secret night life inside a fridge at 3 a.m. as one PNG:
// the leftover tubs have formed a semicircle around a slice of cake with a
// bite taken out of it, interrogating the guilty cake under the fridge light
// while the milk carton stands guard on the top shelf, the eggs sleep, the
// cheese keeps its sunglasses on, and the wall clock reads 3:00.
// Deterministic: Node standard library only (node:fs, node:path, node:zlib),
// no network, no randomness, no clock, no external assets or fonts. The scene
// is drawn pixel by pixel at 2x supersampling, downsampled to 1024x1024, and
// PNG-encoded with a fixed zlib level, so two runs are byte-identical.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

type RGB = [number, number, number];

const W = 1024;
const SS = 2; // supersampling factor
const SW = W * SS;
const buf = new Uint8Array(SW * SW * 4);

const INK: RGB = [28, 39, 51];

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= SW || y >= SW) return;
  const i = (y * SW + x) * 4;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
  buf[i + 3] = 255;
}

function blendPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= SW || y >= SW) return;
  const i = (y * SW + x) * 4;
  buf[i] = clamp255(buf[i] * (1 - a) + c[0] * a);
  buf[i + 1] = clamp255(buf[i + 1] * (1 - a) + c[1] * a);
  buf[i + 2] = clamp255(buf[i + 2] * (1 - a) + c[2] * a);
  buf[i + 3] = 255;
}

function plot(u: number, v: number, c: RGB, alpha = 1): void {
  const x = Math.floor(u * SS);
  const y = Math.floor(v * SS);
  if (alpha >= 1) setPx(x, y, c);
  else blendPx(x, y, c, alpha);
}

// Vertical gradient between two colours, t in [0,1].
function lerpColor(a: RGB, b: RGB, t: number): RGB {
  return [
    clamp255(a[0] + (b[0] - a[0]) * t),
    clamp255(a[1] + (b[1] - a[1]) * t),
    clamp255(a[2] + (b[2] - a[2]) * t),
  ];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB, alpha = 1): void {
  const x0 = Math.max(0, Math.floor(x * SS));
  const x1 = Math.min(SW - 1, Math.ceil((x + w) * SS));
  const y0 = Math.max(0, Math.floor(y * SS));
  const y1 = Math.min(SW - 1, Math.ceil((y + h) * SS));
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      if (alpha >= 1) setPx(xx, yy, c);
      else blendPx(xx, yy, c, alpha);
    }
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, alpha = 1): void {
  const x0 = Math.max(0, Math.floor((cx - rx) * SS));
  const x1 = Math.min(SW - 1, Math.ceil((cx + rx) * SS));
  const y0 = Math.max(0, Math.floor((cy - ry) * SS));
  const y1 = Math.min(SW - 1, Math.ceil((cy + ry) * SS));
  for (let yy = y0; yy <= y1; yy++) {
    const v = (yy + 0.5) / SS;
    const dy = (v - cy) / ry;
    for (let xx = x0; xx <= x1; xx++) {
      const u = (xx + 0.5) / SS;
      const dx = (u - cx) / rx;
      if (dx * dx + dy * dy <= 1) {
        if (alpha >= 1) setPx(xx, yy, c);
        else blendPx(xx, yy, c, alpha);
      }
    }
  }
}

function fillRoundRect(x: number, y: number, w: number, h: number, r: number, c: RGB, alpha = 1): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  const x0 = Math.max(0, Math.floor(x * SS));
  const x1 = Math.min(SW - 1, Math.ceil((x + w) * SS));
  const y0 = Math.max(0, Math.floor(y * SS));
  const y1 = Math.min(SW - 1, Math.ceil((y + h) * SS));
  for (let yy = y0; yy <= y1; yy++) {
    const v = (yy + 0.5) / SS;
    for (let xx = x0; xx <= x1; xx++) {
      const u = (xx + 0.5) / SS;
      const qx = Math.abs(u - cx) - hw;
      const qy = Math.abs(v - cy) - hh;
      const ax = Math.max(qx, 0);
      const ay = Math.max(qy, 0);
      const d = Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
      if (d <= 0) {
        if (alpha >= 1) setPx(xx, yy, c);
        else blendPx(xx, yy, c, alpha);
      }
    }
  }
}

function fillPoly(pts: [number, number][], c: RGB, alpha = 1): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  const y0 = Math.max(0, Math.floor(minY * SS));
  const y1 = Math.min(SW - 1, Math.ceil(maxY * SS));
  for (let yy = y0; yy <= y1; yy++) {
    const v = (yy + 0.5) / SS;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= v && by > v) || (by <= v && ay > v)) {
        xs.push(ax + ((v - ay) / (by - ay)) * (bx - ax));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = Math.max(0, Math.floor(xs[i] * SS));
      const xb = Math.min(SW - 1, Math.ceil(xs[i + 1] * SS));
      for (let xx = xa; xx <= xb; xx++) {
        if (alpha >= 1) setPx(xx, yy, c);
        else blendPx(xx, yy, c, alpha);
      }
    }
  }
}

function stamp(cx: number, cy: number, r: number, c: RGB, alpha = 1): void {
  fillEllipse(cx, cy, r, r, c, alpha);
}

function line(x1: number, y1: number, x2: number, y2: number, t: number, c: RGB, alpha = 1): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(1, Math.ceil(dist * SS * 1.5));
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    stamp(x1 + (x2 - x1) * s, y1 + (y2 - y1) * s, t / 2, c, alpha);
  }
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number, t: number, c: RGB, alpha = 1): void {
  const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) * r * SS * 1.5));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    stamp(cx + r * Math.cos(a), cy + r * Math.sin(a), t / 2, c, alpha);
  }
}

// Four-point sparkle star.
function sparkle(cx: number, cy: number, r: number, c: RGB, alpha = 0.9): void {
  fillPoly(
    [
      [cx, cy - r],
      [cx + r * 0.18, cy - r * 0.18],
      [cx + r, cy],
      [cx + r * 0.18, cy + r * 0.18],
      [cx, cy + r],
      [cx - r * 0.18, cy + r * 0.18],
      [cx - r, cy],
      [cx - r * 0.18, cy - r * 0.18],
    ],
    c,
    alpha,
  );
}

// ---------------- background: dark kitchen ----------------
const WALL_TOP: RGB = [30, 44, 76];
const WALL_BOT: RGB = [10, 15, 30];
const FLOOR: RGB = [8, 12, 24];
for (let yy = 0; yy < SW; yy++) {
  const v = (yy + 0.5) / SS;
  const row = v < 880 ? lerpColor(WALL_TOP, WALL_BOT, v / 880) : FLOOR;
  for (let xx = 0; xx < SW; xx++) setPx(xx, yy, row);
}
// subtle wall tiles hint (dark lines) on the left wall
for (let ty = 120; ty < 860; ty += 74) {
  line(0, ty, 118, ty, 3, [22, 32, 56]);
}

// ---------------- wall clock reading 3:00 ----------------
{
  const cx = 60;
  const cy = 176;
  const r = 46;
  fillEllipse(cx, cy, r + 7, r + 7, [16, 22, 40]);
  fillEllipse(cx, cy, r, r, [232, 238, 244]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    stamp(cx + (r - 8) * Math.cos(a), cy + (r - 8) * Math.sin(a), i % 3 === 0 ? 3.4 : 1.8, [40, 52, 72]);
  }
  // hour hand to 3, minute hand to 12
  line(cx, cy, cx + (r - 14) * 0.62, cy, 6, INK);
  line(cx, cy, cx, cy - (r - 12), 4.5, INK);
  stamp(cx, cy, 5, [200, 60, 60]);
}

// ---------------- fridge body ----------------
const STEEL: RGB = [125, 142, 166];
const STEEL_DARK: RGB = [84, 101, 124];
const FX = 122; // fridge left
const FY = 88; // fridge top
const FW = 698; // fridge width (body, without open door)
const FH = 852; // fridge height
fillRoundRect(FX - 10, FY - 10, FW + 20, FH + 20, 22, STEEL_DARK);
fillRoundRect(FX, FY, FW, FH, 18, STEEL);
// top hinge caps
fillRect(FX + 24, FY - 14, 54, 18, STEEL_DARK);
fillRect(FX + FW - 78, FY - 14, 54, 18, STEEL_DARK);

// interior cavity with a procedural gradient (also reused to punch the bite)
const CAV_X = 148;
const CAV_Y = 114;
const CAV_W = 646;
const CAV_H = 796;
const CAV_TOP: RGB = [246, 252, 255];
const CAV_BOT: RGB = [186, 218, 233];
function cavityColor(u: number, v: number): RGB {
  const t = Math.min(1, Math.max(0, (v - CAV_Y) / CAV_H));
  let c = lerpColor(CAV_TOP, CAV_BOT, t);
  // warm glow around the bulb at top centre
  const d = Math.hypot(u - 471, v - 152);
  const g = Math.max(0, 1 - d / 340);
  c = lerpColor(c, [255, 244, 196], g * 0.55);
  return c;
}
for (let yy = Math.floor(CAV_Y * SS); yy <= Math.ceil((CAV_Y + CAV_H) * SS) && yy < SW; yy++) {
  const v = (yy + 0.5) / SS;
  for (let xx = Math.floor(CAV_X * SS); xx <= Math.ceil((CAV_X + CAV_W) * SS) && xx < SW; xx++) {
    const u = (xx + 0.5) / SS;
    setPx(xx, yy, cavityColor(u, v));
  }
}
// cavity inner shadow edges
fillRect(CAV_X, CAV_Y, CAV_W, 7, [150, 185, 205], 0.55);
fillRect(CAV_X, CAV_Y, 7, CAV_H, [150, 185, 205], 0.5);
fillRect(CAV_X + CAV_W - 7, CAV_Y, 7, CAV_H, [150, 185, 205], 0.5);

// fridge light bulb + glow cone over the middle shelf
const BULB_X = 471;
const BULB_Y = 150;
fillEllipse(BULB_X, BULB_Y, 46, 34, [255, 240, 178], 0.5);
fillEllipse(BULB_X, BULB_Y, 30, 23, [255, 246, 204], 0.85);
fillEllipse(BULB_X, BULB_Y, 15, 12, [255, 252, 230]);
fillRect(BULB_X - 13, BULB_Y - 26, 26, 12, [170, 180, 190]);
fillPoly(
  [
    [BULB_X - 26, BULB_Y + 12],
    [BULB_X + 26, BULB_Y + 12],
    [BULB_X + 235, 560],
    [BULB_X - 235, 560],
  ],
  [255, 246, 205],
  0.16,
);

// shelves
const SHELF_Y = [342, 574, 764];
for (const sy of SHELF_Y) {
  fillRect(CAV_X + 4, sy, CAV_W - 8, 13, [238, 247, 251]);
  fillRect(CAV_X + 4, sy + 13, CAV_W - 8, 6, [143, 176, 196]);
  fillRect(CAV_X + 4, sy, CAV_W - 8, 3, [255, 255, 255], 0.8);
}

// ---------------- top shelf: milk guard + sleeping eggs ----------------
// Milk carton standing guard (left of centre, watching the meeting below)
{
  const x = 258;
  const y = 176;
  const w = 104;
  const h = 162;
  // little arms akimbo (blue-grey so they read against the pale cavity)
  line(x + 2, y + 78, x - 28, y + 120, 13, [150, 178, 205]);
  line(x - 28, y + 120, x + 18, y + 134, 13, [150, 178, 205]);
  line(x + w - 2, y + 78, x + w + 28, y + 120, 13, [150, 178, 205]);
  line(x + w + 28, y + 120, x + w - 18, y + 134, 13, [150, 178, 205]);
  // guard's flashlight in the right hand, beam aimed down at the meeting
  fillPoly(
    [
      [x + w + 34, y + 112],
      [x + w + 58, y + 128],
      [x + w + 120, y + 210],
      [x + w + 62, y + 224],
    ],
    [255, 240, 170],
    0.35,
  );
  fillEllipse(x + w + 34, y + 120, 11, 11, [70, 84, 102]);
  fillEllipse(x + w + 38, y + 124, 6, 6, [255, 244, 180]);
  fillRoundRect(x, y + 34, w, h - 34, 8, [250, 252, 253]);
  // peaked roof
  fillPoly(
    [
      [x - 4, y + 38],
      [x + w / 2, y - 6],
      [x + w + 4, y + 38],
    ],
    [219, 233, 245],
  );
  fillRect(x + w / 2 - 13, y - 18, 26, 16, [47, 109, 179]); // cap
  fillRect(x, y + 96, w, 30, [58, 123, 213]); // blue band
  fillRect(x, y + 96, w, 5, [140, 190, 240]);
  // stern guard face: half-lidded eyes looking down-right, flat mouth
  const ey = y + 66;
  fillEllipse(x + 34, ey, 9, 10, INK);
  fillEllipse(x + 70, ey, 9, 10, INK);
  fillRect(x + 20, ey - 14, 28, 7, [250, 252, 253]); // lids
  fillRect(x + 56, ey - 14, 28, 7, [250, 252, 253]);
  line(x + 20, ey - 16, x + 48, ey - 11, 5, INK); // brows angled down-in
  line(x + 84, ey - 16, x + 56, ey - 11, 5, INK);
  line(x + 40, y + 84, x + 64, y + 84, 5, INK);
}
// eggs in a carton, fast asleep (right of top shelf)
{
  const x = 548;
  const y = 276;
  fillRoundRect(x, y, 190, 62, 10, [217, 198, 165]);
  fillRoundRect(x, y + 34, 190, 28, 8, [196, 175, 140]);
  for (let i = 0; i < 4; i++) {
    const ex = x + 28 + i * 46;
    fillEllipse(ex, y + 6, 17, 24, [255, 246, 232]);
    // closed sleepy eye + tiny o mouth
    arc(ex - 6, y + 2, 6, Math.PI * 0.15, Math.PI * 0.85, 3, INK);
    fillEllipse(ex + 6, y + 14, 3.4, 4.2, INK);
  }
  // floating Zzz drawn as strokes
  const zcol: RGB = [90, 130, 170];
  line(600, 228, 626, 228, 5, zcol);
  line(626, 228, 600, 250, 5, zcol);
  line(600, 250, 626, 250, 5, zcol);
  line(640, 196, 658, 196, 4, zcol);
  line(658, 196, 640, 212, 4, zcol);
  line(640, 212, 658, 212, 4, zcol);
}
// butter dish, far left of top shelf
{
  fillRoundRect(168, 296, 76, 20, 6, [200, 214, 226]);
  fillRoundRect(178, 272, 56, 28, 8, [255, 226, 130]);
  fillEllipse(206, 268, 20, 7, [255, 240, 170]);
}

// ---------------- middle shelf: the interrogation ----------------
// Cake first (centre stage), on a plate.
const CAKE_X = 388;
const CAKE_Y = 452;
const CAKE_W = 186;
const CAKE_H = 104;
{
  // plate
  fillEllipse(481, 562, 118, 20, [196, 212, 224]);
  fillEllipse(481, 556, 104, 17, [248, 251, 252]);
  // sponge body
  fillRoundRect(CAKE_X, CAKE_Y + 26, CAKE_W, CAKE_H - 26, 10, [242, 200, 121]);
  // pink frosting top with drips
  fillRoundRect(CAKE_X - 3, CAKE_Y, CAKE_W + 6, 44, 14, [255, 143, 179]);
  for (const dx of [14, 52, 92, 132, 164]) {
    fillEllipse(CAKE_X + dx, CAKE_Y + 42, 11, 16 + ((dx * 7) % 13), [255, 143, 179]);
  }
  // sprinkles
  const sprinkles: [number, number, RGB][] = [
    [410, 470, [90, 160, 255]],
    [440, 462, [255, 210, 80]],
    [470, 474, [120, 210, 120]],
    [500, 464, [170, 110, 255]],
    [520, 476, [255, 120, 90]],
  ];
  for (const [sx, sy, sc] of sprinkles) {
    line(sx - 6, sy - 3, sx + 6, sy + 3, 4.5, sc);
  }
  // cherry (the one the cake is protecting with its body)
  line(452, CAKE_Y - 16, 466, CAKE_Y - 34, 4, [110, 70, 30]);
  fillEllipse(448, CAKE_Y - 10, 14, 13, [217, 43, 58]);
  fillEllipse(443, CAKE_Y - 14, 4.5, 3.5, [255, 190, 200]);
  // THE BITE: punch big scalloped circles deep out of the top-right corner
  // using the exact cavity gradient colour so the missing chunk reads at
  // thumbnail size, then rim the cut with exposed-sponge crescents.
  const punch = (bx: number, by: number, br: number) => {
    const x0 = Math.max(0, Math.floor((bx - br) * SS));
    const x1 = Math.min(SW - 1, Math.ceil((bx + br) * SS));
    const y0 = Math.max(0, Math.floor((by - br) * SS));
    const y1 = Math.min(SW - 1, Math.ceil((by + br) * SS));
    for (let yy = y0; yy <= y1; yy++) {
      const v = (yy + 0.5) / SS;
      for (let xx = x0; xx <= x1; xx++) {
        const u = (xx + 0.5) / SS;
        if (Math.hypot(u - bx, v - by) <= br) setPx(xx, yy, cavityColor(u, v));
      }
    }
  };
  const bites: [number, number, number][] = [
    [570, 458, 38],
    [542, 440, 30],
    [584, 492, 30],
  ];
  for (const [bx, by, br] of bites) punch(bx, by, br);
  // exposed sponge crescents just inside the cut edge
  for (const [bx, by, br] of bites) {
    fillEllipse(bx - 9, by + 9, br - 11, br - 11, [233, 183, 106]);
  }
  for (const [bx, by, br] of bites) punch(bx - 3, by + 3, br - 13);
  // crumbs spilled on the plate in front of the bite
  const crumbs: [number, number, number][] = [
    [548, 546, 7],
    [572, 554, 6],
    [528, 554, 5],
    [590, 542, 5],
    [558, 534, 4],
  ];
  for (const [cx2, cy2, cr] of crumbs) {
    fillEllipse(cx2, cy2, cr + 1.5, (cr + 1.5) * 0.8, [196, 146, 74]);
    fillEllipse(cx2, cy2 - 1, cr, cr * 0.75, [238, 196, 116]);
  }
  // guilty face: eyes glancing up-left, worried brows, wavy mouth, sweat drop
  const fy = CAKE_Y + 72;
  fillEllipse(446, fy, 11, 13, [255, 255, 255]);
  fillEllipse(496, fy, 11, 13, [255, 255, 255]);
  fillEllipse(442, fy - 4, 5.5, 6.5, INK); // pupils shifted left/up = caught
  fillEllipse(492, fy - 4, 5.5, 6.5, INK);
  arc(446, fy - 16, 17, Math.PI * 1.15, Math.PI * 1.85, 5, INK); // raised brows
  arc(496, fy - 16, 17, Math.PI * 1.15, Math.PI * 1.85, 5, INK);
  // wavy nervous mouth
  for (let i = 0; i <= 24; i++) {
    const mx = 452 + i * 2.4;
    const my = fy + 26 + Math.sin(i * 0.9) * 3.4;
    stamp(mx, my, 2.6, INK);
  }
  // sweat drop
  fillPoly(
    [
      [588, 478],
      [598, 498],
      [588, 508],
      [578, 498],
    ],
    [110, 180, 235],
  );
  fillEllipse(588, 498, 10, 11, [110, 180, 235]);
}

// Leftover tubs in a semicircle, facing the cake (the jury / meeting).
function tub(
  cx: number,
  cy: number,
  w: number,
  h: number,
  body: RGB,
  lid: RGB,
  lookX: number,
  lookY: number,
  mouth: "flat" | "frown" | "small",
): void {
  fillRoundRect(cx - w / 2, cy - h / 2, w, h, 16, body);
  fillRoundRect(cx - w / 2 - 6, cy - h / 2 - 4, w + 12, 20, 9, lid);
  fillRect(cx - w / 2 - 6, cy - h / 2 + 12, w + 12, 4, [0, 0, 0], 0.12);
  const ey = cy + 2;
  const lx = Math.max(-4, Math.min(4, lookX));
  const ly = Math.max(-4, Math.min(4, lookY));
  fillEllipse(cx - w * 0.22, ey, 8, 10, [255, 255, 255]);
  fillEllipse(cx + w * 0.22, ey, 8, 10, [255, 255, 255]);
  fillEllipse(cx - w * 0.22 + lx, ey + ly, 4.2, 5.2, INK);
  fillEllipse(cx + w * 0.22 + lx, ey + ly, 4.2, 5.2, INK);
  // stern brows angled toward the cake
  const dir = cx < 481 ? 1 : -1;
  line(cx - w * 0.22 - 11, ey - 15, cx - w * 0.22 + 11, ey - 15 + 5 * dir, 4.5, INK);
  line(cx + w * 0.22 + 11, ey - 15, cx + w * 0.22 - 11, ey - 15 - 5 * dir, 4.5, INK);
  if (mouth === "flat") line(cx - 13, cy + 20, cx + 13, cy + 20, 4.5, INK);
  else if (mouth === "frown") arc(cx, cy + 30, 13, Math.PI * 1.15, Math.PI * 1.85, 4.5, INK);
  else fillEllipse(cx, cy + 20, 5, 6, INK);
}
tub(292, 516, 112, 78, [245, 167, 66], [217, 123, 30], 4, -3, "flat"); // pasta, left
tub(662, 516, 112, 78, [123, 201, 80], [77, 148, 47], -4, -3, "frown"); // salad, right
tub(356, 548, 96, 66, [242, 234, 216], [216, 201, 168], 4, -4, "flat"); // rice, front-left
tub(606, 548, 96, 66, [184, 196, 204], [143, 163, 173], -4, -4, "small"); // soup, front-right
// the pasta tub holds up a fork toward the cake
{
  const fx = 332;
  const fy2 = 462;
  line(fx, fy2 + 40, fx + 34, fy2 - 20, 7, [132, 146, 158]);
  for (let i = -1; i <= 1; i++) {
    line(fx + 34 + i * 10 - 6, fy2 - 20 + i * 5, fx + 52 + i * 10 - 6, fy2 - 48 + i * 5, 4.5, [132, 146, 158]);
  }
  line(fx + 29, fy2 - 26, fx + 56, fy2 - 26, 4.5, [132, 146, 158]);
}

// ---------------- lower shelf: cheese in shades, pickles, ketchup ----------------
{
  // cheese wedge with sunglasses, unbothered (right, resting on the shelf)
  const x = 596;
  const y = 646;
  fillPoly(
    [
      [x, y + 118],
      [x + 150, y + 118],
      [x + 150, y + 78],
      [x + 34, y + 6],
    ],
    [255, 201, 60],
  );
  fillPoly(
    [
      [x, y + 118],
      [x + 150, y + 118],
      [x + 150, y + 104],
      [x + 8, y + 104],
    ],
    [232, 169, 28],
  );
  fillEllipse(x + 96, y + 96, 13, 10, [232, 169, 28]);
  fillEllipse(x + 58, y + 66, 9, 7, [232, 169, 28]);
  fillEllipse(x + 118, y + 60, 8, 6, [232, 169, 28]);
  // sunglasses
  fillRoundRect(x + 52, y + 30, 44, 26, 10, [20, 24, 31]);
  fillRoundRect(x + 104, y + 30, 44, 26, 10, [20, 24, 31]);
  fillRect(x + 96, y + 38, 8, 6, [20, 24, 31]);
  line(x + 52, y + 36, x + 30, y + 22, 6, [20, 24, 31]);
  fillRect(x + 60, y + 34, 16, 5, [255, 255, 255], 0.5);
  fillRect(x + 112, y + 34, 16, 5, [255, 255, 255], 0.5);
  // smug little smile
  arc(x + 96, y + 74, 16, Math.PI * 0.15, Math.PI * 0.75, 5, INK);
}
{
  // pickle jar, asleep leaning (left)
  const x = 196;
  const y = 628;
  fillRoundRect(x, y + 16, 92, 120, 14, [168, 214, 168]);
  for (const [px, py, pr] of [
    [222, 706, 15],
    [252, 690, 14],
    [236, 720, 13],
  ] as [number, number, number][]) {
    fillEllipse(px, py, pr, pr * 1.5, [93, 163, 74]);
    fillEllipse(px - 4, py - 6, 4, 6, [140, 200, 120]);
  }
  fillRoundRect(x - 4, y, 100, 22, 8, [194, 59, 59]); // lid
  fillRect(x - 4, y + 18, 100, 4, [150, 40, 40]);
  // sleepy face on the glass
  arc(x + 34, y + 52, 8, Math.PI * 0.1, Math.PI * 0.9, 4, INK);
  arc(x + 62, y + 52, 8, Math.PI * 0.1, Math.PI * 0.9, 4, INK);
  fillEllipse(x + 48, y + 72, 4.5, 5.5, INK);
  line(300, y + 8, 322, y + 8, 4.5, [90, 130, 170]);
  line(322, y + 8, 300, y + 26, 4.5, [90, 130, 170]);
  line(300, y + 26, 322, y + 26, 4.5, [90, 130, 170]);
}
{
  // ketchup bottle standing behind, centre-back (bottom rests on the shelf)
  const x = 430;
  const y = 624;
  fillPoly(
    [
      [x, y + 140],
      [x + 76, y + 140],
      [x + 62, y + 34],
      [x + 14, y + 34],
    ],
    [217, 43, 58],
  );
  fillRoundRect(x + 22, y + 4, 32, 34, 6, [217, 43, 58]);
  fillRect(x + 20, y - 4, 36, 12, [250, 250, 250]);
  fillRoundRect(x + 8, y + 84, 60, 42, 6, [250, 248, 240]);
  fillEllipse(x + 38, y + 104, 12, 9, [217, 43, 58]);
}

// ---------------- crisper drawer with veggies ----------------
{
  const x = CAV_X + 18;
  const y = 776;
  const w = CAV_W - 36;
  const h = 118;
  // veggies behind the frosted drawer front (big, saturated, simple shapes)
  // carrot lying on its side, greens at the thick end
  fillPoly(
    [
      [x + 64, y + 38],
      [x + 168, y + 84],
      [x + 76, y + 102],
    ],
    [240, 116, 40],
  );
  fillEllipse(x + 60, y + 52, 13, 22, [76, 176, 98]);
  fillEllipse(x + 76, y + 44, 12, 24, [92, 196, 110]);
  fillEllipse(x + 88, y + 58, 12, 20, [76, 176, 98]);
  fillEllipse(x + 330, y + 80, 38, 33, [76, 176, 98]);
  fillEllipse(x + 376, y + 92, 31, 27, [102, 196, 114]);
  fillEllipse(x + 314, y + 64, 22, 18, [120, 210, 128]);
  fillEllipse(x + 498, y + 84, 33, 30, [224, 52, 52]);
  fillEllipse(x + 486, y + 72, 10, 7, [255, 170, 170]);
  fillRoundRect(x, y, w, h, 14, [205, 230, 240], 0.3);
  // drawer outline + handle
  line(x + 10, y + 3, x + w - 10, y + 3, 5, [150, 185, 205], 0.9);
  line(x + 10, y + h - 3, x + w - 10, y + h - 3, 5, [150, 185, 205], 0.9);
  line(x + 3, y + 12, x + 3, y + h - 12, 5, [150, 185, 205], 0.9);
  line(x + w - 3, y + 12, x + w - 3, y + h - 12, 5, [150, 185, 205], 0.9);
  fillRoundRect(x + w / 2 - 70, y + 8, 140, 16, 8, [238, 247, 251]);
  fillRoundRect(x + w / 2 - 70, y + 8, 140, 16, 8, [160, 190, 208], 0.35);
}

// cold mist at the fridge mouth + sparkles
fillEllipse(300, 914, 140, 20, [240, 250, 255], 0.22);
fillEllipse(560, 924, 160, 19, [240, 250, 255], 0.18);
fillEllipse(430, 904, 110, 16, [240, 250, 255], 0.26);
sparkle(196, 196, 15, [255, 255, 255], 0.85);
sparkle(758, 240, 12, [255, 255, 255], 0.8);
sparkle(742, 470, 11, [255, 255, 255], 0.75);
sparkle(210, 560, 12, [255, 255, 255], 0.7);

// ---------------- open door (right, swung toward viewer) ----------------
{
  const hingeX = FX + FW; // 820
  fillPoly(
    [
      [hingeX, FY + 6],
      [962, FY + 62],
      [962, FY + FH - 56],
      [hingeX, FY + FH - 6],
    ],
    [150, 168, 190],
  );
  fillPoly(
    [
      [hingeX + 14, FY + 26],
      [946, FY + 78],
      [946, FY + FH - 76],
      [hingeX + 14, FY + FH - 26],
    ],
    [196, 212, 226],
  );
  // door shelves with jars
  const shelf = (sy: number, items: [number, RGB, RGB, number][]) => {
    fillRect(hingeX + 16, sy, 128, 10, [238, 247, 251]);
    fillRect(hingeX + 16, sy + 10, 128, 5, [143, 176, 196]);
    for (const [ix, body, lid, ih] of items) {
      fillRoundRect(ix, sy - ih, 34, ih, 7, body);
      fillRoundRect(ix - 3, sy - ih - 10, 40, 12, 5, lid);
    }
  };
  shelf(360, [
    [840, [217, 43, 58], [250, 250, 250], 74],
    [886, [255, 170, 60], [194, 59, 59], 62],
    [926, [150, 200, 150], [90, 130, 170], 56],
  ]);
  shelf(600, [
    [846, [250, 248, 240], [58, 123, 213], 66],
    [892, [255, 226, 130], [217, 123, 30], 54],
  ]);
  shelf(820, [[862, [123, 201, 80], [77, 148, 47], 70]]);
}

// light spill on the kitchen floor in front of the open fridge (feathered
// with two nested trapezoids so no hard edge shows)
fillPoly(
  [
    [250, 946],
    [800, 946],
    [940, 1010],
    [150, 1010],
  ],
  [255, 240, 190],
  0.07,
);
fillPoly(
  [
    [330, 950],
    [720, 950],
    [830, 1004],
    [230, 1004],
  ],
  [255, 240, 190],
  0.08,
);
// gentle vignette
for (let yy = 0; yy < SW; yy++) {
  const v = (yy + 0.5) / SS;
  for (let xx = 0; xx < SW; xx++) {
    const u = (xx + 0.5) / SS;
    const d = Math.hypot(u - 512, v - 500) / 720;
    const a = Math.max(0, Math.min(0.34, (d - 0.55) * 0.8));
    if (a > 0) blendPx(xx, yy, [4, 6, 14], a);
  }
}

// ---------------- downsample 2x -> 1024 and PNG-encode ----------------
const rgb = new Uint8Array(W * W * 3);
for (let y = 0; y < W; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let dy = 0; dy < SS; dy++) {
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * SW + (x * SS + dx)) * 4;
        r += buf[i];
        g += buf[i + 1];
        b += buf[i + 2];
      }
    }
    const o = (y * W + x) * 3;
    const n = SS * SS;
    rgb[o] = Math.round(r / n);
    rgb[o + 1] = Math.round(g / n);
    rgb[o + 2] = Math.round(b / n);
  }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

const raw = new Uint8Array(W * (W * 3 + 1));
for (let y = 0; y < W; y++) {
  raw[y * (W * 3 + 1)] = 0; // filter: none
  raw.set(rgb.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1);
}
const idat = deflateSync(raw, { level: 9 });
const ihdr = new Uint8Array(13);
{
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, W);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", idat),
  chunk("IEND", new Uint8Array(0)),
]);

// Self-check against the gate: whole PNG, <= 1 MiB, <= 1024x1024.
if (png.length > 1048576) throw new Error(`entry.png too large: ${png.length} bytes`);
if (W > 1024) throw new Error("entry.png wider than 1024");

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
