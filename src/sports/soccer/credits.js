// What soccer adds to Credits & sources (src/ui/dialogs.js): the schedule, the rules and the published methods the
// match is built on. Data only, as Help is (help.js): each line is a locale key and the links it names, [address, text].
// The addresses are the ones that were read; docs/sources.md says what was taken from each.
const RULES_NFHS = [
  'https://assets.nfhs.org/umbraco/media/7213076/2024-25-soccer-guide-final.pdf',
  'NFHS Soccer Rules Comparison, 2024–25',
];
const RULES_WIAA = [
  'https://wiaa-dna4aga5arc0gyeb.westus2-01.azurewebsites.net/results/soccer/25-26/2026SpringSoccerPostseasonSOPs.pdf',
  'WIAA Spring Soccer Postseason Procedures, 2026',
];

export const credits = [
  [
    'soccer.credits.schedule',
    { link: ['https://www.kingcoathletics.com/team/?schoolid=66&sportid=9', 'KingCo Athletics'] },
  ],
  ['soccer.credits.rules', { nfhs: RULES_NFHS, wiaa: RULES_WIAA }],
  [
    'soccer.credits.threat',
    {
      link: ['https://karun.in/blog/expected-threat.html', 'Karun Singh, Expected Threat (xT), 2018'],
      project: ['https://github.com/ML-KULeuven/socceraction', 'socceraction'],
    },
  ],
  ['soccer.credits.xg', { link: ['https://github.com/ML-KULeuven/soccer_xg', 'soccer_xg'] }],
  ['soccer.credits.players', {}],
];
