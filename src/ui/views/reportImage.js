// The saved report card picture (screens/season.js saveReportCard): where each line of text goes on the 1200×630
// canvas, as a list the screen draws. No DOM, so node's tests check that nothing overlaps: up to four facts and four
// awards on the right, the grade and the season goals met in the left panel, the footer note at the foot.
export const REPORT_IMAGE = { width: 1200, height: 630, panel: { x: 48, y: 210, w: 300, h: 330 } };
const GOLD = '#f2b233',
  WHITE = '#ffffff',
  GREY = '#b9bcc4';

/* Each text as { text, px, y (its baseline), color, weight, left, max (the width it may take; the screen shrinks the
   type to fit) }. `lines` are the season's facts (at most four), `awards` the award lines (at most four). */
export function reportImageOps({
  kicker,
  title,
  sub,
  gradeLabel,
  letter,
  total,
  goals,
  lines,
  awardsHead,
  awards,
  footer,
}) {
  const op = (text, px, y, color, weight = 700, left = 190, max = 960) => ({
    text,
    px,
    y,
    color,
    weight,
    left,
    max,
  });
  const ops = [
    op(kicker, 26, 66, GOLD),
    op(title, 48, 118, WHITE, 800),
    op(sub, 26, 166, GREY),
    // the left panel: the grade, its total and the season goals met
    op(gradeLabel, 24, 254, GOLD, 700, 72, 240),
    op(letter, 150, 400, WHITE, 900, 72, 240),
    op(total, 34, 466, GREY, 700, 72, 240),
  ];
  if (goals) ops.push(op(goals, 22, 510, WHITE, 600, 72, 252));
  // the right column: the facts, then the awards
  lines.slice(0, 4).forEach((l, i) => ops.push(op(l, 26, 246 + i * 36, WHITE, 600, 390, 760)));
  const head = 246 + Math.min(4, lines.length) * 36 + 8;
  if (awards.length) {
    ops.push(op(awardsHead, 22, head, GOLD, 700, 390, 760));
    awards.slice(0, 4).forEach((a, i) => ops.push(op(a, 24, head + 36 + i * 34, WHITE, 600, 390, 760)));
  }
  ops.push(op(footer, 18, 596, '#ffffff99', 500, 48, 1100));
  return ops;
}
