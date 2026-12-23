/**
 * @file A pixel picture that puts itself together, as the icons of the site do.
 */
import { arrive, clamp01, noise } from './motion.js';

/**
 * Draws a picture whose pixels fly in to their places from a few cells away, each after a wait of its own, as the
 * pixels of the site do.
 * @param p The painter.
 * @param rows The picture.
 * @param x Its left.
 * @param y Its top.
 * @param cell The side of one of its pixels.
 * @param since The seconds since it began to assemble: nothing shows at 0, all of it is in place after 0.75.
 * @param paint The look of a mark, as for `painter.art`.
 * @param salt Tells two pictures apart, so their pixels come from different places.
 */
export function assemble(p, rows, x, y, cell, since, paint, salt) {
  if (since <= 0) return;
  const side = p.px(cell);
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '.') continue;
      const look = paint(row[c], c, r);
      const local = (since - noise(c, r, salt) * 0.24) / 0.5;
      if (!look || local <= 0) continue;
      const away = 1 - arrive(local);
      const angle = noise(c, r, salt + 1) * Math.PI * 2;
      const distance = (3 + noise(c, r, salt + 2) * 4) * cell * away;
      p.rectPx(
        p.px(x + c * cell + Math.cos(angle) * distance),
        p.px(y + r * cell + Math.sin(angle) * distance),
        side,
        side,
        look.colour,
        (look.alpha ?? 1) * clamp01(local / 0.4),
      );
    }
  });
}
