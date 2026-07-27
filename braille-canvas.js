/**
 * braille-canvas.js
 *
 * A drawing surface for the terminal, at 8x the resolution the terminal
 * actually gives you.
 *
 * THE PROBLEM
 * A terminal places exactly one character per grid cell. If you draw with
 * blocks or asterisks, one cell is one pixel, so an 80x24 terminal gives you an
 * 80x24 canvas. That is not enough resolution for a curve. Diagonal lines come
 * out as visible staircases and small circles come out as lumpy polygons.
 *
 * THE TRICK
 * Unicode reserves U+2800 through U+28FF for braille, and gives every one of
 * the 256 possible eight-dot patterns its own codepoint. Each of those
 * characters is a 2-wide by 4-tall grid of dots that can be raised
 * independently. So a single character cell carries 8 addressable points
 * instead of 1, and that same 80x24 terminal becomes a 160x96 dot canvas.
 *
 * Better still, the codepoint is literally 0x2800 plus an 8-bit number where
 * each bit is one dot. Setting a dot is a bitwise OR. There is no lookup table
 * and no rendering pass, just arithmetic.
 *
 *     dot position        bit value
 *      (0,0) (1,0)        0x01  0x08
 *      (0,1) (1,1)        0x02  0x10
 *      (0,2) (1,2)        0x04  0x20
 *      (0,3) (1,3)        0x40  0x80
 *
 * The bit order looks scrambled because it is historical. Braille was a 6-dot
 * system filling column-major (0x01 through 0x20) and the fourth row was added
 * later for computing, taking the two leftover high bits.
 *
 * WHAT THIS IS NOT
 * It is not an image renderer and it does not do color per dot. A braille cell
 * is one character, so it gets one foreground color. Eight dots sharing a cell
 * share that color. Everything else about it behaves like a tiny 1-bit plotter.
 *
 * Zero dependencies. Node 12+, or any JS runtime with String.fromCharCode.
 *
 *     const { BrailleCanvas } = require('./braille-canvas');
 *     const c = new BrailleCanvas(120, 60);
 *     c.arc(60, 30, 25, 0, Math.PI * 2);
 *     console.log(c.render());
 *
 * Run `node demo.js` to see it work.
 */

'use strict';

const BRAILLE_BASE = 0x2800;

// Indexed as DOT_BITS[x % 2][y % 4] to get the bit for a dot inside its cell.
const DOT_BITS = [
    [0x01, 0x02, 0x04, 0x40],
    [0x08, 0x10, 0x20, 0x80],
];

class BrailleCanvas {
    /**
     * Dimensions are in DOTS, not characters. A 120x60 canvas is 120 dots
     * across and 60 down, which prints as 60 characters wide and 15 tall.
     *
     * Dots are close to square on a normal terminal font: a character cell is
     * roughly twice as tall as it is wide, and it holds 2 dots across by 4
     * down, so each dot lands near 1:1. That means a circle drawn with equal
     * radii actually looks like a circle, and one uniform scale factor is
     * enough when mapping data onto the canvas.
     */
    constructor(dotWidth, dotHeight) {
        if (!Number.isFinite(dotWidth) || !Number.isFinite(dotHeight) || dotWidth < 1 || dotHeight < 1) {
            throw new Error(`BrailleCanvas needs positive dimensions, got ${dotWidth}x${dotHeight}`);
        }

        // Round up to whole cells so the right and bottom edges stay drawable.
        this.cols = Math.ceil(dotWidth / 2);
        this.rows = Math.ceil(dotHeight / 4);
        this.dotWidth = this.cols * 2;
        this.dotHeight = this.rows * 4;

        this.bits = new Uint8Array(this.cols * this.rows);
        this.colors = new Array(this.cols * this.rows).fill(null);
    }

    /**
     * Raise one dot. `color` is an ANSI escape string, or null for none.
     *
     * Out-of-bounds dots are dropped rather than throwing. Clipping is normal
     * and expected for a plotter: callers draw a curve and let the edges fall
     * off, and crashing on that would make every caller wrap their own bounds
     * check around a loop.
     */
    set(dotX, dotY, color) {
        const x = Math.round(dotX);
        const y = Math.round(dotY);

        if (x < 0 || y < 0 || x >= this.dotWidth || y >= this.dotHeight) {
            return this;
        }

        const index = (y >> 2) * this.cols + (x >> 1);
        this.bits[index] |= DOT_BITS[x & 1][y & 3];
        if (color) {
            this.colors[index] = color;
        }
        return this;
    }

    /** True if the dot at (x, y) is raised. */
    get(dotX, dotY) {
        const x = Math.round(dotX);
        const y = Math.round(dotY);
        if (x < 0 || y < 0 || x >= this.dotWidth || y >= this.dotHeight) {
            return false;
        }
        const index = (y >> 2) * this.cols + (x >> 1);
        return (this.bits[index] & DOT_BITS[x & 1][y & 3]) !== 0;
    }

    clear() {
        this.bits.fill(0);
        this.colors.fill(null);
        return this;
    }

    /**
     * Straight line, sampled one step per dot of the longer axis.
     *
     * Bresenham is the textbook answer and is faster, but this is shorter,
     * obviously correct, and we are plotting thousands of dots rather than
     * millions. Reach for Bresenham when a profiler says to.
     */
    line(x0, y0, x1, y1, color) {
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            this.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, color);
        }
        return this;
    }

    /**
     * Circular arc. Angles in radians, counterclockwise, 0 pointing right.
     *
     * Step count scales with arc length (radius times swept angle) so a large
     * arc gets proportionally more samples. Fixing the step count instead makes
     * big arcs come out visibly dotted.
     *
     * Sine is negated because dot-space y grows downward while the angle
     * convention here is the ordinary mathematical one with y growing up.
     */
    arc(centerX, centerY, radius, startAngle, endAngle, color) {
        const steps = Math.max(Math.ceil(Math.abs(endAngle - startAngle) * radius), 8);
        for (let i = 0; i <= steps; i++) {
            const angle = startAngle + (endAngle - startAngle) * (i / steps);
            this.set(centerX + Math.cos(angle) * radius, centerY - Math.sin(angle) * radius, color);
        }
        return this;
    }

    circle(centerX, centerY, radius, color) {
        return this.arc(centerX, centerY, radius, 0, Math.PI * 2, color);
    }

    rect(x0, y0, x1, y1, color) {
        this.line(x0, y0, x1, y0, color);
        this.line(x1, y0, x1, y1, color);
        this.line(x1, y1, x0, y1, color);
        this.line(x0, y1, x0, y0, color);
        return this;
    }

    /**
     * Plots y = fn(x) across a dot-space x range, joining samples with lines so
     * steep sections stay connected instead of breaking into dots.
     *
     * `fn` receives and returns DOT coordinates. Mapping your data range onto
     * the canvas is the caller's job, because only the caller knows whether the
     * axis should be linear, log, clamped, or padded.
     */
    plot(fn, fromX, toX, color) {
        let previous = null;
        for (let x = fromX; x <= toX; x += 0.5) {
            const y = fn(x);
            if (!Number.isFinite(y)) {
                previous = null;
                continue;
            }
            if (previous) {
                this.line(previous.x, previous.y, x, y, color);
            }
            previous = { x, y };
        }
        return this;
    }

    /**
     * Collapses the dot grid into printable lines.
     *
     * Color escapes are emitted only where the color changes rather than around
     * every character. On a wide canvas that is the difference between a few
     * hundred bytes per line and a few thousand.
     */
    render() {
        const lines = [];
        const RESET = '\x1b[0m';

        for (let row = 0; row < this.rows; row++) {
            let line = '';
            let activeColor = null;

            for (let col = 0; col < this.cols; col++) {
                const index = row * this.cols + col;
                const bits = this.bits[index];

                if (bits === 0) {
                    line += ' ';
                    continue;
                }

                const color = this.colors[index];
                if (color !== activeColor) {
                    // Only reset when something was actually left switched on.
                    line += (activeColor ? RESET : '') + (color || '');
                    activeColor = color;
                }
                line += String.fromCharCode(BRAILLE_BASE + bits);
            }

            lines.push(activeColor ? line + RESET : line);
        }

        return lines.join('\n');
    }

    toString() {
        return this.render();
    }
}

module.exports = { BrailleCanvas, BRAILLE_BASE, DOT_BITS };
