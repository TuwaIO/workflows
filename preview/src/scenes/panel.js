/**
 * @file The three instruments under the flight line of the video. They show three things in a loop: while a payment
 * goes past, what the seller gets of it (the money in their wallet, the invoice paid, the event on their server); while
 * the projects go past, what the packages do in an app (a wallet connected, a sign-in, a transaction followed); and, with
 * the logo, TUWA in three words, which the first frame of the video shows.
 */
import { NOVA_ICONS } from '../lib/art.js';
import { assemble } from '../lib/assemble.js';
import { glide, smooth, span } from '../lib/motion.js';
import { C, mix } from '../lib/paint.js';

/** The panel, in units, and where each instrument starts and how wide it is. */
export const PANEL = { x: 6, y: 140, w: 308, h: 34 };
const INSTRUMENTS = [
  { x: 6, w: 102 },
  { x: 108, w: 104 },
  { x: 212, w: 102 },
];

/**
 * An instrument while it shows something.
 * @typedef {object} Reading
 * @property {string[]} icon Its picture, of 16 × 16 pixels.
 * @property {string} label What it watches.
 * @property {{ at: number, text: string, waits?: boolean }[]} states What it says and from when; `waits` for a state
 * that is not the last word: its lamp is the one warm lamp, and the lit pixels of the icon wait.
 * @property {string} [detail] A line under the state.
 * @property {boolean} [strip] A strip of cells in place of the line: it fills between the first state and the second.
 */

/**
 * What the panel shows at a time.
 * @param times When (`PANEL_TIMES` of `video.js`).
 * @returns The three screens, each with its three readings, `from` (when it comes) and `to` (when it goes); one that
 * comes later than it goes runs over the end of the loop.
 */
const screensOf = ({ duration, depart, out, payment, packages, words }) => [
  {
    from: payment.from,
    to: payment.to,
    readings: [
      { icon: NOVA_ICONS.wallet, label: 'YOUR WALLET', states: [{ at: payment.money, text: '+84.00 USDC' }], detail: 'straight from the buyer' },
      {
        icon: NOVA_ICONS.invoice,
        label: 'INVOICE',
        states: [
          { at: payment.invoice, text: 'OPEN', waits: true },
          { at: payment.paid, text: 'PAID' },
        ],
        detail: 'INV-2026-42',
      },
      { icon: NOVA_ICONS.server, label: 'YOUR SERVER', states: [{ at: payment.event, text: 'invoice.paid' }], detail: 'signed webhook' },
    ],
  },
  {
    from: packages.from,
    to: packages.to,
    readings: [
      { icon: NOVA_ICONS.wallet, label: 'WALLET', states: [{ at: packages.wallet, text: 'CONNECTED' }], detail: '0x7f3a…e21c' },
      { icon: NOVA_ICONS.signIn, label: 'SIGN-IN', states: [{ at: packages.signIn, text: 'SIGNED IN' }], detail: 'SIWX · CAIP-122' },
      {
        icon: NOVA_ICONS.transactions,
        label: 'TRANSACTION',
        states: [
          { at: packages.pending, text: 'PENDING', waits: true },
          { at: packages.confirmed, text: 'CONFIRMED' },
        ],
        strip: true,
      },
    ],
  },
  {
    from: words.from,
    to: duration + depart + out,
    readings: [
      { icon: NOVA_ICONS.check, label: 'PAYMENTS', states: [{ at: words.lights[0], text: 'TO YOUR WALLET' }], detail: 'invoice, check, receipt' },
      { icon: NOVA_ICONS.packages, label: 'PACKAGES', states: [{ at: words.lights[1], text: 'OPEN SOURCE' }], detail: 'Apache-2.0' },
      { icon: NOVA_ICONS.transactions, label: 'TRACKING', states: [{ at: words.lights[2], text: 'TO FINAL STATUS' }], detail: 'history and webhooks' },
    ],
  },
];

/** One instrument: its icon, its lamp, what it watches, its state and a line about it. */
function drawReading(p, t, { x, w }, reading, salt) {
  const { states } = reading;
  const current = states.findLastIndex((state) => t >= state.at);
  const since = current < 0 ? 0 : t - states[0].at;
  const on = smooth(since / 0.3);
  // How far the reading is at its last word: a lone state is that at once
  const settled = states.length === 1 ? 1 : smooth(span(t, states[1].at, states[1].at + 0.3));
  const iconX = x + 8;
  const iconY = PANEL.y + 9;
  const textX = x + 30;

  // The icon: grey while the instrument waits; its pixels fly in when it lights
  p.art(reading.icon, iconX, iconY, 1, () => ({ colour: C.line }));
  if (since > 0) {
    const look = (mark) => ({ colour: mark === 'o' ? mix(C.textTertiary, C.lit, settled) : C.text });
    if (since < 0.8) assemble(p, reading.icon, iconX, iconY, 1, since, look, salt);
    else p.art(reading.icon, iconX, iconY, 1, look);
  }

  // The lamp: an empty square while it waits
  const lampX = x + w - 10;
  const lampY = PANEL.y + 7;
  p.frame(lampX, lampY, 3, 3, C.lineStrong);
  p.rect(lampX, lampY, 3, 3, mix(C.warm, C.lit, settled), on);

  p.text(reading.label, textX, PANEL.y + 10.5, { size: 4.5, colour: mix(C.textTertiary, C.textSecondary, on) });
  if (current < 0) {
    if (reading.strip) drawStrip(p, textX, 0, 0);
    return;
  }

  // The state is typed when it comes; the one before it goes just before
  const state = states[current];
  const next = states[current + 1];
  p.text(state.text, textX, PANEL.y + 20, {
    size: 6,
    tracking: 0.06,
    // What it waited for is said in the accent
    colour: states.length > 1 && !next ? C.lit : C.text,
    reveal: span(t, state.at + 0.05, state.at + 0.35),
    alpha: next ? 1 - span(t, next.at - 0.1, next.at) : 1,
  });
  if (reading.strip) drawStrip(p, textX, glide(span(t, states[0].at + 0.25, states[1].at - 0.05)), settled);
  else
    p.text(reading.detail, textX, PANEL.y + 28, {
      size: 4.75,
      weight: 500,
      tracking: 0,
      colour: C.textSecondary,
      reveal: span(since, 0.25, 0.65),
    });
}

/** The strip of a transaction: its cells fill while it is pending, and take the accent when it is confirmed. */
function drawStrip(p, x, filled, settled) {
  const cells = 20;
  for (let cell = 0; cell < cells; cell++) {
    const full = cell < Math.round(cells * filled);
    p.rect(x + cell * 3, PANEL.y + 24.5, 2, 3, full ? mix(C.text, C.lit, settled) : C.line);
  }
}

/**
 * Draws the panel.
 * @param p The painter.
 * @param t The time, from 0 to the length of the loop.
 * @param times When it shows what (`PANEL_TIMES` of `video.js`).
 */
export function drawPanel(p, t, times) {
  const { S } = p;
  p.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, C.paper);
  for (const [index, screen] of screensOf(times).entries()) {
    // The last screen runs over the end of the loop: at the start of the next one its time goes on
    const at = t < screen.from ? t + times.duration : t;
    if (at < screen.from || at >= screen.to) continue;
    const shown = smooth(span(at, screen.from, screen.from + 0.3)) * (1 - smooth(span(at, screen.to - 0.3, screen.to)));
    screen.readings.forEach((reading, place) => drawReading(p, at, INSTRUMENTS[place], reading, 20 + index * 3 + place));
    p.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, C.paper, 1 - shown);
  }
  p.scanlines(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
  p.frame(PANEL.x, PANEL.y, PANEL.w, PANEL.h, C.lineStrong);
  for (const { x } of INSTRUMENTS.slice(1)) {
    p.vline(x, PANEL.y, PANEL.y + PANEL.h, C.line);
    p.cross(x, PANEL.y, 1.5, C.lineStrong);
    p.cross(x, PANEL.y + PANEL.h - 1 / S, 1.5, C.lineStrong);
  }
  p.corners(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 3, C.lineStrong, 1, 2);
}
