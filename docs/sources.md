# Sources and asset ledger

Research checked October 20–22, 2026; football and boys soccer data fetched December 24, 2026 (UTC). Exact data check times are in `public/data/kangs.json`, `football.json` and `soccer.json`.

| Source | Use | License / treatment |
| --- | --- | --- |
| [KingCo Athletics · Lake Washington boys basketball](https://www.kingcoathletics.com/team/?schoolid=66&sportid=3) (WPA Network team widgets) | Public Varsity, JV and C-Team rosters (numbers, names, heights, positions, grades), 2026–27 schedules (dates, times, venues, game types; final scores when published) and the latest published rosters (2025–26 until 2026–27 rosters are posted); opponent rosters at the same level via each opponent's team page | Factual public data; upcoming games carry no scores; C-Team numbers and missing opponent rosters filled by the game and flagged |
| [KingCo Athletics · Lake Washington football](https://www.kingcoathletics.com/team/?schoolid=66&sportid=1) (WPA Network schedule widgets, `sport_id=1`; Varsity 12, JV 11, C-Team 10) | `public/data/football.json`: the 2026–27 (fall 2026) schedules with dates, times, venues, game types and final scores, built by `scripts/refresh-sport-data.py`; the one Varsity row with no opponent listed (Aug 28 at Cedarcrest) is skipped | Factual public data; no player names kept (rosters empty, the game generates fictional players) |
| [KingCo Athletics · Lake Washington boys soccer](https://www.kingcoathletics.com/team/?schoolid=66&sportid=9) (WPA Network schedule widgets, `sport_id=9`; same level ids) | `public/data/soccer.json`: the 2025–26 (spring 2026) schedules and final scores, the latest complete season (spring 2027 is not posted yet); same script | Factual public data; no player names kept; unscored games keep null points |
| [Lake Washington Boys Basketball](https://www.kangsbasketball.com/hs) | Program context | Reference only |
| [School program information](https://www.kangsbasketball.com/page/show/4151549-lake-washington-high-school) | Lake Washington / Kangs identity | Kangaroo logo supplied by the creators for center court; the sidebar keeps an original K monogram |
| Opponent mascot logos (`public/images/opponents/*.png`) | Identification of opponents in Program HQ, the live score bug, the gym scoreboard and the Real Kangs data view | Opponent mascot logos supplied by the project team for identification; marks belong to their schools. Backgrounds removed; no school endorsement implied |
| [FBLA event](https://www.fbla.org/competitive-events/computer-game-simulation-programming/) | Event context | Reference only |
| [2026–27 guidelines](https://greektrack-fbla-public.s3.us-east-1.amazonaws.com/files/1/High%20School%20Competitive%20Events%20Resources/Individual%20Guidelines/Presentation%20Events/Computer-Game-Simulation-Programming.pdf) | Topic and rubric cross-check | Linked, not republished |
| [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) | Five imported GLB model types | CC0; bundled license in `public/models/LICENSE-Kenney.txt` |
| [NFHS basketball rules](https://www.nfhs.org/sports/basketball/rules) | Introductory rulebook context | Linked; no rulebook reproduced |
| [Three.js](https://threejs.org/) and [GLTFLoader docs](https://threejs.org/docs/#GLTFLoader) | Renderer, loaders, controls | MIT; copy in `public/licenses/Three-MIT.txt` |
| [Vite](https://vite.dev/) | Development / production build | MIT; copy in `public/licenses/Vite-MIT.txt` |
| [EcoQuest](https://github.com/Rishboy39/EcoQuest) | Design reference for the settings dialog, synthesized sounds, accessibility options and language switching | Ideas and structure re-implemented in vanilla JavaScript; no EcoQuest source file is included. Credited in-game. Confirm the project's license/permission before public release |
| [Barlow Condensed](https://fonts.google.com/specimen/Barlow+Condensed) by Jeremy Tribby | Display typography, labels and numbers | SIL OFL, locally bundled; `public/fonts/OFL-Barlow.txt` |
| [Yellowtail](https://fonts.google.com/specimen/Yellowtail) by Astigmatic | Script lettering on the 3D jerseys ("Lake" / "Washington") | Apache License 2.0, locally bundled; `public/fonts/LICENSE-Yellowtail-Apache2.txt` |
| [Barlow](https://fonts.google.com/specimen/Barlow) by Jeremy Tribby | UI and body typography | SIL OFL (same family license), locally bundled; `public/fonts/OFL-Barlow.txt` |

Original code generates the basketball, court, gym shell, hoop/net geometry, player characters, crowd, jersey graphics, and short opt-in sounds. Spoken commentary uses the voices already installed in the player's browser or operating system (the Web Speech API); no speech files or services are bundled. Interface translations (Spanish, Chinese, French, Japanese, Italian, Hindi) were written for this project and are not yet native-reviewed. The three named creators are credited in-game. OpenAI Codex coding assistance is disclosed in credits.

## Import pipeline

Downloaded `kenney_furniture-kit.zip` from the download link on Kenney's original asset page. Extracted `Models/GLTF format/{bench,chair,table,bookcaseClosedDoors,plantSmall1}.glb`. Files remain unchanged. Three.js loads and clones them into the gym, office and locker areas. Scale and placement change at runtime. No proprietary Unity Asset Store content is redistributed.

To bring future Unity-authored objects into this project, export meshes/materials to glTF/GLB with permission from their author. Place GLB files in `public/models/`, document provenance here, and load them through the existing loader. Unity C# components, scene logic, physics and proprietary shaders do not transfer through that export.
