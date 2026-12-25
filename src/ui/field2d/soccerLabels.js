// The soccer renderer's own words: the result of a play, the word of a card or a whistle, the cells under the pitch.
// No DOM. They are the game's strings `soccer.ui.field.<name>` (src/sports/soccer/ui/strings.json has all seven
// languages), asked for through the view's label (the page's translator); the English here is the fallback for a page
// that has none (field-preview.html), as labels.js is for the view's own words. Placeholders are the game's: {{name}}.
const PREFIX = 'soccer.ui.field.';

export const SOCCER_LABELS = Object.freeze({
  goal: 'Goal',
  saved: 'Saved',
  wide: 'Off target',
  blocked: 'Blocked',
  offside: 'Offside',
  foul: 'Foul',
  penalty: 'Penalty',
  tackle: 'Tackle',
  intercept: 'Intercepted',
  clear: 'Cleared',
  claim: 'Keeper’s ball',
  throwIn: 'Throw-in',
  goalKick: 'Goal kick',
  corner: 'Corner',
  pkGoal: 'Scored',
  pkSave: 'Saved',
  pkMiss: 'Missed',
  yellow: 'Yellow card',
  red: 'Red card',
  sub: 'Substitution',
  subBack: 'Back on',
  tactic: 'Change of plan',
  half: 'Half-time',
  full: 'Full time',
  overtime: 'Overtime',
  overtimeBreak: 'Overtime: the second period',
  shootout: 'Kicks from the mark',
  final: 'Full time',
  abandoned: 'Abandoned',
  xg: '{{xg}} xG',
  minute: 'Minute',
  minuteValue: '{{min}}’',
  shots: 'Shots',
  onTarget: 'On target',
  pair: '{{home}}–{{away}}',
});

const fill = (text, params = {}) =>
  String(text).replace(/\{\{(\w+)\}\}/g, (whole, name) => (name in params ? String(params[name]) : whole));

/** The key of one of the renderer's words, as the game's strings name it. */
export const soccerKey = name => PREFIX + name;

/**
 * A `label(name, params)` for the soccer renderer from the view's environment: the page's translation of
 * `soccer.ui.field.<name>`, or the English above when the page has none.
 */
export function soccerLabel(env) {
  return (name, params) => {
    const key = soccerKey(name),
      said = env?.label ? env.label(key, params) : key;
    if (typeof said === 'string' && said !== key) return said;
    return name in SOCCER_LABELS ? fill(SOCCER_LABELS[name], params) : key;
  };
}
