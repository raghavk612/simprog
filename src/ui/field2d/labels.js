// The field view's own words. No DOM (tests/field2d.test.js). The view never calls the game's translator directly: the
// page hands it one (`opts.t`, the game's `t`), and makeLabel falls back to the English here for any key the page
// lacks. So the view works before its strings are in the locale files, and strings.json beside this file holds the
// same keys in all seven languages in the scripts/i18n-set.mjs format, ready for the foundation to apply.
// Placeholders are the game's: {{name}}.

export const DEFAULT_LABELS = Object.freeze({
  'field2d.aria.football': 'Football field, seen from above.',
  'field2d.aria.soccer': 'Soccer pitch, seen from above.',
  'field2d.aria.waiting': 'No play yet.',
  'field2d.cell.down': 'Down',
  'field2d.cell.ballOn': 'Ball on',
  'field2d.cell.drive': 'Drive',
  'field2d.down1': '1st',
  'field2d.down2': '2nd',
  'field2d.down3': '3rd',
  'field2d.down4': '4th',
  'field2d.downDistance': '{{down}} & {{toGo}}',
  'field2d.downGoal': '{{down}} & goal',
  'field2d.kickoff': 'Kickoff',
  'field2d.try': 'Extra point',
  'field2d.possession': '{{team}} ball',
  'field2d.ballOn': '{{team}} {{yard}}',
  'field2d.midfield': 'Midfield',
  'field2d.drive': '{{plays}} plays, {{yards}} yd',
  'field2d.driveOne': '1 play, {{yards}} yd',
  'field2d.none': 'None yet',
  'field2d.chart.earlier': '+{{n}} earlier',
  'field2d.legend.play': 'Run or pass',
  'field2d.legend.loss': 'Loss',
  'field2d.legend.kick': 'Kick',
  'field2d.legend.turnover': 'Turnover',
  'field2d.legend.score': 'Score',
  'field2d.legend.penalty': 'Penalty',
  'field2d.result.gain': '+{{n}} yd',
  'field2d.result.loss': '−{{n}} yd',
  'field2d.result.noGain': 'No gain',
  'field2d.result.incomplete': 'Incomplete',
  'field2d.result.sack': 'Sack, −{{n}} yd',
  'field2d.result.interception': 'Interception',
  'field2d.result.fumble': 'Fumble',
  'field2d.result.turnover': 'Turnover',
  'field2d.result.downs': 'Turnover on downs',
  'field2d.result.touchdown': 'Touchdown',
  'field2d.result.fieldGoal': 'Field goal',
  'field2d.result.good': 'Good',
  'field2d.result.noGood': 'No good',
  'field2d.result.safety': 'Safety',
  'field2d.result.touchback': 'Touchback',
  'field2d.result.punt': '{{n}}-yd punt',
  'field2d.result.kick': '{{n}}-yd kick',
  'field2d.result.flag': 'Flag',
});

const fill = (text, params = {}) =>
  String(text).replace(/\{\{(\w+)\}\}/g, (whole, name) => (name in params ? String(params[name]) : whole));

/**
 * A `label(key, params)` for the view. `t` is the page's translator (the game's `t`): its answer is used unless it
 * hands the key back untranslated, in which case the English above is filled in.
 * @param {(key: string, params?: object) => string} [t]
 */
export function makeLabel(t) {
  return (key, params) => {
    const said = typeof t === 'function' ? t(key, params) : key;
    if (typeof said === 'string' && said !== key) return said;
    return key in DEFAULT_LABELS ? fill(DEFAULT_LABELS[key], params) : key;
  };
}
