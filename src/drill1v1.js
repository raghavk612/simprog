// Playable half-court practice. Owns its renderer/listeners/timers; only kit.finish can report a completed drill.
import { t } from './i18n/index.js';
import { getA11y } from './settings.js';
import { play } from './audio.js';
import { meterAt, sampleAt } from './shotphysics.js';
import { shotFrame, RISE } from './drillshot.js';
import {
  createStage,
  buildGym,
  makeRig,
  makeBall,
  makeRing,
  blob,
  whenFonts,
  reducedMotion,
  poseShot,
  POSE,
  SKINS,
  GOLD,
  v3,
  clamp,
  smooth,
} from './drills3d.js';
import {
  DUEL,
  SKILLS,
  createDuel,
  updateDuel,
  startCharge,
  cancelCharge,
  releaseShot,
  useSkill,
  tryDunk,
  nextPossession,
  pressure,
} from './drillduel.js';

const esc = s =>
  String(s).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const words = key => esc(t(`drill.duel.${key}`));
const movement = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const keysToMove = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};
const keysToSkill = { Digit1: 'crossover', Digit2: 'spin', Digit3: 'stepback' };

export function mountDuel(root, spec, onDone, kit) {
  const timers = kit.bag(),
    reduced = reducedMotion(),
    state = createDuel({ assist: !!getA11y().timingAssist });
  root.innerHTML = `<div class="drill duel-drill d3-drill">${kit.header(spec, 0, 0, DUEL.total, DUEL.need)}
    <div class="d3-stage duel-stage" tabindex="0" role="group" aria-label="${words('goal')}" aria-describedby="duel-help">
      <div class="duel-hud"><span class="duel-possession"></span><strong class="duel-clock"></strong><span class="duel-pressure"></span></div>
      <div class="duel-shot-meter" role="meter" aria-label="${words('charging')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i class="duel-meter-fill"></i><i class="duel-meter-target"></i><b class="duel-meter-cursor"></b></div>
      <div class="d3-banner"></div>
    </div>
    <div class="duel-controls">
      <div class="duel-pad" role="group" aria-label="${words('move')}">${[
        ['up', '↑'],
        ['left', '←'],
        ['down', '↓'],
        ['right', '→'],
      ]
        .map(
          ([dir, arrow]) =>
            `<button type="button" class="secondary duel-direction duel-${dir}" data-duel-move="${dir}" aria-label="${words(dir)}">${arrow}</button>`,
        )
        .join('')}</div>
      <div class="duel-actions">${Object.keys(SKILLS)
        .map(
          (skill, i) =>
            `<button type="button" class="secondary duel-skill" data-duel-skill="${skill}"><kbd>${i + 1}</kbd><span>${words(skill)}</span><small></small></button>`,
        )
        .join('')}
        <button type="button" class="primary duel-shoot"><span>${words('shoot')}</span><kbd>Space</kbd></button>
        <button type="button" class="secondary duel-dunk"><span>${words('dunk')}</span><kbd>E</kbd></button>
      </div>
      <button type="button" class="primary duel-next" hidden>${words('next')}</button>
    </div>
    <p class="duel-help" id="duel-help">${words('touchHelp')}<span class="duel-keyboard-help">${words('controls')}</span></p>
    <p class="drill-msg muted" aria-live="polite">${words('ready')}</p>
  </div>`;
  const $ = selector => root.querySelector(selector),
    host = $('.duel-stage'),
    S = createStage(host, { fov: 46, minAspect: 1.45 });
  if (!S) {
    timers.clear();
    root.innerHTML = '';
    return null;
  }
  whenFonts(S);
  S.canvas.removeAttribute('aria-hidden');
  S.canvas.setAttribute('role', 'img');
  S.canvas.setAttribute('aria-label', t('drill.duel.canvasAria'));
  const gym = buildGym(S),
    shooter = makeRig(S, { number: '2', skin: SKINS[1] }),
    defender = makeRig(S, {
      number: '3',
      skin: SKINS[3],
      jersey: 0xd2d6d3,
      numberBg: '#d2d6d3',
      numberFg: '#342b40',
      name: 'KANGS',
    }),
    ball = makeBall(S),
    ballShadow = blob(S, 1),
    ring = makeRing(S, GOLD, 0.95),
    defenderRing = makeRing(S, 0xffffff, 0.45);
  ring.userData.set(1.08, 1.19);
  defenderRing.userData.set(1.08, 1.16);
  S.camera.position.set(0, 26, 44);
  S.camera.lookAt(0, 3.2, 12);
  S.cast = { shooter, defender, ball };
  S.duel = state; // the same local state shown by the HUD, useful to the existing development scene inspector
  const el = {
    possession: $('.duel-possession'),
    clock: $('.duel-clock'),
    pressure: $('.duel-pressure'),
    meter: $('.duel-shot-meter'),
    fill: $('.duel-meter-fill'),
    cursor: $('.duel-meter-cursor'),
    target: $('.duel-meter-target'),
    banner: $('.d3-banner'),
    message: $('.drill-msg'),
    shoot: $('.duel-shoot'),
    dunk: $('.duel-dunk'),
    next: $('.duel-next'),
    skills: [...root.querySelectorAll('[data-duel-skill]')],
    directions: [...root.querySelectorAll('[data-duel-move]')],
  };
  const sweet = state.assist ? 12 : DUEL.sweet;
  el.target.style.left = `${DUEL.target - sweet}%`;
  el.target.style.width = `${sweet * 2}%`;
  let disposed = false,
    paused = false,
    finished = false,
    renderedOutcome = 0,
    lastStatus = '',
    lastAttempt = null,
    flightLead = 0,
    eventIndex = 0,
    stride = 0,
    defenderStride = 0,
    dribbleTime = 0,
    shootPointer = null,
    chargeFromKey = false;
  const heldKeys = new Set(),
    heldTouches = new Map(),
    listeners = [],
    join = v3(),
    input = { x: 0, z: 0 };
  const on = (node, event, fn, options) => {
    node.addEventListener(event, fn, options);
    listeners.push(() => node.removeEventListener(event, fn, options));
  };
  const message = key => {
    if (lastStatus === key) return;
    lastStatus = key;
    el.message.textContent = t(`drill.duel.${key}`);
  };
  const readInput = () => {
    input.x = input.z = 0;
    for (const code of heldKeys) {
      const dir = movement[keysToMove[code]];
      if (dir) {
        input.x += dir[0];
        input.z += dir[1];
      }
    }
    for (const name of heldTouches.values()) {
      input.x += movement[name][0];
      input.z += movement[name][1];
    }
    input.x = clamp(input.x, -1, 1);
    input.z = clamp(input.z, -1, 1);
    return input;
  };
  const clearInput = () => {
    heldKeys.clear();
    heldTouches.clear();
    shootPointer = null;
    chargeFromKey = false;
    cancelCharge(state);
    el.directions.forEach(b => b.classList.remove('pressed'));
  };
  const skill = name => {
    readInput();
    if (useSkill(state, name, input.x)) {
      message(name);
      play('select');
    }
  };
  const dunk = () => {
    const result = tryDunk(state);
    if (result === 'range') message('dunkRange');
    else if (result === 'guarded') message('dunkGuarded');
    else if (result === 'ok') {
      message('dunk');
      play('select');
    }
  };
  const next = () => {
    if (!nextPossession(state)) return;
    clearInput();
    lastAttempt = null;
    el.banner.className = 'd3-banner';
    message('ready');
    host.focus({ preventScroll: true });
  };
  for (const button of el.directions) {
    on(button, 'pointerdown', e => {
      if (e.button > 0 || !['play', 'charge'].includes(state.phase)) return;
      e.preventDefault();
      button.setPointerCapture?.(e.pointerId);
      heldTouches.set(e.pointerId, button.dataset.duelMove);
      button.classList.add('pressed');
    });
    const up = e => {
      heldTouches.delete(e.pointerId);
      button.classList.remove('pressed');
    };
    on(button, 'pointerup', up);
    on(button, 'pointercancel', up);
    on(button, 'lostpointercapture', up);
    // Keyboard/switch users can also hold the focused direction button.
    on(button, 'keydown', e => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      heldTouches.set('keyboard-pad', button.dataset.duelMove);
    });
    on(button, 'keyup', e => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        heldTouches.delete('keyboard-pad');
      }
    });
    on(button, 'blur', () => heldTouches.delete('keyboard-pad'));
  }
  el.skills.forEach(button => on(button, 'click', () => skill(button.dataset.duelSkill)));
  on(el.dunk, 'click', dunk);
  on(el.next, 'click', next);
  on(el.shoot, 'pointerdown', e => {
    if (e.button > 0 || !startCharge(state)) return;
    e.preventDefault();
    shootPointer = e.pointerId;
    el.shoot.setPointerCapture?.(e.pointerId);
    message('charging');
  });
  on(el.shoot, 'pointerup', e => {
    if (shootPointer !== e.pointerId) return;
    e.preventDefault();
    shootPointer = null;
    releaseShot(state);
  });
  const cancelPointer = e => {
    if (shootPointer !== e.pointerId) return;
    shootPointer = null;
    cancelCharge(state);
  };
  on(el.shoot, 'pointercancel', cancelPointer);
  on(el.shoot, 'lostpointercapture', cancelPointer);
  on(el.shoot, 'click', e => {
    // A synthetic activation (screen reader/switch) toggles hold/release. Physical pointer and keyboard have their own lifecycle.
    if (e.detail || chargeFromKey) return;
    if (state.phase === 'charge') releaseShot(state);
    else if (startCharge(state)) message('charging');
  });
  const foreign = target =>
    target?.closest?.('input,select,textarea,a,summary') ||
    (target?.closest?.('button') && !root.contains(target));
  on(
    window,
    'keydown',
    e => {
      if (disposed || paused || !root.isConnected || foreign(e.target) || e.altKey || e.ctrlKey || e.metaKey)
        return;
      const action = keysToSkill[e.code],
        moving = keysToMove[e.code],
        shooting = e.code === 'Space' || (e.code === 'Enter' && e.target === el.shoot);
      if (shooting && e.target?.closest?.('button') && e.target !== el.shoot) return;
      if (!action && !moving && !shooting && e.code !== 'KeyE') return;
      e.preventDefault();
      e.stopPropagation();
      if (moving) heldKeys.add(e.code);
      else if (!e.repeat && action) skill(action);
      else if (!e.repeat && e.code === 'KeyE') dunk();
      else if (!e.repeat && shooting && startCharge(state)) {
        chargeFromKey = true;
        message('charging');
      }
    },
    true,
  );
  on(
    window,
    'keyup',
    e => {
      if (heldKeys.delete(e.code)) {
        e.preventDefault();
        e.stopPropagation();
      }
      if ((e.code === 'Space' || e.code === 'Enter') && chargeFromKey) {
        e.preventDefault();
        e.stopPropagation();
        chargeFromKey = false;
        releaseShot(state);
      }
    },
    true,
  );
  on(window, 'blur', () => {
    paused = true;
    clearInput();
  });
  on(window, 'focus', () => {
    paused = false;
  });
  on(document, 'visibilitychange', () => {
    paused = document.hidden;
    clearInput();
  });
  on(host, 'contextmenu', e => e.preventDefault());
  S.canvas.style.touchAction = 'none';
  for (const button of [...el.directions, el.shoot]) button.style.touchAction = 'none';

  function drawDribble() {
    const p = state.player,
      speed = Math.hypot(p.vx, p.vz),
      baseYaw = Math.atan2(-p.x, -p.z),
      sk = state.skill,
      turn = sk?.name === 'spin' ? sk.side * Math.PI * 2 * smooth(sk.age / sk.duration) : 0,
      yaw = baseYaw + turn,
      bounce = Math.abs(Math.cos(dribbleTime * 7.4)),
      hand = sk?.name === 'crossover' ? p.hand * (smooth(sk.age / sk.duration) * 2 - 1) : p.hand,
      localX = -hand * 1.05,
      localZ = 0.8,
      f = shotFrame(-1, { crouch: 0.12, figure: !shooter.athlete });
    f.held = false;
    f.pivot = [0, 0, 0];
    const swing = Math.sin(stride) * Math.min(0.42, speed / 18);
    f.body = {
      ...f.body,
      plantShot: false,
      lean: 0.12,
      hip: [-0.22 + swing, -0.22 - swing],
      knee: [0.44 + Math.max(0, -swing), 0.44 + Math.max(0, swing)],
    };
    const dribbling = {
        p: [localX, -1.75 + bounce * 0.17, localZ],
        pole: [Math.sign(localX) * 0.45, -0.8, 0.4],
        flex: 0.2 - bounce * 0.2,
        pron: 0,
        grip: 0.22,
        on: false,
        pv: 0,
      },
      off = {
        p: [-Math.sign(localX) * 0.9, -1.65, 0.3],
        pole: [-Math.sign(localX) * 0.7, -0.6, 0.45],
        flex: 0,
        pron: 0,
        grip: 0.18,
        on: false,
        pv: 0,
      };
    f.R = localX < 0 ? dribbling : off;
    f.L = localX < 0 ? off : dribbling;
    shooter.place(p.x, p.z, yaw);
    poseShot(shooter, f, ball);
    ball.position.set(
      p.x + localX * Math.cos(yaw) + localZ * Math.sin(yaw),
      0.42 + bounce * 2.8,
      p.z - localX * Math.sin(yaw) + localZ * Math.cos(yaw),
    );
    ball.rotation.x = -dribbleTime * 5;
  }
  function drawDunk(a, held) {
    const k = smooth(clamp(a.age / DUEL.dunkRelease, 0, 1)),
      x = a.spot.x * (1 - k),
      z = a.spot.z + (1.15 - a.spot.z) * k,
      yaw = Math.atan2(-a.spot.x, -a.spot.z),
      progress = clamp(a.age / 0.94, 0, 1),
      f = shotFrame(
        held
          ? Math.min(RISE - 1e-4, (a.age / DUEL.dunkRelease) * RISE)
          : RISE + Math.max(0, a.age - DUEL.dunkRelease),
        { c0: 0.6, figure: !shooter.athlete },
      );
    f.body.y = Math.sin(Math.PI * progress) * 3.1;
    shooter.place(x, z, yaw);
    poseShot(shooter, f, ball);
  }
  function drawAttempt(a, now) {
    const yaw = Math.atan2(-a.spot.x, -a.spot.z);
    if (!a.result) {
      if (a.kind === 'dunk') drawDunk(a, true);
      else {
        shooter.place(a.spot.x, a.spot.z, yaw);
        poseShot(shooter, shotFrame(a.age, { c0: a.crouch, figure: !shooter.athlete }), ball);
      }
      return;
    }
    if (lastAttempt !== a) {
      lastAttempt = a;
      eventIndex = 0;
      if (a.kind === 'dunk') drawDunk({ ...a, age: a.releaseAt }, true);
      else {
        shooter.place(a.spot.x, a.spot.z, yaw);
        poseShot(shooter, shotFrame(RISE - 1e-4, { c0: a.crouch, figure: !shooter.athlete }), ball);
      }
      flightLead = 0;
      if (a.kind === 'shot') {
        let best = Infinity;
        for (let tt = 0; tt < 0.12; tt += 1 / 240) {
          const q = sampleAt(a.result.path, tt),
            dist = Math.hypot(q.x - ball.position.x, q.y - ball.position.y, q.z - ball.position.z);
          if (dist < best) {
            best = dist;
            flightLead = tt;
          }
        }
      }
      const start = sampleAt(a.result.path, flightLead);
      join.set(ball.position.x - start.x, ball.position.y - start.y, ball.position.z - start.z);
    }
    if (a.kind === 'dunk') drawDunk(a, false);
    else {
      shooter.place(a.spot.x, a.spot.z, yaw);
      poseShot(shooter, shotFrame(a.age, { c0: a.crouch, figure: !shooter.athlete }), ball);
    }
    const elapsed = Math.max(0, a.age - a.releaseAt),
      flight = elapsed + flightLead,
      q = sampleAt(a.result.path, Math.min(flight, a.result.flight)),
      bridge = 1 - smooth(elapsed / (a.kind === 'dunk' ? 0.085 : 0.14));
    ball.position.set(q.x + join.x * bridge, q.y + join.y * bridge, q.z + join.z * bridge);
    ball.rotation.x = -elapsed * 10;
    while (eventIndex < a.result.events.length && a.result.events[eventIndex].t <= flight) {
      const ev = a.result.events[eventIndex++];
      if (ev.type === 'net') {
        play('swish');
        gym.net.kick(now, 1);
        if (a.kind === 'dunk' && !reduced) gym.rattle(now, 1.1);
      } else if (ev.type === 'rim' || ev.type === 'board') {
        play('rim');
        if (!reduced) gym.rattle(now, 0.6);
      }
    }
  }
  function drawDefender() {
    const p = state.player,
      d = state.defender,
      a = state.attempt,
      contest =
        (state.phase === 'shot' || state.phase === 'dunk') &&
        a &&
        a.age < a.releaseAt + 0.4 &&
        Math.hypot(p.x - d.x, p.z - d.z) < 5,
      step = Math.sin(defenderStride) * Math.min(0.22, Math.hypot(d.vx, d.vz) / 30),
      pose = { ...(contest ? POSE.contest : POSE.stance) };
    pose.hip = [pose.hip[0] + step, pose.hip[1] - step];
    pose.knee = [pose.knee[0] + Math.max(0, -step), pose.knee[1] + Math.max(0, step)];
    pose.y = contest ? Math.sin(clamp(a.age / (a.releaseAt + 0.4), 0, 1) * Math.PI) * 0.8 : 0;
    defender.place(d.x, d.z, Math.atan2(p.x - d.x, p.z - d.z));
    defender.pose(pose);
  }
  function hud() {
    const live = state.phase === 'play' || state.phase === 'charge',
      charging = state.phase === 'charge',
      open = pressure(state) < 0.35,
      meter = charging ? meterAt(state.charge) : (state.attempt?.meter ?? 0);
    host.dataset.duelPhase = state.phase;
    host.dataset.duelOpen = String(open);
    el.possession.textContent = t('drill.duel.possession', { n: state.possession + 1, total: DUEL.total });
    el.clock.textContent = t('drill.duel.clock', { seconds: Math.ceil(state.clock) });
    el.pressure.textContent = t(open ? 'drill.duel.open' : 'drill.duel.guarded');
    el.pressure.classList.toggle('open', open);
    el.meter.classList.toggle('live', charging);
    el.meter.setAttribute('aria-valuenow', String(Math.round(meter)));
    el.fill.style.width = `${meter}%`;
    el.cursor.style.left = `${meter}%`;
    el.shoot.disabled = !live || !!state.skill;
    el.shoot.querySelector('span').textContent = charging ? t('drill.release') : t('drill.duel.shoot');
    el.dunk.disabled = state.phase !== 'play' || !!state.skill;
    el.dunk.classList.toggle(
      'ready',
      state.phase === 'play' &&
        Math.hypot(state.player.x, state.player.z) <= DUEL.dunkRange &&
        pressure(state) <= 0.55,
    );
    el.next.hidden = state.phase !== 'result';
    for (const b of el.skills) {
      const remaining = state.cooldowns[b.dataset.duelSkill];
      b.disabled = state.phase !== 'play' || !!state.skill || remaining > 0;
      b.querySelector('small').textContent =
        remaining > 0 ? t('drill.duel.clock', { seconds: Math.ceil(remaining) }) : '';
    }
    if (state.outcomes.length !== renderedOutcome) {
      renderedOutcome = state.outcomes.length;
      const h = $('.drill-head');
      if (h)
        h.outerHTML = kit.header(spec, state.made, renderedOutcome, DUEL.total, DUEL.need, state.outcomes);
      const key =
        state.result.reason === 'timeout'
          ? 'timeout'
          : state.result.reason === 'blocked'
            ? 'blocked'
            : state.result.made
              ? 'made'
              : 'missed';
      el.banner.className = `d3-banner show ${state.result.made ? 'ok' : 'bad'}`;
      el.banner.textContent = t(`drill.duel.${key}`);
      message(key);
      clearInput();
      if (state.phase === 'complete' && !finished) {
        finished = true;
        timers.later(() => {
          if (!disposed) kit.finish(root, spec, state.made, DUEL.total, DUEL.need, onDone);
        }, 1300);
      }
    }
  }
  S.ticks.push((now, dt) => {
    if (disposed || paused || document.hidden) return;
    readInput();
    updateDuel(state, input, dt);
    if (!reduced || state.skill || Math.hypot(state.player.vx, state.player.vz) > 0.05) dribbleTime += dt;
    // A narrow screen follows the handler laterally; the rim and defender remain in view without shrinking both
    // athletes to dots. This is direct navigation, with no orbit, shake or eased camera motion in reduced mode.
    const narrow = clamp((2.1 - S.size.w / S.size.h) / 0.8, 0, 1),
      cameraX = state.player.x * 0.62 * narrow;
    S.camera.position.x = cameraX;
    S.camera.lookAt(cameraX, 3.2, 12);
    stride += Math.hypot(state.player.vx, state.player.vz) * dt * 1.25;
    defenderStride += Math.hypot(state.defender.vx, state.defender.vz) * dt * 1.35;
    if (state.attempt) drawAttempt(state.attempt, now);
    else if (state.phase === 'charge') {
      shooter.place(state.player.x, state.player.z, Math.atan2(-state.player.x, -state.player.z));
      poseShot(
        shooter,
        shotFrame(-1, { crouch: smooth(state.charge / 0.5), figure: !shooter.athlete }),
        ball,
      );
    } else drawDribble();
    drawDefender();
    ring.position.set(shooter.root.position.x, 0, shooter.root.position.z);
    defenderRing.position.set(state.defender.x, 0, state.defender.z);
    ballShadow.position.set(ball.position.x, 0.05, ball.position.z);
    ballShadow.visible = !S.profile.shadows;
    ballShadow.scale.setScalar(1.1 - clamp(ball.position.y / 20, 0, 0.6));
    gym.update(now);
    hud();
  });
  hud();
  host.focus({ preventScroll: true });
  return () => {
    if (disposed) return;
    disposed = true;
    timers.clear();
    clearInput();
    listeners.forEach(remove => remove());
    S.dispose();
  };
}
