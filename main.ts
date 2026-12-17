// Night Shift Operator — retro-futuristic mission patch.
// Procedural, deterministic, zero dependencies. Writes a 1024x1024 PNG to
// $MAKEFUN_OUTPUT_DIR/entry.png (default /output/entry.png).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const SS = 2; // supersample factor for antialiasing
const SW = W * SS;
const buf = new Uint8Array(SW * SW * 4);

type RGB = [number, number, number];
const NAVY: RGB = [13, 27, 56];
const NAVY_DEEP: RGB = [7, 13, 36];
const FIELD: RGB = [16, 38, 79];
const CREAM: RGB = [247, 231, 199];
const ORANGE: RGB = [242, 107, 42];
const ORANGE_DK: RGB = [199, 74, 24];
const TEAL: RGB = [20, 184, 166];
const TEAL_DK: RGB = [13, 110, 116];
const GOLD: RGB = [250, 183, 49];
const INK: RGB = [10, 18, 40];

let clip: { cx: number; cy: number; r: number } | null = null;

function setPx(x: number, y: number, c: RGB): void {
  const ix = Math.round(x * SS);
  const iy = Math.round(y * SS);
  if (ix < 0 || iy < 0 || ix >= SW || iy >= SW) return;
  if (clip) {
    const dx = x - clip.cx;
    const dy = y - clip.cy;
    if (dx * dx + dy * dy > clip.r * clip.r) return;
  }
  const i = (iy * SW + ix) * 4;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
}

// Fill an axis-aligned rect in design coordinates (scanline at supersample res).
function fillRect(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const ax = Math.max(0, Math.floor(x0 * SS));
  const bx = Math.min(SW - 1, Math.ceil(x1 * SS));
  const ay = Math.max(0, Math.floor(y0 * SS));
  const by = Math.min(SW - 1, Math.ceil(y1 * SS));
  for (let y = ay; y <= by; y++) {
    const dy = y / SS;
    for (let x = ax; x <= bx; x++) {
      if (clip) {
        const dx = x / SS - clip.cx;
        const ddy = dy - clip.cy;
        if (dx * dx + ddy * ddy > clip.r * clip.r) continue;
      }
      const i = (y * SW + x) * 4;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  const ay = Math.max(0, Math.floor((cy - r) * SS));
  const by = Math.min(SW - 1, Math.ceil((cy + r) * SS));
  for (let y = ay; y <= by; y++) {
    const dy = y / SS - cy;
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    fillRect(cx - half, y / SS, cx + half, y / SS, c);
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, rot: number, c: RGB): void {
  const R = Math.max(rx, ry);
  const cos = Math.cos(-rot), sin = Math.sin(-rot);
  const ax = Math.max(0, Math.floor((cx - R) * SS));
  const bx = Math.min(SW - 1, Math.ceil((cx + R) * SS));
  const ay = Math.max(0, Math.floor((cy - R) * SS));
  const by = Math.min(SW - 1, Math.ceil((cy + R) * SS));
  for (let y = ay; y <= by; y++) {
    for (let x = ax; x <= bx; x++) {
      const px = x / SS - cx, py = y / SS - cy;
      const lx = px * cos - py * sin;
      const ly = px * sin + py * cos;
      if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1) {
        if (clip) {
          const dx = x / SS - clip.cx, dy = y / SS - clip.cy;
          if (dx * dx + dy * dy > clip.r * clip.r) continue;
        }
        const i = (y * SW + x) * 4;
        buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
      }
    }
  }
}

function fillPoly(pts: [number, number][], c: RGB): void {
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const ay = Math.max(0, Math.floor(minY * SS));
  const by = Math.min(SW - 1, Math.ceil(maxY * SS));
  const n = pts.length;
  for (let y = ay; y <= by; y++) {
    const yy = y / SS;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % n];
      if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) {
        xs.push(x1 + ((yy - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      fillRect(xs[k], yy, xs[k + 1], yy, c);
    }
  }
}

function thickLine(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB): void {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2), ny = (dx / len) * (w / 2);
  fillPoly([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], c);
  fillCircle(x1, y1, w / 2, c);
  fillCircle(x2, y2, w / 2, c);
}

function polyline(pts: [number, number][], w: number, c: RGB): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    thickLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, c);
  }
}

// Ring sector (arc stroke) between angles a0..a1 (radians).
function arcStroke(cx: number, cy: number, r: number, w: number, a0: number, a1: number, c: RGB): void {
  const R = r + w / 2;
  // Tight bounding box from the sector endpoints and any cardinal extremes
  // inside the sweep, so small arcs never scan the whole disc.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const probe = (a: number) => {
    for (const rr of [Math.max(0, r - w / 2), R]) {
      minX = Math.min(minX, cx + rr * Math.cos(a));
      maxX = Math.max(maxX, cx + rr * Math.cos(a));
      minY = Math.min(minY, cy + rr * Math.sin(a));
      maxY = Math.max(maxY, cy + rr * Math.sin(a));
    }
  };
  probe(a0); probe(a1);
  for (let k = 0; k < 4; k++) {
    let a = (k * Math.PI) / 2;
    while (a < a0) a += Math.PI * 2;
    if (a <= a1) probe(a);
  }
  const ax = Math.max(0, Math.floor(minX * SS));
  const bx = Math.min(SW - 1, Math.ceil(maxX * SS));
  const ay = Math.max(0, Math.floor(minY * SS));
  const by = Math.min(SW - 1, Math.ceil(maxY * SS));
  const inner = (r - w / 2) * (r - w / 2);
  const outer = R * R;
  for (let y = ay; y <= by; y++) {
    for (let x = ax; x <= bx; x++) {
      const px = x / SS - cx, py = y / SS - cy;
      const d2 = px * px + py * py;
      if (d2 < inner || d2 > outer) continue;
      let a = Math.atan2(py, px);
      // normalise a into [a0, a0+2PI)
      while (a < a0) a += Math.PI * 2;
      while (a >= a0 + Math.PI * 2) a -= Math.PI * 2;
      if (a > a1) continue;
      if (clip) {
        const dx = x / SS - clip.cx, dy = y / SS - clip.cy;
        if (dx * dx + dy * dy > clip.r * clip.r) continue;
      }
      const i = (y * SW + x) * 4;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
    }
  }
}

function dashedRing(cx: number, cy: number, r: number, w: number, dash: number, gap: number, c: RGB, phase = 0): void {
  const step = (dash + gap) / r;
  const dashA = dash / r;
  for (let a = phase; a < phase + Math.PI * 2; a += step) {
    const a2 = Math.min(a + dashA, phase + Math.PI * 2);
    // chord segments hugging the circle (stitch look, cheap to rasterise)
    const segs = Math.max(1, Math.ceil((a2 - a) / 0.06));
    const pts: [number, number][] = [];
    for (let i = 0; i <= segs; i++) {
      const t = a + ((a2 - a) * i) / segs;
      pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
    polyline(pts, w, c);
  }
}

function roundedRect(x0: number, y0: number, x1: number, y1: number, rad: number, c: RGB): void {
  fillRect(x0 + rad, y0, x1 - rad, y1, c);
  fillRect(x0, y0 + rad, x1, y1 - rad, c);
  fillCircle(x0 + rad, y0 + rad, rad, c);
  fillCircle(x1 - rad, y0 + rad, rad, c);
  fillCircle(x0 + rad, y1 - rad, rad, c);
  fillCircle(x1 - rad, y1 - rad, rad, c);
}

function sparkle(cx: number, cy: number, r: number, c: RGB): void {
  const k = r * 0.22;
  fillPoly([[cx, cy - r], [cx + k, cy - k], [cx + r, cy], [cx + k, cy + k],
            [cx, cy + r], [cx - k, cy + k], [cx - r, cy], [cx - k, cy - k]], c);
}

// ---- 5x7 bitmap font -------------------------------------------------------
const FONT: Record<string, string[]> = {
  A: ["01110","10001","10001","11111","10001","10001","10001"],
  B: ["11110","10001","10001","11110","10001","10001","11110"],
  C: ["01110","10001","10000","10000","10000","10001","01110"],
  D: ["11100","10010","10001","10001","10001","10010","11100"],
  E: ["11111","10000","10000","11110","10000","10000","11111"],
  F: ["11111","10000","10000","11110","10000","10000","10000"],
  G: ["01110","10001","10000","10111","10001","10001","01111"],
  H: ["10001","10001","10001","11111","10001","10001","10001"],
  I: ["01110","00100","00100","00100","00100","00100","01110"],
  J: ["00111","00010","00010","00010","00010","10010","01100"],
  K: ["10001","10010","10100","11000","10100","10010","10001"],
  L: ["10000","10000","10000","10000","10000","10000","11111"],
  M: ["10001","11011","10101","10101","10001","10001","10001"],
  N: ["10001","11001","10101","10011","10001","10001","10001"],
  O: ["01110","10001","10001","10001","10001","10001","01110"],
  P: ["11110","10001","10001","11110","10000","10000","10000"],
  Q: ["01110","10001","10001","10001","10101","10010","01101"],
  R: ["11110","10001","10001","11110","10100","10010","10001"],
  S: ["01111","10000","10000","01110","00001","00001","11110"],
  T: ["11111","00100","00100","00100","00100","00100","00100"],
  U: ["10001","10001","10001","10001","10001","10001","01110"],
  V: ["10001","10001","10001","10001","10001","01010","00100"],
  W: ["10001","10001","10001","10101","10101","10101","01010"],
  X: ["10001","01010","00100","00100","00100","01010","10001"],
  Y: ["10001","01010","00100","00100","00100","00100","00100"],
  Z: ["11111","00001","00010","00100","01000","10000","11111"],
  "0": ["01110","10001","10011","10101","11001","10001","01110"],
  "1": ["00100","01100","00100","00100","00100","00100","01110"],
  "2": ["01110","10001","00001","00110","01000","10000","11111"],
  "3": ["11110","00001","00001","01110","00001","00001","11110"],
  "4": ["00010","00110","01010","10010","11111","00010","00010"],
  "5": ["11111","10000","11110","00001","00001","10001","01110"],
  "6": ["01110","10000","10000","11110","10001","10001","01110"],
  "7": ["11111","00001","00010","00100","01000","01000","01000"],
  "8": ["01110","10001","10001","01110","10001","10001","01110"],
  "9": ["01110","10001","10001","01111","00001","00001","01110"],
  ":": ["00000","00100","00000","00000","00000","00100","00000"],
  ".": ["00000","00000","00000","00000","00000","00000","00100"],
  "-": ["00000","00000","00000","01110","00000","00000","00000"],
  "*": ["00000","10101","01110","11111","01110","10101","00000"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
};

// Draw one glyph centred at (cx,cy), rotated by rot, cell size s.
function glyph(ch: string, cx: number, cy: number, s: number, rot: number, c: RGB): void {
  const rows = FONT[ch] ?? FONT[" "];
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const e = s * 0.52; // half-cell, slightly overdrawn to avoid seams
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (rows[r][col] !== "1") continue;
      const lx = (col - 2) * s;
      const ly = (r - 3) * s;
      const corners: [number, number][] = [[-e, -e], [e, -e], [e, e], [-e, e]].map(
        ([ox, oy]) => {
          const px = lx + ox, py = ly + oy;
          return [cx + px * cos - py * sin, cy + px * sin + py * cos] as [number, number];
        },
      );
      fillPoly(corners, c);
    }
  }
}

function straightText(text: string, cx: number, cy: number, s: number, c: RGB, tracking = 1.6): void {
  const adv = 5 * s + tracking * s;
  const total = adv * text.length - tracking * s;
  let x = cx - total / 2 + 2.5 * s;
  for (const ch of text) {
    glyph(ch, x, cy, s, 0, c);
    x += adv;
  }
}

// Curved text. top=true: arc over the top, letters upright to the rim.
// top=false: arc under the bottom, letters upright (tops toward centre-out
// reading left to right).
function arcText(text: string, cx: number, cy: number, r: number, s: number, c: RGB, top: boolean): void {
  const adv = 5 * s + 2.2 * s;
  const step = adv / r;
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * step;
    let ang: number, rot: number;
    if (top) {
      ang = -Math.PI / 2 + off;
      rot = ang + Math.PI / 2;
    } else {
      ang = Math.PI / 2 - off;
      rot = ang - Math.PI / 2;
    }
    glyph(text[i], cx + r * Math.cos(ang), cy + r * Math.sin(ang), s, rot, c);
  }
}

// Deterministic PRNG for stars.
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- scene -----------------------------------------------------------------
function draw(): void {
  const CX = 512, CY = 512;
  fillRect(0, 0, W, W, NAVY_DEEP);

  // faint stars outside the patch
  const rndOut = mulberry(1234567);
  for (let i = 0; i < 90; i++) {
    const x = rndOut() * W, y = rndOut() * W;
    if (Math.hypot(x - CX, y - CY) < 500) continue;
    fillCircle(x, y, 1.6 + rndOut() * 2.2, [90, 110, 160]);
  }

  // merrowed outer border
  fillCircle(CX, CY, 492, ORANGE_DK);
  fillCircle(CX, CY, 484, ORANGE);
  dashedRing(CX, CY, 472, 5, 16, 11, CREAM, 0.05);

  // cream lettering band
  fillCircle(CX, CY, 458, CREAM);
  // thin navy pinstripes bounding the band
  arcStroke(CX, CY, 452, 4, 0, Math.PI * 2, NAVY);
  arcStroke(CX, CY, 384, 4, 0, Math.PI * 2, NAVY);

  arcText("NIGHT SHIFT", CX, CY, 418, 8.2, NAVY, true);
  arcText("OPERATOR", CX, CY, 418, 8.2, NAVY, false);
  // side separator stars in the band
  sparkle(CX - 418, CY, 26, ORANGE);
  sparkle(CX + 418, CY, 26, ORANGE);
  fillCircle(CX - 418, CY - 52, 7, TEAL_DK);
  fillCircle(CX - 418, CY + 52, 7, TEAL_DK);
  fillCircle(CX + 418, CY - 52, 7, TEAL_DK);
  fillCircle(CX + 418, CY + 52, 7, TEAL_DK);

  // inner field
  fillCircle(CX, CY, 378, ORANGE);
  fillCircle(CX, CY, 368, FIELD);
  clip = { cx: CX, cy: CY, r: 368 };

  // (horizon stripes tried in v1/v2 read as slivers beside the console;
  // the field stays clean navy so the operator pops)

  // stars in the field
  const rnd = mulberry(987654);
  for (let i = 0; i < 130; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * 350;
    const x = CX + rr * Math.cos(a), y = CY + rr * Math.sin(a);
    if (Math.hypot(x - CX, y - 470) < 215) continue; // keep the operator clear
    const col = rnd() > 0.75 ? TEAL : CREAM;
    fillCircle(x, y, 1.8 + rnd() * 2.6, col);
  }
  sparkle(268, 252, 18, CREAM);
  sparkle(770, 500, 16, GOLD);
  sparkle(252, 560, 14, TEAL);

  // stitched ring just inside the field edge (under the operator/console)
  dashedRing(CX, CY, 356, 4, 13, 10, [120, 160, 210], 0.2);

  // crescent moon, upper right, clear of the lettering band
  fillCircle(706, 300, 104, GOLD);
  fillCircle(706, 300, 94, CREAM);
  fillCircle(756, 272, 84, FIELD);
  // moon craters on the lit limb
  fillCircle(648, 344, 11, [232, 205, 155]);
  fillCircle(636, 296, 8, [232, 205, 155]);

  // ringed planet, upper left: back ring, body, then the front ring arc
  fillEllipse(296, 338, 92, 24, -0.3, ORANGE);
  fillCircle(296, 330, 52, TEAL);
  fillEllipse(296, 314, 52, 14, -0.08, TEAL_DK);
  fillEllipse(296, 348, 48, 12, -0.08, [94, 234, 212]);
  {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const t = (i / 24) * Math.PI; // lower half of the tilted ellipse
      const lx = 88 * Math.cos(t), ly = 23 * Math.sin(t);
      const rot = -0.3;
      pts.push([296 + lx * Math.cos(rot) - ly * Math.sin(rot),
                338 + lx * Math.sin(rot) + ly * Math.cos(rot)]);
    }
    polyline(pts, 13, GOLD);
  }

  // ---- operator ------------------------------------------------------------
  // jacket / shoulders, widening toward the console
  fillPoly([[322, 790], [372, 664], [452, 618], [572, 618], [652, 664], [702, 790]], TEAL_DK);
  fillPoly([[322, 790], [372, 664], [452, 618], [512, 618], [512, 790]], [10, 92, 99]);
  // collar V and zipper
  fillPoly([[452, 618], [572, 618], [512, 712]], ORANGE);
  fillPoly([[476, 618], [548, 618], [512, 686]], CREAM);
  thickLine(512, 696, 512, 790, 7, GOLD);
  // chest badge
  fillCircle(416, 712, 31, GOLD);
  fillCircle(416, 712, 25, NAVY);
  straightText("03", 416, 713, 4.6, CREAM, 1.2);
  // name tag on the other breast, sized to its lettering
  roundedRect(552, 696, 656, 726, 8, CREAM);
  straightText("AI-03", 604, 712, 3.0, NAVY, 0.9);

  // neck
  fillRect(478, 572, 546, 640, [214, 178, 138]);

  // head: cream helmet shell
  fillCircle(CX, 452, 158, CREAM);
  arcStroke(CX, 452, 150, 6, 0, Math.PI * 2, [222, 198, 152]);
  // face visor
  roundedRect(408, 372, 616, 560, 84, INK);
  // visor sheen, a slim diagonal gloss
  fillPoly([[452, 386], [496, 386], [446, 512], [424, 512]], [28, 48, 90]);
  // glowing eyes
  roundedRect(448, 448, 492, 476, 14, TEAL);
  roundedRect(532, 448, 576, 476, 14, TEAL);
  fillCircle(470, 462, 6, CREAM);
  fillCircle(554, 462, 6, CREAM);
  // calm smile
  arcStroke(CX, 492, 34, 8, 0.35, Math.PI - 0.35, GOLD);
  // cheeks
  fillCircle(446, 508, 13, ORANGE);
  fillCircle(578, 508, 13, ORANGE);

  // headset: band over the helmet, ear cups, mic boom
  arcStroke(CX, 452, 166, 30, Math.PI * 1.02, Math.PI * 1.98, ORANGE);
  arcStroke(CX, 452, 166, 10, Math.PI * 1.02, Math.PI * 1.98, ORANGE_DK);
  roundedRect(330, 418, 386, 540, 26, ORANGE);
  roundedRect(638, 418, 694, 540, 26, ORANGE);
  roundedRect(344, 458, 372, 512, 14, NAVY);
  roundedRect(652, 458, 680, 512, 14, NAVY);
  fillCircle(358, 485, 9, TEAL);
  fillCircle(666, 485, 9, TEAL);
  // mic boom to the mouth
  polyline([[666, 532], [640, 576], [584, 560]], 13, ORANGE_DK);
  fillCircle(578, 558, 17, NAVY);
  fillCircle(578, 558, 9, TEAL);

  // ---- console -------------------------------------------------------------
  // Raised clear of the field's curved foot; slate body so it separates
  // from the navy field, orange deck edge on top.
  fillPoly([[252, 872], [300, 756], [724, 756], [772, 872]], [27, 48, 92]);
  thickLine(300, 756, 724, 756, 12, ORANGE);
  // left screen: waveform
  roundedRect(318, 770, 452, 826, 12, TEAL_DK);
  roundedRect(328, 780, 442, 816, 8, INK);
  polyline([[338, 798], [362, 798], [374, 784], [388, 812], [400, 798], [424, 798], [434, 798]], 6, TEAL);
  // centre screen: the 03:00 clock, sized to fit its screen
  roundedRect(466, 770, 618, 826, 12, ORANGE);
  roundedRect(476, 780, 608, 816, 8, INK);
  straightText("03:00", 542, 799, 4.4, GOLD, 1.0);
  // right screen: level bars
  roundedRect(632, 770, 724, 826, 12, TEAL_DK);
  roundedRect(642, 780, 714, 816, 8, INK);
  const bars = [13, 25, 19, 32];
  bars.forEach((h, i) => {
    fillRect(650 + i * 16, 816 - h, 661 + i * 16, 816, i % 2 ? GOLD : TEAL);
  });

  // Ribbon across the console foot: the operator's motto. Kept narrow and
  // high enough that every letter stays inside the field's curved bottom.
  fillPoly([[406, 828], [618, 828], [618, 860], [406, 860]], ORANGE);
  fillPoly([[406, 828], [378, 839], [406, 860]], ORANGE_DK);
  fillPoly([[618, 828], [646, 839], [618, 860]], ORANGE_DK);
  straightText("STAY AWAKE", 512, 845, 4.0, CREAM, 1.3);

  clip = null;
}

// ---- PNG encode ------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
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

function encodePng(): Uint8Array {
  // downsample SSxSS box filter
  const raw = new Uint8Array(W * (W * 4 + 1));
  for (let y = 0; y < W; y++) {
    const rowOff = y * (W * 4 + 1);
    raw[rowOff] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * SW + (x * SS + dx)) * 4;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; a += buf[i + 3];
        }
      }
      const n = SS * SS;
      const o = rowOff + 1 + x * 4;
      raw[o] = Math.round(r / n);
      raw[o + 1] = Math.round(g / n);
      raw[o + 2] = Math.round(b / n);
      raw[o + 3] = Math.round(a / n);
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, W);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

draw();
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), encodePng());
console.log(`wrote ${join(outDir, "entry.png")}`);
