# KANGS football: technique reference for the title reels and the play preview

Prepared 2026-12-30 for the animators of the American-football side (Three.js, high-school team). It covers the eight
reel moves (`juke`, `spin`, `hurdle`, `stiffarm`, `hesitation`, `onehand`, `toetap`, `hailmary`), the Overview play
preview (snap, drop, throw, handoff, catch, run), ball security, catching, tackling, contact reactions and the kicking
game. No repo file was changed; Appendix A lists what I noticed in the current code while checking terms.

## How to read this document

- **Tags on every number or claim**
  - **[S]**: a source in Appendix B says it, and I read that page.
  - **[D]**: I worked it out from sourced numbers, physics or standard body proportions. The working is shown. Use it as
    a starting value and tune by eye.
  - **[U]**: unverified. Either I saw it only in a search-result snippet or a secondary summary I could not open, or it
    is my estimate with no source. Do not treat it as fact.
- **Times** are in seconds from the start of the clip unless a table says "from the snap" or "from contact".
- **Left and right** are the player's own. Each move is written for one side; mirror it for the other.
- **Camera azimuth** is measured around the subject from the runner's direction of travel: 0° = in front of him
  looking back at his face, 90° = his left side (profile), 180° = behind him. Height is lens height above the turf;
  distance is to the contact point; FOV is vertical.
- **Level.** KANGS is a high-school team. Where NFHS (high-school) rules differ from the NCAA/NFL clips everyone
  remembers, the section says so. The big one: **hurdling a standing opponent is a 15-yard foul in NFHS football**
  (section 1.3).

## The three complaints, answered first

1. **"The player needs to actually be holding the ball, not the ball levitating in front of the hand."** The ball's
   centre belongs at **mid-forearm**, not at the hand. The ball (about 28 cm long) runs along the forearm: the back
   point sits in the crease of the elbow, the front third (the "nose") is under the index and middle fingers, the inside
   face is pressed on the ribs, and the wrist is higher than the elbow. See 0.2 for the numbers.
2. **"The running is very goofy."** With a ball in one arm, the free arm swings forward and back in line with the run
   and the ball arm stays locked to the chest. A ball arm that swings, or an elbow that sweeps across the belly, twists
   the torso to one side, and a sprint study measured exactly that asymmetry [S Brown 2016]. Cadence at speed is about
   4 steps a second. See 0.1.
3. **"A stiff-armed defender just tilts on his back 180 degrees mid-air."** A stiff-armed defender never leaves the
   ground and never rotates as a rigid board. The part that is hit moves first: the shoulders, or the head if the hand
   is on the facemask. The head whips after, the hips keep travelling forward, and he takes two or three stumbling
   catch-steps while his knees fold. Then hands and seat land within 0.05 s of each other [S AAFS] and he rocks onto his
   back. From contact to the ground takes about 0.5–0.65 s [D]. See 1.4 and 4.1.

## Timing and size anchors used throughout

| Quantity | Value | Tag |
|---|---|---|
| Ball size (NFL rule; the high-school ball is assumed the same size) | 11–11¼ in long (27.9–28.6 cm); long circumference 28–28½ in; short circumference 21–21¼ in; 14–15 oz | [S] Sun-Times quoting NFL Rule 2; HS size [U] |
| Ball's fattest diameter | 21 in ÷ π ≈ 6.7 in ≈ **17 cm** | [D] |
| Open-field speed of a high-school ball carrier | 7–8.5 m/s | [U] |
| Step rate at top speed *v* (m/s) | SR ≈ 0.30·v + 1.78 steps/s, so **3.9–4.3 steps/s** at 7–8.5 m/s, or one step every 0.23–0.26 s | equation [S PMC7595692]; values [D] |
| Foot contact time per step at speed | Tc ≈ 0.23 − 0.013·v, so **0.12–0.14 s** | [S]/[D] |
| Cost of carrying a ball in one arm | slower at every split; 40 m in 5.73 s against 5.67 s without a ball | [S Brown 2016] |
| Where to make an open-field cut | 1½–2 yd from the defender [S Davis]; the jump cut at 1 yd [S PSU] | [S] |
| Time from cut to defender at 7.5 m/s | 1½ yd = 1.37 m, so **0.18 s** | [D] |
| A fall from standing to the ground | about 0.7 s | [U] |
| Hands vs. pelvis in a backward fall | both always hit; in >70 % of falls they land **< 50 ms apart** | [S AAFS] |
| Shotgun depth | 5–7 yd | [S Wikipedia] |
| Field-goal snap | 7–8 yd; reaches the holder in under 0.5 s; snap-to-kick 1.25–1.3 s | [S] |
| Punt snap | 13–15 yd in 0.65–0.75 s; catch-to-kick 1.3 s (college/pro), 1.4–1.5 s (high school) | [S] |
| QB drop depth | 3-step 4–6 yd, 5-step 7–8 yd, 7-step 9+ yd | [S PFF] |
| Spiral spin | 400–500 rpm, about 7–8 turns a second | [S NBC New York] |

---

## 0 Shared foundations

### 0.1 Running with the ball (the fix for the goofy run)

**What the research says**

- USA Football's development sheet lists, for the runner: arm swing opposite to the legs (contralateral), eyes up and
  ahead, five points of pressure and the ball in the outside arm [S USA Football FDM sheet; paraphrased].
- Brown, Simperingham and Morin (2016) explain why one-arm carrying slows sprinters. Without a ball, the arms swing
  forward and back in opposition to counter the hips' rotation. With a ball in one arm, the restrained arm drives its
  elbow back and then sideways across the body, so the torso rotates unevenly to one side. That asymmetry cost time at
  every split [S; paraphrased].
- Common errors: swinging both arms while carrying, and letting the ball drift away from the body as the runner
  sprints [S viqtory].

**Spec for one running cycle at 8 m/s**

| Item | Value | Tag |
|---|---|---|
| Cadence | 4.2 steps/s; full left+right cycle 0.48 s | [D] |
| Contact / flight per step | 0.13 s / 0.11 s | [D] |
| Free arm | full sprint swing forward and back (hand from hip pocket to chin height), elbow about 90°, in phase with the opposite leg, never crossing the midline | [U] |
| Ball arm | fixed to the body: upper arm vertical and tight to the ribs, forearm rising forward (0.2). It moves only as much as the shoulders turn, ±5–10° | [U] |
| Shoulders / hips | counter-rotate about ±10–15° and ±10° | [U] |
| Trunk lean | about 40–45° forward in the first 2–3 steps of acceleration, 10–15° at top speed | [U] |
| Head | steady, eyes up and down the run line | [S USA Football] |
| Pelvis bob | 5–8 cm a step | [U] |
| Feet | land under or just ahead of the hips; at speed the heel recovers high toward the buttock and the thigh drives to near horizontal | [U] |

**What it must NOT look like**

- The ball moving relative to the chest at all, or the ball arm pumping like the free arm.
- The ball-arm elbow sweeping across the belly each step (the asymmetry the rugby study measured).
- Shoulders rolling more than about 20° each way, or the head bobbing.
- A bouncy gait with more than about 10 cm of vertical bob, or the feet landing far out in front.
- Cadence below about 3.5 steps/s at speed (looks like slow motion) or above about 5 (a cartoon scurry).

### 0.2 Ball security: exactly where the ball sits

**The five points of pressure.** Coaches name them differently. The sources line up like this:

| # | AFCA clinic, Juwan Lewis (Alabama State) [S] | viqtory coaching guide [S] | Eagles HS receiver handout [S] | youthfootballonline [S] |
|---|---|---|---|---|
| 1 | Index and middle fingers claw the **front third ("nose")** | fingertips on the top of the ball, a claw | cover the nose of the ball | "eagle claw": fingers spread, don't cover the tip |
| 2 | Palm squeezes the nose | palm closed and upright, never facing the sky | palm touching the ball | lock the wrist |
| 3 | Forearm covers the outside ("belly") | ball in the **middle of the forearm**, equal pressure both sides | forearm touching | **wrist above elbow**, so the bicep covers the back of the ball |
| 4 | Ribs press the inside edge | bicep holds the bottom so it doesn't move | bicep touching | pin the ball to the ribs |
| 5 | Elbow and bicep clamp down | ball pressed to the chest at all times | "High & Tight" with the elbow in | "double in trouble" (below) |

USA Football's sheet also lists "see the ball through tuck" and "feel the ball on stomach" for the moment after a catch
or handoff [S].

**Geometry for the rig (1.80 m athlete)**

- The ball's long axis runs **along the forearm**. The ball is about 28 cm long [S]. The elbow crease to the wrist
  crease is about 26 cm for a 1.80 m man (0.146 × height, the Drillis and Contini ratio [U]). So with the back point
  seated in the elbow crease [U: one search snippet put the back tip in the inner elbow pit], the nose lies in the palm
  just past the wrist, with the index and middle fingers over its front third [D]. That matches AFCA's claw on the front
  third [S].
- The **ball's centre is about 13–14 cm from the elbow crease**, at mid-forearm, which is viqtory's "middle of the
  forearm" [S]. It is not at the hand [D].
- The forearm and ball rise toward the front. Wrist above elbow [S] works out to about 20–40° above horizontal [D]. The
  nose points forward, up and a little in toward the sternum.
- The inside face of the ball presses the ribs and lower chest; the forearm covers the outside. The ball's centre sits
  about 8–9 cm outboard of the rib surface, half the 17 cm diameter [D].
- Heights for a 1.80 m player (from the Drillis and Contini ratios [U], worked [D]): tucked elbow and ball tail about
  1.10 m, ball centre about 1.18–1.22 m, nose about 1.26–1.30 m (around the nipple line). "High" means well above the
  belt; the ball is never at the hip.
- Elbow tucked against the side [S Eagles "elbow in"], upper arm nearly vertical and a little forward. Elbow flexion
  about 110–125° [D].
- Palm faces in toward the body, never up [S viqtory].
- **Visual check.** From the front you see the forearm and fingers and very little ball. From the side, the ball is a
  dark wedge between the forearm and the ribs, its nose under the fingers.

**Switching to the sideline arm**

- **Rule.** Carry the ball in the arm nearest the sideline, away from the pursuit. A fumble then goes out of bounds, and
  the inside arm is free for a stiff arm [S viqtory handoff page; USA Football "ball in the outside arm"; AFI "arm
  furthest from the tackler"].
- **When.** On the first straight stride after a change of direction. Never during the plant: Penn State's running-back
  sheet says "NEVER SWITCH BALL DURING/BEFORE JUMP CUT" [S]. Its zig-zag drill switches the ball to the outside arm at the
  cut with a double tuck during the switch [S; paraphrased], so a switch is always covered by both hands.
- **How** (sequence [D], timings [U]):
  1. 0.00–0.08 s: the free hand comes across and covers the nose, fingers over the point.
  2. 0.08–0.16 s: both hands hold the ball against the sternum. The old arm's fingers let go and its forearm slides off.
  3. 0.16–0.24 s: the ball rolls across the **front of the chest**, never out in front of the body, into the new
     forearm. Its tail seats in the new elbow crease.
  4. 0.24–0.30 s: the old hand leaves and starts its sprint swing.
  - That is 0.25–0.3 s in all, about one stride. The ball never moves more than about 10 cm off the chest.

**Covering up in traffic**

- "Double in trouble": bring the second arm across the ball only through a hole or into contact, because it slows the
  runner [S youthfootballonline]. The off hand grabs the carrying wrist, forming an upside-down "L" clamp [S AFCA].
  Inside the tackle box, backs often cover with two hands and lower the shoulder; it shortens the stride [S viqtory].
- Body: shoulders drop and pad level lowers (trunk lean about +10–15° [U]), chin down, both elbows pinned, the ball
  still on the carrying side under both forearms.
- Going down: if a defender beats the stiff arm, bring the second arm around the ball before both players hit the
  ground [S AFI].
- Madden NFL 26 has "Coverball" on RB/R1, which greatly reduces fumbles, and a "Cover Ball" trait for big hits
  [S EA Madden 26 deep dive].

**What it must NOT look like**

- The ball centred on the hand. That is the "levitating" look: the fingertips belong on the front third, with the
  rest of the ball behind the hand along the forearm.
- Daylight between the ball and the ribs.
- The ball carried in the hand away from the body like a lunchbox, below the belt, or swinging behind the hip.
- The palm facing up.
- The ball in the inside arm with a defender closing from the inside near the sideline.
- The ball jumping between hands, or passing through the forearm or torso.
- Both hands on the ball while sprinting in open field. That is only for traffic.

### 0.3 How a body falls and breaks the fall (applies to every defender below)

**What the research says**

- In falls by young adults the outstretched hands hit every time, and every backward fall also hit the pelvis. In more
  than 70 % of falls with pelvis contact, hands and pelvis landed less than 50 ms apart [S AAFS, summarising Hsiao and
  Robinovitch 1998].
- People falling backward as softly as possible use a "squat" response: hips, knees and ankles bend during the
  descent and absorb energy. Starting from a bigger lean leaves less time to react and weakens that squat [S AAFS,
  summarising Robinovitch].
- A fall takes about 700 ms to touchdown, and active responses start about 300 ms after it begins [U, secondhand].
- Judo's backward breakfall tucks the chin, curls the neck and trunk, and slaps the mat with the arms just before the
  back lands [U, snippets].

**Spec for a backward fall, from the moment of the push [D]**

| t from contact | What happens |
|---|---|
| 0–0.10 s | The part that was struck moves first (see 4.1). The feet are still on the ground. |
| 0.10–0.40 s | One to three quick catch-steps. The knees bend and the pelvis drops 0.3–0.5 m. |
| 0.30–0.50 s | The arms reach back and down, the chin tucks. The trunk is still no more than 45–60° behind vertical. |
| 0.50–0.65 s | Hands and seat touch within 0.05 s of each other. |
| 0.65–0.90 s | He rocks back onto the shoulder blades, the legs come up, and he may slide 0.3–1 m on grass. The head never hits first. |

- **Forward fall:** knees, then hands and forearms (elbows bent), then chest; the head is turned aside or held up.
- **Sideways fall:** hand or forearm and hip together, then a roll onto the shoulder.

**What it must NOT look like**

- A rigid board rotating about the ankles or the hips.
- The body tipping more than about 70° before anything touches the ground.
- The body rising as it tips. Nothing lifts him unless he was actually picked up.
- Landing head first, or flat on the back from full height.
- Feet sliding with no steps, or lying perfectly still the instant he lands.

---

## 1 The reel moves

Shared setup for every reel move unless a move says otherwise:

- The carrier is right-handed and carries the ball in the **right arm**, using the 0.2 geometry.
- The open-field speed is 7.5 m/s: about 4.0 steps a second, a step every 0.25 s, each step about 1.85 m long [D].
- The tables give clip time in seconds. The move's key moment (cut, contact, catch) falls at about 40–55 % of the clip,
  which matches the `beat` values the reel already uses.
- **Slow-motion rule.** If a speed ramp slows the move around its beat, drive the leg cycle from the same slowed clock
  as the body's position. Otherwise the legs keep sprinting while the body creeps, and the feet skate (Appendix A).

### 1.1 Juke [`juke`]

**What it is.** A fake one way, a plant, and a run the other way past a defender in the open field [S Wikipedia]. The
runner sells the fake with head, shoulders and torso and does not slow down [S Horton/HK]. The plant foot lands well
outside the body, turned in, in what Garage Strength calls an "extreme pigeon toe". The hips drop behind that plant
foot [S Garage Strength]. Reggie Davis (Oregon State) puts the cut 1½–2 yd from the defender and says not to stop or
stutter the feet [S].

**Sources read**

- https://en.wikipedia.org/wiki/Juke_(football_move)
- https://us.humankinetics.com/blogs/excerpt/special-moves-and-skills
- https://www.garagestrength.com/blogs/news/juking-in-football
- https://gridironstrategies.com/article/makin-em-miss
- https://bpb-us-e1.wpmucdn.com/sites.psu.edu/dist/8/12504/files/2015/06/FUNDOS-RBACK-2015.docx.pdf (jump cut: never
  cross the feet; never switch the ball during or before the cut)
- https://passport.world.rugby/coaching/key-factor-analysis/running/swerve/ (fix the defender, then use his hesitation)

**Runner (clip 3.1 s; fake to his right, go left)**

| t (s) | Phase | Feet | Hips | Shoulders / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|---|
| 0.00–1.00 | Approach | sprint, 4 steps/s | level, normal bob | lean 10–15° | free arm full swing | eyes on the defender's hips and body | right arm, high and tight |
| 1.00–1.20 | Gather [D] | last 1–2 steps 20–30 % shorter, quicker | drop 8–12 cm | lean grows to about 20–25° | free arm swing shortens | still on the defender | locked |
| 1.20–1.40 | Sell and plant | right foot lands about 0.4–0.5 m outside the right hip, toes turned in, knee bent about 45° [D/U]; ground contact 0.18–0.25 s [U] | stay low, **behind** the plant foot [S Garage Strength] | head, eyes and shoulders swing about 15–25° to the right **first** (the sell) [S HK]; trunk leans right | free (left) arm swings across toward the right for balance [U] | head goes right with the sell | locked; elbow pinned, which matters most here because the plant loads the right side |
| 1.40–1.55 | Push-off [S PSU sequence; D timing] | drive off the right foot; the **left foot opens** at about 45° to the left; no crossover [S PSU] | hips swing left under the body | head snaps left **before** the shoulders; trunk leans left about 15–20° into the new line | free arm drives forward and back | eyes to the new running lane | locked; no switch [S PSU] |
| 1.55–2.30 | Re-accelerate | 3 short, quick steps (about 0.9–1.2 m), then lengthening | rise back to running height | forward lean 30–40°, easing to 15° | big free-arm pumps | upfield | locked |
| 2.30–3.10 | Away | full sprint; path bends back upfield after 1.2–2 m of total sideways shift [D] | — | — | — | upfield | optional switch to the sideline arm on a straight stride (0.2) |

**Defender: misses the juke** (general rules in 4.2)

| t (s) | Phase | What his body does |
|---|---|---|
| 0.00–0.80 | Pursuit | runs at an angle to cut the runner off, 4–5 m/s |
| 0.80–1.20 | Breakdown | choppy "buzz" steps, feet a little wider than the shoulders, knees bent, hips low, back flat at about 45° [S NFL breakdown]; eyes on the near hip [S Hawks]; arms bent and up, ready |
| 1.20–1.45 | Bites | 0.15–0.25 s after the runner's head and shoulders go right [U human reaction time], he shifts his weight to his left (the runner's right): a lunge step that way. Hips turn first, then shoulders. |
| 1.45–1.75 | Caught going the wrong way | tries to plant the lunging foot and reverse; his trunk twists back but his hips still face the fake side; he reaches across his body with the far arm (an arm tackle) and grabs air 0.3–0.6 m behind the runner's hip [D] |
| 1.75–2.40 | Result, pick one | (a) the plant foot slides out and he drops to one knee and a hand, then onto his hip: a sideways fall, hand and hip landing together [S AAFS pattern]; (b) stays up but turned the wrong way and takes 2–3 recovery steps |
| 2.40–3.10 | After | stays down 0.3–0.5 s, then pushes up to a knee and looks after the runner; or chases from behind, losing ground |

**What it must NOT look like**

- The runner stopping dead or stuttering before the cut (Davis).
- The body sliding sideways with no planted foot: the plant foot must stay pinned to the turf for its whole contact.
- Feet crossing during the cut, or the ball changing arms during the plant (PSU).
- No sell: if the head and shoulders do not go first, the cut reads as a random swerve.
- The defender starting his lean before the runner's fake, or both players moving in sync.
- The defender falling as a rigid board around his feet, or face-first from full height.

**Camera.** From in front: an end-zone view looking back at the runner over the defender's shoulder.

- Azimuth 0–20°, offset to the fake side so the defender does not hide the runner.
- Lens height 1.2–1.5 m, 8–12 m from the cut, FOV 25–35° (a long lens squeezes the gap between them).
- The sideways move reads across the frame.
- Alternative: high three-quarter (azimuth 30°, 5–6 m up).
- Optional ramp: 0.5× over 1.2–1.6 s.

### 1.2 Spin [`spin`]

**What it is**

- A full turn (about 360°) around a **close** defender, turning the back into him so his arms slide off [S HK].
- Horton warns that the spin can disorient the runner and that turning pulls the ball away from the ribs [S HK].
- A San Diego State-style drill has the runner start 5–6 yd from the defender, keep a forward lean throughout, take a
  push on the chest, then accelerate upfield [S Gridiron Strategies].
- Penn State: when a defender is on him, a back works (spins) toward the sideline [S PSU].
- Footwork detail is thin in what I could read. The foot sequence below is **[U]/[D]**: it follows the reverse-pivot
  pattern implied by the sources, but no source spells it out.

**Sources read**

- https://us.humankinetics.com/blogs/excerpt/special-moves-and-skills
- https://gridironstrategies.com/article/rb-footwork-can-make-a-big-difference
- https://bpb-us-e1.wpmucdn.com/sites.psu.edu/dist/8/12504/files/2015/06/FUNDOS-RBACK-2015.docx.pdf
- https://coachesinsider.com/football/running-backs-hit-and-spin-drill-with-jeff-horton-san-diego-state-univ (summary
  only)

**Runner (clip 3.1 s; defender closes on his front-left; he spins clockwise seen from above, back into the defender,
coming out on the right)**

| t (s) | Phase | Feet | Hips | Shoulders / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|---|
| 0.00–1.05 | Approach | sprint | — | lean 15° | free arm swings | on the defender | right arm |
| 1.05–1.25 | Contact entry | shortens to quick steps; speed drops to 3–4 m/s [U] | drop about 10–15 cm, knees bent 40–50° [U] | forward lean kept [S Gridiron Strategies] | **left hand comes over the ball: double cover** [D from HK ball warning] | eyes on the defender's chest | covered by both arms |
| 1.25–1.45 | First half-turn | left foot (nearer the defender) plants as the pivot; rotate on the ball of that foot; the right leg swings around behind, low [U] | hips turn first | back turns into the defender; his hands slide along the left shoulder and back | elbows tight; no arms flung out | head turns right over the right shoulder, **ahead** of the shoulders | stays on the side away from him, double-covered |
| 1.45–1.65 | Second half-turn | right foot lands facing roughly backward and becomes the new pivot; the left leg swings around [U] | — | trunk still leaning forward | — | head has already found the field again (spotting) | — |
| 1.65–1.80 | Exit | left foot lands facing upfield, 0.5–1 m to the right of the original line; the body has kept moving forward 1.5–2.5 m through the spin [D] | low | lean 30–40° | left hand leaves the ball within 1–2 strides | upfield | right arm, high and tight |
| 1.80–3.10 | Accelerate | 3 short drive steps, then sprint | — | — | — | — | — |

The whole turn takes about **0.35–0.5 s**, so the body spins at about 700–1,000° a second [U].

**Defender**

| t (s) | Phase | What his body does |
|---|---|---|
| 0.00–0.90 | Pursuit and breakdown | as in 1.1 |
| 0.90–1.25 | Commits | drops his hips and drives a shoulder and both arms at the runner's chest or near hip; contact at about 1.25 [S Gridiron Strategies: the drill's push on the chest] |
| 1.25–1.55 | Slides off | the contact surface turns away from him; his hands slide off the runner's back; his arms close on the place where the runner's body was, 0.15–0.25 s late [D] |
| 1.55–2.10 | Overruns | his momentum carries him 1–2 m through the empty spot; his trunk keeps leaning forward over his feet [D] |
| 2.10–2.60 | Falls | forward fall: knees, then hands and forearms, then chest, head turned aside [D from 0.3]. Or a twisting half-turn that sits him down on a hip. |
| 2.60–3.10 | After | on hands and knees, looks back |

**What it must NOT look like**

- A top spinning in place with no forward travel.
- Both feet planted, turning like an ice skater.
- Upright posture.
- Arms flung out by the spin.
- The ball held away from the body.
- More than about 450° of turn.
- The head lagging the shoulders, which looks dizzy.
- The spin starting more than about 1 yd from the defender.
- The defender's arms passing through the runner instead of sliding along the back.

**Camera.** High three-quarter from the front on the spin side.

- Azimuth 30–45°, lens 3–5 m up, looking down 20–30°.
- 7–9 m away, FOV 35–40°.
- Seen from slightly above, the turn reads as a turn. A low profile view makes it a flicker of silhouettes.
- Optional ramp: 0.5× for the 0.4 s turn.

### 1.3 Hurdle [`hurdle`]

**What it is.** A carrier jumps over a defender who goes low. For KANGS this is a **rules problem first.**

- **High school (NFHS):** hurdling an opponent is a 15-yard personal foul [S WIAA; S USA Football blog]. The
  definition is jumping with **"one or both feet or knees foremost"** over an opponent who is on his feet [S WIAA].
- **Texas** plays high-school football under NCAA rules, which allow a runner to hurdle [S USA Football blog].
- **For the reel [D]:** show the defender already **off his feet**, diving with his hands or knees on the turf, at the
  moment of the jump. Then it is not a hurdle as WIAA defines it. Confirm with an official before relying on this.
- **Mechanics, borrowed from track hurdling** [S Wikipedia]:
  - take off about 2 m before the barrier, with no stutter steps;
  - lead leg extended but slightly bent;
  - trail leg folded flat to the side and driven forward at the knee;
  - the opposite arm reaches across the body;
  - land about 1 m past the barrier;
  - keep the rise of the centre of gravity as small as possible.
- **A real case:** Saquon Barkley (2024) hurdled a Jaguars defender who went low [S CBS].
- **Madden** has a dedicated hurdle button, and a hit in mid-move risks a fumble [U, snippet].

**Sources read**

- https://www.wiaawi.org/about-wiaa/news/hurdling
- https://blogs.usafootball.com/blog/1842/hurdle-in-texas-high-school-football-game-highlights-rules-differences
- https://en.wikipedia.org/wiki/Hurdling
- https://www.cbssports.com/nfl/news/eagles-saquon-barkley-pulls-off-stunning-acrobatic-move-never-seen-before-vs-jaguars-defense

**Flight numbers [D]**

- **Clearance.** A defender diving low has his back at about 0.5–0.9 m. To clear him the runner's centre of gravity
  must rise about 0.4–0.5 m.
- **Lift-off speed.** v = √(2 × 9.81 × 0.45) ≈ 3.0 m/s upward.
- **Air time** ≈ 0.6 s; peak at about 0.3 s.
- **Distance.** At 6–7 m/s forward that is 3.6–4.2 m: take off about 2 m before the defender and land about 1.5–2 m
  past him.

**Runner (clip 3.3 s; takes off from the left foot, leads with the right leg)**

| t (s) | Phase | Feet | Hips | Shoulders / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|---|
| 0.00–1.10 | Approach | sprint, 7 m/s | — | lean 15° | free arm swings | on the defender | right arm |
| 1.10–1.35 | Penultimate step | **no stutter steps** [S Wikipedia]; next-to-last step slightly longer | dip about 5 cm [U] | — | — | picks the take-off spot | locked |
| 1.35–1.47 | Take-off | left foot plants about 2 m before the defender; contact about 0.12 s | drive up and forward | lean 20–30° forward [U] | left (free) arm reaches forward across toward the right foot [S Wikipedia: opposite arm] | level, looking ahead | locked; right elbow pinned |
| 1.47–2.07 | Flight (0.6 s) | right (lead) leg forward, slightly bent [S]; left (trail) leg folds flat, knee out to the side, then drives forward at the knee [S] | peak about 0.45 m higher at about 1.77 s | forward lean kept | left arm forward for balance; it may brush the defender's back [U] | eyes forward, not down at the defender [U] | high and tight against the chest |
| 2.07–2.22 | Landing | right foot lands under the hips, 1.5–2 m past the defender, on the ball of the foot; knee bends 30–50° to absorb [D/U]; the trail knee comes through into the next step | absorb | leaning forward, not upright | arms back to a running rhythm | upfield | locked |
| 2.22–3.30 | Away | first 2 steps short, then sprint | — | — | — | — | — |

**Defender**

| t (s) | Phase | What his body does |
|---|---|---|
| 0.00–0.90 | Pursuit | angles in |
| 0.90–1.30 | Goes low | breaks down, then drops his shoulder to thigh or knee height to cut the runner's legs [S CBS: "went low"] |
| 1.30–1.50 | Launches | leaves his feet forward and down, arms reaching for the knees, head down (the fault that beats him) [S Coaches Insider: leaving the feet]; hands touch the turf at about 1.45 (this makes it legal; see above) |
| 1.50–1.90 | Under the runner | his arms close on nothing, though his hands may brush the trail shin; his body keeps going forward: knees, then hands and forearms, then chest; he slides 0.5–1 m [D]; head turned aside |
| 1.90–3.30 | Recovers | lies face down; at about 2.3 he lifts his head and looks back over his shoulder; by about 2.8 he is on hands and knees |

**What it must NOT look like**

- A vertical jump with no forward travel, like hopping a puddle.
- A body floating in a frozen pose.
- Taking off less than about 1 m before the defender, or sailing more than about 5 m.
- Stiff-legged landings.
- The ball lifted overhead or held out.
- Feet or knees passing through the defender's back.
- The defender standing upright as the runner jumps him (illegal in NFHS, and it reads as a staged leapfrog).

**Camera.** Side profile, low: the runner is silhouetted against the stands.

- Azimuth 80–100°, lens 0.6–1.0 m, 8–10 m away, FOV 30–40°.
- Frame tall enough for the top of the leap: the head peaks at about 2.3 m [D]. The reel camera does not follow the
  rise, which is correct.
- Optional ramp: 0.4–0.5× through the flight.

### 1.4 Stiff arm [`stiffarm`]

**What it is.** The ball is secured in one arm. The other arm extends with the elbow locked and the palm open,
pushing the tackler's chest or shoulder [S Wikipedia stiff-arm fend]. It is the Heisman Trophy pose. The rest of the
technique, by source:

- **Which arm, where, how hard:**
  - the ball goes in the arm away from the tackler [S AFI];
  - open hand to the chest or shoulder pads [S AFI];
  - the push itself is short: AFI calls it "a quick, short six-inch punch" [S AFI].
- **Timing:**
  - throw it once the defender has committed; thrown too early, the arm gets grabbed [S AFI];
  - after the Lions play, SI said Henry "waited and timed it" [S SI].
- **Target areas** [S Active.com]: top of the helmet (not the facemask), top of the shoulder plate, chest plate.
- **Pushing the tackler down** is a coached option (open hand on the helmet) [S Viqtory]. Grabbing the facemask is
  illegal [S Viqtory]. NFHS adds rule 9-4-7 against slapping an opponent's head from 2026 [S NFHS 2026 changes PDF]. So
  keep KANGS' hand open and pushing, aimed at the chest or shoulder.
- **If the defender wins:** bring the second arm around the ball going to the ground [S AFI].
- **Madden 26 and College Football 26** make the stiff arm a timed move with physics-driven outcomes [S EA deep
  dives]. A Madden guide snippet says the quick version aims at the chest or shoulder [U].
- **Real reactions:**
  - Josh Norman, stiff-armed by Derrick Henry (2020), was pushed back about two yards [S CBS]. He spun in the air and
    landed on his feet [S SI].
  - Alex Myres stayed high; Henry's right hand went to his helmet and drove him into the grass [S SI].

**Sources read**

- https://en.wikipedia.org/wiki/Stiff-arm_fend
- https://www.americanfootballinternational.com/the-art-of-the-stiff-arm/
- https://www.viqtorysports.com/?p=13683
- https://www.active.com/football/articles/how-to-teach-the-stiff-arm
- https://www.si.com/nfl/titans/gameday/titans-nfl-bills-derrick-henry-stiff-arm
- https://www.cbssports.com/nfl/news/derrick-henry-drops-vicious-stiff-arm-on-josh-norman-that-goes-viral-and-he-shares-hilarious-reaction-postgame
- https://www.si.com/nfl/titans/gameday/tennessee-titans-detroit-lions-derrick-henry-alex-myers-stiff-arm
- https://www.njsiaa.org/sites/default/files/documents/2026-07/nfhs-football-rules-changes-2026.pdf
- https://www.ea.com/games/madden-nfl/madden-nfl-26/news/madden-26-gridiron-notes-gameplay-deep-dive
- https://www.ea.com/games/ea-sports-college-football/college-football-26/news/college-football-26-campus-huddle-gameplay-deep-dive
- https://www.aafs.org/sites/default/files/media/documents/AAFS-2004-C11.pdf (how people fall)

**Runner (clip 3.1 s; defender closes from the runner's left; stiff arm with the left; contact at 1.30)**

| t (s) | Phase | Feet | Hips | Shoulders / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|---|
| 0.00–0.80 | Approach | sprint | — | lean 15° | left arm swinging | on the defender | **already in the right arm**, away from him [S AFI] |
| 0.80–1.15 | Load (1–2 strides) | keep striding | pad level down 5–10 cm [U] | shoulders turn 10–15° toward him [U] | left arm stops swinging and cocks: elbow about 90°, hand in front of the left shoulder at chest height, palm forward, fingers up and spread [D] | on the target spot | locked |
| 1.15–1.30 | Punch | contact lands during the **right** foot's stance, so the arm and the opposite leg work together [D] | — | slight lean into him, 5–10° [U] | the arm extends about 15 cm to a locked elbow in 0.08–0.12 s [D from AFI's six inches]; the **heel of the open hand** lands on his chest plate or the top of his shoulder pad (or the top of the helmet, never the facemask) | — | locked |
| 1.30–1.65 | Press (0.25–0.35 s) | 1–2 more driving strides; speed drops about 10 % [U]; the push deflects him 0.2–0.5 m to his right [D] | stay over the feet | braced | elbow stays locked, pushing **away and down** [S Viqtory] | eyes go **upfield**, off the defender [U] | high and tight; right elbow pinned |
| 1.65–1.85 | Release | — | — | square up | the hand comes off as the defender drops out of reach; the arm goes back into the sprint swing | upfield | — |
| 1.85–3.10 | Away | sprint | — | lean 15° | — | — | optional switch to the sideline arm |

**Defender (the fix for the 180° tilt; the general rules are in 4.1)**

| t (s) | t from contact | Phase | Head | Shoulders / trunk | Hips | Feet / legs | Arms |
|---|---|---|---|---|---|---|---|
| 0.00–0.90 | — | Pursuit | on the runner | leaning in | — | angle run, 5–6 m/s | swinging |
| 0.90–1.30 | — | Commits | eyes on the near hip | hips drop, chest leans in about 30–45° | low | chop, then the last step toward the runner | come forward to wrap |
| 1.30–1.38 | 0–0.08 | **Hit** | **lags**: the chin is briefly thrown forward relative to the chest, then whips back 0.05–0.10 s later (neck extends) [D] | **move first**: the struck shoulder is driven back and the trunk straightens about 15–25°; on a hard push the struck side twists away 20–40° [D] | **keep travelling** toward the runner's path | the feet are still on the ground | reflexively reach toward the runner, then fly up and out |
| 1.38–1.75 | 0.08–0.45 | **Stumble** | chin starts to tuck | trunk tips back to 30–45° behind vertical, never more while the feet are under him | drop 0.3–0.5 m as the knees fold | **2–3 short catch-steps** backward and away from the runner, 0.10–0.15 s each, heels landing first, feet scrambling [D] | reach back and down for the turf |
| 1.75–1.95 | 0.45–0.65 | **Ground** | tucked, off the turf | — | **seat and both hands land within 0.05 s** [S AAFS] | — | hands on the turf behind him, elbows bent to absorb |
| 1.95–2.35 | 0.65–1.05 | **Rock and slide** | kept up | rolls back onto the shoulder blades | — | legs come up from the rock; he slides 0.3–0.8 m on grass | arms out to the sides |
| 2.35–3.10 | 1.05–1.80 | **After** | turns toward the runner | rolls to his side, props up on an elbow | — | knees bent | one hand pushes up |

Where he ends: about **1.5–2.5 m back from the contact point, and to the runner's left** [S CBS for Norman's "about two
yards"; D for the direction].

**Variant A: driven down (the Myres play).** The defender stays upright, and the hand lands on top of his helmet or
shoulders and pushes **down**.

- The neck bends and the head goes down first; the shoulders follow.
- The knees buckle and he drops more or less where he stands: knees, then hands, then chest or side, within 0.3–0.4 s.
- He travels backward very little.

**Variant B: thrown (the Norman play).** This is the only version that may leave the ground.

- A lighter defender is hit high from the side at full speed.
- He is twisted half a turn in a short hop, under 0.3 m high, and lands **on his feet**, staggering about two yards
  [S SI/CBS].
- Rare; use it as a novelty, not the default.

**What it must NOT look like**

- The current rigid backward tilt: the whole body rotating about the feet and rising off the ground (Appendix A).
- Head, shoulders, hips and feet all moving in lockstep: they must lead and lag in the order above.
- The defender gliding backward without stepping.
- Landing flat on the back from full height, or head first.
- Lying perfectly still the instant he lands.
- A bent, floppy arm at contact.
- A hand stopping short of the pads, or passing through them.
- A fist, a slap to the head (NFHS 9-4-7), or a facemask grab.
- The runner staring at the defender, slowing down, or moving the ball to the stiff-arm side.
- The arm thrown before the defender commits.

**Camera.** Front three-quarter on the stiff-arm side (the defender's side), so the extended arm points across the
frame and the defender falls away toward the back of it.

- Azimuth 30–50°, lens 1.0–1.4 m, 6–8 m away, FOV 30–40°.
- Keep the defender fully in frame for at least 1.0 s after contact; his fall is half the move.
- Not from directly behind the defender: that hides the hand.

### 1.5 Hesitation (stutter) [`hesitation`]

**What it is.** A sharp slowdown that makes the defender slow down and settle, then a burst past him before he can
restart. The sources pull two ways:

- **Supporting a slowdown:**
  - Penn State's "shake" uses pound steps before cutting away [S PSU].
  - Matt Waldman's press-and-cut: press the defender until he commits, then go [S Waldman].
  - World Rugby's swerve fixes the defender, then exploits "their hesitation" [S World Rugby].
  - College Football 25 maps a Hesi move [U, snippet], and Madden's dead leg is described as a momentary stop
    [U, snippet].
- **Against stopping:** Davis tells open-field runners not to stop or stutter their feet, because the defender keeps
  his leverage [S Davis].
- **What follows for the animation:** this is a **slowdown, never a stop**. It must end in an explosive burst.

**Sources read**

- https://bpb-us-e1.wpmucdn.com/sites.psu.edu/dist/8/12504/files/2015/06/FUNDOS-RBACK-2015.docx.pdf
- https://mattwaldmanrsp.com/2015/01/24/principles-of-press-cut-wakron-rb-jawon-chisholm-tevin-coleman/amp/
- https://passport.world.rugby/coaching/key-factor-analysis/running/swerve/
- https://gridironstrategies.com/article/makin-em-miss

**Runner (clip 3.0 s)**

| t (s) | Phase | Feet | Hips | Shoulders / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|---|
| 0.00–0.90 | Approach | sprint, 7.5 m/s | — | lean 15° | free arm swings | on the defender | right arm |
| 0.90–1.40 | **Hesitation** | 2–3 short choppy steps, 0.15–0.18 s each, 0.5–0.7 m long, landing under the hips and a little wider; speed falls to 3–4 m/s [D/U] | rise slightly | trunk comes **up** to about 5° lean; shoulders square | free arm swings low and short | head up as if reading; optional 5–10° head-and-shoulder shimmy inward, as if cutting back [U] | locked |
| 1.40–1.55 | Reload ("pound" step) [S PSU idea] | one hard step under the body | **drop** 8–10 cm | trunk snaps forward to 35–40° | free arm cocks back | upfield | locked |
| 1.55–2.20 | **Burst** | 3–4 driving steps, length 1.0 → 1.6 m; acceleration about 4–6 m/s² [U] | low, rising | forward lean easing from 35° to 20° | big pumps | upfield | locked |
| 2.20–3.00 | Past | sprint; the path bends 0.5–1 m away from the defender (not a 90° cut) | — | — | — | — | — |

**Defender**

| t (s) | Phase | What his body does |
|---|---|---|
| 0.00–0.90 | Comes forward | runs at the runner, then breaks down about 5 yd away |
| 0.90–1.40 | **Settles** | reacts to the slowdown about 0.2 s late [U]: also slows, chop-steps, his chest and hips rise, his weight goes back onto his heels, his feet stop ("coming to balance too early", [U] snippet) |
| 1.55–1.90 | Late restart | 0.2 s after the burst starts [U] he must turn his hips 45–90° and push off from flat feet; first step is a drop step or crossover |
| 1.90–2.30 | Reach | lunges with the near arm at the runner's hip or jersey and misses by 0.2–0.4 m [D] |
| 2.30–3.00 | Result | stumbles onto a knee and a hand (forward fall), or trails a step behind |

**What it must NOT look like**

- A full stop with both feet planted.
- Standing straight up and walking, or a mime-like freeze.
- Arms windmilling.
- The defender slowing at the same instant as the runner: he must react late.
- Reaching full speed in one step: gaining 4 m/s takes 0.7–1.0 s [U].

**Camera.** Sideline profile: the change of speed is the whole move, and it reads best side-on.

- Azimuth 70–90°, lens 1.4–1.8 m, 10–14 m away, FOV 35–45°, both players in frame.
- Optional slow push-in during the slowdown.

### 1.6 One-handed catch [`onehand`]

**What it is**

- A catch made with one hand when the other arm is tied up or the ball is out of two-hand reach.
- NBC New York's physics piece on Odell Beckham Jr.'s 2014 catch [S]:
  - most one-handed catches cup the ball's near point (nose);
  - Beckham held it with three fingers of his right hand on the ball's side;
  - the ball spins at about 400–500 rpm and can arrive at up to about 50 mph.
- Coaching basics apply [S USA Football; S Viqtory]: look the ball into the hand, give like a shock absorber, then
  secure it to the body.
- No source I read gives one-hand catch mechanics step by step. The arm and hand phases below are **[D]**, built from
  the catching principles in section 3 and the NBC details.

**Sources read**

- https://www.nbcnewyork.com/news/local/odell-beckham-jr-touchdown-one-handed-catch-giants-cowboys-nfl-football-physic-science/2014486/?amp=1
- https://blogs.usafootball.com/blog/7859/principles-of-catching-the-football
- https://www.viqtorysports.com/how-to-coach-different-types-of-catches/
- https://mojo.sport/coachs-corner/how-to-make-a-diamond-catch
- https://nfl.com/news/odell-beckham-s-keys-to-amazing-catches-0ap3000000407372 (no mechanics in it)

**Receiver (clip 3.6 s; deep route; the defender holds his left arm; the ball comes over his right shoulder; catch at
1.90)**

| t (s) | Phase | Feet | Shoulders / trunk | Catching (right) arm and hand | Other arm | Head / eyes | Ball |
|---|---|---|---|---|---|---|---|
| 0.00–1.20 | Route | stride, 7 m/s | lean 10° | normal arm swing: **no early reach** [U] | swinging, contacted by the defender | head turned 60–90° back over the right shoulder to find the ball | in the air |
| 1.20–1.70 | Track | stride | slight lean toward the ball | still swinging | hand-fighting | eyes locked on the ball [S USA Football] | descending, nose first |
| 1.70–1.90 | Reach (starts about 0.2–0.3 s before arrival [U]) | last stride, or a 0.3–0.5 m leap | trunk reaches toward the ball | arm extends fully: shoulder raised 140–170°, elbow only 10–20° bent; hand open, fingers spread, palm turned to meet the ball's path | pinned or out for balance | still on the ball | — |
| 1.90–1.98 | **Catch** | — | — | fingertips close around the **nose** [S NBC]; the hand **gives** 10–20 cm back over 0.05–0.08 s [D from USA Football "shock absorber"] | — | eyes on the ball in the hand ("look it in") | the spiral stops at once |
| 1.98–2.25 | Secure | lands, or strides | — | elbow bends and brings the ball down and in to the chest | the free hand comes across to **cover** it as soon as it is free | down to the ball | two hands at the chest |
| 2.25–2.50 | Tuck | stride | — | ball goes high and tight in the right arm (0.2) | back to swinging | upfield | locked |
| 2.50–3.60 | Run (or fall) | — | — | — | — | — | if he goes down: ball covered, lands on the shoulder and rolls |

**Defender**

| t (s) | Phase | What his body does |
|---|---|---|
| 0.00–1.50 | Trail | on the receiver's inside hip, 0.5–1 m away, a hand on the receiver's left arm or hip |
| 1.50–1.90 | Late reach | turns his head late; reaches with his outside arm toward the ball |
| 1.90–2.10 | Misses | 20–40 cm short; his head snaps to the ball in the receiver's hand [D] |
| 2.10–2.60 | Grab | lunges to wrap from behind, slides down the receiver's back, ends on his knees (forward fall, 0.3) |
| 2.60–3.60 | After | kneeling or chasing |

**Ball [D]**

- Arrives at 18–22 m/s (40–50 mph), descending at 20–35°.
- Spiralling at about 7–8 turns a second [S NBC: 400–500 rpm].
- Stops within 0.05–0.08 s of touching the hand. It never stops dead in a single frame, and it never drifts to the hand.

**What it must NOT look like**

- The ball pulled into the hand from 10 cm or more away, as if by a magnet.
- The ball stuck to the middle of a flat palm.
- Fingers closed before the ball arrives.
- The ball left at arm's length for more than about 0.25 s; it comes to the body.
- The arm raised long before the ball arrives (more than about 0.5 s).
- Eyes off the ball.
- The defender's arm passing through the receiver.

**Camera.** Front three-quarter on the catching side: the reaching arm and the incoming ball share the frame.

- Azimuth 25–45°, lens 1.2–1.8 m, 7–10 m away, FOV 25–35°.
- Alternative: from behind, over his shoulder (azimuth 160–180°, 2–3 m up).
- Optional ramp: 0.4–0.5× from 1.8 to 2.1.

### 1.7 Sideline toe-tap catch [`toetap`]

**What it is.** A catch at the boundary in which the receiver keeps his feet inbounds while his body leans or falls
out.

- **The feet** [S PhillyVoice]:
  - the foot nearest the back line goes down first;
  - the second foot then drags, exaggerated, along the turf;
  - the Eagles' cue is "We catch, drag."
- **The rule:**
  - high-school and college rules need only one body part down in bounds [S MHSAA];
  - the NFL needs two feet [S MHSAA].
- **For KANGS:** one foot is enough, but the two-foot drag is the picture everyone knows, and the reel's own comment
  says "both feet inside", so animate two.
- **The line:** the sideline and end line are out of bounds, so neither foot may touch the white paint.

**Sources read**

- https://www.phillyvoice.com/film-review-eagles-toe-drag-sideline-catches-are-combination-talent-and-persistent-fundamentals-devonta-smith/
- https://www.mhsaa.com/sports/football/stories/be-referee-football-rules-similarities
- https://www.viqtorysports.com/how-to-coach-different-types-of-catches/ (hand shapes)

**Receiver (clip 4.0 s; fade toward the sideline in the end zone; catch at 2.30)**

| t (s) | Phase | Feet | Hips / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|
| 0.00–1.60 | Route | stride at 7 m/s, angling 10–25° toward the sideline | lean 10° | arm swing | over the outside shoulder | in flight |
| 1.60–2.20 | Track | last strides shorten; the final full step lands 0.3–0.6 m inside the line [D] | starting to lean out | arms start rising about 0.3 s before the catch | on the ball | — |
| 2.20–2.35 | **Catch** | the body still over the field | trunk leans out over the line, so his weight is already outside his feet [D] | both arms extended up and out: thumbs-together diamond if the ball is high, pinkies together if it is low [S Viqtory] | eyes on the ball into the hands | caught; the hands give |
| 2.35–2.50 | **Foot 1** | the foot nearest the back line goes down a few centimetres inside the white [S PhillyVoice]; ball of the foot first | falling outward | pulling the ball in | on the ball, **not** on the feet | coming to the chest |
| 2.50–2.72 | **Drag** | foot 2 drags with the toe pointed hard, the tip scraping 20–40 cm along the turf inside the line [S PhillyVoice; D lengths] | still outside the feet | ball at the chest, both hands | — | secured |
| 2.72–3.10 | Out | the body crosses the line: steps or falls out of bounds | lands on hip and shoulder if he falls | ball covered with both arms | — | held |
| 3.10–4.00 | After | gets up | — | — | looks to the official, then celebrates (it is a touchdown in the end zone) | — |

**Defender**

| t (s) | Phase | What his body does |
|---|---|---|
| 0.00–2.00 | Trail | on the inside, 0.5–1 m behind |
| 2.00–2.35 | Late swat | reaches the inside arm at the hands, 10–30 cm short |
| 2.35–2.80 | Contact | hits or shoves the receiver toward the line; both drift out of bounds |
| 2.80–4.00 | Appeals | slows out of bounds, turns to look at the feet or the official, arms out appealing |

**What it must NOT look like**

- Either foot on the white line.
- Feet hovering above the turf, or the drag toe sinking into it.
- The receiver looking down at his feet before he has the ball.
- Feet down before the catch: the order is catch, foot, drag, out.
- Two ordinary flat-footed steps instead of a pointed-toe drag.
- A vertical body that stops at the line.

**Camera.** The classic replay angle: the lens sits at turf level on the boundary line, ahead of the receiver.

- Lens 0.3–0.6 m high, 8–12 m away, FOV 15–25°.
- The white line runs straight toward the lens, with both feet sharp against it.
- Alternative: high three-quarter from the field side (azimuth about 45°, 4 m up).

### 1.8 Hail Mary [`hailmary`]

**What it is.** A desperation pass thrown deep into a crowd in the end zone. ESPN's study of every NFL attempt since
2009 [S]:

- On average 4.75 s pass before the throw, and the ball is thrown 44.7 yd past the line of scrimmage.
- Throwing it means a longer draw, front shoulder up and back shoulder down, on a "moonshot" arc.
- The target window is under 5 yd deep in the end zone.
- Defenders swat the ball down and receivers box out.
- About two-thirds are tipped or fall incomplete: 16 touchdowns in 193 attempts.
- Wikipedia dates the name to Roger Staubach in 1975 and notes how often the ball is tipped [S].

**Sources read**

- https://www.espn.com.au/nfl/story/_/id/27951311/the-evolution-hail-mary-perfect-throw-how-defend-it
- https://en.wikipedia.org/wiki/Hail_Mary_pass
- section 2.4 sources for the throw

**Ball flight [D, no air drag]**

- Distance in the air: about 45 m (44.7 yd past the line of scrimmage plus a 7–8 yd drop is about 52 yd; 45 m is a
  working round figure).
- At a 45° launch: v = √(45 × 9.81) ≈ 21 m/s (47 mph), air time ≈ 3.0 s, peak height about 11–12 m above the release
  point.
- A real ball loses speed to drag, so it needs a little more launch speed and lands steeper.
- That cannot fit a 4 s clip with the throw included. Use **two shots** (below) or a speed ramp.

**Shot A: the quarterback (clip 0.0–1.1 s)**

| t (s) | Phase | Feet | Hips / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|
| 0.00–0.40 | Escape and set | scrambles, then sets 8–10 yd deep with the back foot planted | — | two hands on the ball at the chest | downfield | at the chest |
| 0.40–0.65 | **Big draw** | front-foot stride 10–20 % longer than a normal throw [U] | weight back; **back shoulder down, front shoulder up**, tilted about 20–30° [S ESPN; D angle] | ball taken further back than usual, behind and below the ear [S ESPN; D placement]; the front arm points high | on the target, high | behind the head |
| 0.65–0.80 | **Launch** | front foot plants | hips, then trunk, then arm (2.4 order) | arm comes over the top at a higher angle; release at about 2.0–2.3 m, **40–50° above horizontal** | follows the ball up | spiral, 400–500 rpm |
| 0.80–1.10 | Follow-through | back foot comes through | trunk over the front leg | hand finishes at the opposite hip | watches the flight | rising |

**Shot B: the end zone (cut at 1.1 s; the ball comes down at about 3.4 s)**

| t (s) | Phase | Receivers | Defenders | Ball |
|---|---|---|---|---|
| 1.10–2.80 | The pack forms | 3–4 receivers converge on a spot less than 5 yd deep; they box out with hips and backs; eyes up | 4–6 defenders converge, eyes up, jostling | descending, the nose turning over |
| 2.80–3.30 | Jump | staggered take-offs, 0.05–0.2 s apart; leaps of 0.5–0.7 m [U for high school]; arms fully up | the tallest jump to swat or punch the ball down [S ESPN] | — |
| 3.30–3.45 | **Tip** | — | a hand at about 3.0 m touches it | deflects up and back 1–2 m and starts to tumble |
| 3.45–3.75 | **Catch** | a trailing receiver, behind the pack, catches it at chest height with both hands and clutches it to his chest with both arms | turn their heads toward the catch | secured |
| 3.75–4.00 | Landing | the catcher goes down curled over the ball; the jumpers land on each other, two or three falling with break-falls (0.3) | defenders sag or slap the turf | — |

**What it must NOT look like**

- A flat line drive, or a ball dropping straight down.
- A lone receiver.
- Everyone jumping in sync, or players standing still waiting for the ball.
- The ball passing through a hand without deflecting.
- Bodies interpenetrating in the pack.
- The ball snapping into the catcher's hands.

**Camera**

- **Shot A:** behind and above the quarterback (azimuth 180°, 3–4 m up, FOV 40°); the ball rises away into the sky.
- **Shot B:** an elevated camera behind the end line (6–10 m up, looking up-field, FOV 35–45°), so the ball drops
  toward the lens into the pack.
- For one shot only: a crane from the sideline at 10–15 m height that tilts up with the ball and down into the pack.

---

## 2 The play preview: snap, drop, throw, handoff

### 2.1 Under-center snap

**What it is.** The center lifts the ball straight back between his legs into the quarterback's hands.

- **Center** [S Gridiron Strategies]:
  - the ball sits slightly toward his dominant side and a little ahead of him, laces up or given a quarter turn;
  - his wrist stays stiff;
  - on the lift the ball makes a natural quarter turn and "pops" into the quarterback's top hand;
  - the snap and the center's first step happen together.
- **Quarterback's hands:**
  - throwing hand palm down, pressed firmly up under the center's seat; hands joined at the thumbs [S Triple Option
    Football];
  - thumbs touching, fingers spread [S Dummies];
  - about 75 % of his weight on the pivot foot [S Triple Option Football];
  - he must not pull away early [S Dummies].
- **First drop step:** taken with the throwing-side foot [S Viqtory drops].

**Sources read**

- https://gridironstrategies.com/article/perfecting-the-center-stance-exchange
- https://tripleoptionfootball.com/?p=20549
- https://www.dummies.com/article/home-auto-hobbies/sports-recreation/fantasy-sports/fantasy-football/the-quarterbacks-stance-drop-back-and-hand-off-186755/
- https://www.viqtorysports.com/3-5-7-step-drops/
- https://blogs.usafootball.com/blog/7858/the-quarterback-exchange (handoffs, not the snap)

| t from snap (s) | Center | Quarterback | Ball |
|---|---|---|---|
| before the snap | wide, flat-backed stance [U]; right hand on the ball, which lies with its long axis pointing at the quarterback | knees bent, feet about shoulder width; hands under the center as above; eyes scanning the defense | on the turf, slightly to the center's right and ahead |
| 0.00–0.10 | lifts with a stiff wrist; his first step starts at the same instant [S] | hands stay pressed up; no flinch | rises about 0.4–0.6 m and makes a **quarter turn** [S]; its laces come into the quarterback's top-hand fingers |
| 0.10–0.15 | stepping and blocking | top hand closes on the laces; bottom hand clamps the far side | in both hands |
| 0.15–0.35 | — | brings it straight to the belly or sternum, two hands; first step back with the right foot [S Viqtory] | at the chest |

**What it must NOT look like**

- The ball flying up to the quarterback's face.
- The ball rolling end over end.
- The quarterback's hands leaving before the ball arrives.
- The center snapping and only then stepping.
- The ball passing through the center's legs: it travels between his knees.

### 2.2 Shotgun snap

**What it is.** The center throws a spiral back between his legs to a quarterback standing 5–7 yd behind him; in the
pistol he stands 2–3 yd back [S Wikipedia shotgun]. USA Football's coaching [S]:

- grip the ball like a throw;
- follow through between the legs, past the calves, with a firm wrist;
- don't step while snapping, which makes the ball drift.

**Sources read**

- https://en.wikipedia.org/wiki/Shotgun_formation
- https://blogs.usafootball.com/blog/1382/back-to-basics-shotgun-snapping-with-confidence
- https://www.viqtorysports.com/3-5-7-step-drops/ (shotgun drops are 1, 3 or 5 steps)

| t from snap (s) | Center | Quarterback | Ball |
|---|---|---|---|
| before | throwing grip on the ball, which points at the quarterback | two-point stance, feet shoulder width, knees bent, hands at belt height ready [U] | — |
| 0.00–0.10 | snaps through with a firm wrist; **no step yet** [S] | eyes go to the ball [U] | spiral leaving at about 10–13 m/s [U] |
| 0.10–0.20 | releases, then steps to block | — | in flight, about chest height |
| 0.35–0.50 | blocking | catches it at the chest with the hands (section 3) and brings it to the chest; begins the drop | in his hands at about 0.35–0.5 s for 5 yd [D] |

**What it must NOT look like**

- A floating lob.
- The ball landing at his feet in the default play.
- The quarterback looking down while the ball is in the air.
- The center stepping forward during the snap motion.

### 2.3 Quarterback drop and setting the feet

**What it is.** Backpedalling or crossover steps away from the line to a set depth, timed to the routes.

- **Depths** [S PFF]: 3-step 4–6 yd, 5-step 7–8 yd, 7-step 9 yd or more. Dummies puts a 5-step at about 7 yd [S].
- **Shotgun:** the 1-, 3- and 5-step shotgun drops correspond to the 3-, 5- and 7-step drops from under center
  [S Viqtory].
- **Steps** [S Viqtory]: the first step is with the throwing-side foot, and the 3-step drop has no hitch.
- **Glazier's 5- and 7-step drill** [S Glazier]:
  - the first two steps go deep;
  - the 4th foot lands at about 45°;
  - the throw starts by the 5th step;
  - the whole drop keeps a rhythm.
- **Pass-route depths matched to drops** [S PSU]: 3-step 7–8 yd, 5-step 10–12 yd, 7-step 15–17 yd.
- **Time to throw:** PFF's piece cites Drew Brees releasing in about 2.51 s on average [S PFF].
- **Ball during the drop:** carried about armpit-to-chest height in both hands until the windup [U, snippets].

**Sources read**

- https://www.pff.com/news/qbs-in-focus-drop-back-depth
- https://www.viqtorysports.com/3-5-7-step-drops/
- https://www.glazierclinics.com/free-football-drills/quarterback-5-and-7-step-drop-drill
- https://en.wikipedia.org/wiki/Drop-back_pass

**5-step drop from under center (right-handed)**

- The foot pattern (right foot back, left crossing over, and so on) is standard teaching that I did not find step by
  step in a source [U].
- The depth is sourced [S PFF]. The times are [D].

| t from snap (s) | Step | Feet | Hips / shoulders | Arms / ball | Head / eyes |
|---|---|---|---|---|---|
| 0.15–0.45 | 1 | right foot pushes back long (about 1.2 m) | open toward the throwing side; shoulders turn side-on (left shoulder toward the target) | ball at the chest in two hands | downfield, never at his feet |
| 0.45–0.75 | 2 | left foot crosses over, long [S Glazier: first two steps deep] | side-on | ball at the chest | downfield |
| 0.75–1.05 | 3 | right foot back, a little shorter | side-on | — | — |
| 1.05–1.30 | 4 | left foot crosses, shorter, landing at about 45° [S Glazier] | — | — | — |
| 1.30–1.55 | 5 (plant) | right foot plants, toes turned in, knee bent; weight on the inside of the foot; the drop stops | about 7 yd deep [S] | — | reading |
| 1.55–1.85 | hitch | one short step forward with the left foot, the right foot gathers [U] | — | ball rises toward the back shoulder | on the target |
| 1.85→ | throw | see 2.4 | — | — | — |

**3-step:** the plant is at about 0.9–1.0 s with no hitch, and the throw comes at about 1.1–1.3 s [D].
**7-step:** the plant is at about 1.9–2.1 s, followed by a hitch, and the release comes at about 2.4–2.8 s [D].

**Setting the feet [U]**

- Feet a little wider than the shoulders.
- Back foot roughly perpendicular to the target line.
- Knees flexed, about 60–70 % of the weight on the back foot.
- Front shoulder pointing at the target.

**What it must NOT look like**

- A straight backpedal with the shoulders square to the line (that is a defensive back).
- Bouncing high.
- Looking down at the feet or at the ball.
- One hand on the ball swinging with the stride.
- A drop that drifts sideways.
- Sliding to a stop: the plant must catch on the turf.

### 2.4 The throw

**Grip** [S USA Football grip; S 49ers/Alex Smith]

- At least two fingers on the laces, preferably the last two.
- Knuckles parallel to the laces.
- Middle finger near the white stripe; index finger between the nose and the stripe.
- A visible gap (air pocket) between the palm and the ball.
- The ball raised close to the ear.
- Alex Smith: ring finger on the laces, index finger on a seam; the index finger is the last to leave the ball.

**Body sequence**

- **Coaching** [S US Sports Camps; S Active.com]:
  - the front hand leaves the ball behind the ear;
  - elbow level with or above the shoulder, and over the shoulder pad;
  - a short step toward the target (US Sports Camps says about 6 in);
  - hips open square to the target;
  - thumb turns down on release;
  - the hand finishes at the opposite hip;
  - the chin finishes past the front foot.
- **Biomechanics** [S Fleisig 1996; S IJSPT]:
  - compared with baseball pitchers, quarterbacks take shorter strides and stay more upright, reach maximum external
    rotation earlier, and lead with the elbow;
  - the sequence runs knee, then trunk and pelvis, then arm.

**Sources read**

- https://blogs.usafootball.com/blog/3965/how-to-properly-grip-a-football
- https://www.49ers.com/news/tips-for-playing-qb-with-alex-smith-2442689
- https://www.ussportscamps.com/tips/football/throwing-fundamentals-are-critical-to-a-successful-quarterback-and-thus-a-s
- https://www.active.com/football/articles/basic-quarterback-training-876165?page=2
- https://coachsci.sdsu.edu/csa/vol133/fleisig.htm
- https://ijspt.scholasticahq.com/article/142488-kinematic-sequencing-of-the-football-pass-using-inertial-motion-analysis
- https://pmc.ncbi.nlm.nih.gov/articles/PMC3445080 (baseball timing comparison)

**Phase table.** t = 0 is front-foot contact. Angles are from the IJSPT study [S]. Times are [D]: a baseball pitch
takes 0.145 s from front-foot contact to release [S PMC3445080], and a quarterback's shorter stride makes 0.12–0.18 s
plausible [U].

| t (s) | Phase | Feet | Hips | Trunk / shoulders | Throwing arm | Front arm | Head / eyes | Ball |
|---|---|---|---|---|---|---|---|---|
| −0.30 to −0.15 | Set | set as in 2.3 | closed (side-on) | side-on | both hands on the ball at the chest, off the back shoulder [S 49ers] | on the ball | target | chest height |
| −0.15 to 0.00 | Draw | short stride with the front foot toward the target [S] | start to open | the trunk stays turned away | ball goes up and back **close to the ear**; elbow at shoulder height or above [S] | the front hand pushes it up, then leaves it behind the ear [S] and points at the target | target | behind the ear, nose slightly up |
| 0.00 | Front-foot contact | front foot lands | already opening: about 20° ahead of the shoulders [S] | **trunk about 40° turned away from the target** [S] | elbow bent about 90–100° (peak 100°) [S]; arm raised about 112° [S] | elbow pulls down and back | — | — |
| 0.00 to about 0.09 | Cocking | weight moves forward | square to the target [S USSC] | trunk rotating toward the target | arm lays back to about **134° maximum external rotation** [S]; elbow leads [S Fleisig] | tucks to the side | — | — |
| about 0.09 to 0.14 | Acceleration and **release** | back heel lifts | — | trunk turns past square to **about 21°** [S]; separation down to about 11° [S] | elbow extends; external rotation **about 56°** at release [S]; release in front of the head, about 2.0–2.1 m high for a 1.80 m quarterback [D] | — | eyes on the target | the index finger leaves last [S 49ers]; spiral |
| 0.14 to 0.45 | Follow-through | back foot swings forward and lands beside or ahead of the front foot [U] | — | chest over the front knee; chin past the front foot [S Active] | forearm turns over, **thumb down**; the hand finishes **at the opposite hip** [S USSC; 49ers] | — | — | in flight |

**Ball**

- A tight spiral with the nose a little up along the flight line, spinning at about 7–8 turns a second (400–500 rpm)
  [S NBC]. Release speed for a high-school quarterback is about 18–24 m/s [U].

**What it must NOT look like**

- A sidearm or shot-put push.
- Ball below the shoulder at the draw.
- All parts turning together (the hips must open before the shoulders).
- Arm only, with no step.
- A wrist flick that leaves the ball wobbling.
- The arm stopping at release.
- The front hand staying on the ball through the throw.
- The head falling off to the side.

**Camera.** Side profile on the throwing-arm side to show the layback.

- Azimuth 90° from the target line, lens 1.4–1.7 m, 5–7 m away.
- For the play preview, see 2.6.

### 2.5 The handoff (mesh)

**What it is.** The quarterback places the ball into a pocket the running back forms against his own body.

- **Running back's pocket:**
  - the arms against the body make the pocket; the near arm goes up, and the arms clamp down on the ball [S USA
    Football cheat sheet];
  - in the elbow pocket, the top thumb points down at the chest and the bottom pinky sits at the belly button [S USA
    Football exchange blog];
  - the top elbow faces the quarterback, the ball goes into the belly, and the back clamps it and moves it to the
    sideline arm [S Viqtory handoff].
- **Quarterback's hands** [S USA Football exchange blog]:
  - keeps both hands on the ball while he rides the back;
  - his free hand leaving the ball is the signal that the back gets it;
  - a "tug or take" exchange causes fumbles.
- **Details from snippets only** [U]:
  - the mesh happens at the back hip, with the ball at least 6 in past the back leg;
  - the top forearm is horizontal, with the elbow at shoulder height.

**Sources read**

- https://www.viqtorysports.com/how-to-coach-rbs-to-take-a-handoff/
- https://blogs.usafootball.com/blog/7858/the-quarterback-exchange
- https://media.specialolympics.org/resources/sports-essentials/developmental-sports/Developmental-Sports-USA-Football-CheatSheet-Running-Receiving.pdf
- https://www.dummies.com/article/home-auto-hobbies/sports-recreation/fantasy-sports/fantasy-football/the-quarterbacks-stance-drop-back-and-hand-off-186755/

**Timeline: under center, inside run** (times [D/U])

| t from snap (s) | Quarterback | Running back | Ball |
|---|---|---|---|
| 0.00–0.15 | snap (2.1) | first step toward the aiming point | into the quarterback's hands |
| 0.15–0.45 | opens or pivots toward the back, ball at the belly in two hands | 5–6 m/s; **forms the pocket** 2–3 steps before the mesh: inside arm up with the forearm across the chest and the thumb down; outside arm across the belly, palm up, pinky at the belly button [S] | at the quarterback's belly |
| 0.45–0.70 | extends both arms and **places** the ball into the pocket at the back's belly height | eyes on the hole, not the ball [U] | moving across in two hands |
| 0.70–0.80 | **far hand comes off first** (the give signal) [S]; near hand presses it in | clamps: the top arm comes down over the ball and the bottom hand closes over the low point [S] | in the back's pocket |
| 0.80–1.10 | carries out his fake with empty hands at his belly [U] | 2 steps: moves the ball, covered by both hands, to high and tight in the outside (sideline) arm [S Viqtory; 0.2] | sideline arm |

**What it must NOT look like**

- A toss or a lob.
- The back looking down at the ball.
- Both of the back's palms facing down.
- The quarterback letting go before the back's arms close.
- The ball passing through an arm.
- The back running more than 2 steps with the ball held in both hands in front of his belly.

### 2.6 The Overview play preview: one master timeline

Snap, quarterback drop, throw, catch, run. Version: under center, 5-step drop, curl or dig at 12 yd.

| t from snap (s) | Quarterback | Receiver | Ball | Line and defense |
|---|---|---|---|---|
| 0.00–0.15 | snap (2.1) | releases off the line | lifted to the quarterback | linemen fire out low |
| 0.15–1.55 | 5-step drop to about 7 yd (2.3) | accelerates to about 6.5 m/s on the stem | at the quarterback's chest | pass-blocking: linemen shuffle back, hands out |
| 1.55–1.85 | hitch up | at 12 yd, sinks his hips and breaks back toward the quarterback (3 short steps) | rising to the ear | covering defender 1–2 yd off, reacting about 0.2 s late |
| 1.85–2.30 | throws: front-foot contact at about 2.0, release at about 2.15 (2.4); PFF's Brees average of 2.51 s is a realistic upper bound [S] | turns his chest to the quarterback, hands up in a diamond at chest to face height | leaves the hand at about 2.0 m high | — |
| 2.15–3.10 | follows through, then watches | comes back 1–2 yd toward the ball | air distance about 18–20 m at about 20 m/s, so about **0.9–1.0 s** in the air on a low arc [D] | defender closes from behind |
| 3.10–3.15 | — | **catch**: hands give 10–20 cm (section 3) | stops in the hands | — |
| 3.15–3.45 | — | looks it into the tuck and turns upfield; ball high and tight in the sideline arm within **one step** [S PSU, Eagles "Look to Lock"] | tucked | defender wraps or misses (section 4) |
| 3.45–5.00 | jogs to follow the play | run after the catch (0.1) | carried | form tackle (4.4), or the clip ends on the run |

**Shotgun version:**

- the ball reaches the quarterback at about 0.4 s (2.2);
- the 3-step shotgun drop (equivalent to the 5-step) sets at about 1.2 s;
- release at about 1.6–1.9 s; everything after that shifts earlier by about 0.3 s.

**Camera for the preview.** Elevated, behind the quarterback.

- Azimuth 180° to the offense's direction, 6–9 m up, 10–15 m behind the line, FOV 45–55°.
- Hold the drop, then pan with the ball.
- The alternative is the broadcast high sideline (10–15 m up, 30–40 m away), which shows the route shape better but
  loses the quarterback's mechanics.

---

## 3 Catching and tucking

**Sources read**

- https://cdn4.sportngin.com/attachments/document/9485-2982924/Wide_Receiver_Stance___Catching_Tips.pdf (Eagles HS
  receiver handout)
- https://www.viqtorysports.com/how-to-coach-different-types-of-catches/
- https://blogs.usafootball.com/blog/7859/principles-of-catching-the-football
- https://mojo.sport/coachs-corner/how-to-make-a-diamond-catch
- https://bpb-us-e1.wpmucdn.com/sites.psu.edu/dist/8/12504/files/2015/06/FUNDOS-RBACK-2015.docx.pdf
- https://media.specialolympics.org/resources/sports-essentials/developmental-sports/Developmental-Sports-USA-Football-CheatSheet-Running-Receiving.pdf

**Hand shapes**

| Ball height | Hands | Source |
|---|---|---|
| Waist to face (the default) | **diamond**: thumbs and index fingers touching ("Claw the Ball"), other fingers spread; catch it in front of the facemask, about chest to face height; elbows slightly bent; fingertips, soft hands | [S Eagles; Viqtory; Mojo] |
| Below the waist | **pinkies together**, palms up ("Web the Ball"); bend the knees so the eyes get down to the ball | [S Eagles; PSU] |
| Over the shoulder (deep ball) | **basket**: pinkies together, palms up, fingers pointing downfield | [S Viqtory] |
| Contested (50/50) | jump and **high-point** it with both hands, then squeeze | [S Viqtory] |
| Diving | arms parallel and extended; catch, then roll | [S Viqtory] |

**Eyes**

- Watch the tip or the white stripe, with the nose pointed at the ball [S Eagles].
- Drops come from the eyes leaving the ball [S Eagles].
- Look the ball into the hands [S USA Football], then into the tuck [S PSU; S cheat sheet "See the ball through tuck"].
- The catch is not complete until the ball is tucked ("Look to Lock") [S Eagles].

**Catch timeline (t = 0 when the ball touches the hands) [D, built on the sources above]**

| t (s) | Hands / arms | Head | Ball |
|---|---|---|---|
| −0.30 to 0.00 | hands rise into shape late; arms reach out to meet the ball about 30–45 cm in front of the face, not against the body | locked on the ball | nose first; its front point goes into the diamond window |
| 0.00–0.07 | **give**: hands ride back 10–20 cm, like a shock absorber [S USA Football] | eyes still on the ball | slows to a stop; the spiral stops |
| 0.07–0.25 | elbows bend and pull the ball down and in to the chest with both hands | eyes follow it in | at the chest |
| 0.25–0.40 | the ball goes to high and tight in the sideline arm (0.2); the other hand stays over it for a stride if anyone is close | turns upfield | tucked within one step |

**Where the ball sits in the diamond [D]**

- The ball arrives point first, and the diamond window cradles that leading point (the end nearest the receiver's
  face).
- The other fingers spread over the top and sides of the leading half.
- The palms barely touch it: the fingertips do the catching [S Mojo].

**What it must NOT look like**

- A body catch, trapping the ball against the pads.
- A flat "clap" catch with the palms facing each other on a chest-high ball.
- Hands that don't move when the ball arrives.
- The ball stuck to one point of a flat hand.
- Arms staying extended while he runs.
- Eyes leaving early.
- The tuck happening after two steps or more.

---

## 4 Contact: tackles, misses and reactions

**Sources read for this section**

- https://cdn1.sportngin.com/attachments/document/7cc5-2995428/WYF_Hawks_Tackling_Handout.pdf (Hawks rugby-style
  tackling)
- https://usafootball.com/coaches-organizations/shoulder-tackling
- https://usafootball.com/health-safety/how-to-tackle
- https://www.nfl.com/news/five-drills-for-textbook-tackling-0ap2000000280824
- https://coachesinsider.com/football/identifying-and-correcting-risky-tackle-technique-in-american-football/
- https://us.humankinetics.com/blogs/excerpt/keeping-the-head-out-of-tackling
- https://passport.world.rugby/coaching/key-factor-analysis/tackling-and-contact/tackle-from-behind
- https://passport.world.rugby/coaching/key-factor-analysis/tackling-and-contact/shoulder-tackle-side-on
- https://www.aafs.org/sites/default/files/media/documents/AAFS-2004-C11.pdf
- https://www.americanfootballinternational.com/the-art-of-the-stiff-arm/

### 4.1 Being stiff-armed: the rules behind the 1.4 table

No coaching source describes a stiff-armed defender's body phase by phase. This section is **[D]**: basic mechanics,
checked against the fall study [S AAFS] and the two Derrick Henry plays [S SI, CBS].

1. **The hand pushes above his centre of mass.** The chest and shoulder pads are well above his hips. The push
   therefore both slows his upper body and turns it backward; it does not move the whole body as one piece.
2. **His legs and hips keep their momentum.** He was running at the runner. His feet are on the ground, and his hips
   keep going the way he was running. The result is an arch: shoulders back, hips forward. He does not pivot like a
   plank about his heels.
3. **The head is the last link.** On a chest or shoulder push, the trunk moves first and the head lags 0.05–0.10 s
   before whipping. On a push to the top of the helmet, the head and neck go first, and that drives him **down** (the
   Myres play) rather than back.
4. **He tries to stay up.** A person pushed backward steps backward. Two or three quick, short steps are the
   difference between a person and a mannequin.
5. **He falls only when the steps can't catch up.** His knees fold, his pelvis drops, and his arms reach back. Hands
   and seat land within 0.05 s of each other [S AAFS], with the trunk at about 45–60° behind vertical. Only then does
   he roll onto his back.
6. **Nothing lifts him** unless the runner's arm is actually driving upward, which the coaches discourage: they teach
   pushing away and down [S Viqtory]. Norman's short airborne twist (1.4 variant B) is the exception.

**Key curves for the default reaction** [D]. t is time from contact. Pelvis height is for a 1.80 m player; trunk
angle is measured from vertical, positive leaning back.

| t from contact (s) | Pelvis height (m) | Trunk angle | Head relative to trunk | Feet |
|---|---|---|---|---|
| 0.00 | 0.95 (crouched to tackle) | −30° (leaning in) | neutral | planted |
| 0.08 | 0.97 | +5° | chin forward 10–15° (lag) | planted, then the first step back |
| 0.20 | 0.85 | +25° | whips back 15–20° | step 2 |
| 0.35 | 0.65 | +40° | chin tucking | step 3, or the feet slide out |
| 0.50–0.65 | 0.12–0.18 (seat on the turf) | +55° | tucked | legs out in front, knees bent |
| 0.80 | 0.12 | +80° (shoulder blades down) | tucked, head off the turf | legs rising from the rock |
| 1.10+ | 0.12 | +60–80° | turns toward the runner | knees bent |

**Turning that into the rig [D]**

- Keep the root's pitch at about 0 while the feet are stepping. Produce the backward lean with the spine and hip
  joints, and lower the pelvis by bending the knees.
- Tilt the whole body only after the seat is on the turf, and then pivot it about the seat, never about the feet.
- Never raise the root off the turf in the default version.

### 4.2 Missing a tackle on a juke or spin: overrun, reach, fall

**What the coaching sources say goes wrong**

- **Feet stop at contact.** With the hips closed and the feet stopped, the tackler falls to the side [S Coaches
  Insider].
- **Leaving the feet and bending too far.** Bending 60–90° at the waist and leaving the feet are the risky faults
  [S Coaches Insider].
- **Lunging in the open field** misses; the advice is patience and stepping with the foot on the carrier's side [S HK].
- **Tracking:** track the near hip [S Hawks].
- **Overrunning and settling too early** [U, snippet].

**Three ways to miss, each 0.6–1.2 s long [D]**

| Type | Cause | Body sequence | Ends |
|---|---|---|---|
| **Overrun** | angle too steep or too fast; the runner cuts back behind him | 0–0.2 s: keeps going, about 0.2 s reaction lag [U]; 0.2–0.5 s: plants the outside foot hard, trunk twisting back, hips still going the old way; 0.5–0.9 s: 2–3 braking steps, turns about 150–180° to chase | on his feet, 2–4 m past the cut point, facing the wrong way, then chasing |
| **Reach (arm tackle)** | the runner is past the reach of his body | the near arm stretches to full reach and the far shoulder swings forward with it; fingertips brush the jersey; the reach twists his trunk and pulls his weight over the front foot | a stagger, or a forward fall |
| **Fall (lunge or slip)** | he dived at where the runner was, or his plant foot slipped out | **forward:** knees, then hands and forearms, then chest, head turned aside, a slide of 0.3–1 m [D: a 2–3 m/s slide on grass]; **sideways:** the plant foot slides out, then hand and hip land together, then a roll onto the shoulder | down 0.3–0.6 s, then up to a knee |

**Ankle breaker (juke).** His feet cross, or his outside foot slips, and he sits down onto a hip. The hand on that side
lands with the hip. This is the crowd-pleaser; use it for the juke reel.

**Rules for every miss**

- The missed defender reacts **after** the move, never with it: allow 0.15–0.25 s [U].
- Arms reach toward where the runner **was**, not where he is.
- A falling body leads with whatever is lowest and nearest the ground: knees and hands, not the face.
- He slides a little and settles; he does not stop dead.
- He gets up after a beat (0.4–1.0 s), pushing up with his hands.

### 4.3 Being hurdled

See the defender table in 1.3. In short:

- he went low with his head down;
- he leaves his feet into a forward dive;
- his hands touch the turf (which also matters for the NFHS definition);
- his arms close on air;
- he lands knees, then hands and forearms, then chest, and slides 0.5–1 m;
- he looks back over his shoulder.

If the runner's trail foot clips his back, the defender's chest is pushed into the turf. The runner stumbles one step
and recovers [D].

### 4.4 Form tackle (wrap, drive, roll)

**What it is.** The tackle KANGS should teach: a shoulder tackle with the head out of the contact.

- **Hawks** [S Hawks]:
  - track the near hip, eyes on it, shoulders square;
  - near foot up to the carrier;
  - shoulder to the thighs with the head to the side, never across in front;
  - wrap and squeeze the thighs into the chest;
  - "Drive for 5" short power steps;
  - the roll tackle finishes rolled to the ground; the strike zone is knees to armpits.
- **USA Football** [S]:
  - the five fights: Track, Prepare, Connect, Accelerate, Finish;
  - the form tackle dips, then rises up and through;
  - Thigh & Drive, and Thigh & Roll, which clamps and grips through the spin to the ground.
- **NFL drills** [S NFL]: breakdown with a flat back at about 45°; buzz the feet; hit; shoot from the hips; rip with
  "double uppercuts".
- **Finish** [S Coaches Insider]: on top, knees off the ground, about five chop steps.
- **Rugby side-on tackle** [S World Rugby]: shoulder to the thighs; squeeze; drive; roll to finish on top; release
  and get up.

**Tackler (t = 0 at contact)**

| t (s) | Phase | Feet | Hips / trunk | Shoulders / arms | Head / eyes |
|---|---|---|---|---|---|
| −1.0 to −0.40 | **Track** | accelerating under control on an inside-out angle | — | arms pumping | eyes on the near hip [S Hawks] |
| −0.40 to −0.12 | **Prepare / breakdown** | short buzzing steps, base a little wider than the shoulders | knees bent, hips down, back flat at about 45° [S NFL] | arms bent, hands low, cocked for the uppercut | up; eyes on the hip |
| −0.12 to 0.00 | **Connect** | near foot steps up to the carrier's near foot [S Hawks; HK] | **dip, then rise** [S USA Football]: hips drive up and forward | near shoulder into the thigh or hip (zone knees to armpits) [S] | **to the side of the carrier**, never in front of him; neck neutral, eyes up |
| 0.00–0.10 | **Wrap** | — | hips shooting forward [S NFL] | arms rip up and around the thighs ("double uppercuts") and **squeeze** to the chest [S] | cheek tight to the carrier's hip or side |
| 0.10–0.60 | **Accelerate / drive** | **3–5 short chop steps** [S Hawks "Drive for 5"; Coaches Insider] | stays low, driving | arms locked | up |
| 0.60–1.00 | **Finish** | **drive** version: the carrier goes down backward; **roll** version: he turns his hips and rolls the carrier, clamping through the spin [S USA Football] | lands **on top** | arms keep the wrap until both are down | turned to the side |
| 1.00–1.50 | Release | knees off the ground [S Coaches Insider] | pushes up | lets go | — |

**Carrier being form-tackled [D]**

| t (s) | Drive version | Roll version |
|---|---|---|
| 0.00–0.10 | legs stopped at the thighs; his trunk keeps going and folds forward 20–40° over the tackler's back; **second hand comes over the ball** [S AFI] | the same |
| 0.10–0.40 | the drive lifts and pushes his legs back, so he tips **backward**; his feet leave the turf 5–15 cm at most | he is turned 90–180° about his long axis toward the tackler's rolling side |
| 0.40–0.65 | lands on his seat and back with the tackler on top; both arms still around the ball; the free hand does not post; chin tucked | lands on his side and shoulder; the tackler lands on top of him |
| 0.65–1.20 | slides 0.2–0.6 m; a small bounce of 2–5 cm; arms settle with 0.1–0.2 s of lag | the same |
| 1.20+ | lies for a beat, then gets up holding the ball | the same |

**What it must NOT look like**

- The tackler's head in front of the carrier or down (spearing).
- The tackler leaving his feet in a form tackle.
- Arms not wrapping (a shoulder bump).
- Feet stopping at contact.
- Both players falling as one rigid block.
- The carrier's ball arm flung out to break the fall.
- The tackler landing on his knees with his weight under him.
- Both players lying motionless the instant they land.

**Camera.** Side or front three-quarter at 1.0–1.5 m, 6–8 m away, so the wrap and the drive steps are visible.

### 4.5 Diving tackle (from behind or out of reach)

**What it is.** A last-ditch tackle: the tackler leaves his feet to reach the carrier's legs.

- **Rugby tackle from behind** [S World Rugby]: chase until within diving distance; head to one side; wrap the hips or
  legs; slide down; finish on top.
- Coaches Insider lists leaving the feet as a risky fault [S]. Keep the dive for chase-downs and shoestring tackles,
  not for the default tackle.

| t from contact (s) | Tackler | Carrier |
|---|---|---|
| −1.0 to −0.30 | chasing 1–1.5 m behind and slightly inside, closing | running; may feel him and lean away |
| −0.30 to −0.12 | last step: plants and drops low | — |
| −0.12 to 0.00 | **launch**: body nearly horizontal, 0.3–0.6 m off the turf; arms fully extended forward; head up and turned to one side [S World Rugby] | — |
| 0.00–0.15 | arms wrap the thighs, knees or shins, or a hand clips the trailing foot (shoestring); chest hits the turf | his trailing leg is caught, so his next step can't come through |
| 0.15–0.45 | arms slide down to the ankles and clamp [S World Rugby]; he slides 0.5–1.5 m on his chest and forearms | **trips forward**: 1–2 stumbling steps; the free hand reaches for the turf; the **second hand covers the ball** [S AFI] |
| 0.45–0.80 | holds on | lands free hand first, then chest and shoulder on the ball side, rolling onto that side; ends 1–2 m past the contact point |
| 0.80+ | crawls up onto him and finishes on top [S World Rugby] | still, ball covered |

**What it must NOT look like**

- A Superman dive from 3 m or more away.
- The tackler's head leading.
- Landing face first.
- The carrier stopping as if he hit a wall.
- The carrier falling backward from a tackle behind him: he falls forward.
- The ball arm thrown out to break the fall.

### 4.6 How bodies hit the ground (applies to all contact)

- **Order:**
  - forward falls: knees, then hands and forearms, then chest;
  - backward falls: hands and seat together within 0.05 s [S AAFS], then the back;
  - sideways falls: hand and hip, then the shoulder.
  - The head is never first.
- **Slides on grass [D]:** with a friction coefficient of about 0.5–0.7, a body hitting the ground at 2–3 m/s slides
  0.3–0.9 m. At 5 m/s, a dive, it slides 1.8–2.5 m.
- **Settling:** a small rebound of 2–5 cm. Limbs settle with a 0.1–0.2 s lag; the arms keep moving after the trunk
  stops.
- **The ball carrier going down:** two hands on the ball before he lands [S AFI]. He lands on the shoulder or hip of
  the ball side, with the ball tucked against the body, never pinned under a straight arm [U].
- **The tackler** finishes on top with his knees off the ground [S Coaches Insider; World Rugby].

---

## 5 Kicking game

**Sources read for this section**

- https://blogs.usafootball.com/blog/5400/how-to-guide-for-punters-and-special-teams-coaches
- https://en.wikipedia.org/wiki/Punt_(gridiron_football)
- https://en.wikipedia.org/wiki/Long_snapper
- https://en.wikipedia.org/wiki/Kickoff_(gridiron_football)
- https://en.wikipedia.org/wiki/Holder_(gridiron_football)
- https://www.northwestern.edu/magazine/fall2015/campuslife/how-to-kick-a-field-goal.html
- https://www.49ers.com/news/tips-for-kicking-with-joe-nedney-2442693
- https://www.harvardmagazine.com/print/37513?page=all
- https://www.topendsports.com/sport/gridiron/technique.htm
- https://www.glazierclinics.com/football-coach-resources/kickoff-specialist-approach-fundamentals
- https://www.yahoo.com/news/snap-hold-kick-chiefs-specialists-170038764.html
- https://cronkitenews.azpbs.org/2023/02/08/super-bowl-kansas-city-chiefs-field-goal-complicated/

### 5.1 Punt

**What it is.** The punter stands about 15 yd behind the line [S Wikipedia], catches a long snap, takes a two- or
three-step approach, drops the ball and kicks it before it hits the ground. The sourced numbers:

- **Snap:** 13–15 yd in 0.65–0.75 s [S Long snapper].
- **Catch to kick:** about 1.3 s in college and the pros, 1.4–1.5 s in high school [S USA Football].
- **Approach:** two steps is quickest, three is most common, and the ball is at drop level by step 2 [S USA Football].
- **Grip:** three-quarters underneath, nose down 5–10°, elbows slightly bent [S USA Football].
- **Contact:** the foot is held in line with the shin (180°), toe down, leg up; the punter counts two before looking
  up [S USA Football].

**Timeline: high school, right-footed, three-step approach** (t = 0 at the snap)

| t (s) | Phase | Feet | Hips / trunk | Arms / hands | Head / eyes | Ball |
|---|---|---|---|---|---|---|
| before | Stance | feet about shoulder width, kicking foot slightly forward [U] | slight knee bend | arms out toward the snapper, hands open at waist-to-chest height as a target [U] | on the snapper | — |
| 0.00–0.70 | Snap in flight | — | — | — | on the ball | spiral at about 19–21 m/s [D] |
| 0.70–1.00 | Catch and set | small adjustment step if needed | — | catches with the hands and gives; turns the ball laces up into the **three-quarters-underneath grip**: the right hand under the back of the ball on its right side, the left hand on its front left [S grip; U hand sides]; **nose down 5–10°** [S] | on the ball | at waist height, arms nearly extended |
| 1.00–1.15 | Step 1 | left jab step, short (about 0.3 m) [U] | starting forward | ball held out in front | on the ball | — |
| 1.15–1.45 | Step 2 | right step, medium; **ball at drop level** [S] | — | arms extended, ball over the kicking leg's line | — | waist height, out in front of the right hip |
| 1.45–1.70 | Step 3, plant | left foot plants, long; the right leg starts its swing | upright, slight lean back at contact [U] | the left (guide) hand comes off first [U] | — | — |
| 1.65–1.95 | **Drop** | — | — | the right hand releases the ball, flat and **nose down**, from about waist height; no toss, no spin [U] | **on the ball** | falls about 0.35 m in about 0.27 s [D] |
| 1.95–2.10 | **Contact** (1.3–1.4 s after the catch) | the kicking foot is pointed and locked, **in line with the shin** [S]; the ball meets the top of the foot (shoelaces) at about knee height [U] | the hips drive through | the arms go out for balance: left arm forward and up, right arm back [U] | **head down** [S: count two] | struck |
| 2.10–2.50 | Follow-through | the leg swings on up to about head height, straight, toe pointed; the plant foot rises onto its toes or hops forward [U] | — | — | still down for a count | spiralling up; hang time about 4 s for 40 yd [U] |

**What it must NOT look like**

- Dropping the ball from shoulder height or tossing it up.
- The ball spinning in the drop.
- A toe poke with the foot flexed up.
- Catching and kicking in one motion with no steps.
- The leg stopping at contact.
- The head popping up before contact.

**Camera**

- Side profile at hip height: azimuth 90°, lens 0.8–1.0 m, 6–8 m away. This shows the leg line.
- Or from behind the punter, to watch the ball climb.

### 5.2 Kickoff

**What it is**

- A place kick from a tee. In high school it is taken from the 40-yard line; the NFL and NCAA use the 35 [S Wikipedia
  kickoff].
- **Approaches:**
  - Nedney: about 7 steps from about 10 yd back [S 49ers];
  - Harvard's Mothander: 9 steps from 9 yd back and 5 yd to the side [S Harvard Magazine].
- **Steps** [S Glazier]: land under the body, with no reaching or stuttering; eyes on the sweet spot at the back of the
  ball.
- **Contact** [S Top End Sports]: plant foot alongside the ball; sole parallel to the field at contact; strike the
  bottom third of the ball. Nedney says one third of the way up [S 49ers].

**Timeline: right-footed, soccer style, 9-step approach from 9 yd back and 5 yd left** (t = 0 at the kicker's first
step) [D/U for the times]

| t (s) | Phase | Feet | Hips / trunk | Arms | Head / eyes | Ball |
|---|---|---|---|---|---|---|
| before | Set | stands with his weight on one foot; a raised arm signals the coverage team [U] | — | one arm up | on the ball | on the tee |
| 0.00–1.20 | Approach, steps 1–5 | accelerating; steps under the body [S] | upright, then leaning a little forward | arms swinging like a runner | **on the sweet spot** [S] | — |
| 1.20–1.90 | Steps 6–8 | curving in toward the ball; the last stride slightly longer, a bound into the plant [U] | starting to lean away from the ball side [U] | the left arm swings out | — | — |
| 1.90–2.05 | **Plant** | left foot lands **alongside the ball** [S], about 15–25 cm to the side and level with it [U] | hips open, then rotating | left arm out to the side for balance | down on the ball | — |
| 2.05–2.12 | **Contact** | the right instep strikes the **bottom third** of the ball [S], sole parallel to the field [S] | hips square through the ball | — | down | it leaves the tee **end over end** [U] |
| 2.12–2.60 | Follow-through | the leg swings high through the target line; he lands on the kicking foot and runs on | — | — | lifts to the ball | hang time about 3.5–4 s [U] |
| 2.60+ | Cover | 3–4 steps downfield, then holds back as the safety | — | — | — | — |

The coverage team, lined up level with the ball, starts its run timed to cross the 40 just after the ball is kicked;
crossing before the kick is offside [U as wording, standard rule].

**What it must NOT look like**

- Stutter steps or a reach in the approach (Glazier).
- A toe kick.
- The plant foot far behind the ball.
- The ball spiralling off the tee.
- The leg stopping at contact.

**Camera**

- Low, behind the kicker: lens 0.5–1.0 m, 3–5 m behind. The ball flies away toward the returners.
- Or a wide side shot for the coverage line.

### 5.3 Field goal (snap, hold, kick)

**What it is**

- **Distances:**
  - snap 7–8 yd [S Long snapper];
  - the holder kneels about 7 yd back [S Wikipedia holder]; Nedney puts him at 8 yd [S 49ers];
  - Harvard's kicker uses a 7-yd snap [S Harvard].
- **Operation time:** 1.25–1.3 s from snap to kick [S Yahoo/Chiefs; Harvard; Nedney]. The snap arrives in under half a
  second [S Yahoo].
- **Holder:**
  - feels for the laces and spins them away from the kicker's foot [S Yahoo; Cronkite], so they face the goalposts
    [S Wikipedia];
  - keeps the ball balanced with one or two fingers on top [S Wikipedia];
  - high school may use a kicking block [S Wikipedia].
- **Kicker's set-up:**
  - 3 steps back and 3 to the side [S Nedney], or 2 back and 3 over [S Northwestern];
  - starts on the snap's first movement [S Nedney];
  - Harvard's kicker takes 4 steps in 1.25–1.30 s [S Harvard].
- **Kicker's swing and contact:**
  - a pendulum swing with the toe down [S Northwestern];
  - strike one third of the way up with the instep [S Nedney; Harvard];
  - head down, hips square [S Nedney].
- **Ball tilt:** Northwestern describes it as almost upright, about 2° [S].

**Timeline: right-footed soccer-style kicker** (t = 0 at the snap)

| t (s) | Snapper | Holder | Kicker | Ball |
|---|---|---|---|---|
| before | long-snap stance, ball out in front | kneels about 7 yd back on the side of the spot **away from the kicker's approach** (for a right-footer, to the kicker's right) [D from geometry]; hands out as a target, the spot marked with a finger [U] | set 2–3 steps back and 2–3 to the left of the spot [S]; weight on the back foot; eyes on the spot | — |
| 0.00–0.45 | snaps, a tight spiral | eyes on the ball; catches it with both hands at about chest height [U] | **starts on the snap's first movement**: jab step [S Nedney] | in flight, under 0.5 s [S] |
| 0.45–0.75 | blocks | brings it straight down to the spot, point down, with one finger on top; **spins the laces toward the uprights** [S] | step 2, then step 3 (timings [D]) | on the spot, almost upright [S Northwestern] |
| 0.75–1.15 | — | holds still, the finger steady; his other hand clears away | the plant (left) foot lands beside the ball [S Top End], about 15–25 cm to the side and level or slightly behind [U] | — |
| 1.25–1.30 | — | — | **contact**: instep, one third of the way up [S]; foot locked, toe down [S Northwestern]; **head down, hips square** [S Nedney] | leaves end over end [U] |
| 1.30–1.80 | — | turns his head to watch | the leg follows through toward the target, up to about waist or chest height; he hops onto the kicking foot [U]; his head stays down a beat | rising toward the crossbar |

**What it must NOT look like**

- Laces facing the kicker.
- The holder's hand still on the ball at contact, or the ball wobbling or falling.
- The kicker starting after the ball is down (too late) or before the snap.
- A toe poke.
- The head coming up early.
- The holder kneeling on the kicker's plant side.

**Camera**

- Behind the kicker and holder, 2–3 m up, 6–10 m back, on a long lens so the uprights are in frame.
- Or low from the side (azimuth 90°) for the swing.

---

## Appendix A: what the current reel code does (read only; nothing changed)

These notes explain the three complaints in code terms. Line numbers are from the files as they stand on 2026-12-30.

1. **The ball "levitating in front of the hand".**
   - `src/sports/stage/reelScene.js` lines 147–162 put the ball's **centre at the right hand**: the `rHand` world
     position plus 0.4 × the ball's radius upward.
   - Its long axis then points along the player's facing, tilted up by 0.25 in the direction vector (about 14°):
     `ball.fly([sin h, 0.25, cos h], 0)`. The forearm's direction is not used.
   - The ball is 0.29 m long: radius 0.09, stretched 1.62× (`src/sports/football/stage/field.js` lines 236–240). The
     forearm bone is 0.30 m and the hand sphere sits at 0.32 m from the elbow (`src/sports/stage/poses.js` line 7;
     `src/sports/stage/athlete.js` line 74). So about **15 cm of ball sticks out ahead of the hand** with nothing
     around it.
   - **Fix that follows from 0.2 [D]:**
     - centre = elbow + 0.45 × (hand − elbow), moved about 0.10 m toward the body's midline;
     - long axis = the direction from elbow to hand;
     - laces facing out, away from the ribs.
   - With those numbers the tail sits in the elbow crease and the nose is under the fingers.
   - The code comment at reelScene.js line 148 says plays hold the ball the same way (`./cast.js`). I did not check
     cast.js.
2. **Only the right hand can hold the ball.** `src/sports/stage/track.js` line 10 documents `{ held: id }` as the
   right hand, and the reel reads only `rHand`. A carrier on the left sideline cannot carry in his sideline arm, and
   no move can switch arms (0.2).
3. **The goofy run, part 1: the legs run on a different clock from the body.**
   - The pose is evaluated with the wall-clock `t`: `rig.setPose(who.pose(u, t))` at reelScene.js line 142, with
     `t = clock` at line 215. The legs come from `sprint(t) = carry(t * 13)` (tricks.js line 19).
   - The position comes from the warped `u` (`warp` in `src/sports/stage/reel.js` line 193).
   - Inside the slow-motion ramp around each beat, the body slows down but the legs keep their full cadence, so the
     feet skate.
4. **The goofy run, part 2: sprint cadence on a jogging body.**
   - Phase rate 13 rad/s works out to 2.07 cycles, or **4.1 steps a second**: a correct sprint cadence (0.1).
   - But the hero covers only about 12–13 m in a 3.1 s trick: juke −5.5 → 6.8 m; stiff arm −5 → 8 m. That averages
     about **4 m/s**, so each step is only about 1 m long, while `run()` swings the legs and arms through sprint-sized
     arcs.
   - The cure is to match speed to cadence. Either move him at 7–8 m/s (about 22–25 m over 3 s), or drop the cadence
     to about 3 steps a second and reduce `effort`.
   - In `run()` (poses.js lines 115–127) I found no vertical bob term. Check whether `stride()` or the rig adds one.
   - `carry()` sets the ball arm to swing 0.35, out 0.22, elbow 1.95 (about 112° of bend), which fits 0.2. Its
     `out: 0.22` (about 13° away from the side) may hold the upper arm off the ribs; 0.2 wants it pinned.
5. **The stiff-armed defender's "180° tilt".**
   - `src/sports/football/stage/tricks.js` lines 270–290: `d1`'s place keys go from upright at u 0.60 to
     `pitch: -1.3` (about 74° back) with `rise: 0.25` at u 0.76 (about 0.5 s).
   - His pose is the static `shoved` (lean −0.45, about 26° more) from u 0.5 to the end.
   - That makes about 100° of backward tip, done as a rigid rotation of the root, with the body lifted 0.25 m off the
     turf and then frozen. The root sits at turf level (`position.y = rise`, reelScene.js line 140), so the rotation
     pivots at the feet.
   - Sections 1.4 and 4.1 replace this: pitch stays about 0 while he steps; the lean comes from the spine and hips;
     the pelvis drops by bending the knees; the body rolls back only after the seat is down.
6. **Every missed tackler falls the same way.**
   - `tackler()` (tricks.js lines 22 and 34–60) ends in `DOWN = { rise: 0.2, pitch: 1.4 }`: an 80° rigid forward tip,
     raised 0.2 m, reached about 0.2 of the trick after the beat and then held, with the static `lunge` pose.
   - Section 4.2 gives three different misses (overrun, reach, fall); the forward fall goes knees, hands, chest.

---

## Appendix B: sources

### Read, by topic

Inline tags such as [S AFI] refer to these entries.

- **Ball security and carrying:**
  - AFCA (Juwan Lewis): https://www.afca.com/?p=15079
  - Viqtory ball security: https://www.viqtorysports.com/ball-security/ and https://www.viqtorysports.com/?p=422
  - youthfootballonline: https://youthfootballonline.com/progression-for-carrying-the-football/
  - USA Football / Special Olympics running and receiving cheat sheet:
    https://media.specialolympics.org/resources/sports-essentials/developmental-sports/Developmental-Sports-USA-Football-CheatSheet-Running-Receiving.pdf
  - Penn State running-back fundamentals:
    https://bpb-us-e1.wpmucdn.com/sites.psu.edu/dist/8/12504/files/2015/06/FUNDOS-RBACK-2015.docx.pdf
  - Eagles HS receiver handout:
    https://cdn4.sportngin.com/attachments/document/9485-2982924/Wide_Receiver_Stance___Catching_Tips.pdf
  - Ball dimensions (NFL rule, via the Sun-Times):
    https://chicago.suntimes.com/2015/1/22/18458921/in-light-of-deflate-gate-a-look-at-the-nfl-rules-regarding-footballs
- **Running biomechanics:**
  - Brown, Simperingham and Morin (ISBS 2016): https://ojs.ub.uni-konstanz.de/cpa/article/view/6865/6162
  - Sprint step rate and contact time: https://pmc.ncbi.nlm.nih.gov/articles/PMC7595692
- **Moves:** juke (Wikipedia); Horton (Human Kinetics); Garage Strength; Davis (Gridiron Strategies); Waldman; World
  Rugby swerve; Gridiron Strategies footwork; Coaches Insider hit-and-spin (summary only); Wikipedia stiff-arm fend;
  AFI; Viqtory stiff arm; Active.com; SI and CBS on Henry–Norman; SI on Henry–Myres; ESPN on the Norman play (no
  mechanics); WIAA on hurdling; USA Football hurdle blog; Wikipedia hurdling; CBS on Barkley; NBC New York on
  Beckham; NFL.com on Beckham (no mechanics); Viqtory catch types; USA Football catching principles; Mojo; PhillyVoice
  toe drag; MHSAA rules; ESPN Hail Mary; Wikipedia Hail Mary. URLs are listed in each section.
- **Quarterback, snap, handoff:** section 2 lists the URLs: Wikipedia shotgun and drop-back pass; USA Football
  shotgun, grip and exchange blogs; Gridiron Strategies center exchange; Triple Option Football; Dummies; Viqtory
  drops and handoff; PFF; Glazier; 49ers (Alex Smith); US Sports Camps; Active.com; Fleisig (SDSU); IJSPT; PMC3445080.
- **Contact and falls:** section 4 lists the URLs.
- **Rules:**
  - NFHS 2026 rule changes (via NJSIAA):
    https://www.njsiaa.org/sites/default/files/documents/2026-07/nfhs-football-rules-changes-2026.pdf
  - WIAA on hurdling; MHSAA rules comparison; USA Football hurdle blog.
- **Games:**
  - Madden 26 deep dive:
    https://www.ea.com/games/madden-nfl/madden-nfl-26/news/madden-26-gridiron-notes-gameplay-deep-dive
  - College Football 26 deep dive:
    https://www.ea.com/games/ea-sports-college-football/college-football-26/news/college-football-26-campus-huddle-gameplay-deep-dive
- **Kicking:** section 5 lists the URLs.

### Unverified (seen only in search snippets, secondhand, or my own estimate)

- **NFHS ball size.** The high-school ball is assumed to match the NFL dimensions. The NFHS specification PDF would not
  render.
- **Body proportions.** The Drillis and Contini ratios used for the ball heights.
- **Fall timing.** About 700 ms to touchdown and about 300 ms to an active response (Hsiao and Robinovitch, cited
  secondhand).
- **Judo backward breakfall** details.
- **Snippet-only items:**
  - the elbow-crease placement of the ball's back tip;
  - the quarterback's ball height during the drop;
  - the handoff mesh at the back hip and 6 in past the back leg;
  - the running back's top forearm horizontal at shoulder height;
  - "overrunning" and "coming to balance too early" (xandolabs);
  - Madden's stiff-arm target ("chest or shoulder") and dead leg, College Football 25's Hesi control, and Madden's
    hurdle fumble risk.
- **Footwork not spelled out in any source I read:** the spin's foot sequence, the 5-step foot pattern, and the punt's
  three-step foot sides.
- **Unsourced numbers:**
  - every reaction time of 0.15–0.25 s;
  - all joint angles marked [U];
  - high-school speeds, leap heights, throw speeds and hang times.
- **Every [D] timing:** worked out from the step-rate equation, ballistics, friction or geometry, not measured from
  footage. Tune by eye against real video.

### Could not be read (not used)

- **Fetch failures:**
  - stack.com (DNS failure);
  - Human Kinetics drop and throwing excerpts (they redirect to the store);
  - the Madden 25 controls pages and the College Football 25 deep dive (404);
  - Dick's Pro Tips, Wilson, TeamSnap, Destructoid, Operation Sports, Prima, xandolabs, AOL, PressReader, Glazier's
    kickoff video, thekickingcoach.
- **Blocked:** PubMed (cookie wall).

---

## Final summary

The ball sits along the forearm, not at the hand: back point in the elbow crease, front third under the index and
middle fingers, pressed to the ribs, wrist above the elbow. Its centre belongs at mid-forearm, 15–18 cm behind where
the code puts it now.

The run looks goofy for three reasons:
- the ball arm should stay locked while only the free arm swings;
- the legs cycle at sprint cadence while the body moves at jogging speed;
- the legs ignore the slow-motion ramp.

Aim for about 4 steps a second at 7–8 m/s.

A stiff-armed defender is pushed, not rotated. His shoulders go first, his head whips after, and his hips keep
travelling. He takes two or three catch-steps as his knees fold. His hands and seat land within 0.05 s of each other,
about 0.5–0.65 s after contact, and only then does he roll back, about two yards from the contact point.

High-school rules make hurdling a standing defender a 15-yard foul; show him already off his feet.

Every move has phase and defender tables, a must-not list and a camera. [D] means derived, [U] unverified.
