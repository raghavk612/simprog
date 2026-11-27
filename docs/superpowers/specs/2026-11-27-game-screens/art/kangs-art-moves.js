(function () {
  const A = (window.KANGS_ART = window.KANGS_ART || {
    css: '',
    sections: {},
    pages: {},
    sessions: {},
    moves: {},
  });
  A.moves = A.moves || {};
  const f = n => +n.toFixed(1);
  const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mixc = (a, b, t) => {
    const x = hx(a),
      y = hx(b);
    return (
      '#' +
      x
        .map((v, i) =>
          Math.round(v + (y[i] - v) * t)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    );
  };
  const lite = (c, t) => mixc(c, '#ffffff', t);
  const dark = (c, t) => mixc(c, '#000000', t);
  const SK = ['#f2c79b', '#c98e5a', '#8d5a36', '#e1ac78', '#6b4226'];
  const OPP = { jc: '#e9ebf5', tr: '#454b78', sh: '#c6cadf' };
  const GOLD = '#f5b82e';
  let CSS = `
.ka{display:block}
.ka-a{transform-box:fill-box;transform-origin:50% 50%}
.ka-l{fill:none;stroke-linecap:round;stroke-linejoin:round}
.ka-n{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-weight:800}
.ka-sh{animation:ka-sh 6s ease-in-out infinite}
.ka-tw{animation:ka-tw 3s ease-in-out infinite}
.ka-tw2{animation:ka-tw 3.7s ease-in-out -1.2s infinite}
@keyframes ka-sh{0%{transform:translateX(0);opacity:0}6%{opacity:.55}26%{transform:translateX(250px);opacity:0}100%{transform:translateX(250px);opacity:0}}
@keyframes ka-tw{0%,100%{opacity:1}50%{opacity:.25}}
@media (prefers-reduced-motion: reduce){.ka * { animation: none !important; }}
`;

  /* ---------- animation helpers ---------- */
  /* elements that are hidden (or dimmed) in the still frame used for reduced motion */
  const HIDE = {
    'corner-la': 0,
    'stepback-gh0': 0,
    'stepback-gh1': 0,
    'stepback-dr': 0,
    'fadeaway-la': 0,
    'euro-ru': 0,
    'alley-ld': 0,
    'hook-ha': 0,
    'spin-lu': 0,
    'catch-ca': 0,
    'pullup-ru': 0,
    'drive-d0': 0,
    'drive-d1': 0,
    'floater-ru': 0,
    'roll-h0': 0,
    'roll-sc': 0.3,
  };
  const anim = (key, id, pts, o = {}) => {
    if (HIDE[`${key}-${id}`] !== undefined) o = { ...o, hide: HIDE[`${key}-${id}`] };
    const name = `ka-${key}-${id}`,
      dur = o.dur || 4,
      base = o.base || [0, 0];
    const used = new Set();
    pts.forEach(p => Object.keys(p).forEach(k => used.add(k)));
    const tr = ['x', 'y'].some(k => used.has(k)),
      ro = used.has('r'),
      sc = ['s', 'sx', 'sy'].some(k => used.has(k));
    const cur = { x: 0, y: 0, o: 1, r: 0, sx: 1, sy: 1, so: 100 };
    const list = pts[0].t === 0 ? pts : [{ t: 0 }, ...pts];
    const frames = list.map(p => {
      if (p.x !== undefined) cur.x = p.x - base[0];
      if (p.y !== undefined) cur.y = p.y - base[1];
      if (p.o !== undefined) cur.o = p.o;
      if (p.r !== undefined) cur.r = p.r;
      if (p.s !== undefined) cur.sx = cur.sy = p.s;
      if (p.sx !== undefined) cur.sx = p.sx;
      if (p.sy !== undefined) cur.sy = p.sy;
      if (p.so !== undefined) cur.so = p.so;
      const parts = [];
      if (tr || ro || sc)
        parts.push(
          `transform:${tr ? `translate(${f(cur.x)}px,${f(cur.y)}px)` : ''}${ro ? ` rotate(${f(cur.r)}deg)` : ''}${sc ? ` scale(${f(cur.sx)},${f(cur.sy)})` : ''}`,
        );
      if (used.has('o')) parts.push(`opacity:${f(cur.o)}`);
      if (used.has('so')) parts.push(`stroke-dashoffset:${f(cur.so)}`);
      return `${f(p.t)}%{${parts.join(';')}}`;
    });
    if (list[list.length - 1].t < 100) frames.push(frames[frames.length - 1].replace(/^[\d.]+%/, '100%'));
    CSS += `.${name}{animation:${name} ${dur}s ${o.ease || 'ease-in-out'} infinite${o.origin ? `;transform-origin:${o.origin}` : ''}}@keyframes ${name}{${frames.join('')}}\n`;
    return `class="ka-a ${name}"${o.hide !== undefined ? ` opacity="${o.hide}"` : ''}`;
  };
  const win = (wins, lo = 0, hi = 1, g = 1.6) => {
    const out = [];
    const inZero = wins.some(w => w[0] <= 0);
    out.push({ t: 0, o: inZero ? hi : lo });
    wins.forEach(([a, b]) => {
      if (a > 0) out.push({ t: a - g, o: lo }, { t: a, o: hi });
      if (b < 100) out.push({ t: b, o: hi }, { t: b + g, o: lo });
    });
    return out.sort((p, q) => p.t - q.t);
  };
  const arcPts = (t0, t1, a, b, pk, n = 10, r0, r1) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n;
      const p = {
        t: f(t0 + (t1 - t0) * u),
        x: a[0] + (b[0] - a[0]) * u,
        y: a[1] + (b[1] - a[1]) * u - 4 * pk * u * (1 - u),
      };
      if (r0 !== undefined) p.r = r0 + (r1 - r0) * u;
      return p;
    });
  const onArc = (a, b, pk, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * pk * u * (1 - u)];
  const quad = (a, b, pk) =>
    `M${f(a[0])} ${f(a[1])}Q${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2 - 2 * pk)} ${f(b[0])} ${f(b[1])}`;

  /* ---------- figures ---------- */
  const J = (h, n, p, ll, rl, la, ra) => ({ h, n, p, ll, rl, la, ra });
  const POSE = {
    load: J(
      [0, -52],
      [0, -43],
      [-3, -25],
      [
        [7, -14],
        [3, 0],
      ],
      [
        [3, -13],
        [-5, 0],
      ],
      [
        [6, -34],
        [11, -40],
      ],
      [
        [4, -35],
        [10, -43],
      ],
    ),
    shot: J(
      [2, -61],
      [1, -52],
      [-1, -33],
      [
        [4, -20],
        [1, -8],
      ],
      [
        [-2, -19],
        [-6, -10],
      ],
      [
        [6, -56],
        [7, -65],
      ],
      [
        [7, -62],
        [10, -73],
      ],
    ),
    fade: J(
      [-9, -58],
      [-5, -49],
      [3, -31],
      [
        [11, -22],
        [17, -13],
      ],
      [
        [8, -19],
        [10, -8],
      ],
      [
        [1, -53],
        [2, -61],
      ],
      [
        [1, -60],
        [7, -72],
      ],
    ),
    layup: J(
      [2, -62],
      [1, -53],
      [-2, -34],
      [
        [10, -38],
        [6, -25],
      ],
      [
        [-1, -19],
        [-4, -4],
      ],
      [
        [8, -48],
        [11, -56],
      ],
      [
        [7, -66],
        [12, -78],
      ],
    ),
    dunk: J(
      [0, -58],
      [0, -49],
      [-6, -32],
      [
        [-10, -22],
        [-13, -10],
      ],
      [
        [-3, -20],
        [-8, -6],
      ],
      [
        [-8, -53],
        [-14, -60],
      ],
      [
        [8, -50],
        [15, -43],
      ],
    ),
    up: J(
      [0, -57],
      [0, -48],
      [0, -30],
      [
        [2, -18],
        [1, -6],
      ],
      [
        [-3, -17],
        [-5, -5],
      ],
      [
        [-3, -59],
        [-1, -71],
      ],
      [
        [3, -59],
        [1, -71],
      ],
    ),
    pass: J(
      [0, -57],
      [0, -48],
      [0, -29],
      [
        [3, -15],
        [5, 0],
      ],
      [
        [-3, -15],
        [-6, 0],
      ],
      [
        [6, -52],
        [12, -60],
      ],
      [
        [7, -50],
        [13, -58],
      ],
    ),
    hookA: J(
      [-2, -54],
      [-3, -45],
      [-1, -26],
      [
        [9, -14],
        [11, 0],
      ],
      [
        [-6, -14],
        [-11, 0],
      ],
      [
        [2, -37],
        [6, -34],
      ],
      [
        [-4, -35],
        [3, -30],
      ],
    ),
    hookR: J(
      [-3, -57],
      [-2, -47],
      [0, -28],
      [
        [9, -14],
        [12, 0],
      ],
      [
        [-7, -14],
        [-11, 0],
      ],
      [
        [8, -48],
        [17, -52],
      ],
      [
        [-2, -58],
        [3, -69],
      ],
    ),
    run: J(
      [3, -56],
      [2, -47],
      [0, -29],
      [
        [12, -26],
        [10, -12],
      ],
      [
        [-8, -16],
        [-18, -8],
      ],
      [
        [8, -36],
        [13, -26],
      ],
      [
        [-6, -40],
        [-12, -34],
      ],
    ),
    dribble: J(
      [2, -51],
      [1, -42],
      [-2, -25],
      [
        [8, -14],
        [6, 0],
      ],
      [
        [-4, -13],
        [-9, 0],
      ],
      [
        [7, -33],
        [14, -24],
      ],
      [
        [-5, -36],
        [-10, -30],
      ],
    ),
    spin: J(
      [0, -55],
      [0, -46],
      [0, -28],
      [
        [3, -14],
        [4, 0],
      ],
      [
        [-3, -14],
        [-5, 0],
      ],
      [
        [6, -40],
        [10, -36],
      ],
      [
        [5, -37],
        [11, -32],
      ],
    ),
    contest: J(
      [0, -56],
      [0, -47],
      [0, -28],
      [
        [5, -14],
        [6, 0],
      ],
      [
        [-4, -14],
        [-6, 0],
      ],
      [
        [5, -58],
        [6, -71],
      ],
      [
        [-4, -40],
        [-8, -32],
      ],
    ),
    hold: J(
      [0, -57],
      [0, -48],
      [0, -29],
      [
        [6, -15],
        [8, 0],
      ],
      [
        [-6, -15],
        [-8, 0],
      ],
      [
        [5, -40],
        [-3, -40],
      ],
      [
        [-5, -40],
        [3, -39],
      ],
    ),
    catchP: J(
      [0, -56],
      [0, -47],
      [0, -28],
      [
        [6, -14],
        [3, 0],
      ],
      [
        [-3, -14],
        [-6, 0],
      ],
      [
        [7, -40],
        [14, -44],
      ],
      [
        [5, -39],
        [13, -47],
      ],
    ),
    scoop: J(
      [5, -60],
      [3, -51],
      [-1, -32],
      [
        [10, -36],
        [8, -24],
      ],
      [
        [-3, -19],
        [-6, -5],
      ],
      [
        [-6, -50],
        [-12, -56],
      ],
      [
        [10, -58],
        [16, -66],
      ],
    ),
  };
  const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const poly = a => a.map((q, i) => (i ? 'L' : 'M') + Math.round(q[0]) + ' ' + Math.round(q[1])).join('');
  const fig = (j, o = {}) => {
    const mono = o.mono;
    const sk = mono || o.sk || SK[0],
      jc = mono || o.jc || '#6a3df0',
      tr = mono || o.tr || GOLD,
      sh = mono || o.sh || '#4a24b8',
      hr = mono || o.hr || '#2a1a14';
    const { h, n, p } = j;
    const legs = [j.rl, j.ll],
      arms = [j.ra, j.la];
    const dx = p[0] - n[0],
      dy = p[1] - n[1],
      L = Math.hypot(dx, dy),
      px = -dy / L,
      py = dx / L;
    const T = [
      [n[0] + px * 6.8, n[1] + py * 6.8],
      [n[0] - px * 6.8, n[1] - py * 6.8],
      [p[0] - px * 5.8, p[1] - py * 5.8],
      [p[0] + px * 5.8, p[1] + py * 5.8],
    ];
    return (
      `<g class="ka-l"><path d="${legs.map(l => poly([p, l[0], l[1]])).join('')}" stroke="${sk}" stroke-width="5.4"/>` +
      `<path d="${legs.map(l => poly([p, mid(p, l[0], 0.62)])).join('')}" stroke="${sh}" stroke-width="9"/>` +
      `<path d="${legs.map(l => poly([l[1], [l[1][0] + 5.5, l[1][1] + 0.3]])).join('')}" stroke="${mono || '#fff'}" stroke-width="4.2"/></g>` +
      `<path d="${poly(T)}Z" fill="${jc}" stroke="${tr}" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<g class="ka-l"><path d="${arms.map(a => poly([n, a[0], a[1]])).join('')}M${h[0]} ${h[1]}L${n[0]} ${n[1]}" stroke="${sk}" stroke-width="4.6"/>` +
      `<path d="${arms.map(a => poly([n, mid(n, a[0], 0.55)])).join('')}" stroke="${jc}" stroke-width="6.4"/></g>` +
      `<circle cx="${h[0]}" cy="${h[1]}" r="5.6" fill="${sk}"/><path d="M${f(h[0] - 5.6)} ${h[1]}a5.6 5.6 0 0 1 11.2 0z" fill="${hr}"/>`
    );
  };
  const pl = (j, x, y, o = {}, cls = '', sx = 1, sc = 1, rot = 0) =>
    `<g ${cls}><g transform="translate(${x} ${y})${rot ? ` rotate(${rot})` : ''} scale(${f(sx * sc)} ${sc})">${fig(j, o)}</g></g>`;
  const shadow = (x, y, rx = 15) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="3" fill="#000" opacity=".35"/>`;
  const ball = (x, y, cls = '', r = 6) =>
    `<g transform="translate(${f(x)} ${f(y)})"><g ${cls}><circle r="${r}" fill="#e8742a" stroke="#2b1208" stroke-width="1.1"/><path d="M0 -${r}V${r}M-${r} 0H${r}M-4.2 -4.2Q-1.6 0 -4.2 4.2M4.2 -4.2Q1.6 0 4.2 4.2" fill="none" stroke="#2b1208" stroke-width=".95"/><circle cx="-2" cy="-2.3" r="1.7" fill="#fff" opacity=".3"/></g></g>`;
  const star = (x, y, s, cls, fill = '#ffe27a') =>
    `<g transform="translate(${x} ${y})"><path ${cls} d="M0-10L2.6-2.6L10 0L2.6 2.6L0 10L-2.6 2.6L-10 0L-2.6-2.6Z" fill="${fill}" opacity="0" transform="scale(${s})"/></g>`;

  const hoop = (x, y, s, netCls) => {
    const w = 14 * s,
      ry = 3.8 * s;
    const board = `<rect x="${f(x - 23 * s)}" y="${f(y - 36 * s)}" width="${f(46 * s)}" height="${f(31 * s)}" rx="3" fill="#f4f1ff" stroke="#b9b0ea" stroke-width="1.6"/><rect x="${f(x - 9 * s)}" y="${f(y - 21 * s)}" width="${f(18 * s)}" height="${f(13 * s)}" fill="none" stroke="#7c4dff" stroke-width="2"/><rect x="${f(x - 3 * s)}" y="${f(y - 5 * s)}" width="${f(6 * s)}" height="${f(5 * s)}" fill="#8a84a8"/>`;
    const back = `<ellipse cx="${x}" cy="${y}" rx="${f(w)}" ry="${f(ry)}" fill="none" stroke="#b8330e" stroke-width="${f(2.8 * s)}"/>`;
    const nx = i => x - w + (i * w) / 2,
      bx = i => x - 0.55 * w + (i * 0.55 * w) / 2,
      h = 17 * s;
    let d = '';
    for (let i = 0; i < 5; i++) d += `M${f(nx(i))} ${f(y + 1)}L${f(bx(i))} ${f(y + h)}`;
    const at = (i, t) => `${f(nx(i) + (bx(i) - nx(i)) * t)} ${f(y + 1 + (h - 1) * t)}`;
    d += `M${at(0, 0.45)}L${at(2, 0.55)}L${at(4, 0.45)}M${at(0, 0.8)}L${at(2, 0.9)}L${at(4, 0.8)}`;
    const net = `<g ${netCls}><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1.1"/></g>`;
    const front = `<path d="M${f(x - w)} ${y}a${f(w)} ${f(ry)} 0 0 0 ${f(2 * w)} 0" fill="none" stroke="#ff6a2a" stroke-width="${f(3 * s)}" stroke-linecap="round"/>`;
    return { board, back, net, front };
  };
  const netAnim = (k, t0, t1) =>
    anim(
      k,
      'net',
      [
        { t: 0, sy: 1, sx: 1 },
        { t: t0, sy: 1, sx: 1 },
        { t: t0 + 4, sy: 1.35, sx: 0.9 },
        { t: t0 + 10, sy: 0.95, sx: 1.03 },
        { t: t1, sy: 1.06, sx: 1 },
        { t: t1 + 6, sy: 1, sx: 1 },
      ],
      { origin: '50% 0%' },
    );
  const burst = (k, x, y, t0, s = 1) =>
    star(
      x,
      y,
      s,
      anim(k, 'bu', [
        { t: 0, o: 0, s: 0.4 },
        { t: t0, o: 0, s: 0.4 },
        { t: t0 + 2, o: 1, s: 1.1 },
        { t: t0 + 8, o: 0, s: 1.6 },
      ]),
    );
  /* drawn trail: faint dotted guide plus a bright stroke that draws in */
  const trail = (k, d, c, t0, t1, wd = 2.4) =>
    `<path d="${d}" fill="none" stroke="${lite(c, 0.5)}" stroke-opacity=".45" stroke-width="1.6" stroke-dasharray="1.5 5" stroke-linecap="round"/>` +
    `<path ${anim(k, 'tr', [
      { t: 0, so: 100, o: 0 },
      { t: t0, so: 100, o: 1 },
      { t: t1, so: 0 },
      { t: t1 + 16, so: 0, o: 1 },
      { t: t1 + 24, o: 0 },
      { t: 100, so: 100, o: 0 },
    ])} d="${d}" pathLength="100" fill="none" stroke="${lite(c, 0.35)}" stroke-width="${wd}" stroke-linecap="round" stroke-dasharray="100 100"/>`;
  /* a one-off drawn path that is not tied to a shot */
  const draw = (k, id, d, c, pts, wd = 3) =>
    `<path ${anim(k, id, pts)} d="${d}" pathLength="100" fill="none" stroke="${lite(c, 0.45)}" stroke-width="${wd}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="100 100"/>`;

  /* ---------- badge frame ---------- */
  const S1 = 'M50 4H150L196 38V138L158 196H42L4 138V38Z';
  const S2 = 'M52 11H148L189 41V136L155 189H45L11 136V41Z';
  const S3 = 'M54 16H146L184 44V134L178 150H22L16 134V44Z';
  const badge = (key, c, tier, scene, o = {}) => {
    const id = s => `ka-mv-${key}-${s}`,
      u = s => `url(#${id(s)})`;
    const gl = o.glow || [100, 70];
    const top = mixc(c, '#0d0626', 0.62),
      mid2 = mixc(c, '#0d0626', 0.82);
    const pips = tier
      ? [[], [100], [88, 112], [76, 100, 124]][tier]
          .map(
            x =>
              `<circle cx="${x}" cy="170" r="7.4" fill="#0d0524"/><circle cx="${x}" cy="170" r="5.4" fill="${u('g')}" stroke="#fff3c4" stroke-width=".8"/><circle cx="${x - 1.6}" cy="168.4" r="1.5" fill="#fff" opacity=".7"/>`,
          )
          .join('')
      : `<path d="M74 170H92M108 170H126" stroke="${GOLD}" stroke-width="2" stroke-linecap="round"/><path d="M100 164l6 6-6 6-6-6z" fill="${u('g')}" stroke="#0d0524" stroke-width="1"/>`;
    return (
      `<svg class="ka ka-${key}" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><defs>` +
      `<linearGradient id="${id('r')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lite(c, 0.8)}"/><stop offset=".22" stop-color="${c}"/><stop offset=".5" stop-color="${dark(c, 0.45)}"/><stop offset=".78" stop-color="${lite(c, 0.25)}"/><stop offset="1" stop-color="${dark(c, 0.55)}"/></linearGradient>` +
      `<linearGradient id="${id('g')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b5"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="#b9780e"/></linearGradient>` +
      `<linearGradient id="${id('b')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${mid2}"/></linearGradient>` +
      `<radialGradient id="${id('l')}"><stop offset="0" stop-color="${lite(c, 0.2)}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="${id('f')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0b25a"/><stop offset="1" stop-color="#8f5222"/></linearGradient>` +
      `<linearGradient id="${id('p')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark(c, 0.55)}"/><stop offset="1" stop-color="${dark(c, 0.82)}"/></linearGradient>` +
      `<linearGradient id="${id('w')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<clipPath id="${id('c')}"><path d="${S3}"/></clipPath></defs>` +
      `<path d="${S1}" transform="translate(0 3)" fill="#000" opacity=".4"/>` +
      `<path d="${S1}" fill="${u('r')}" stroke="#170a3a" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="M7.5 41L51 7.5H149" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.6" stroke-linecap="round"/><path d="M194 142L157 193.5H43" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="1.6" stroke-linecap="round"/>` +
      `<path d="${S2}" fill="#160a3a" stroke="${u('g')}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<g clip-path="${u('c')}"><rect x="10" y="10" width="180" height="146" fill="${u('b')}"/><circle cx="${gl[0]}" cy="${gl[1]}" r="72" fill="${u('l')}"/>` +
      `<path d="M62 14H92L58 134H12Z" fill="#fff" opacity=".045"/>` +
      `<path d="M10 132H190V156H10Z" fill="${u('f')}"/><path d="M10 132H190" stroke="#fff" stroke-opacity=".4" stroke-width="1.2"/>` +
      `<circle class="ka-tw" cx="${gl[0] < 100 ? 150 : 40}" cy="58" r="1.8" fill="${lite(c, 0.6)}"/><circle class="ka-tw2" cx="${gl[0] < 100 ? 168 : 28}" cy="96" r="1.5" fill="#fff"/>` +
      scene +
      `<path d="M16 44L54 16H146L184 44V80L16 62Z" fill="${u('w')}"/><g opacity="0" class="ka-a ka-sh"><path d="M-50 0L-26 0L-50 160L-74 160Z" fill="#fff"/></g></g>` +
      `<path d="${S3}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="1"/>` +
      `<path d="M20 150H180L155 189H45Z" fill="${u('p')}"/><path d="M34 189L52 152H64L46 189ZM166 189L148 152H136L154 189Z" fill="${c}" opacity=".38"/><path d="M22 150H178" stroke="${u('g')}" stroke-width="1.6"/>` +
      pips +
      `<path d="M100 1l9 8-9 8-9-8z" fill="${u('g')}" stroke="#170a3a" stroke-width="1.2" stroke-linejoin="round"/></svg>`
    );
  };

  /* ---------- the 13 scenes ---------- */
  const M = {};
  const T3 = `<circle cx="42" cy="42" r="9.5" fill="${GOLD}" stroke="#2b1208" stroke-width="1.2"/><text x="42" y="46.6" text-anchor="middle" font-size="13" class="ka-n" fill="#2b1208">3</text>`;
  const dropTail = (x, from, to, t0) => [
    { t: t0, x, y: from },
    { t: t0 + 6, x, y: to },
    { t: t0 + 9, x, y: to + 18, o: 0 },
  ];
  const resetPts = (x, y, t) => [
    { t: t + 0.1, x, y, o: 0, r: 0 },
    { t: 95, o: 0 },
    { t: 100, o: 1 },
  ];

  /* corner three */
  (() => {
    const k = 'corner',
      c = '#ff9f1c',
      H = hoop(144, 60, 1, netAnim(k, 46, 62));
    const rel = [59, 64],
      rim = [144, 54],
      pk = 34,
      B = onArc(rel, rim, pk, 0.86),
      P = { sk: SK[1] };
    const pts = [
      { t: 0, x: 60, y: 99, o: 1, r: 0 },
      { t: 13, x: 60, y: 99 },
      { t: 18, x: 59, y: 64 },
      ...arcPts(19, 46, rel, rim, pk, 10, 0, 540),
      ...dropTail(144, 54, 82, 46),
      ...resetPts(60, 99, 55),
    ];
    const sc =
      H.board +
      H.back +
      `<ellipse cx="48" cy="142" rx="20" ry="4" fill="none" stroke="${c}" stroke-width="1.6" ${anim(k, 'sp', [
        { t: 0, o: 1, s: 1 },
        { t: 50, o: 0.35, s: 1.12 },
      ])}/>` +
      `<path d="M16 150L44 132" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/>` +
      shadow(48, 141) +
      T3 +
      pl(
        POSE.load,
        48,
        140,
        P,
        anim(
          k,
          'la',
          win(
            [
              [0, 17],
              [96, 100],
            ],
            0,
            1,
          ),
        ),
      ) +
      pl(
        POSE.shot,
        48,
        140,
        P,
        anim(k, 'sh', [
          { t: 0, o: 0, y: 0 },
          { t: 16.5, o: 0 },
          { t: 18, o: 1, y: 7 },
          { t: 26, y: 0 },
          { t: 40, y: -2 },
          { t: 56, y: 2 },
          { t: 94, o: 1, y: 0 },
          { t: 95.5, o: 0 },
        ]),
      ) +
      trail(k, quad(rel, rim, pk), c, 19, 46) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 144, 56, 46);
    M.corner = badge(k, c, 1, sc, { glow: [140, 60] });
  })();

  /* step-back three */
  (() => {
    const k = 'stepback',
      c = '#ff9f1c',
      H = hoop(152, 58, 1, netAnim(k, 52, 66));
    const rel = [99, 63],
      rim = [152, 54],
      pk = 26,
      B = onArc(rel, rim, pk, 0.85);
    const pts = [
      { t: 0, x: 124, y: 110, o: 1, r: 0 },
      { t: 8, x: 122, y: 134 },
      { t: 16, x: 112, y: 106 },
      { t: 24, x: 98, y: 98 },
      { t: 27, x: 99, y: 64 },
      ...arcPts(28, 52, rel, rim, pk, 10, 0, 400),
      ...dropTail(152, 54, 82, 52),
      ...resetPts(124, 110, 61),
    ];
    const sc =
      H.board +
      H.back +
      shadow(88, 141) +
      pl(
        POSE.contest,
        126,
        140,
        OPP,
        anim(k, 'df', [
          { t: 0, x: 138, r: 12 },
          { t: 14, x: 138, r: 12 },
          { t: 26, x: 126, r: 0 },
          { t: 94, x: 126, r: 0 },
          { t: 100, x: 138, r: 12 },
        ]),
        -1,
        1,
        -10,
      ) +
      [118]
        .map((x, i) =>
          pl(
            POSE.dribble,
            x,
            140,
            { mono: c },
            anim(k, 'gh' + i, win([[14 + i * 4, 38 + i * 4]], 0, 0.3)),
            1,
          ),
        )
        .join('') +
      pl(
        POSE.dribble,
        112,
        140,
        {},
        anim(k, 'dr', [
          { t: 0, o: 1, x: 0 },
          { t: 14, o: 1, x: -2 },
          { t: 22, o: 0, x: -12 },
          { t: 94, o: 0, x: 0 },
          { t: 96, o: 1 },
        ]),
        1,
      ) +
      pl(
        POSE.shot,
        88,
        134,
        {},
        anim(k, 'sh', [
          { t: 0, o: 0, x: 14, y: 0 },
          { t: 22, o: 0, x: 14 },
          { t: 27, o: 1, x: 0, y: 4 },
          { t: 36, y: -3 },
          { t: 56, y: 0 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      trail(k, quad(rel, rim, pk), c, 28, 52) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 152, 56, 52) +
      T3;
    M.stepback = badge(k, c, 2, sc, { glow: [140, 70] });
  })();

  /* fadeaway */
  (() => {
    const k = 'fadeaway',
      c = '#ff9f1c',
      H = hoop(150, 50, 1, netAnim(k, 50, 64));
    const rel = [86, 50],
      rim = [150, 44],
      pk = 30,
      B = onArc(rel, rim, pk, 0.86);
    const pts = [
      { t: 0, x: 66, y: 96, o: 1, r: 0 },
      { t: 14, x: 66, y: 96 },
      { t: 22, x: 86, y: 52 },
      ...arcPts(23, 50, rel, rim, pk, 10, 0, 420),
      ...dropTail(150, 44, 72, 50),
      ...resetPts(66, 96, 59),
    ];
    const sc =
      H.board +
      H.back +
      shadow(76, 141) +
      draw(k, 'sw', 'M100 124Q84 126 62 106', c, [
        { t: 0, so: 100, o: 0 },
        { t: 18, so: 100, o: 1 },
        { t: 40, so: 0 },
        { t: 64, so: 0, o: 1 },
        { t: 74, o: 0 },
        { t: 100, so: 100, o: 0 },
      ]) +
      pl(
        POSE.contest,
        120,
        138,
        OPP,
        anim(k, 'df', [
          { t: 0, y: 5 },
          { t: 20, y: 5 },
          { t: 28, y: 0 },
          { t: 60, y: 0 },
          { t: 68, y: 5 },
        ]),
        -1,
        1.08,
      ) +
      pl(
        POSE.load,
        66,
        140,
        { sk: SK[2] },
        anim(
          k,
          'la',
          win(
            [
              [0, 20],
              [96, 100],
            ],
            0,
            1,
          ),
        ),
      ) +
      pl(
        POSE.fade,
        78,
        124,
        { sk: SK[2] },
        anim(k, 'sh', [
          { t: 0, o: 0, x: 10, y: 14 },
          { t: 19, o: 0 },
          { t: 22, o: 1, x: 8, y: 12 },
          { t: 34, x: 0, y: 0 },
          { t: 60, x: -6, y: 6 },
          { t: 74, x: -10, y: 14 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      trail(k, quad(rel, rim, pk), c, 23, 50) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 150, 46, 50);
    M.fadeaway = badge(k, c, 3, sc, { glow: [140, 60] });
  })();

  /* euro-step layup */
  (() => {
    const k = 'euro',
      c = '#ff4d5e',
      H = hoop(146, 58, 1, netAnim(k, 68, 80));
    const R = [36, 140],
      P1 = [70, 134],
      P2 = [54, 126],
      P3 = [92, 118],
      Fin = [114, 114];
    const hand = [Fin[0] + 13, Fin[1] - 80],
      B = [hand[0], hand[1] + 2];
    const bp = ([x, y]) => ({ x: x + 14, y: y - 16 });
    const pts = [
      { t: 0, ...bp(R), o: 1, r: 0 },
      { t: 10, ...bp(R) },
      { t: 20, ...bp(P1) },
      { t: 26, ...bp(P1) },
      { t: 34, ...bp(P2) },
      { t: 40, ...bp(P2) },
      { t: 49, ...bp(P3) },
      { t: 58, x: B[0], y: B[1] },
      ...arcPts(60, 70, B, [146, 52], 8, 5, 0, 100).slice(1),
      ...dropTail(146, 52, 80, 70),
      ...resetPts(bp(R).x, bp(R).y, 79),
    ];
    const runPts = [
      { t: 0, o: 1, x: R[0], y: R[1] },
      { t: 10, x: R[0], y: R[1] },
      { t: 20, x: P1[0], y: P1[1] },
      { t: 26, x: P1[0], y: P1[1] },
      { t: 34, x: P2[0], y: P2[1] },
      { t: 40, x: P2[0], y: P2[1] },
      { t: 48, x: P3[0], y: P3[1] },
      { t: 50, o: 0 },
      { t: 94, o: 0 },
      { t: 95, x: R[0], y: R[1] },
      { t: 97, o: 1 },
    ];
    const foot = ([x, y]) => `<ellipse cx="${x}" cy="${y + 2}" rx="7" ry="2.4" fill="${c}" opacity=".8"/>`;
    const sc =
      H.board +
      H.back +
      shadow(82, 142, 14) +
      pl(POSE.contest, 82, 141, OPP, '', 1, 1, -12) +
      foot(P1) +
      foot(P2) +
      trail(k, `M${R[0]} 142L${P1[0]} 136L${P2[0]} 128L${P3[0]} 120L${Fin[0] - 8} 114`, c, 6, 48) +
      pl(POSE.run, R[0], R[1], {}, anim(k, 'ru', runPts, { base: R })) +
      pl(
        POSE.layup,
        Fin[0],
        Fin[1],
        {},
        anim(k, 'lu', [
          { t: 0, o: 0, x: 0, y: 0 },
          { t: 49, o: 0, x: -20, y: 12 },
          { t: 52, o: 1, x: -14, y: 8 },
          { t: 60, x: 0, y: 0 },
          { t: 80, x: 0, y: 0 },
          { t: 86, x: 0, y: 6 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 146, 56, 70);
    M.euro = badge(k, c, 1, sc, { glow: [130, 70] });
  })();

  /* fast-break dunk */
  (() => {
    const k = 'dunk',
      c = '#ff4d5e',
      rx = 108,
      ry = 70,
      H = hoop(rx, ry, 1.3, netAnim(k, 42, 56));
    const O = [90, 107],
      B = [106, 60],
      away = { x: -36, y: 30 };
    const rim = anim(k, 'rm', [
      { t: 0, y: 0 },
      { t: 40, y: 0 },
      { t: 44, y: 5 },
      { t: 49, y: -2 },
      { t: 55, y: 1 },
      { t: 62, y: 0 },
    ]);
    const pts = [
      { t: 0, x: B[0] + away.x, y: B[1] + away.y, o: 0, r: 0 },
      { t: 8, o: 1 },
      { t: 26, x: B[0], y: B[1] },
      { t: 38, x: B[0], y: B[1] },
      { t: 43, x: 107, y: 72 },
      { t: 49, x: 107, y: 92 },
      { t: 56, x: 107, y: 120, o: 0 },
      { t: 56.1, x: B[0] + away.x, y: B[1] + away.y },
      { t: 94, o: 0 },
      { t: 98, o: 1 },
    ];
    const sc =
      `<g ${anim(k, 'ln', win([[6, 28]]))} opacity="0" fill="none" stroke="${lite(c, 0.5)}" stroke-width="2" stroke-linecap="round"><path d="M22 70H50M28 82H58M20 94H44"/></g>` +
      H.board +
      `<g ${rim}>${H.back}` +
      pl(
        POSE.dunk,
        O[0],
        O[1],
        {},
        anim(k, 'pl', [
          { t: 0, o: 0, ...away },
          { t: 8, o: 1 },
          { t: 26, x: 0, y: 0 },
          { t: 56, x: 0, y: 0 },
          { t: 64, x: -4, y: 14 },
          { t: 74, x: -8, y: 38, o: 0 },
          { t: 94, o: 0, ...away },
          { t: 98, o: 1 },
        ]),
      ) +
      ball(B[0], B[1], anim(k, 'b', pts, { base: B })) +
      H.net +
      H.front +
      `</g>` +
      `<ellipse cx="${rx}" cy="${ry}" rx="18" ry="5" fill="none" stroke="#fff" stroke-width="2" ${anim(
        k,
        'rg',
        [
          { t: 0, o: 0, s: 0.6 },
          { t: 42, o: 0, s: 0.6 },
          { t: 44, o: 0.9, s: 0.8 },
          { t: 56, o: 0, s: 2 },
        ],
      )} opacity="0"/>` +
      burst(k, rx, ry - 4, 42, 1.5) +
      shadow(70, 142, 12);
    M.dunk = badge(k, c, 2, sc, { glow: [108, 70] });
  })();

  /* alley-oop */
  (() => {
    const k = 'alley',
      c = '#ff4d5e',
      H = hoop(140, 64, 1.1, netAnim(k, 50, 62));
    const rel = [53, 80],
      tgt = [127, 36],
      pk = 38,
      B = tgt;
    const pts = [
      { t: 0, x: 48, y: 96, o: 1, r: 0 },
      { t: 10, x: 48, y: 96 },
      { t: 12, x: 53, y: 80 },
      ...arcPts(12, 40, rel, tgt, pk, 12, 0, 500).slice(1),
      { t: 46, x: 134, y: 46 },
      { t: 51, x: 140, y: 68 },
      { t: 57, x: 140, y: 92 },
      { t: 61, x: 140, y: 108, o: 0 },
      ...resetPts(48, 96, 61),
    ];
    const sc =
      H.board +
      H.back +
      shadow(38, 142) +
      shadow(126, 142, 10) +
      trail(k, quad(rel, tgt, pk), c, 12, 40) +
      pl(
        POSE.load,
        38,
        142,
        { sk: SK[3] },
        anim(
          k,
          'ld',
          win([
            [0, 10],
            [96, 100],
          ]),
        ),
        1,
      ) +
      pl(POSE.pass, 38, 142, { sk: SK[3] }, anim(k, 'ps', win([[11, 95]], 0, 1)), 1) +
      pl(
        POSE.up,
        126,
        112,
        { sk: SK[1] },
        anim(k, 'fi', [
          { t: 0, y: 26 },
          { t: 12, y: 26 },
          { t: 36, y: 0 },
          { t: 56, y: 0 },
          { t: 70, y: 26 },
          { t: 100, y: 26 },
        ]),
      ) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 140, 62, 50, 1.2);
    M.alley = badge(k, c, 3, sc, { glow: [130, 50] });
  })();

  /* post hook */
  (() => {
    const k = 'hook',
      c = '#3d8bff',
      H = hoop(152, 52, 1, netAnim(k, 54, 68));
    const rel = [88, 62],
      rim = [152, 46],
      pk = 36,
      B = onArc(rel, rim, pk, 0.85);
    const pts = [
      { t: 0, x: 90, y: 106, o: 1, r: 0 },
      { t: 18, x: 90, y: 106 },
      { t: 24, x: 88, y: 64 },
      ...arcPts(25, 54, rel, rim, pk, 12, 0, 420).slice(1),
      ...dropTail(152, 46, 74, 54),
      ...resetPts(90, 106, 63),
    ];
    const sc =
      `<path d="M56 132H178L192 152H40Z" fill="${c}" opacity=".25"/><path d="M56 132L40 152M178 132L192 152" stroke="${lite(c, 0.5)}" stroke-width="1.4"/>` +
      H.board +
      H.back +
      shadow(84, 142) +
      shadow(114, 142, 17) +
      draw(k, 'sw', 'M66 112Q58 74 84 56', c, [
        { t: 0, so: 100, o: 0 },
        { t: 18, so: 100, o: 1 },
        { t: 34, so: 0 },
        { t: 60, so: 0, o: 1 },
        { t: 70, o: 0 },
        { t: 100, so: 100, o: 0 },
      ]) +
      pl(
        POSE.contest,
        114,
        141,
        OPP,
        anim(
          k,
          'df',
          [
            { t: 0, r: 7 },
            { t: 22, r: 7 },
            { t: 30, r: 0 },
            { t: 90, r: 0 },
            { t: 98, r: 7 },
          ],
          { origin: '50% 100%' },
        ),
        -1,
        1.12,
      ) +
      pl(
        POSE.hookA,
        84,
        140,
        { sk: SK[2] },
        anim(
          k,
          'ha',
          win([
            [0, 21],
            [96, 100],
          ]),
        ),
        1,
      ) +
      pl(POSE.hookR, 84, 140, { sk: SK[2] }, anim(k, 'hr', win([[23, 95]], 0, 1)), 1) +
      trail(k, quad(rel, rim, pk), c, 25, 54) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 152, 48, 54);
    M.hook = badge(k, c, 1, sc, { glow: [140, 60] });
  })();

  /* spin-move finish */
  (() => {
    const k = 'spin',
      c = '#3d8bff',
      H = hoop(150, 54, 1, netAnim(k, 66, 78));
    const Fin = [124, 116],
      hand = [Fin[0] + 12, Fin[1] - 78],
      B = [112, 106];
    const pts = [
      { t: 0, x: 87, y: 106, o: 1, r: 0 },
      { t: 10, x: 87, y: 106 },
      { t: 22, x: 100, y: 106 },
      { t: 34, x: 112, y: 106 },
      { t: 48, x: hand[0], y: hand[1] },
      ...arcPts(52, 66, hand, [150, 48], 8, 6, 0, 100),
      ...dropTail(150, 48, 76, 66),
      ...resetPts(87, 106, 75),
    ];
    const ring = (rx, ry, id, dir) =>
      `<ellipse cx="100" cy="100" rx="${rx}" ry="${ry}" fill="none" stroke="${lite(c, 0.5)}" stroke-width="3" stroke-linecap="round" stroke-dasharray="38 62" pathLength="100" ${anim(
        k,
        id,
        [
          { t: 0, so: 0, o: 0 },
          { t: 8, so: 0, o: 1 },
          { t: 36, so: dir * 100 },
          { t: 44, so: dir * 100, o: 0 },
          { t: 100, so: dir * 100, o: 0 },
        ],
      )}/>`;
    const sc =
      H.board +
      H.back +
      shadow(100, 142) +
      pl(POSE.contest, 62, 141, OPP, '', 1, 1, -16) +
      ring(26, 12, 'r1', 1) +
      `<g transform="translate(0 -20)">${ring(21, 9, 'r2', -1)}</g>` +
      pl(
        POSE.spin,
        100,
        140,
        { sk: SK[4] },
        anim(k, 'sp', [
          { t: 0, o: 1, sx: -1 },
          { t: 10, sx: -1 },
          { t: 22, sx: 0.1 },
          { t: 34, sx: 1 },
          { t: 44, o: 1 },
          { t: 48, o: 0 },
          { t: 94, o: 0, sx: -1 },
          { t: 97, o: 1 },
        ]),
        1,
      ) +
      pl(
        POSE.layup,
        Fin[0],
        Fin[1],
        { sk: SK[4] },
        anim(k, 'lu', [
          { t: 0, o: 0, x: -22, y: 22 },
          { t: 44, o: 0 },
          { t: 49, o: 1, x: -10, y: 10 },
          { t: 56, x: 0, y: 0 },
          { t: 82, y: 0 },
          { t: 90, y: 8 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 150, 54, 66);
    M.spin = badge(k, c, 2, sc, { glow: [110, 90] });
  })();

  const BASIC = '#7c4dff';
  /* catch-and-shoot three */
  (() => {
    const k = 'catch',
      c = BASIC,
      H = hoop(150, 58, 1, netAnim(k, 60, 74));
    const rel = [103, 55],
      rim = [150, 54],
      pk = 30,
      B = onArc(rel, rim, pk, 0.85),
      P = { sk: SK[3] };
    const pts = [
      { t: 0, x: 51, y: 82, o: 1, r: 0 },
      { t: 6, x: 51, y: 82 },
      ...arcPts(6, 20, [51, 82], [106, 95], 7, 5, 0, 200).slice(1),
      { t: 28, x: 104, y: 99, r: 0 },
      { t: 34, x: 103, y: 58 },
      ...arcPts(35, 60, rel, rim, pk, 10, 0, 420).slice(1),
      ...dropTail(150, 54, 82, 60),
      ...resetPts(51, 82, 69),
    ];
    const sc =
      H.board +
      H.back +
      shadow(92, 141) +
      shadow(36, 141) +
      T3 +
      `<ellipse cx="92" cy="142" rx="20" ry="4" fill="none" stroke="${lite(c, 0.45)}" stroke-width="1.6" ${anim(
        k,
        'sp',
        [
          { t: 0, o: 1, s: 1 },
          { t: 50, o: 0.35, s: 1.12 },
        ],
      )}/>` +
      draw(
        k,
        'pa',
        'M52 82Q80 78 106 95',
        c,
        [
          { t: 0, so: 100, o: 0 },
          { t: 6, so: 100, o: 1 },
          { t: 20, so: 0 },
          { t: 34, o: 1 },
          { t: 40, o: 0 },
          { t: 100, so: 100, o: 0 },
        ],
        2.4,
      ) +
      pl(POSE.pass, 36, 140, { sk: SK[2] }, '', 1) +
      pl(
        POSE.catchP,
        92,
        140,
        P,
        anim(
          k,
          'ca',
          win(
            [
              [0, 33],
              [96, 100],
            ],
            0,
            1,
          ),
        ),
      ) +
      pl(
        POSE.shot,
        92,
        134,
        P,
        anim(k, 'sh', [
          { t: 0, o: 0, y: 6 },
          { t: 31, o: 0 },
          { t: 34, o: 1, y: 6 },
          { t: 42, y: -2 },
          { t: 64, y: 2 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      trail(k, quad(rel, rim, pk), c, 35, 60) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 150, 56, 60);
    M.catch = badge(k, c, 0, sc, { glow: [140, 60] });
  })();

  /* pull-up jumper */
  (() => {
    const k = 'pullup',
      c = BASIC,
      H = hoop(150, 58, 1, netAnim(k, 58, 72));
    const rel = [107, 55],
      rim = [150, 54],
      pk = 28,
      B = onArc(rel, rim, pk, 0.85),
      P = { sk: SK[1] };
    const pts = [
      { t: 0, x: 60, y: 108, o: 1, r: 0 },
      { t: 6, x: 56, y: 136 },
      { t: 12, x: 62, y: 100 },
      { t: 18, x: 78, y: 136 },
      { t: 24, x: 104, y: 104 },
      { t: 29, x: 106, y: 62 },
      ...arcPts(30, 58, rel, rim, pk, 10, 0, 400),
      ...dropTail(150, 54, 82, 58),
      ...resetPts(60, 108, 67),
    ];
    const sc =
      H.board +
      H.back +
      shadow(96, 141) +
      `<path ${anim(k, 'sk', win([[22, 74]], 0, 1))} opacity="0" d="M70 146Q90 141 110 146M76 150Q92 146 108 150" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>` +
      `<g ${anim(k, 'sl', win([[0, 24]]))} fill="none" stroke="${lite(c, 0.5)}" stroke-width="1.8" stroke-linecap="round"><path d="M24 80H44M20 100H40M26 120H48"/></g>` +
      pl(
        POSE.run,
        56,
        140,
        OPP,
        anim(k, 'df', [
          { t: 0, x: -30, o: 1 },
          { t: 22, x: 0 },
          { t: 34, x: 0, o: 1 },
          { t: 40, o: 0 },
          { t: 94, o: 0, x: -30 },
          { t: 97, o: 1 },
        ]),
        1,
      ) +
      pl(
        POSE.run,
        96,
        140,
        P,
        anim(k, 'ru', [
          { t: 0, o: 1, x: -44 },
          { t: 24, x: 0 },
          { t: 27, o: 0 },
          { t: 94, o: 0, x: -44 },
          { t: 96, o: 1 },
        ]),
        1,
      ) +
      pl(
        POSE.shot,
        96,
        134,
        P,
        anim(k, 'sh', [
          { t: 0, o: 0, y: 8 },
          { t: 25, o: 0 },
          { t: 28, o: 1, y: 8 },
          { t: 36, y: -2 },
          { t: 60, y: 2 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      trail(k, quad(rel, rim, pk), c, 30, 58) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 150, 56, 58);
    M.pullup = badge(k, c, 0, sc, { glow: [140, 60] });
  })();

  /* crossover layup */
  (() => {
    const k = 'drive',
      c = BASIC,
      H = hoop(150, 56, 1, netAnim(k, 66, 78));
    const Fin = [116, 114],
      hand = [Fin[0] + 12, Fin[1] - 78],
      B = [hand[0], hand[1] + 2];
    const pts = [
      { t: 0, x: 92, y: 122, o: 1, r: 0 },
      { t: 8, x: 90, y: 136 },
      { t: 16, x: 92, y: 120 },
      { t: 22, x: 86, y: 138 },
      { t: 30, x: 64, y: 118 },
      { t: 40, x: 76, y: 100 },
      { t: 52, x: B[0], y: B[1] },
      ...arcPts(54, 66, B, [150, 50], 8, 5, 0, 100),
      ...dropTail(150, 50, 78, 66),
      ...resetPts(92, 122, 75),
    ];
    const sc =
      H.board +
      H.back +
      shadow(76, 141) +
      pl(
        POSE.contest,
        50,
        141,
        OPP,
        anim(
          k,
          'df',
          [
            { t: 0, r: 0 },
            { t: 24, r: 0 },
            { t: 36, r: 6 },
            { t: 90, r: 6 },
            { t: 98, r: 0 },
          ],
          { origin: '50% 100%' },
        ),
        1,
        1,
        -26,
      ) +
      draw(k, 'cx', 'M96 118L84 138L62 118', c, [
        { t: 0, so: 100, o: 0 },
        { t: 14, so: 100, o: 1 },
        { t: 30, so: 0 },
        { t: 62, so: 0, o: 1 },
        { t: 72, o: 0 },
        { t: 100, so: 100, o: 0 },
      ]) +
      pl(
        POSE.dribble,
        80,
        140,
        {},
        anim(
          k,
          'd0',
          win(
            [
              [0, 20],
              [96, 100],
            ],
            0,
            1,
          ),
        ),
        1,
      ) +
      pl(POSE.dribble, 80, 140, {}, anim(k, 'd1', win([[21, 36]], 0, 1)), -1) +
      pl(
        POSE.layup,
        Fin[0],
        Fin[1],
        {},
        anim(k, 'lu', [
          { t: 0, o: 0, x: -30, y: 22 },
          { t: 35, o: 0 },
          { t: 38, o: 1, x: -26, y: 20 },
          { t: 52, x: 0, y: 0 },
          { t: 82, x: 0, y: 0 },
          { t: 90, y: 8 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 150, 58, 66);
    M.drive = badge(k, c, 0, sc, { glow: [120, 80] });
  })();

  /* running floater */
  (() => {
    const k = 'floater',
      c = BASIC,
      H = hoop(152, 58, 1, netAnim(k, 58, 72));
    const rel = [96, 54],
      rim = [152, 50],
      pk = 34,
      B = onArc(rel, rim, pk, 0.85),
      P = { sk: SK[3] };
    const pts = [
      { t: 0, x: 70, y: 100, o: 1, r: 0 },
      { t: 18, x: 78, y: 98 },
      { t: 24, x: 96, y: 56 },
      ...arcPts(25, 58, rel, rim, pk, 12, 0, 300).slice(1),
      ...dropTail(152, 50, 80, 58),
      ...resetPts(70, 100, 67),
    ];
    const sc =
      H.board +
      H.back +
      shadow(84, 141) +
      shadow(128, 142, 17) +
      pl(
        POSE.contest,
        128,
        141,
        OPP,
        anim(k, 'bg', [
          { t: 0, y: 6 },
          { t: 22, y: 6 },
          { t: 30, y: 0 },
          { t: 50, y: 0 },
          { t: 60, y: 6 },
        ]),
        -1,
        1.22,
      ) +
      draw(
        k,
        'sw',
        quad(rel, rim, pk),
        c,
        [
          { t: 0, so: 100, o: 0 },
          { t: 22, so: 100, o: 1 },
          { t: 58, so: 0 },
          { t: 68, o: 1 },
          { t: 76, o: 0 },
          { t: 100, so: 100, o: 0 },
        ],
        2.6,
      ) +
      pl(
        POSE.run,
        84,
        140,
        P,
        anim(k, 'ru', [
          { t: 0, o: 1, x: -30 },
          { t: 20, x: 0 },
          { t: 23, o: 0 },
          { t: 94, o: 0, x: -30 },
          { t: 96, o: 1 },
        ]),
        1,
      ) +
      pl(
        POSE.layup,
        84,
        130,
        P,
        anim(k, 'lu', [
          { t: 0, o: 0, y: 8 },
          { t: 21, o: 0 },
          { t: 24, o: 1, y: 8 },
          { t: 34, y: 0 },
          { t: 62, y: 2 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
      ) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 152, 52, 58);
    M.floater = badge(k, c, 0, sc, { glow: [140, 60] });
  })();

  /* pick-and-roll finish */
  (() => {
    const k = 'roll',
      c = BASIC,
      H = hoop(152, 60, 1, netAnim(k, 70, 82));
    const Fin = [124, 116],
      B = [Fin[0] + 16, Fin[1] - 68];
    const pts = [
      { t: 0, x: 52, y: 84, o: 1, r: 0 },
      { t: 28, x: 52, y: 84 },
      ...arcPts(30, 52, [52, 84], B, 16, 8, 0, 200),
      { t: 60, x: B[0] + 6, y: B[1] - 4 },
      { t: 66, x: 150, y: 52 },
      { t: 72, x: 152, y: 84 },
      { t: 75, x: 152, y: 100, o: 0 },
      ...resetPts(52, 84, 75),
    ];
    const sc =
      H.board +
      H.back +
      shadow(40, 141) +
      shadow(84, 142, 16) +
      draw(k, 'rl', 'M86 96Q98 62 124 70', c, [
        { t: 0, so: 100, o: 0 },
        { t: 24, so: 100, o: 1 },
        { t: 46, so: 0 },
        { t: 74, so: 0, o: 1 },
        { t: 82, o: 0 },
        { t: 100, so: 100, o: 0 },
      ]) +
      pl(
        POSE.contest,
        66,
        141,
        OPP,
        anim(
          k,
          'df',
          [
            { t: 0, r: 0 },
            { t: 14, r: 0 },
            { t: 22, r: 14 },
            { t: 90, r: 14 },
            { t: 98, r: 0 },
          ],
          { origin: '50% 100%' },
        ),
        1,
        1,
        12,
      ) +
      pl(
        POSE.hold,
        86,
        141,
        {},
        anim(k, 'sc', [
          { t: 0, o: 1 },
          { t: 24, o: 1 },
          { t: 32, o: 0.3 },
          { t: 92, o: 0.3 },
          { t: 98, o: 1 },
        ]),
        1,
        1.12,
      ) +
      pl(POSE.pass, 40, 140, { sk: SK[2] }, '', 1) +
      pl(
        POSE.scoop,
        Fin[0],
        Fin[1],
        {},
        anim(k, 'ro', [
          { t: 0, o: 0, x: -34, y: 24 },
          { t: 24, o: 0 },
          { t: 30, o: 1, x: -30, y: 22 },
          { t: 52, x: 0, y: 0 },
          { t: 80, x: 0, y: 0 },
          { t: 88, y: 8 },
          { t: 94, o: 1 },
          { t: 96, o: 0 },
        ]),
        1,
        1.05,
      ) +
      ball(B[0], B[1], anim(k, 'b', pts, { ease: 'linear', base: B })) +
      H.net +
      H.front +
      burst(k, 152, 62, 70);
    M.roll = badge(k, c, 0, sc, { glow: [130, 70] });
  })();

  A.css += CSS;
  Object.assign(A.moves, M);
})();
