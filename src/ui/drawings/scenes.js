// The scenes: the four section drawings (Week, Team, Season, Shop) and the fourteen page drawings. Each is a 400×400 SVG
// that crops to fill any box (xMidYMid slice), built by the templates below when the module loads. Ported from the
// approved art (docs/superpowers/specs/2026-11-27-game-screens/art/kangs-art-scenes.js) with only the names changed:
// classes and keyframes are ka-sc-*, the root is `ka ka-g-sc ka-key-<group>-<key>`, and ids are ka-<key>-* (index.js
// gives each copy its own). index.js also holds the still frame. No DOM.
const P = '#7c4dff',
  PD = '#5b2fd6',
  G = '#f5b82e',
  BL = '#3d8bff',
  GR = '#2fd08a';
const f = n => +n.toFixed(1);

export const css = `
.ka{display:block}
.ka-sc-n{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-weight:800}
.ka-sc-bob{transform-box:fill-box;animation:ka-sc-bob 3.2s ease-in-out infinite;transform-origin:50% 100%}
.ka-sc-br{transform-box:fill-box;animation:ka-sc-br 3.6s ease-in-out infinite;transform-origin:50% 100%}
.ka-sc-sway{transform-box:fill-box;animation:ka-sc-sway 4s ease-in-out infinite;transform-origin:50% 0}
.ka-sc-spin{transform-box:fill-box;animation:ka-sc-spin 3.2s linear infinite;transform-origin:50% 50%}
.ka-sc-slow{transform-box:fill-box;animation:ka-sc-spin 48s linear infinite;transform-origin:50% 50%}
.ka-sc-tw{transform-box:fill-box;animation:ka-sc-tw 2.8s ease-in-out infinite;transform-origin:50% 50%}
.ka-sc-pulse{transform-box:fill-box;animation:ka-sc-pulse 4s ease-in-out infinite}
.ka-sc-draw{transform-box:fill-box;stroke-dasharray:100;animation:ka-sc-draw 4.5s ease-in-out infinite}
.ka-sc-ah{transform-box:fill-box;animation:ka-sc-ah 4.5s ease-in-out infinite}
.ka-sc-flow{transform-box:fill-box;stroke-dasharray:3 7;animation:ka-sc-flow 2s linear infinite}
.ka-sc-flip{transform-box:fill-box;animation:ka-sc-flip 2.6s ease-in-out infinite;transform-origin:50% 50%}
.ka-sc-flt{transform-box:fill-box;animation:ka-sc-flt 3.4s ease-in-out infinite}
.ka-sc-rise{transform-box:fill-box;animation:ka-sc-rise 3.4s ease-in-out infinite;transform-origin:50% 100%}
.ka-sc-pd{transform-box:fill-box;animation:ka-sc-pd 3.4s ease-in-out infinite}
.ka-sc-tk{transform-box:fill-box;animation:ka-sc-tk 3.6s ease-in-out infinite}
.ka-sc-slx{transform-box:fill-box;animation:ka-sc-slx 2.4s ease-in-out infinite}
.ka-sc-fan{transform-box:fill-box;animation:ka-sc-fan 6s ease-in-out infinite;transform-origin:50% 100%}
.ka-sc-door{transform-box:fill-box;transform-origin:100% 50%;animation:ka-sc-door 4.6s ease-in-out infinite}
.ka-sc-wb{transform-box:fill-box;animation:ka-sc-wb 4.5s ease-in-out infinite}
.ka-sc-pen{transform-box:fill-box;animation:ka-sc-pen 4.5s ease-in-out infinite}
@keyframes ka-sc-bob{50%{transform:translateY(-5px)}}
@keyframes ka-sc-br{50%{transform:scale(1.01,1.022)}}
@keyframes ka-sc-sway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
@keyframes ka-sc-spin{to{transform:rotate(360deg)}}
@keyframes ka-sc-tw{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.25;transform:scale(.5)}}
@keyframes ka-sc-pulse{50%{opacity:.45}}
@keyframes ka-sc-draw{0%{stroke-dashoffset:100}50%,80%{stroke-dashoffset:0}100%{stroke-dashoffset:-100}}
@keyframes ka-sc-ah{0%,44%{opacity:0}52%,80%{opacity:1}92%,100%{opacity:0}}
@keyframes ka-sc-flow{to{stroke-dashoffset:-20}}
@keyframes ka-sc-flip{50%{transform:scaleX(.12)}}
@keyframes ka-sc-flt{50%{transform:translateY(-7px)}}
@keyframes ka-sc-rise{50%{transform:scaleY(.74)}}
@keyframes ka-sc-pd{50%{transform:translateY(38px)}}
@keyframes ka-sc-tk{0%,30%{opacity:1}34%,100%{opacity:0}}
@keyframes ka-sc-slx{0%{transform:translateX(14px);opacity:0}30%{opacity:.8}100%{transform:translateX(-26px);opacity:0}}
@keyframes ka-sc-fan{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}
@keyframes ka-sc-door{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.82)}}
@keyframes ka-sc-wb{0%,100%{transform:translate(4px,120px);opacity:1}14%{transform:translate(-32px,94px)}30%{transform:translate(-41px,60px)}44%{transform:translate(-20px,24px)}55%{transform:translate(0,0);opacity:1}62%{transform:translate(0,0);opacity:0}96%{transform:translate(4px,120px);opacity:0}}
@keyframes ka-sc-pen{0%,100%{transform:translate(-45px,106px);opacity:1}50%,85%{transform:translate(0,0);opacity:1}95%{transform:translate(0,0);opacity:0}99%{transform:translate(-45px,106px);opacity:0}}
`;

// What Fewer flashes and Simplified interface change here (index.js applies it). The scenes have no bursts, flashes or
// glints. Fewer flashes holds steady the sparkles (tw), the glows and spotlight beams that pulse (pulse) and the clock
// digits that blink (tk); Simplified interface hides the sparkles, the scenes' particles.
export const quiet = {
  flashes: [],
  twinkles: ['.ka-sc-tw', '.ka-sc-pulse', '.ka-sc-tk'],
  extras: ['.ka-sc-tw'],
};

/* ---------- shared pieces ---------- */
/* S(group, key, colour, fn, o): the frame every scene shares (background, glow, stripes, dots); fn(id, u) gives the
   scene's [defs, body] */
const S = (g, k, c, fn, o = {}) => {
  const id = n => `ka-${k}-${n}`;
  const u = n => `url(#${id(n)})`;
  const [defs, body] = fn(id, u);
  const gx = o.gx ?? 200,
    gy = o.gy ?? 190;
  return `<svg class="ka ka-g-sc ka-key-${g}-${k}" focusable="false" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id('bg')}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#0e0f13"/><stop offset="1" stop-color="#1d1e27"/></linearGradient><radialGradient id="${id('gl')}" gradientUnits="userSpaceOnUse" cx="${gx}" cy="${gy}" r="240"><stop offset="0" stop-color="${c}" stop-opacity=".6"/><stop offset=".5" stop-color="${c}" stop-opacity=".18"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><pattern id="${id('dt')}" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.3" fill="${c}"/></pattern><pattern id="${id('ht')}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)"><rect width="1.6" height="7" fill="#fff"/></pattern>${defs}</defs><rect width="400" height="400" fill="${u('bg')}"/><polygon points="-40,420 90,-20 170,-20 40,420" fill="${c}" opacity=".14"/><polygon points="300,420 420,-20 465,-20 350,420" fill="${c}" opacity=".11"/><path d="M118 -10L-14 410M138 -10L6 410M392 -10L262 410" stroke="${c}" stroke-opacity=".3" stroke-width="2"/><rect width="400" height="400" fill="${u('dt')}" opacity=".14"/><rect width="400" height="400" fill="${u('gl')}"/><rect y="250" width="400" height="150" fill="${u('ht')}" opacity=".05"/>${body}</svg>`;
};

const ball = (x, y, r) =>
  `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#e8742a"/><circle cx="${f(-r * 0.3)}" cy="${f(-r * 0.35)}" r="${f(r * 0.55)}" fill="#ff9a4d" opacity=".4"/><path d="M${-r} 0H${r}M0 ${-r}V${r}M${f(-r * 0.7)} ${f(-r * 0.7)}Q${f(-r * 0.2)} 0 ${f(-r * 0.7)} ${f(r * 0.7)}M${f(r * 0.7)} ${f(-r * 0.7)}Q${f(r * 0.2)} 0 ${f(r * 0.7)} ${f(r * 0.7)}" fill="none" stroke="#3a1a0a" stroke-width="${f(Math.max(0.9, r / 9))}"/><circle r="${r}" fill="none" stroke="#3a1a0a" stroke-opacity=".6" stroke-width="${f(Math.max(0.8, r / 12))}"/></g>`;

const sp = (x, y, s, c = '#fff', d = 0) =>
  `<g transform="translate(${x} ${y})"><path class="ka-sc-tw" style="animation-delay:${-d}s" d="M0 ${-s}L${f(s * 0.22)} ${f(-s * 0.22)}L${s} 0L${f(s * 0.22)} ${f(s * 0.22)}L0 ${s}L${f(-s * 0.22)} ${f(s * 0.22)}L${-s} 0L${f(-s * 0.22)} ${f(-s * 0.22)}Z" fill="${c}"/></g>`;

const T = (x, y, s, fill, t, extra = '') =>
  `<text class="ka-sc-n" x="${x}" y="${y}" font-size="${s}" fill="${fill}" text-anchor="middle" ${extra}>${t}</text>`;

const jersey = (fill, trim, num, fs = 36) =>
  `<path d="M-32 0L-18 0Q0 24 18 0L32 0Q30 26 44 40L42 118L-42 118L-44 40Q-30 26 -32 0Z" fill="${fill}"/><path d="M-30 6Q-12 60 -8 118M30 6Q12 60 8 118" stroke="#000" stroke-opacity=".12" stroke-width="10" fill="none"/><path d="M-18 0Q0 24 18 0M-32 0Q-30 26 -44 40M32 0Q30 26 44 40" fill="none" stroke="${trim}" stroke-width="4" stroke-linecap="round"/><path d="M-42 116H42" stroke="${trim}" stroke-width="5"/>${T(0, 78, fs, trim, num)}`;
const hanger = `<path d="M0 -4V-13Q0 -21 8 -20M-38 14L0 -4L38 14" fill="none" stroke="#c9ccd6" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;

const shoe = (c1, c2, c3 = '#2a2a35') =>
  `<path d="M2 36H98Q100 47 90 47H10Q2 47 2 36Z" fill="#f4f4f8"/><path d="M2 36V8Q2 2 9 3L26 8Q36 22 54 24Q88 26 97 36Z" fill="${c1}"/><path d="M62 28Q86 28 97 36H56Z" fill="${c2}"/><path d="M14 33Q46 34 76 24" fill="none" stroke="${c2}" stroke-width="4" stroke-linecap="round"/><path d="M32 12L42 20M27 9L37 17M38 16L48 22" stroke="${c3}" stroke-width="2.2" stroke-linecap="round"/><path d="M2 36H98" stroke="${c3}" stroke-opacity=".35" stroke-width="2"/>`;

const cone = (x, y, w) => {
  const h = w * 1.35;
  return `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="1" rx="${f(w * 0.65)}" ry="${f(w * 0.13)}" fill="#000" opacity=".35"/><rect x="${f(-w * 0.6)}" y="-4" width="${f(w * 1.2)}" height="6" rx="2" fill="#b8480c"/><path d="M${f(-w * 0.45)} -3L${f(-w * 0.12)} ${f(-h)}H${f(w * 0.12)}L${f(w * 0.45)} -3Z" fill="#ff7a2f"/><path d="M${f(-w * 0.3)} ${f(-h * 0.42)}H${f(w * 0.3)}L${f(w * 0.24)} ${f(-h * 0.6)}H${f(-w * 0.24)}Z" fill="#fff" opacity=".92"/><path d="M${f(w * 0.12)} ${f(-h)}L${f(w * 0.45)} -3H${f(w * 0.25)}Z" fill="#000" opacity=".15"/></g>`;
};

const hex = r =>
  Array.from({ length: 6 }, (_, i) => {
    const t = ((i * 60 - 90) * Math.PI) / 180;
    return `${f(r * Math.cos(t))},${f(r * Math.sin(t))}`;
  }).join(' ');

const rays = (n, cx, cy, R, half) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i * 360) / n;
    const p = d => {
      const t = ((a + d) * Math.PI) / 180;
      return `${f(cx + R * Math.sin(t))},${f(cy - R * Math.cos(t))}`;
    };
    return `<polygon points="${cx},${cy} ${p(-half)} ${p(half)}"/>`;
  }).join('');

const skinPal = ['#f1c9a5', '#c98b5e', '#8d5a3b', '#e0ac7e', '#6b4226'];

const glowRect = (id, c) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;

const fig = (x, y, s, skin, top, pants, o = {}) => {
  const arms = o.arms || ['M-13 -85L-17 -58', 'M13 -85L17 -58'];
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="${o.cls || ''}" style="${o.st || ''}"><path d="M-6 -48V-4M6 -48V-4" stroke="${pants}" stroke-width="11" fill="none"/><path d="M-12 -3H-1M1 -3H12" stroke="#eee" stroke-width="6" stroke-linecap="round"/><path d="M-14 -84Q-14 -91 -8 -91H8Q14 -91 14 -84L12 -46H-12Z" fill="${top}"/><g stroke="${skin}" stroke-width="6.5" stroke-linecap="round" fill="none">${arms.map(a => `<path d="${a}"/>`).join('')}</g><rect x="-3" y="-94" width="6" height="6" fill="${skin}"/><circle cy="-102" r="10" fill="${skin}"/><path d="M-10 -103A10 10 0 0 1 10 -103Q0 -112 -10 -103Z" fill="${o.hair || '#1a1410'}"/><path d="M8 -109A10 10 0 0 1 10 -98M14 -84L12 -48" stroke="${o.rim || '#fff'}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".85"/>${o.extra || ''}</g></g>`;
};
const headset = `<path d="M-12 -103A12 12 0 0 1 12 -103" fill="none" stroke="#d7dae6" stroke-width="2.4"/><rect x="-15" y="-107" width="5" height="10" rx="2.5" fill="#2a2d3a" stroke="#8dffc9" stroke-width="1"/><rect x="10" y="-107" width="5" height="10" rx="2.5" fill="#2a2d3a" stroke="#8dffc9" stroke-width="1"/><path d="M-12 -98Q-13 -90 -5 -91" fill="none" stroke="#d7dae6" stroke-width="1.6"/><circle cx="-5" cy="-91" r="1.8" fill="#f5b82e"/>`;

/* ---------- SECTIONS ---------- */
const weekScene = kit =>
  S('sections', kit.key('week'), P, (id, u) => [
    `<linearGradient id="${id('fr')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a49b4"/><stop offset="1" stop-color="#2a2060"/></linearGradient><mask id="${id('m')}"><path class="ka-sc-draw" pathLength="100" d="M200 268C150 250 140 205 176 172L196 148" fill="none" stroke="#fff" stroke-width="12"/></mask>`,
    `<g fill="none" stroke="${P}" stroke-opacity=".3" stroke-width="2"><circle cx="38" cy="318" r="70"/><circle cx="372" cy="84" r="58"/><path d="M0 214H70M330 232H400"/></g><g stroke="#fff" stroke-opacity=".22" stroke-width="3" stroke-linecap="round" fill="none"><path d="M30 130l14 14m0-14l-14 14M340 270l14 14m0-14l-14 14"/><circle cx="62" cy="248" r="8"/><circle cx="352" cy="170" r="8"/></g>
<g transform="translate(200 204) scale(.86) translate(-200 -204)"><g transform="rotate(-5 200 204)"><rect x="114" y="104" width="188" height="216" rx="16" fill="#000" opacity=".4"/><rect x="106" y="94" width="188" height="216" rx="16" fill="${u('fr')}" stroke="${P}" stroke-width="2.5"/><rect x="118" y="118" width="164" height="180" rx="6" fill="#f1eeff"/>
${kit.board}
<g fill="#fff" stroke="${PD}" stroke-width="3"><circle cx="146" cy="172" r="7"/><circle cx="256" cy="178" r="7"/><circle cx="200" cy="268" r="7"/></g><g stroke="#2a2060" stroke-width="3" stroke-linecap="round"><path d="M154 230l12 12m0-12l-12 12M216 218l12 12m0-12l-12 12M232 148l12 12m0-12l-12 12"/></g>
<path d="M200 268C150 250 140 205 176 172L196 148" fill="none" stroke="${P}" stroke-width="3.2" stroke-dasharray="7 5" stroke-linecap="round" mask="${u('m')}"/><polygon class="ka-sc-ah" points="197,146 193.5,159 185.7,152.5" fill="${P}"/><g class="ka-sc-wb">${kit.ball(196, 148, 9)}</g>
<rect x="168" y="84" width="64" height="26" rx="6" fill="${G}"/><rect x="180" y="91" width="40" height="8" rx="3" fill="#7a5200"/></g>
<g transform="translate(246 82) rotate(9)"><g class="ka-sc-sway" style="animation-duration:5s"><path d="M3 5H57V62L50 66L43 62L36 66L30 62L23 66L16 62L9 66L3 62Z" fill="#000" opacity=".3"/><path d="M0 0H54V58L47 62L40 58L33 62L27 58L20 62L13 58L6 62L0 58Z" fill="#fff"/><rect width="54" height="19" fill="${P}"/><circle cx="14" cy="2" r="3.5" fill="${G}"/><circle cx="40" cy="2" r="3.5" fill="${G}"/>${T(27, 51, 32, '#2a2060', '14')}</g></g></g>${sp(82, 150, 7, '#fff', 0.5)}${sp(330, 244, 9, G, 1.6)}${sp(310, 130, 5, '#fff', 2)}`,
  ]);

const teamScene = kit =>
  S(
    'sections',
    kit.key('team'),
    G,
    (id, u) => [
      `<linearGradient id="${id('jg')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7c4dff"/><stop offset="1" stop-color="#4a22b8"/></linearGradient><linearGradient id="${id('sl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c8" stop-opacity=".3"/><stop offset="1" stop-color="#fff2c8" stop-opacity=".03"/></linearGradient><linearGradient id="${id('fd')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0f13" stop-opacity="0"/><stop offset=".6" stop-color="#0e0f13" stop-opacity=".96"/></linearGradient>${glowRect(id('fg'), G)}`,
      (() => {
        const bust = (sk, hair, num, spin) => {
          const arm = ax => `<rect x="${ax}" y="24" width="16" height="86" rx="8" fill="${sk}"/>`;
          return `${arm(-46)}${spin ? '' : arm(30)}${spin ? `<path d="M32 34L26 -48" stroke="${sk}" stroke-width="15" stroke-linecap="round"/><circle cx="26" cy="-50" r="8" fill="${sk}"/><g class="${kit.trick}">${kit.ball(26, -70, 17)}</g>` : ''}${kit.top(u('jg'), spin)}<rect x="-6" y="10" width="12" height="14" fill="${sk}"/><circle r="17" fill="${sk}"/><path d="M-17 -2A17 17 0 0 1 17 -2Q0 -12 -17 -2Z" fill="${hair}"/><path d="M13 -10A17 17 0 0 1 15 8M45 30V100" fill="none" stroke="#ffe08a" stroke-width="2.4" stroke-linecap="round"/>${T(0, 92, 34, G, num)}`;
        };
        const at = (x, y, s, d, ...a) =>
          `<g transform="translate(${x} ${y}) scale(${s})"><g class="ka-sc-br" style="animation-delay:${-d}s">${bust(...a)}</g></g>`;
        return `<polygon class="ka-sc-pulse" points="166,-10 234,-10 396,410 4,410" fill="${u('sl')}"/><path d="M0 40L80 400M400 40L320 400" stroke="${G}" stroke-opacity=".18" stroke-width="3"/>${at(118, 150, 0.56, 1, skinPal[0], '#2a1d12', 3)}${at(282, 150, 0.56, 2, skinPal[4], '#0d0907', 34)}${at(146, 172, 0.72, 0.5, skinPal[1], '#1a1410', 11)}${at(254, 172, 0.72, 1.6, skinPal[3], '#3a2414', 24, 1)}${at(200, 192, 0.9, 0, skinPal[2], '#0d0907', 15)}<rect y="290" width="400" height="110" fill="${u('fd')}"/><ellipse cx="200" cy="352" rx="190" ry="30" fill="${u('fg')}"/><path d="M0 372Q200 330 400 372" fill="none" stroke="${G}" stroke-opacity=".5" stroke-width="3"/>${sp(60, 150, 8, '#ffe08a', 0.3)}${sp(346, 112, 6, '#fff', 1.4)}${sp(330, 250, 9, '#ffe08a', 2.2)}${sp(46, 270, 5, '#fff', 0.9)}`;
      })(),
    ],
    { gy: 210 },
  );

const season = S(
  'sections',
  'season',
  BL,
  (id, u) => [
    `<radialGradient id="${id('rg')}" gradientUnits="userSpaceOnUse" cx="200" cy="190" r="250"><stop offset="0" stop-color="#cfe2ff" stop-opacity=".6"/><stop offset="1" stop-color="#3d8bff" stop-opacity="0"/></radialGradient><linearGradient id="${id('tg')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".5" stop-color="#f5b82e"/><stop offset="1" stop-color="#b97d0a"/></linearGradient><linearGradient id="${id('pg')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#274a94"/><stop offset="1" stop-color="#142550"/></linearGradient>${glowRect(id('tgl'), G)}`,
    (() => {
      const ban = (x, yr, fill, tx, st) =>
        `<g transform="translate(${x} 78)"><g class="ka-sc-sway" style="animation-delay:${-x / 90}s;animation-duration:5s"><path d="M-26 -4H26" stroke="#aab4d0" stroke-width="3" stroke-linecap="round"/><path d="M-20 0H20V128L0 146L-20 128Z" fill="${fill}" ${st}/>${yr ? T(0, 38, 17, tx, yr) + `<path d="M0 62L4 73L16 74L7 81L10 93L0 87L-10 93L-7 81L-16 74L-4 73Z" fill="${tx}" opacity=".9"/>` : ''}</g></g>`;
      return `<g fill="none" stroke="${BL}" stroke-opacity=".28" stroke-width="2"><path d="M0 330H40V300H80V270M400 330H360V300H320V270M0 70H34V104H70M400 70H366V104H330"/></g><g fill="${u('rg')}" class="ka-sc-slow" opacity=".9">${rays(12, 200, 190, 250, 7)}</g><circle class="ka-sc-pulse" cx="200" cy="186" r="105" fill="${u('tgl')}"/>${ban(44, '2023', PD, '#ffe08a', 'stroke="#ffe08a" stroke-width="2"')}${ban(94, '2024', BL, '#fff', 'stroke="#cfe2ff" stroke-width="2"')}${ban(356, '2025', G, '#3a2800', 'stroke="#fff3c4" stroke-width="2"')}${ban(306, '', 'none', '', 'stroke="#6f93d8" stroke-width="2" stroke-dasharray="5 5"')}
<rect x="146" y="268" width="108" height="76" fill="${u('pg')}"/><path d="M146 268H254" stroke="#6fa8ff" stroke-width="3"/><path d="M254 268V344" stroke="#6fa8ff" stroke-opacity=".5" stroke-width="2"/><path d="M200 292L205 304L218 305L208 313L211 326L200 319L189 326L192 313L182 305L195 304Z" fill="${G}"/>
<path d="M152 138Q114 132 120 166Q126 192 160 192M248 138Q286 132 280 166Q274 192 240 192" fill="none" stroke="${u('tg')}" stroke-width="10" stroke-linecap="round"/><path d="M188 218H212L216 252H184Z" fill="${u('tg')}"/><rect x="166" y="252" width="68" height="16" rx="4" fill="${u('tg')}"/><path d="M152 122H248V168Q248 212 200 224Q152 212 152 168Z" fill="${u('tg')}"/><path d="M164 132H176V170Q176 196 190 212Q166 200 164 170Z" fill="#fff" opacity=".4"/><path d="M200 146L206 162L223 163L210 173L214 190L200 181L186 190L190 173L177 163L194 162Z" fill="#b97d0a" opacity=".55"/><path d="M152 122H248" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>
${sp(120, 110, 9, '#fff', 0)}${sp(286, 96, 7, '#cfe2ff', 1.2)}${sp(262, 232, 10, '#ffe9a8', 2)}${sp(136, 244, 6, '#fff', 0.8)}${sp(214, 78, 6, '#ffe9a8', 1.8)}`;
    })(),
  ],
  { gy: 190 },
);

const shopScene = kit =>
  S('sections', kit.key('shop'), GR, (id, u) => [
    glowRect(id('cg'), '#ffe08a'),
    `<path d="M40 100H360" stroke="${GR}" stroke-opacity=".28" stroke-width="10" stroke-linecap="round"/><path d="M40 100H360" stroke="#8dffc9" stroke-width="3" stroke-linecap="round"/><g fill="none" stroke="${GR}" stroke-width="3" stroke-linecap="round"><path d="M30 140L44 120M366 150L352 168" stroke-opacity=".5"/><path d="M40 296H360" stroke-opacity=".4"/></g><g transform="translate(150 108) scale(.8)"><g class="ka-sc-sway" style="animation-duration:3.6s">${hanger}${kit.shirt(PD, G, 11)}</g></g>
<g><rect x="102" y="224" width="104" height="70" rx="5" fill="#0b2018" stroke="#8dffc9" stroke-width="3"/><path d="M102 260H206" stroke="${GR}" stroke-width="3"/>${[124, 154, 184].map(x => kit.ball(x, 246, 13) + kit.ball(x, 279, 13)).join('')}</g>
<g transform="translate(214 250) scale(.84)">${kit.shoe('#f4f4f8', G)}</g><g transform="translate(246 148)">${[
      [0, 0, 0],
      [28, 36, 1.1],
      [-6, 74, 2.1],
    ]
      .map(
        ([x, y, d]) =>
          `<g transform="translate(${x} ${y})"><circle class="ka-sc-pulse" r="22" fill="${u('cg')}" opacity=".6"/><g class="ka-sc-flt" style="animation-delay:${-d}s"><g class="ka-sc-flip" style="animation-delay:${-d * 0.8}s"><circle r="13" fill="#b97d0a"/><circle r="11" fill="${G}"/><circle r="7.5" fill="none" stroke="#b97d0a" stroke-width="1.6"/><path d="M-7 -5Q-3 -9 2 -9" stroke="#fff" stroke-opacity=".7" fill="none" stroke-width="2"/></g></g></g>`,
      )
      .join(
        '',
      )}</g>${sp(70, 190, 7, '#8dffc9', 0.4)}${sp(338, 250, 8, '#fff', 1.5)}${sp(96, 130, 5, '#fff', 2.1)}`,
  ]);

/* ---------- PAGES ---------- */
const overview = S('pages', 'overview', P, (id, u) => [
  glowRect(id('hl'), G),
  (() => {
    const days = [12, 13, 14, 15, 16, 17, 18];
    const cells = days
      .map(
        (d, i) =>
          `<rect x="${126 + i * 22.5}" y="168" width="20" height="38" rx="3" fill="${i === 2 ? G : '#e6defc'}"/>${T(f(136 + i * 22.5), 194, 17, i === 2 ? '#3a2800' : '#3a2a80', d)}`,
      )
      .join('');
    return `<g transform="rotate(-4 200 200)"><rect x="118" y="124" width="172" height="158" rx="12" fill="#000" opacity=".4" transform="translate(6 8)"/><rect x="112" y="116" width="176" height="162" rx="12" fill="#1f1a3d" stroke="${P}" stroke-width="2.5"/><path d="M112 128Q112 116 124 116H276Q288 116 288 128V148H112Z" fill="${P}"/><circle cx="150" cy="116" r="5" fill="${G}"/><circle cx="250" cy="116" r="5" fill="${G}"/><g fill="#fff" opacity=".9"><circle cx="134" cy="134" r="4"/><circle cx="150" cy="134" r="4"/><circle cx="166" cy="134" r="4"/></g>${cells}<circle class="ka-sc-pulse" cx="200" cy="187" r="30" fill="${u('hl')}" opacity=".9"/><rect x="126" y="218" width="64" height="16" rx="5" fill="${P}"/><rect x="194" y="218" width="40" height="16" rx="5" fill="${G}"/><rect x="238" y="218" width="40" height="16" rx="5" fill="${BL}"/><rect x="126" y="244" width="40" height="16" rx="5" fill="${BL}"/><rect x="170" y="244" width="64" height="16" rx="5" fill="${P}" opacity=".6"/></g><g class="ka-sc-bob">${ball(296, 268, 20)}</g>${sp(76, 160, 8, '#fff', 0.2)}${sp(332, 150, 6, G, 1.2)}${sp(66, 268, 5, G, 2)}`;
  })(),
]);

const run = (x, y, sc, sk, st) =>
  fig(x, y, sc, sk, PD, '#15161c', {
    cls: 'ka-sc-bob',
    st,
    rim: '#c9b8ff',
    arms: ['M-13 -85L-22 -66L-10 -58', 'M13 -85L22 -66L10 -58'],
  });
const prep = S('pages', 'prep', P, (id, u) => [
  `<linearGradient id="${id('fl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34248a"/><stop offset="1" stop-color="#14112e"/></linearGradient><linearGradient id="${id('bm')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#b49cff" stop-opacity="0"/></linearGradient>`,
  `<g stroke="#fff" stroke-opacity=".07" stroke-width="2"><path d="M0 138H400M0 158H400M0 178H400M0 198H400"/></g><g fill="${P}" opacity=".45"><rect x="30" y="104" width="34" height="62"/><rect x="336" y="104" width="34" height="62"/></g><polygon class="ka-sc-pulse" points="120,96 150,96 250,238 170,238" fill="${u('bm')}"/><g transform="translate(292 156)"><rect x="-26" y="-34" width="52" height="34" rx="3" fill="#d9d4ff" opacity=".9"/><rect x="-11" y="-14" width="22" height="14" fill="none" stroke="${PD}" stroke-width="2.5"/><ellipse cx="0" cy="2" rx="12" ry="3.5" fill="none" stroke="#e8742a" stroke-width="2.6"/><path d="M-11 4L-7 18M0 5V19M11 4L7 18" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/></g><polygon points="-20,236 420,236 420,400 -20,400" fill="${u('fl')}"/><path d="M0 236H400" stroke="${P}" stroke-width="3"/><path d="M200 236L70 400M200 236L330 400M0 300L400 300" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>${cone(178, 300, 28)}${cone(228, 286, 22)}${cone(272, 268, 17)}${cone(306, 254, 13)}<g stroke="#d9d4ff" stroke-width="3" stroke-linecap="round" fill="none">${[
    [196, 262],
    [236, 246],
  ]
    .map(([x, y], i) => `<path class="ka-sc-slx" style="animation-delay:${-i * 0.8}s" d="M${x} ${y}h-34"/>`)
    .join(
      '',
    )}</g>${run(292, 254, 0.5, skinPal[4], 'animation-duration:1.8s;animation-delay:-.3s')}${run(252, 272, 0.66, skinPal[3], 'animation-duration:1.8s;animation-delay:-.9s')}${run(206, 296, 0.86, skinPal[1], 'animation-duration:1.8s')}<g class="ka-sc-flt" style="animation-duration:.9s">${ball(224, 296, 6)}</g>${fig(118, 306, 1.2, skinPal[2], '#e9ebf5', '#1c1d27', { cls: 'ka-sc-br', rim: '#ffe08a', hair: '#0d0907', arms: ['M-13 -85L-19 -62L-8 -56', 'M13 -85L40 -92L66 -96'], extra: `<path d="M-6 -90L0 -66L6 -90" fill="none" stroke="${PD}" stroke-width="2.4"/><g class="ka-sc-sway" style="animation-duration:3s"><rect x="-6" y="-69" width="12" height="5" rx="2" fill="#c9ccd6"/><circle cy="-63" r="6.5" fill="#d9dbea" stroke="#8a8fa6" stroke-width="1.5"/><circle cy="-63" r="2.4" fill="#1c1d2e"/></g>` })}${sp(76, 130, 7, '#fff', 0.5)}${sp(330, 214, 6, '#ffe08a', 1.7)}${sp(150, 200, 5, '#c9b8ff', 1)}`,
]);

const gameday = S(
  'pages',
  'gameday',
  P,
  (id, u) => [
    `<linearGradient id="${id('bm')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#b49cff" stop-opacity="0"/></linearGradient><linearGradient id="${id('fl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a28a0"/><stop offset="1" stop-color="#14112e"/></linearGradient><linearGradient id="${id('cf')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0f13" stop-opacity=".9"/><stop offset="1" stop-color="#0e0f13" stop-opacity=".1"/></linearGradient><pattern id="${id('cr')}" width="13" height="10" patternUnits="userSpaceOnUse"><circle cx="4" cy="3.5" r="2.5" fill="#d9d4ff"/><circle cx="10.5" cy="6.5" r="2.5" fill="${G}"/><path d="M0.5 10Q4 6 7.5 10M7 10Q10.5 8 14 10" fill="${PD}"/></pattern>${glowRect(id('lh'), '#fff')}`,
    `<path d="M0 62H400M0 86H400" stroke="#2c2c40" stroke-width="5"/><path d="M${Array.from({ length: 21 }, (_, i) => `${i * 20} ${i % 2 ? 86 : 62}`).join('L')}" fill="none" stroke="#2c2c40" stroke-width="2.5"/>${`<path class="ka-sc-pulse" d="M20 74h2m72 0h2m72 0h2m72 0h2m72 0h2" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path class="ka-sc-pulse" style="animation-delay:-2s" d="M56 74h2m72 0h2m72 0h2m72 0h2" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`}<path d="M0 150L96 190V236L0 300ZM400 150L304 190V236L400 300ZM96 184H304V218H96Z" fill="${u('cr')}"/><path d="M0 150L96 190V236L0 300ZM400 150L304 190V236L400 300ZM96 184H304V218H96Z" fill="${u('cf')}"/><rect x="96" y="216" width="208" height="12" fill="${PD}"/><rect class="ka-sc-pulse" x="96" y="219" width="208" height="5" fill="${G}" opacity=".85"/><polygon points="96,228 304,228 420,400 -20,400" fill="${u('fl')}"/><path d="M96 228L-20 400M304 228L420 400M150 228L110 262H290L250 228M46 300H354" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"/><ellipse cx="200" cy="300" rx="62" ry="16" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>${[
      [70, 150],
      [130, 178],
      [270, 222],
      [330, 250],
    ]
      .map(
        ([x, t], i) =>
          `<polygon class="ka-sc-pulse" style="animation-delay:${-i * 1.1}s" points="${x - 9},104 ${x + 9},104 ${t + 40},300 ${t - 40},300" fill="${u('bm')}"/><circle cx="${x}" cy="104" r="16" fill="${u('lh')}"/><rect x="${x - 9}" y="98" width="18" height="11" rx="3" fill="#d9d4ff"/>`,
      )
      .join(
        '',
      )}${fig(176, 294, 0.4, skinPal[1], P, '#15161c', { rim: '#c9b8ff', arms: ['M-13 -85L-22 -70L-8 -60', 'M13 -85L26 -96L30 -110'] })}${fig(232, 282, 0.38, skinPal[0], '#e9ebf5', '#15161c', { rim: '#fff', arms: ['M-13 -85L-26 -92L-30 -104', 'M13 -85L17 -58'] })}<g class="ka-sc-flt" style="animation-duration:1.4s">${ball(206, 262, 5)}</g><path d="M164 86L172 120M236 86L228 120" stroke="#8a8aa0" stroke-width="3"/><rect x="134" y="118" width="132" height="58" rx="7" fill="#0a0a12" stroke="${P}" stroke-width="3"/><rect x="139" y="123" width="122" height="48" rx="3" fill="#15122b"/>${T(166, 158, 34, G, '78')}${T(234, 158, 34, '#fff', '74')}<rect x="190" y="126" width="20" height="22" rx="3" fill="${PD}"/>${T(200, 143, 18, '#fff', '4')}${T(194, 168, 11, '#b49cff', '2:4')}${['1', '0', '9'].map((d, i) => `<text class="ka-sc-n ka-sc-tk" x="206" y="168" font-size="11" fill="#b49cff" style="animation-delay:${[0, -2.4, -1.2][i]}s;opacity:${i ? 0 : 1}">${d}</text>`).join('')}${sp(60, 200, 4, '#fff', 0.8)}${sp(336, 214, 4, '#fff', 2)}${sp(150, 190, 3.5, '#fff', 1.5)}${sp(262, 194, 3.5, '#fff', 0.3)}`,
  ],
  { gy: 190 },
);

const roster = S(
  'pages',
  'roster',
  G,
  (id, u) => [
    `<linearGradient id="${id('cg')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2a86"/><stop offset="1" stop-color="#1c1342"/></linearGradient>`,
    (() => {
      const card = (a, i) => {
        const sk = skinPal[i % 5];
        const nums = ['3', '11', '24', '34', '15'];
        return `<g transform="translate(200 335) rotate(${a})"><g transform="translate(-42 -232)"><rect width="84" height="120" rx="9" fill="#000" opacity=".35" transform="translate(3 4)"/><rect width="84" height="120" rx="9" fill="${u('cg')}" stroke="${G}" stroke-width="2.6"/><path d="M0 74L84 52V70L0 92Z" fill="${G}" opacity=".9"/><circle cx="42" cy="40" r="13" fill="${sk}"/><path d="M16 80Q16 56 42 56Q68 56 68 80Z" fill="${PD}"/>${T(14, 108, 22, G, nums[i], 'text-anchor="start"')}<rect x="48" y="98" width="28" height="5" rx="2" fill="#fff" opacity=".5"/><rect x="48" y="106" width="20" height="4" rx="2" fill="#fff" opacity=".3"/><path d="M8 12H22M8 12V26" fill="none" stroke="${G}" stroke-width="2"/></g></g>`;
      };
      return `<g transform="translate(0 12) translate(200 335) scale(.9) translate(-200 -335)"><g class="ka-sc-fan">${[
        [-28, 0],
        [28, 3],
        [-14, 1],
        [14, 2],
        [0, 4],
      ]
        .map(([a, i]) => card(a, i))
        .join(
          '',
        )}</g><g class="ka-sc-slow" opacity=".25" fill="#ffe08a"><g transform="translate(0 0)"></g></g></g>${sp(100, 130, 9, '#ffe08a', 0.2)}${sp(304, 120, 7, '#fff', 1.4)}${sp(330, 260, 6, '#ffe08a', 2.3)}${sp(70, 250, 5, '#fff', 0.9)}`;
    })(),
  ],
  { gy: 210 },
);

const locker = S('pages', 'locker', G, (id, u) => [
  `<linearGradient id="${id('d1')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b5316"/><stop offset="1" stop-color="#34290d"/></linearGradient><linearGradient id="${id('d2')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a34a0"/><stop offset="1" stop-color="#241a52"/></linearGradient><linearGradient id="${id('d3')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9a7bff"/><stop offset="1" stop-color="#5b2fd6"/></linearGradient><radialGradient id="${id('in')}" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#9b7bff"/><stop offset=".6" stop-color="#3b2a86"/><stop offset="1" stop-color="#1c1342"/></radialGradient><linearGradient id="${id('sp')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a" stop-opacity=".55"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></linearGradient>`,
  (() => {
    const door = (x, i, n) =>
      `<rect x="${x}" y="96" width="64" height="216" fill="#15161c"/><rect x="${x + 3}" y="99" width="58" height="210" rx="3" fill="${u(i % 2 ? 'd2' : 'd1')}" stroke="${G}" stroke-opacity=".7" stroke-width="2"/><path d="M${x + 14} 110h36m-36 7h36m-36 7h36m-36 7h36" stroke="#000" stroke-opacity=".45" stroke-width="3.5"/><rect x="${x + 20}" y="168" width="24" height="14" rx="2" fill="${G}"/>${T(x + 32, 180, 13, '#3a2800', n)}<rect x="${x + 46}" y="218" width="6" height="22" rx="3" fill="#ffe08a"/>`;
    return `<g transform="translate(200 204) scale(.88) translate(-200 -204)"><rect x="28" y="92" width="344" height="224" fill="#0a0a0e"/>${door(32, 0, 3)}${door(96, 1, 11)}${door(240, 0, 7)}${door(304, 1, 34)}<rect x="160" y="96" width="80" height="216" fill="${u('in')}"/><circle class="ka-sc-pulse" cx="200" cy="200" r="80" fill="#c9b8ff" opacity=".22"/><path d="M162 132H238" stroke="#ffe08a" stroke-width="3"/><path d="M162 270H238" stroke="#ffe08a" stroke-opacity=".5" stroke-width="2"/>${ball(184, 118, 11)}<path d="M214 108V128M222 108V128" stroke="#fff" stroke-opacity=".5" stroke-width="4"/><g transform="translate(200 150) scale(.7)"><g class="ka-sc-sway" style="animation-duration:5s">${hanger}${jersey(PD, G, 24, 36)}</g></g><g transform="translate(178 266) scale(.52)">${shoe('#f4f4f8', G)}</g><g class="ka-sc-door"><polygon points="160,98 108,80 108,334 160,310" fill="${u('d3')}" stroke="${G}" stroke-width="2.5"/><polygon points="120,112 150,118 150,196 120,190" fill="#cfe0ff" opacity=".45"/>${[0, 1, 2].map(k => `<path d="M120 ${218 + k * 12}L150 ${216 + k * 11}" stroke="#1c1342" stroke-opacity=".5" stroke-width="3"/>`).join('')}<path d="M110 84V330M160 100V308" stroke="#ffe08a" stroke-opacity=".6" stroke-width="2"/><circle cx="158" cy="130" r="3" fill="#ffe08a"/><circle cx="158" cy="280" r="3" fill="#ffe08a"/></g></g><polygon class="ka-sc-pulse" points="130,316 270,316 340,400 60,400" fill="${u('sp')}"/><rect y="316" width="400" height="84" fill="#14151b" opacity=".6"/><path d="M0 316H400" stroke="${G}" stroke-opacity=".6" stroke-width="3"/><rect x="40" y="336" width="320" height="14" rx="4" fill="${PD}" opacity=".7"/><rect x="286" y="312" width="54" height="26" rx="8" fill="${G}"/><path d="M296 312Q313 296 330 312" fill="none" stroke="#7a5200" stroke-width="3"/>${ball(110, 326, 11)}${sp(60, 70, 6, '#ffe08a', 0.5)}${sp(340, 70, 5, '#fff', 1.7)}${sp(240, 150, 6, '#fff', 0.9)}`;
  })(),
]);

const journal = S('pages', 'journal', BL, (id, u) => [
  `<linearGradient id="${id('pl')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f1f5ff"/><stop offset="1" stop-color="#c3d3f4"/></linearGradient><linearGradient id="${id('pr')}" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#f1f5ff"/><stop offset="1" stop-color="#c3d3f4"/></linearGradient>`,
  `<g transform="translate(200 210) scale(.86) translate(-200 -210)"><g transform="rotate(-4 200 210)"><path d="M96 294Q150 284 200 300Q250 284 304 294V308Q250 298 200 314Q150 298 96 308Z" fill="#1f3b82"/><path d="M104 130Q152 118 200 134V298Q152 284 104 294Z" fill="${u('pl')}"/><path d="M296 130Q248 118 200 134V298Q248 284 296 294Z" fill="${u('pr')}"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<path d="M116 ${160 + i * 18}Q152 ${150 + i * 18} 188 ${164 + i * 18}" fill="none" stroke="${BL}" stroke-opacity=".4" stroke-width="2"/>`).join('')}<path d="M122 140V292" stroke="#e8505b" stroke-opacity=".5" stroke-width="2"/><g fill="none" stroke="${BL}" stroke-width="2.5"><circle cx="140" cy="150" r="7"/><circle cx="162" cy="150" r="7"/></g><path d="M178 134V170L186 162L194 170V136Z" fill="${G}"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<rect x="194" y="${142 + i * 20}" width="12" height="7" rx="3.5" fill="#1f3b82"/>`).join('')}
<g fill="#fff" stroke="#1f3b82" stroke-width="3"><circle cx="226" cy="268" r="7"/><circle cx="288" cy="214" r="7"/></g><g stroke="#1f3b82" stroke-width="3" stroke-linecap="round"><path d="M244 168l12 12m0-12l-12 12M214 214l12 12m0-12l-12 12"/></g><path class="ka-sc-draw" pathLength="100" d="M226 261C226 220 250 200 270 162" fill="none" stroke="${BL}" stroke-width="3.5" stroke-linecap="round"/><polygon class="ka-sc-ah" points="271.4,157.3 270,170 262,166" fill="${BL}"/><g class="ka-sc-pen"><g transform="translate(271 158)"><path d="M0 0L-4 -9L24 -56L34 -50L6 -3Z" fill="#e8eeff"/><path d="M24 -56L34 -50L30 -43L20 -49Z" fill="${G}"/><path d="M0 0L-4 -9L6 -3Z" fill="#1c2340"/></g></g></g></g>${sp(66, 200, 7, '#fff', 0.7)}${sp(338, 130, 6, '#9cc2ff', 1.8)}${sp(332, 276, 5, '#fff', 0.2)}`,
]);

const bracket = S('pages', 'bracket', BL, (id, u) => [
  glowRect(id('tg'), G),
  (() => {
    const L = 'M86 282H104V258H142H152V210H176';
    const R = 'M314 282H296V258H258H248V210H224';
    const slot = (x, y) =>
      `<rect x="${x}" y="${y - 6}" width="30" height="12" rx="4" fill="#0f1a36" stroke="#6fa8ff" stroke-opacity=".7" stroke-width="2"/>`;
    const side = m => {
      const t = x => (m ? 400 - x - 30 : x);
      return [138, 186, 234, 282].map(y => slot(t(56), y)).join('') + slot(t(112), 162) + slot(t(112), 258);
    };
    const base = m =>
      m
        ? 'M314 138H296V186H314M314 234H296V282H314M296 162H258M296 258H258M258 162H248V258H258M248 210H224'
        : 'M86 138H104V186H86M86 234H104V282H86M104 162H142M104 258H142M142 162H152V258H142M152 210H176';
    return `<g fill="none" stroke="#6fa8ff" stroke-opacity=".5" stroke-width="2.4" stroke-linejoin="round"><path d="${base(0)}"/><path d="${base(1)}"/></g>${side(0)}${side(1)}${[L, R].map((d, i) => `<path class="ka-sc-draw" pathLength="100" style="animation-delay:${-i * 0.4}s" d="${d}" fill="none" stroke="${BL}" stroke-opacity=".4" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path class="ka-sc-draw" pathLength="100" style="animation-delay:${-i * 0.4}s" d="${d}" fill="none" stroke="#cfe6ff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}<circle class="ka-sc-pulse" cx="200" cy="206" r="60" fill="${u('tg')}"/><g transform="translate(200 206)"><path d="M-16 -22H16V-6Q16 14 0 20Q-16 14 -16 -6Z" fill="${G}"/><path d="M-16 -16Q-30 -16 -28 -6Q-26 4 -15 5M16 -16Q30 -16 28 -6Q26 4 15 5" fill="none" stroke="${G}" stroke-width="4"/><rect x="-4" y="19" width="8" height="12" fill="${G}"/><rect x="-14" y="30" width="28" height="7" rx="2" fill="${G}"/><path d="M-10 -18H-5V-4Q-5 6 3 12Q-10 6 -10 -4Z" fill="#fff" opacity=".5"/></g>${sp(200, 130, 8, '#fff', 0.5)}${sp(70, 100, 6, '#9cc2ff', 1.5)}${sp(334, 308, 6, '#fff', 2.1)}`;
  })(),
]);

const standings = S('pages', 'standings', BL, (id, u) => [
  `<linearGradient id="${id('b')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fc0ff"/><stop offset=".4" stop-color="#3d8bff"/><stop offset="1" stop-color="#1b3f8e"/></linearGradient><linearGradient id="${id('bt')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".4" stop-color="#f5b82e"/><stop offset="1" stop-color="#9a6a0a"/></linearGradient>`,
  `<g stroke="#6fa8ff" stroke-opacity=".2" stroke-width="2"><path d="M40 300H360M40 250H360M40 200H360M40 150H360"/></g><path d="M60 300L340 120" stroke="${BL}" stroke-opacity=".35" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round" fill="none"/>${[50, 76, 102, 128, 152].map((h, i) => `<g class="ka-sc-rise" style="animation-delay:${-i * 0.45}s"><rect x="${89 + i * 44}" y="${300 - h}" width="34" height="${h}" rx="3" fill="${u(i === 4 ? 'bt' : 'b')}"/><rect x="${89 + i * 44}" y="${300 - h}" width="8" height="${h}" fill="#fff" opacity=".22"/><rect x="${89 + i * 44}" y="${300 - h}" width="34" height="4" fill="#fff" opacity=".45"/></g>`).join('')}<g class="ka-sc-pd" style="animation-delay:${-4 * 0.45}s"><path d="M282 148V104" stroke="#dfe6f7" stroke-width="3" stroke-linecap="round"/><path d="M283 104L316 114L283 126Z" fill="${P}" stroke="#b49cff" stroke-width="1.5"/><circle cx="282" cy="102" r="3.5" fill="${G}"/></g><path d="M0 300H400" stroke="${BL}" stroke-width="3" stroke-opacity=".7"/>${sp(70, 120, 8, '#fff', 0.2)}${sp(340, 200, 6, '#9cc2ff', 1.2)}${sp(110, 214, 5, G, 2)}`,
]);

const data = S('pages', 'data', BL, (id, u) => [
  `<linearGradient id="${id('ar')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fa8ff" stop-opacity=".5"/><stop offset="1" stop-color="#6fa8ff" stop-opacity="0"/></linearGradient><linearGradient id="${id('sc')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16244d"/><stop offset="1" stop-color="#0b1330"/></linearGradient><linearGradient id="${id('dk')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27345f"/><stop offset="1" stop-color="#0e1430"/></linearGradient>`,
  `<g opacity=".5" stroke="#6fa8ff" stroke-opacity=".5" stroke-width="1.5" fill="#0b1330">${[
    [18, 106],
    [18, 154],
    [338, 106],
    [338, 154],
  ]
    .map(
      ([x, y], i) =>
        `<rect x="${x}" y="${y}" width="44" height="38" rx="4"/><path d="M${x + 6} ${y + 30}L${x + 16} ${y + 20}L${x + 26} ${y + 26}L${x + 38} ${y + 10}" fill="none" stroke="#9cc2ff" stroke-width="2"/>`,
    )
    .join('')}</g>
<g transform="rotate(-5 100 170)"><rect x="64" y="132" width="76" height="76" rx="6" fill="#0a0f24" stroke="${BL}" stroke-width="3"/><rect x="70" y="138" width="64" height="64" rx="3" fill="${u('sc')}"/>${[22, 38, 28, 46].map((h, i) => `<g class="ka-sc-rise" style="animation-delay:${-i * 0.6}s"><rect x="${76 + i * 14}" y="${196 - h}" width="9" height="${h}" rx="1.5" fill="${i === 3 ? G : '#6fa8ff'}"/></g>`).join('')}<path d="M74 150H128" stroke="#9cc2ff" stroke-opacity=".5" stroke-width="2"/></g>
<g transform="rotate(5 300 170)"><rect x="260" y="132" width="76" height="76" rx="6" fill="#0a0f24" stroke="${BL}" stroke-width="3"/><rect x="266" y="138" width="64" height="64" rx="3" fill="${u('sc')}"/><circle cx="298" cy="170" r="19" fill="none" stroke="#2c4a8a" stroke-width="9"/><circle class="ka-sc-slow" style="animation-duration:14s" cx="298" cy="170" r="19" fill="none" stroke="${G}" stroke-width="9" stroke-dasharray="40 80"/><circle cx="298" cy="170" r="19" fill="none" stroke="#6fa8ff" stroke-width="9" stroke-dasharray="30 90" stroke-dashoffset="-45"/><path d="M272 192H324" stroke="#9cc2ff" stroke-opacity=".5" stroke-width="2"/></g>
<rect x="142" y="106" width="116" height="102" rx="8" fill="#0a0f24" stroke="${BL}" stroke-width="3.5"/><rect x="148" y="112" width="104" height="90" rx="4" fill="${u('sc')}"/><rect x="148" y="112" width="104" height="90" fill="${u('ht')}" opacity=".09"/>${T(168, 144, 32, G, '6')}${['3', '8', '1'].map((d, i) => `<text class="ka-sc-n ka-sc-tk" x="190" y="144" font-size="32" fill="${G}" text-anchor="middle" style="animation-delay:${[0, -2.4, -1.2][i]}s;opacity:${i ? 0 : 1}">${d}</text>`).join('')}<g fill="#6fa8ff">${[16, 24, 12, 28].map((h, i) => `<rect x="${206 + i * 11}" y="${142 - h}" width="8" height="${h}" rx="1.5" opacity="${0.5 + i * 0.15}"/>`).join('')}</g><path d="M154 196L166 184L176 188L190 168L202 174L216 160L230 168L246 150V198H154Z" fill="${u('ar')}"/><path class="ka-sc-draw" pathLength="100" d="M154 196L166 184L176 188L190 168L202 174L216 160L230 168L246 150" fill="none" stroke="#cfe6ff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle class="ka-sc-pulse" cx="246" cy="150" r="3.5" fill="#fff"/>
<rect x="0" y="244" width="400" height="156" fill="${u('dk')}"/><path d="M0 244H400" stroke="#6fa8ff" stroke-width="3"/><rect x="120" y="262" width="160" height="12" rx="3" fill="#0a0f24" stroke="#6fa8ff" stroke-opacity=".5"/><path d="M128 268H272" stroke="#6fa8ff" stroke-opacity=".35" stroke-width="2" stroke-dasharray="4 4"/><rect x="316" y="238" width="22" height="24" rx="4" fill="#e9ebf5"/><path class="ka-sc-flt" d="M322 232Q318 224 324 218M332 232Q328 224 334 218" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/><path d="M62 244V214Q62 200 80 198" fill="none" stroke="#9cc2ff" stroke-width="3"/><circle cx="82" cy="198" r="8" fill="${G}"/>
<g class="ka-sc-br"><path d="M154 330Q156 278 200 272Q244 278 246 330Z" fill="${PD}"/><path d="M200 272Q184 292 190 330M200 272Q216 292 210 330" fill="none" stroke="#2a1a70" stroke-width="3"/><circle cx="200" cy="254" r="19" fill="#c98b5e"/><path d="M181 252A19 19 0 0 1 219 252Q200 238 181 252Z" fill="#1a1410"/><path d="M178 258A22 22 0 0 1 222 258" fill="none" stroke="#d7dae6" stroke-width="4"/><rect x="172" y="250" width="9" height="16" rx="4" fill="${BL}"/><rect x="219" y="250" width="9" height="16" rx="4" fill="${BL}"/><path d="M219 246A19 19 0 0 1 218 262" fill="none" stroke="#9cc2ff" stroke-width="2"/></g>
<g class="ka-sc-flt" style="animation-duration:4s"><rect x="86" y="96" width="38" height="24" rx="4" fill="#0b1330" stroke="${G}" stroke-width="2"/><path d="M92 112L100 104L106 108L118 100" fill="none" stroke="${G}" stroke-width="2"/></g>${sp(280, 100, 6, '#9cc2ff', 1.6)}${sp(64, 240, 5, '#fff', 0.4)}`,
]);

const tryouts = S('pages', 'tryouts', GR, (id, u) => [
  '',
  `<path d="M0 270H400" stroke="${GR}" stroke-opacity=".4" stroke-width="3"/><ellipse cx="196" cy="268" rx="62" ry="8" fill="#000" opacity=".4"/><g stroke="#d6ffe9" stroke-width="3.5" stroke-linecap="round">${[
    [150, 150],
    [136, 190],
    [150, 228],
  ]
    .map(
      ([x, y], i) =>
        `<path class="ka-sc-slx" style="animation-delay:${-i * 0.7}s" d="M${x - 44} ${y}H${x}"/>`,
    )
    .join(
      '',
    )}</g><g class="ka-sc-bob" style="animation-duration:1.6s"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path id="${id('r')}" d="M208 156L190 202M206 160L184 182L168 168M208 160L228 180L244 166M190 202L218 216L214 250L228 252M190 202L170 230L146 220" stroke="${GR}" stroke-width="16"/><path d="M208 156L190 202M206 160L184 182L168 168M208 160L228 180L244 166M190 202L218 216L214 250L228 252M190 202L170 230L146 220" stroke="#06120c" stroke-width="10"/></g><circle cx="214" cy="143" r="15" fill="${GR}"/><circle cx="214" cy="143" r="11" fill="#06120c"/><circle cx="226" cy="150" r="5" fill="${G}"/><path d="M226 150Q222 184 214 186" fill="none" stroke="${G}" stroke-width="2"/></g>${cone(100, 280, 30)}${cone(176, 290, 34)}${cone(256, 280, 30)}${cone(330, 290, 34)}<path d="M60 330H340" stroke="${GR}" stroke-opacity=".25" stroke-width="2"/>${sp(310, 130, 8, '#d6ffe9', 0.6)}${sp(80, 120, 6, '#fff', 1.7)}`,
]);

const staff = S('pages', 'staff', GR, (id, u) => [
  `<linearGradient id="${id('fl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17493a"/><stop offset="1" stop-color="#0a1411"/></linearGradient>${glowRect(id('lh'), '#d6ffe9')}`,
  `<path d="M0 58H400" stroke="#1e3a30" stroke-width="5"/>${[60, 140, 260, 340].map((x, i) => `<circle class="ka-sc-pulse" style="animation-delay:${-i}s" cx="${x}" cy="62" r="26" fill="${u('lh')}" opacity=".7"/>`).join('')}<g fill="#0c1a15" stroke="${GR}" stroke-opacity=".3">${Array.from({ length: 8 }, (_, i) => `<circle cx="${50 + i * 42}" cy="208" r="9"/><path d="M${34 + i * 42} 236Q${50 + i * 42} 214 ${66 + i * 42} 236Z"/>`).join('')}</g><rect x="20" y="232" width="360" height="18" rx="4" fill="#12271f" stroke="${GR}" stroke-opacity=".4" stroke-width="2"/><polygon points="-20,252 420,252 420,400 -20,400" fill="${u('fl')}"/><path d="M0 254H400" stroke="${GR}" stroke-width="3" stroke-opacity=".7"/><path d="M0 330H400M200 254L120 400M200 254L280 400" stroke="#fff" stroke-opacity=".1" stroke-width="2"/><ellipse cx="200" cy="318" rx="70" ry="9" fill="#000" opacity=".4"/>${fig(112, 292, 0.95, skinPal[2], G, '#15161c', { cls: 'ka-sc-br', rim: '#8dffc9', hair: '#0d0907', arms: ['M-13 -85L-17 -58', 'M13 -85L32 -96L54 -90'], extra: headset })}${fig(288, 292, 0.95, skinPal[0], '#e9ebf5', '#15161c', { cls: 'ka-sc-br', st: 'animation-delay:-1.4s', rim: '#8dffc9', hair: '#5a3a1a', arms: ['M-13 -85L-22 -64L-4 -60', 'M13 -85L22 -64L4 -60'], extra: `${headset}<rect x="-10" y="-70" width="20" height="14" rx="2" fill="#10171a" stroke="#8dffc9"/><path d="M-6 -66H4M-6 -62H0" stroke="#8dffc9" stroke-width="1.5"/>` })}${fig(200, 322, 1.3, skinPal[1], PD, '#15161c', { cls: 'ka-sc-br', st: 'animation-delay:-.7s', rim: '#8dffc9', arms: ['M-13 -85L-22 -66L-12 -58', 'M13 -85L24 -68L6 -60'], extra: `${headset}<g transform="translate(-4 -70) rotate(-6)"><rect x="-14" y="-16" width="28" height="36" rx="3" fill="#143a2c" stroke="${GR}" stroke-width="1.5"/><rect x="-11" y="-12" width="22" height="29" fill="#eefaf4"/><rect x="-6" y="-19" width="12" height="6" rx="2" fill="${G}"/><path class="ka-sc-draw" pathLength="100" d="M-8 -4L-5 -1L0 -8M-8 6L-5 9L0 2" fill="none" stroke="${GR}" stroke-width="2.2" stroke-linecap="round"/><path d="M4 -4H9M4 5H9" stroke="#0e6a47" stroke-width="2"/></g>` })}${sp(60, 150, 6, '#8dffc9', 0.5)}${sp(344, 140, 7, '#fff', 1.4)}${sp(330, 290, 5, G, 2.2)}`,
]);

const skills = S(
  'pages',
  'skills',
  GR,
  (id, u) => [
    `<radialGradient id="${id('n')}" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#b6ffe0"/><stop offset=".6" stop-color="#2fd08a"/><stop offset="1" stop-color="#0e6a47"/></radialGradient>${glowRect(id('ng'), GR)}`,
    (() => {
      const nodes = {
        a: [136, 264, 1],
        b: [116, 216, 1],
        c: [148, 172, 1],
        x: [264, 264, 1],
        y: [284, 216, 1],
        z: [252, 172, 0],
        t: [200, 126, 0],
      };
      const chains = [
        ['a', 'b', 'c', 't'],
        ['x', 'y', 'z', 't'],
      ];
      const ed = chains
        .map(ch =>
          ch
            .slice(1)
            .map((n, i) => {
              const [x1, y1, l1] = nodes[ch[i]];
              const [x2, y2, l2] = nodes[n];
              const d = `M${x1} ${y1}L${x2} ${y2}`;
              return l1 && l2
                ? `<path d="${d}" stroke="${GR}" stroke-opacity=".35" stroke-width="9" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#8dffc9" stroke-width="3" stroke-linecap="round"/><path class="ka-sc-flow" d="M${x1} ${y1}L${x2} ${y2}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`
                : `<path d="${d}" stroke="${GR}" stroke-opacity=".35" stroke-width="3" stroke-dasharray="4 6"/>`;
            })
            .join(''),
        )
        .join('');
      const order = { a: 0, b: 1, c: 2, x: 0, y: 1, z: 2, t: 3 };
      const nd = Object.entries(nodes)
        .map(([k, [x, y, on]]) => {
          const r = k === 't' ? 22 : 16;
          return `<g transform="translate(${x} ${y})">${on ? `<circle class="ka-sc-pulse" style="animation-delay:${-order[k] * 0.8}s" r="${r * 2.1}" fill="${u('ng')}"/>` : ''}<polygon points="${hex(r + 4)}" fill="#0b1a14" stroke="${on ? '#8dffc9' : GR}" stroke-opacity="${on ? 1 : 0.45}" stroke-width="3"/><polygon points="${hex(r - 2)}" fill="${on ? u('n') : '#14261f'}"/>${on ? `<path d="M${-r * 0.4} ${r * 0.2}L0 ${-r * 0.3}L${r * 0.4} ${r * 0.2}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="M0 -8L2.4 -2.5L8 -2L3.8 2L5 8L0 5L-5 8L-3.8 2L-8 -2L-2.4 -2.5Z" fill="${GR}" opacity=".55"/>`}</g>`;
        })
        .join('');
      const limbs =
        'M200 262L188 282L190 304M200 262L214 282L212 304M200 262V222M200 232L186 208L188 180M200 232L214 208L212 180';
      return `<g fill="none" stroke="${GR}" stroke-opacity=".35" stroke-width="2.5"><path d="M150 340V186H250V340"/><path d="M164 186A36 36 0 0 0 236 186" stroke-dasharray="5 5"/><path d="M60 340V290A140 140 0 0 1 340 290V340"/><path d="M20 340H380"/></g><ellipse cx="200" cy="306" rx="52" ry="8" fill="#000" opacity=".4"/><g class="ka-sc-bob" style="animation-duration:3.6s"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${limbs}" stroke="${GR}" stroke-width="21"/><path d="${limbs}" stroke="#06120c" stroke-width="15"/></g><circle cx="200" cy="208" r="13" fill="${GR}"/><circle cx="200" cy="208" r="10" fill="#06120c"/>${ball(200, 166, 12)}</g>${ed}${nd}${sp(70, 120, 7, '#8dffc9', 0.5)}${sp(336, 112, 6, '#fff', 1.4)}${sp(340, 270, 5, '#8dffc9', 2.2)}${sp(60, 270, 6, '#fff', 0.9)}`;
    })(),
  ],
  { gy: 200 },
);

const gear = S('pages', 'gear', GR, (id, u) => [
  `<linearGradient id="${id('bn')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17493a"/><stop offset="1" stop-color="#0a1914"/></linearGradient>`,
  `<path d="M40 52H360" stroke="${GR}" stroke-opacity=".5" stroke-width="3"/><g transform="translate(148 62) scale(.62)"><g class="ka-sc-sway" style="animation-duration:4.6s">${hanger}${jersey(PD, G, 11, 34)}</g></g><g transform="translate(252 62) scale(.62)"><g class="ka-sc-sway" style="animation-delay:-1.8s;animation-duration:4.2s">${hanger}${jersey(G, PD, 24, 34)}</g></g><polygon points="52,318 104,108 346,108 304,318" fill="${u('bn')}" stroke="${GR}" stroke-opacity=".6" stroke-width="2.5"/><path d="M78 214H325M66 266H316" stroke="${GR}" stroke-opacity=".18" stroke-width="2"/><ellipse cx="190" cy="294" rx="110" ry="9" fill="#000" opacity=".35"/><g class="ka-sc-flt" style="animation-duration:4.4s"><g transform="translate(124 180) rotate(-8)">${shoe(PD, G, '#fff')}</g></g><g class="ka-sc-flt" style="animation-delay:-1.6s;animation-duration:4s"><g transform="translate(98 228) scale(1.5)">${shoe('#f4f4f8', GR)}</g></g><g class="ka-sc-flt" style="animation-delay:-.8s;animation-duration:3.6s"><path d="M96 136Q142 112 210 126L206 150Q142 134 100 160Z" fill="${PD}"/><path d="M99 141Q142 120 209 137" fill="none" stroke="${G}" stroke-width="4"/><path d="M106 139Q142 118 196 130" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.5"/></g><g class="ka-sc-spin" style="animation-duration:16s">${ball(264, 150, 34)}</g><g class="ka-sc-flt" style="animation-delay:-2.4s;animation-duration:3.8s"><path d="M252 232V256A24 10 0 0 0 300 256V232Z" fill="${PD}"/><ellipse cx="276" cy="232" rx="24" ry="10" fill="${P}"/><ellipse cx="276" cy="232" rx="17" ry="6" fill="#1c1342"/><path d="M252 246A24 10 0 0 0 300 246" fill="none" stroke="${G}" stroke-width="4"/></g><g class="ka-sc-flt" style="animation-delay:-.4s;animation-duration:3.4s"><path d="M244 262V284A24 10 0 0 0 292 284V262Z" fill="#e9ebf5"/><ellipse cx="268" cy="262" rx="24" ry="10" fill="#fff"/><ellipse cx="268" cy="262" rx="17" ry="6" fill="#9aa0b8"/><path d="M244 276A24 10 0 0 0 292 276" fill="none" stroke="${GR}" stroke-width="4"/></g>${sp(70, 150, 7, '#8dffc9', 0.5)}${sp(338, 110, 8, '#fff', 1.4)}${sp(330, 290, 5, G, 2.1)}${sp(60, 280, 5, '#fff', 0.9)}`,
]);

const jerseys = S('pages', 'jerseys', GR, (id, u) => [
  '',
  `<path d="M30 112H370" stroke="${GR}" stroke-opacity=".28" stroke-width="10" stroke-linecap="round"/><path d="M30 112H370" stroke="#8dffc9" stroke-width="3" stroke-linecap="round"/>${[
    [134, PD, G, '11', 0, 0.9],
    [266, '#e9ebf5', PD, '34', 1.6, 0.9],
    [200, G, '#2a1a6a', '24', 0.8, 1],
  ]
    .map(
      ([x, f1, f2, n, d, s]) =>
        `<g transform="translate(${x} ${130 + (x === 200 ? 12 : 0)}) scale(${s})"><g class="ka-sc-sway" style="animation-delay:${-d}s;animation-duration:4.4s">${hanger}${jersey(f1, f2, n)}</g></g>`,
    )
    .join(
      '',
    )}${sp(64, 190, 7, '#8dffc9', 0.5)}${sp(338, 240, 8, '#fff', 1.2)}${sp(80, 290, 5, '#8dffc9', 2)}${sp(330, 150, 5, '#fff', 0.2)}`,
]);

/* The pieces of the Week, Team and Shop scenes that are basketball's: the clipboard's court and its hoop, the ball
   (run up the play, held up on a finger, racked in the shop's crate), the sleeveless top on the busts and the hanger,
   and the shoe. Another sport's pictures (views/sportArt.js) build the same three scenes with its own ball, field and
   kit in their place (sectionScenes). */
const HOOPS = {
  board: `<g fill="none" stroke="${P}" stroke-width="2.2"><path d="M130 124H270V296H130Z"/><rect x="172" y="124" width="56" height="62"/><circle cx="200" cy="186" r="22"/><path d="M136 124V150A64 64 0 0 0 264 150V124"/><path d="M176 296A24 24 0 0 1 224 296"/><path d="M188 130H212" stroke-width="3.5"/></g><circle cx="200" cy="140" r="6" fill="none" stroke="#e8742a" stroke-width="2.6"/>`,
  ball,
  trick: 'ka-sc-spin',
  top: fill =>
    `<path d="M-26 22H26Q36 60 33 270H-33Q-36 60 -26 22Z" fill="${fill}"/><path d="M-26 22Q-35 60 -33 160M26 22Q35 60 33 160M-14 20Q0 40 14 20" fill="none" stroke="${G}" stroke-width="4" stroke-linecap="round"/>`,
  shirt: jersey,
  shoe: (c1, c2) => shoe(c1, c2),
};

/* What the other sports wear where basketball wears a sleeveless top and sneakers: a shirt with sleeves on the Team
   busts (over shoulder pads, striped at the arm, for football) and on the Shop's hanger, and a cleat. */
// A bust's shirt with sleeves over his arms, the right one raised where he holds the ball up.
const sleevedTop = pads => (fill, raised) => {
  const out = pads ? 56 : 50,
    foot = pads ? 64 : 60,
    sleeve = side =>
      `<path d="M${side * 26} 21Q${side * (out - 8)} 18 ${side * out} 40L${side * (out - 2)} ${foot}H${side * 28}Z" fill="${fill}"/>`,
    cuff = side => `<path d="M${side * (out - 3)} ${foot - 3}H${side * 29}" stroke="${G}" stroke-width="4"/>`,
    stripes = side =>
      pads
        ? `<path d="M${side * (out - 2)} ${foot - 16}H${side * 30}M${side * (out - 2)} ${foot - 9}H${side * 30}" stroke="${G}" stroke-width="3"/>`
        : '',
    held = `<path d="M31 40L29 12" stroke="${fill}" stroke-width="${pads ? 28 : 22}" stroke-linecap="round"/><path d="M${pads ? 16 : 19} 16H${pads ? 42 : 39}" stroke="${G}" stroke-width="4"/>`,
    right = raised ? held : `${sleeve(1)}${cuff(1)}${stripes(1)}`;
  return `${sleeve(-1)}${cuff(-1)}${stripes(-1)}${right}<path d="M-26 22H26Q36 60 33 270H-33Q-36 60 -26 22Z" fill="${fill}"/><path d="M-14 20Q0 ${pads ? 40 : 32} 14 20" fill="none" stroke="${G}" stroke-width="4" stroke-linecap="round"/>`;
};
// The shirt on the hanger with sleeves: football's striped at the arm and numbered large, the plain one with a round collar.
const sleevedShirt =
  stripes =>
  (fill, trim, num, fs = 36) =>
    `<path d="M-32 0L-18 0Q0 ${stripes ? 24 : 16} 18 0L32 0L64 20L54 46L42 38L42 118L-42 118L-42 38L-54 46L-64 20Z" fill="${fill}"/><path d="M-30 6Q-12 60 -8 118M30 6Q12 60 8 118" stroke="#000" stroke-opacity=".12" stroke-width="10" fill="none"/><path d="M-18 0Q0 ${stripes ? 24 : 16} 18 0M64 20L54 46M-64 20L-54 46" fill="none" stroke="${trim}" stroke-width="4" stroke-linecap="round"/>${stripes ? `<path d="M48 11L39 33M56 15L47 38M-48 11L-39 33M-56 15L-47 38" stroke="${trim}" stroke-width="3"/>` : ''}<path d="M-42 116H42" stroke="${trim}" stroke-width="5"/>${T(0, 78, stripes ? fs + 6 : fs, trim, num)}`;
// The shoe with studs under it.
const cleat = (c1, c2) =>
  `${shoe(c1, c2)}<path d="M14 48V53M32 48V53M64 48V53M86 48V53" stroke="#c9ccd6" stroke-width="5" stroke-linecap="round"/>`;
const WEAR = {
  pads: { top: sleevedTop(true), shirt: sleevedShirt(true), shoe: cleat },
  sleeves: { top: sleevedTop(false), shirt: sleevedShirt(false), shoe: cleat },
};

/** The Week, Team and Shop scenes with a sport's pieces in basketball's place: `key` (each scene's key gets it as a
 *  suffix, in its root's class and its ids), `board` (the clipboard's field, markup), `ball(x, y, r)` (markup),
 *  `trick` (the class that moves the ball held up) and `wear` ('pads' or 'sleeves': its kit). Given none of them, it
 *  draws basketball's. */
export const sectionScenes = ({ key, wear, ...pieces } = {}) => {
  const kit = { ...HOOPS, ...WEAR[wear], ...pieces, key: k => (key ? `${k}-${key}` : k) };
  return { week: weekScene(kit), team: teamScene(kit), shop: shopScene(kit) };
};
const { week, team, shop } = sectionScenes();
export const sections = { week, team, season, shop };
export const pages = {
  overview,
  prep,
  gameday,
  roster,
  locker,
  journal,
  bracket,
  standings,
  data,
  tryouts,
  staff,
  skills,
  gear,
  jerseys,
};
