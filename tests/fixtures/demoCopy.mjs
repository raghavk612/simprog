// The judge demo's own copy of the team data, as the tests read it: public/data/demo-kangs.json (src/ui/demoData.js
// DEMO_DATA_FILE, which tests/demoData.test.js holds to the same file). Every test that builds, replays or checks the
// demo season reads this, never public/data/kangs.json, so the demo's pinned moments hold on any snapshot: KANGS_SNAPSHOT
// and `npm run test:long` redirect reads of kangs.json only, and the deploy's daily refresh rewrites kangs.json only.
import fs from 'node:fs';

export const DEMO_COPY = new URL('../../public/data/demo-kangs.json', import.meta.url);
/** A fresh parse of the copy, for one test file to build its demo seasons from. */
export const demoCopy = () => JSON.parse(fs.readFileSync(DEMO_COPY, 'utf8'));
