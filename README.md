# brailleCanvas

A drawing surface for the terminal, at 8x the resolution the terminal gives you.
Zero dependencies, one file, ~200 lines.

```bash
node demo.js              # every scene
node demo.js resolution   # the side-by-side that shows what the trick buys
```

## The problem

A terminal places exactly one character per grid cell. Draw with blocks or
asterisks and one cell is one pixel, so an 80x24 terminal gives you an 80x24
canvas. That is not enough resolution for a curve: diagonals come out as visible
staircases, and small circles come out as lumpy polygons.

## The trick

Unicode reserves U+2800 through U+28FF for braille and gives every one of the
256 possible eight-dot patterns its own codepoint. Each of those characters is a
2-wide by 4-tall grid of dots that can be raised independently, so one character
cell carries 8 addressable points instead of 1. That same 80x24 terminal becomes
a 160x96 dot canvas.

Better still, the codepoint is literally `0x2800` plus an 8-bit number where each
bit is one dot. Setting a dot is a bitwise OR. No lookup table, no render pass.

```
 dot position        bit value
  (0,0) (1,0)        0x01  0x08
  (0,1) (1,1)        0x02  0x10
  (0,2) (1,2)        0x04  0x20
  (0,3) (1,3)        0x40  0x80
```

The bit order is scrambled for historical reasons: braille was a 6-dot system
filling column-major (`0x01` through `0x20`), and the fourth row was added later
for computing, taking the two leftover high bits.

## What it buys you, concretely

`node demo.js resolution` draws one sine wave twice, at the same physical size on
screen. Same terminal, same number of characters printed:

| | addressable points |
|---|---|
| one character per cell | 76 x 12 = **912** |
| braille | 152 x 48 = **7,296** |

The first can only ever be a staircase. The second is a curve.

## Usage

```js
const { BrailleCanvas } = require('./braille-canvas');

const c = new BrailleCanvas(120, 60);   // dimensions in DOTS, prints as 60x15 chars
c.circle(60, 30, 25);
c.line(0, 0, 120, 60);
c.plot(x => 30 + Math.sin(x / 10) * 20, 0, 120);
console.log(c.render());
```

| method | does |
|---|---|
| `set(x, y, color?)` | raise one dot; out-of-bounds is silently clipped |
| `get(x, y)` | is that dot raised |
| `line(x0, y0, x1, y1, color?)` | straight line |
| `arc(cx, cy, r, from, to, color?)` | arc, radians, counterclockwise, 0 points right |
| `circle(cx, cy, r, color?)` | full circle |
| `rect(x0, y0, x1, y1, color?)` | outline |
| `plot(fn, fromX, toX, color?)` | plot `y = fn(x)` across a dot range, joining samples |
| `clear()` | wipe |
| `render()` | the printable string |

Dimensions are in **dots**, not characters. A 120x60 canvas prints as 60
characters wide and 15 tall.

Dots are close to square on a normal terminal font, because a cell is roughly
2:1 tall and holds 2 dots across by 4 down. Circles drawn with equal radii
actually look like circles, and one uniform scale is enough for mapping data.

## Color

`color` is any ANSI escape string, or omitted for none. The catch: a braille
character is one character, so it gets **one** foreground color. Eight dots
sharing a cell share that color, and the last write wins. Draw the important
series last.

The library never decides whether you want color, it just stores what you hand
it. Honoring `NO_COLOR` or a non-TTY stdout is the caller's job. `demo.js` shows
the pattern: resolve every color name to `null` up front when color is off, so
the escapes are never generated at all.

## What this is not

Not an image renderer, not per-dot color, not animation. It is a 1-bit plotter.

## Where it came from

Extracted from [fibLabs](https://github.com/dialloDojo/fibLabs), where it drew
the golden spiral and the log-scale convergence plot. It has nothing to do with
Fibonacci, which is why it lives here instead.

fibLabs keeps a vendored copy of `braille-canvas.js` so that it stays runnable
with no install step. This repo is the canonical source. If you change the
library here, copy it across.
