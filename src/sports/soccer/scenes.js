// Soccer's drawings for the panels of Home and the hubs and for three of Prep's cards (./art.js hands them out;
// src/ui/views/sportArt.js draws them). Each stands where the shared drawing shows basketball, so it is built the same
// way as src/ui/drawings/scenes.js: a 400 x 400 SVG that is sliced to fill its box, the words' end dark, the subject in
// the middle band, one colour a section. The loops are the shared drawings' own classes (ka-sc-*), so reduced motion,
// Low graphics, Fewer flashes, Simplified interface and high contrast treat both alike. Markup only, no DOM, no words.
//
// A panel's drawing has gradients with ids named after it (it stands once on a page). A session's has none: the same
// card and day can both show it.
const P = '#7c4dff',
  PD = '#5b2fd6',
  G = '#f5b82e',
  GR = '#2fd08a',
  WHITE = '#f4f4f8',
  DARK = '#15161c';
const SKIN = ['#f1c9a5', '#c98b5e', '#8d5a3b', '#e0ac7e', '#6b4226'];
const f = n => +n.toFixed(1);
const at = (r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${f(r * Math.cos(a))} ${f(r * Math.sin(a))}`;
};

/* ---- The pieces ---- */

const FIFTHS = [0, 72, 144, 216, 288];
/* A soccer ball: a pentagon in the middle, a seam from each of its corners, and a dark panel at the rim on each. */
export const ball = (x, y, r) =>
  `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${WHITE}"/><path d="M${FIFTHS.map(d => at(r * 0.38, d)).join('L')}Z" fill="${DARK}"/>${FIFTHS.map(
    d =>
      `<path d="M${at(r * 0.38, d)}L${at(r * 0.7, d)}M${at(r * 0.7, d)}L${at(r * 0.97, d - 24)}M${at(r * 0.7, d)}L${at(r * 0.97, d + 24)}" stroke="${DARK}" stroke-width="${f(Math.max(0.9, r / 14))}" fill="none"/><path d="M${at(r * 0.7, d)}L${at(r * 0.98, d - 22)}A${r} ${r} 0 0 1 ${at(r * 0.98, d + 22)}Z" fill="${DARK}"/>`,
  ).join(
    '',
  )}<path d="M${at(r * 0.82, -62)}A${f(r * 0.82)} ${f(r * 0.82)} 0 0 1 ${at(r * 0.82, -18)}" fill="none" stroke="#fff" stroke-width="${f(r / 7)}" stroke-linecap="round" opacity=".8"/><circle r="${r}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="${f(Math.max(0.8, r / 14))}"/></g>`;

const text = (x, y, size, fill, words) =>
  `<text class="ka-sc-n" x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle">${words}</text>`;
const sparkle = (x, y, s, colour = '#fff', delay = 0) =>
  `<g transform="translate(${x} ${y})"><path class="ka-sc-tw" style="animation-delay:${-delay}s" d="M0 ${-s}L${f(s * 0.22)} ${f(-s * 0.22)}L${s} 0L${f(s * 0.22)} ${f(s * 0.22)}L0 ${s}L${f(-s * 0.22)} ${f(s * 0.22)}L${-s} 0L${f(-s * 0.22)} ${f(-s * 0.22)}Z" fill="${colour}"/></g>`;
/* A short-sleeved shirt, its collar at the origin, 114 tall. */
const shirt = (fill, trim, number, size = 38) =>
  `<path d="M-17 0L-34 5L-60 36L-42 52L-33 42V114H33V42L42 52L60 36L34 5L17 0Q0 15 -17 0Z" fill="${fill}"/><path d="M-20 14Q-10 62 -12 114M20 14Q10 62 12 114" stroke="#000" stroke-opacity=".12" stroke-width="9" fill="none"/><path d="M-17 0Q0 15 17 0M-57 33L-39 49M57 33L39 49" fill="none" stroke="${trim}" stroke-width="5" stroke-linecap="round"/><path d="M-33 111H33" stroke="${trim}" stroke-width="5"/>${text(0, 80, size, trim, number)}`;
const HANGER =
  '<path d="M0 -3V-13Q0 -21 8 -20M-36 13L0 -3L36 13" fill="none" stroke="#c9ccd6" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
/* A boot from the side, toe to the right: a low collar, laces, a stripe, and the studs under it (100 x 56). */
const boot = (body, stripe) =>
  `<path d="M12 46H24L22 55H14ZM32 46H43L41 55H34ZM66 46H77L75 55H68ZM83 46H93L90 54H85Z" fill="#c9ccd6"/><path d="M3 40Q2 47 9 47H92Q101 46 98 39Z" fill="${DARK}" stroke="#c9ccd6" stroke-opacity=".5"/><path d="M4 12Q4 4 13 5L31 8Q41 21 59 24Q92 27 98 41H4Z" fill="${body}"/><path d="M26 40Q36 22 47 20M38 40Q48 28 57 24" fill="none" stroke="${stripe}" stroke-width="5"/><path d="M34 11L43 17M40 17L50 21M47 21L58 23" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M5 12Q8 17 17 15T31 9" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="3"/>`;
/* A goalkeeper's glove, the back of the hand, fingers up (60 x 84). */
const glove = (body, trim) =>
  `<path d="M10 36V12a5.5 5.5 0 0 1 11 0V5a5.5 5.5 0 0 1 11 0v3a5.5 5.5 0 0 1 11 0v7a5 5 0 0 1 10 0V52Q53 64 46 66H17Q10 63 8 54L-3 40a5.5 5.5 0 0 1 9 -7Z" fill="${body}"/><path d="M21 14V34M32 8V34M43 14V34" stroke="#000" stroke-opacity=".28" stroke-width="2.4"/><path d="M16 40H47V54H18Z" fill="${trim}"/><rect x="13" y="66" width="36" height="17" rx="4" fill="${trim}"/><path d="M13 74H49" stroke="#000" stroke-opacity=".25" stroke-width="2.4"/>`;
/* A goal seen from the front: the net in the colour, the frame over it. */
const goal = (x, y, w, h, net) => {
  const across = Array.from({ length: 5 }, (_, i) => `M0 ${f((h * (i + 1)) / 6)}H${w}`).join(''),
    down = Array.from({ length: 9 }, (_, i) => `M${f((w * (i + 1)) / 10)} 0V${h}`).join('');
  return `<g transform="translate(${x} ${y})" fill="none"><path d="${across}${down}" stroke="${net}" stroke-opacity=".5" stroke-width="1.6"/><path d="M0 ${h}V0H${w}V${h}" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
};
/* A small player, his feet at the origin, facing us: shirt, shorts, socks; `arms` are paths from the shoulders. */
const player = (x, y, scale, skin, top, { hair = '#1a1410', arms, cls = '', style = '' } = {}) =>
  `<g transform="translate(${x} ${y}) scale(${scale})"><g class="${cls}" style="${style}"><path d="M-7 -40V-22M7 -40V-22" stroke="${skin}" stroke-width="9"/><path d="M-7 -22V-4M7 -22V-4" stroke="${WHITE}" stroke-width="9.5"/><path d="M-13 -2H-3M3 -2H13" stroke="${DARK}" stroke-width="7" stroke-linecap="round"/><path d="M-15 -58H15L17 -36H2L0 -44L-2 -36H-17Z" fill="${WHITE}"/><g stroke="${skin}" stroke-width="7" stroke-linecap="round" fill="none">${(arms ?? ['M-16 -86L-22 -56', 'M16 -86L22 -56']).map(d => `<path d="${d}"/>`).join('')}</g><path d="M-12 -94H12L22 -84L18 -74L14 -78V-54H-14V-78L-18 -74L-22 -84Z" fill="${top}"/><rect x="-3.5" y="-99" width="7" height="7" fill="${skin}"/><circle cy="-108" r="11" fill="${skin}"/><path d="M-11 -108A11 11 0 0 1 11 -108Q0 -118 -11 -108Z" fill="${hair}"/></g></g>`;

/* The frame a panel's drawing stands in, as the shared ones': the dark ground, the slanted bands, the dots, the glow
   in the section's colour. `body(id, url)` gives [defs, markup]. */
function scene(key, colour, body, { gy = 190 } = {}) {
  const id = n => `sa-${key}-${n}`,
    url = n => `url(#${id(n)})`,
    [defs, markup] = body(id, url);
  return `<svg class="ka" focusable="false" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id('bg')}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#0e0f13"/><stop offset="1" stop-color="#1d1e27"/></linearGradient><radialGradient id="${id('gl')}" gradientUnits="userSpaceOnUse" cx="200" cy="${gy}" r="240"><stop offset="0" stop-color="${colour}" stop-opacity=".6"/><stop offset=".5" stop-color="${colour}" stop-opacity=".18"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient><pattern id="${id('dt')}" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.3" fill="${colour}"/></pattern>${defs}</defs><rect width="400" height="400" fill="${url('bg')}"/><polygon points="-40,420 90,-20 170,-20 40,420" fill="${colour}" opacity=".14"/><polygon points="300,420 420,-20 465,-20 350,420" fill="${colour}" opacity=".11"/><path d="M118 -10L-14 410M138 -10L6 410M392 -10L262 410" stroke="${colour}" stroke-opacity=".3" stroke-width="2"/><rect width="400" height="400" fill="${url('dt')}" opacity=".14"/><rect width="400" height="400" fill="${url('gl')}"/>${markup}</svg>`;
}
const glow = (id, colour) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity=".7"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`;
const across = (id, from, to) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;

/* ---- Home's panels ---- */

/* This week: the coach's clipboard with the attacking half on it (the area, the goal, the arc), a move drawn into the
   box, the ball at its end, and the week's page over the corner. */
const week = scene('week', P, (id, url) => [
  `${across(id('fr'), '#5a49b4', '#2a2060')}<mask id="${id('m')}"><path class="ka-sc-draw" pathLength="100" d="M158 268C130 224 146 196 184 188S226 176 214 152" fill="none" stroke="#fff" stroke-width="12"/></mask>`,
  `<g fill="none" stroke="${P}" stroke-opacity=".3" stroke-width="2"><circle cx="38" cy="318" r="70"/><circle cx="372" cy="84" r="58"/><path d="M0 214H70M330 232H400"/></g><g transform="translate(200 204) scale(.86) translate(-200 -204)"><g transform="rotate(-5 200 204)"><rect x="114" y="104" width="188" height="216" rx="16" fill="#000" opacity=".4"/><rect x="106" y="94" width="188" height="216" rx="16" fill="${url('fr')}" stroke="${P}" stroke-width="2.5"/><rect x="118" y="118" width="164" height="180" rx="6" fill="#eafaf1"/>
<g fill="none" stroke="#1f8f5f" stroke-width="2.4"><path d="M128 126H272V292H128Z"/><path d="M156 126V188H244V126M180 126V148H220V126"/><path d="M180 188A24 24 0 0 0 220 188"/><path d="M164 292A38 38 0 0 1 236 292"/></g><rect x="184" y="119" width="32" height="8" fill="none" stroke="#1f8f5f" stroke-width="3"/>
<g fill="#fff" stroke="${PD}" stroke-width="3.4"><circle cx="158" cy="268" r="7.5"/><circle cx="246" cy="224" r="7.5"/><circle cx="142" cy="196" r="7.5"/><circle cx="206" cy="246" r="7.5"/></g><g stroke="#2a2060" stroke-width="3.4" stroke-linecap="round"><path d="M172 212l12 12m0-12l-12 12M226 194l12 12m0-12l-12 12M190 160l12 12m0-12l-12 12"/></g>
<path d="M158 268C130 224 146 196 184 188S226 176 214 152" fill="none" stroke="${P}" stroke-width="3.6" stroke-dasharray="7 5" stroke-linecap="round" mask="${url('m')}"/><path d="M246 214L236 176" fill="none" stroke="${PD}" stroke-width="3" stroke-linecap="round"/><path d="M231 184L235.5 173L243.5 181Z" fill="${PD}"/>${ball(213, 142, 11)}
<rect x="168" y="84" width="64" height="26" rx="6" fill="${G}"/><rect x="180" y="91" width="40" height="8" rx="3" fill="#7a5200"/></g>
<g transform="translate(246 82) rotate(9)"><g class="ka-sc-sway" style="animation-duration:5s"><path d="M3 5H57V62L50 66L43 62L36 66L30 62L23 66L16 62L9 66L3 62Z" fill="#000" opacity=".3"/><path d="M0 0H54V58L47 62L40 58L33 62L27 58L20 62L13 58L6 62L0 58Z" fill="#fff"/><rect width="54" height="19" fill="${P}"/><circle cx="14" cy="2" r="3.5" fill="${G}"/><circle cx="40" cy="2" r="3.5" fill="${G}"/>${text(27, 51, 32, '#2a2060', '14')}</g></g></g>${sparkle(82, 150, 7, '#fff', 0.5)}${sparkle(330, 244, 9, G, 1.6)}${sparkle(310, 130, 5, '#fff', 2)}`,
]);

/* Team: five of them in line under one light, their shirts on, the ball held up at the end of an arm. */
const team = scene(
  'team',
  G,
  (id, url) => {
    const one = (x, y, scale, skin, hair, number, delay, held = false) => {
      const sleeve = side =>
        `<path d="M${side * 26} 26L${side * 46} 44L${side * 38} 66L${side * 26} 58Z" fill="${url('sh')}"/><path d="M${side * 47} 46L${side * 39} 65" stroke="${G}" stroke-width="4" stroke-linecap="round"/>`;
      return `<g transform="translate(${x} ${y}) scale(${scale})"><g class="ka-sc-br" style="animation-delay:${-delay}s"><path d="M-41 54L-44 116" stroke="${skin}" stroke-width="15" stroke-linecap="round"/>${
        held
          ? `<path d="M32 34L36 -34" stroke="${skin}" stroke-width="15" stroke-linecap="round"/><circle cx="36" cy="-36" r="9" fill="${skin}"/><path d="M22 24H42L40 8H26Z" fill="${url('sh')}"/>${ball(37, -62, 22)}${sleeve(-1)}`
          : `<path d="M41 54L44 116" stroke="${skin}" stroke-width="15" stroke-linecap="round"/>${sleeve(-1)}${sleeve(1)}`
      }<path d="M-28 22Q0 30 28 22Q34 60 32 270H-32Q-34 60 -28 22Z" fill="${url('sh')}"/><path d="M-13 21Q0 37 13 21" fill="none" stroke="${G}" stroke-width="5" stroke-linecap="round"/><rect x="-7" y="10" width="14" height="15" fill="${skin}"/><circle r="17" fill="${skin}"/><path d="M-17 -2A17 17 0 0 1 17 -2Q0 -13 -17 -2Z" fill="${hair}"/>${text(0, 94, 36, G, number)}</g></g>`;
    };
    return [
      `<linearGradient id="${id('sh')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${P}"/><stop offset="1" stop-color="#4a22b8"/></linearGradient><linearGradient id="${id('sl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c8" stop-opacity=".3"/><stop offset="1" stop-color="#fff2c8" stop-opacity=".03"/></linearGradient><linearGradient id="${id('fd')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0f13" stop-opacity="0"/><stop offset=".6" stop-color="#0e0f13" stop-opacity=".96"/></linearGradient>${glow(id('fg'), G)}`,
      `<polygon class="ka-sc-pulse" points="166,-10 234,-10 396,410 4,410" fill="${url('sl')}"/>${one(112, 150, 0.56, SKIN[0], '#2a1d12', 3, 1)}${one(288, 150, 0.56, SKIN[4], '#0d0907', 6, 2)}${one(146, 172, 0.72, SKIN[1], '#1a1410', 10, 0.5)}${one(252, 172, 0.72, SKIN[3], '#3a2414', 7, 1.6, true)}${one(200, 192, 0.9, SKIN[2], '#0d0907', 9, 0)}<rect y="290" width="400" height="110" fill="${url('fd')}"/><ellipse cx="200" cy="352" rx="190" ry="30" fill="${url('fg')}"/>${sparkle(60, 150, 8, '#ffe08a', 0.3)}${sparkle(346, 112, 6, '#fff', 1.4)}${sparkle(330, 250, 9, '#ffe08a', 2.2)}${sparkle(46, 270, 5, '#fff', 0.9)}`,
    ];
  },
  { gy: 210 },
);

/* Shop: a rail with a shirt and a pair of gloves, a rack of balls, a boot, and the tokens that pay for them. */
const shop = scene('shop', GR, (id, url) => [
  glow(id('cg'), '#ffe08a'),
  `<path d="M40 100H360" stroke="${GR}" stroke-opacity=".28" stroke-width="10" stroke-linecap="round"/><path d="M40 100H360" stroke="#8dffc9" stroke-width="3" stroke-linecap="round"/><path d="M40 306H360" fill="none" stroke="${GR}" stroke-opacity=".4" stroke-width="3"/><g transform="translate(152 122) scale(.78)"><g class="ka-sc-sway" style="animation-duration:3.6s">${HANGER}${shirt(PD, G, 9)}</g></g><g transform="translate(224 104) scale(.72)"><g class="ka-sc-sway" style="animation-duration:4.4s;animation-delay:-1s"><path d="M30 -4V8" stroke="#c9ccd6" stroke-width="3"/><g transform="translate(60 92) rotate(180)">${glove(G, WHITE)}</g></g></g>
<g><rect x="96" y="232" width="110" height="74" rx="5" fill="#0b2018" stroke="#8dffc9" stroke-width="3"/><path d="M96 269H206" stroke="${GR}" stroke-width="3"/>${[118, 151, 184].map(x => ball(x, 252, 14) + ball(x, 288, 14)).join('')}</g><g transform="translate(218 250)">${boot(WHITE, P)}</g><g transform="translate(296 148)">${[
    [0, 0, 0],
    [26, 38, 1.1],
    [-10, 72, 2.1],
  ]
    .map(
      ([x, y, d]) =>
        `<g transform="translate(${x} ${y})"><circle class="ka-sc-pulse" r="22" fill="${url('cg')}" opacity=".6"/><g class="ka-sc-flt" style="animation-delay:${-d}s"><circle r="13" fill="#b97d0a"/><circle r="11" fill="${G}"/><circle r="7.5" fill="none" stroke="#b97d0a" stroke-width="1.6"/><path d="M-7 -5Q-3 -9 2 -9" stroke="#fff" stroke-opacity=".7" fill="none" stroke-width="2"/></g></g>`,
    )
    .join('')}</g>${sparkle(70, 190, 7, '#8dffc9', 0.4)}${sparkle(96, 130, 5, '#fff', 2.1)}`,
]);

/* ---- The hubs' panels ---- */

/* The Locker room: a row of lockers, one open: a shirt on its hanger, a ball on the shelf, boots at the foot, a bag. */
const locker = scene(
  'locker',
  G,
  (id, url) => {
    const shut = (x, number, purple) =>
      `<g transform="translate(${x} 0)"><rect y="106" width="56" height="196" rx="4" fill="${url(purple ? 'd2' : 'd1')}" stroke="${purple ? '#8f78e8' : '#a37c22'}" stroke-width="2.4"/><path d="M12 122H44M12 131H44M12 140H44" stroke="#000" stroke-opacity=".45" stroke-width="3.4"/><rect x="15" y="168" width="26" height="17" rx="2" fill="${G}"/>${text(28, 182, 16, '#3a2800', number)}<rect x="44" y="216" width="5" height="22" rx="2.5" fill="#e8d6a0"/></g>`;
    return [
      `${across(id('d1'), '#6b5316', '#34290d')}${across(id('d2'), '#4a34a0', '#241a52')}${across(id('d3'), '#9a7bff', PD)}<radialGradient id="${id('in')}" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#9b7bff"/><stop offset=".6" stop-color="#3b2a86"/><stop offset="1" stop-color="#1c1342"/></radialGradient>`,
      `<rect x="18" y="98" width="364" height="212" rx="6" fill="#141109"/>${shut(24, 3)}${shut(82, 5, true)}${shut(266, 8)}${shut(324, 1, true)}
<rect x="152" y="106" width="106" height="196" rx="4" fill="${url('in')}" stroke="${G}" stroke-width="3"/><path d="M152 150H258" stroke="${G}" stroke-width="3"/>${ball(180, 132, 15)}<path d="M212 147V122M223 147V126" stroke="${WHITE}" stroke-width="8" stroke-linecap="round"/><g transform="translate(205 166) scale(.72)"><g class="ka-sc-sway" style="animation-duration:4.6s">${HANGER}${shirt(P, G, 9)}</g></g><g transform="translate(170 266) scale(.62)">${boot(WHITE, G)}</g>
<path d="M152 104L118 84V314L152 302Z" fill="${url('d3')}" stroke="#c9b8ff" stroke-width="2.4"/><path d="M127 116V176L144 180V124Z" fill="#cfd6ff" opacity=".5"/><path d="M127 200L144 200M127 210L144 210" stroke="#1c1342" stroke-opacity=".6" stroke-width="3"/>
<path d="M14 324H386" stroke="${G}" stroke-width="7" stroke-linecap="round"/><path d="M60 326V352M340 326V352" stroke="#7a5a14" stroke-width="7"/><path d="M276 322V296Q276 286 288 286H350Q362 286 362 296V322Z" fill="${PD}"/><path d="M302 286Q302 270 319 270T336 286" fill="none" stroke="#c9b8ff" stroke-width="4"/><path d="M276 303H362" stroke="${G}" stroke-width="4"/>${sparkle(92, 78, 7, '#ffe08a', 0.4)}${sparkle(292, 82, 6, '#fff', 1.4)}`,
    ];
  },
  { gy: 210 },
);

/* Gear: what a player wears, laid out: boots, the goalkeeper's gloves, the captain's armband, and a ball. */
const gearPanel = scene('gear', GR, (id, url) => [
  across(id('bn'), '#17493a', '#0a1914'),
  `<path d="M58 120H356L332 320H34Z" fill="${url('bn')}" stroke="${GR}" stroke-opacity=".6" stroke-width="2.5"/><path d="M50 188H348M42 254H340" stroke="${GR}" stroke-opacity=".18" stroke-width="2"/><ellipse cx="190" cy="302" rx="120" ry="9" fill="#000" opacity=".35"/><g class="ka-sc-flt" style="animation-duration:4.2s"><g transform="translate(104 118) rotate(-10)">${glove(G, PD)}</g></g><g class="ka-sc-flt" style="animation-duration:4.2s;animation-delay:-.5s"><g transform="translate(236 107) rotate(12) scale(-1 1)">${glove(G, PD)}</g></g>${ball(282, 168, 34)}<g class="ka-sc-flt" style="animation-delay:-1.2s;animation-duration:4.4s"><g transform="translate(92 204) rotate(-6) scale(1.25)">${boot(P, G)}</g></g><g class="ka-sc-flt" style="animation-delay:-1.9s;animation-duration:4s"><g transform="translate(160 232) scale(1.45)">${boot(WHITE, GR)}</g></g><path d="M226 214Q260 202 294 214V240Q260 228 226 240Z" fill="${PD}"/><path d="M226 218Q260 206 294 218M226 236Q260 224 294 236" fill="none" stroke="${G}" stroke-width="3"/>${text(260, 230, 20, G, 'C')}${sparkle(76, 150, 7, '#8dffc9', 0.5)}${sparkle(336, 104, 7, '#fff', 1.3)}`,
]);

/* The Skill tree: three lanes of badges rising from the touchline, each joined to the one before it; the learned ones
   are lit and ticked, the rest wait in the dark. A ball lies at the foot of the tree. */
const LANES = [
  { x: 108, colour: '#ff9f1c', lit: 2 },
  { x: 200, colour: '#ff4d5e', lit: 1 },
  { x: 292, colour: '#3d8bff', lit: 1 },
];
const TIER_Y = [286, 204, 122];
const skillBadge = (x, y, colour, lit) =>
  `<g transform="translate(${x} ${y})" opacity="${lit ? 1 : 0.5}"><path d="M-20 -26H20L34 -13V15L19 32H-19L-34 15V-13Z" fill="#160a3a" stroke="${lit ? colour : '#5a5d6b'}" stroke-width="5" stroke-linejoin="round"/>${lit ? `<path d="M-12 2l9 9L14 -9" fill="none" stroke="${G}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="M-9 4H9V18H-9ZM-5 4V-3a5 5 0 0 1 10 0V4" fill="none" stroke="#8f939d" stroke-width="4" stroke-linejoin="round"/>`}</g>`;
const skillsPanel = scene('skills', GR, () => [
  '',
  `<path d="M40 330H360" stroke="${WHITE}" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>${LANES.map(
    ({ x, colour, lit }) =>
      TIER_Y.map(
        (y, i) =>
          `<path d="M${x} ${i ? TIER_Y[i - 1] - 26 : 330}V${y + 32}" stroke="${i < lit ? colour : '#5a5d6b'}" stroke-width="5" stroke-linecap="round"${i < lit ? '' : ' stroke-dasharray="3 9"'}/>`,
      ).join('') + TIER_Y.map((y, i) => skillBadge(x, y, colour, i < lit)).join(''),
  ).join('')}${ball(338, 306, 24)}${sparkle(150, 96, 7, '#8dffc9', 0.4)}${sparkle(250, 150, 6, '#fff', 1.2)}`,
]);

/* ---- Prep's cards ---- */

/* A session's ground, as the shared ones': the dark card, two slanted bands and a soft light in its colour (rings, not
   a gradient, which would need an id). Its card shows the middle of it, about 170 across. */
const card = (colour, body) =>
  `<svg class="ka" focusable="false" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="400" fill="#14151c"/><path d="M-20 338L420 196V236L-20 378ZM-20 96L420 -44V-22L-20 118Z" fill="${colour}" opacity=".14"/>${[180, 140, 100, 62].map(r => `<circle cx="200" cy="196" r="${r}" fill="${colour}" opacity=".08"/>`).join('')}${body}</svg>`;

/* Study hall: an open book under a lamp, a pencil and a mortarboard. */
const study = card(
  '#9b7bff',
  `<path d="M0 286H400V400H0Z" fill="#1c1733"/><path d="M0 286H400" stroke="#9b7bff" stroke-width="2.5" opacity=".8"/><path d="M150 156L214 150L322 286H92Z" fill="#fff0c4" opacity=".16"/><path d="M104 284L118 204L164 144" fill="none" stroke="#5a4ba8" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M142 134L194 120L216 154L162 168Z" fill="#4a3c9a" stroke="#c9b8ff" stroke-width="2.5"/><ellipse cx="190" cy="162" rx="25" ry="5" fill="#fff6d6" transform="rotate(-14 190 162)"/><path d="M82 206Q146 184 200 210Q254 184 318 206V290Q254 270 200 294Q146 270 82 290Z" fill="#3e2a94"/><path d="M92 198Q146 182 200 202V280Q146 260 92 276ZM308 198Q254 182 200 202V280Q254 260 308 276Z" fill="#f4efe2"/><path d="M200 202V280" stroke="#cfc6ae" stroke-width="4"/><g fill="none" stroke="#b6acd8" stroke-width="4" stroke-linecap="round"><path d="M106 214Q146 202 188 218M106 230Q146 218 188 234M106 246Q132 238 160 244"/><path d="M212 218Q254 202 294 214M212 234Q254 218 294 230"/></g><path d="M106 214Q146 202 164 208" stroke="${G}" stroke-width="7" opacity=".6" fill="none" stroke-linecap="round"/><g transform="translate(226 266) rotate(-20)"><rect x="-10" y="-5" width="12" height="10" rx="2" fill="#ff5fa2"/><rect x="2" y="-5" width="66" height="10" fill="${G}"/><path d="M68 -5L84 0L68 5Z" fill="#e8c9a0"/></g><g class="ka-sc-flt"><path d="M262 118L304 134L262 150L220 134Z" fill="#c9b8ff"/><path d="M242 143V158Q262 170 282 158V143L262 150Z" fill="#7c4dff"/><path d="M300 136V160" stroke="${G}" stroke-width="3.5" stroke-linecap="round"/><circle cx="300" cy="164" r="4.5" fill="${G}"/></g>`,
);

/* The community clinic: two small players at a small goal, one of ours showing them, cones on the grass. */
const clinic = card(
  '#7bd94a',
  `<path d="M-6 116Q200 168 406 116" fill="none" stroke="#7bd94a" stroke-width="2" opacity=".7"/><path d="M78 132L102 136L88 160ZM140 143L164 146L152 169ZM236 146L260 144L250 168ZM298 138L322 134L314 158Z" fill="${G}"/><path d="M108 137L132 141L120 164ZM268 143L292 139L282 163Z" fill="${P}"/><path d="M0 250H400V400H0Z" fill="#1f3a16"/><path d="M0 250H400" stroke="#7bd94a" stroke-width="2.5" opacity=".8"/>${goal(214, 184, 104, 68, '#d6ffb8')}${player(128, 288, 1.05, SKIN[2], PD, { hair: '#0d0907', arms: ['M-16 -86L-34 -70L-22 -54', 'M16 -86L42 -84L62 -92'], cls: 'ka-sc-br' })}${player(206, 292, 0.62, SKIN[3], '#7bd94a', { hair: '#3a2a1a', arms: ['M-16 -86L-30 -104', 'M16 -86L30 -104'], cls: 'ka-sc-bob', style: 'animation-duration:1.8s' })}${player(262, 294, 0.6, SKIN[1], G, { cls: 'ka-sc-bob', style: 'animation-duration:1.8s;animation-delay:-.8s' })}<g class="ka-sc-flt" style="animation-duration:1.6s">${ball(234, 284, 11)}</g>${[
    [94, 304],
    [302, 302],
  ]
    .map(
      ([x, y]) =>
        `<path d="M${x - 14} ${y}H${x + 14}L${x + 4} ${y - 26}H${x - 4}Z" fill="#ff7a2f"/><path d="M${x - 9.5} ${y - 11}H${x + 9.5}L${x + 7} ${y - 18}H${x - 7}Z" fill="#fff"/>`,
    )
    .join('')}`,
);

/* Opponent film: a projector's beam on a screen that shows their half of the pitch, their men and the ball. */
const film = card(
  '#ff4d5e',
  `<path d="M150 214L198 116V268Z" fill="#fff" opacity=".22"/><rect x="194" y="112" width="140" height="106" rx="6" fill="#3a1119" stroke="#ff8a95" stroke-width="4"/><g fill="none" stroke="#ff8a95" stroke-width="2.6"><path d="M204 122H324V208H204ZM264 122V208"/><circle cx="264" cy="165" r="15"/><path d="M204 143H224V187H204M324 143H304V187H324"/></g><g stroke="${G}" stroke-width="4" stroke-linecap="round"><path d="M282 134l9 9m0-9l-9 9M294 160l9 9m0-9l-9 9M282 186l9 9m0-9l-9 9M238 150l9 9m0-9l-9 9"/></g><path d="M243 170Q252 190 274 190" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 5" stroke-linecap="round"/><path d="M118 238L104 304M146 238L160 304" stroke="#3a3d4e" stroke-width="6" stroke-linecap="round"/><rect x="94" y="200" width="66" height="38" rx="6" fill="#2a2c38" stroke="#ff4d5e" stroke-width="3"/><rect x="156" y="210" width="14" height="16" rx="3" fill="#15161d" stroke="#ff4d5e" stroke-width="2.5"/>${[
    112, 146,
  ]
    .map(
      x =>
        `<g class="ka-sc-spin" style="animation-duration:6s"><circle cx="${x}" cy="184" r="18" fill="#15161d" stroke="#ff4d5e" stroke-width="3"/><path d="M${x} 169V199M${x - 13} 176.500L${x + 13} 191.500M${x + 13} 176.500L${x - 13} 191.5" stroke="#ff4d5e" stroke-width="3"/></g>`,
    )
    .join('')}<path d="M0 304H400V400H0Z" fill="#0b0b10" opacity=".85"/>`,
);

/* The Shop's own pieces, each in a 100 x 100 box, by the shared piece it stands for (src/gear.js). */
export const gear = {
  courtshoes: `<g transform="translate(8 24) scale(.84)">${boot(P, G)}</g>`,
  speedshoes: `<g transform="translate(8 24) scale(.84)">${boot(WHITE, GR)}</g>`,
  shootingsleeve: `<g transform="translate(24 10) scale(.94)">${glove(P, G)}</g>`,
};
export const sections = { week, team, shop };
export const pages = { locker, gear: gearPanel, skills: skillsPanel };
export const sessions = { study, fundraise: clinic, film };

/** The Journal before the first match (css/theme.css .empty-art gives it its size): the team's bench with the scorebook
    open on it, a pencil and a ball. */
export const emptyJournal = `<span class="empty-art journal-art" aria-hidden="true"><svg viewBox="0 0 400 300" focusable="false"><ellipse cx="200" cy="262" rx="150" ry="14" fill="#000" opacity=".3"/><path d="M92 182V258M308 182V258" stroke="#4a4d5c" stroke-width="14" stroke-linecap="round"/><path d="M52 164H348V184H52Z" fill="#d9a45c"/><path d="M52 164H348V170H52Z" fill="#f0c98c"/><g transform="translate(222 158)"><path d="M0 0Q-34 -20 -78 -6V-58Q-34 -72 0 -52Q34 -72 78 -58V-6Q34 -20 0 0Z" fill="#f4efe2"/><path d="M0 0V-52" stroke="#cfc6ae" stroke-width="3"/><path d="M-66 -44Q-36 -54 -12 -40M-66 -30Q-36 -40 -12 -26M-66 -16Q-40 -24 -24 -18" fill="none" stroke="#b6acd8" stroke-width="4" stroke-linecap="round"/><path d="M18 -24Q34 -44 56 -34" fill="none" stroke="${P}" stroke-width="3.5" stroke-dasharray="5 6" stroke-linecap="round"/><circle cx="18" cy="-22" r="5" fill="none" stroke="${PD}" stroke-width="3"/><path d="M54 -24l8 8m0-8l-8 8M40 -52l8 8m0-8l-8 8" stroke="#c23b4a" stroke-width="3" stroke-linecap="round"/></g><g transform="translate(304 156) rotate(-24)"><path d="M-22 -4H22V4H-22Z" fill="${G}"/><path d="M22 -4L34 0L22 4Z" fill="#e8c9a0"/></g>${ball(100, 134, 30)}</svg></span>`;

/* ---- The ground behind the title, Home as it arrives and Overview ---- */

/* The pitch as a camera high in the near stand sees it, in the scene's 1600 x 900 (shell.js stage() lays it in the
   other sports' plain field; css/sport.css .fs-* colours every piece from the theme's tokens). World units are the
   laws' metres: x along the near touchline, y away from it, z up. */
const PITCH = { long: 105, wide: 68 },
  EYE = { x: 52.5, y: -62, z: 40 },
  TILT = 0.47, // radians the camera looks down
  LENS = 1420,
  AXIS = 560; // how far down the scene the camera's middle is: the stand over it, the near touchline by the foot
function seen(x, y, z = 0) {
  const dy = y - EYE.y,
    dz = z - EYE.z,
    depth = dy * Math.cos(TILT) - dz * Math.sin(TILT),
    up = dy * Math.sin(TILT) + dz * Math.cos(TILT);
  return `${f(800 + (LENS * (x - EYE.x)) / depth)} ${f(AXIS - (LENS * up) / depth)}`;
}
const poly = points => `M${points.map(p => seen(...p)).join('L')}`;
const box = (x0, y0, x1, y1) =>
  `${poly([
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ])}Z`;
/* A circle's points between two angles, in degrees. */
const arc = (cx, cy, r, from = 0, to = 360) =>
  Array.from({ length: 33 }, (_, i) => {
    const a = ((from + ((to - from) * i) / 32) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
const markings = () => {
  const { long, wide } = PITCH,
    mid = wide / 2,
    half = [0, long].map(goalLine => {
      const off = d => (goalLine ? long - d : d);
      return [
        poly([
          [goalLine, mid - 20.15],
          [off(16.5), mid - 20.15],
          [off(16.5), mid + 20.15],
          [goalLine, mid + 20.15],
        ]),
        poly([
          [goalLine, mid - 9.15],
          [off(5.5), mid - 9.15],
          [off(5.5), mid + 9.15],
          [goalLine, mid + 9.15],
        ]),
        poly(goalLine ? arc(long - 11, mid, 9.15, 127, 233) : arc(11, mid, 9.15, -53, 53)),
      ].join('');
    });
  return `${box(0, 0, long, wide)}${poly([
    [long / 2, 0],
    [long / 2, wide],
  ])}${poly(arc(long / 2, mid, 9.15))}${half.join('')}`;
};
const goalFrame = goalLine => {
  const mid = PITCH.wide / 2,
    back = goalLine ? goalLine + 2.4 : -2.4,
    near = mid - 3.66,
    far = mid + 3.66;
  return `<path class="fs-net" d="${poly([
    [goalLine, near, 0],
    [goalLine, near, 2.44],
    [back, near, 0],
  ])}Z${poly([
    [goalLine, near, 2.44],
    [goalLine, far, 2.44],
    [back, far, 0],
    [back, near, 0],
  ])}Z"/><path class="fs-post" d="${poly([
    [goalLine, near, 0],
    [goalLine, near, 2.44],
    [goalLine, far, 2.44],
    [goalLine, far, 0],
  ])}"/>`;
};
/* The far stand: its rows of seats over the boards, the crowd as dots in three tones, the roof's edge. */
const stand = () => {
  const rows = Array.from({ length: 9 }, (_, r) => {
    const y = 82 + r * 2.2,
      z = 2.6 + r * 1.2;
    return Array.from({ length: 62 }, (_, i) => {
      const seat = (i * 7 + r * 13 + ((i * i) % 5)) % 11; // the same crowd every time: most seats taken
      return seat > 7
        ? ''
        : `<circle class="fs-fan-${seat % 3}" cx="${seen(-22 + i * 2.45 + (r % 2) * 1.2, y, z).replace(' ', '" cy="')}" r="${f(5.4 - r * 0.16)}"/>`;
    }).join('');
  }).join('');
  return `<path class="fs-stand" d="${poly([
    [-60, 78, 0],
    [165, 78, 0],
    [165, 104, 15],
    [-60, 104, 15],
  ])}Z"/>${rows}<path class="fs-roof" d="${poly([
    [-60, 104, 15],
    [165, 104, 15],
  ])}"/><path class="fs-board" d="${poly([
    [-60, 76, 0],
    [165, 76, 0],
    [165, 76, 1.7],
    [-60, 76, 1.7],
  ])}Z"/><path class="fs-rail" d="${poly([
    [-60, 76, 1.7],
    [165, 76, 1.7],
  ])}"/>`;
};
/* A floodlight: its mast behind the stand, the bank of lamps and the light round it. */
const lamp = x => {
  const [cx, cy] = seen(x, 108, 20).split(' ').map(Number);
  return `<path class="fs-mast" d="M${cx} ${cy}V${cy + 60}"/><circle cx="${cx}" cy="${cy}" r="190" fill="url(#sa-field-glow)"/><rect class="fs-bank" x="${cx - 40}" y="${cy - 17}" width="80" height="34" rx="4"/>${[-26, 0, 26].map(d => `<circle class="fs-lamp" cx="${cx + d}" cy="${cy}" r="9"/>`).join('')}`;
};
const STRIPES = 10;
/** The ground, drawn once as the module loads: decoration, no words. */
export const field = `<svg class="fs" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs><radialGradient id="sa-field-glow"><stop class="fs-lit" offset="0" stop-opacity=".42"/><stop class="fs-lit" offset="1" stop-opacity="0"/></radialGradient></defs>${lamp(-4)}${lamp(109)}${stand()}<path class="fs-turf" d="${box(-60, -40, 165, 76)}"/>${Array.from(
  { length: STRIPES },
  (_, i) =>
    i % 2
      ? ''
      : `<path class="fs-mown" d="${box((i * PITCH.long) / STRIPES, 0, ((i + 1) * PITCH.long) / STRIPES, PITCH.wide)}"/>`,
).join('')}<path class="fs-line" d="${markings()}"/>${goalFrame(0)}${goalFrame(PITCH.long)}</svg>`;
