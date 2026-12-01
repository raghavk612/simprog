// Recorded crowd sounds that replace the synthesized ones, key by key. Empty: the crowd is all synthesized, and the game
// asks for no audio files. How to add one (and the credits each file needs): src/ui/README.md, "Crowd recordings".
//
// A key is a reaction (cheer, roar, groan, oooh, aww, applause, chant) or a bed level (bed.0 hush ... bed.5 frenzy). The
// value is a path under public/ (or a list of paths: one is picked at random each time), e.g.
//   cheer: ['audio/crowd/cheer-1.ogg', 'audio/crowd/cheer-2.ogg'],
//   'bed.2': 'audio/crowd/bed-2.ogg',
// A recording plays at its own speed (never pitch-shifted), with a small random gain change; a bed recording loops.
export const CROWD_RECORDINGS = {};
