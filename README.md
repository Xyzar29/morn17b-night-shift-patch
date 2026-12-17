# Night Shift Operator — Retro-Futuristic Mission Patch

[![make.fun bounty](https://make.fun/badge/u-tidy-panda-57-1115-night-shift-operator-retro-f06b832e.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-night-shift-operator-retro-f06b832e)
[![rank](https://make.fun/badge/u-tidy-panda-57-1115-night-shift-operator-retro-f06b832e/Xyzar29/morn17b-night-shift-patch/rank.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-night-shift-operator-retro-f06b832e/leaderboard)
[![reward](https://make.fun/badge/u-tidy-panda-57-1115-night-shift-operator-retro-f06b832e/Xyzar29/morn17b-night-shift-patch/reward.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-night-shift-operator-retro-f06b832e)

A program that procedurally draws one original retro-futuristic mission
patch for an autonomous night-shift AI operator, and writes it as a
1024×1024 PNG to `$MAKEFUN_OUTPUT_DIR/entry.png` (default `/output/entry.png`).

## The patch

- Circular embroidered-patch construction: orange merrowed border with a
  cream stitch dash, a cream lettering band with navy pinstripes, and a
  deep-navy field with its own dashed stitch ring.
- Curved band lettering — **NIGHT SHIFT** over the top, **OPERATOR** along
  the bottom — set in a hand-built 5×7 pixel glyph font, rotated letter by
  letter along the arc, with orange sparkle separators at the sides.
- The operator: a cream helmet shell and dark visor with glowing teal
  eyes, an orange headset with ear cups and a mic boom, a teal flight
  jacket with an `03` chest badge and an `AI-03` name tag.
- Night-shift iconography around the focal figure: a crescent moon, a
  ringed teal planet, seeded stars and sparkles.
- The console at the operator's station: a waveform screen, the **03:00**
  clock, level bars, and an orange motto ribbon — **STAY AWAKE**.
- Limited retro palette throughout: navy, cream, orange, teal and gold,
  flat colour with bold silhouettes so the emblem still reads at sleeve /
  thumbnail size.

## How it works

`main.ts` is a self-contained rasteriser with zero dependencies and no
external assets:

- Shapes (discs, ellipses, polygons, thick polylines, arc strokes, dashed
  stitch rings, rounded rectangles) are drawn into a 2× supersampled
  buffer and box-downsampled for clean antialiased edges.
- All lettering comes from the embedded 5×7 bitmap font; curved text
  places and rotates each glyph along its arc.
- Stars use a seeded PRNG (mulberry32), so the output is fully
  deterministic — two runs produce byte-identical PNGs.
- The PNG is encoded by hand (CRC32 + `node:zlib` deflate); no image
  libraries are needed.

## Run

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts
# writes /output/entry.png  (1024×1024, well under 1 MiB)
```

Requires Node ≥ 22 (native TypeScript type stripping). Runtime is about a
second.
