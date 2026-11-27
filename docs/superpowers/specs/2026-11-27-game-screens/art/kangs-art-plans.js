(function () {
  /* KANGS game plan art: window.KANGS_ART.plans.{balanced, zone, pressure, perimeter, steady, fast}.
     Tactics-board scenes on a top-down half court (basket at the top, 16 px a metre). Purple pieces are the Kangs,
     white pieces the opponent; O is offense, X is defense. The key action stays inside x 80-320, y 100-300, which
     both card crops keep (phone 300x150 shows y 100-300, laptop 170x260 shows x 69-331).
     Every class and keyframe is `ka-pl-<key>-*` and every rule is scoped `svg.ka-pl .ka-pl-<key>-*` (0,2,1), so the
     session file's `.ka [class]` (0,2,0) cannot move a pivot, and nothing here reaches the other art.
     Still frame (reduced motion): pieces are drawn at the key pose; secondary pieces carry opacity="0".
     Painting one key twice duplicates its ids and url(#...) resolves to the first copy; if that copy is inside a
     display:none view its gradients do not paint, so the main surfaces carry fallback colours (url(#id) #colour). */
  const A = (window.KANGS_ART = window.KANGS_ART || {
    css: '',
    sections: {},
    pages: {},
    sessions: {},
    moves: {},
    plans: {},
  });
  A.plans = A.plans || {};

  /* ---------- helpers ---------- */
  const f = n => +n.toFixed(1);
  const f2 = n => +n.toFixed(2);
  const rad = d => (d * Math.PI) / 180;
  const deg = (dx, dy) => f((Math.atan2(dy, dx) * 180) / Math.PI);
  const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) =>
    '#' +
    hx(a)
      .map((v, i) =>
        Math.round(v + (hx(b)[i] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');
  const G = '#f5b82e';
  const FONT = `font-family="'Barlow Condensed','Arial Narrow',sans-serif" font-weight="800"`;
  const RIM = [200, 140];
  const EIO = 'ease-in-out';

  let CSS = `/* KANGS game plan art (plans.*) */
svg.ka-pl{display:block}
@media (prefers-reduced-motion: reduce){.ka-pl,.ka-pl *{animation:none!important}}
`;

  /* One keyframe animation. Frames: {t: percent, x, y: absolute position (o.base = where the element is drawn),
     s | sx | sy: scale, r: degrees, o: opacity, e: easing of the segment that starts at this frame}.
     Values carry forward; 0% and 100% are filled in. o.ks divides scales (for pieces drawn pre-scaled). */
  const anim = (k, id, dur, list, o = {}) => {
    const name = `ka-pl-${k}-${id}`;
    const b = o.base || [0, 0],
      ks = o.ks || 1;
    const has = p => list.some(q => q[p] !== undefined);
    const tr = has('x') || has('y'),
      ro = has('r'),
      sc = has('s') || has('sx') || has('sy'),
      op = has('o');
    let seq = list[0].t > 0 ? [{ ...list[0], t: 0, e: undefined }, ...list] : list;
    if (seq[seq.length - 1].t < 100) seq = [...seq, { t: 100 }];
    const cur = { x: b[0], y: b[1], r: 0, sx: 1, sy: 1, o: 1 };
    const frames = seq.map(q => {
      ['x', 'y', 'r', 'o', 'sx', 'sy'].forEach(p => q[p] !== undefined && (cur[p] = q[p]));
      if (q.s !== undefined) cur.sx = cur.sy = q.s;
      const t = [];
      if (tr) t.push(`translate(${f(cur.x - b[0])}px,${f(cur.y - b[1])}px)`);
      if (ro) t.push(`rotate(${f(cur.r)}deg)`);
      if (sc)
        t.push(
          cur.sx === cur.sy ? `scale(${f2(cur.sx / ks)})` : `scale(${f2(cur.sx / ks)},${f2(cur.sy / ks)})`,
        );
      const d = [];
      if (t.length) d.push('transform:' + t.join(' '));
      if (op) d.push('opacity:' + f2(cur.o));
      if (q.e) d.push('animation-timing-function:' + q.e);
      return `${f2(q.t)}%{${d.join(';')}}`;
    });
    CSS += `svg.ka-pl .${name}{transform-box:fill-box;transform-origin:${o.origin || '50% 50%'};animation:${name} ${dur}s ${o.ease || EIO} infinite}@keyframes ${name}{${frames.join('')}}\n`;
    return name;
  };

  /* opacity windows [[from, to], ...] -> frames (lo outside, hi inside, g = ramp) */
  const win = (ws, lo, hi, g = 2) => {
    const out = [{ t: 0, o: lo }];
    ws.forEach(([a, b]) =>
      out.push({ t: a - g, o: lo }, { t: a, o: hi }, { t: b, o: hi }, { t: b + g, o: lo }),
    );
    return out;
  };
  /* animation-delay that makes a keyframe-0 event happen at `pct` percent of a `dur` loop */
  const fire = (pct, dur) => `animation-delay:${f2((pct / 100) * dur - dur)}s`;

  /* a lob seen from above: the ball lifts toward the camera (up the frame and bigger), then lands.
     Use on animations whose default easing is linear. */
  const lob = (t0, t1, a, b, h, sg, n, r1 = 0) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n,
        p = lerp(a, b, u),
        z = 4 * u * (1 - u);
      return { t: f2(t0 + (t1 - t0) * u), x: f(p[0]), y: f(p[1] - h * z), s: f2(1 + sg * z), r: f(r1 * u) };
    });
  const lobAt = (a, b, h, sg, u) => {
    const p = lerp(a, b, u),
      z = 4 * u * (1 - u);
    return [f(p[0]), f(p[1] - h * z), f2(1 + sg * z)];
  };
  /* the lob's shadow stays on the floor, shrinking and fading while the ball is high (linear animations) */
  const shade = (t0, t1, a, b, n) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n,
        p = lerp(a, b, u),
        z = 4 * u * (1 - u);
      return {
        t: f2(t0 + (t1 - t0) * u),
        x: f(p[0]),
        y: f(p[1]),
        s: f2(1 - 0.35 * z),
        o: f2(0.55 - 0.3 * z),
      };
    });
  const lobPath = (a, b, h) =>
    `M${f(a[0])} ${f(a[1])}Q${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2 - 2 * h)} ${f(b[0])} ${f(b[1])}`;

  /* a piece (token symbol) at p, optionally inside an animated group */
  const put = (k, sym, p, cls, attr = '') =>
    `<g transform="translate(${f(p[0])} ${f(p[1])})"><g${cls ? ` class="${cls}"` : ''}${attr}><use href="#ka-pl-${k}-${sym}"/></g></g>`;
  const ballAt = (k, p, cls, s = 1, attr = '') =>
    `<g transform="translate(${f(p[0])} ${f(p[1])})"><g class="${cls}"${attr}>${s === 1 ? `<use href="#ka-pl-${k}-b"/>` : `<g transform="scale(${s})"><use href="#ka-pl-${k}-b"/></g>`}</g></g>`;

  /* tactics-board movement arrow: solid line with an open head, kept clear of the pieces */
  const arrow = (a, b, col, w = 2.4, g0 = 17, g1 = 19) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy),
      ux = dx / len,
      uy = dy / len;
    const e = [b[0] - ux * g1, b[1] - uy * g1];
    return `<path d="M${f(a[0] + ux * g0)} ${f(a[1] + uy * g0)}L${f(e[0])} ${f(e[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/><path transform="translate(${f(e[0])} ${f(e[1])}) rotate(${deg(dx, dy)})" d="M-7 -5.5L1 0L-7 5.5" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  };

  /* dashed passing lane a -> b that draws itself in from a (scaleX on its own pivot) */
  const lane = (k, id, dur, a, b, frames, st) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy),
      gap = st.gap || 18,
      l = f(len - 2 * gap);
    const cls = anim(k, id, dur, frames, { origin: '0 50%' });
    const head = st.head
      ? `<path d="M${f(l - 8)} -6L${l} 0L${f(l - 8)} 6" fill="none" stroke="${st.col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
      : '';
    return `<g transform="translate(${f(a[0] + (dx / len) * gap)} ${f(a[1] + (dy / len) * gap)}) rotate(${deg(dx, dy)})"><g class="${cls}">${st.glow ? `<path d="M0 0H${l}" stroke="${st.glow}" stroke-width="7" stroke-linecap="round" stroke-opacity="${st.go || 0.22}"/>` : ''}<path d="M0 0H${l}" stroke="${st.col}" stroke-width="${st.w || 2.6}" stroke-dasharray="${st.dash || '7 6'}" stroke-linecap="round" stroke-opacity="${st.so || 1}"/>${head}</g></g>`;
  };

  const sparkle = (cls, x, y, s, col, d) => {
    const q = f(s * 0.22);
    return `<path class="${cls}" style="animation-delay:-${d}s" d="M${x} ${y - s}L${f(x + q)} ${f(y - q)}L${x + s} ${y}L${f(x + q)} ${f(y + q)}L${x} ${y + s}L${f(x - q)} ${f(y + q)}L${x - s} ${y}L${f(x - q)} ${f(y - q)}Z" fill="${col}"/>`;
  };
  /* n radial spikes between radii r0 and r1, as path data around 0,0 (n even keeps the box centred) */
  const spikes = (n, r0, r1, off = 10) =>
    Array.from({ length: n }, (_, i) => {
      const a = rad((i * 360) / n + off);
      return `M${f(r0 * Math.cos(a))} ${f(r0 * Math.sin(a))}L${f(r1 * Math.cos(a))} ${f(r1 * Math.sin(a))}`;
    }).join('');

  /* ---------- pieces ---------- */
  const TOK = {
    o: ['#7c4dff', '#2a1470', '#d9ccff', '#120d26'],
    wo: ['#e4e6f0', '#6b708e', '#ffffff', '#1c1d26'],
    x: ['#7c4dff', '#2a1470', '#d9ccff'],
    wx: ['#e4e6f0', '#6b708e', '#ffffff'],
  };
  /* each piece has an invisible r22 circle so its fill-box is centred on the piece (pivots stay true) */
  const tokO = (id, [top, side, hi, hole]) =>
    `<g id="${id}"><circle r="22" fill="none"/><ellipse cx="3" cy="8" rx="15" ry="12" fill="#000" opacity=".42"/><circle cy="3.5" r="13.5" fill="${side}"/><circle r="13.5" fill="${top}"/><circle r="7.8" fill="${hole}"/><path d="M-7 -3.4A7.8 7.8 0 0 1 7 -3.4" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2"/><path d="M-11 -4.6A11.8 11.8 0 0 1 3 -11.4" fill="none" stroke="${hi}" stroke-width="2.2" stroke-linecap="round"/></g>`;
  const tokX = (id, [top, side, hi]) =>
    `<g id="${id}"><circle r="22" fill="none"/><ellipse cx="3" cy="8" rx="13" ry="11" fill="#000" opacity=".38"/><path d="M-8.5 -5L8.5 12M8.5 -5L-8.5 12" stroke="${side}" stroke-width="7.5" stroke-linecap="round"/><path d="M-8.5 -8.5L8.5 8.5M8.5 -8.5L-8.5 8.5" stroke="${top}" stroke-width="7.5" stroke-linecap="round"/><path d="M-8.6 -8.6L-3.6 -3.6M8.6 -8.6L5 -5" stroke="${hi}" stroke-width="2.2" stroke-linecap="round"/></g>`;

  /* ---------- the board: background, half court, hoop ----------
     court: sidelines x 80/320, baseline y 115, half-court line y 339; basket 200,140; key x 161-239 to the
     free-throw line y 208; free-throw circle r 29; three-point arc r 108 (top y 248), corners x 94/306. */
  const art = (k, c, o, body) => {
    const id = n => `ka-pl-${k}-${n}`,
      u = n => `url(#${id(n)})`,
      L = mix(c, '#ffffff', 0.55);
    const tw = anim(k, 'tw', 3.6, [
      { t: 0, o: 1, s: 1 },
      { t: 50, o: 0.15, s: 0.45 },
      { t: 100, o: 1, s: 1 },
    ]);
    const toks = (o.tokens || []).map(t => (t.endsWith('x') ? tokX : tokO)(id(t), TOK[t])).join('');
    const stars = [
      [44, 170, 7, L, 0],
      [358, 250, 8, '#fff', 1.2],
      [118, 58, 6, '#fff', 2.1],
      [296, 48, 7, L, 0.6],
    ]
      .map(s => sparkle(tw, ...s))
      .join('');
    const hoop = `<g${o.hoop ? ` class="${o.hoop}"` : ''}><path d="M200 97V126" stroke="#2c2e3a" stroke-width="6"/><rect x="182" y="82" width="36" height="15" rx="4" fill="#1d1e28" stroke="${c}" stroke-opacity=".4" stroke-width="1.5"/><circle cx="200" cy="140" r="30" fill="${u('hg')}" opacity=".55"/><rect x="182" y="126" width="36" height="5" rx="1.5" fill="#e3e9f8" opacity=".9"/><circle cx="200" cy="140" r="8.6" fill="#06070a" fill-opacity=".55" stroke="#ff6a1f" stroke-width="2.6"/><circle cx="200" cy="140" r="4.6" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.1"/><path d="M200 131.4V135.4M200 144.6V148.6M191.4 140H195.4M204.6 140H208.6" stroke="#fff" stroke-opacity=".45"/></g>`;
    return `<svg class="ka ka-pl ka-pl-${k}" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id('bg')}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#1d1e27"/><stop offset="1" stop-color="#0e0f13"/></linearGradient><linearGradient id="${id('fl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix('#1c1d27', c, 0.12)}"/><stop offset="1" stop-color="${mix('#101117', c, 0.05)}"/></linearGradient><radialGradient id="${id('gl')}" gradientUnits="userSpaceOnUse" cx="${o.gx || 200}" cy="${o.gy || 200}" r="210"><stop offset="0" stop-color="${c}" stop-opacity=".34"/><stop offset=".55" stop-color="${c}" stop-opacity=".09"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><radialGradient id="${id('hg')}"><stop offset="0" stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><radialGradient id="${id('vg')}" cx=".5" cy=".5" r=".72"><stop offset=".62" stop-color="#06070a" stop-opacity="0"/><stop offset="1" stop-color="#06070a" stop-opacity=".72"/></radialGradient><radialGradient id="${id('bl')}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffb070"/><stop offset=".6" stop-color="#e8742a"/><stop offset="1" stop-color="#9c3f0c"/></radialGradient><radialGradient id="${id('bh')}"><stop offset=".35" stop-color="#ffb347" stop-opacity=".6"/><stop offset="1" stop-color="#ff9f1c" stop-opacity="0"/></radialGradient><pattern id="${id('dt')}" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.3" fill="${c}"/></pattern><pattern id="${id('ht')}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)"><rect width="1.6" height="7" fill="#fff"/></pattern><pattern id="${id('pk')}" x="80" width="16" height="400" patternUnits="userSpaceOnUse"><rect width="1" height="400" fill="#fff"/></pattern><path id="${id('ln')}" d="M80 115H320M80 115V410M320 115V410M80 339H320M161 115V208H239V115M171 208A29 29 0 0 0 229 208M94 115V161A108 108 0 0 0 306 161V115M180 131V140A20 20 0 0 0 220 140V131M171 339A29 29 0 0 0 229 339A29 29 0 0 0 171 339M161 148H155M161 163H155M161 178H155M239 148H245M239 163H245M239 178H245"/><g id="${id('b')}"><circle r="14" fill="${u('bh')}"/><circle r="6.2" fill="${u('bl')} #e8742a"/><path d="M-6.2 0H6.2M0 -6.2V6.2M-4.4 -4.4Q-1.3 0 -4.4 4.4M4.4 -4.4Q1.3 0 4.4 4.4" fill="none" stroke="#3a1a08" stroke-width=".9"/></g>${toks}${o.defs || ''}</defs><rect width="400" height="400" fill="${u('bg')} #15161d"/><rect width="400" height="400" fill="${u('dt')}" opacity=".16"/><rect x="62" y="97" width="276" height="330" rx="8" fill="#000" opacity=".35"/><rect x="66" y="101" width="268" height="320" rx="6" fill="${mix('#14151c', c, 0.22)}" stroke="${c}" stroke-opacity=".35" stroke-width="1.5"/><rect x="80" y="115" width="240" height="300" fill="${u('fl')} ${mix('#16171f', c, 0.1)}"/><rect x="80" y="115" width="240" height="300" fill="${u('pk')}" opacity=".04"/><path d="M94 115V161A108 108 0 0 0 306 161V115Z" fill="${c}" opacity=".05"/><rect x="161" y="115" width="78" height="93" fill="${c}" opacity=".15"/><rect x="161" y="115" width="78" height="93" fill="${u('ht')}" opacity=".06"/><circle cx="200" cy="339" r="29" fill="${c}" opacity=".12"/><rect width="400" height="400" fill="${u('gl')}"/><polygon points="-40,420 90,-20 170,-20 40,420" fill="${c}" opacity=".07"/><polygon points="300,420 420,-20 465,-20 350,420" fill="${c}" opacity=".06"/><use href="#${id('ln')}" fill="none" stroke="${c}" stroke-width="7" opacity=".2"/><use href="#${id('ln')}" fill="none" stroke="${L}" stroke-width="2" opacity=".8"/><path d="M171 208A29 29 0 0 1 229 208" fill="none" stroke="${L}" stroke-width="2" stroke-dasharray="5 5" opacity=".55"/>${hoop}${body}${stars}<rect width="400" height="400" fill="${u('vg')}"/></svg>`;
  };

  /* ================= balanced: a 1-2-2 shell; the ball goes round it, then all five rotate a spot ================= */
  A.plans.balanced = (() => {
    const k = 'balanced',
      c = '#9b7bff',
      D = 6,
      L = mix(c, '#ffffff', 0.5);
    /* spots clockwise from the top of the key: left wing, left short corner, right short corner, right wing */
    const S = [
      [200, 274],
      [112, 222],
      [134, 164],
      [266, 164],
      [288, 222],
    ];
    const nx = i => S[(i + 1) % 5];
    const ROT = [58, 74];
    /* lanes draw in turn as the ball goes round; the fifth draws behind the dribble during the rotation */
    const DRAW = [[4, 9], [17, 22], [30, 35], [43, 48], ROT];
    const lanes = S.map((a, i) =>
      lane(
        k,
        'l' + i,
        D,
        a,
        nx(i),
        [
          { t: 0, sx: 0, o: 1 },
          { t: DRAW[i][0], sx: 0 },
          { t: DRAW[i][1], sx: 1 },
          { t: 86, o: 1 },
          { t: 93, o: 0 },
          { t: 100, sx: 0, o: 0 },
        ],
        { col: L, glow: c },
      ),
    ).join('');
    /* everyone moves one spot along the shell in sync; the pieces are identical, so the loop is seamless */
    const players = S.map((p, i) =>
      put(
        k,
        'o',
        p,
        anim(
          k,
          'p' + i,
          D,
          [
            { t: 0, x: p[0], y: p[1] },
            { t: ROT[0], x: p[0], y: p[1] },
            { t: ROT[1], x: nx(i)[0], y: nx(i)[1] },
          ],
          { base: p },
        ),
      ),
    ).join('');
    const bk = [{ t: 0, x: S[0][0], y: S[0][1] }];
    [7, 20, 33, 46].forEach((t, i) =>
      bk.push({ t, x: S[i][0], y: S[i][1] }, { t: t + 7, x: nx(i)[0], y: nx(i)[1] }),
    );
    bk.push({ t: ROT[0], x: S[4][0], y: S[4][1] }, { t: ROT[1], x: S[0][0], y: S[0][1] });
    const ball = anim(k, 'b', D, bk, { base: S[0] });
    const ring = anim(
      k,
      'rg',
      D,
      [
        { t: 0, s: 0.7, o: 0.9 },
        { t: 7, s: 1.8, o: 0 },
        { t: 100, s: 1.8, o: 0 },
      ],
      { ease: 'ease-out' },
    );
    const CATCH = [74, 14, 27, 40, 53];
    const rings = S.map(
      (p, i) =>
        `<circle class="${ring}" style="${fire(CATCH[i], D)}" cx="${p[0]}" cy="${p[1]}" r="16" fill="none" stroke="${L}" stroke-width="2.2" opacity="0"/>`,
    ).join('');
    const pg = anim(k, 'pg', D, [
      { t: 0, o: 0 },
      { t: 76, o: 0 },
      { t: 81, o: 1 },
      { t: 88, o: 1 },
      { t: 95, o: 0 },
    ]);
    const mid = [200, 208];
    const body =
      `<g class="${pg}" opacity=".75"><polygon points="${S.map(p => p.join(',')).join(' ')}" fill="${c}" opacity=".2"/><circle cx="${mid[0]}" cy="${mid[1]}" r="48" fill="url(#ka-pl-${k}-hg)"/><path transform="translate(${mid[0]} ${mid[1]})" d="M0 -10L6.5 0L0 10L-6.5 0Z" fill="${G}"/></g>` +
      lanes +
      rings +
      players +
      ballAt(k, S[0], ball);
    return art(k, c, { tokens: ['o'], gy: 205 }, body);
  })();

  /* ================= zone: a 2-3 zone shades with every swing; the top defender closes out on the shooter ================= */
  A.plans.zone = (() => {
    const k = 'zone',
      c = '#3d8bff',
      D = 6,
      L = mix(c, '#ffffff', 0.5);
    const OF = { L: [106, 236], T: [200, 274], R: [294, 236] };
    /* each defender's spot with the ball on the right (R, the key pose), at the top (C) and on the left (L) */
    const X = {
      tl: { C: [172, 222], R: [188, 217], L: [132, 228] },
      tr: { C: [228, 222], R: [268, 228], L: [212, 217] },
      bl: { C: [148, 172], R: [166, 168], L: [130, 180] },
      bm: { C: [200, 163], R: [216, 163], L: [184, 163] },
      br: { C: [252, 172], R: [270, 180], L: [234, 168] },
    };
    const OUT = 'cubic-bezier(.15,.75,.3,1)';
    const MAIN = [
      [0, 'R'],
      [8, 'R'],
      [22, 'C'],
      [30, 'C'],
      [44, 'L'],
      [58, 'L'],
      [72, 'C'],
      [80, 'C'],
      [94, 'R'],
    ];
    const SEQ = {
      tl: [
        [0, 'R'],
        [8, 'R'],
        [20, 'C'],
        [32, 'C', OUT],
        [41, 'L'],
        [58, 'L'],
        [70, 'C'],
        [80, 'C'],
        [94, 'R'],
      ],
      tr: [
        [0, 'R'],
        [10, 'R'],
        [20, 'C'],
        [30, 'C'],
        [44, 'L'],
        [58, 'L'],
        [70, 'C'],
        [82, 'C', OUT],
        [91, 'R'],
      ],
    };
    const xs = Object.entries(X)
      .map(([n, p]) =>
        put(
          k,
          'x',
          p.R,
          anim(
            k,
            n,
            D,
            (SEQ[n] || MAIN).map(([t, s, e]) => ({ t, x: p[s][0], y: p[s][1], e })),
            { base: p.R },
          ),
        ),
      )
      .join('');
    const zs = anim(
      k,
      'zs',
      D,
      MAIN.map(([t, s]) => ({ t, x: { R: 16, C: 0, L: -16 }[s], y: 0 })),
      { base: [16, 0] },
    );
    const BT = [
      [0, 'R'],
      [6, 'R'],
      [13, 'T'],
      [28, 'T'],
      [35, 'L'],
      [56, 'L'],
      [63, 'T'],
      [78, 'T'],
      [85, 'R'],
    ];
    const ball = anim(
      k,
      'b',
      D,
      BT.map(([t, s]) => ({ t, x: OF[s][0], y: OF[s][1] })),
      { base: OF.R },
    );
    const seg = (a, b, g = 18) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]],
        l = Math.hypot(dx, dy);
      return `M${f(a[0] + (dx / l) * g)} ${f(a[1] + (dy / l) * g)}L${f(b[0] - (dx / l) * g)} ${f(b[1] - (dy / l) * g)}`;
    };
    const lanes = [
      [
        anim(
          k,
          'lrt',
          D,
          win(
            [
              [6, 14],
              [78, 86],
            ],
            0,
            1,
          ),
        ),
        seg(OF.R, OF.T),
      ],
      [
        anim(
          k,
          'ltl',
          D,
          win(
            [
              [28, 36],
              [56, 64],
            ],
            0,
            1,
          ),
        ),
        seg(OF.T, OF.L),
      ],
    ]
      .map(
        ([cl, d]) =>
          `<g class="${cl}" opacity=".5" fill="none" stroke-linecap="round"><path d="${d}" stroke="${c}" stroke-width="7" stroke-opacity=".25"/><path d="${d}" stroke="${L}" stroke-width="2.6" stroke-dasharray="7 6"/></g>`,
      )
      .join('');
    /* closeout streak: a wedge from where the defender was to where he lands */
    const streak = (a, b, cl, hide) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]],
        l = f(Math.hypot(dx, dy) - 12);
      return `<g transform="translate(${a[0]} ${a[1]}) rotate(${deg(dx, dy)})"><g class="${cl}"${hide ? ' opacity="0"' : ''}><path d="M0 0L${l} -5.5L${l} 5.5Z" fill="url(#ka-pl-${k}-sk)"/><path d="M6 -9H${f(l - 8)}M12 9H${f(l - 12)}" stroke="${L}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></g></g>`;
    };
    const skR = anim(k, 'skr', D, [
      { t: 0, o: 0.9 },
      { t: 4, o: 0.9 },
      { t: 10, o: 0 },
      { t: 84, o: 0 },
      { t: 88, o: 0.9 },
    ]);
    const skL = anim(k, 'skl', D, [
      { t: 0, o: 0 },
      { t: 34, o: 0 },
      { t: 38, o: 0.9 },
      { t: 50, o: 0.9 },
      { t: 56, o: 0 },
    ]);
    /* contest reticle locks onto the shooter when the closeout lands */
    const reticle = (p, cl, hide) =>
      `<g transform="translate(${p[0]} ${p[1]})"><g class="${cl}"${hide ? ' opacity="0"' : ''} fill="none" stroke="${L}" stroke-width="2.4" stroke-linecap="round"><circle r="20"/><path d="M0 -26V-18M0 18V26M-26 0H-18M18 0H26"/></g></g>`;
    const rtR = anim(k, 'rtr', D, [
      { t: 0, s: 1, o: 1 },
      { t: 8, s: 1, o: 1 },
      { t: 14, s: 1.4, o: 0 },
      { t: 86, s: 1.5, o: 0 },
      { t: 92, s: 1, o: 1 },
    ]);
    const rtL = anim(k, 'rtl', D, [
      { t: 0, s: 1.5, o: 0 },
      { t: 36, s: 1.5, o: 0 },
      { t: 42, s: 1, o: 1 },
      { t: 58, s: 1, o: 1 },
      { t: 64, s: 1.4, o: 0 },
      { t: 100, s: 1.5, o: 0 },
    ]);
    const body =
      `<g transform="translate(16 0)"><path class="${zs}" d="M160 244H240L274 184L244 144H156L126 184Z" fill="${c}" fill-opacity=".17" stroke="${L}" stroke-opacity=".6" stroke-width="2" stroke-dasharray="6 5" stroke-linejoin="round"/></g>` +
      lanes +
      streak(X.tr.C, X.tr.R, skR) +
      streak(X.tl.C, X.tl.L, skL, 1) +
      reticle(OF.R, rtR) +
      reticle(OF.L, rtL, 1) +
      [
        [90, 148],
        [310, 148],
      ]
        .map(p => put(k, 'wo', p, '', ' opacity=".55"'))
        .join('') +
      Object.values(OF)
        .map(p => put(k, 'wo', p))
        .join('') +
      xs +
      ballAt(k, OF.R, ball);
    return art(
      k,
      c,
      {
        tokens: ['x', 'wo'],
        gy: 205,
        defs: `<linearGradient id="ka-pl-${k}-sk"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${c}" stop-opacity=".85"/></linearGradient>`,
      },
      body,
    );
  })();

  /* ================= pressure: two defenders trap the ball handler; the ball pops loose and is stolen ================= */
  A.plans.pressure = (() => {
    const k = 'pressure',
      c = '#ff4d5e',
      D = 4.4,
      L = mix(c, '#ffffff', 0.5);
    const H0 = [238, 252],
      H = [268, 204];
    const X1a = [182, 176],
      X1 = [244, 183];
    const X2a = [220, 302],
      X2 = [280, 234];
    const X3a = [128, 210],
      S = [190, 260],
      X3e = [158, 322];
    const X3k = lerp(X3a, S, 0.48).map(f);
    const HP = 20,
      SP = 0.5,
      [bx, by, bs] = lobAt(H, S, HP, SP, 0.55),
      gnd = lerp(H, S, 0.55).map(f);
    const POKE = [247, 207];
    const fd = anim(k, 'fd', D, [
      { t: 0, o: 1 },
      { t: 80, o: 1 },
      { t: 87, o: 0 },
      { t: 95, o: 0 },
      { t: 100, o: 1 },
    ]);
    const h = anim(
      k,
      'h',
      D,
      [
        { t: 0, x: H0[0], y: H0[1], e: 'cubic-bezier(.3,.6,.4,1)' },
        { t: 34, x: H[0], y: H[1] },
        { t: 36, x: H[0] + 3, y: H[1] - 2 },
        { t: 38, x: H[0] - 3, y: H[1] + 2 },
        { t: 40, x: H[0] + 2, y: H[1] - 1 },
        { t: 42, x: H[0], y: H[1] },
        { t: 88, x: H[0], y: H[1] },
        { t: 92, x: H0[0], y: H0[1] },
      ],
      { base: H },
    );
    const conv = (a, b) => [
      { t: 0, x: a[0], y: a[1] },
      { t: 8, x: a[0], y: a[1], e: 'cubic-bezier(.5,0,.75,.4)' },
      { t: 34, x: b[0], y: b[1] },
      { t: 88, x: b[0], y: b[1] },
      { t: 92, x: a[0], y: a[1] },
    ];
    const x1 = anim(k, 'x1', D, conv(X1a, X1), { base: X1 });
    const x2 = anim(k, 'x2', D, conv(X2a, X2), { base: X2 });
    const RUN = 'cubic-bezier(.45,0,.8,.6)';
    const x3 = anim(
      k,
      'x3',
      D,
      [
        { t: 0, x: X3a[0], y: X3a[1] },
        { t: 41, x: X3a[0], y: X3a[1] },
        { t: 56, x: S[0], y: S[1] },
        { t: 60, x: S[0], y: S[1], e: RUN },
        { t: 80, x: X3e[0], y: X3e[1] },
        { t: 88, x: X3e[0], y: X3e[1] },
        { t: 92, x: X3a[0], y: X3a[1] },
      ],
      { base: X3k },
    );
    /* the squeeze ring closes on the handler as the trap shuts */
    const sq = anim(k, 'sq', D, [
      { t: 0, s: 1.9, o: 0 },
      { t: 8, s: 1.9, o: 0.25 },
      { t: 34, s: 1, o: 0.95 },
      { t: 40, s: 0.92, o: 1 },
      { t: 48, s: 1.35, o: 0 },
      { t: 100, s: 1.9, o: 0 },
    ]);
    /* held ball (dribbled) and loose ball (popped, then carried off by the stealer) */
    const held = anim(k, 'hb', D, [
      { t: 0, s: 1, o: 1 },
      { t: 6, s: 0.78 },
      { t: 12, s: 1 },
      { t: 18, s: 0.78 },
      { t: 24, s: 1 },
      { t: 30, s: 0.78 },
      { t: 36, s: 1, o: 1 },
      { t: 38, o: 0 },
      { t: 92, o: 0 },
      { t: 94, o: 1 },
    ]);
    const loose = anim(
      k,
      'lb',
      D,
      [
        { t: 0, x: H[0], y: H[1], s: 1, o: 0 },
        { t: 37, o: 0 },
        { t: 38, o: 1 },
        ...lob(40, 56, H, S, HP, SP, 8, -420),
        { t: 60, x: S[0], y: S[1], e: RUN },
        { t: 80, x: X3e[0], y: X3e[1], o: 1 },
        { t: 82, o: 0 },
        { t: 100, x: H[0], y: H[1], r: 0, o: 0 },
      ],
      { base: [bx, by], ks: bs, ease: 'linear' },
    );
    const shd = anim(
      k,
      'sh',
      D,
      [{ t: 0, x: H[0], y: H[1], o: 0, s: 1 }, { t: 39, o: 0 }, ...shade(40, 56, H, S, 8), { t: 58, o: 0 }],
      { base: gnd, ease: 'linear' },
    );
    const bu = anim(
      k,
      'bu',
      D,
      [
        { t: 0, s: 0.3, o: 0 },
        { t: 37, s: 0.3, o: 0 },
        { t: 39, s: 0.8, o: 1 },
        { t: 50, s: 1.4, o: 0 },
        { t: 100, s: 1.4, o: 0 },
      ],
      { ease: 'ease-out' },
    );
    const sf = anim(
      k,
      'sf',
      D,
      [
        { t: 0, s: 0.5, o: 0 },
        { t: 55, s: 0.5, o: 0 },
        { t: 57, s: 0.8, o: 1 },
        { t: 68, s: 2, o: 0 },
        { t: 100, s: 2, o: 0 },
      ],
      { ease: 'ease-out' },
    );
    const mv = anim(k, 'mv', D, [
      { t: 0, o: 0 },
      { t: 6, o: 0.85 },
      { t: 46, o: 0.85 },
      { t: 54, o: 0 },
    ]);
    const st = anim(k, 'st', D, [
      { t: 0, o: 0 },
      { t: 38, o: 0 },
      { t: 42, o: 0.9 },
      { t: 60, o: 0.9 },
      { t: 66, o: 0 },
    ]);
    const gh = anim(k, 'gh', D, win([[42, 78]], 0, 1, 3));
    const ghost = (lag, op) =>
      `<g class="${gh}" opacity="0"><g opacity="${op}">${put(k, 'x', X3k, x3, ` style="animation-delay:-${f2(D - lag)}s"`)}</g></g>`;
    const body =
      `<g class="${fd}">` +
      `<g class="${mv}" opacity=".75" fill="none">${arrow(X1a, X1, L)}${arrow(X2a, X2, L)}</g>` +
      `<g class="${st}" opacity=".9" fill="none">${arrow(X3a, S, G, 2.4, 17, 14)}<path d="${lobPath(H, S, HP)}" stroke="${G}" stroke-width="2.2" stroke-dasharray=".1 6" stroke-linecap="round" opacity=".8"/></g>` +
      `<g transform="translate(${S[0]} ${S[1]})"><circle class="${sf}" r="18" fill="none" stroke="${G}" stroke-width="3" opacity="0"/></g>` +
      ghost(0.1, 0.35) +
      ghost(0.2, 0.18) +
      `<g transform="translate(${H[0]} ${H[1]})"><g class="${h}"><circle class="${sq}" r="25" fill="${c}" fill-opacity=".12" stroke="${c}" stroke-width="3"/><use href="#ka-pl-${k}-wo"/><g class="${held}" opacity="0"><use href="#ka-pl-${k}-b"/></g></g></g>` +
      put(k, 'x', X1, x1) +
      put(k, 'x', X2, x2) +
      put(k, 'x', X3k, x3) +
      `<g transform="translate(${POKE[0]} ${POKE[1]})"><path class="${bu}" d="${spikes(8, 7, 13, 22)}" stroke="${G}" stroke-width="2.4" stroke-linecap="round"/></g>` +
      `<g transform="translate(${gnd[0]} ${gnd[1]})"><ellipse class="${shd}" rx="6.5" ry="4" fill="#000" opacity=".5"/></g>` +
      ballAt(k, [bx, by], loose, bs) +
      `</g>`;
    return art(k, c, { tokens: ['x', 'wo'], gx: 230, gy: 220 }, body);
  })();

  /* ================= perimeter: drive, kick out, a three drops and the net ripples ================= */
  A.plans.perimeter = (() => {
    const k = 'perimeter',
      c = '#ff9f1c',
      D = 5,
      L = mix(c, '#ffffff', 0.45);
    const SH = { lc: [88, 150], lw: [108, 236], rc: [312, 150], rw: [292, 236] };
    const D0 = [200, 300],
      D1 = [200, 204];
    const HS = 52,
      SG = 0.6;
    const [bx, by, bs] = lobAt(SH.rw, RIM, HS, SG, 0.55),
      gnd = lerp(SH.rw, RIM, 0.55).map(f);
    const dr = anim(
      k,
      'd',
      D,
      [
        { t: 0, x: D0[0], y: D0[1], o: 1 },
        { t: 4, x: D0[0], y: D0[1] },
        { t: 20, x: D1[0], y: D1[1] },
        { t: 80, o: 1 },
        { t: 86, x: D1[0], y: D1[1], o: 0 },
        { t: 92, x: D0[0], y: D0[1], o: 0 },
        { t: 99, o: 1 },
      ],
      { base: D1 },
    );
    const sag = (a, b, id) =>
      anim(
        k,
        id,
        D,
        [
          { t: 0, x: a[0], y: a[1] },
          { t: 8, x: a[0], y: a[1] },
          { t: 20, x: b[0], y: b[1] },
          { t: 80, x: b[0], y: b[1] },
          { t: 96, x: a[0], y: a[1] },
        ],
        { base: b },
      );
    const XA = [
        [154, 216],
        [166, 194],
      ],
      XB = [
        [246, 216],
        [234, 194],
      ];
    /* fan of kick-out lanes, the open shooter's lane last and brightest */
    const fan = ['lc', 'lw', 'rc', 'rw']
      .map((s, i) => {
        const t0 = 16 + i * 2.5;
        return lane(
          k,
          'f' + s,
          D,
          D1,
          SH[s],
          [
            { t: 0, sx: 0, o: 1 },
            { t: t0, sx: 0 },
            { t: t0 + 4, sx: 1 },
            { t: 80, o: 1 },
            { t: 86, o: 0 },
            { t: 100, sx: 0, o: 0 },
          ],
          s === 'rw' ? { col: '#fff', glow: c, go: 0.4, head: 1 } : { col: L, so: 0.5, w: 2 },
        );
      })
      .join('');
    const ball = anim(
      k,
      'b',
      D,
      [
        { t: 0, x: D0[0], y: D0[1], s: 1, o: 1 },
        { t: 4, x: D0[0], y: D0[1], e: EIO },
        { t: 20, x: D1[0], y: D1[1] },
        { t: 22, x: D1[0], y: D1[1], e: 'cubic-bezier(.3,0,.6,1)' },
        { t: 29, x: SH.rw[0], y: SH.rw[1] },
        ...lob(38, 60, SH.rw, RIM, HS, SG, 8, -540),
        { t: 64, x: RIM[0], y: RIM[1] + 2, s: 0.55, o: 0 },
        { t: 93, x: D0[0], y: D0[1], s: 1, r: 0, o: 0 },
        { t: 99, o: 1 },
      ],
      { base: [bx, by], ks: bs, ease: 'linear' },
    );
    const shd = anim(
      k,
      'sh',
      D,
      [
        { t: 0, x: SH.rw[0], y: SH.rw[1], s: 1, o: 0 },
        { t: 37, o: 0 },
        ...shade(38, 60, SH.rw, RIM, 8),
        { t: 62, o: 0 },
      ],
      { base: gnd, ease: 'linear' },
    );
    const trail = anim(k, 'tr', D, [
      { t: 0, o: 0 },
      { t: 38, o: 0 },
      { t: 42, o: 0.95 },
      { t: 70, o: 0.95 },
      { t: 78, o: 0 },
    ]);
    const cat = anim(k, 'rw', D, [
      { t: 0, s: 1 },
      { t: 28, s: 1 },
      { t: 31, s: 1.16 },
      { t: 34, s: 1 },
      { t: 36, s: 1 },
      { t: 39, s: 1.12 },
      { t: 43, s: 1 },
    ]);
    const rip = anim(
      k,
      'rp',
      D,
      [
        { t: 0, s: 0.6, o: 0 },
        { t: 60, s: 0.6, o: 0 },
        { t: 61, s: 0.8, o: 0.95 },
        { t: 78, s: 2.7, o: 0 },
        { t: 100, s: 2.7, o: 0 },
      ],
      { ease: 'ease-out' },
    );
    const flash = anim(
      k,
      'fl',
      D,
      [
        { t: 0, s: 1, o: 0 },
        { t: 59, s: 1, o: 0 },
        { t: 61, s: 1.1, o: 1 },
        { t: 72, s: 2.1, o: 0 },
        { t: 100, s: 2.1, o: 0 },
      ],
      { ease: 'ease-out' },
    );
    const three = anim(k, '3', D, [
      { t: 0, s: 0.3, o: 0 },
      { t: 60, s: 0.3, o: 0 },
      { t: 64, s: 1.22, o: 1 },
      { t: 68, s: 1, o: 1 },
      { t: 84, s: 1, o: 1 },
      { t: 90, s: 1.1, o: 0 },
      { t: 100, s: 0.3, o: 0 },
    ]);
    const arc = anim(k, 'ar', D, [
      { t: 0, o: 0.2 },
      { t: 59, o: 0.2 },
      { t: 62, o: 0.9 },
      { t: 82, o: 0.2 },
    ]);
    const drv = anim(k, 'dv', D, [
      { t: 0, o: 0.85 },
      { t: 24, o: 0.85 },
      { t: 32, o: 0 },
      { t: 96, o: 0 },
      { t: 100, o: 0.85 },
    ]);
    const body =
      `<path class="${arc}" opacity=".45" d="M94 115V161A108 108 0 0 0 306 161V115" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>` +
      `<g class="${drv}" opacity=".7" fill="none">${arrow(D0, D1, L, 2.4, 17, 18)}</g>` +
      fan +
      `<g class="${trail}" opacity=".95"><path d="${lobPath(SH.rw, RIM, HS)}" fill="none" stroke="${G}" stroke-width="2.6" stroke-dasharray=".1 7" stroke-linecap="round"/></g>` +
      put(k, 'wx', XA[1], sag(XA[0], XA[1], 'xa'), ' opacity=".55"') +
      put(k, 'wx', XB[1], sag(XB[0], XB[1], 'xb'), ' opacity=".55"') +
      ['lc', 'lw', 'rc'].map(s => put(k, 'o', SH[s])).join('') +
      put(k, 'o', SH.rw, cat) +
      put(k, 'o', D1, dr) +
      `<g transform="translate(${RIM[0]} ${RIM[1]})"><circle class="${flash}" r="11" fill="none" stroke="${G}" stroke-width="3" opacity="0"/>${[0, 0.3].map(d => `<circle class="${rip}" style="animation-delay:${d}s" r="12" fill="none" stroke="${L}" stroke-width="2.2" opacity="0"/>`).join('')}</g>` +
      `<g transform="translate(${gnd[0]} ${gnd[1]})"><ellipse class="${shd}" rx="6.5" ry="4" fill="#000" opacity=".45"/></g>` +
      ballAt(k, [bx, by], ball, bs) +
      `<text class="${three}" x="305" y="197" text-anchor="middle" ${FONT} font-size="38" fill="${G}" stroke="#1a0f00" stroke-width="5" paint-order="stroke" stroke-linejoin="round">3</text>`;
    return art(k, c, { tokens: ['o', 'wx'], gy: 196 }, body);
  })();

  /* ================= steady: the set is walked up to an even beat; the free-throw circle is a ticking clock ================= */
  A.plans.steady = (() => {
    const k = 'steady',
      c = '#19c3a3',
      D = 6,
      L = mix(c, '#ffffff', 0.5);
    const PL = {
      pg: [
        [200, 326],
        [200, 274],
      ],
      lw: [
        [116, 282],
        [108, 228],
      ],
      rw: [
        [284, 282],
        [292, 228],
      ],
      lb: [
        [150, 212],
        [144, 162],
      ],
      rb: [
        [250, 212],
        [256, 162],
      ],
    };
    const WALK = 62;
    const fd = anim(k, 'fd', D, [
      { t: 0, o: 1 },
      { t: 84, o: 1 },
      { t: 90, o: 0 },
      { t: 95, o: 0 },
      { t: 100, o: 1 },
    ]);
    /* the dribble lands on every beat (one a second) */
    const dr = anim(
      k,
      'dr',
      D,
      [0, 1, 2, 3, 4, 5].flatMap(i => [
        { t: f2((i / 6) * 100), s: 1 },
        { t: f2((i / 6) * 100 + 4), s: 0.72 },
        { t: f2((i / 6) * 100 + 9), s: 1 },
      ]),
    );
    const walkers = Object.entries(PL)
      .map(([n, [a, b]]) => {
        const cl = anim(
          k,
          n,
          D,
          [
            { t: 0, x: a[0], y: a[1], e: 'linear' },
            { t: WALK, x: b[0], y: b[1] },
            { t: 90, x: b[0], y: b[1] },
            { t: 92, x: a[0], y: a[1] },
          ],
          { base: b },
        );
        return `<g transform="translate(${b[0]} ${b[1]})"><g class="${cl}"><use href="#ka-pl-${k}-o"/>${n === 'pg' ? `<g class="${dr}"><use href="#ka-pl-${k}-b"/></g>` : ''}</g></g>`;
      })
      .join('');
    /* footprints of the beat: every player leaves a mark on beats 1-4 of the walk */
    const steps = [10, 25, 40, 55]
      .map((t, i) => {
        const cl = anim(k, 'm' + i, D, [
          { t: 0, o: 0 },
          { t, o: 0 },
          { t: t + 1.5, o: 1 },
          { t: 89, o: 1 },
          { t: 90, o: 0 },
        ]);
        const d = Object.values(PL)
          .map(([a, b]) => {
            const p = lerp(a, b, t / WALK);
            return `M${f(p[0])} ${f(p[1])}h0`;
          })
          .join('');
        return `<path class="${cl}" d="${d}" stroke="${L}" stroke-width="5" stroke-linecap="round" opacity=".75"/>`;
      })
      .join('');
    /* the clock: the hand ticks once a second, a quick step with a little settle */
    const hk = [];
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * 100;
      hk.push({ t: f2(t), r: i * 60 }, { t: f2(t + 3), r: i * 60 + 64 }, { t: f2(t + 5), r: i * 60 + 60 });
    }
    const hand = anim(k, 'hd', D, hk, { ease: 'ease-out' });
    /* the dial glows on each tick, then rests (it rests at both ends of the loop) */
    const tick = anim(
      k,
      'tk',
      D,
      [0, 1, 2, 3, 4, 5].flatMap(i => [
        { t: f2((i / 6) * 100), o: 0.35, s: 1 },
        { t: f2((i / 6) * 100 + 1.5), o: 1, s: 1.08 },
        { t: f2((i / 6) * 100 + 10), o: 0.35, s: 1 },
      ]),
    );
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const a = rad(i * 30 - 90),
        r0 = i % 3 ? 22.5 : 19.5;
      return `M${f(200 + r0 * Math.cos(a))} ${f(208 + r0 * Math.sin(a))}L${f(200 + 26 * Math.cos(a))} ${f(208 + 26 * Math.sin(a))}`;
    }).join('');
    const body =
      `<g transform="translate(200 208)"><circle class="${tick}" r="29" fill="url(#ka-pl-${k}-hg)" opacity=".5"/></g><path d="${ticks}" stroke="${L}" stroke-width="2.2" stroke-linecap="round"/><text x="200" y="226" text-anchor="middle" ${FONT} font-size="12" fill="${L}" opacity=".85">24</text>` +
      `<g class="${hand}"><circle cx="200" cy="208" r="28" fill="none"/><path d="M200 212V187" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><circle cx="200" cy="187" r="3.2" fill="${G}"/></g><circle cx="200" cy="208" r="4.2" fill="${G}" stroke="#0e0f13" stroke-width="1.5"/>` +
      `<g class="${fd}">${steps}${walkers}</g>`;
    return art(k, c, { tokens: ['o'], gy: 210 }, body);
  })();

  /* ================= fast: outlet, a long lead pass, the sprinter dunks ================= */
  A.plans.fast = (() => {
    const k = 'fast',
      c = '#ff5fa2',
      D = 3,
      L = mix(c, '#ffffff', 0.5);
    const OP = [104, 280],
      R1a = [296, 336],
      R1c = [250, 204],
      R1n = [214, 160],
      R1d = [208, 150],
      R1l = [212, 164];
    const R2a = [150, 350],
      R2b = [122, 214];
    const D1a = [250, 282],
      D1b = [236, 222];
    const HP = 46,
      SG = 0.6,
      JS = 1.3;
    const RUN = 'cubic-bezier(.35,0,.65,1)';
    const fd = anim(k, 'fd', D, [
      { t: 0, o: 1 },
      { t: 76, o: 1 },
      { t: 84, o: 0 },
      { t: 92, o: 0 },
      { t: 100, o: 1 },
    ]);
    /* the sprinter: path on the outer group, the jump (scale toward the camera) on the inner one */
    const r1 = anim(
      k,
      'r1',
      D,
      [
        { t: 0, x: R1a[0], y: R1a[1] },
        { t: 6, x: R1a[0], y: R1a[1], e: 'cubic-bezier(.4,0,.8,.9)' },
        { t: 44, x: R1c[0], y: R1c[1], e: 'linear' },
        { t: 56, x: R1n[0], y: R1n[1], e: 'ease-out' },
        { t: 62, x: R1d[0], y: R1d[1] },
        { t: 68, x: R1d[0], y: R1d[1] },
        { t: 76, x: R1l[0], y: R1l[1] },
        { t: 86, x: R1l[0], y: R1l[1] },
        { t: 90, x: R1a[0], y: R1a[1] },
      ],
      { base: R1d },
    );
    const j1 = anim(
      k,
      'j1',
      D,
      [
        { t: 0, s: 1 },
        { t: 55, s: 1 },
        { t: 62, s: JS },
        { t: 68, s: JS },
        { t: 76, s: 1 },
      ],
      { ks: JS },
    );
    const r2 = anim(
      k,
      'r2',
      D,
      [
        { t: 0, x: R2a[0], y: R2a[1] },
        { t: 6, x: R2a[0], y: R2a[1], e: RUN },
        { t: 60, x: R2b[0], y: R2b[1] },
        { t: 86, x: R2b[0], y: R2b[1] },
        { t: 90, x: R2a[0], y: R2a[1] },
      ],
      { base: R2b },
    );
    const d1 = anim(
      k,
      'd1',
      D,
      [
        { t: 0, x: D1a[0], y: D1a[1] },
        { t: 12, x: D1a[0], y: D1a[1], e: RUN },
        { t: 72, x: D1b[0], y: D1b[1] },
        { t: 86, x: D1b[0], y: D1b[1] },
        { t: 90, x: D1a[0], y: D1a[1] },
      ],
      { base: D1b },
    );
    const sl = anim(k, 'sl', D, [
      { t: 0, o: 0 },
      { t: 8, o: 1 },
      { t: 56, o: 1 },
      { t: 64, o: 0.5 },
      { t: 74, o: 0 },
    ]);
    /* speed lines trail opposite the run */
    const speed = (a, b, len) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]],
        l = Math.hypot(dx, dy),
        [ux, uy] = [-dx / l, -dy / l],
        [px, py] = [-uy, ux];
      const d = [-7, 0, 7]
        .map((o, i) => {
          const s0 = 18 + (i % 2) * 6,
            s1 = s0 + len - (i % 2) * 10;
          return `M${f(ux * s0 + px * o)} ${f(uy * s0 + py * o)}L${f(ux * s1 + px * o)} ${f(uy * s1 + py * o)}`;
        })
        .join('');
      return `<path class="${sl}" opacity=".8" d="${d}" stroke="${L}" stroke-width="2.4" stroke-linecap="round"/>`;
    };
    const ball = anim(
      k,
      'b',
      D,
      [
        { t: 0, x: OP[0], y: OP[1], s: 1, o: 1 },
        ...lob(12, 44, OP, R1c, HP, SG, 8, 600),
        { t: 56, x: R1n[0], y: R1n[1], s: 1, e: 'ease-out' },
        { t: 61, x: RIM[0], y: RIM[1] - 4, s: 1.25, e: EIO },
        { t: 63, x: RIM[0], y: RIM[1], s: 1.1 },
        { t: 68, x: RIM[0], y: RIM[1] + 4, s: 0.7, o: 0 },
        { t: 90, x: OP[0], y: OP[1], s: 1, r: 0, o: 0 },
        { t: 95, o: 1 },
      ],
      { base: [RIM[0], RIM[1] - 2], ks: 1.2, ease: 'linear' },
    );
    const shd = anim(
      k,
      'sh',
      D,
      [
        { t: 0, x: OP[0], y: OP[1], s: 1, o: 0 },
        { t: 11, o: 0 },
        ...shade(12, 44, OP, R1c, 8),
        { t: 46, o: 0 },
      ],
      { base: R1c, ease: 'linear' },
    );
    const trail = anim(k, 'tr', D, [
      { t: 0, o: 0 },
      { t: 12, o: 0 },
      { t: 16, o: 0.9 },
      { t: 66, o: 0.9 },
      { t: 74, o: 0 },
    ]);
    const bu = anim(
      k,
      'bu',
      D,
      [
        { t: 0, s: 0.3, o: 0 },
        { t: 60, s: 0.3, o: 0 },
        { t: 62, s: 0.75, o: 1 },
        { t: 76, s: 1.5, o: 0 },
        { t: 100, s: 1.5, o: 0 },
      ],
      { ease: 'ease-out' },
    );
    const rip = anim(
      k,
      'rp',
      D,
      [
        { t: 0, s: 0.6, o: 0 },
        { t: 61, s: 0.6, o: 0 },
        { t: 62, s: 0.9, o: 0.9 },
        { t: 80, s: 2.8, o: 0 },
        { t: 100, s: 2.8, o: 0 },
      ],
      { ease: 'ease-out' },
    );
    const shake = anim(k, 'hp', D, [
      { t: 0, x: 0, y: 0 },
      { t: 61, x: 0, y: 0 },
      { t: 62.5, x: 0, y: -3 },
      { t: 64, x: 2, y: 1.5 },
      { t: 65.5, x: -1.5, y: -1 },
      { t: 67, x: 0, y: 0 },
    ]);
    /* streaks of the floor rushing past, three passes a loop */
    const fl = anim(
      k,
      'fs',
      D,
      [0, 1, 2].flatMap(i => [
        { t: f2(i * 33.33), y: -70, o: 0 },
        { t: f2(i * 33.33 + 6), y: -40, o: 0.7 },
        { t: f2(i * 33.33 + 33.2), y: 110, o: 0 },
      ]),
      { ease: 'linear' },
    );
    const streaks = [
      [60, 150, 0],
      [340, 210, 0.35],
      [86, 250, 0.7],
      [316, 120, 0.2],
      [176, 300, 0.55],
      [262, 330, 0.85],
      [40, 300, 0.45],
    ]
      .map(
        ([x, y, d]) =>
          `<path class="${fl}" style="animation-delay:-${d}s" d="M${x} ${y}V${y + 46}" stroke="${L}" stroke-width="2" stroke-linecap="round"/>`,
      )
      .join('');
    const runner = (p, cls, sym, sp) =>
      `<g transform="translate(${p[0]} ${p[1]})"><g class="${cls}">${sp}<use href="#ka-pl-${k}-${sym}"/></g></g>`;
    const body =
      `<g opacity=".55">${streaks}</g>` +
      `<g class="${fd}">` +
      `<g class="${trail}" opacity=".9"><path d="${lobPath(OP, R1c, HP)}" fill="none" stroke="${G}" stroke-width="2.6" stroke-dasharray=".1 7" stroke-linecap="round"/></g>` +
      `<g opacity=".7">${runner(D1b, d1, 'wx', speed(D1a, D1b, 18))}</g>` +
      put(k, 'o', OP) +
      runner(R2b, r2, 'o', speed(R2a, R2b, 30)) +
      `<g transform="translate(${R1d[0]} ${R1d[1]})"><g class="${r1}">${speed(R1a, R1c, 34)}<g class="${j1}"><g transform="scale(${JS})"><use href="#ka-pl-${k}-o"/></g></g></g></g>` +
      `<g transform="translate(${RIM[0]} ${RIM[1]})"><g class="${bu}"><circle r="12" fill="${G}" opacity=".45"/><path d="${spikes(10, 15, 30)}" stroke="${G}" stroke-width="3" stroke-linecap="round"/><path d="${spikes(10, 17, 25, 28)}" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/></g>${[0, 0.12].map(d => `<circle class="${rip}" style="animation-delay:${d}s" r="12" fill="none" stroke="${L}" stroke-width="2.2" opacity="0"/>`).join('')}</g>` +
      `<g transform="translate(${R1c[0]} ${R1c[1]})"><ellipse class="${shd}" rx="6.5" ry="4" fill="#000" opacity="0"/></g>` +
      ballAt(k, [RIM[0], RIM[1] - 2], ball, 1.2) +
      `</g>`;
    return art(k, c, { tokens: ['o', 'wx'], hoop: shake, gx: 220, gy: 220 }, body);
  })();

  /* drop leading zeros ("0.5" -> ".5") in the finished strings */
  const tidy = s => s.replace(/(^|[^\d.])0\.(\d)/g, '$1.$2');
  Object.keys(A.plans).forEach(key => (A.plans[key] = tidy(A.plans[key])));
  A.css += tidy(CSS);
})();
