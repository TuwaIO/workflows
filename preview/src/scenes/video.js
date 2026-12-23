/**
 * @file The preview video: a loop of 20 seconds seen from the cockpit of the craft of the site's flight plan.
 *
 * The window looks out at the star field; under it runs the flight line with the craft and, at its end, the Earth;
 * under the line stand three instruments (`panel.js`). One loop is one flight:
 *
 * 1. the logo, the line about TUWA and the Earth in the window, the craft docked: the frame a loop starts on;
 * 2. departure: the Earth sets and the pixels of the logo fly apart into the five stops of a payment;
 * 3. a payment: each stop is locked on with corner marks, lit and named. The wallet of the buyer pays straight into the
 *    wallet of the seller, the check makes the invoice paid, the webhook tells the server: a line runs down from these
 *    three stops to the instrument that shows it, and the receipt comes last;
 * 4. the same pixels fly on into the nine projects, each lit and named in the order they build on one another, while
 *    the instruments show what the packages do: wallet connected, signed in, transaction pending and then confirmed;
 * 5. the pixels fly back into the logo, the line about TUWA is typed, and the instruments say it in three words;
 * 6. arrival: the craft docks, the horizon of the Earth rises in the window and the lights on it come on.
 *
 * `draw` is a pure function of the time: the same time gives the same frame, and the end of a loop is its start.
 * Everything is laid out in units on a grid of 320 × 180 (a unit is 4px at 1280 × 720 and 3px at 960 × 540).
 */
import { cellsOf, EARTH_SMALL, isLit, NOVA_ICONS, PROJECT_ICONS, SHIP, SHIP_FLAME_CELLS } from '../lib/art.js';
import { assemble } from '../lib/assemble.js';
import { createEarth } from '../lib/earth.js';
import { drawLogo, layoutLogo } from '../lib/logo.js';
import { arrive, clamp01, glide, lerp, noise, smooth, span } from '../lib/motion.js';
import { C, createPainter, mix } from '../lib/paint.js';
import { createStars, drawStars } from '../lib/stars.js';
import { drawPanel, PANEL } from './panel.js';

/** The grid of the video in units, and the length of a loop in seconds. */
export const VIDEO = { width: 320, height: 180, duration: 20 };

// ── The layout, in units ──
const WINDOW = { x: 6, y: 6, w: 308, h: 112 };
const WINDOW_BOTTOM = WINDOW.y + WINDOW.h;
const MIDDLE = WINDOW.x + WINDOW.w / 2;
/** The corners of the window are cut in steps. */
const WINDOW_STEPS = 6;
const WINDOW_STEP = 2;
const LINE = { y: 131, x1: 12, x2: 308 };

/** The logo: the distance between two of its pixels, and its top. */
const LOGO_PITCH = 3;
const LOGO_TOP = 26;
const TAGLINE = 'Crypto payments, open-source packages, transaction history';
const TAGLINE_Y = 86;

/**
 * The Earth in the window, as in the banner: so large that only its horizon rises along the edge. Its pixels are a
 * unit; `EARTH_RISEN` is how far its horizon stands above the edge in the middle once it has risen.
 */
const EARTH = {
  columns: WINDOW.w,
  rows: 32,
  // Two rows of sky over the horizon, so the top of its line is part of the grid
  top: 2,
  radius: 600,
  outline: 2,
  block: 3,
  land: {
    under: 3,
    masses: [
      [58, 4, 26, 5],
      [136, 3, 30, 5],
      [198, 9, 22, 5],
      [254, 3, 20, 4],
    ],
  },
  lights: { count: 44, margin: 14, under: 4, spread: 13 },
  seed: 9,
};
const EARTH_RISEN = 22;

/** The stops of a payment: icons of 16 pixels in a row, joined by a route, each with its name and a word about it. */
const STOP_CELL = 2;
const STOP = 16 * STOP_CELL;
const STOPS = [
  { name: 'INVOICE', note: '84.00 USD', icon: 'invoice' },
  { name: 'WALLET', note: 'the buyer pays', icon: 'wallet' },
  { name: 'CHECK', note: 'on-chain', icon: 'check' },
  { name: 'WEBHOOK', note: 'signed event', icon: 'webhook' },
  { name: 'RECEIPT', note: 'PDF', icon: 'receipt' },
].map((stop, index) => ({ ...stop, x: MIDDLE + (index - 2) * 58 - STOP / 2, y: 33 }));

/** The projects, in the order they build on one another: the lineup of the main page of the site. */
const ICON_CELL = 3;
const ICON = 9 * ICON_CELL;
const ICON_STEP = 33;
const STACK = [
  { name: 'ORBIT UTILS', note: 'Shared EVM and Solana helpers', icon: 'orbit' },
  { name: 'SIWX', note: 'Sign-in with a wallet', icon: 'sign-in' },
  { name: 'PULSAR', note: 'Transaction tracking', icon: 'pulsar' },
  { name: 'SATELLITE CONNECT', note: 'Wallet connection', icon: 'satellite' },
  { name: 'QUASAR CLOUD', note: 'History, payment checks, webhooks', icon: 'cloud' },
  { name: 'QUASAR COMMUNITY', note: 'Quasar on your own servers', icon: 'server' },
  { name: 'NOVA UI KIT', note: 'React components', icon: 'supernova' },
  { name: 'TUWA SDK', note: 'One SDK for React apps', icon: 'terminal' },
  { name: 'QUASAR CLIENT', note: 'Checkout and server SDK', icon: 'card' },
].map((project, index) => ({ ...project, x: MIDDLE + (index - 4) * ICON_STEP - ICON / 2, y: 38 }));
/** How far outside an icon its corner marks stand, and how long their arms are. */
const MARK_ARM = 4;

// ── The times of a loop, in seconds ──
const T = VIDEO.duration;
/** The frame of the start holds until here; then the craft leaves. */
const DEPART = 0.9;
/** The pixels of the logo fly apart into the stops of a payment. */
const APART = [1.1, 2.3];
/** When the craft locks on each stop, and when their names go. */
const STOP_LOCKS = STOPS.map((_, index) => 2.4 + index * 0.95);
const PAID = [8.4, 8.65];
/** The pixels fly on into the projects, and when the craft locks on each. */
const ONWARD = [8.65, 9.85];
const LOCKS = STACK.map((_, index) => 9.95 + index * 0.66);
/** The stack stands whole for a moment; then its names go and its pixels fly back into the logo. */
const UNNAMED = [16.05, 16.25];
const TOGETHER = [16.25, 17.45];
/** The line about TUWA is typed under the logo. */
const TYPED = [17.5, 18.1];
/** The craft is drawn anew at the start of the line from here, and under way between these two. */
const DRAWN_ANEW = 1.4;
const UNDER_WAY = [2.0, 18.35];
const EARTH_RISE = [17.75, 19.05];
const EARTH_SET = [DEPART, 2.0];
/** How long what is lit takes to go out when the craft leaves. */
const OUT = 0.45;
/** What the top of the window says the flight is over, and when; the first runs over the end of the loop. */
const CHAPTERS = [
  { word: 'FLIGHT PLAN', from: 17.05, to: T + 1.3 },
  { word: 'PAYMENTS', from: 1.7, to: PAID[1] },
  { word: 'PROJECTS', from: 9.05, to: UNNAMED[1] },
];
/** What the panel shows, and when: the three words about TUWA, a payment, what the packages do (`panel.js`). */
const PANEL_TIMES = {
  duration: T,
  depart: DEPART,
  out: OUT,
  payment: {
    from: 1.6,
    invoice: STOP_LOCKS[0],
    money: STOP_LOCKS[1] + 0.7,
    paid: STOP_LOCKS[2] + 0.7,
    event: STOP_LOCKS[3] + 0.7,
    to: PAID[0],
  },
  packages: { from: 8.95, wallet: LOCKS[0] + 0.2, signIn: LOCKS[2], pending: LOCKS[4], confirmed: LOCKS[7], to: UNNAMED[0] },
  words: { from: 16.55, lights: [17.8, 18.1, 18.4] },
};
/**
 * The lines that run down from a stop to the instrument that shows what it did: which stop, where the line ends and
 * when. The lines of the wallet and of the webhook turn to the middle of their instruments, clear of the next one.
 */
const DROPS = [
  { stop: 1, to: 57, at: STOP_LOCKS[1] + 0.25 },
  { stop: 2, to: 160, at: STOP_LOCKS[2] + 0.25 },
  { stop: 3, to: 263, at: STOP_LOCKS[3] + 0.25 },
];
/** Where a line turns, the distance between its dots, and how many pixels run down it. */
const DROP_TURN = 109;
const DROP_STEP = 2.5;
const DROP_PIXELS = 4;

/**
 * The share of a way covered by a time, for a speed that rises smoothly, holds and falls smoothly.
 * @param start When it starts to move.
 * @param end When it stops.
 * @param ramp How long it takes to reach its speed, and to lose it.
 * @returns The function from a time to the share of the way, from 0 to 1.
 */
function journey(start, end, ramp) {
  const steps = 2400;
  const table = new Float64Array(steps + 1);
  for (let step = 1; step <= steps; step++) {
    const t = (step / steps) * T;
    table[step] = table[step - 1] + smooth(span(t, start, start + ramp)) * (1 - smooth(span(t, end - ramp, end)));
  }
  return (t) => {
    const at = clamp01(t / T) * steps;
    const low = Math.min(Math.floor(at), steps - 1);
    return lerp(table[low], table[low + 1], at - low) / table[steps];
  };
}

/** The channels of a colour written as `#rrggbb` or `rgb(r, g, b)`. */
const channels = (colour) =>
  colour.startsWith('#')
    ? [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16))
    : colour.match(/\d+/g).map(Number);

/** A colour between two colours, each `#rrggbb` or `rgb(r, g, b)`. */
function blend(from, to, amount) {
  const a = channels(from);
  const b = channels(to);
  return `rgb(${a.map((value, index) => Math.round(lerp(value, b[index], clamp01(amount)))).join(', ')})`;
}

/**
 * Makes the video.
 * @param assets `logo`: the logo as its pixels (`parseLogo`).
 * @returns `draw(ctx, scale, time)`, which draws the frame of a time (in seconds) on a canvas of 320 × 180 units.
 */
export function createVideo({ logo }) {
  // The stars reach past the window, so some come into it as they near
  const stars = createStars({
    x: WINDOW.x - 30,
    y: WINDOW.y - 24,
    w: WINDOW.w + 60,
    h: WINDOW.h + 48,
    count: 90,
    seed: 7,
    vanish: { x: MIDDLE, y: 58 },
  });
  const flown = journey(UNDER_WAY[0], UNDER_WAY[1], 0.9);
  const earth = createEarth(EARTH);

  // What the pixels of the video are put together into: the logo, the stops, the projects. Between two of them every
  // pixel flies: both are taken from the left to the right, so nothing crosses the whole window
  const pixelsOf = (items, art, cell) =>
    items
      .flatMap((item) => cellsOf(art[item.icon]).map(({ c, r, lit }) => ({ x: item.x + c * cell, y: item.y + r * cell, lit })))
      .sort((one, other) => one.x - other.x || one.y - other.y);
  const stopPixels = pixelsOf(STOPS, NOVA_ICONS, STOP_CELL);
  const stackPixels = pixelsOf(STACK, PROJECT_ICONS, ICON_CELL);
  const logoOrder = logo.cells
    .map((cell, index) => ({ cell, index }))
    .sort((one, other) => one.cell.c - other.cell.c || one.cell.r - other.cell.r)
    .map(({ index }) => index);

  /** The colour of a pixel of an icon by how lit it is: grey ahead of the craft (0), lit once reached (1). */
  const iconColour = (lit, amount) => (lit ? mix(C.textTertiary, C.lit, amount) : mix(C.lineStrong, C.text, amount));
  /** The pixels of the stops or of the projects, as {@link drawFlight} takes them: in pixels, with their colour. */
  const placedIcons = (p, pixels, cell, amount) =>
    pixels.map(({ x, y, lit }) => ({ x: p.px(x), y: p.px(y), side: p.px(cell), colour: iconColour(lit, amount) }));
  const placedLogo = (placed) =>
    logoOrder.map((index) => {
      const { x, y, side, fill } = placed.cells[index];
      return { x, y, side, colour: fill };
    });

  /** The window: the stars, the Earth, the frame and what its corners say. */
  const drawWindow = (p, t) => {
    const { ctx } = p;
    p.rect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h, C.paper);
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.px(WINDOW.x), p.px(WINDOW.y), p.px(WINDOW.w), p.px(WINDOW.h));
    ctx.clip();
    drawStars(p, stars, { turn: t / T, travel: flown(t) });

    // The Earth rises at the end of a flight and sets at the start of the next; the line of its horizon and the
    // lights of its people come on when the craft docks
    const rising = t >= EARTH_RISE[0];
    const risen = Math.round(EARTH_RISEN * (rising ? glide(span(t, ...EARTH_RISE)) : 1 - glide(span(t, ...EARTH_SET))));
    if (risen > 0) {
      const lit = rising ? smooth(span(t, UNDER_WAY[1], UNDER_WAY[1] + 0.5)) : 1 - smooth(span(t, DEPART, DEPART + OUT));
      const tones = { horizon: mix(C.textTertiary, C.text, lit), land: C.line, sea: C.sunken };
      const top = WINDOW_BOTTOM - risen - EARTH.top;
      for (const { c, r, kind } of earth.cells) {
        if (top + r < WINDOW_BOTTOM) p.rect(WINDOW.x + c, top + r, 1, 1, tones[kind]);
      }
      for (const light of earth.lights) {
        if (top + light.r + light.size > WINDOW_BOTTOM) continue;
        const colour = light.lit ? mix(C.lineStrong, C.lit, lit) : mix(C.lineStrong, C.textSecondary, lit);
        p.rect(WINDOW.x + light.c, top + light.r, light.size, light.size, colour);
      }
    }
    p.scanlines(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h);
    ctx.restore();

    p.steppedFrame(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h, WINDOW_STEPS, WINDOW_STEP, C.raised, C.lineStrong);
    // What the corners of the window say
    const left = 22;
    const right = VIDEO.width - left;
    p.rect(left, 12.5, 2.5, 2.5, C.lit);
    const width = p.text('TUWA · ', left + 6, 15.5, { size: 5, colour: C.textSecondary }) / p.S;
    for (const { word, from, to } of CHAPTERS) {
      const at = t < from ? t + T : t;
      p.text(word, left + 6 + width + 1.2, 15.5, { size: 5, reveal: span(at, from, from + 0.35), alpha: at < to ? 1 - span(at, to - 0.2, to) : 0 });
    }
    p.text('EVM · SOLANA', right, 15.5, { size: 5, colour: C.textSecondary, align: 'right' });
  };

  /**
   * The route between icons of a row, a line of 1px through their middles: it draws in from the left, and is lit behind
   * the craft.
   * @param options `size` (the side of an icon), `spread` (how far outside it its corner marks stand), `locks` (when
   * each is locked on), `from` (when the line starts to draw in) and `gone` (when it goes, as a start and an end).
   */
  const drawRoute = (p, t, items, { size, spread, locks, from, gone }) => {
    const fade = 1 - span(t, ...gone);
    // The line stops short of the corner marks of both icons
    const clear = spread + 2;
    const y = items[0].y + size / 2;
    for (let index = 0; index < items.length - 1; index++) {
      const points = [
        [items[index].x + size + clear, y],
        [items[index + 1].x - clear, y],
      ];
      const drawn = glide(span(t, from + index * 0.08, from + 0.5 + index * 0.08));
      const lit = glide(span(t, locks[index] + 0.12, locks[index + 1] - 0.03));
      p.path(points, C.lineStrong, fade, lit, drawn);
      p.path(points, C.lit, fade, 0, Math.min(lit, drawn));
    }
  };

  /**
   * The pixels in flight from one picture to the next. The picture with more pixels sets how many fly; where the other
   * has fewer, some of its pixels stand for several, so none is missing at either end.
   * @param start When the first of them leaves; the last is in its place 1.2 seconds later.
   * @param salt Tells two flights apart.
   */
  const drawFlight = (p, t, from, to, start, salt) => {
    const count = Math.max(from.length, to.length);
    for (let index = 0; index < count; index++) {
      const a = from[Math.floor((index * from.length) / count)];
      const b = to[Math.floor((index * to.length) / count)];
      // They leave from the left first, and a little out of order
      const wait = (index / count) * 0.2 + noise(index, 0, salt) * 0.26;
      const k = glide(span(t, start + wait, start + wait + 0.74));
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy) || 1;
      // Each pixel bends a little off the straight way, on its own side
      const bend = (Math.sin(Math.PI * k) * (noise(index, 1, salt) - 0.5) * 16 * p.S) / length;
      const side = Math.round(lerp(a.side, b.side, k));
      p.rectPx(lerp(a.x, b.x, k) - dy * bend, lerp(a.y, b.y, k) + dx * bend, side, side, blend(a.colour, b.colour, k));
    }
  };

  /** An icon of a row: grey ahead of the craft, lit once reached, with corner marks that close in on it from `opens` units away. */
  const drawIcon = (p, t, item, art, { size, cell, spread, opens, lock, released }) => {
    const lit = smooth(span(t, lock, lock + 0.3));
    p.art(art, item.x, item.y, cell, (mark) => ({ colour: iconColour(isLit(mark), lit) }));
    const marks = span(t, lock, lock + 0.2) * (1 - span(t, released, released + 0.25));
    if (marks <= 0) return;
    const closing = 1 - arrive(span(t, lock, lock + 0.5));
    p.corners(item.x, item.y, size, size, MARK_ARM, C.lit, marks, spread + opens * closing);
  };

  /** The stops of a payment, each named with a word about it once it is reached; the names stay until the pixels fly on. */
  const drawStops = (p, t) => {
    STOPS.forEach((stop, index) => {
      const released = STOP_LOCKS[index + 1] ?? PAID[0];
      drawIcon(p, t, stop, NOVA_ICONS[stop.icon], { size: STOP, cell: STOP_CELL, spread: 3, opens: 14, lock: STOP_LOCKS[index], released });
      const middle = stop.x + STOP / 2;
      const alpha = 1 - span(t, ...PAID);
      p.text(stop.name, middle, stop.y + STOP + 13, {
        size: 5.5,
        align: 'center',
        colour: mix(C.text, C.textSecondary, index === STOPS.length - 1 ? 0 : span(t, released, released + 0.3)),
        reveal: span(t, STOP_LOCKS[index] + 0.06, STOP_LOCKS[index] + 0.32),
        alpha,
      });
      p.text(stop.note, middle, stop.y + STOP + 21, {
        size: 5,
        weight: 500,
        tracking: 0,
        align: 'center',
        colour: C.textSecondary,
        reveal: span(t, STOP_LOCKS[index] + 0.2, STOP_LOCKS[index] + 0.5),
        alpha,
      });
    });
  };

  /** What a stop does for the seller runs down to its instrument: a dotted line, lit behind the pixels on their way. */
  const drawDrops = (p, t) => {
    const alpha = 1 - span(t, ...PAID);
    if (alpha <= 0) return;
    const dot = 2 / p.S;
    for (const { stop, to, at } of DROPS) {
      if (t < at - 0.15) continue;
      const x = STOPS[stop].x + STOP / 2;
      const top = STOPS[stop].y + STOP + 26;
      const across = Math.abs(to - x);
      const length = DROP_TURN - top + across + PANEL.y - DROP_TURN;
      // A point of the line by how far along it is: down, across, down
      const point = (along) => {
        if (along < DROP_TURN - top) return [x, top + along];
        const left = along - (DROP_TURN - top);
        return left < across ? [x + Math.sign(to - x) * left, DROP_TURN] : [to, DROP_TURN + left - across];
      };
      const drawn = length * glide(span(t, at - 0.15, at + 0.2));
      const passed = length * glide(span(t, at, at + 0.5));
      for (let along = 0; along < drawn; along += DROP_STEP) {
        const [dx, dy] = point(along);
        p.rect(dx - dot / 2, dy, dot, dot, along < passed ? C.lit : C.lineStrong, alpha);
      }
      if (passed <= 0 || passed >= length) continue;
      for (let index = 0; index < DROP_PIXELS; index++) {
        const along = passed - index * 4.5;
        if (along < 0) continue;
        const [dx, dy] = point(along);
        p.rect(dx - 1.25, dy - 1.25, 2.5, 2.5, C.lit, 1 - index * 0.22);
      }
    }
  };

  /** The projects, and under them the one the craft is over: its name, large, and what it is. */
  const drawStack = (p, t) => {
    STACK.forEach((project, index) => {
      const last = index === STACK.length - 1;
      const released = last ? UNNAMED[0] : LOCKS[index + 1];
      drawIcon(p, t, project, PROJECT_ICONS[project.icon], { size: ICON, cell: ICON_CELL, spread: 2, opens: 4, lock: LOCKS[index], released });
      if (t < LOCKS[index] || (!last && t >= LOCKS[index + 1])) return;
      const alpha = last ? 1 - span(t, ...UNNAMED) : 1;
      p.text(project.name, MIDDLE, project.y + ICON + 17, { size: 9, align: 'center', reveal: span(t, LOCKS[index], LOCKS[index] + 0.14), alpha });
      p.text(project.note, MIDDLE, project.y + ICON + 28, {
        size: 6.5,
        weight: 500,
        tracking: -0.02,
        align: 'center',
        colour: C.textSecondary,
        alpha: alpha * span(t, LOCKS[index], LOCKS[index] + 0.12),
      });
    });
  };

  /**
   * The flight line under the window: a ruler with a tick every 5% of the flight and a longer one every 25%, the
   * craft with the tag that reads the flight in percent, the line lit behind it, and the Earth at its end.
   */
  const drawFlightLine = (p, t) => {
    const { S } = p;
    const shipLength = SHIP[0].length;
    const earthSize = EARTH_SMALL.length;
    const earthX = LINE.x2 - earthSize;
    // The top of a picture whose middle row lies on the line
    const topOf = (rows) => (p.px(LINE.y) - Math.floor(rows / 2) * S - Math.floor(S / 2)) / S;

    // The craft is docked before the Earth until it leaves; then it is drawn anew at the start of the line
    const underWay = t >= UNDER_WAY[0] && t < UNDER_WAY[1];
    const share = t < DRAWN_ANEW ? 1 : flown(t);
    const x = Math.round(lerp(LINE.x1, earthX - 2 - shipLength, share));
    const middle = x + SHIP_FLAME_CELLS + (shipLength - SHIP_FLAME_CELLS) / 2;

    // The ruler: grey ahead of the craft, lit behind it, and lit to its end while the craft is docked
    const litTo = underWay ? middle : LINE.x2;
    const litAmount = underWay || t >= UNDER_WAY[1] ? 1 : 1 - smooth(span(t, DEPART, DEPART + OUT));
    p.hline(LINE.x1, LINE.x2, LINE.y, C.lineStrong);
    p.hline(LINE.x1, litTo, LINE.y, C.lit, litAmount);
    for (let tick = 0; tick <= 20; tick++) {
      const at = lerp(LINE.x1, LINE.x2 - 1 / S, tick / 20);
      const colour = at <= litTo ? mix(C.lineStrong, C.lit, litAmount) : C.lineStrong;
      p.vline(at, LINE.y, LINE.y + (tick % 5 === 0 ? 3 : 1.5), colour);
    }

    // The Earth at the end of the line: grey until the craft arrives
    const arrived = t >= UNDER_WAY[1] ? smooth(span(t, UNDER_WAY[1], UNDER_WAY[1] + 0.4)) : 1 - smooth(span(t, DEPART, DEPART + OUT));
    p.rect(earthX, topOf(earthSize), earthSize, earthSize, C.raised);
    p.art(EARTH_SMALL, earthX, topOf(earthSize), 1, (mark) => ({
      colour: mark === 'o' ? mix(C.lineStrong, C.lit, arrived) : mix(C.textSecondary, C.text, arrived),
    }));

    // The craft: its hull in ink, its cockpit and its flames lit; the flames burn only while it flies
    const burning = smooth(span(t, UNDER_WAY[0], UNDER_WAY[0] + 0.5)) * (1 - smooth(span(t, UNDER_WAY[1] - 0.7, UNDER_WAY[1])));
    const shipPaint = (mark) => {
      if (mark === '#') return { colour: C.text };
      if (mark === 'o') return { colour: C.lit };
      return underWay ? { colour: C.lit, alpha: burning * (mark === 'b' ? 0.5 : 1) } : null;
    };
    // Its pixels fly apart at the Earth and fly in again at the start of the line
    const since = t < DRAWN_ANEW ? 0.75 * (1 - span(t, DEPART, DEPART + OUT)) : t < UNDER_WAY[0] ? t - DRAWN_ANEW : 1;
    assemble(p, SHIP, x, topOf(SHIP.length), 1, since, shipPaint, t < DRAWN_ANEW ? 11 : 12);

    // The tag over the craft
    const tag = t < DRAWN_ANEW ? 1 - span(t, DEPART, DEPART + 0.3) : span(t, 1.6, 1.9);
    if (tag > 0) {
      const w = 16;
      const h = 5.5;
      // Over the middle of the craft, and never past an end of the line
      const tagX = Math.round(Math.min(Math.max(middle - w / 2, LINE.x1), LINE.x2 - w));
      const tagY = Math.floor(topOf(SHIP.length)) - 1.5 - h;
      p.rect(tagX, tagY, w, h, C.raised, tag);
      p.frame(tagX, tagY, w, h, C.lit, tag);
      // 100 only once the craft is docked
      const number = String(Math.floor(share * 100 + 1e-6)).padStart(3, '0');
      const width = p.text(number, tagX + 2.25, tagY + 4, { size: 3.5, tracking: 0.04, alpha: tag });
      p.text('%', tagX + 2.25 + width / S + 0.6, tagY + 4, { size: 3.5, weight: 500, tracking: 0, colour: C.textSecondary, alpha: tag });
    }
  };

  const draw = (ctx, scale, time) => {
    const p = createPainter(ctx, scale);
    const t = ((time % T) + T) % T;

    // The wall of the cockpit, with its scanlines
    p.rect(0, 0, VIDEO.width, VIDEO.height, C.raised);
    p.scanlines(0, 0, VIDEO.width, VIDEO.height);
    drawWindow(p, t);

    // The logo, the stops and the projects are the same pixels: whole, or in flight from one to the next
    const pitch = LOGO_PITCH * scale;
    const logoWidth = layoutLogo(logo, 0, 0, pitch).width;
    const placed = layoutLogo(logo, p.px(MIDDLE) - Math.round(logoWidth / 2), p.px(LOGO_TOP), pitch);
    const over = (from, to) => t >= from && t < to;
    if (over(APART[0], PAID[1])) drawRoute(p, t, STOPS, { size: STOP, spread: 3, locks: STOP_LOCKS, from: 1.8, gone: PAID });
    if (over(...APART)) drawFlight(p, t, placedLogo(placed), placedIcons(p, stopPixels, STOP_CELL, 0), APART[0], 3);
    else if (over(APART[1], ONWARD[0])) {
      drawDrops(p, t);
      drawStops(p, t);
    } else if (over(...ONWARD)) {
      drawFlight(p, t, placedIcons(p, stopPixels, STOP_CELL, 1), placedIcons(p, stackPixels, ICON_CELL, 0), ONWARD[0], 5);
    } else if (over(ONWARD[1], TOGETHER[0])) drawStack(p, t);
    else if (over(...TOGETHER)) drawFlight(p, t, placedIcons(p, stackPixels, ICON_CELL, 1), placedLogo(placed), TOGETHER[0], 7);
    else {
      const glow = t >= TOGETHER[1] ? smooth(span(t, TOGETHER[1], TOGETHER[1] + 0.5)) : 1 - smooth(span(t, DEPART, APART[0]));
      drawLogo(ctx, placed, glow, scale * 1.5);
    }

    // The line about TUWA: typed once the logo is whole, gone when the craft leaves
    p.text(TAGLINE, MIDDLE, TAGLINE_Y, {
      size: 6,
      weight: 500,
      tracking: -0.02,
      align: 'center',
      reveal: t >= TYPED[0] ? span(t, ...TYPED) : 1,
      alpha: t >= TYPED[0] ? 1 : 1 - span(t, DEPART, DEPART + 0.3),
    });

    drawFlightLine(p, t);
    drawPanel(p, t, PANEL_TIMES);
  };

  return { draw };
}
