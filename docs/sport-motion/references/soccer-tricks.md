# Soccer trick and technique reference (KANGS title-screen trick reels)

Research by the technique researcher, 2026-12-30. Read-only work: no repo file was changed.
Scope: the ten reel moves (`aroundworld`, `rainbow`, `roulette`, `sombrero`, `elastico`, `stepover`, `croqueta`,
`panenka`, `rabona`, `scorpion`), then dribbling cadence, first touch, passes, shots, goalkeeping, beaten-defender
reactions, and how EA SPORTS FC presents these moves.

---

## 0. How to read this document

### 0.1 Source tags
- **(R)** = I opened the page and read it in this session.
- **(S)** = I saw it only in a search-result snippet and did not open the page. Treat it as weaker evidence.
- **unverified** = I could not confirm it from any source I read. It is my best estimate or general knowledge. Check it
  against footage before relying on it.
- Numbers marked **(est.)** are my own physics or timing estimates (g = 9.81 m/s², no air drag). They are not from a
  source. They are chosen so the motion is physically consistent with the sourced description.
- Quotes are kept under 15 words per source. Everything else is paraphrase.

### 0.2 Coordinates and defaults (matches `src/sports/soccer/stage/tricks.js`)
- **F** = metres forward along the attack (the trick's +x, toward the goal the Kangs attack).
- **S** = metres to the attacker's **left** (same sign as `s` and `lunge` in `tricks.js`). Negative S = his right.
- **Y** = height of the **ball centre** above the grass. A ball at rest has Y = 0.11 (radius R = 0.11 m).
- **t** = seconds from the start of the clip. Each move gives a 2–4 s clip plan.
- The attacker is **right-footed** unless stated. For a left-footer, mirror S and swap every left/right.
- Defender: about 1.83 m tall (est.). Top of head ≈ 1.83 m. Standing reach with an arm up ≈ 2.3 m (est.).
  A ball "over his head" must pass **above him** at Y ≥ 2.1 m, and ideally ≥ 2.3 m.

### 0.3 Flight-time cheat sheet (est., pure physics)
| Ball rises by | Time up | Time to fall the same height |
|---|---|---|
| 0.5 m | 0.32 s | 0.32 s |
| 1.0 m | 0.45 s | 0.45 s |
| 1.5 m | 0.55 s | 0.55 s |
| 2.0 m | 0.64 s | 0.64 s |
| 2.5 m | 0.71 s | 0.71 s |
| 3.0 m | 0.78 s | 0.78 s |

A ball lifted over a defender's head (apex ≈ 2.6 m) stays in the air for about **1.3–1.4 s**. Anything much shorter
cannot physically clear a standing man. Anything much longer gives him time to recover.

### 0.4 The naming trap behind the sombrero complaint
- English Wikipedia has **no** "Sombrero flick" article: the URL returns 404 (R, tried).
- English Wikipedia's **Rainbow kick** article lists **"Coup du sombrero"** as the *French* name for the **rainbow**
  (R, https://en.wikipedia.org/wiki/Rainbow_kick). So "sombrero" is used loosely, and people mix it up with the rainbow.
- Portuguese Wikipedia keeps them apart (R):
  - **Chapéu** ("hat"; also *lençol*, *sombrero*) = lob the ball over an opponent's head, go past him, and recover it
    beyond him, usually before it lands (https://pt.wikipedia.org/wiki/Chapéu_(futebol)).
  - **Lambreta / carretilha** = the rainbow: roll the ball up the back of one leg, then flick it over your own head
    (https://pt.wikipedia.org/wiki/Lambreta_(futebol)).
- **For KANGS:** `sombrero` = the **chapéu**: the ball goes **over the defender's head while the attacker goes around
  him** and collects it on the far side. `rainbow` = the **lambreta**: the ball starts **behind the attacker's standing
  heel** and goes **over the attacker's own head**.

---

## 1. Around the World [aroundworld]

### 1.1 What it is
A juggling trick. The player pops the ball up off one foot. **The same foot** then travels a full circle around the
airborne ball and plays it again before it touches the ground. Wikipedia describes the foot circling over the ball and
returning underneath to play it again. In an **inside** ATW the foot starts toward the other leg. In an **outside** ATW
it starts away from the other leg. It is a showboat move. On its own it does not beat a defender.
- **Also called:** ATW, outside ATW, inside ATW. Variants: Hop the World (HTW: the *other* foot circles), double and
  triple ATW (Lemmens, Palle), Touzani ATW, Mitchy ATW.
- **EA FC:** "Around the World", a juggling skill, **5★** in the FC 24 list (FourFourTwo, R). Input: roll the right
  stick a full circle while juggling (FC 24: FourFourTwo, R; FC 25: hold L2 and roll RS 360°, Push Square, R). FC 24
  also has a "T. Around the World" (roll RS fully clockwise from the top, then flick up).

### 1.2 Sources read
- https://en.wikipedia.org/wiki/Freestyle_football (R): definition; inside/outside; HTW, TATW, MATW, LATW, PATW.
- https://www.soccercoachingpro.com/?p=3441 (R): the ball bounces nearly straight up with no spin; the foot movement
  starts almost the instant the ball leaves the foot; a small bounce on the standing foot buys time.
- https://ultrafootball.com/blogs/ultra-mag/how-to-do-the-around-the-world-trick (R): start from a foot stall; the
  ball should be almost vertical before the loop; weight on the ball of the standing foot.
- https://www.fourfourtwo.com/performance/skills/trick-week-around-world (R): too heavy a touch sends the ball too
  high, which makes it hard to circle quickly. John Farnworth demonstrates; the article gives his record as 85 in a minute.
- https://www.fourfourtwo.com/features/ea-sports-fc-24-skill-moves (R) and
  https://pushsquare.com/guides/fc-25-all-skill-moves-and-how-to-do-them (R): EA input and star rating.
- **Famous match example: none verified.** Searches found freestyle demos and a Neymar advert attempt (FourFourTwo,
  S), but no competitive-match ATW with a match and year. Treat "X did it in match Y" as **unverified**.

### 1.3 Phase breakdown (outside ATW, right foot, 2.6 s clip)
Defender at F = +3.0, facing the attacker. The attacker is standing or walking.

**P1 · 0.00–0.35 s · Toe lift**
- Feet: the right **sole** rolls the ball back about 0.15 m. The right **toes** slip under its front and lift it.
  The left foot is planted 0.2 m to the left of the ball line.
- Ball: rolls back from F +0.30 to +0.15, then pops to Y ≈ 0.6.
- Body: upright with a slight forward lean, arms out low (about 30° from the body). Head down; gaze on the ball.
- Defender: jockey stance, side-on about 30°, knees bent. He holds at about 3 m. Nobody does an ATW with a man in
  their face.

**P2 · 0.35–0.75 s · One settling juggle**
- Feet: right **laces** (instep, ankle locked, toes slightly up) meet the ball at Y ≈ 0.30.
- Ball: goes up to Y ≈ 0.8, then back down. Pure vertical, drift under 0.1 m.
- Body: the standing (left) knee is softly bent and on the ball of the foot. Arms balance.
- Defender: watches. His head follows the ball up and down. He takes half a step in.

**P3 · 0.75 s · The pop**
- Feet: right laces at Y ≈ 0.30, a light vertical pop with **no spin**.
- Ball: rises to an apex of about Y 1.0 (est.: 0.7 m of rise ≈ 0.38 s up, 0.38 s back to the foot).
- Body: a small hop on the left foot (5–10 cm) starts here, to buy time.

**P4 · 0.78–1.10 s · The loop**
- Feet: right thigh lifts to about 45°, knee bent about 90°. The lower leg swings the foot **outward first** (to the
  player's right, S −), **up and over the top of the ball** (the foot passes about 0.1 m above it while the ball is
  still low, at Y ≈ 0.5–0.7), **down the inner side** (between the ball and the left leg), and **back under** the ball.
  Seen from behind the player, the foot moves **anticlockwise**. Seen from the front, it moves clockwise.
  The circle around the ball centre is about 0.45 m across (est.).
- Ball: still rising, Y from 0.3 to 0.9. It must not touch the foot.
- Body: the left-foot hop lands. The torso leans back about 5° to balance the raised leg. Arms are out wide.
  Eyes stay locked on the ball.
- Defender: frozen. He has stopped his approach.

**P5 · 1.10–1.50 s · Wait and re-catch**
- Feet: right foot back under the ball at foot height, laces up, waiting.
- Ball: apex at about Y 1.0 near t 1.13, then it falls. It meets the laces at Y ≈ 0.30 at t ≈ 1.50.
- Body: a small knee give on contact cushions the ball.

**P6 · 1.50–2.60 s · Exit**
- Feet: one more small juggle. Then the attacker lets the ball drop and pushes it with the **outside of the right
  foot** about 1.5 m forward-left (S +), past the defender's right side, and accelerates.
- Defender: unfreezes as the ball drops and steps in, closing at about 2 m/s. He is beaten by the push, turns, and chases.

### 1.4 Defender, phase by phase (summary)
Stands off at 2.5–3.5 m (jockey: low, knees bent, body turned slightly; Wikipedia Jockeying, R) → watches, head
tracking the ball (P2–P5) → closes as the ball comes down (P6) → beaten by the push, turns and chases.

### 1.5 What it must NOT look like
- **Not a step-over.** The foot circles a ball that is **in the air**, not a ball on the ground.
- **Not a half-circle swipe.** The foot must go fully 360° around the ball and come back under it.
- **Not a forward kick.** The pop is vertical. A forward-drifting ball reads as a keepy-up dribble.
- **The ball never touches the ground** between the pop and the re-catch.
- **Not a horizontal circle at ankle height.** The circle is roughly vertical, around the ball.
- **Not Hop the World** unless you mean it: the circling foot is the same foot that popped the ball.

### 1.6 Camera
Front three-quarter on the kicking-foot side (30–40° off his facing). Lens at knee to hip height (0.8–1.0 m),
3.5–5 m away. Frame from the grass to just above his head, with the defender's legs soft in the background.
If the reel allows, 0.5× slow motion over P4.

---

## 2. Rainbow Flick [rainbow]

### 2.1 What it is
Usually while running at a defender, the player traps the ball **behind the heel of his standing leg**, rolls it up the
back of that leg with the **other foot**, and flicks it with the **heel** so it rises behind his back, goes **over his
own head** (and the defender's), and lands ahead of him. Wikipedia's opening line: "a player steps to the side of the
ball and flicks it up" (R).
- **Also called:** rainbow kick, reverse heel flick-over; *carretilha* / *lambreta* (Brazil), *lambretta* (Italy),
  *arco iris* (Spain), *Okocha-Trick* (Germany), **coup du sombrero (France)**, Ardiles flick (UK), "Brazilian" (Romania).
- **EA FC:** Simple Rainbow **4★** (RS down, up, up); Advanced Rainbow **5★** (RS down, hold up, flick up);
  Flair Rainbow **5★** (hold L1 + RS back then forward) (FC 24 list, FourFourTwo, R; FC 25, Push Square, R).
  FC 26 added **Trickster Rainbow, 1–5★** (RS back then forward) (EA FC 26 Gameplay Deep Dive, R).

### 2.2 Sources read
- https://en.wikipedia.org/wiki/Rainbow_kick (R): mechanics; names; history: Kaneco 1968, Chimenti (claimed
  inventor), Ardiles in *Escape to Victory* (1981), İlhan Mansız v Roberto Carlos (2002 World Cup), Franck Songo'o
  (March 2008), Okocha, Neymar. Rarely used in pro football because it usually fails.
- https://pt.wikipedia.org/wiki/Lambreta_(futebol) (R): the same steps. Mansız lifted the ball over his own head and
  Roberto Carlos's, and Carlos fouled him.
- https://www.pannafootballtube.com/skill-moves/the-rainbow-flick (R): feet close together; the ball ends resting
  against the back of the standing leg just above the heel; small hop with both feet; the back heel drives up and
  forward; slight forward lean; the ball must arc forward over the head, not straight up; afterwards cushion it with
  chest, thigh or foot.
- https://www.fourfourtwo.com/performance/skills/showstopping-skills-rainbow-flick (R): the aim is to lift the ball
  over the defender and run off into space (video not transcribed).
- https://jobsinfootball.com/blog/sombrero-flick-soccer/ (R): the rainbow is usually done **facing** the defender;
  the ball is rolled up the leg. The sombrero is done side-on or back-to-defender with two light kicks.
- **Famous examples:** İlhan Mansız (Turkey) over Roberto Carlos (Brazil), 2002 World Cup. Sources split on the match:
  Wikipedia says the semi-final; Sportskeeda and a FIFA Collect listing (S) say the group game (Brazil 2–1 Turkey,
  3 June 2002). Turkey played Brazil in both, so the match is **unverified**. Ardiles, *Escape to Victory* (1981, a film).
  Okocha and Neymar as exponents (no single match verified).

### 2.3 Phase breakdown (right foot rolls, left heel flicks; 3.1 s clip)
Following Wikipedia: the stepping-past foot is the standing leg; the other foot rolls the ball up the back of it;
the standing leg's heel flicks it.

**P1 · 0.00–0.60 s · Approach**
- Feet: jog at 3–4 m/s, touching the ball every second stride with the right laces or outside.
- Ball: 0.5–0.8 m ahead, rolling.
- Body: normal run, head up.
- Defender: starts 4.5 m ahead, backpedalling in a jockey stance. He closes to about 2.0 m by t 0.6.

**P2 · 0.60–0.85 s · Load**
- Feet: the attacker slows to about 2 m/s. The **left foot steps past the ball** and plants just in front of it, heel
  toward the ball. The ball sits 3–8 cm behind the left heel. The **right foot** is behind the ball, with its toes and
  laces under the ball's back-bottom. Feet are close together, ball sandwiched (Panna).
- Ball: still, at Y 0.11, behind the left heel.
- Body: torso leans forward about 10°, arms out low, head down on the ball.
- Defender: sees the attacker slow down and the ball disappear between his feet. He closes in, weight forward, ready
  to stab at the ball. Gap about 1.8 m.

**P3 · 0.85–1.00 s · Roll-up**
- Feet: the right foot's **top/laces** (toes pointing down) rolls the ball up the back of the left **heel and
  Achilles** to the lower calf.
- Ball: Y 0.11 → about 0.25, pinned between the right instep and the back of the left calf.
- Body: weight on the balls of both feet.

**P4 · 1.00–1.10 s · The flick**
- Feet: small hop off both feet (5–10 cm). The **left heel snaps up and back** toward the glute (knee bends to about
  100°) while the right foot drives up.
- Ball: leaves the back of the left calf at about Y 0.4, about 0.15 m behind the body centre. Velocity (est.):
  up 6.5–7 m/s, forward +3 to +3.5 m/s.
- Body: slight forward lean (Panna), arms up and out for balance. The head stays neutral, then the eyes lift to find
  the ball coming over.

**P5 · 1.10–2.50 s · Flight, and running around the defender**
- Ball (est.): rises behind his back, passes over his own head at about Y 2.3, apex about **Y 2.7** roughly 2 m ahead
  of the launch point, crosses directly above the defender at about Y 2.6, lands about **4.5–5 m ahead** of the
  launch point at t ≈ 2.5 (≈1.4 s of flight).
- Feet: the attacker lands from the hop and accelerates, then curves past the defender's side with about a 0.8–1.0 m
  lateral offset.
- Body: head up, tracking the ball.
- Defender: P4–P5 below.

**P6 · 2.50–3.10 s · Collect**
- Feet: the attacker takes the ball on its first bounce with the laces or inside, or cushions it on the thigh or
  chest before it lands (Panna), and runs on.
- Defender: trails 1–2 m behind, chasing.

### 2.4 Defender, phase by phase
- **P1:** jockey at 4.5 → 2.0 m, side-on about 30°.
- **P2:** reads the slow-down as a chance and **closes**, weight forward.
- **P3–P4:** commits. A short stab with the near leg at where the ball was, or he stops dead.
- **P5:** the ball passes about 0.7–0.9 m above his head. His **chin lifts and his head tilts back**, eyes on the
  ball. He turns on the spot (hips rotate 180°) toward the side the ball drops. He may hop with his arms kept down and
  back (he fears a handball). The attacker brushes past within about 1 m.
- **P6:** beaten, chasing 1–2 m behind. (In 2002 Roberto Carlos fouled Mansız instead.)

### 2.5 What it must NOT look like
- **Not a scoop in front.** If the toe lifts a ball that sits in front of the attacker, it is a chip or a sombrero.
  The rainbow ball starts **behind the standing heel**.
- **Not a backheel flick.** The ball must go **up and forward over his own head**, not backward along the ground.
- **Not straight up.** A ball that drops back onto the attacker is a failed rainbow (Panna).
- **Not a flick-up to himself.** It must clear the defender and land beyond him.
- **Not a rabona.** No crossing of the legs.
- **Not a pass.** The arc is slow and high (apex 2.5–3 m) and short (lands 4–5 m ahead), not a 15 m lob.

### 2.6 Camera
Side-on, perpendicular to the run. 9–12 m away, lens at 1.5–2.0 m, frame about 8 m wide (attacker's start to the
landing point) and up to about 3.5 m high. The arc reads as a rainbow over both heads. This is the standard broadcast
look.

---

## 3. Maradona Roulette / Marseille Turn [roulette]

### 3.1 What it is
A 360° spin with **two sole drags**. One foot's sole drags the ball back. The player spins so his **back shields the
ball** from the defender. The other foot's sole drags it on as he completes the turn, and he comes out past the
defender's side. Wikipedia: the first drag takes the ball out of the arc of the tackle (R).
- **Also called:** Marseille turn, roulette, 360, spin, Zidane turn, Maradona turn, double drag-back,
  Laudrup-finten, girosflin, Mooresy roulette. The McGeady spin is a variant.
- **EA FC:** Roulette **3★** (RS rolled in a circle starting from the bottom; right = clockwise, left = anticlockwise);
  Three Touch Roulette **4★** (FC 24, FourFourTwo, R; FC 25, Push Square, R). FC 26 Simplified Skill Moves map
  RS-forward to Roulette (3–4★) or 3 Touch Roulette (5★), and keepers can now do a Roulette (EA FC 26 Deep Dive, R).

### 3.2 Sources read
- https://en.wikipedia.org/wiki/Marseille_turn (R): the first drag is usually with the sole (Zidane sometimes used the
  inside of the foot at speed); the back goes between the opponent and the ball; names; José Farías (alleged
  inventor), Yves Mariot (popularised it in Europe in the 1970s), Maradona, Laudrup and Zidane; McGeady/Ribéry
  variants (behind the standing foot; outside of the boot on the third phase).
- https://soccer-training-info.com/the_roulette_move_by_zidane/ (R): **right sole on the ball, drag it back while
  turning LEFT, plant the right foot, then the left sole as the back faces the defender**; keep the sole in contact
  (no kicking or flicking); stay low with bent knees and arms out; go just before contact.
- https://www.soccercoachingpro.com/?p=3147 (R): hook the top of the ball with the studs; pull it toward the other
  foot; plant the pulling foot between the ball and the defender; arm up; the weaker sole drags it behind you into
  space; both feet briefly leave the ground; accelerate.
- https://www.wemakefootballers.com/master-roulette-turn/ (R): the same two-touch structure; slow during the spin,
  then speed up; best when the defender comes from an angle. (Its sentence on which side the ball ends contradicts
  its own setup. I did not use it for direction.)
- https://www.fourfourtwo.com/features/14-pieces-zinedine-zidanes-most-majestic-skills (R): Zidane's roulettes,
  including Real Madrid v Real Valladolid, **13 September 2003** ("One Roulette and beaten goalkeeper later", then he
  shot over), and a Tokyo Verdy pre-season friendly in 2003/04.
- **Famous examples:** Zidane, Valladolid, 13 Sep 2003 (R, FourFourTwo). Maradona used it throughout his career; no
  single match verified.

### 3.3 Phase breakdown (right sole first, spin to the LEFT = anticlockwise seen from above; 2.2 s clip)
Geometry (est., my derivation from the sourced steps): his back "rolls" around the defender like a wheel. A spin to
the left carries him and the ball out to his **right** (S −), past the defender's **left** side. The mirror version
is left sole first, spin right, exit left. **Our user's note on the current reel: the foot never touches the ball and
the ball just rolls to the side. Each drag must show the sole on top of the ball, moving it.**

**P1 · 0.00–0.40 s · Approach**
- Feet: dribble at 2–3 m/s, short strides.
- Ball: 0.3–0.4 m ahead of the right foot, rolling.
- Body: low, knees bent.
- Defender: closing from 2.5 m to about 1.2 m, squared up, about to tackle.

**P2 · 0.40–0.62 s · Drag 1 (right sole)**
- Feet: the **right sole (ball of the foot and studs) steps on top of the ball** and pulls it **back** about 0.3 m
  toward the left foot. Then the right foot comes off the top of the ball and **plants on the defender's side of it**,
  about 0.15 m beyond it (soccercoachingpro).
- Ball: rolls from F +0.35 to about +0.05, on the ground, with the sole riding on it the whole way.
- Body: the hips start turning **left**. The right elbow and forearm come up and out toward the defender to shield.
  Knees bent, CoM low. Eyes on the ball.
- Defender: **commits**. He stabs his near foot at where the ball was. The tackle meets air, because the ball has been
  pulled out of its arc.

**P3 · 0.62–0.78 s · Pivot, back to the defender**
- Feet: pivot on the right forefoot. The **left leg swings back behind him** (away from the defender) and around.
  At about t 0.75 he faces −F, with his **back to the defender**.
- Ball: now in front of him (in his new facing), near where the left foot will land.
- Body: shoulders and back between the ball and the defender. The gap is 0.3–0.5 m, and contact is allowed.
  He may glance over his right shoulder.
- Defender: his chest is at the attacker's back, perhaps a hand on his hip. His weight is still on the stabbing leg.

**P4 · 0.78–0.98 s · Drag 2 (left sole)**
- Feet: the **left sole lands on top of the ball** and drags it **sideways toward S −** (his original right) about
  0.5–0.7 m while he keeps spinning. **Both feet are briefly off the ground** (soccercoachingpro).
- Ball: rolls about 0.6 m toward S −, on the ground, under the sole.
- Body: still spinning left, through 270°.
- Defender: tries to go round the side the attacker turned toward first. He is off balance and late.

**P5 · 0.98–1.25 s · Finish the turn**
- Feet: the right foot lands. He faces +F again (360°) or slightly toward S −. The first push is with the right
  laces or outside, 1.0–1.5 m forward and to his right.
- Body: drives off. Soccer-training-info (S, snippet) says to burst over 2–3 m.

**P6 · 1.25–2.20 s · Exit**
- Feet: sprint past the defender's left shoulder.
- Defender: turns 180° about 0.3 s late and chases 1–1.5 m behind.

Ball path overall: back about 0.3 m, then sideways about 0.6 m, then forward. **Always rolling on the ground, always
moved by a sole.** Total spin about 0.9 s (est.). Zidane at speed is closer to 0.7 s (unverified).

### 3.4 Defender, phase by phase
Closes and squares up (P1) → stabs at the ball and hits air (P2) → body-to-back contact, weight on the wrong leg (P3) →
reaches round the wrong side and loses balance (P4) → late 180° pivot, chases (P5–P6).

### 3.5 What it must NOT look like
- **Not the ball rolling sideways on its own** (the user's complaint). Each drag shows the **sole on top** of the ball.
- **Not a single drag-back and turn.** That is a drag-back or V-turn. The roulette has two drags and 360°.
- **Not a Cruyff turn.** A Cruyff turn uses the inside of the foot behind the standing leg and has no spin.
- **Not a 180° turn.** The full turn is 360° and ends facing forward.
- **The ball never lifts off the ground.** It is not kicked or flicked (soccer-training-info).
- **The back must shield.** If he spins away from the defender with space between them, it reads as a pirouette,
  not a roulette.

### 3.6 Camera
High three-quarter, close to overhead: 4–6 m up, 6–8 m away, looking down about 45°. That angle shows both the 360°
spin and the lateral ball path. A low side-on camera hides the spin.

---

## 4. Sombrero Flick / Chapéu [sombrero]

### 4.1 What it is
The attacker **lifts the ball over the defender's head**, **runs around him**, and **collects it on the other side,
usually before it lands**. Portuguese Wikipedia (R): lob it over the opponent's head, get past him, recover it beyond
him, generally without it touching the ground. The word *chapéu* is also used for a goal chipped over a keeper.
- **Also called:** chapéu, lençol, sombrero, *vaselina* / *pique* (pt.wiki list), the "hat". In English, "sombrero
  flick". The back-to-defender version is often called the "Neymar flick" (jobsinfootball, R).
  **Not the rainbow** (see 0.4), even though French uses "coup du sombrero" for the rainbow.
- **EA FC:** Sombrero Flick (standing) **5★**: RS up, up, down. Sombrero Flick Backwards / Left / Right (juggling)
  **5★** in the FourFourTwo FC 24 list (R). Some guides list the sombrero flicks at **4★** (VideoGamer FC 24, Driffle
  FC 27, S), so the star rating is **in conflict**. FC 25 juggling input: hold L2 + R1 and flick the left stick
  back/left/right (Push Square, R). FIFA 18 had "Okocha" (running) and "Forward" (bouncing ball) sombreros, 5★ only
  (FourFourTwo, R). There is also a Drag Back Sombrero Flick, 5★, which lifts the ball to about half height (epictrick, R).

### 4.2 Sources read
- https://pt.wikipedia.org/wiki/Chapéu_(futebol) (R): the definition above. (English Wikipedia has no article; 404.)
- https://pt.wikipedia.org/wiki/Lambreta_(futebol) (R): the lambreta/rainbow is a separate trick.
- https://jobsinfootball.com/blog/sombrero-flick-soccer/ (R): the back-to-defender or side-on technique: the standing
  foot goes just under the ball and lifts it gently; a slight jump; the other leg extends with toes up and strikes near
  the toe-end of the laces; lean back; the ball arcs over the defender's "hat"; turn 180° in flight with eyes on the
  ball; take it on the laces, thigh, or with a head nod.
- https://www.sikana.tv/en/sport/soccer-skills-the-sombrero (R): receive a ball at about waist height as the
  defender closes; flick it with the top of the foot; keep the arch **low** (practise with about 2 m of height) or he
  can adjust; go round him and reach it first.
- https://www.fourfourtwo.com/performance/skills/showstopping-skills-sombrero-flick (R): Ronaldinho and Neymar as
  exponents (video not transcribed).
- https://en.wikipedia.org/wiki/1958_FIFA_World_Cup_final (R): Pelé took control in the box, chipped the ball over the
  defender, and smashed it past Kalle Svensson; 55th minute; 29 June 1958, Råsunda, Solna; Brazil 5–2 Sweden.
- https://thesefootballtimes.co/2018/11/26/how-pele-at-just-17-dominated-the-1958-world-cup-final/ (R): Nílton
  Santos crossed; Pelé had his **back to goal**, chested it, twisted away from the nearest marker, **lifted it over the
  next defender's head**, and volleyed it past the keeper. The defender is not named. Others say Bengt Gustavsson (S),
  so the name is **unverified**.
- https://theanalyst.com/articles/anatomy-of-a-goal-gazzas-redemption-25-years-on/ (R) and
  https://www.uefa.com/uefaeuro/history/news/0253-0d81609529fe-424d8a9afc77-1000--ten-great-euro-moments-gazza-s-moment-of-magic
  (R): England 2–0 Scotland, Euro 96, Wembley, **15 June 1996**. Anderton's one-touch pass; **the ball bounced up**;
  Gascoigne **flicked it over Colin Hendry's head with his left foot** and, **before it hit the ground**, volleyed it
  past Andy Goram with his right. About the 79th minute, 60 seconds after Seaman's penalty save.
- https://www.magicgameworld.com/ea-sports-fc-24-how-to-do-a-sombrero-flick/ (R): EA input; 5★; the ball goes over
  the player's head.
- https://www.epictrick.com/en/fifa-20-tutorial-skill-drag-back-sombrero-flick (R): the drag-back variant.

### 4.3 Phase breakdown, Form A (the match chapéu, Gascoigne / Pelé style; 2.6 s clip) — **use this for the reel**

**P1 · 0.00–0.50 s · Run in and receive**
- Feet: running at 3–4 m/s toward the defender.
- Ball: arrives bouncing from a pass (or the attacker pops it off a bobble), coming up to Y 0.3–0.5 about 1.2–1.5 m
  in front of the defender. The ball must be off the ground: you cannot lift a ball sitting flat on the grass this way.
- Body: head up, then down to the ball.
- Defender: closing from 2.5 m to about 1.4 m, **squared up** (hips square to the attacker), weight on his toes,
  arms slightly out, ready to block.

**P2 · 0.50–0.62 s · The lift (one touch)**
- Feet: the plant foot goes beside and just behind the ball. The lifting foot (Gascoigne used his **left**) meets the
  rising ball with the **top of the foot near the toes** (instep/laces, ankle locked, toes slightly up) in a **short
  upward dab with almost no follow-through**.
- Ball: leaves at Y ≈ 0.3–0.4. Velocity (est.): up about 6.7 m/s, forward 2.3–2.6 m/s.
- Body: leans back slightly (about 10°), arms out. Eyes on the ball, then straight up to the defender and the space
  behind him.
- Defender: 1.2–1.5 m away, often mid-step toward the ball.

**P3 · 0.62–1.95 s · Over his head, round his side**
- Ball (est.): passes **directly above the defender** (F ≈ +1.3 from the lift point) about 0.55 s after the lift, at
  **Y ≈ 2.5**. Apex Y ≈ 2.6 at F ≈ +1.6. Falls to volley height (Y 0.6–0.8) at about **F +3.0**, 1.3 s after the lift.
  Keep the arch low, about 2–2.6 m apex (Sikana: a high ball gives him time).
- Feet: the attacker runs **around** the defender on a curved path, passing his shoulder with about 0.8–1.0 m
  lateral offset, close enough nearly to brush him. Run speed about 3–4 m/s (est.: the path is about 3.5–4 m long in
  1.3 s).
- Body: head up, **eyes on the ball over the defender's head**. Arms pump. The near arm may fend.
- Defender: see 4.5.

**P4 · 1.95–2.30 s · Collect before it lands**
- Feet: volley with the **other** foot before it bounces (Gascoigne: right-foot volley; Pelé: volley). Laces, knee
  and head over the ball, strike the centre or top half (WMF volley guide, R). Or control it on the thigh or chest
  and run on.
- Ball: struck at Y 0.6–0.8, 1.5–2 m behind the defender.
- Defender: facing the wrong way, 1.5–2 m behind the attacker.

**P5 · 2.30–2.60 s · Payoff**
- The ball flies at goal, or the attacker runs on with it.

### 4.4 Phase breakdown, Form B (back to the defender, the "Neymar flick"; possibly what FC's standing sombrero shows; 2.8 s clip)
- **P1 0.00–0.40:** the attacker receives with his **back to the defender**, who presses at about 1.0 m behind him.
- **P2 0.40–0.65:** one foot slides just under the ball and **lifts it gently** to Y ≈ 0.4–0.5, with a small hop
  (jobsinfootball).
- **P3 0.65–0.75:** the **other** foot extends, **toes up**, and strikes the ball near the toe-end of the laces,
  **upward and backward**. He leans back.
- **P4 0.75–2.05:** the ball goes up over his own head and the defender's, apex about Y 2.8 directly above the
  defender. The attacker **turns 180°** while it is in the air, eyes on it, and runs round the defender.
- **P5 2.05–2.80:** he takes it on the laces with toes up, or on the thigh, or nods it down (jobsinfootball), and runs on.
- **Defender:** pressing his back (P1) → sees the ball pop up and loses it over his own head (P3) → head snaps back,
  he turns the wrong way or late → beaten.

### 4.5 Defender, phase by phase (Form A)
- **P1:** closing, squared up, 2.5 → 1.4 m.
- **P2:** mid-lunge or set to block a shot or a dribble at ground level.
- **P3:** **chin up, head tilts back, eyes follow the ball over himself**. He plants and starts to spin 180°, usually
  late. He may take a reflex hop with his arms pulled back. The attacker goes past his shoulder. Because the attacker
  ran *around* him, he is often bumped off-line and stumbles (the user's note 6 asks for this to be physical: a step
  or two of lost balance, not a rigid tilt).
- **P4:** turned the wrong way, 1.5–2 m behind the strike.

### 4.6 What it must NOT look like (this is what the user called "a regular flick")
- **Not a flick-up to yourself.** If the ball goes up and comes down in front of the attacker, it is a keepy-up.
- **Not a lob or pass.** It must go **directly over the defender's head**, not beside him.
- **Not a chip where the attacker doesn't go round.** The attacker must **go around the defender** and collect it on
  the far side.
- **Not a low knock past his side.** That is a knock-and-run.
- **Not too high or too slow.** An apex above about 3.5 m reads as a hoof and lets him recover (Sikana).
- **Not a rainbow.** No rolling up the back of the leg and no heel flick.
- **Best version: no bounce.** The chapéu is ideally collected before it lands. A bounce first is weaker but acceptable.

### 4.7 Camera
Side-on, perpendicular to the attacker→defender line. Lens low-ish (1.2–1.6 m) and 8–10 m away, so the ball's arc
passes over the defender's head against the background. Offset 15–20° toward the side the attacker runs round, so his
curved path separates from the defender's body. Keep the whole arc (lift → over → volley) in frame; about 5 m wide.

---

## 5. Elastico / Flip-Flap [elastico]

### 5.1 What it is
A one-foot feint with **two touches that blur into one**. The **outside** of the dominant foot pushes the ball a short
way toward the dominant side. The same foot wraps round the ball, and its **inside** snaps the ball back the other way.
Then the attacker explodes past. Wikipedia: "a dribbling move, or feint, in football used to trick a defensive player"
(R).
- **Also called:** elástico, flip-flap, "the Gaúcho" (after Ronaldinho), akka (aerial version), snakebite, zigima,
  la culebrita, El Ghorraf (Salah Assad's running version).
- **EA FC:** Elastico **5★** (roll RS from right, round the bottom, to left); Reverse Elastico **5★**; Triple
  Elastico, Elastico Chop, Hocus Pocus **5★**; In-Air Elastico (juggling) (FC 24, FourFourTwo, R; FC 25, Push Square,
  R). FC 26 added Elastico Variation **5★**, from a jog: hold L2 + RS right-back-left (EA FC 26 Deep Dive, R).

### 5.2 Sources read
- https://en.wikipedia.org/wiki/Elastico (R): the steps (outside pushes toward the dominant side, the foot goes round,
  the inside pushes to the other side) and the explosive start that sells it. Invented by Sérgio Echigo; Rivellino
  learned it in 1964 and showed it to the world at the **1970 World Cup**. Rivellino said Echigo invented it and he
  perfected it. Later exponents: Romário, Ronaldo, **Ronaldinho**, C. Ronaldo, Neymar, Rashford.
- https://www.pannafootballtube.com/skill-moves/the-elastico (R): ball close, slightly in front and to the side of
  the dominant foot; outside push **at most 20–30 cm**, loose ankle; wrap and snap back with the inside **within a
  fraction of a second**; the second touch is firmer; then explode.
- https://www.soccercoachingpro.com/?p=2549 (R): touch near the toes on the outside; **keep the foot in contact**
  throughout; shift your weight and **drop the shoulder** toward the push; push about a metre the other way, then
  sprint.
- https://www.fourfourtwo.com/performance/skills/showstopping-tricks-elastico (R): weight shifts from the outside of
  the foot to the inside; it often ends in a nutmeg; Ronaldinho is its master.
- https://fourfourtwo.com/news/fifa-23-skill-moves-how-to-do-the-elastico (R): EA FC elastico, 5★; standing in the
  box to fake one way and exit the other.
- https://bleacherreport.com/articles/1466811-ronaldinhos-most-entertaining-youtube-clips (R): an elastico through a
  team-mate's legs in an AC Milan warm-up (not a match).
- **Famous examples:** Rivellino, 1970 World Cup (Wikipedia, R; no specific match given). Ronaldinho: no specific
  match verified. Bleacher Report (S) mentions one at the Bernabéu on 19 Nov 2005, **unverified**.

### 5.3 Phase breakdown (right foot, exit to the left; 1.8 s clip)

**P1 · 0.00–0.60 s · Slow approach**
- Feet: walk or jog slowly (1.5–2.5 m/s).
- Ball: 0.3–0.5 m ahead, slightly right of centre (S ≈ −0.1).
- Body: balanced, weight ready to shift. Eyes flick between the ball and the defender's hips.
- Defender: 1.5–2.0 m away, jockey stance, side-on about 30°.

**P2 · 0.60–0.72 s · Outside push (the fake)**
- Feet: the **outside of the right foot** (little-toe side, near the toes; ankle turned in, loose) pushes the ball
  **15–30 cm to the right** (S −) and slightly forward.
- Body: **right shoulder drops**, torso and head lean right, hips open slightly right. The weight shifts onto the
  standing left leg while the upper body sells "right".
- Defender: **bites**. His weight shifts to his left (the attacker's right). He leans or takes a small step.

**P3 · 0.72–0.80 s · Wrap**
- Feet: the right foot **rides round the front-right of the ball, keeping contact** (soccercoachingpro). The ankle
  turns out until the **inside of the foot** (arch/instep) is on the ball's right side.
- Ball: almost stopped, Y 0.11.

**P4 · 0.80–0.88 s · Inside snap (the real touch)**
- Feet: the **inside of the right foot** snaps the ball **back across to the left** (S +) and forward, **firmer**
  than the first touch.
- Ball: travels about 0.5–1.0 m diagonally forward-left at 3–4 m/s (est.).
- Body: the hips whip left. The right foot lands beyond the ball to the left. The shoulder comes back up.
- Defender: his weight is on the wrong foot.

**P5 · 0.88–1.80 s · Explode out**
- Feet: push off the right foot, with the left crossing for the first big stride.
- Body: low and forward, head up. He passes the defender's right side (the attacker's left) at 0.5–1.0 m. If the
  defender's feet split, the snap goes **through his legs** (a nutmeg).
- Defender: tries a crossover step back toward the ball, too late. He turns and chases.

Total contact time across P2–P4 is about 0.25 s (est.). It should read as a single rubbery "snap".

### 5.4 Defender, phase by phase
Jockeying at 1.5–2 m (P1) → leans or steps toward the fake side (P2) → stranded, weight wrong (P3–P4) → crossover step
too late, legs may open for a nutmeg (P5) → turns and chases.

### 5.5 What it must NOT look like
- **Not two separate touches with a pause.** That reads as an "outside cut then inside cut". The two touches fuse.
- **Not a step-over.** The foot **touches** the ball on both parts.
- **Not a croqueta.** One foot does both touches.
- **Not the reverse elastico** unless you mean it: the reverse goes inside first, then outside.
- **Not a big first push.** The fake moves the ball 30 cm at most. A wide first touch turns it into a dribble.
- **Not without the explosion.** Without a burst of pace afterward, it does not beat anyone.

### 5.6 Camera
From behind the defender's shoulder, slightly off-axis and slightly elevated (1.8–2.5 m), looking at the attacker. You
see the ball go one way, the defender's hips follow, and the ball snap back past him. Alternative: high behind the
attacker, the classic end-on broadcast angle.

---

## 6. Step-over / Scissors [stepover]

### 6.1 What it is
A feint with **no ball contact**: a foot circles round the **front** of the ball as if to take it one way. The player
then takes it the **other** way, usually with the outside of the other foot, and changes pace. Wikipedia: it fools the
defender into thinking the attacker will move in a direction he doesn't intend (R).
- **Also called:** pedalada, the Denílson, scissors, the Roeder shuffle. Some coaches use "scissors" for the reverse
  (outside-to-inside) step-over. Usage is **inconsistent**, and Wikipedia treats them as one family.
- **EA FC:** Stepover **2★** (RS rolled from the top to the side); Reverse Stepover **2★** (side to top) (FC 24,
  FourFourTwo, R). FC 25 added Step Over Ball 4★ and Toe Drag Stepover 5★ (S, EA FC 25 deep dive snippet). FC 26 added
  **Explosive Stepover 3–5★** and **reduced the speed boost during step-overs** (EA FC 26 Deep Dive, R).

### 6.2 Sources read
- https://en.wikipedia.org/wiki/Step_over (R): definition; names; Pedro Calomino (1910s, claimed inventor); Luis
  Indaco (1920s–30s); Law Adam ("Adam the Scissorsman"); Biavati (1930s); Glenn Roeder (1980s, Newcastle); Ronaldo
  popularised it in the mid-1990s; C. Ronaldo and Neymar today.
- https://jobsinfootball.com/blog/skills/step-over-soccer/ (R) and
  https://www.wemakefootballers.com/news/how-to-master-a-step-over/ (R): inside and outside step-overs; the foot swings
  round the **front** of the ball without touching it; the exit is with the outside of the foot; slow approach, then a
  burst; angle the body toward the fake; look up.
- https://www.tsukuba.ac.jp/en/research-news/20260521110000.html (R): a study of skilled scissors feints. Skilled
  dribblers **close the distance to the defender while keeping body speed high**, keep the speed difference small,
  then **accelerate sharply at the decisive moment**. They use **minimal foot lift** and **pronounced trunk
  inclination**, and drive the acceleration from a flex-then-extend of the supporting knee.
- https://pmc.ncbi.nlm.nih.gov/articles/PMC6215843/ (R, Jackson et al. 2018, *Frontiers in Psychology*): defenders
  read step-overs. The **lower body is the main source of the deception**. Upper-body cues matter early; lower-body
  cues after the foot passes the ball. Less-skilled defenders are most fooled about **120 ms before** the foot reaches
  the ball. In the stimuli, the lead foot moved in front of and across the ball, then the player went the other way.
- **Famous examples:** Ronaldo (mid-1990s) and Cristiano Ronaldo, as exponents. No single match verified.

### 6.3 Phase breakdown (classic single step-over: right foot fakes right, outside of the left foot exits left; 1.9 s clip)
For a reel, a double (right then left, exit with the outside of the right) reads even better. Chain P2 twice, about 0.3 s
each.

**P1 · 0.00–0.60 s · Approach at pace**
- Feet: dribbling at 3–5 m/s. Keep the speed up while closing in (Tsukuba).
- Ball: 0.4–0.6 m ahead, rolling.
- Body: head up.
- Defender: backpedalling in a jockey stance, 2.5 → 1.5 m.

**P2 · 0.60–0.90 s · The step-over**
- Feet: the **right foot** lifts **only a little** (foot 0.1–0.25 m off the grass) and **circles round the front of
  the ball**, 0.15–0.25 m ahead of it, from the ball's left (inside) **across to its right (outside)**, **without
  touching it**. It plants 0.3–0.4 m right of the ball and slightly ahead.
- Ball: untouched, still rolling slowly forward about 0.3 m.
- Body: **trunk inclines right**, right shoulder drops, head and eyes glance right. The left arm swings across. It
  should look exactly like the set-up for a right-foot push to the right.
- Defender: see below.

**P3 · 0.90–1.00 s · Load and push off**
- Feet: the right (now supporting) knee **flexes, then extends hard** (Tsukuba), launching the body left.

**P4 · 1.00–1.10 s · Exit touch**
- Feet: the **outside of the left foot** (little-toe side) pushes the ball forward-left (S +) at 35–45° off the line,
  1.0–1.5 m.
- Body: upright, then driving forward.

**P5 · 1.10–1.90 s · Accelerate**
- He goes past the defender's right side (the attacker's left) about 1 m clear.

### 6.4 Defender, phase by phase
- **P1:** jockeying, side-on, low.
- **P2:** **commits to the fake** (a beaten defender reads the early cues). His weight goes to his left (the
  attacker's right), with a lean or a lateral step.
- **P3–P4:** on the wrong foot, hips turned the wrong way. He tries a crossover step back.
- **P5:** about 1 m beaten. He reaches with a leg or an arm, turns, and chases.

### 6.5 What it must NOT look like
- **The foot never touches the ball** in the step. Contact makes it a drag or a cut.
- **Not behind the ball.** The foot passes **in front of** the ball. Passing behind reads as a Cruyff-style drag.
- **Not a high hurdle over the top.** Foot lift is minimal (Tsukuba).
- **Not a slow fake with no change of pace.** The burst is half the move (jobsinfootball; Tsukuba).
- **Not an elastico.** No outside push first.
- **The exit goes opposite the fake.** Going the same way is a different move.

### 6.6 Camera
Front three-quarter from the defender's side (behind him, 20–30° off-axis), 2–3 m up and 6–8 m back. The fake and the
defender's lean read together. Alternative: end-on high behind the attacker.

---

## 7. La Croqueta [croqueta]

### 7.1 What it is
A quick **side-foot to side-foot** transfer. The **inside** of one foot pushes the ball **sideways** to the inside of
the other foot, which immediately pushes it **forward**: an L-shape that slides the ball across a defender's tackling
foot. It is all on the ground and very fast. Michael Laudrup is credited with it; Andrés Iniesta made it his
trademark.
- **Also called:** la croqueta, the "Lane Change" in EA FC. **There is no English Wikipedia article** (404, R, tried).
- **EA FC:** **"Lane Change (la croqueta)"**: EA's own wording in the FC 26 Deep Dive (R). There it was made faster
  and **no longer pushes the ball forward at the end**. Lane Change Left/Right **4★**: hold L1 + hold RS left/right
  (FC 24, FourFourTwo, R; FC 25, Push Square, R).

### 7.2 Sources read
- https://jobsinfootball.com/blog/skills/la-croqueta/ (R): the ball between the feet, about shoulder width, slightly
  to the dominant side; the dominant foot pushes it **sideways** (not forward) to the inside of the other foot, which
  pushes it on **almost in the same motion**: an "L-shaped" movement; slow down to draw him in, then burst; watch his
  feet. Example: **Iniesta v Chelsea (Champions League), skinning Gary Cahill** (year not given; Cahill was at Chelsea
  in 2012 and 2018, so the year is **unverified**).
- https://www.espn.com/soccer/story/_/id/37506736/iniesta-croqueta-kroos-shuffle-modern-football-best-signature-moves
  (R): side-foot to side-foot; Iniesta slaloms past one or two defenders by shifting his weight; he borrowed it from
  Laudrup, who said it sets you up for the next pass.
- https://www.ea.com/en/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-gameplay-deep-dive (R): EA's Lane Change notes.

### 7.3 Phase breakdown (right foot first, exit left; 1.6 s clip)

**P1 · 0.00–0.60 s · Slow approach**
- Feet: 1.5–2.5 m/s, short steps.
- Ball: 0.3 m ahead, between the feet, slightly right.
- Body: low, knees bent, arms slightly out.
- Defender: closing to 1.0–1.2 m and getting ready to tackle, one leg reaching.

**P2 · 0.60–0.72 s · Touch 1 (sideways)**
- Feet: the **inside (arch) of the right foot** pushes the ball **sideways left**, 0.45–0.55 m, from in front of the
  right foot to in front of the left. It does not go forward.
- Ball: rolls at about 3–4 m/s (est.), Y 0.11.
- Body: hips glide left in a lateral shuffle or tiny hop, staying low.
- Defender: his tackling foot stabs at where the ball was. The ball slides across in front of it.

**P3 · 0.72–0.85 s · Touch 2 (forward)**
- Feet: the **inside of the left foot** meets the ball almost without stopping it and pushes it **forward**
  (slightly left), 0.8–1.2 m.
- Body: weight onto the left, then driving forward.
- Defender: stretched on one leg, off balance.

**P4 · 0.85–1.60 s · Burst**
- He passes the defender's right side (the attacker's left), close.
- Defender: turns and chases.

The two touches together take about 0.25 s (est.). The ball never leaves the ground.

### 7.4 Defender, phase by phase
Closing to 1 m (P1) → stabs a foot at the ball (P2) → left on one leg as the ball slides across his foot (P3) → turns
late and chases (P4).

### 7.5 What it must NOT look like
- **Not a step-over.** There are two real touches and no feint over the ball.
- **Not an elastico.** It uses **two feet**, not one.
- **Not a sole drag or roll.** The contact is with the **insides** of the feet.
- **Not two forward dribble touches.** Touch 1 is **sideways**. The path is an L.
- **The ball stays on the ground.**
- **Not slow.** If the gap between the touches is visible, it reads as a pass between his own feet.

### 7.6 Camera
High front three-quarter (4–6 m up, from the defender's side) to show the L-shaped ball path and the tackle foot it
slips past. Alternative: low front-on, at the defender's eye line.

---

## 8. Panenka penalty [panenka]

### 8.1 What it is
A penalty where the taker shapes to hit a corner but **chips the ball softly down the middle**, so it floats in after
the keeper has dived to one side. Wikipedia: the taker "gives a light touch underneath the ball" (R).
- **Also called:** Panenka, *cavadinha* (Brazil; pt.wiki Chapéu, R), dink, chipped penalty.
- **EA FC:** there is no skill-move entry. In penalties, the chip variant is a modifier on the shot button
  (**unverified**; I did not read an EA page for it).

### 8.2 Sources read
- https://en.wikipedia.org/wiki/Panenka_(penalty_kick) (R): the technique; risky because a keeper who stays up or
  steps back can save it, and a slowing run-up can give it away. In the original, Maier **dived left** and Panenka
  chipped it into the middle. Later: Zidane (2006 World Cup final); Pirlo v England, Euro 2012 quarter-final
  (Italy won the shoot-out 4–2).
- https://en.wikipedia.org/wiki/UEFA_Euro_1976_final (R): 2–2 after extra time; Hoeneß had blazed over, so
  Czechoslovakia led 4–3; Panenka took a **short, stuttering run-up** and **gently** struck the ball in an arc into
  the middle while Maier, having dived, was on his knees; Czechoslovakia won 5–3 on penalties; **20 June 1976**, Red
  Star Stadium, Belgrade.
- https://www.uefa.com/uefaeuro/history/news/0254-0d7bf20f3c7c-b771e0f19059-1000--panenka-relives-his-chip-for-glory
  (R): he reasoned that a keeper diving into a corner cannot spring back up; he delayed the kick and chipped it
  lightly; he practised it betting chocolate and beer against keeper Ivo Viktor.
- https://en.wikipedia.org/wiki/2006_FIFA_World_Cup_final (R): Zidane's Panenka in the 7th minute; it hit the
  **underside of the crossbar** and bounced over the line; **9 July 2006**, Olympiastadion, Berlin.
- **Run-up conflict:** Wikipedia's final article says short and stuttering. A search snippet (S, UEFA) says he started
  from just outside the box, accelerated, and slowed at the strike. Both agree he **decelerates** into the kick.

### 8.3 Phase breakdown (right foot; 3.0 s clip; ball on the spot, 11 m from the goal line)

**P1 · 0.00–1.20 s · Run-up**
- Feet: from 4–6 m behind the ball, at a slight angle (about 20–30°, from the left side for a right-footer).
  Normal penalty pace, then **decelerate and stutter** over the last two strides.
- Body: upright, eyes on the keeper, then on the ball.
- Keeper: set on his line, centred. Feet about shoulder width, knees bent, weight on the balls of the feet, hands at
  waist height (see 14.1).

**P2 · 1.20–1.32 s · Plant and dink**
- Feet: the left foot plants beside the ball, 0.2–0.3 m to its left, level with it or slightly behind. The right leg
  swings with a **normal-looking backswing**, but at contact it **slows**: the **instep and toe area slide under the
  ball** with the ankle locked and toes down, and there is **little follow-through**.
- Ball: leaves at about 12 m/s, about 30° up (est.).
- Body: upright to slightly back, arms out. Head down at contact.
- Keeper: **dives** (it must be early or at the strike) at full stretch to one side (Maier went left).

**P3 · 1.32–2.35 s · Float**
- Ball (est.): apex Y ≈ **2.1–2.3** about 6–7 m from the spot. It crosses the goal line about **1.0 s** after contact
  at Y ≈ 1.3–1.8, within 0.5 m of the centre of the goal. (Zidane's went higher and clipped the bar at 2.44 m.)
- Keeper: on the ground 2–2.5 m to one side, landing on his hip and forearm (user note 5), looking back over his
  shoulder at the ball. Maier was on his knees.

**P4 · 2.35–3.00 s · Net**
- The ball drops into the middle of the net. The taker turns away.

### 8.4 The opponent (the keeper), phase by phase
Set on the line (P1) → **commits to a full dive to one side** at the plant/strike (P2) → down on his side, helpless,
head turning to watch it float in (P3) → stays down or slaps the turf (P4). The keeper's early dive **is** the move.
Without it, it is just a soft chip.

### 8.5 What it must NOT look like
- **Not a driven shot down the middle.** It is slow and floated, about half the speed of a normal penalty.
- **Not an open-play chip over a rushing keeper.** It is a penalty from the spot.
- **Not over the bar.** It crosses the line under 2.44 m.
- **The keeper must go first.** If he stays up and catches it, that is a failed Panenka.

### 8.6 Camera
Behind the taker, centred, lens 2–3 m up and 6–8 m behind the spot, with the whole goal in frame. The keeper going
one way and the ball floating to the middle read at once. Alternative: reverse angle from behind the net, low.

---

## 9. Rabona [rabona]

### 9.1 What it is
A kick (shot, cross or pass) where **the kicking leg wraps behind the standing leg** to hit the ball. It is used when
the ball is on the "wrong" side for the strong foot, or just for flair. Wikipedia: "the kicking leg is crossed behind
the back of the standing leg" (R).
- **Also called:** rabona; *chaleira* ("kettle") or *letra* ("letter") in Brazil; originally *incrociata* in Italy.
- **EA FC:** EA lists a **Rabona Fake** (while jogging) **5★**: hold L2 + shot/cross, then X with the left stick
  down (FC 24, FourFourTwo, R; FC 25, Push Square, R). Real rabona shots and crosses appear as contextual animations
  (**unverified**).

### 9.2 Sources read
- https://en.wikipedia.org/wiki/Rabona (R): definition; named after **Ricardo Infante**, Estudiantes v Rosario Central,
  **1948**, and the *El Gráfico* cover showing him as a truant schoolboy; **Pelé, 1957**, the first filmed rabona;
  Giovanni Roccotelli popularised it in Italy in the 1970s.
- https://www.soccercoachingpro.com/?p=2359 (R): standing foot **20–30 cm** from the ball, with the **ball on its
  outside**, pointing at the target; arms out; lean back slightly, away from the ball; the kicking leg swings behind
  and up, knee bent, then straightens just before contact; strike the **lower half** of the ball; swivel the shoulders
  to the target; both feet may leave the ground.
- https://wemakefootballers.com/news/how-to-master-a-rabona (R): plant the weaker foot **7–10 in (18–25 cm)** from
  the ball, pointing at the target; lean back and away; wrap the kicking foot behind the planted foot and bend that
  knee; both feet leave the ground after contact. Photos: Marcos Rojo, 2014 World Cup; Lamela.
- **Contact-surface conflict:** soccercoachingpro says the "upper outside part of the laces"; WMF says "outside of the
  boot". Both still describe the leg crossing **behind**. Biomechanically (est.), a right foot moving right-to-left
  behind the left leg leads with its **laces and inside (medial) side**. **Animate laces/instep contact, toes pointing
  down and slightly in, and treat "outside" as unverified wording.**
- **Famous examples:** Infante, 1948 (Wikipedia, R). **Erik Lamela** (left-footed: left foot behind the right leg),
  Tottenham v Arsenal at the Emirates, **14 March 2021**; won the 2021 **Puskás Award** and the PL Goal of the Season;
  Arsenal won 2–1 and Lamela was sent off (all S: Yahoo, Sky, Tottenham snippets).

### 9.3 Phase breakdown (right-footed shot with the ball on his LEFT; 2.0 s clip)

**P1 · 0.00–0.80 s · Approach**
- Feet: the attacker runs with the ball **on his left side** (S + 0.25), e.g. drifting infield, where he would
  normally have to use his weak left foot.
- Defender: 2–3 m ahead and to the attacker's left-front, showing him onto the left foot and set to block a left-foot
  shot or cross.

**P2 · 0.80–0.95 s · Plant**
- Feet: the **left foot plants to the right of the ball**, 0.20–0.30 m away, roughly level with it, toes at the target.
  The **ball is on the outside of the left foot**.
- Body: leans back slightly and **away** from the ball (to the right). Arms wide, left arm up and out. Eyes on the ball.

**P3 · 0.95–1.05 s · Wrap**
- Feet: the **right leg swings round behind the left leg**: the knee bends (heel toward the buttock), and the right
  thigh crosses behind the left calf.
- Body: hips turn slightly left.

**P4 · 1.05–1.08 s · Contact**
- Feet: the right knee **straightens just before contact**. The foot hits the **lower half** of the ball with the
  laces/instep from behind the left leg.
- Ball: a shot at about 15–20 m/s (est.); a cross 15–20 m/s with lift and curl (est.).

**P5 · 1.08–1.40 s · Follow-through**
- Feet: the right leg carries on across to the left. **Both feet may leave the ground**. He lands on the right foot,
  maybe with a stumble step.
- Body: the shoulders swivel to the target.

**P6 · 1.40–2.00 s · Payoff**
- The ball goes past the defender toward goal or the far post.

### 9.4 Defender, phase by phase
Set to block the expected left-foot strike, 2–3 m off (P1) → reads "he's going to take it on the left" and starts a
block or slide toward that line (P2–P3) → the disguised, early strike beats his block, or goes through his legs
(Lamela's is said to have done so: **unverified**) (P4) → his head turns to follow the ball (P5–P6).

### 9.5 What it must NOT look like
- **Not a cross-body kick.** The kicking leg must pass **behind** the standing leg, not in front.
- **Not a backheel.**
- **Not a trivela.** An outside-of-the-foot hit with no leg cross is a different move.
- **Not a plant behind the ball.** The ball sits **beside** the standing foot, on its outside.

### 9.6 Camera
Rear three-quarter from the ball's side (for a right-footer: behind and to the left), lens at 1.2–1.6 m, 4–6 m away,
so the right leg is visibly passing behind the left calf. Alternative: side-on from the ball's side.

---

## 10. Scorpion kick [scorpion]

### 10.1 What it is
The body **pitches forward**, the hands go to the ground, and the **heels or soles** whip up behind the player's back
to kick a ball that is behind or above him. Wikipedia: "placing the hands on the ground to lunge the back heels
forward" (R).
- **Also called:** scorpion, reverse bicycle kick, *balancín* ("seesaw", the original name), back hammer kick.
  Variants: standing (Ibrahimović), spinning (Biava).
- **EA FC:** no skill-move entry. It appears, if at all, as a contextual shot animation (**unverified**).

### 10.2 Sources read
- https://en.wikipedia.org/wiki/Scorpion_kick (R): definition; created by **Arsenio Erico**, Independiente v Boca
  Juniors, **12 August 1934**; popularised by **René Higuita** at Wembley in 1995.
- https://en.wikipedia.org/wiki/René_Higuita (R): **6 September 1995**, friendly v England, Wembley; he jumped forward,
  put his legs over his head and cleared the ball with his heels; the ball came from Jamie Redknapp.
- https://www.thescore.com/chlg/news/824493 (R): Redknapp tried to lob him from about 30 yards.
- https://inside.fifa.com/news/colombia-s-scorpion-king-25-years-on (R): goalless friendly; he threw himself head
  first and cleared it from behind his body with both feet, instead of the simple catch.
- https://www.fourfourtwo.com/features/exclusive-hitting-the-underside-of-the-crossbar-made-it-that-much-better-olivier-giroud-remembers-his-famous-scorpion-kick-goal-for-arsenal
  (R): **Giroud**: an improvised back-heeled volley, in off the underside of the crossbar past Wayne Hennessey; never
  practised. Arsenal 2–0 Crystal Palace, **1 January 2017**, left-foot flick from Alexis Sánchez's cross; won the 2017
  Puskás Award (S: Sky Sports, Goal.com).
- **Henrikh Mkhitaryan**, Man United 3–1 Sunderland, **26 December 2016**: a backheel scorpion from Ibrahimović's
  cross; widely thought offside (S: SI, WorldSoccerTalk, Fox snippets).
- https://en.wikipedia.org/wiki/Bicycle_kick (R): the bicycle kick goes **backward** over the head with the body
  arched back. The scorpion is listed as the "reverse bicycle kick".

### 10.3 Phase breakdown — attacking version (Giroud / Mkhitaryan, the reel's finisher; 2.4 s clip)

**P1 · 0.00–0.80 s · Run into the box**
- Feet: the striker runs at 3–5 m/s.
- Ball: a cross is in flight from the wing.
- Defender: goal-side, about 1 m from the striker's shoulder, tracking the cross.

**P2 · 0.80–1.05 s · The ball gets behind him**
- Ball: the cross arrives **slightly behind the striker**, at hip height (Y ≈ 0.8–1.1), falling.
- Feet: he plants the support (right) leg.
- Body: **the torso pitches forward and down**, chest toward the turf, arms reaching forward and down to catch the
  fall. Head up, looking at the goal and keeper.

**P3 · 1.05–1.12 s · The sting**
- Feet: the **left** knee bends sharply (heel toward the glute) and the hip extends. The **heel or back of the boot**
  whips **up behind his back** and meets the ball at Y ≈ 0.8–1.2.
- Ball: flicked **forward and up, over or beside his own body**, toward goal at a modest 8–12 m/s (est.), looping.

**P4 · 1.12–1.50 s · Landing**
- Body: **hands hit the grass first**, then forearms and chest (user note 5: no clipping through the turf). The legs
  come down. Head up.
- Defender: he went for the cross and has missed it, or was screened. He turns his head to the goal.

**P5 · 1.50–2.40 s · Payoff**
- Ball: loops over or past the keeper into the goal. Giroud's went in off the **underside of the crossbar**.

### 10.4 Phase breakdown — Higuita clearance version (a keeper on his own goal)
- **Ball:** a looping ball from about 27 m (Redknapp's lob) drops toward the keeper at about head height.
- **Keeper:** steps and **jumps forward, toward the ball's origin**, body horizontal and face down, arms forward and
  down. Both legs bend up **over his back**, and the **soles or heels** meet the ball above his back or head,
  clearing it back up the pitch. He lands on his hands, then his chest.
- Total from take-off to contact is about 0.3 s, and to landing about 0.7 s (est.).

### 10.5 Defender, phase by phase (attacking version)
Marking goal-side, eyes on the cross (P1) → expects to head or clear it; the ball passes behind the striker's back (P2)
→ frozen or jumping at nothing, caught out by the heel (P3) → turns his head to watch it into the net (P4–P5).

### 10.6 What it must NOT look like
- **Not a bicycle kick.** In a bicycle kick the body goes **backward** and kicks over the head with the instep.
- **Not a ground backheel.** The heel comes **up** behind the back.
- **Not a standing heel flick with an upright torso.** The body must **pitch forward**, with the leg as the curled
  "tail" over the back.
- **The hands go down.** Wikipedia's definition includes the hands on the ground.

### 10.7 Camera
Side-on, perpendicular to the striker's facing, lens at about 1.0 m, 6–9 m away. The forward-pitched body and the
curled leg must show as a silhouette. Alternative payoff shot: from behind the goal, looking out.

---

## 11. Dribbling touch cadence (inside, outside and laces touches while running)

### 11.1 Sources read
- Zago et al. 2016, *J Sports Sci* 34(5):411–419 (abstract via Europe PMC, R:
  https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:26067339&resultType=core&format=json):
  10 sub-elite U13 players in a dribbling test. **Faster dribblers made about 30% more ball contacts per second
  (3.0 vs 2.3 per s)**, had a right-side stride cadence about 20% higher, smaller side-to-side and vertical CoM
  excursions, less hip and knee flexion, and a shorter path.
- https://coachingamericansoccer.com/intermediate-soccer-skills/intermediate-dribbling-speed-dribbling/ (R): **speed
  dribbling touches the ball every 5–8 steps**, in stride, almost always with the same foot. The surface is the
  **front-outside of the top of the shoe, above the little toe** (not the instep). The foot is turned slightly in,
  toes down, nearly perpendicular to the ground, so the ball goes straight ahead. The ankle is firm at contact, then
  relaxes. Each touch should allow the longest stride. Eyes up, with peripheral vision on the foot.
- https://arxiv.org/html/2506.22503 (R): 1,736 Champions League 2022/23 dribbles, pose-tracked at 25 Hz. A touch is a
  local foot–ball distance minimum **under 0.15 m**, with touches **at least 0.25 s apart**. Large attacker torso lean
  correlates with failure. A speed advantage over the defender correlates with success.
- https://www.ea.com/en/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-gameplay-deep-dive (R): EA retuned dribble
  touch intervals, which differ between Competitive and Authentic; jog dribbling is faster; effort touches fire during
  sharp turns.
- https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-gameplay-deep-dive (R): new **off-balance
  dribbling**: after a bump the player stumbles but can still take a touch.

### 11.2 Spec for animators
| Mode | Speed | Touch rhythm | Surfaces | Ball ahead of the touching foot |
|---|---|---|---|---|
| Close control (defender within 2 m) | 1.5–3 m/s | every step or every other step; **2.5–3 touches/s** (Zago) | inside (arch) to cut across; outside (little-toe side) to push away; sole to stop | 0.3–0.6 m |
| Running dribble | 4–6 m/s | every 2–4 strides; about 1–1.5 touches/s (est.) | laces or front-outside, toes down | 0.8–2 m (est.) |
| Speed dribble (open field) | 7–8 m/s | **every 5–8 steps** (coachingamericansoccer); about 0.5 touches/s (est.) | front-outside of the laces, foot turned in | 2–5 m (est.) |

- A **touch is a push, not a kick**: the foot is on the ball for under 0.1 s (est.). The ball accelerates **on the
  contact frame** and not before. The foot follows through 0.1–0.2 m in the push direction.
- **Inside touch:** the foot turns out about 60–90°, ankle locked, arch on the ball's mid-height. It sends the ball
  across the body.
- **Outside touch:** the foot turns in, little-toe side on the ball. It keeps the stride unbroken.
- **Laces touch:** toes down, top of the foot on the ball's centre, pushing it straight ahead.
- **Sole:** the foot on top of the ball for stops, drags and roll-overs.
- **Body:** head up between touches. Lean comes from the ankles. CoM bob is smaller in good dribblers (Zago). Do not
  give the dribbler a big torso lean (arXiv).

---

## 12. First touch and receiving

### 12.1 Sources read
- https://cursa.app/en/page/soccer-first-touch-controlling-the-ball-on-the-ground (R): **inside of the foot**: toe
  slightly up, ankle firm but relaxed, flat surface, **withdraw the foot along the ball's path**. **Laces**: toe down,
  withdraw. **Outside**: angled for a short diagonal touch. **Sole**: gently on top with light downward pressure.
  **Plant foot** beside the line of the pass, not behind the ball. The ball should finish **within one step**, about
  **30–90 cm to the side**, not between the feet. Body half-turned and open.
- https://www.thefa.com/bootroom/resources/coaching/top-tips-for-receiving-the-ball (R): **scan** before the ball
  arrives; open the body so you can see the ball and the goal; move toward the ball's path; aim the first touch into
  the next action.
- https://soccercoachingpro.com/?p=3285 (R): **inside of foot**: behind the ball and in line, on your toes, foot turned
  sideways, draw it back just before arrival. **Thigh**: the top or inside of the thigh in the path, brought **down or
  back** as the ball arrives; it drops in front of you. **Chest**: lean back slightly; a stiff chest bounces the ball
  off; it drops in front of you. **Kill**: the foot on top of the ball.
- https://www.soccerxpert.com/tips/details/chest-traps (R): get behind the flight with shoulders and hips facing the
  ball; knees slightly bent; **elbows out**, hands away from the chest; for a dropping ball **lean back** slightly, for
  a bouncing ball **lean forward over it**; **pull the chest back on contact**; the ball drops to the feet.
- https://www.tsukuba.ac.jp/en/research-news/20260806143000.html (R): in a running receive-to-pass task, a faster
  transition came with **no overly fast foot approach** just before contact, **a more upright posture**, and **less
  forward or upward rebound** off the first touch.
- EA FC 26 Deep Dive (R): control difficulty depends on ball speed and height, the requested exit angle, pressure,
  body part, stretch, and Ball Control/Composure. **First Touch Precision** (hold L2) trades speed for control.

### 12.2 Spec for animators
**Inside-foot cushion (ground pass at 8–12 m/s)**
- t −0.3: scan, body half-open.
- t −0.1: the plant foot lands beside the ball's line. The receiving foot is turned out, about 10–15 cm off the
  ground, ahead of the body.
- t 0: contact with the arch at the ball's mid-height. The foot **gives back 10–20 cm** over about 0.1 s (est.).
- Result: the ball is redirected 0.3–0.9 m to the side and ahead, at walking pace.

**Sole trap**
- The foot rises, toes up. The sole meets the top-front of the ball as it arrives, pressing lightly down and back.
- The ball stops dead within about 0.1 m. Use it to shield or wait.

**Thigh (ball dropping at Y 0.6–1.0)**
- The thigh rises to about 45–70° in the ball's path (est.).
- On contact it **drops away** about 0.15 m. The ball falls 0.3–0.5 m in front of the feet, and he plays it about
  0.4–0.5 s later (est.).

**Chest (ball at Y 1.2–1.5)**
- Knees slightly bent, elbows out, lean back about 10–20° (est.) for a dropping ball.
- On contact the chest **pulls back**. The ball drops about 1.2 m to the feet in about 0.5 s (est.), and the first foot
  touch follows at about +0.5–0.6 s.
- For a bouncing ball rising into the chest, **lean forward** over it instead (soccerxpert).

---

## 13. Passes and shots

### 13.1 Sources read (kicking)
- Kellis & Katis 2007, *J Sports Sci Med*, review of the instep kick (R: https://pmc.ncbi.nlm.nih.gov/articles/PMC3786235/):
  the support foot about **5–10 cm behind and 5–28 cm beside** the ball (suggested, not experimentally confirmed); an
  angled approach up to about 45° may raise ball speed, and running approaches beat static ones; **instep ball speed
  18–35 m/s**; ball/foot speed ratio 1.06–1.65; during contact **the foot moves with the ball about two-thirds of the
  ball's diameter**.
- ISBS paper on side-foot vs instep impact (R: https://ojs.ub.uni-konstanz.de/cpa/article/view/1999): the **side-foot
  kick has lower foot and ball speed** than the instep but similar impact efficiency; the instep kick forces the foot
  into plantar flexion at impact.
- Contact lasts about **9 ms** for an instep kick (S: Shinkai et al. cited in an ISBS snippet).
- https://learn.englandfootball.com/articles/resources/2023/Different-passing-techniques-in-football (R):
  **inside of the foot** (the first one learned); **outside** (quicker and disguised, bends outward); **loft** (instep,
  **underneath** the ball, over opponents, behind a high line); **curl** (instep, **acute approach**, plant beside the
  ball angled toward its front, **strike the far side and wrap round it**); **drive** (laces, **through the middle**,
  fast and low).
- https://www.nike.com/ca/a/how-to-kick-a-soccer-ball (R): **ground pass**: inside of the foot next to the ball, ankle
  locked, middle of the ball, slight forward lean. **Chip**: toe down, leg bent, **very bottom of the ball**, lean
  back. **Shot**: toes down, laces, middle of the ball, torso slightly forward.
- https://www.soccercoachingpro.com/?p=2351 (R): **whipped cross**: approach at an angle, plant beside the ball,
  **upper inside of the boot**, **wrap round the ball**, **let the leg rise after contact**. Low hard cross: laces or
  inside, through the centre. Lofted cross: under the ball, foot staying low after.
- https://en.wikipedia.org/wiki/Shooting_(association_football) (R): definitions of the power/instep shot, placed
  shot, curled shot (sidespin, often far corner), volley (before it bounces), half-volley (just after the bounce),
  header, chip, toe-poke, trivela, Panenka, rabona, bicycle and scorpion.
- https://wemakefootballers.com/au/news/how-to-hit-a-volley-on-the-full (R): on your toes, plant firmly, arms out,
  **don't lean back**, **head and knee over the ball**, laces, **centre or top half**, keep the head down through the
  follow-through.
- https://www.carlisleunited.co.uk/news/2014/june/academy-keeper-training-part-five (R): half-volley = strike as the
  ball touches the floor; centre of the ball; follow through to the target. Wedge/chip = top or side of the foot,
  **minimal follow-through**.
- https://www.soccerxpert.com/tips/details/soccer-heading-technique (R): **forehead between the eyebrows and the
  hairline**, eyes open, neck, stomach and back braced, drive the head **into** the ball, knees slightly bent. For
  attacking headers, get the eyes over the ball and head its **top half** downward (S, coaching snippet).
- https://en.wikipedia.org/wiki/Header_(association_football) (R): standing, jumping or diving headers; most header
  goals come from crosses and corners.

### 13.2 Passes: spec (right foot; ball speeds and heights are est. unless sourced)
| Pass | Approach | Plant foot | Surface and contact point | Body | Follow-through | Ball |
|---|---|---|---|---|---|---|
| **Inside-foot** | straight or slight angle, 1–2 steps | beside the ball, 0.15–0.25 m left, toes at the target | arch, foot turned out about 90°, ankle locked, **middle** of the ball | slight forward lean, knee over the ball | low, toward the target | rolls at 8–15 m/s |
| **Driven** | angled 20–30° | beside, slightly behind | **laces through the middle**, toes down | knee and head over the ball | through the ball, then the kicking foot lands ahead | 18–25 m/s, under 1 m high |
| **Lofted / long** | angled **30–45°** (Kellis) | beside and a little behind | instep/laces **under** the ball (lower half) | **slight lean back** | full, rising | 30–50 m pass: apex about 6–12 m, flight 1.5–2.5 s |
| **Through ball** | as inside-foot (or outside for disguise) | beside | inside foot through the middle, weighted | head up, eyes on the runner | short | on the ground, **into the space ahead of the runner** so it meets his stride |
| **Whipped cross** | angled, after pushing the ball ahead into space | beside | **upper inside of the boot, wrapping round** the ball | opening hips, slight lean away | **the leg rises** after contact | 20–25 m/s, apex 2–3 m, curling away from the keeper |
| **Chip** | short | beside, slightly behind | toes down, **stab under the very bottom** | lean back | **minimal** (gives backspin) | over 10–20 m, apex 2–4 m |

Contact frame: the ball leaves the foot **on** the contact frame and stays "on" the foot for about two-thirds of its
diameter (about 0.15 m) of foot travel (Kellis). Do not launch the ball before the foot reaches it.

### 13.3 Shots: spec
| Shot | Key points (sources above) | Ball (est.) |
|---|---|---|
| **Instep drive** | approach 30–45°; plant beside or slightly behind; toes down, **laces through the centre**; torso slightly forward; knee over the ball | 22–32 m/s (the review range is 18–35), flat |
| **Inside-foot finesse curl** | acute approach; plant beside, angled to the ball's front; inside of the foot on the **outer side** of the ball, wrapping round it (England Football); follow through across the body | 15–22 m/s, sidespin, curving to the far post |
| **Volley** | head and knee over the ball, laces, centre or top half, arms out, **no lean back** (WMF) | low and hard; the ball never bounces first |
| **Half-volley** | strike **as the ball touches the ground**; knee over the ball; centre of the ball (Carlisle; Wikipedia) | low and fast |
| **Header** | forehead between the eyebrows and hairline, eyes open, braced neck and core; attacking headers go **down** off the ball's top half | 8–15 m/s off the head |

---

## 14. Goalkeeper actions

### 14.1 Sources read
- Ibrahim et al. 2019, *Frontiers* (R: https://pmc.ncbi.nlm.nih.gov/articles/PMC7739625/): 10 elite keepers;
  preferred **stance width about 40–50% of leg length**, knee about **58°**. A wider stance (75%) gave the fastest dive.
  **Dive movement time from onset to ball contact: about 0.97 s for low balls (30 cm) and 1.05 s for high balls
  (190 cm)**. **The far leg (contralateral) pushes first, then the near leg (ipsilateral).** Low dives: a small side-step
  away, then a step toward. High dives: only a step toward. Penalty ball about 20.8 m/s.
- https://us.humankinetics.com/blogs/excerpt/stop-goals-with-proper-diving-technique (R): **ready stance**: weight on
  the balls of the feet, knees slightly bent, upper body slightly forward, hands set. **Near foot steps diagonally at
  the ball's path**, and the hips drive through. Palms toward the ball, **two hands** together. **Shoulders square so he
  lands on his side**; no "Superman" (belly) landing. **Collapse through the ankle, calf, thigh, then hip**, then wrap
  the ball. A one-hand save is a stiff push, not a wrist flick.
- https://www.fifatrainingcentre.com/en/environment/fifa-goalkeeper-training/goalkeeping-fundamentals/learning-to-dive-high.php
  (R): **two short steps** across; push off one foot then the other; the arm rises with the push-off; **open, firm
  palms** to palm the ball away; body stretched, legs high.
- https://www.fifatrainingcentre.com/en/environment/fifa-goalkeeper-training/goalkeeping-fundamentals/learning-to-dive-at-mid-height.php
  (R): a small step toward the dive side, weight onto the push leg, explode; two hands, palms open and firm, hands in
  front of the chest; if two can't reach, use one hand to push it away from goal.
- https://mojo.sport/coachs-corner/9-essential-goalkeeping-skills/ (R): **basket (cradle) catch** below the waist with
  the body behind the ball; **diamond (contour) catch** at chest height and above, with thumbs and index fingers making
  a diamond; **scoop** for ground balls; **collapse dive** when there is no time to get the feet behind the ball;
  **punch** when a ball overhead can't be caught; **punt** = high and long; **sidewinder** = flatter and more powerful,
  harder to master.
- https://www.carlisleunited.co.uk/news/2014/june/academy-keeper-training-part-four (R): **under-arm roll** (short,
  low); **javelin** (medium; side-on, from the chest, elbow flexed then extended, opposite arm and leg); **side-arm**
  (longer; wide stance, cross-step, upper-body rotation); **over-arm** (longest; a bowling action, step with the
  opposite foot, weight onto the front foot).
- https://www.carlisleunited.co.uk/news/2014/june/academy-keeper-training-part-five (R): **half-volley/drop kick**:
  drop it from both hands onto the instep and strike as it touches the floor. **Side volley**: toss from one hand, no
  run-up, open the hips, tilt the body, lower trajectory. **Side-foot pass**: knee and head over the ball.
- https://www.planetfootball.com/in-depth/joy-goalkeeper-side-volleys-taffarel-reina-pickford (R): **sidewinder**:
  close the body to the target, cradle the ball low, toss it, head back, **open shoulders and hips**, laces at **hip
  height**. Taffarel (Italia 90), Reina, Pickford.
- https://www.active.com/soccer/articles/teaching-goalkeepers-the-art-of-distribution (R): bowl or roll to close
  team-mates; throw overarm for distance; **punt long** to relieve pressure.
- EA FC 26 Deep Dive (R): most save deflections now go **out of play, to team-mates or into space**; new volumetric
  keeper animations; Be-A-GK dives are prepared with a right-stick flick; punch or catch on crosses, timing-based.

### 14.2 Spec for animators
**Set position**
- Feet about 0.4–0.5 × leg length apart (about 0.35–0.45 m), knees about 55–60°, weight on the balls of the feet.
- Torso slightly forward. Hands at waist height, palms forward, elbows soft. Head still, eyes on the ball.
- A small "set" hop as the shooter plants (est.).

**Low diving save (ball at 0.3 m, 2–3 m to the side)**
- 0.00: step (a small side-step away, then the near foot steps diagonally toward the ball).
- 0.15–0.35: the far leg pushes, then the near leg (Ibrahim). Body goes low and horizontal, both hands lead.
- About 0.95: contact. The top hand is behind and on top of the ball, the bottom hand behind it. The ball is pinned or
  parried wide.
- 1.0–1.3: **land on the side**, collapsing ankle → calf → thigh → hip, then forearm (user note 5: land on the hip
  and forearm, no clipping into the turf).
- Then he curls round the ball or bounces up.

**High diving save (ball at 1.9 m+, to the top corner)**
- Two short steps across (FIFA TC).
- Push off far leg, then near leg. The near knee drives up. The top arm rises with the push-off and reaches.
- About 1.05 s to contact (Ibrahim). **Firm open palm** tips it over the bar or round the post.
- Body fully stretched, legs high. He lands on his side or hip, then his forearm, about 0.4 s after contact (est.).

**Catch**
- **Diamond / W** (thumbs and index fingers) for chest height and above, then pull it into the chest.
- **Basket / cradle** for waist and below, with the body behind the ball.
- **Scoop** for ground balls: legs together or one knee down, lean over and scoop it up into the chest.

**Parry**
- A stiff palm or wrist **push** to the side, away from goal (not a flick).
- In FC 26 deflections go out of bounds or into space.

**Punt**
- Hold the ball out at waist height. Drop it from one or two hands.
- Strike it on the laces before it bounces, toes down. Full follow-through; he hops onto the kicking foot.
- The ball goes high and long: apex 15–25 m, flight 3–4 s (est.).
- **Drop kick**: struck as it touches the ground; lower flight.
- **Sidewinder**: tossed to the side and struck at hip height with the hips opened; flat and fast.

**Goal kick**
- Ball placed in the goal area.
- **Long**: a lofted kick: 3–5 step angled run-up, under the ball, lean back.
- **Short (modern)**: an inside-foot pass to a centre-back, knee and head over the ball, slightly over-hit (Carlisle).

**Throw**
- **Roll**: low, bowling-style, the hand near the grass.
- **Javelin**: from the shoulder or chest, side-on, elbow extending.
- **Side-arm**: wide stance and cross-step.
- **Over-arm**: a straight-arm bowling action over the top, stepping with the opposite foot.

---

## 15. The beaten defender: general model and per-move table

### 15.1 Sources read
- https://en.wikipedia.org/wiki/Jockeying_(association_football) (R): stay between the attacker and goal, **low with
  both knees bent**, body turned slightly, backing off slowly to delay and force an error.
- Coaching (S): stay within about an arm's length; never bring the feet together; turn the toes, hips and shoulders
  to show him one way.
- Jackson et al. 2018 (R): defenders are fooled by the **lower body**, most often about 120 ms before the foot reaches
  the ball.
- Tsukuba scissors study (R): skilled dribblers close the gap at speed, then accelerate past.
- arXiv 2506.22503 (R): how the defender's hips are oriented to the attacker's helps predict whether a dribble
  succeeds.
- User note 6 (`USER-NOTES.md`): beaten-defender reactions must be **physical**: lose balance, stumble a step or two,
  maybe fall on the side with arms out, settle. No rigid mid-air rotation.

### 15.2 Building blocks (est., for animators)
- **Jockey:** side-on 20–45°, knees about 40° bent, feet shoulder width plus, weight on the balls of the feet. Arms
  slightly out and low. 1.0–2.0 m off, backpedalling at 1–2 m/s.
- **Bite:** the hips and weight shift 10–20 cm toward the fake, with the head and shoulders leading. It takes
  0.1–0.15 s.
- **Stab / lunge:** the near leg extends 0.5–0.8 m toward the ball, weight follows onto it, and the torso drops. He
  cannot recover for about 0.3 s.
- **Look-up (aerial ball):** chin up 30–50°, eyes tracking the ball. The arms pull back and down (fear of handball).
- **Turn:** a hip turn and drop step, 180° in 0.3–0.4 s, or a crossover step if he is caught square.
- **Lost balance:** one or two stumble steps, arms flung out. On a heavy beat, a fall onto hip and forearm, then
  getting up.
- **Chase:** turns and runs, 1–2 m behind.

### 15.3 Per-move reaction table
| Move | Start gap | Key reaction | How beaten |
|---|---|---|---|
| aroundworld | 2.5–3.5 m | freezes, watches the ball | closes late; push past |
| rainbow | 2.0 m | closes, stabs, then **looks up** and turns | ball over his head; attacker round his side |
| roulette | 1.2 m | **stabs at air**, chest at the attacker's back, reaches round the wrong side | spun round, late 180° |
| sombrero | 1.4 m | squared up, **chin up**, plants and spins late, maybe bumped | ball over his head; attacker round him; volley behind him |
| elastico | 1.5–2 m | **bites** on the outside push | wrong-footed; maybe nutmegged |
| stepover | 1.5 m | **leans or steps** with the fake | wrong-footed; crossover too late |
| croqueta | 1.0–1.2 m | **tackle foot stabs**; the ball slides across it | left on one leg |
| panenka (keeper) | on the line | **dives early to one side** | on the ground watching it float in |
| rabona | 2–3 m | blocks the expected weak-foot angle | disguised early strike past or through him |
| scorpion | 1 m, goal-side | attacks the cross and misses, or is screened | heel flick behind the striker's back |

---

## 16. How EA SPORTS FC presents these moves

### 16.1 What EA itself says (read)
- **EA FC 26 Gameplay Deep Dive** (R, https://www.ea.com/en/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-gameplay-deep-dive):
  - Across gameplay, **time to contact the ball, ball trajectories, pose fidelity and exit speed** were adjusted to be
    more internally consistent. Animation selection better matches the player's current speed. Animations can start
    faster in more situations.
  - Skill moves: new Explosive Stepover (3–5★), Advanced Heel Flick (4–5★), Drag To Chop (4–5★), Elastico Variation
    (5★), Trickster Rainbow (1–5★). **Lane Change (la croqueta) is faster and no longer pushes the ball forward at the
    end.** The speed boost during step-overs is reduced. Skill-move error is reduced. Ball control stays closer when
    skilling while sprinting.
  - Simplified Skill Moves **take longer to perform**, chain to at most three, and are slightly more error-prone. So
    EA tunes skill durations deliberately.
  - Keepers: new volumetric motion-capture animations; deflections go to safe areas; keepers can do a Roulette.
- **EA FC 27 Gameplay Deep Dive** (R, https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-gameplay-deep-dive):
  off-balance dribbling (a stumble animation that still lets you touch the ball); Finesse Shot spin and animation
  speed scale with attributes; cleaner headers need more precision; dinked passes are fully manual.
- **Star ratings** come from the FourFourTwo FC 24 list (R) and Push Square FC 25 (R) quoted in each move. EA's own
  per-move pages (the EA ABLE FIFA 22 skill-move page, FIFA 13 skill articles) now return **404** (R, tried). FUTBIN
  returned 403. I found no FUTWIZ guide.

### 16.2 What EA does not publish
EA publishes no frame timings, ball-release frames or per-move animation descriptions. The beats below are **my
reading of how FC skill moves look, and they are unverified**. Before matching FC frame for frame, record FC footage
at 60 fps and step through it.

| Move (FC name) | Beats as FC shows them (unverified) | Rough length (unverified) |
|---|---|---|
| Stepover (2★) | one quick foot circle with a big hip/shoulder sway, then the exit touch on the stick direction | about 0.4–0.6 s each |
| Roulette (3★) | sole on the ball → spin with the back to the defender → second sole → exit; the ball is glued to a sole | about 0.8–1.0 s |
| Lane Change / croqueta (4★) | inside → inside lateral shift; since FC 26, no forward push at the end (EA, R) | about 0.4 s |
| Elastico (5★) | outside push, then an inside snap; very fast; often from a standstill | about 0.4–0.5 s |
| Simple / Advanced Rainbow (4★ / 5★) | the ball rolled up the back of the leg and heel-flicked over the head; the advanced version goes higher and further (guides, S) | about 1.2–1.5 s including flight |
| Sombrero Flick, standing (5★) | toe-lift, then a second flick over the player's head, and the player turns to follow (**unverified**; one guide (R) only says the ball goes over the head) | about 1.2–1.5 s |
| Around the World (juggling, 5★) | one foot loop round the ball during juggling | about 0.5 s per loop |
| Rabona Fake (5★) | the leg swings behind as if to rabona, then stops over the ball and exits | about 0.6 s |

### 16.3 What to copy from FC (principles)
1. **The ball moves on the contact frame and never before.** EA explicitly tunes "time to contact the ball" and
   "exit speed" for consistency (FC 26). The ball should travel exactly as the foot's speed and surface dictate.
2. **The foot stays on the ball for sole moves.** In FC's roulettes and drags, the sole rides the ball. That is
   exactly what our current roulette lacks (user note 2).
3. **Short, snappy beats.** Ground skills finish in about 0.4–1.0 s. Only aerial flicks hold the ball in the air about
   1–1.5 s. Pad the clip with the lead-in and the payoff, not by slowing the trick.
4. **Speed-matched entry.** FC picks the animation that matches the player's current speed (FC 26). Our lead-in
   dribble speed should match the trick's entry pose.
5. **Defender reactions are physical.** FC defenders lunge, turn and get bumped rather than tilting. Combine the
   building blocks in 15.2.

---

## 17. Unverified items and conflicts (check before shipping)
1. **EA FC's standing Sombrero Flick animation** (backwards over the head plus a turn?) was not confirmed by any page I
   read. Its star rating conflicts (5★ in FourFourTwo FC 24; 4★ in other guides, S).
2. **Around the World:** no competitive-match example verified.
3. **Ronaldinho's elastico:** no specific match verified (the Bernabéu, 19 Nov 2005, is S only).
4. **Mansız's rainbow:** group game (3 June 2002) or semi-final (26 June 2002); both were Turkey v Brazil.
5. **Pelé 1958:** the defender he lifted it over is not named in the pages I read (Gustavsson per S).
6. **Rabona contact surface:** the coaching pages say "outside"; the biomechanics suggest laces/instep. I specified
   laces/instep.
7. **Roulette exit side:** derived from "right sole first, turn left" (soccer-training-info, R) and the rolling-back
   geometry. One coaching page (WMF) states the opposite side but contradicts its own setup.
8. **Iniesta's croqueta v Chelsea:** the year is unverified (2012 or 2018).
9. **Lamela's rabona details**, and **Giroud's and Mkhitaryan's** match details, are from search snippets (S).
10. Every number marked **(est.)** is a physics or timing estimate, not a sourced measurement.

---

## 18. Source index (all opened and read in this session, unless marked S)
Wikipedia: Rainbow_kick; Marseille_turn; Elastico (Flip flap); Rabona; Scorpion_kick; Panenka_(penalty_kick); Step_over;
Freestyle_football; René_Higuita; Bicycle_kick; Shooting_(association_football); Header_(association_football);
Jockeying_(association_football); 1958_FIFA_World_Cup_final; UEFA_Euro_1976_final; 2006_FIFA_World_Cup_final;
pt: Chapéu_(futebol); pt: Lambreta_(futebol). (Sombrero_flick and La_croqueta: 404, no article.)

EA: FC 26 Gameplay Deep Dive; FC 27 Gameplay Deep Dive. (EA ABLE FIFA 22 skill moves and the FIFA 13 news pages: 404.)

Guides: FourFourTwo FC 24 skill-move list; Push Square FC 25 list; FourFourTwo FIFA 18 skill moves; FourFourTwo EA
elastico; magicgameworld FC 24 sombrero; epictrick FIFA 20 drag-back sombrero.

Coaching and analysis: jobsinfootball (sombrero, step-over, croqueta); Sikana (sombrero); Panna (rainbow, elastico);
soccercoachingpro (ATW, elastico, Maradona, rabona, crossing, trapping); ultrafootball (ATW); FourFourTwo (ATW,
rainbow, sombrero, elastico, Zidane skills, Giroud interview); wemakefootballers (step-over, roulette, rabona,
volley); soccer-training-info (Zidane roulette); ESPN (Iniesta croqueta); coachingamericansoccer (speed dribbling);
cursa.app (first touch); The FA Boot Room (receiving); soccerxpert (chest trap, heading); England Football (passing
techniques); Nike (kicking); Human Kinetics (diving); FIFA Training Centre (high and mid dives); mojo.sport (GK
skills); Carlisle United academy (throws, kicks); Planet Football (sidewinder); active.com (distribution); UEFA
(Panenka; Gascoigne); The Analyst (Gascoigne); These Football Times (Pelé 1958); FIFA (Higuita); theScore (Higuita);
Bleacher Report (Ronaldinho clips).

Research: Kellis & Katis 2007 (PMC3786235); Ibrahim et al. 2019 (PMC7739625); Jackson et al. 2018 (PMC6215843);
Zago et al. 2016 (Europe PMC abstract); ISBS side-foot vs instep (uni-konstanz cpa/1999); arXiv 2506.22503;
University of Tsukuba news (scissors feint; first touch).

---

## 19. Summary
The sombrero was wrong because "sombrero" is used loosely. English Wikipedia has no sombrero article, and its
rainbow article lists "coup du sombrero" as the French name for the rainbow. Portuguese Wikipedia's chapéu is the
definition to build: lift the ball **over the defender's head**, **run around him**, and collect or volley it beyond
him before it lands. Gascoigne v Scotland (15 June 1996) and Pelé's 1958 final goal both show it. The rainbow is a
different move: the ball rolls up the back of the standing leg and the heel flicks it over the attacker's **own**
head.

Every move has a phase-by-phase spec with feet, surfaces, ball position and height, timings, the defender's
reaction, near-miss versions to avoid, and a camera angle. For example, the roulette needs the **sole on top of the
ball** for both drags, which the user said our version lacks. The generic sections cover dribbling cadence, receiving,
passes, shots, keepers and defender reactions, with research data where I found it (2.3–3.0 touches/s, about 1.0 s
keeper dives, 18–35 m/s instep kicks).

EA publishes no frame timings, so the FC animation-beat table is marked unverified. Section 17 lists every remaining
open point.
