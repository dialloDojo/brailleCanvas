/**
 * demo.js
 *
 * Five things drawn with braille-canvas. None of them involve Fibonacci.
 * That is the point: this is a general plotting primitive, not a math toy.
 *
 *     node demo.js              every scene
 *     node demo.js resolution   the side-by-side that shows what the trick buys
 *     node demo.js circles
 *     node demo.js lissajous
 *     node demo.js damped
 *     node demo.js rose
 */

'use strict';

const { BrailleCanvas } = require('./braille-canvas');

const USE_COLOR = process.stdout.isTTY && !process.env.NO_COLOR;

const ANSI = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    cyan: '\x1b[38;5;44m',
    gold: '\x1b[38;5;220m',
    red: '\x1b[38;5;203m',
    green: '\x1b[38;5;42m',
    violet: '\x1b[38;5;141m',
};

// The canvas takes whatever color string it is handed and stores it, which is
// the right call for a library: it has no business guessing whether the caller
// wants color. Deciding is this program's job, so when color is off every name
// resolves to null and the escapes are never generated in the first place.
const C = {};
for (const name of Object.keys(ANSI)) {
    C[name] = USE_COLOR ? ANSI[name] : null;
}

function paint(text, color) {
    return color ? color + text + ANSI.reset : text;
}

function heading(title, subtitle) {
    console.log('\n' + paint('  ' + title, C.bold));
    if (subtitle) console.log(paint('  ' + subtitle, C.dim));
    console.log('');
}

// Every scene draws into the same width so they can be compared fairly.
const CELLS = Math.min((process.stdout.columns || 80) - 4, 100);

// ---------------------------------------------------------------------------
// 1. THE WHOLE POINT: same curve, same screen space, 8x the detail
// ---------------------------------------------------------------------------

/**
 * Draws one sine wave twice at the SAME physical size on screen, once at
 * ordinary character resolution and once on a braille canvas.
 *
 * Both blocks are `CELLS` characters wide and 12 rows tall. The first gets 12
 * vertical positions to work with. The second gets 48, because each of those 12
 * rows holds 4 braille dot rows. Nothing about the terminal changed. The only
 * difference is which characters get printed.
 */
function sceneResolution() {
    const rows = 12;
    const wave = x => Math.sin((x / CELLS) * Math.PI * 4);

    heading(
        'RESOLUTION',
        'The same sine wave, the same ' + CELLS + 'x' + rows + ' block of terminal, drawn two ways.',
    );

    // Coarse: one character per cell, so one plottable point per cell.
    console.log(paint('  one character per cell  (' + CELLS + ' x ' + rows + ' = ' + (CELLS * rows) + ' addressable points)', C.dim));
    const grid = Array.from({ length: rows }, () => new Array(CELLS).fill(' '));
    for (let col = 0; col < CELLS; col++) {
        const y = Math.round((1 - (wave(col) + 1) / 2) * (rows - 1));
        grid[y][col] = '█';
    }
    console.log(grid.map(r => '  ' + paint(r.join(''), C.red)).join('\n'));

    // Fine: same cells, but each carries a 2x4 dot grid.
    const dotW = CELLS * 2;
    const dotH = rows * 4;
    console.log('\n' + paint('  braille  (' + dotW + ' x ' + dotH + ' = ' + (dotW * dotH) + ' addressable points, identical screen area)', C.dim));
    const canvas = new BrailleCanvas(dotW, dotH);
    canvas.plot(
        x => (1 - (wave(x / 2) + 1) / 2) * (dotH - 1),
        0, dotW - 1,
        C.cyan,
    );
    console.log(canvas.render().split('\n').map(l => '  ' + l).join('\n'));

    console.log(paint('\n  Same terminal, same number of characters printed, 8x the addressable points.', C.dim));
    console.log(paint('  The top curve can only ever be a staircase. The bottom one is a curve.', C.dim));
}

// ---------------------------------------------------------------------------
// 2. CIRCLES: proof that dots are close enough to square
// ---------------------------------------------------------------------------

function sceneCircles() {
    const size = Math.min(CELLS * 2, 150);
    const canvas = new BrailleCanvas(size, size / 2);
    const cx = size / 2;
    const cy = size / 4;

    heading('CIRCLES', 'Concentric circles, equal radii in x and y.');

    const colors = [C.cyan, C.gold, C.green, C.violet, C.red];
    for (let i = 0; i < 5; i++) {
        canvas.circle(cx, cy, 6 + i * 7, colors[i % colors.length]);
    }
    // A cross through the middle, to show lines and arcs agree on the center.
    canvas.line(cx - 40, cy, cx + 40, cy, C.dim);
    canvas.line(cx, cy - 40, cx, cy + 40, C.dim);

    console.log(canvas.render().split('\n').map(l => '  ' + l).join('\n'));
    console.log(paint('\n  These read as circles rather than ellipses because a braille dot is close', C.dim));
    console.log(paint('  to square: cells are ~2:1 tall, and hold 2 dots across by 4 down.', C.dim));
}

// ---------------------------------------------------------------------------
// 3. LISSAJOUS: parametric curves
// ---------------------------------------------------------------------------

function sceneLissajous() {
    const size = Math.min(CELLS * 2, 150);
    const canvas = new BrailleCanvas(size, size / 2);
    const cx = size / 2;
    const cy = size / 4;
    const rx = size / 2 - 4;
    const ry = size / 4 - 3;

    heading('LISSAJOUS', 'x = sin(3t + pi/2), y = sin(4t). Two frequencies, one closed curve.');

    let previous = null;
    for (let i = 0; i <= 3000; i++) {
        const t = (i / 3000) * Math.PI * 2;
        const x = cx + Math.sin(3 * t + Math.PI / 2) * rx;
        const y = cy + Math.sin(4 * t) * ry;
        if (previous) canvas.line(previous.x, previous.y, x, y, C.gold);
        previous = { x, y };
    }

    console.log(canvas.render().split('\n').map(l => '  ' + l).join('\n'));
    console.log(paint('\n  Change the 3 and the 4 and you get a different knot. Coprime pairs close;', C.dim));
    console.log(paint('  pairs sharing a factor retrace themselves early.', C.dim));
}

// ---------------------------------------------------------------------------
// 4. DAMPED OSCILLATION: the everyday use, plotting real data
// ---------------------------------------------------------------------------

function sceneDamped() {
    const dotW = CELLS * 2;
    const dotH = 18 * 4;
    const canvas = new BrailleCanvas(dotW, dotH);

    heading('DAMPED OSCILLATION', 'y = e^(-t/3) * cos(6t). The kind of thing you actually plot.');

    const midY = dotH / 2;
    // Zero line first so the curve wins any cell they share.
    for (let x = 0; x < dotW; x += 3) canvas.set(x, midY, C.dim);

    canvas.plot(
        x => {
            const t = (x / dotW) * 10;
            return midY - Math.exp(-t / 3) * Math.cos(6 * t) * (dotH / 2 - 2);
        },
        0, dotW - 1,
        C.green,
    );

    console.log(canvas.render().split('\n').map(l => '  ' + l).join('\n'));
    console.log(paint('\n  The envelope decays smoothly across ~40 rows of vertical detail while', C.dim));
    console.log(paint('  occupying 18 rows of terminal.', C.dim));
}

// ---------------------------------------------------------------------------
// 5. ROSE CURVE: polar plotting
// ---------------------------------------------------------------------------

function sceneRose() {
    const size = Math.min(CELLS * 2, 150);
    const canvas = new BrailleCanvas(size, size / 2);
    const cx = size / 2;
    const cy = size / 4;
    const scale = size / 4 - 3;

    heading('ROSE', 'r = cos(5t/2) in polar coordinates.');

    let previous = null;
    for (let i = 0; i <= 4000; i++) {
        const t = (i / 4000) * Math.PI * 4;
        const r = Math.cos((5 * t) / 2) * scale;
        const x = cx + Math.cos(t) * r;
        const y = cy - Math.sin(t) * r;
        if (previous) canvas.line(previous.x, previous.y, x, y, C.violet);
        previous = { x, y };
    }

    console.log(canvas.render().split('\n').map(l => '  ' + l).join('\n'));
    console.log(paint('\n  Polar curves are where the resolution matters most: near the origin every', C.dim));
    console.log(paint('  petal crowds into a few cells, and at 1 point per cell they merge into mush.', C.dim));
}

// ---------------------------------------------------------------------------

const SCENES = {
    resolution: sceneResolution,
    circles: sceneCircles,
    lissajous: sceneLissajous,
    damped: sceneDamped,
    rose: sceneRose,
};

function main() {
    const name = process.argv[2] || 'all';

    if (name !== 'all' && !(name in SCENES)) {
        throw new Error(`unknown scene "${name}". Try: ${Object.keys(SCENES).join(', ')}, all`);
    }

    if (name === 'all') {
        Object.values(SCENES).forEach(scene => scene());
    } else {
        SCENES[name]();
    }

    console.log('');
}

if (require.main === module) {
    main();
}
