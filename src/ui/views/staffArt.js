// The Staff page's own art (views/staff.js): the three assistant coaches' portraits, drawn in the players' portrait
// style (ui/avatar.js) but in a coach's polo and with the tools of the role, and the Nutrition plan's scene, the one
// upgrade no prep session's drawing shows. Like the drawings (ui/drawings), the art keeps its own colours in every
// theme, is decoration only (aria-hidden, never focusable), holds no words, and is hidden in high contrast and forced
// colours (a11y.css). Nothing here moves. No DOM.

const INK = '#1a1210',
  HEADSET = '#d7dae6',
  CUP = '#2a2d3a',
  GOLD = '#f5b82e';

// Each coach: skin, its shade, hair, the polo and its trim, and the rim light (the role's session colour).
const COACHES = {
  development: { skin: '#8d5a3b', shade: '#6f452c', hair: '#17110d', polo: '#5b2fd6', trim: GOLD, rim: '#ff9f1c' },
  recovery: { skin: '#f1c9a5', shade: '#d3a482', hair: '#6b4324', polo: '#0f9c84', trim: '#d6fff6', rim: '#19c3a3' },
  culture: { skin: '#c98b5e', shade: '#a56c44', hair: '#20180f', polo: '#f5b82e', trim: '#3a2a05', rim: '#ff5fa2' },
}; // prettier-ignore

// The hair, behind the head and over it. A fade, a ponytail and curls.
const HAIR = {
  development: c => ({
    back: '',
    front: `<path d="M38 50Q37 28 60 27Q83 28 82 50Q78 39 60 38Q42 39 38 50Z" fill="${c.hair}"/>`,
  }),
  recovery: c => ({
    back: `<path d="M78 40Q100 44 94 76Q92 88 84 92Q90 74 80 58Z" fill="${c.hair}"/><ellipse cx="60" cy="50" rx="25" ry="24" fill="${c.hair}"/>`,
    front: `<path d="M37 56Q36 30 60 29Q84 30 83 56Q80 42 66 39Q52 46 37 56Z" fill="${c.hair}"/>`,
  }),
  culture: c => ({
    back: `<g fill="${c.hair}">${[
      [38, 44],
      [44, 33],
      [55, 27],
      [66, 27],
      [77, 33],
      [83, 44],
      [60, 34],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.5"/>`)
      .join('')}</g>`,
    front: `<path d="M40 49Q48 38 60 38Q72 38 80 49Q72 43 60 43Q48 43 40 49Z" fill="${c.hair}"/>`,
  }),
};

// What each coach carries: a headset and a whistle, a medic's cross, a headset and a clipboard pin.
const headset = c =>
  `<path d="M36 56A24 27 0 0 1 84 56" fill="none" stroke="${HEADSET}" stroke-width="3.4" stroke-linecap="round"/><rect x="30" y="50" width="9" height="19" rx="4.5" fill="${CUP}" stroke="${c.rim}" stroke-width="1.6"/><path d="M34 69Q34 84 49 83" fill="none" stroke="${HEADSET}" stroke-width="2.2" stroke-linecap="round"/><circle cx="50" cy="83" r="3" fill="${GOLD}"/>`;
const GEAR = {
  development: c =>
    `${headset(c)}<path d="M45 99L60 121L75 99" fill="none" stroke="${GOLD}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><rect x="53" y="119" width="15" height="8" rx="3" fill="${HEADSET}"/><circle cx="55" cy="123" r="5" fill="${HEADSET}"/><circle cx="55" cy="123" r="2" fill="${CUP}"/>`,
  recovery: () =>
    `<rect x="76" y="108" width="20" height="20" rx="4" fill="#fff"/><path d="M86 112V124M80 118H92" stroke="#0f9c84" stroke-width="4" stroke-linecap="round"/>`,
  culture: c =>
    `${headset(c)}<path d="M84 110l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#fff"/>`,
};

// One coach's portrait, cut at the shoulders: a 120 × 132 drawing that stands on the foot of its box. An unknown key
// gives ''.
export function coachBust(key) {
  const c = COACHES[key];
  if (!c) return '';
  const hair = HAIR[key](c);
  return (
    `<svg class="sf-bust" viewBox="0 0 120 132" aria-hidden="true" focusable="false">${hair.back}` +
    `<path d="M4 132C8 106 30 97 60 97S112 106 116 132Z" fill="${c.polo}"/>` +
    `<path d="M104 112Q112 120 114 132" fill="none" stroke="${c.rim}" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>` +
    `<rect x="51" y="78" width="18" height="26" rx="6" fill="${c.shade}"/>` +
    `<path d="M43 98L60 115L50 122L38 102Z" fill="${c.trim}"/><path d="M77 98L60 115L70 122L82 102Z" fill="${c.trim}"/><path d="M60 115V132" stroke="#000" stroke-opacity=".28" stroke-width="2"/>` +
    `<ellipse cx="38" cy="62" rx="4" ry="6" fill="${c.shade}"/><ellipse cx="82" cy="62" rx="4" ry="6" fill="${c.shade}"/><ellipse cx="60" cy="60" rx="22" ry="27" fill="${c.skin}"/>` +
    `${hair.front}<path d="M78 40A22 27 0 0 1 81 72" fill="none" stroke="${c.rim}" stroke-width="2" stroke-linecap="round" opacity=".8"/>` +
    `<path d="M46 53q5-3 10 0M64 53q5-3 10 0" stroke="${c.hair}" stroke-width="2.6" fill="none" stroke-linecap="round"/><ellipse cx="51.5" cy="60" rx="2.6" ry="3" fill="${INK}"/><ellipse cx="68.5" cy="60" rx="2.6" ry="3" fill="${INK}"/>` +
    `<path d="M60 62q-3 7 0 9" stroke="${c.shade}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M51 76q9 7 18 0" stroke="#4a2a22" stroke-width="2.4" fill="none" stroke-linecap="round"/>` +
    `${GEAR[key](c)}</svg>`
  );
}

// The Nutrition plan's scene, in the prep sessions' frame (a dark floor, the colour's glow, halftone and light bands):
// a bottle in the team's purple, a bowl of greens, an apple and the bolt of the energy it gives. A 400 × 400 drawing
// that crops to fill its box, in the drawings' own box (.ka-art), so every rule that hides or holds a drawing reaches
// it. The page shows one copy, so its ids are its own.
const LIME = '#7bd94a';
export const nutritionArt = () =>
  `<span class="ka-art ka-art-staff" aria-hidden="true"><svg class="ka" focusable="false" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>` +
  `<linearGradient id="sf-nu-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d1e27"/><stop offset="1" stop-color="#0e0f13"/></linearGradient>` +
  `<radialGradient id="sf-nu-gl" cx=".5" cy=".52" r=".62"><stop offset="0" stop-color="${LIME}" stop-opacity=".6"/><stop offset=".55" stop-color="${LIME}" stop-opacity=".16"/><stop offset="1" stop-color="${LIME}" stop-opacity="0"/></radialGradient>` +
  `<pattern id="sf-nu-dt" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.3" fill="${LIME}"/></pattern>` +
  `<linearGradient id="sf-nu-tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23401a"/><stop offset="1" stop-color="#0c140a"/></linearGradient></defs>` +
  `<rect width="400" height="400" fill="url(#sf-nu-bg)"/><rect width="400" height="400" fill="url(#sf-nu-dt)" opacity=".13"/><rect width="400" height="400" fill="url(#sf-nu-gl)"/>` +
  `<g fill="#fff" opacity=".045"><polygon points="60,0 150,0 20,400 -70,400"/><polygon points="250,0 300,0 170,400 120,400"/><polygon points="360,0 460,0 330,400 230,400"/></g>` +
  `<polygon points="0,278 400,278 400,400 0,400" fill="url(#sf-nu-tb)"/><path d="M0 278H400" stroke="${LIME}" stroke-width="3" stroke-opacity=".7"/>` +
  // the bottle, the bowl, the apple and the bolt, drawn large and set in the band a wide tile shows
  `<g transform="translate(236 208) scale(.74) translate(-200 -208)"><ellipse cx="104" cy="300" rx="44" ry="8" fill="#000" opacity=".4"/><rect x="72" y="150" width="64" height="150" rx="16" fill="#5b2fd6"/><rect x="72" y="150" width="22" height="150" rx="11" fill="#7c4dff"/><rect x="72" y="204" width="64" height="34" fill="${GOLD}"/><path d="M96 214l-8 12h9l-4 9 12-13h-9z" fill="#3a2a05"/><rect x="82" y="124" width="44" height="30" rx="7" fill="${CUP}"/><rect x="96" y="104" width="16" height="24" rx="5" fill="${HEADSET}"/><path d="M128 162V290" stroke="#fff" stroke-opacity=".25" stroke-width="4" stroke-linecap="round"/>` +
  `<ellipse cx="218" cy="318" rx="92" ry="10" fill="#000" opacity=".4"/><g><circle cx="176" cy="238" r="24" fill="#3fae3a"/><circle cx="214" cy="226" r="28" fill="#58c84a"/><circle cx="256" cy="238" r="24" fill="#3fae3a"/><circle cx="196" cy="246" r="13" fill="#ff4d5e"/><circle cx="240" cy="248" r="11" fill="#ff7a2f"/><ellipse cx="220" cy="244" rx="12" ry="9" fill="#fff"/><circle cx="220" cy="244" r="5" fill="${GOLD}"/><path d="M160 232q8-14 20-12M246 214q14-2 20 10" stroke="#b6ffa0" stroke-width="3" fill="none" stroke-linecap="round"/></g><path d="M132 250H304Q300 316 218 318Q136 316 132 250Z" fill="#f4f4f8"/><path d="M132 250H304Q303 264 298 276H138Q133 264 132 250Z" fill="${LIME}"/><path d="M286 262Q282 300 250 312" stroke="#000" stroke-opacity=".12" stroke-width="10" fill="none" stroke-linecap="round"/>` +
  `<ellipse cx="322" cy="302" rx="30" ry="6" fill="#000" opacity=".4"/><path d="M322 250C300 236 284 252 288 274C292 296 310 304 322 298C334 304 352 296 356 274C360 252 344 236 322 250Z" fill="#ff4d5e"/><path d="M304 262Q300 276 308 288" stroke="#fff" stroke-opacity=".4" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M322 250Q322 238 330 232" stroke="#3a2a05" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M330 236Q346 226 354 238Q340 246 330 236Z" fill="${LIME}"/>` +
  `<path d="M300 96L262 164H292L276 214L332 138H300L318 96Z" fill="${GOLD}"/><path d="M300 96L262 164H292L276 214" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linejoin="round"/></g>` +
  `<g fill="#fff"><path d="M176 120l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" opacity=".85"/><path d="M352 190l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" opacity=".7"/><path d="M52 110l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" opacity=".6"/></g></svg></span>`;
