// A playable drill on the page (football's and soccer's): the run (./run.js) drawn in 3D on the sport's practice
// ground (../<sport>/drills/scenes.js), with a pointer, a finger, the keys and the buttons under it. Prep mounts it in
// the run's dialog as it mounts one of basketball's drills (ui/screens/prep.js nextDrill): mountDrill3d(root, drill,
// onDone) returns its teardown, and onDone gets the drill's result ({ passed, perfect, made, total }) or AUTO, the
// coach having chosen to run the session as planned.
//
// It returns null where the drill cannot be played: with reduced motion (nothing may move, and every drill is
// movement) and where WebGL is refused; Prep then runs the session as planned. A context lost mid-drill does the same.
//
// It opens on a card with the two ways on: Play the drill, or Run as planned. Playing: the pointer (or a finger)
// aims, a press plays; the arrow keys aim and Space or Enter plays; the buttons under the picture do the same.
// Settings' timing assist slows a drill and gives it more room; Low graphics draws it without shadows at the
// screen's own pixels. A frame that took long (a hidden tab) counts as a short one, so nothing is missed unseen.
import * as THREE from 'three';
import { t, tu, formatNumber } from '../../i18n/index.js';
import { getA11y } from '../../settings.js';
import { play } from '../../audio.js';
import { esc } from '../../ui/html.js';
import { reducedMotion } from '../../ui/uiMotion.js';
import { pixelRatioFor } from '../stage/controller.js';
import { AUTO, startRun, tick, aimAt, pointerAims, setAim, nudge, press, scoreOf, resultOf } from './run.js';

const MAX_FRAME_S = 0.05;
const KEYS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });
const PLAY_KEYS = [' ', 'Enter'];
const UP_AXIS = new THREE.Vector3(0, 1, 0),
  X_AXIS = new THREE.Vector3(1, 0, 0);

const pct = v => `${Math.round(Math.min(1, Math.max(0, v)) * 1000) / 10}%`;

function headHtml(words, score, run) {
  const at = run.phase === 'done' ? run.game.reps : run.i,
    pips = Array.from({ length: score.total }, (_, k) => {
      const made = run.outcomes[k]?.made;
      if (made === undefined) return `<i class="${k === at ? 'current' : ''}"></i>`;
      return `<i class="done ${made ? 'hit' : 'miss'}">${made ? '✓' : '×'}</i>`;
    }).join(''),
    n = formatNumber;
  return `<div class="drill-heading"><span class="eyebrow">${tu('drill.skillCheck')}</span><h3 id="drill-title">${esc(t(`${words}.name`))}</h3><p>${esc(t(`${words}.goal`, { need: n(score.need), total: n(score.total) }))}</p></div><div class="drill-score"><div class="drill-score-count"><b>${n(score.made)}</b><span>${esc(t('drill.madeNeed', { n: n(score.need) }))}</span></div><div class="drill-progress"><span class="drill-attempts">${esc(t('drill.attempts'))} <strong>${n(run.outcomes.length)} / ${n(score.total)}</strong></span><div class="drill-pips" aria-hidden="true">${pips}</div></div></div>`;
}
const meterHtml = m =>
  `<div class="sdr-meter sdr-meter-${m.kind}" data-meter="${m.id}"><span>${esc(t(`sportDrills.meter.${m.id}`))}</span><div class="sdr-track"><i class="sdr-zone"></i><i class="sdr-mark"></i></div></div>`;
const buttonsHtml = (words, game) =>
  (game.buttons ?? (game.steps === 0 ? [] : [{ id: 'go' }]))
    .map(
      (b, i) =>
        `<button type="button" class="secondary sdr-go" data-go="${i}">${esc(t(b.id === 'go' ? `${words}.go` : `sportDrills.${b.id}`))}</button>`,
    )
    .join('');

/**
 * Mounts `game` (a sport's drill model) in `root`, drawn by `scene` (its scenes.js builder).
 * @param {Element} root
 * @param {{ game: object, scene: (opts: { low: boolean }) => object }} drill
 * @param {(result: { passed: boolean, perfect: boolean, made: number, total: number, skipped?: boolean }) => void} onDone
 * @returns {(() => void) | null} the teardown, or null where the drill cannot be played
 */
export function mountDrill3d(root, { game, scene: buildScene }, onDone) {
  const doc = root.ownerDocument,
    win = doc.defaultView,
    a11y = getA11y(),
    low = a11y.graphics === 'low',
    words = `sportDrills.${game.id}`;
  if (a11y.reducedMotion || reducedMotion(doc)) return null;
  let renderer, view;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' });
    view = buildScene({ low });
  } catch (err) {
    console.warn('the 3D drill is unavailable; the session runs as planned', err);
    renderer?.dispose();
    return null;
  }
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  view.space.traverse(o => {
    if (o.name === 'blob') o.visible = low;
  });

  let run = startRun(game, { assist: !!a11y.timingAssist });
  root.closest('dialog')?.setAttribute('aria-labelledby', 'drill-title');
  root.innerHTML = `<div class="drill sdr sdr-${game.id}"><div class="drill-head"></div><div class="sdr-stage"><div class="sdr-hud"><p class="sdr-call" role="status"></p><div class="sdr-meters"></div></div><div class="sdr-intro"><p>${esc(t(`${words}.how`))}</p><p class="sdr-note">${esc(t('sportDrills.autoNote'))}</p><div class="sdr-choice"><button type="button" class="primary sdr-play">${esc(t('sportDrills.play'))}</button><button type="button" class="secondary sdr-auto">${esc(t('sportDrills.auto'))}</button></div></div></div><div class="sdr-foot" hidden><p class="sdr-keys">${esc(t(`${words}.keys`))}</p><div class="sdr-actions">${buttonsHtml(words, game)}<button type="button" class="secondary sdr-auto">${esc(t('sportDrills.auto'))}</button></div></div></div>`;
  const $ = selector => root.querySelector(selector),
    box = $('.sdr'),
    head = $('.drill-head'),
    stage = $('.sdr-stage'),
    call = $('.sdr-call'),
    metersEl = $('.sdr-meters'),
    intro = $('.sdr-intro'),
    foot = $('.sdr-foot'),
    canvas = renderer.domElement;
  canvas.className = 'sdr-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', t(`${words}.scene`));
  stage.prepend(canvas);

  let started = false,
    closed = false,
    raf = 0,
    last = 0,
    clock = 0, // the scene's own time, for the poses that breathe
    size = { width: 0, height: 0 },
    holding = false,
    drawn = 0,
    metersFor = -1;

  // ---- What the page shows of the run ----

  function showHead() {
    const score = scoreOf(run);
    head.innerHTML = headHtml(words, score, run);
    Object.assign(box.dataset, {
      phase: started ? run.phase : 'intro',
      rep: String(run.i + 1),
      made: String(score.made),
      last: run.outcomes.at(-1)?.kind ?? '',
    });
  }
  function say(text, tone = '') {
    if (call.textContent !== text) call.textContent = text;
    call.dataset.tone = tone;
  }
  function showCall() {
    if (!started) return say('');
    if (run.phase === 'set')
      return say(t('sportDrills.rep', { n: formatNumber(run.i + 1), total: formatNumber(game.reps) }));
    if (run.phase === 'aim') return say(t(`${words}.tip`));
    if (run.phase === 'result') say(t(`${words}.said.${run.shot.kind}`), run.shot.made ? 'hit' : 'miss');
  }
  function showMeters() {
    if (!game.meters) return;
    const list = game.meters(run.layout, run.steps, run.play);
    if (metersFor !== run.i) {
      metersFor = run.i;
      metersEl.innerHTML = list.map(meterHtml).join('');
      list.forEach((m, k) => {
        const zone = metersEl.children[k].querySelector('.sdr-zone'),
          [from, to] = m.kind === 'needle' ? m.zone.map(v => (v + 1) / 2) : m.zone;
        zone.style.left = pct(from);
        zone.style.width = pct(to - from);
      });
    }
    list.forEach((m, k) => {
      const el = metersEl.children[k],
        mark = el.querySelector('.sdr-mark');
      el.dataset.live = String(!!m.live && run.phase === 'aim');
      if (m.kind === 'needle') mark.style.left = pct((m.value + 1) / 2);
      else mark.style.width = pct(m.value);
    });
  }
  // The run moved on: the page follows, and a finished drill hands its result over.
  function change(to) {
    const before = run;
    run = to;
    if (run === before || (run.phase === before.phase && run.i === before.i && run.steps === before.steps))
      return;
    showHead();
    showCall();
    if (run.phase === 'result' && before.phase !== 'result') play(run.shot.made ? 'confirm' : 'error');
    if (run.phase === 'done') finish(resultOf(run));
  }
  function finish(result) {
    if (closed) return;
    stop();
    onDone(result);
  }

  // ---- The picture ----

  function draw(dt) {
    const width = stage.clientWidth,
      height = stage.clientHeight;
    if (width < 2 || height < 2) return;
    if (width !== size.width || height !== size.height) {
      size = { width, height };
      renderer.setPixelRatio(pixelRatioFor(width, height, win.devicePixelRatio, low));
      renderer.setSize(width, height, false);
    }
    clock += dt;
    view.frame(run, { t: clock, dt });
    view.view(view.eye(height > width * 1.05, run), width, height);
    renderer.render(view.scene, view.camera);
    drawn += 1;
    if (drawn === 1 || drawn % 30 === 0) canvas.dataset.frames = String(drawn);
  }
  function frame(now) {
    raf = win.requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME_S, Math.max(0, (now - last) / 1000));
    last = now;
    if (started) change(tick(run, dt));
    if (closed) return;
    showMeters();
    draw(dt);
  }

  // ---- Aiming and playing ----

  const ray = new THREE.Raycaster(),
    plane = new THREE.Plane(),
    spot = new THREE.Vector3();
  // The point of the drill's surface (its grass, or its goal's plane) under a pointer, in the drill's own space.
  function pointUnder(e) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((e.clientY - rect.top) / rect.height) * 2,
      },
      view.camera,
    );
    if (game.surface === 'goal') plane.set(X_AXIS, -view.space.position.x);
    else plane.set(UP_AXIS, 0);
    if (!ray.ray.intersectPlane(plane, spot)) return null;
    const p = view.space.worldToLocal(spot);
    return { x: p.x, y: p.y, z: p.z };
  }
  // Where an aim is on the page (the browser scenarios press there): [clientX, clientY].
  function clientOf(aim) {
    const rect = canvas.getBoundingClientRect(),
      local =
        game.surface === 'goal'
          ? spot.set(0, aim.y ?? 1, aim.z ?? 0)
          : spot.set(aim.x ?? 1, 0, aim.z ?? (aim.side ?? 0) * 2);
    view.space.localToWorld(local).project(view.camera);
    return [rect.left + ((local.x + 1) / 2) * rect.width, rect.top + ((1 - local.y) / 2) * rect.height];
  }
  const aimWith = e => {
    const point = pointUnder(e);
    if (point) change(aimAt(run, point));
  };
  function go() {
    if (!started) return;
    if (run.phase === 'aim' && run.steps.length < (game.steps ?? 1)) play('select');
    change(press(run));
  }
  function onDown(e) {
    if (e.button > 0 || !started) return; // the main button, a finger or a pen
    canvas.setPointerCapture?.(e.pointerId);
    canvas.focus({ preventScroll: true });
    aimWith(e);
    // A press that aims is dragged and plays as it lifts. One that is held plays as it comes down and again as it
    // lifts, and one with nothing to aim (a kick, read off a moving needle) as it comes down and no more: the moment
    // is the finger's landing, as it is a key's and a button's, not however long the tap took to lift.
    const aims = pointerAims(run);
    holding = aims || !!game.hold;
    if (game.hold || !aims) go();
    e.preventDefault();
  }
  function onMove(e) {
    if (started && (holding || e.pointerType === 'mouse')) aimWith(e);
  }
  function onUp(e) {
    if (!holding) return;
    holding = false;
    aimWith(e);
    go();
  }
  const onCancel = () => {
    holding = false;
  };
  const ownKeys = e => e.target.closest?.('.sdr-auto, .sdr-play');
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !started || ownKeys(e)) return;
    const step = KEYS[e.key],
      plays = PLAY_KEYS.includes(e.key);
    if (!step && !plays) return;
    e.preventDefault();
    e.stopPropagation(); // the page's own keys (Space, the arrows) are not the drill's
    const side = e.target.closest?.('[data-go]');
    if (plays && side) aimButton(side);
    if (step) {
      change(nudge(run, ...step));
      if (game.keyGo && step[0]) go();
    } else if (!e.repeat) go();
  }
  function onKeyUp(e) {
    if (!game.hold || !PLAY_KEYS.includes(e.key) || !started || ownKeys(e)) return;
    e.preventDefault();
    go();
  }
  // a button that is also a choice (a side) aims before it plays
  function aimButton(button) {
    const aim = game.buttons?.[Number(button.dataset.go)]?.aim;
    if (aim) change(setAim(run, aim));
  }
  function onButtonDown(e) {
    if (e.button > 0) return;
    aimButton(e.currentTarget);
    go();
    e.preventDefault(); // the canvas keeps the keys
  }
  const onButtonUp = () => {
    if (game.hold && run.steps.length === 1) go();
  };
  function begin() {
    started = true;
    intro.hidden = true;
    foot.hidden = false;
    showHead();
    showCall();
    canvas.focus({ preventScroll: true });
  }
  const auto = () => finish(AUTO);
  const lost = e => {
    e.preventDefault();
    auto();
  };

  const listeners = [
    [canvas, 'pointerdown', onDown],
    [canvas, 'pointermove', onMove],
    [canvas, 'pointerup', onUp],
    [canvas, 'pointercancel', onCancel],
    [canvas, 'webglcontextlost', lost],
    [box, 'keydown', onKey],
    [box, 'keyup', onKeyUp],
    [$('.sdr-play'), 'click', begin],
    ...[...root.querySelectorAll('.sdr-auto')].map(b => [b, 'click', auto]),
    ...[...root.querySelectorAll('[data-go]')].flatMap(b => [
      [b, 'pointerdown', onButtonDown],
      [b, 'pointerup', onButtonUp],
      [b, 'pointerleave', onButtonUp],
    ]),
  ];
  function stop() {
    if (closed) return;
    closed = true;
    win.cancelAnimationFrame(raf);
    for (const [el, type, fn] of listeners) el.removeEventListener(type, fn);
    delete box.drill;
    renderer.dispose();
    renderer.forceContextLoss();
  }

  for (const [el, type, fn] of listeners) el.addEventListener(type, fn);
  /* For the browser scenarios (scripts/e2e/sportDrills.mjs): the run as it stands, a way to make the attempt and
     where on the page its aim is. */
  box.drill = {
    state: () => ({
      phase: run.phase,
      rep: run.i,
      play: run.play,
      steps: run.steps.length,
      pressed: [...run.steps],
      kinds: run.outcomes.map(o => o.kind),
      started,
      frames: drawn,
    }),
    plan() {
      const plan = game.solve(run.layout);
      return plan && { at: plan.at, from: plan.from ?? 0, point: clientOf(plan.aim), aim: plan.aim };
    },
    clientOf,
  };
  showHead();
  showCall();
  last = win.performance.now();
  draw(0);
  raf = win.requestAnimationFrame(frame);
  $('.sdr-play').focus({ preventScroll: true });
  return stop;
}
