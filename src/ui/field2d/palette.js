// The canvas's colours and type, read from the page each time it is drawn, so the light theme, high contrast and a
// text-size change reach the canvas without a reload. field2d.css defines every colour as a custom property on .f2d
// (`--f2d-turf: var(--good-soft)` ...) from the theme's tokens, never a hex value; a hidden probe per colour has
// `color: var(--f2d-<name>)`, and its computed colour is what the canvas fills with. (A custom property read directly
// comes back as written, `var(--ink)` and all; a computed `color` is always a colour.)

/* Every colour a renderer may ask for. field2d.css must define --f2d-<name> for each (tests/field2d.test.js checks). */
export const PALETTE_NAMES = Object.freeze([
  'turf',
  'line',
  'los',
  'first',
  'home',
  'home-ink',
  'away',
  'away-ink',
  'kick',
  'turnover',
  'score',
  'flag',
  'ball',
  'ball-edge',
  'chip',
  'chip-ink',
  'chart',
  'ink',
]);
const TOKEN_NAME = /^--[a-z0-9-]+$/i;
const SCALE_PROBE_PX = 100;
const HIGH_CONTRAST = '.a11y-high-contrast';

const probe = (doc, className, style = '') => {
  const el = doc.createElement('i');
  el.className = className;
  if (style) el.style.cssText = style;
  return el;
};

/**
 * The probes, added to `root` (the view's .f2d element). read() returns what the page says now:
 * { colors: { turf: 'rgb(...)', ... }, display, body (font families), scale (the text-size setting times the
 * language's factor), highContrast (the game's high-contrast setting, a11y.css's class) }.
 */
export function createPalette(root) {
  const doc = root.ownerDocument,
    view = doc.defaultView,
    holder = doc.createElement('span'),
    colors = PALETTE_NAMES.map(name => [name, probe(doc, 'f2d-probe', `color: var(--f2d-${name})`)]),
    display = probe(doc, 'f2d-probe f2d-probe-display'),
    body = probe(doc, 'f2d-probe f2d-probe-body'),
    scale = probe(doc, 'f2d-probe f2d-probe-scale');
  holder.className = 'f2d-probes';
  holder.setAttribute('aria-hidden', 'true');
  holder.append(...colors.map(([, el]) => el), display, body, scale);
  root.append(holder);
  return {
    read() {
      const style = el => view.getComputedStyle(el);
      return {
        colors: Object.fromEntries(colors.map(([name, el]) => [name, style(el).color])),
        display: style(display).fontFamily,
        body: style(body).fontFamily,
        scale: (parseFloat(style(scale).width) || SCALE_PROBE_PX) / SCALE_PROBE_PX,
        highContrast: !!root.closest(HIGH_CONTRAST),
      };
    },
    remove: () => holder.remove(),
  };
}

const TEAM_KEYS = Object.freeze([
  ['color', ''],
  ['ink', '-ink'],
]);
// A team's token for `key`, or null for none; anything that is not a token name is refused.
function tokenOf(team, side, key) {
  const token = team?.[key];
  if (token == null) return null;
  if (typeof token !== 'string' || !TOKEN_NAME.test(token))
    throw new TypeError(`field2d: teams.${side}.${key} must be a theme token name like "--sec-week"`);
  return token;
}

/** Throws a TypeError unless every colour `teams` names is a theme token name (before anything is built). */
export function checkTeamTokens(teams) {
  for (const side of ['home', 'away']) for (const [key] of TEAM_KEYS) tokenOf(teams?.[side], side, key);
}

/**
 * A team's colours as theme tokens: sets --f2d-<side> and --f2d-<side>-ink on the view from `team.color` and
 * `team.ink` (token names such as '--sec-shop'). Anything that is not a token name is refused, so a team's data can
 * never put a colour value, or anything else, into the page's style.
 */
export function applyTeamTokens(root, side, team) {
  for (const [key, suffix] of TEAM_KEYS) {
    const token = tokenOf(team, side, key);
    if (token) root.style.setProperty(`--f2d-${side}${suffix}`, `var(${token})`);
  }
}
