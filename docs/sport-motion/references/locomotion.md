# Running, ball carrying, falls, contact reactions and ground contact: a reference for the KANGS stage athletes

Written for the rig in `src/sports/stage/poses.js` and `athlete.js` (thigh and shin 0.44 m, upper arm and forearm 0.30 m, foot 0.08 m, about 1.8 m tall).

**How to read the marks**
- **[V]** means verified: the number comes from a source I read. The key in brackets, such as [BIS19], is listed in section 7 with its URL.
- **[D]** means derived: I calculated it from verified numbers, and the arithmetic is shown.
- **[U]** means unverified: an animation heuristic or a tuning value, with no source read.

Angles are given in degrees and then in rig radians (deg × 0.01745). No quotation is longer than 15 words.

---

## 0. Reading the numbers against this rig

### 0.1 Rig conventions

I read these from the code without changing anything.

- **All channels are "forward positive"** (poses.js header).
- **`hip`** is the thigh's angle from the upright pelvis. `legReach` uses `cos(hip)`, and the pelvis never pitches. So `hip` is the thigh's angle from vertical whenever the root is upright.
- **`knee`** is flexion, with 0 meaning straight.
- **Shin angle.** The shin's angle from vertical equals `hip − knee`. A positive value means the foot is ahead of the knee.
- **`lean`** is the spine's pitch over the pelvis. **`head`** is the neck's pitch relative to the spine.
- **The ankle is not a channel.** `athlete.js` sets it to `clamp(hip − knee, −0.5, 0.6)` so the sole stays level. As a result the rig cannot point the toe at push-off.
- **Body height = `max(legReach(lLeg), legReach(rLeg)) + rise`** (`athlete.js` line 156). Only the feet are ever grounded.
- **Reels.** `reelScene.js` sets `root.position.y = rise` and tips the whole root with `pitch` and `roll` about its origin, which sits at the feet.

### 0.2 Converting the literature's angles into rig values

| What the source reports | What to set in the rig |
|---|---|
| Knee included angle K (180° = straight) [BIS19, KIV01] | `knee = 180° − K` |
| Thigh angle from vertical [CLA20, KIV01] | `hip` directly |
| Trunk–thigh hip angle H (180° = straight) [BIS19] | `hip ≈ (180° − H) − trunk lean` [D: the thigh's angle from vertical = trunk-relative flexion − lean] |
| Trunk angle T, measured from horizontal [BIS19, NAG14, WAL21] | `lean ≈ 90° − T` |
| Clinical hip flexion, thigh relative to pelvis [FUK17, FEL10] | `hip` approximately. The pelvis tilts forward 22–24° at peak while running, with a tilt range of 8–9° [KOV25]. So the rig's upright-pelvis thigh sits up to about 0.1–0.17 rad further back than the clinical curve [U]. |
| Stride (two steps), or cadence in strides/min | step = stride ÷ 2; steps/min = 2 × strides/min |

**Leg geometry for IK [D, law of cosines].** With thigh = shin = 0.44 m, the hip-to-ankle distance is `d = 0.88·cos(knee/2)`, and the inverse is `knee = 2·acos(d/0.88)`.

| Knee flexion | Hip-to-ankle distance d |
|---|---|
| 15° | 0.872 m |
| 35° | 0.839 m |
| 43° | 0.819 m |
| 90° | 0.622 m |

### 0.3 What the current run cycle does

I measured this by running `run()` and the `legReach` grounding rule in node at 16 phases.

| Measure | `run(p, 0.3)` (jog) | `run(p, 1)` (sprint) | Target |
|---|---|---|---|
| Body height range | 0.820–0.954 m: **13.3 cm bob** | 0.663–0.954 m: **29.1 cm bob** | 7.2–7.8 cm at 3.5–4.9 m/s [TSA04]. Smaller when sprinting, about 3–6 cm [D/U, see 1.1]. |
| When the body is lowest | At the widest leg split | Same | **Lowest at mid-stance, highest in flight** [TSA04, ANI24]. The current phase is **inverted**. |
| Knee of both legs at the widest split | 0.22 (13°) | 0.22 (13°) | Touchdown knee: 0.58–0.61 sprint [BIS19], 0.25–0.28 jog [FEL10]. The swing knee is still bent while the thigh is up front. |
| Peak swing knee | 1.17 (67°) | 1.52 (87°) | 1.63–2.08 jog [FUK17]; 2.18–2.44 sprint [KIV01] |
| Peak thigh extension | −0.45 | −0.73 (−42°) | Sprint −0.37 to −0.62 [KIV01, CLA25] |
| Peak thigh flexion | 0.69 | 0.97 (56°) | Jog 0.76–1.06 (clinical) [FUK17]; sprint 1.0–1.33 [KIV01, CLA25] |
| `lean` | 0.18 | 0.32 (18°) | Top speed 0.10–0.24 [BIS19, NAG14]. 0.32 is right only for acceleration. |
| Elbow | 1.45, fixed | 1.45, fixed | Excursion 0.68 rad jog [WIL24]; 1.17–1.47 rad sprint [EAT21] |
| Flight phase | **Impossible**: the lower foot is always grounded | Impossible | Feet off the ground for 0.08–0.13 s every step above about 3.5 m/s (section 1) |
| Spine `twist` | ±0.14 | ±0.14 | Shoulders ±0.30–0.39 rad in world space [LAN23] |

`backpedal()` bobs 7.9 cm. Its `lean` of 0.2 forward is in the right direction [SFBP].

### 0.4 Why bodies sink in dives and falls

Nothing in the stage rig tests the torso, head, hands, elbows or knees against the turf. Only `legReach` places the body, and it assumes an upright pelvis.

A reel that pitches the root about 90° for a dive or a fall has its height set by hand through `rise`. Chest, helmet and limb thickness are not counted, so parts sink.

The stiff-arm "180° tilt in mid-air" is the same mechanism: a rigid root rotation about the feet. Section 5 gives the replacement.

---

## 1. Locomotion

### 1.1 Sprinting at top speed

**Phases** [BIS19, CLA20, ANI24, ZIR99]

1. **Touchdown.**
   - The foot lands 0.29–0.31 m ahead of the centre of mass (CM) [V BIS19].
   - The shank is near vertical (about 91°) [V BIS19], so in the rig `hip − knee ≈ 0`.
   - The thigh is about 0.5 rad ahead of vertical [V CLA20].
2. **Braking** lasts 51–55 ms [V BIS19].
3. **Mid-stance** is the lowest CM point [V TSA04, jogging data].
4. **Propulsion** lasts 56–79 ms. It is shorter in faster athletes [V BIS19].
5. **Toe-off.**
   - The foot is about 0.59 m behind the CM [V BIS19].
   - The thigh is about 0.5 rad behind vertical [V CLA20].
   - The knee is 18–38° flexed: 161–162° included [BIS19] and 142–149° included [KIV01].
6. **Flight** lasts 118–127 ms [V BIS19].
7. **Swing** lasts 358–390 ms per leg [V BIS19].
   - The heel folds up under the hip, to a knee included angle of 40–45° [V KIV01].
   - The thigh drives to its front peak, then sweeps back. This backward sweep is the "whip from the hip" [CLA20].
   - The shank unfolds, and the foot comes down moving backward relative to the body.

**Timing per step, with frames at 30 fps** [V BIS19, Table 1]

| Group | Speed | Step time | Contact | Flight | Stride time |
|---|---|---|---|---|---|
| Slow group (high-school-like) | 7.67 m/s | 261 ms (about 8 frames) | 134 ms (4 frames) | 127 ms (4 frames) | 525 ms |
| Fast group | 9.37 m/s | 232 ms (7 frames) | 107 ms (3 frames) | 124 ms (4 frames) | 466 ms |

At top speed, the flight lasts about as long as the contact.

**Joint ranges at top speed** (rig values in radians)

- **Thigh, front peak in swing:**
  - 56–67° (0.98–1.17) [V KIV01, treadmill sprinters];
  - 63–65° (1.10–1.13) for team-sport athletes;
  - 75–76° (1.31–1.33) for track athletes [V CLA25].
  - CLA25 does not define its reference in the text. I assume it is from vertical [U].
- **Thigh, back peak:**
  - −21 to −22° [V KIV01];
  - −28 to −29° for track athletes and −34 to −35° for team-sport athletes [V CLA25].
  - Total thigh range in swing is 98–105° (1.71–1.83) [V CLA25].
- **Knee:**
  - at touchdown: 33–35° (0.58–0.61) [V BIS19];
  - at toe-off: 18–38° (0.31–0.66) [V BIS19, KIV01];
  - swing peak: 135–140° (2.36–2.44) [V KIV01];
  - mid-stance peak while sprinting: not found [U]. Use about 40–50° (0.70–0.87), slightly more than at touchdown.
- **Trunk lean:** trunk at 79–84° from horizontal, so **6–11° lean (0.10–0.19)** [V BIS19]. The upper trunk is 75.7° (14° lean) and the lower trunk 84.7° (5°) at 10 m/s [V NAG14].
- **Head:** the head segment is 91.2° from horizontal, essentially level, at top speed [V NAG14]. So in the rig, `head ≈ −lean`.
- **Head stability:** across walking, running in place and hopping, the head's pitch never exceeded 20° [V POZ90]. It moves to cancel the head's vertical translation, which is 1–25 cm.
- **Pelvis:** not measured for sprinting in any source I read. Jogging values are rotation range 14–17°, obliquity range 14–16.5° and tilt range 8–9° [V KOV25]. Horizontal pelvis rotation is 16–21° per stride [V LAN23]. Use the jogging values scaled up slightly [U].
- **Shoulders:** horizontal rotation is 34–45° per stride at 3–4.75 m/s [V LAN23]. The shoulders turn opposite to the pelvis [ZIR99].
- **Arms:**
  - total shoulder displacement is 118–135° (2.06–2.36 rad) [V EAT21, citing Mann's data];
  - elbow excursion is 67–84° (1.17–1.47) [V EAT21];
  - the arms are nearly parallel at foot strike, and the arm swing supplies 5–10% of vertical lift [V EAT21];
  - hands crossing the midline is a typical high-school fault [V EAT21];
  - the split between front and back swing, and the elbow's centre angle, were not found [U]. Use front +0.95 to +1.25, back −0.85 to −1.10, elbow about 1.2 rad at the back to about 2.0 rad in front.
- **Vertical CM oscillation [D/U]:**
  - Flight alone gives an apex g·t²/8 = 9.81 × 0.125² / 8 ≈ **1.9 cm** above the take-off height.
  - Add the stance dip from knee flexion, which by the IK formula is 2–3 cm going from 35° to about 45°.
  - Target is **3–6 cm peak to peak** [U]. A jog measures 7.2–7.8 cm [V TSA04].

### 1.2 Stride length, cadence, contact and flight against speed

There are two regimes:
- an athlete at **his own top speed** (Clark regression, Bissas groups);
- an athlete **cruising below his maximum** (Kivi treadmill rows at percentages of maximum; Fukuchi jogging rows).

| Speed (m/s) | Who | Step length (m) | Steps/s | Contact (s) | Flight (s) | Source |
|---|---|---|---|---|---|---|
| 2.5 | Jog | 0.93 | 2.69 (162/min) | not measured | not measured | [V FUK17] stride 1.86 m, 80.8 strides/min |
| 3.5 | Jog | 1.23 | 2.86 (171/min) | ≈0.27 [D] | ≈0.08 [D] | [FUK17]; contact = 38.3% × 0.700 s stride [TSA04] |
| 4.5 | Fast jog | 1.48 | 3.06 (183/min) | ≈0.21 [D] | ≈0.12 [D] | [FUK17]; 32.1% stance [TSA04] |
| 6.3 | Sprinter at about 60% of max | 1.85 [D] | 3.4 | 0.14 | 0.16 | [V KIV01] |
| 7.3 | Cruising | 1.92 [D] | 3.8 | 0.13 | 0.14 | [V KIV01] |
| 6.0 | Top speed for this athlete | 1.74 | 3.58 | 0.152 | 0.127 [D] | [V CLA20] regression |
| 7.0 | Top speed for this athlete | 1.84 | 3.88 | 0.139 | 0.119 [D] | [V CLA20] |
| 7.67 | Slow sprinters, max | 2.00 | 3.83 | 0.134 | 0.127 | [V BIS19] |
| 8.0 | Top speed for this athlete | 1.94 | 4.18 | 0.126 | 0.113 [D] | [V CLA20] |
| 8.44 | Medium sprinters, max | 2.04 | 4.14 | 0.124 | 0.118 | [V BIS19] |
| 9.37 | Fast sprinters, max | 2.17 | 4.34 | 0.107 | 0.124 | [V BIS19] |
| 10.0 | Elite, max | 2.14 | ≈4.7 [D: 10.04/2.14] | ≈0.09–0.10 | ≈0.11–0.12 [D] | [V NAG14] SL 2.14 m, min support 0.090 s; [V HAU19] elite ≤ 0.10 s |
| 12.3 | Bolt, 60–80 m | 2.44 (race average) | 4.25 (race average) | not given | not given | [V MAC13] |

- The Clark regressions are Tc = −0.013v + 0.23, step rate = 0.30v + 1.78 and step length = 0.10v + 1.14 [V CLA20].
- Contact length (the distance the CM travels during stance) is about 0.97 m at top speed [V CLA20]. **Animator check:** speed × contact time ≈ the distance the stance foot travels backward relative to the pelvis. For example, 8 m/s × 0.126 s = 1.0 m [D].
- Stance lasts 31% of the cycle when running and 22% when sprinting [V MAN80].
- Women are about 10% slower [V HAU19]. Maximum speed is held only over 10–30 m [V HAU19].

### 1.3 Accelerating: the first steps

**Phases:** first stance, then steps 2–4, then a transition to the top-speed shape.
- In elite sprinters the breakpoints fall at about **step 4** and **step 14** [V NAG14].
- Over the first 4–5 strides the hip, knee and ankle flexion at touchdown fall each stride, contact time falls and flight time rises. After that the changes slow down [V VDT26].
- The trunk rises progressively throughout [V VDT26, NAG14].

**Speed and timing**

| Group | Measure | Value |
|---|---|---|
| World-class, 60 m final, from blocks [V WAL21] | Block exit speed | 4.28 m/s |
| | First contact time | 0.175 ± 0.014 s |
| | Speed at first toe-off | 5.85 m/s |
| Elite, by step [V NAG17] | Step 4 (4.7 m) | 6.54 m/s |
| | Step 8 | 8.28 m/s |
| | Step 12 | 9.19 m/s |
| | Step 16 | 9.69 m/s |
| | Step 20 | 9.97 m/s |
| Field-sport athletes, first 3 steps from standing [V MUR03] | Contact | 0.17–0.23 s |
| | Flight | 0.05–0.06 s |
| | Stride length (two steps) | 2.05–2.09 m, so steps of about 1.0 m [D] |
| | Stride frequency | 1.67–1.82 strides/s, so 3.3–3.6 steps/s [D] |
| | Speed at the 3rd toe-off | 5.39–5.98 m/s |
| Sprint-start review [V BEZ19] | First stance | 0.166–0.225 s |
| | First flight | 0.045 s |
| | Block-exit step | 0.95–1.14 m |

Step frequency peaks early, at 4.87 Hz at step 8 for elite sprinters, while step length keeps growing [V NAG14].

**Body shape in the first steps**

- **Trunk:** at first ground contact it is 39 ± 3° from horizontal at touchdown and **43 ± 3° at toe-off** [V WAL21]. That is a lean of **47–51° from vertical (0.82–0.89 rad)**, for world-class sprinters from blocks.
  - Field athletes starting from standing or a two-point stance lean less. Use 30–45° (0.52–0.79) [U].
- **Shank:** 35 ± 3° from horizontal at first touchdown and 26 ± 3° at toe-off [V WAL21]. The shank and trunk are **nearly parallel**, so the body forms one straight line from ankle to shoulder.
  - In the rig, the shank leans forward by about 55° (`hip − knee ≈ −0.96`) [D].
  - **Check:** if the lean is all in the `lean` channel while the legs stay under an upright pelvis, the athlete looks bent at the waist. Pitch the root or body forward by most of the lean instead, and re-ground with section 5 [U].
- **Thigh separation:** about 102 ± 7° between the thighs at first toe-off (`lLeg.hip − rLeg.hip ≈ 1.78`) [V WAL21].
- **Feet:** in the first 1–2 steps the foot touches down **under or behind** the CM. The stance hip is abducted about 15–20° [V BEZ19], so `out` is 0.26–0.35 for the first steps only.
- **Trunk lean through the steps:** bring the lean down to the top-speed 0.10–0.19 rad by about step 14 for a sprinter [V NAG14]. For football and soccer players, who reach their top speed sooner, use steps 8–12 [U].

### 1.4 Jogging (2.5–4.5 m/s)

**Joint ranges.** Clinical angles are from [V FUK17], a CC BY dataset.

| Joint | 2.5 m/s | 3.5 m/s | 4.5 m/s |
|---|---|---|---|
| Hip, peak flexion | 43.8° | 52.8° | 60.5° (0.76–1.06 rad across speeds) |
| Hip, peak extension | −3.6° | −8.0° | −11.8° |
| Knee, peak swing flexion | 93.5° | 108.7° | 119.1° (1.63–2.08 rad) |
| Ankle, push-off plantarflexion | 16.6° | 20.5° | 23.2° |

- Peak dorsiflexion is about 26.5° at all speeds. Stride width is 0.08–0.10 m, so the feet land nearly in line [V FUK17].
- **At touchdown, 3.35 m/s** [V FEL10]:
  - hip 27–28° (0.47–0.49);
  - knee 14.6–16° (0.25–0.28);
  - ankle 4.5–9° dorsiflexed.
  - Peak knee flexion during stance is **42–43° (0.73–0.75)**, and peak ankle dorsiflexion during stance is about 22–23°.
- **Pelvis** [V KOV25]:
  - rotation range 14.2 / 15.8 / 17.0° at 10 / 12 / 14 km/h, so ±0.12–0.15 rad;
  - obliquity range 14–16.5°;
  - tilt range 8.2–8.7°.
- **Shoulders:** horizontal rotation 34–45° per stride, so ±0.30–0.39. Pelvis horizontal rotation is 16–21° [V LAN23].
  - The rig has no pelvis yaw. With a world-fixed pelvis, set spine `twist` amplitude to the shoulder value, ±0.30–0.39 [D].
- **CM oscillation:**
  - 7.21 cm at 3.5 m/s and 7.80 cm at 4.9 m/s, about 4.2–4.7% of height;
  - lowest point at 50–57% of stance [V TSA04].
- **Elbow** range of motion in distance runners is 38.8 ± 12.6° (0.68 ± 0.22) [V WIL24, citing Tartaruga]. The centre angle was not found [U]. Use about 1.4–1.6 rad, which matches the user's "elbows near 90°".
- **Shoulder swing** amplitude when jogging was not found [U]. Use about ±0.4–0.6 rad.
- **Trunk lean** when jogging was not found [U]. Use 0.05–0.14 rad.

### 1.5 Backpedal and defensive shuffle

**Backpedal** [V ARA00]

| Measure | Backward max | Forward at equal speed | Forward max |
|---|---|---|---|
| Speed | 5.1 m/s | 5.2 m/s | 7.3 m/s |
| Stride (two steps) | 2.50 m | 3.60 m | 3.95 m |
| Stride frequency | 124 strides/min, about 4.1 steps/s [D] | 86 strides/min | 118 strides/min |
| Stance (% of stride) | 31% | 27% | 26% |
| Hip range of motion | 41.8° (0.73) | 62.7° | 69.3° |
| Knee range of motion | 83.1° (1.45) | 118.7° | 117.3° |
| Ankle range of motion | 45.0° | 54.2° | 51.4° |

- Backward max speed is about 70% of forward max.
- Contact at backward max ≈ 0.31 × (60/124) = **0.15 s** [D].

**Coaching shape** [V SFBP]
- Compact backpedal:
  - hips low;
  - spine pitched forward;
  - shoulders and head over the feet;
  - landing on the ball of the foot;
  - short, quick steps.
- Extended backpedal: more upright with longer strides, but **never leaning back**.
- Rig: keep `lean` positive at 0.15–0.35 [U magnitude]. The current value of 0.2 fits.

**Defensive shuffle or slide**
- Mean speed is about **2.3 m/s** [D, from WHI13: ±5.5 mm/s quoted as 0.24%].
- Feet spread, the lead toe points the way of travel, **the feet never cross**, knees bent, hands up [V UVIC].
- Contact times and stance width were not found [U]. Use a stance width of 0.45–0.6 m and knee flexion of 0.5–0.9.

### 1.6 What makes a run look goofy: a checklist

Each item has a measurable test.

1. **No flight phase.** Above about 3.5 m/s both feet must be off the ground in every step: 0.08 s at 3.5 m/s [D], about 0.12 s at 7–10 m/s [V BIS19, KIV01].
   - The current rig cannot produce flight (0.3). In flight, root height should follow a parabola, `y = y0 + vy·t − ½·g·t²`. It should not follow the lower foot.
2. **Feet sliding.** During contact the stance foot must stay fixed in world space. The rig's root speed × contact time must equal the backward travel of the foot relative to the pelvis (1.2).
   - Match playback rate to ground speed, and scale the speed curve rather than the time [V DEL16].
   - Stride warping or foot locking does the same job in engines [V UEPW, VAL21].
   - Foot sliding and floating are listed classic mistakes [V ZIR99].
3. **Bobbing body or head.**
   - The CM bob should be 7–8 cm when jogging and about 3–6 cm when sprinting, lowest at mid-stance.
   - The head's pitch should cancel its bob (≤ 20° over every task [V POZ90]), and the head bob comes a few frames after impact [V ZIR99].
   - The current 13–29 cm bob in the wrong phase is the biggest single cause of the goofy look (0.3).
4. **Straight legs.**
   - The knee is never straight in a run: at least 15° (0.26) at a jog touchdown and 33–35° (0.6) at a sprint touchdown.
   - The swing knee folds to 94–119° when jogging and 135–140° when sprinting.
   - The front leg reaches the thigh's peak with the knee still bent, then unfolds.
5. **Over-wide or flailing arms.**
   - Hands should stay within the shoulder line and barely cross the midline [V EAT21]. Keep `out` at 0.05–0.15 [U].
   - Arms swing from the shoulder. Flailing reads as panic [V ZIR99].
6. **Twins.** Left and right limbs perfectly mirrored look robotic [V ZIR99]. Add ±3–5% variation in timing and amplitude per side [U].
7. **Missing counter-rotation.** The shoulders turn against the pelvis [V ZIR99, LAN23]. Use `twist` ±0.30–0.39.
8. **Wrong lean for the speed.** Top speed is 6–14° (0.10–0.24); the first steps are 47–51°. Leaning far over at constant top speed looks like falling. Standing upright in the first steps looks floaty.
9. **Key poses.** Contact, then down (lowest), then push, then peak (highest) [V ANI24]. A real runner lands near under the CM on the ball of the foot [V ANI24]. At top speed the foot lands about 0.3 m ahead of the CM [V BIS19].

---

## 2. Ball handling while moving

### 2.1 Football carry: high and tight

- **Carrying technique** [V YFO]:
  - fingers spread over the ball's point (the "eagle claw");
  - **wrist above the elbow**;
  - the ball pinned against the ribs by the forearm and the upper arm;
  - a second hand over the ball only in traffic.
- **Speed cost:** carrying in one or two hands costs about 1–2% of sprint speed [V BAR15]. A two-hand carry accelerates about like running without the ball, and a one-hand carry is better at maximum speed [V BRO16].
- **Rig, carry arm** [U, geometric estimate]:
  - `swing` 0.0–0.2, so the upper arm is near vertical against the ribs;
  - `out` ≤ 0.12, because a wider value lifts the ball away from the body;
  - `elbow` 1.9–2.3 (110–130°), so the forearm angles upward and the wrist sits above the elbow (≈ 0.20 m above it at 2.2 rad) [D, 0.30 m forearm].
  - The arm is **locked**: amplitude ≤ 0.05 rad, moving only with the trunk.
  - The current `carry` uses `out` 0.22 and `swing` 0.35. That puts the ball roughly 0.3 m in front of the shoulder and off the ribs [D].
- **Free arm:** a normal sprint swing (1.1). A little extra amplitude for balance is plausible [U].
- **Rule:** the ball attaches to the hand or forearm bones, never to a floating offset (user note 3).

### 2.2 Soccer dribbling

- **Touch rate:**
  - In a dribble test with changes of direction, faster youth players made **3.0 ball contacts/s** and slower ones 2.3/s [V ZAG16]. At about 3.5 steps/s that is a touch every **1.2–1.5 steps** [D].
  - In a straight 20 m speed dribble, players made at least 4 touches [V BEN26]. Over about 12–14 steps that is a touch every **3–4 steps** [D].
  - So: a tight or 1-v-1 dribble touches every 1–2 steps, and an open-field run with the ball touches every 3–4 steps.
- **Speed cost** [V BEN26]:
  - 5 m takes 1.23–1.30 s without the ball and 1.40–1.49 s dribbling, about 16% slower;
  - 20 m takes 3.24–3.37 s without the ball and 3.52–3.78 s dribbling, about 10% slower;
  - theoretical maximum velocity is about 6% lower.
- **Better dribblers** [V ZAG16]:
  - about 20% higher stride cadence;
  - smaller hip and knee range of motion;
  - smaller CM ranges: side to side 0.91 vs 1.14 m, vertical 0.19 vs 0.25 m (specific to that task).
  - In animation: shorter, quicker steps, a lower and steadier body, and step length about 10–20% shorter than a sprint at the same effort [U].
- **Head:**
  - Defenders in a 1-v-1 watch the attacker's hip region [V WD98], so the hips must carry the real direction (2.3, 4.3).
  - Gaze pattern for the attacker was not found [U]. Pitch the head down 0.25–0.45 rad on the step before a touch and back up between touches. Keep the head mostly up in open-field dribbles.

### 2.3 Plant and cut

Data are from the review [V DOS18], CC BY.

| Cut angle | Approach speed (males) | Plant-foot contact |
|---|---|---|
| 45° | about 4.7 m/s (5.83 m/s in one study) | 0.157 s |
| 90° | 3.8 m/s | 0.25–0.31 s |
| 135° | 3.5 m/s | not reported |
| 180° | 3.4 m/s | 0.44–0.52 s |

- **Penultimate step:** for cuts of about **60° or more** the penultimate foot contact does significant braking. A fast 90° cut takes three to five steps of setup [V DOS18].
- **Sequence for a 90° cut:**
  1. 2–3 shortening steps with the CM lowering;
  2. a penultimate step with a longer, heel-first braking contact;
  3. a plant foot placed wide, outside the CM;
  4. the trunk turned toward the new direction;
  5. push-off.
- **Trunk lean:** larger in 90° cuts than in 45° cuts [V DOS18]. No degree values were given. Use a 10–20° (0.17–0.35) tilt into the new direction during the plant [U].

### 2.4 Juke: the attacker's side

- **The fake:** an exaggerated outward foot placement, head yaw and upper-trunk yaw toward the fake [V BRA12].
- **The honest signal:** the CM's side-to-side movement [V BRA12]. So the CM, pelvis and root must actually travel the real way while the head and shoulders sell the fake.
- The defender's side is in 4.3.

---

## 3. Falls

### 3.1 Rules that apply to every fall

- **Hands land before the pelvis:**
  - the wrist strikes about the same instant as the pelvis, a mean 38 ms earlier [V HR98];
  - in 98% of falls the hand lands first, a mean 50 ms before the pelvis (range −12 to 175 ms) [V FR07];
  - each extra 10 ms of gap cuts pelvis impact velocity by 3.6%, and taking a step cuts it by 22% [V FR07].
- **Impact velocity:**
  - vertical hip or pelvis impact in a fall from standing is **2.0–2.75 m/s** [V VDE14, VDK96];
  - a goalkeeper side dive measured 3.38 m/s vertical and 2.71 m/s horizontal [V VDE14].
- **Breakfall (ukemi):**
  - the hand, forearm and trunk land before the head reaches its lowest point [V LOC22];
  - head rotational acceleration is 679 rad/s² with ukemi against 5081 without [V LOC22];
  - the neck flexes and then extends abruptly at the end [V LOC22];
  - martial-arts falls produce lower force at the same velocity [V GRO08].
  - **Arms at about 45° from the body**, chin to chest [V KOG, USAD].
  - The palms slap a split second before the upper back lands [V USAD], at impact rather than before it [V FAD].
  - A 30° arm angle is **[U]**: every source I read says 45°.
- **Compression:**
  - hand force peaks in 20–30 ms on hard surfaces and 30–60 ms on soft ones [V ABD20];
  - an arm landing typically arrives straight, about 15° from vertical [V ABD20].
  - Animate the compression as the limbs giving way (elbows and knees flexing 0.3–0.6 rad over 30–60 ms), not as the body sinking into the turf [U magnitude].
  - Body rebound is ≤ 1–2 cm, one cycle, then settle [U].
- **Friction:**
  - the skin-to-turf friction coefficient on infilled third-generation turf is **about 0.57**, and **0.97–1.20** on carpet without infill [V TAY17, silicone skin];
  - kit on natural grass was not found [U]. Use μ = 0.45–0.6.
  - Sliding deceleration is μg, about 4.4–5.9 m/s² [D].
  - Slide distance is v²/(2μg); slide time is v/(μg) [D].
  - At touchdown, Coulomb friction removes at most μ·v_vertical of horizontal speed [D]. Real landings with sequential contacts lose less [U].

### 3.2 Forward dive or diving tackle

**Frame sheet** [mixed; each line marked]

| Phase | Time | What happens |
|---|---|---|
| Last plant | 0 | The CM drops; knee flexion 0.8–1.2 and lean 0.5–0.8 on the push leg [U]. |
| Push-off | 0–0.15 s | Contact like an acceleration step, 0.17–0.23 s [V MUR03]. Both arms swing forward. |
| Reach | during push-off | Arms reach for the ball carrier, or forward: shoulder flexion 2.6–3.0 rad with a slight elbow bend [V HKHF "slight bend"; U angle]. The head stays up [V HKHF]. |
| Flight | **0.35–0.5 s** [D] | The CM falls from about 0.75–0.9 m (CG at 54.9% of stature standing [V NAG14], lowered for launch [U]) to about 0.12–0.15 m prone [U]. t = (v0 + √(v0² + 2gΔh))/g with v0 = 0–1 m/s and Δh = 0.65–0.75 m. The body pitches from about 45° to 80–90° from vertical. |
| First contact | landing | A tackler with a target wraps the ball carrier's thighs. Otherwise hands and forearms land first, 40–50 ms before the trunk [V HR98, FR07]. Forearms, chest and thighs then touch together, as in a headfirst slide [V HKHF]. |
| Impact | | Vertical about 3–3.5 m/s at the chest and hips [D; the keeper measured 3.38 m/s, V VDE14]. Elbows give way; no visible bounce [U]. |
| Slide | 0.4–1.0 s | Example from 6 m/s horizontal and 3 m/s vertical: after impact about 6 − 0.57·3 = 4.3 m/s, slide 4.3²/(2·0.57·9.81) = **1.65 m over 0.77 s** [D]. From a 4 m/s dive: about 0.5 m over 0.4 s [D]. A sliding tackle's ground contact is about 1 s [V VDE14, uncited in that paper]. |
| Settle | 0.2–0.4 s | The head lowers and the arms relax [U]. Then a get-up (3.6). |

### 3.3 Backward fall after a push or stiff arm

| Phase | Time | What happens |
|---|---|---|
| Push hits facemask or chest | 0 | Section 4.1 covers the upper-body chain. |
| Stumble | first step at about 0.3 s | A reactive step after a lean release takes 320 ± 23 ms at a 6° lean [V BOL23]. Take 1–3 backward steps, each shorter and wider than the last, about 0.2–0.35 s each [U]. Backward falls are twice as likely when the feet slide forward [V HR98]. |
| Sit | | Knees and hips flex, and the pelvis lands first at 2.0–2.75 m/s vertical [V VDE14, VDK96]. |
| Arms | | The hands or forearms slap at about **45°** from the body, palms down, at the moment the back lands, about 0–50 ms before it [V USAD, FAD, KOG, FR07]. |
| Roll back | 0.15–0.3 s after the pelvis lands [U] | Lower back, then upper back and shoulders. The legs rise as the trunk rolls. |
| Head | throughout | **Chin tucked** (head 0.35–0.7 forward of the trunk [U magnitude]) [V KOG, LOC22]. The head never strikes first. The neck extends at the very end [V LOC22]. |
| Settle | 0.3–0.6 s [U] | Little or no rebound. |

The root's backward pitch ends at about 90° when the body is supine. It **never reaches 180°**, and it pivots about the current ground contact, not about the feet.

### 3.4 Sideways fall

- **Impact:** vertical hip impact 2.75 ± 0.42 m/s, with the trunk 17.3° from vertical at impact [V VDK96]. Only 2 of 6 subjects broke the fall with an arm [V VDK96].
- **Hip:** in lateral falls the trunk turns, which avoids landing directly on the hip [V HR98].
- **Breakfall order** [V FAD, USAD, KOG]:
  - the outer thigh lands first, then hip, side of the trunk and arm together;
  - the arm slaps at about 45° from the body;
  - the head is lifted toward the upper shoulder.
- **Timing:** the hand or forearm lands within about 50 ms of the pelvis [V FR07].

### 3.5 Goalkeeper dive

- **Phases** [V DIP22, 16-year-old keepers]:
  - initiation 0.49 s;
  - take-off 0.22 s;
  - dive 0.96 s;
  - reported total 1.19 s (1.24 s for high dives, 1.12–1.17 s for low).
  - The total equals take-off + dive. Initiation appears to be timed separately; that reading is mine.
- **Peak CM speed:** 3.5–3.9 m/s [V DIP22]. Peak 3.64–3.95 m/s, average 2.84–3.18 m/s [V MON22]. Skilled keepers dive at about 4 m/s against about 3 m/s for others [V REB16].
- **Lateral displacement:** 1.36–1.54 m [V MON22].
- **Dives per match:** up to 17, mean 6.2 [V REB16].
- **Technique** [V HKGK]:
  - the near foot takes a diagonal power step and drives the dive;
  - the shoulders stay square, so the keeper lands **on his side**, not on his chest or back;
  - landing order: **ankle, side of the calf, thigh, hip**, then the side of the trunk and the lower forearm;
  - the ball is wrapped up and used as a "third hand" against the ground.
- **Impact:** 3.38 m/s vertical and 2.71 m/s horizontal; peak force 5171 N; pressure on grass 117 N/cm² [V VDE14].
- **Slide** after impact: about 2.71 − 0.57·3.38 ≈ 0.8 m/s, so **≤ 0.1–0.3 m** [D/U]. A keeper barely slides.

### 3.6 Getting up

- **Timing:**
  - unhurried young adults take 2.6–3.7 s from supine to standing [V CAT20];
  - an athlete in a game should take about 0.9–1.8 s [U].
- **Movement pattern:**
  - only about 25% of adults rise symmetrically through sitting and squatting [V VS88];
  - the most common pattern is a push-and-reach with the arms, the trunk coming forward with rotation, and an asymmetric squat [V KV95];
  - so make get-ups **asymmetric**.
- **Prone:**
  1. hands under the shoulders;
  2. push up;
  3. bring one knee under the hips;
  4. plant one foot;
  5. stand.
- **Supine:**
  1. sit up with the trunk rotating;
  2. push one hand down on one side;
  3. tuck one leg into an asymmetric squat or kneel;
  4. stand.
- **Side-lying:** push with the lower forearm or hand to sit or kneel, then stand [U order].
- **Choosing the clip:** pick prone or supine get-up from which way the pelvis faces, as PuppetMaster does [V PM].

---

## 4. Contact reactions

### 4.1 Being stiff-armed

| Time | What happens |
|---|---|
| 0 | The hand meets the facemask or shoulder pad (user note 6). |
| 0–80 ms | The **head snaps back first**: neck extension up to 0.35–0.5 rad [U]. |
| 50–150 ms | **Shoulders and upper trunk** follow: `lean` goes negative by 0.2–0.45 rad, and the arms fling up or forward [U]. |
| 100–250 ms | The **hips** stall while the feet are still moving forward, so the CM passes behind the base [U]. |
| about 0.3 s | The first reactive step [V BOL23, 320 ms in a standing lean-release]. |
| after 1–3 stumble steps | Either recovery (the CM is back over the feet) or the backward or side fall in 3.3 and 3.4. |

- The head-to-shoulders-to-hips order follows from where the force is applied. **I found no measured timing for stiff arms** [U].
- Choose fall or recovery from the size of the push impulse against the defender's speed and balance. Any push that moves the CM outside the base after the second step ends in a fall [U].

### 4.2 Bumped while running

- **Recovery:** stepping is the main strategy, and a step cuts the speed of any fall that follows by 22% [V FR07]. Place the next foot **toward the bump's direction** and wider than usual.
- **Shape:** the spine tilts away from the contact, 0.15–0.3 rad, for 1–2 steps; the arms abduct for balance, `out` 0.3–0.6 [U].
- **Speed:** a 5–15% dip over 2–3 steps [U].

### 4.3 Beaten by a juke

| Measure | Experts | Novices |
|---|---|---|
| Start moving | 268 ms | 193 ms (earlier) |
| Move the wrong way early (deceptive trials) | 14%, amplitude 11.7 cm | 42%, amplitude 15 cm |
| Final distance from the attacker | 49 cm | 71 cm |

Source: [V BRA12].

- **Weight on the wrong foot:** shift the defender's CM 12–15 cm toward the fake. His weight lands on the fake-side foot.
- **Reversal:** he must push back off that foot, which costs one plant contact of about 0.25–0.5 s depending on the reversal angle [D, plant times from DOS18].
- **Late lunge:** a hand to the turf is optional [U].
- **The soccer version** (beaten or nutmegged) works the same way.

---

## 5. Ground contact in animation

### 5.1 Approaches and what they cost

| Approach | What it does | Fit for KANGS |
|---|---|---|
| Foot IK with two-bone analytic IK | Solves the hip–knee–ankle triangle to put the foot on a target [V OD2J]. three.js offers CCD IK [V THCCD]. | Yes, for planted feet. The section 0.2 formula is the analytic case. |
| Foot locking and stride warping | UE Foot Placement locks a planted foot (Unlocked, PivotAroundBall, PivotAroundAnkle, LockRotation) [V UEFP]. Pose Warping adjusts stride, orientation, slope and pelvis to match speed [V UEPW]. | Yes: removes foot skate. |
| A foot base under each foot | Valve's Half-Life: Alyx gives each foot a ground-level "footbase"; the lowest part of the foot sits on it; footsteps are predicted, a ray cast finds the ground, and IK places the foot [V VAL21]. | Yes: cheap and robust. |
| Whole-body ground clamp | After posing, find the lowest point of the posed body and move the root so it is never below the ground. | **Yes. This is the fix for note 5**, sketched in 5.2. |
| Physics blend for hit reactions | UE simulates the bodies below a bone, then ramps a physics blend weight from 0 to 1 and back to 0 [V UEPDA]. | Later, if a physics engine is added. |
| Active ragdoll | PuppetMaster: Puppet, then Unpinned, then GetUp states, with collisionResistance, knockOutDistance, regainPinSpeed, and getUpProne/getUpSupine [V PM]. Euphoria (NaturalMotion) drove GTA IV/V, Red Dead and Backbreaker; licensing ended in 2017 [V EUPH]. Joints are driven by PD control, τ = k(θd − θ) − γω [U, from search snippets only]. | Too heavy for this presentation layer. Copy only the state logic. |

- Uncharted 4's physics animation talk: details **not read** [U, 80.lv summary URL in section 7].
- FIFA 12's Player Impact Engine: **no source read**. The page I tried returned 404.

### 5.2 Cheap detection and fix for this rig: segment capsules against the ground plane

Against a flat ground plane (normal pointing up), the closest point of a capsule is always one of its end points. The test is therefore exact and costs two `getWorldPosition` calls per segment [D]. three.js also has `Capsule` [V THCAP] and `Octree.capsuleIntersect`; that function's return of `{normal, depth}` comes from source code, not the docs [U, V THOCT page].

```js
// Run after rig.root has its position and rotation, after setPose, and after updateMatrixWorld(true).
// Each segment is [jointA, jointB or an offset along A, radius in m]. The radii are tuning values [U].
// Measure them from the GLB mesh: the box figure's pelvis capsule has radius 0.15 (athlete.js).
const SEGMENTS = [
  ['body', 'spine', 0.15],   // pelvis
  ['spine', 'neck', 0.14],   // chest, front and back
  ['neck', 'headTop', 0.13], // helmet or head
  ['lShoulder', 'lElbow', 0.05], ['lElbow', 'lHand', 0.045],
  ['rShoulder', 'rElbow', 0.05], ['rElbow', 'rHand', 0.045],
  ['lHip', 'lKnee', 0.075], ['lKnee', 'lAnkle', 0.055], ['lAnkle', 'lToe', 0.04],
  ['rHip', 'rKnee', 0.075], ['rKnee', 'rAnkle', 0.055], ['rAnkle', 'rToe', 0.04],
];
const GROUND_Y = 0;
const QA_TOLERANCE = 0.01; // the user's limit: no point more than 1 cm below the turf
const HOVER_LIMIT = 0.02;  // in a lying state, no visible gap under the body [U]

function lowestPoint(points) { // points: { name: Vector3 } in world space
  let low = Infinity, worst = null;
  for (const [a, b, r] of SEGMENTS) {
    const y = Math.min(points[a].y, points[b].y) - r;
    if (y < low) { low = y; worst = a; }
  }
  return { low, worst };
}

// state: 'upright' (only the feet may touch), 'airborne', or 'grounded' (lying, sliding, settling).
function groundOffset(points, state) {
  const { low, worst } = lowestPoint(points);
  if (low < GROUND_Y) return { lift: GROUND_Y - low, worst };                          // push out of the turf
  if (state === 'grounded' && low > GROUND_Y + HOVER_LIMIT) return { lift: GROUND_Y - low, worst }; // settle down
  return { lift: 0, worst };
}
```

**How to apply it**

1. **Upright and running.** Keep `legReach` grounding for the feet. Run the clamp only on non-foot segments: a hand dragging in a cut, or a knee in a lunge. For a limb segment, rotate its parent channel away from the ground by `asin(min(1, depth / L))`, where L is the joint-to-deepest-point distance. Do not lift the root, or the stance foot will float [U]. Re-check at most twice.
2. **Airborne** (dive or jump flight). Root height follows the parabola `y0 + vy·t − ½gt²`. Keep rotating the root about the CM, not the feet. On the first frame where `low ≤ 0`, record the vertical speed and switch to grounded.
3. **Grounded** (any pitched or rolled root). Add `lift` to `root.position.y` every frame, both up and down, so the body lies on the turf instead of in it or above it.
   - Horizontal speed: at contact, `v -= min(v, μ·vImpact)`; after that, `v -= μ·g·dt` until it stops.
   - Compression shows as the elbows and knees yielding over 30–60 ms [V ABD20 timescale]. The root dips by ≤ 1 cm and does not overshoot [U].
4. **Pivot.** When a body tips (stiff arm, trip), rotate about the current lowest contact point, the stance foot's ball, and then the pelvis once it lands. Never rotate about a fixed point above the ground. The clamp after each rotation does this automatically.
5. **QA** (user note 5). Across every frame of every play, drill and reel, assert `low ≥ −0.01`. In grounded states, also assert `low ≤ 0.02`. Log the worst segment.

**Rough resting heights** [U, anthropometric guesses; check against the mesh]

| Position | Pelvis centre height |
|---|---|
| Prone or supine | 0.10–0.13 m |
| Side-lying | 0.16–0.19 m |
| Sitting | 0.10–0.13 m, plus the buttock radius |

---

## 6. Open motion-capture sources

### 6.1 CMU Graphics Lab Motion Capture Database

- **Licence:**
  - The cgspeed BVH README quotes the CMU page: free for research **and commercial** projects worldwide [V CMUR].
  - It asks you to add the acknowledgement that begins "The data used in this project was obtained from mocap.cs.cmu.edu." The full text, which credits NSF grant EIA-0196217, is in the README [V CMUR].
  - The README adds that neither CMU nor the BVH converter places further restrictions on use [V CMUR].
  - The 4TU mirror quotes newer CMU terms: free for research; may be included in commercially sold products; **may not be resold directly**, even after conversion [V 4TU].
  - Both versions allow a free public game.
  - **Avoid the 4TU FBX conversion itself, which is CC BY-NC 4.0** [V 4TU]. Use the original ASF/AMC files or the cgspeed BVH files.
  - mocap.cs.cmu.edu timed out for me, so I did not read its current wording first-hand.
- **Format:** the cgspeed BVH release has a T-pose added as frame 1 and MotionBuilder-style joint names [V CMUR].

**Trials found in the index (v1.00, 2435 trials, 144 subjects)** [V CMUI]

| Need | Subject_trial: description |
|---|---|
| Run and jog | 02_03 run/jog; 09_01–09_11 run; 16_35–16_57 run/jog (16_08 and 16_57 sudden stop; 16_41–44 and 16_51–54 90° turns); 35_17–35_26 run/jog; 38_03; 127_03–127_22 run (127_13/14 side steps, 127_19/20 quick stop); 128_02/03, 128_05–08 run, stop, run; 141_01–03, 141_34; 143_01 Run; 143_02 Run to Stop; 143_03 Start to Run; 111_23–24; 113_07 |
| Cuts and fakes (basketball subject 78, duplicated as 102) | 78_06–78_10 running straight and wide or tight turns; 78_13–17 spins and go moves; **78_20 FeintLeftMoveRight, 78_21 FeintRightMoveLeft**; 78_24–30 defensive straight, stop, zig-zag, side to side; 78_31 pivoting; 78_32–34 drives |
| Backward and sideways | 69_34–55 walk backwards and turn; 09_12; 76_11 quick large steps backwards; 06_02–06_15 basketball dribble, including backward and sideways |
| Soccer kicks | 10_01–03, 10_05, 10_06, 11_01 |
| Throw and catch | 33_01/02 and 34_01/02 football throw and catch (two subjects); 143_22 Catch And Throw Football; 141_10/11; 143_20; 111_33; 113_24; 124_01/02 baseball pitch |
| Falls and stumbles | **90_16 fall on face**; 90_17 banana-peel slip; 90_18 rug-pull fall; 90_12/13; 85_15 twists and fall; 88_04; 22_12 and 23_12 A stumbles into B; 104_13 stumble walk; 91_59 and 105_59 small stumble |
| Get-ups | 77_16/17 laying down, getting up; **77_18 laying on back, getting up**; 111_06–08 get up from floor; 113_08; 114_02, 114_11; 111_21 roll over |
| Pushes, pulls, hits | 18_03–06 A pulls B, B resists; 22_01/02; 13_17/18, 14_01–03, 15_13, 17_10, 79_08, 80_10 boxing; 143_23 punching; 144_* punches and blocks; 76_01–03 avoid an attacker; 77_09 duck |
| Dives and rolls | **127_23/24 and 128_10/11 Run Dive Over Roll Run**; 90_33–36 wide-leg roll |
| Celebrations | 79_69 very happy; 80_43 happy; 142_08 Happy; 142_09 Joy; 141_22 High Five; 141_24; 33_02 and 34_02 jump around; 118_* jumps |

The index has **no tackles, no goalkeeper dives and no falls in reaction to a push**. Author those from sections 3 and 4.

### 6.2 Other datasets

| Dataset | Licence | Usable in a free public game? | Source read |
|---|---|---|---|
| 100STYLE (Ian Mason): 100 styles of forward, backward and side-stepping walks and runs; 60 fps BVH; one 182 cm actor | CC BY 4.0, credited as "The 100STYLE Dataset - Ian Mason" | **Yes**, with credit | [V 100S, ZEN] |
| ACCAD Open Motion: walking, running, sprinting, martial-arts kicks and punches | CC BY 3.0 Unported | **Yes**, with credit | [V ACCAD] |
| Quaternius Universal Animation Library: 120+ clips including jog, sprint, push and death | CC0 | **Yes** | [V QUAT] |
| Mixamo | Royalty-free in games; raw files cannot be redistributed; no credit needed | **Yes**, with that caveat. This comes from a community FAQ; Adobe's help page was blocked [U official]. | [V MIXF] |
| Bandai Namco Research Motiondataset 1 and 2 | CC BY-NC 4.0 | **Only if strictly non-commercial.** Derivatives are allowed. Ads or donations may count as commercial. | [V BNR] |
| LAFAN1 (Ubisoft) | CC BY-NC-ND 4.0 | **No: no derivatives**, and retargeting is a derivative | [V LAF] |
| ZeroEGGS (Ubisoft) | CC BY-NC-ND 4.0 | **No** | [V ZEG] |
| AMASS | Non-commercial research, education and art only. No modification or redistribution without written permission. Downloading means agreeing. | **No** | [V AMASS] |
| SFU mocap | Free for research; no commercial products or resale | **No** | [V SFU] |
| KIT Whole-Body | No licence stated; asks you to cite its papers | **Unverified** | [V KIT] |
| HDM05 | Reportedly CC BY-SA 3.0 | **Unverified**: the page returned 403 | none |

---

## 7. Sources

Every entry was read by me, either as the page itself or, where noted, as an abstract.

**PMID entries** were read through the Europe PMC REST API using this URL pattern: `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:<PMID>%20AND%20SRC:MED&resultType=core&format=json`

**Sprinting and acceleration**
- BIS19: Paradisis, Bissas et al. 2019, sprint mechanics at maximal speed. https://eprints.glos.ac.uk/7917/1/7917%20Bissas%20%282019%29%20Sprint%20mechanical%20differences%20at%20maximal%20running%20speed.pdf
- KIV01: Kivi et al., ISBS 2001, treadmill sprinting. https://ojs.ub.uni-konstanz.de/cpa/article/view/3786/3506
- CLA20: Clark, Meng, Stearne 2020, "Whip from the hip". https://pmc.ncbi.nlm.nih.gov/articles/PMC7595692
- CLA25: Clark et al. 2025, angular kinematics at top speed. https://pmc.ncbi.nlm.nih.gov/articles/PMC11994691
- NAG14: Nagahara et al. 2014. https://pmc.ncbi.nlm.nih.gov/articles/PMC4133722
- NAG17: Nagahara et al. 2017. https://pmc.ncbi.nlm.nih.gov/articles/PMC5450322
- MAC13: Maćkała & Mero 2013, Bolt. https://pmc.ncbi.nlm.nih.gov/articles/PMC3661886
- HAU19: Haugen et al. 2019. https://pmc.ncbi.nlm.nih.gov/articles/PMC6872694
- MUR03: Murphy, Lockie, Coutts 2003. https://pmc.ncbi.nlm.nih.gov/articles/PMC3963247
- BEZ19: Bezodis, Willwacher, Salo 2019. https://pmc.ncbi.nlm.nih.gov/articles/PMC6684547
- WAL21: Walker, Bissas et al. 2021, start kinematics. https://eprints.glos.ac.uk/9874/1/9874-Bissas-%282021%29-Kinematic-factors-associated-with-start.pdf
- VDT26: van den Tillaar et al. 2026, 50 m sprint development. https://pmc.ncbi.nlm.nih.gov/articles/PMC13608050

**Jogging and backward running**
- FUK17: Fukuchi, Fukuchi, Duarte 2017. https://pmc.ncbi.nlm.nih.gov/articles/PMC5426356
- FEL10: Fellin, Manal, Davis 2010. https://pmc.ncbi.nlm.nih.gov/articles/PMC3266869
- TSA04: Tsai et al., ISBS 2004. https://ojs.ub.uni-konstanz.de/cpa/article/view/1308
- KOV25: Kovše et al., pelvis kinematics. https://pmc.ncbi.nlm.nih.gov/articles/PMC12852323/
- LAN23: Lang et al. 2023. https://mdpi.com/2075-4663/11/10/204
- MAN80: Mann & Hagy 1980, abstract, PMID 7416353.
- POZ90: Pozzo, Berthoz, Lefort 1990, head stabilisation, abstract, PMID 2257917. Read via https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=TITLE:%22Head%20stabilization%20during%20various%20locomotor%20tasks%20in%20humans.%20I%22&resultType=core&format=json
- ARA00: Arata 2000, backward running. https://pages.uoregon.edu/btbates/backward/alan2.htm

**Arms and game animation**
- EAT21: Eaton, SimpliFaster, "The Great Arms Race". https://simplifaster.com/articles/great-arms-race-sprinting/ (read via https://simplifaster.com/?p=34351)
- WIL24: Wilk et al. 2024. https://pmc.ncbi.nlm.nih.gov/articles/PMC11656458
- ZIR99: Zirpolo, "Animating the run cycle". https://gamedeveloper.com/art/animating-the-run-cycle
- ANI24: AnimSchool blog. https://blog.animschool.edu/?p=634
- DEL16: Delannoy, common mistakes in game animation. https://www.gamedeveloper.com/programming/common-mistakes-in-game-animation
- UEPW: UE Pose Warping. https://dev.epicgames.com/documentation/en-us/unreal-engine/pose-warping-in-unreal-engine

**Backpedal and shuffle**
- SFBP: SimpliFaster, backpedal training. https://simplifaster.com/articles/backpedal-training-athletic-performance/
- WHI13: Whitting et al. 2013, lateral shuffle. https://researchportal.scu.edu.au/esploro/outputs/journalArticle/Measuring-lateral-shuffle-and-side-cut/991012821946802368
- UVIC: defensive sliding cues. https://web.uvic.ca/~thopper/tactic/Units/KateCourtney/Gametasks/sliding.html

**Ball carry and dribbling**
- YFO: Youth Football Online, carrying the football. https://youthfootballonline.com/progression-for-carrying-the-football/
- BAR15: Barr et al. 2015. https://ro.ecu.edu.au/ecuworkspost2013/6857
- BRO16: Brown, Simperingham, Morin, ISBS 2016. https://ojs.ub.uni-konstanz.de/cpa/article/view/6865
- ZAG16: Zago et al. 2016, abstract. https://lida.sport-iat.de/ta/Record/4038745?lng=en
- BEN26: Benhassen et al. 2026. https://jhk.termedia.pl/Effects-of-Dribbling-Constraints-on-Sprint-Acceleration-Performance-and-the-Force,204820,0,2.html
- WD98: Williams & Davids 1998, abstract, PMID 9635326.

**Cutting and deception**
- DOS18: Dos'Santos et al. 2018. https://pmc.ncbi.nlm.nih.gov/articles/PMC6132493
- BRA12: Brault et al. 2012. https://pmc.ncbi.nlm.nih.gov/articles/PMC3372470

**Falls, landings and get-ups**
- HR98: Hsiao & Robinovitch 1998, abstract, PMID 9596532.
- VDK96: van den Kroonenberg et al. 1996, abstract, PMID 9147979.
- FR07: Feldman & Robinovitch 2007, abstract, PMID 17395188.
- GRO08: Groen et al. 2008, abstract, PMID 17764973.
- VDE14: van den Eijnde et al. 2014. https://pmc.ncbi.nlm.nih.gov/articles/PMC4555542
- ABD20: Abdolshah et al. 2020. https://pmc.ncbi.nlm.nih.gov/articles/PMC7288389
- LOC22: Lockhart et al. 2022, ukemi review. https://pmc.ncbi.nlm.nih.gov/articles/PMC8998643
- KOG: https://www.kogakure.de/en/ukemi
- USAD: https://usadojo.com/?p=1399
- FAD: https://www.fadden.com/personal/martial/breakfall-slap.html
- TAY17: Tay, Fleming, Hu, Forrester 2017, skin friction on artificial turf, abstract, PMID 27559817.
- DIP22: Di Paolo et al. 2022. https://pmc.ncbi.nlm.nih.gov/articles/PMC9571326
- MON22: Monteiro et al. 2022. https://pmc.ncbi.nlm.nih.gov/articles/PMC9630263
- REB16: Rebelo-Gonçalves et al. 2016. https://pmc.ncbi.nlm.nih.gov/articles/PMC4974865
- HKGK: Human Kinetics, goalkeeper diving. https://us.humankinetics.com/blogs/excerpt/stop-goals-with-proper-diving-technique
- HKHF: Human Kinetics, headfirst slide. https://us.humankinetics.com/blogs/excerpt/the-headfirst-slide
- CAT20: Cattuzzo et al. 2020. https://pmc.ncbi.nlm.nih.gov/articles/PMC7460168
- VS88: VanSant 1988, abstract, PMID 3340655.
- KV95: King & VanSant 1995, abstract, PMID 7480125.
- BOL23: Bolton et al. 2023. https://pmc.ncbi.nlm.nih.gov/articles/PMC10605013

**Animation technology**
- EUPH: https://en.wikipedia.org/wiki/Euphoria_(software)
- UEPDA: UE physics-driven animation. https://dev.epicgames.com/documentation/unreal-engine/physics-driven-animation-in-unreal-engine?lang=en-US
- UEFP: UE Foot Placement lock types. https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/AnimationWarpingRuntime/EFootPlacementLockType
- PM: PuppetMaster BehaviourPuppet. http://root-motion.com/puppetmasterdox/html/page10.html
- OD2J: two-joint IK. https://theorangeduck.com/page/simple-two-joint
- THCCD: https://threejs.org/docs/pages/CCDIKSolver.html
- THCAP: https://threejs.org/docs/pages/Capsule.html
- THOCT: https://threejs.org/docs/pages/Octree.html
- VAL21: van den Heuvel et al., "The Right Foot in the Wrong Place", SIGGRAPH Talks 2021. https://history.siggraph.org/wp-content/uploads/2022/06/2021-Talks-Heuvel_The-Right-Foot-in-the-Wrong-Place.pdf
- U4: https://80.lv/articles/gdc-physics-animation-in-uncharted (summary only)

**Motion-capture data**
- CMUR: CMU BVH README. https://raw.githubusercontent.com/sfd158/cmu-mocap/master/READMEFIRST.txt
- CMUI: CMU index. https://raw.githubusercontent.com/sfd158/cmu-mocap/master/cmu-mocap-index-text.txt
- 4TU: https://data.4tu.nl/datasets/0448aab2-3332-449f-a8e2-d208cb58c7df
- 100S: https://www.ianxmason.com/100style
- ZEN: https://zenodo.org/record/8127870
- ACCAD: https://accad.osu.edu/research/motion-lab/system-data
- QUAT: https://quaternius.itch.io/universal-animation-library
- MIXF: https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775
- BNR: https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset (README)
- LAF: https://github.com/ubisoft/ubisoft-laforge-animation-dataset (README)
- ZEG: https://github.com/ubisoft/ubisoft-laforge-ZeroEGGS (README)
- AMASS: https://amass.is.tue.mpg.de/license.html
- SFU: https://mocap.cs.sfu.ca/
- KIT: https://motion-database.humanoids.kit.edu/

---

## 8. Recommended target values for checking a frame sheet

Rig radians follow the conventions in 0.1. **Thigh** means the `hip` channel with an upright root. Key poses are touchdown (TD), mid-stance (MS), toe-off (TO) and mid-swing (SW).

### Sprint at top speed (high school 7–8.5 m/s; elite about 10 m/s)

| Check | Target (degrees or units) | Rig (rad) | Status |
|---|---|---|---|
| Step rate | High school 3.8–4.2 Hz; elite 4.3–4.8 Hz | — | V BIS19, CLA20, NAG14 |
| Step length | High school 1.9–2.05 m; elite 2.1–2.3 m | — | V BIS19, NAG14 |
| Contact / flight | High school 0.12–0.135 / 0.115–0.13 s; elite 0.09–0.107 / 0.11–0.125 s | — | V BIS19, KIV01, NAG14 |
| Both feet off the ground | Every step, about 4 frames at 30 fps | — | V BIS19 |
| Foot ahead of the CM at TD | 0.29–0.31 m | — | V BIS19 |
| Thigh at TD / TO | +29 to +36° / −29° | +0.50 to +0.63 / −0.50 | V CLA20, D BIS19 |
| Thigh, front peak in SW | 60–75° | 1.05–1.31 | V KIV01, CLA25 |
| Thigh, back peak | −22 to −35° | −0.38 to −0.61 | V KIV01, CLA25 |
| Knee at TD | 33–35° | 0.58–0.61 | V BIS19 |
| Shin at TD (`hip − knee`) | about 0° (vertical) | −0.1 to +0.1 | V BIS19 |
| Knee at MS | 40–50° | 0.70–0.87 | U |
| Knee at TO | 18–38° | 0.31–0.66 | V BIS19, KIV01 |
| Knee, peak in SW | 125–140° | 2.18–2.44 | V KIV01 |
| `lean` | 6–14° | 0.10–0.24 | V BIS19, NAG14 |
| `head` | Head level in the world | about −lean | V NAG14 |
| Shoulder swing, total | 118–135° | 2.06–2.36 total | V EAT21 |
| Elbow excursion | 67–84° | 1.17–1.47 | V EAT21 |
| Arm `out` | small; hands at the midline at most | 0.05–0.15 | V EAT21 qualitative, U number |
| `twist` amplitude | ±17–22° | ±0.30–0.39 | V LAN23 (jog-speed data) |
| Root bob, peak to peak | 3–6 cm; low at MS, high in flight | — | D/U |

### Acceleration (steps 1–4)

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Contact / flight | 0.17–0.23 / 0.045–0.06 s | — | V MUR03, BEZ19, WAL21 |
| Step length / rate | about 1.0–1.15 m / 3.3–3.6 Hz | — | V MUR03, BEZ19, D |
| Trunk lean at step 1 | 47–51° for elite from blocks; 30–45° for field athletes standing | 0.82–0.89; 0.52–0.79 | V WAL21; U |
| Shank parallel to the trunk at step 1 | Shank 26–35° from horizontal | `hip − knee` about −0.96 | V WAL21, D |
| Thigh separation at TO of step 1 | about 102° | 1.78 | V WAL21 |
| Foot at TD | under or behind the CM | — | V BEZ19 |
| Stance `out` | 15–20° | 0.26–0.35 | V BEZ19 |
| Speed | 5.4–6.0 m/s at the 3rd toe-off (field athletes) | — | V MUR03 |
| Lean back to the top-speed value | by step 8–12 (team sport); step 14 (sprinter) | — | U; V NAG14 |

### Jog (3–4.5 m/s)

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Steps/min | 171–183 | — | V FUK17 |
| Step length | 1.23–1.48 m | — | V FUK17 |
| Contact / flight | 0.21–0.27 / 0.08–0.12 s | — | D FUK17 + TSA04 |
| Thigh, peak flexion / extension (clinical) | 53–61° / −8 to −12° | 0.92–1.06 / −0.14 to −0.21 | V FUK17 |
| Hip / knee at TD | 27–28° / 15–16° | 0.47–0.49 / 0.25–0.28 | V FEL10 |
| Knee at MS (peak) | 42–43° | 0.73–0.75 | V FEL10 |
| Knee, peak in SW | 109–119° | 1.90–2.08 | V FUK17 |
| Push-off plantarflexion | 20–23° | — (needs an ankle channel) | V FUK17 |
| Root bob | 7.2–7.8 cm, low at 50–57% of stance | — | V TSA04 |
| Pelvis rotation / obliquity range | 16–17° / 15.5–16.5° | ±0.14 / ±0.14 | V KOV25 |
| Elbow | range 39 ± 13°, centred about 90° | 0.68 range around about 1.5 | V WIL24; U centre |
| `lean` | 3–8° | 0.05–0.14 | U |

### Backpedal and shuffle

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Backpedal max speed | 5.1 m/s (70% of forward) | — | V ARA00 |
| Backpedal step / rate | 1.25 m / 4.1 Hz at max | — | V ARA00, D |
| Backpedal contact | about 0.15 s (31% stance) | — | D ARA00 |
| Backpedal ranges | hip 42°, knee 83°, ankle 45° | 0.73, 1.45, 0.79 | V ARA00 |
| Backpedal `lean` | forward, never back | 0.15–0.35 | V SFBP; U number |
| Shuffle | about 2.3 m/s; feet never cross; knees bent | knee 0.5–0.9 | D WHI13; V UVIC; U |

### Ball carry and dribbling

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Carry arm | upper arm near vertical, elbow pinned to the ribs, wrist above the elbow | swing 0–0.2, out ≤ 0.12, elbow 1.9–2.3, swing amplitude ≤ 0.05 | V YFO; U numbers |
| Carry speed cost | 1–2% | — | V BAR15 |
| Dribble touch interval | tight: every 1–2 steps (2.3–3.0 touches/s); open field: every 3–4 steps | — | V ZAG16, BEN26, D |
| Dribble speed cost | 6% lower max velocity; 10–16% slower times | — | V BEN26 |

### Cuts

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Plant contact | 0.16 s at 45°; 0.25–0.31 s at 90°; 0.44–0.52 s at 180° | — | V DOS18 |
| Approach speed | 4.7–5.8 m/s at 45°; 3.8 at 90°; 3.4 at 180° | — | V DOS18 |
| Braking penultimate step | for cuts of 60° or more | — | V DOS18 |
| Trunk tilt into the cut | 10–20° | 0.17–0.35 | U |

### Falls

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Any fall: hand before pelvis | 38–50 ms (range −12 to 175) | — | V HR98, FR07 |
| Any fall: pelvis vertical impact | 2.0–2.75 m/s | — | V VDE14, VDK96 |
| Breakfall arms | about 45° from the body; slap at back contact | `out` about 0.79 | V KOG, USAD, FAD |
| Head in falls | chin tucked; never first to contact | head +0.35–0.7 | V LOC22; U number |
| Dive: flight | 0.35–0.5 s | — | D |
| Dive: contact order | hands and forearms, then chest and thighs together | — | V HKHF, FR07 |
| Dive: slide | about 5–6 m/s² deceleration; 0.5–1.7 m; 0.4–1.0 s | — | V TAY17 μ; D |
| Back fall: first stumble step | about 0.3 s after the push; 1–3 steps | — | V BOL23; U count |
| Back fall: order | pelvis, lower back, upper back with arms slapping | root pitch ≤ 90° | V USAD; U |
| Side fall | trunk 17° from vertical at impact; thigh, hip and trunk together | — | V VDK96, FAD |
| Keeper dive: take-off + dive | 0.22 + 0.96 s | — | V DIP22 |
| Keeper dive: lateral travel / peak CM speed | 1.36–1.54 m / 3.5–4.0 m/s | — | V MON22, DIP22, REB16 |
| Keeper landing order | ankle, calf, thigh, hip, then side of trunk and forearm | — | V HKGK |
| Keeper slide after landing | ≤ 0.1–0.3 m | — | D/U |
| Get-up | 0.9–1.8 s in a game (2.6–3.7 s unhurried); asymmetric | — | U; V CAT20, KV95 |

### Contact reactions

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Stiff arm: order | head (0–80 ms), then shoulders (50–150 ms), then hips (100–250 ms) | head −0.35 to −0.5; lean −0.2 to −0.45 | U |
| Juke defender: wrong-way shift | 12–15 cm; recovery costs one plant of 0.25–0.5 s | — | V BRA12; D DOS18 |

### Ground QA

| Check | Target | Rig (rad) | Status |
|---|---|---|---|
| Penetration limit | lowest capsule point ≥ −1 cm in every frame | — | user note 5 |
| Hover limit when lying | lowest point ≤ 2 cm | — | U |

---

## 9. Final summary

The run looks goofy mainly because `athlete.js` always stands the body on its lower foot. That makes a flight phase impossible. With near-straight knees at the widest split, the body bobs 13 cm jogging and 29 cm sprinting, lowest at the wrong moment.

Real runners:
- bob 7–8 cm jogging and about 3–6 cm sprinting, lowest at mid-stance;
- fly about 0.12 s every step at 7–10 m/s;
- land with the knee bent 33–35° and fold it to 135–140° in swing;
- lean 6–14° at top speed and 47–51° on the first step.

Dives sink because only the feet are tested and reels tip the root about the feet. The fix is a world-space capsule clamp after every pose, plus a ballistic flight and a friction slide (μ about 0.57).

In falls:
- hands land 40–50 ms before the pelvis, arms at 45°, chin tucked;
- the pelvis hits at 2–2.75 m/s;
- keepers land ankle, calf, thigh, hip;
- a stiff-armed defender reacts head, then shoulders, then hips, stumbling about 0.3 s later (unverified).

Use CMU (with acknowledgement), 100STYLE, ACCAD or Quaternius. Avoid LAFAN1, ZeroEGGS, AMASS and SFU.
