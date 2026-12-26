// The page's fixed parts: #app (every page is drawn into it), #modal (the one dialog), and the 3D gym (#scene).
// The settings load first, because the gym and every page read them. The language starts loading here too
// (languageReady), and main.js draws the first page once it is in; nothing is drawn in words before that. It is not
// awaited here: a top-level await anywhere in the page's modules would split the page's script in two
// (tests/sportChunks.test.js; docs/multisport/perf.md).
import { initLanguage } from '../i18n/index.js';
import { initSettings } from '../settings.js';
import { Arena } from '../arena.js';

export const $ = s => document.querySelector(s);
export const languageReady = initLanguage();
initSettings();
export const app = $('#app');
export const modal = $('#modal');
export const host = $('#scene');
export const arena = new Arena(host);
