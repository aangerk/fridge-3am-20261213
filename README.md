# One Image: The Fridge at 3 A.M.

[![make.fun · u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d)
[![rank](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/aangerk/fridge-3am-20261213/rank.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d)
[![reward](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/aangerk/fridge-3am-20261213/reward.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d)

One PNG image of a fridge's secret 3 a.m. night life. See the bounty:
https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d

## The image

The fridge door is open in a dark kitchen (the wall clock reads 3:00) and
the fridge light is on. On the middle shelf, four leftover tubs — pasta,
salad, rice and soup — have formed a semicircle around a pink-frosted cake
with a big bite taken out of its top-right corner. The cake is sweating,
glancing sideways with raised brows and a wavy guilty mouth, crumbs spilled
on its plate; the pasta tub holds a fork up at it. Above, the milk carton
stands guard with a flashlight aimed at the meeting while the eggs sleep.
Below, a pickle jar naps, the ketchup stands at attention, and a cheese
wedge keeps its sunglasses on, unbothered. One frame, one joke: the
leftovers caught the cake.

## The program (`main.ts`)

Draws the scene pixel by pixel with Node standard library only
(`node:fs`, `node:path`, `node:zlib`) — no network, no randomness, no clock,
no external images or fonts. Shapes are rendered at 2× supersampling,
downsampled to 1024×1024, and PNG-encoded at a fixed zlib level, so the
output is byte-identical on every run. Writes `/output/entry.png` (or
`$MAKEFUN_OUTPUT_DIR/entry.png` when that variable is set, for local checks).

## Run

```sh
node main.ts   # writes /output/entry.png
```

## Tests

- Output is a whole PNG, 1024×1024, 135,847 bytes — inside the gate
  (≤ 1 MiB, ≤ 1024×1024). sha256 recorded in `STATUS.md`.
- Two local runs into separate temporary output directories produce
  byte-identical output (`cmp` clean).

## License

MIT — see LICENSE.
