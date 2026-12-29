// The stage's renderer and its place on the page. shell.js render() rebuilds the page's markup after every change, so
// after each one sync() looks for where a scene belongs (a slot, or the sport's field backdrop), moves the one canvas
// there and draws. One WebGL renderer serves every scene of the sport; a scene is built the first time it is shown.
//
// It draws only while it can be seen: not in a hidden tab, not scrolled out of view, not at no size (high contrast
// hides the art it stands in). Reduce motion and Low graphics get one still frame, drawn again when the size changes.
// Where WebGL is refused, or its context is lost, nothing is added and the flat art under the canvas stays: the canvas
// covers it (css/sportstage.css .st3d-on) only once a frame has been drawn.
import * as THREE from 'three';
import { getA11y, onSettingsChange } from '../../settings.js';
import { forgetShapes } from './athlete.js';
import { forgetNumbers, repaintNumbers } from './kit.js';
import { athleteModel, forgetAthletes } from './model.js';
import { displayFontReady } from './textures.js';

export const SLOT = '[data-st3d]';
export const FIELD = '.sport-field';
const ON = 'st3d-on';
const MAX_PIXELS = 2_600_000; // a 4K window is drawn at a lower ratio instead of four times the work
const MAX_STEP_S = 0.05; // a frame after a pause never jumps the scene
const EXPOSURE = 1.16; // the tone mapping's exposure: a floodlit field, not a dim one
const REPORT_EVERY = 60; // frames between the counts written for the browser checks

/** Where a scene belongs in `root`: a slot first (a hub's panel, a page's header), else the field backdrop, but never
 *  the Home screen's, whose panels cover it. null when the page has neither. */
export function pickTarget(root) {
  return root.querySelector(SLOT) ?? root.querySelector(`${FIELD}:not(.hub-arena)`) ?? null;
}
/** How a target frames its scene: `kind` (which scene), `place` (how it sits on the page) and where the action should
 *  fall in it, 0 to 1 across and down (the title's menu covers its left on a laptop and its foot on a phone). */
export function shotOf({ slot = '', classes = [], mode = 'full', portrait = false }) {
  if (slot) return { kind: slot, place: 'panel', focus: [0.5, 0.5] };
  if (classes.includes('title-arena'))
    return {
      kind: 'field',
      place: 'title',
      focus: mode === 'full' ? [0.7, 0.5] : portrait ? [0.5, 0.3] : [0.68, 0.45],
    };
  return { kind: 'field', place: classes.includes('home-arena') ? 'strip' : 'page', focus: [0.5, 0.5] };
}
/** The drawing buffer's pixels per CSS pixel for a canvas of `width` x `height`. */
export function pixelRatioFor(width, height, device = 1, low = false) {
  const wanted = low ? 1 : Math.min(device, 2);
  return Math.max(0.5, Math.min(wanted, Math.sqrt(MAX_PIXELS / Math.max(1, width * height))));
}

/** Frees what a scene holds on the graphics card: every geometry, material and texture under `root`, each once. A
 *  freed one that is drawn again is simply sent again, so shared ones are safe to free. */
export function disposeScene(root) {
  const seen = new Set(),
    free = thing => {
      if (!thing || seen.has(thing) || typeof thing.dispose !== 'function') return;
      seen.add(thing);
      thing.dispose();
    };
  const freeMaterial = material => {
    for (const value of Object.values(material)) if (value?.isTexture) free(value);
    free(material);
  };
  root.traverse(o => {
    free(o.geometry);
    for (const material of [o.material].flat()) if (material) freeMaterial(material);
    free(o.skeleton);
    free(o.shadow?.map);
  });
  if (root.background?.isTexture) free(root.background);
  if (root.environment?.isTexture) free(root.environment);
}

const systemReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A sport's stage. `build(kind)` makes a scene: { scene, camera, frame(view), setContext?(ctx), repaint?() }, where
 * frame is given { t, dt, width, height, shot, still, low } and places everything for that moment.
 * `prepare()` may return a promise of what the scenes need first (the athletes' model): no scene is built until it
 * settles, and the flat art shows meanwhile.
 * @returns {{ sync: (root: Element, ctx: object) => void, release: () => void }}
 */
export function createStage({ sport, build, prepare, exposure = EXPOSURE }) {
  let renderer = null,
    canvas = null,
    failed = false,
    lost = false,
    target = null,
    active = null,
    shot = null,
    context = {},
    raf = 0,
    last = 0,
    onScreen = true,
    drawn = 0,
    listening = false,
    page = null, // the page's root, as the last sync gave it
    building = 0, // a scene's build waiting for the page to paint
    prepared = prepare ? null : true; // null: not asked yet; a promise: waiting; true: the scenes may be built
  const scenes = new Map();
  let sizes = null, // the page's observers and listeners, made with the renderer: importing this needs no page
    sight = null;

  function start() {
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      failed = true;
      return false;
    }
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = exposure;
    sizes ??= new ResizeObserver(() => draw());
    sight ??= new IntersectionObserver(entries => {
      onScreen = entries.at(-1).isIntersecting;
      wake();
    });
    if (!listening) {
      listening = true;
      document.addEventListener('visibilitychange', wake);
      onSettingsChange(() => {
        if (target) wake();
      });
    }
    canvas = renderer.domElement;
    canvas.className = 'st3d';
    canvas.dataset.sport = sport;
    canvas.setAttribute('aria-hidden', 'true');
    const own = canvas; // a renderer given back (release) loses its context too: not this one's business
    canvas.addEventListener('webglcontextlost', e => {
      if (canvas !== own) return;
      e.preventDefault(); // so the browser may give it back
      lost = true;
      target?.classList.remove(ON);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (canvas !== own) return;
      lost = false;
      wake();
    });
    displayFontReady().then(() => {
      repaintNumbers();
      scenes.forEach(s => s.repaint?.());
      draw();
    });
    return true;
  }

  const settings = () => {
    const a = getA11y(),
      low = a.graphics === 'low';
    return { low, still: !!a.reducedMotion || systemReduced() || low };
  };
  const shown = () => !!target?.isConnected && !document.hidden && onScreen && !lost;

  // One frame of the active scene at its target's size. `dt` 0 draws the same moment again (a still, a resize).
  function draw(dt = 0) {
    if (!renderer || !active || !target?.isConnected || lost) return;
    const width = target.clientWidth,
      height = target.clientHeight;
    if (width < 2 || height < 2) return;
    const { low, still } = settings();
    renderer.setPixelRatio(pixelRatioFor(width, height, window.devicePixelRatio, low));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !low;
    active.time = still ? active.stillAt : (active.time ?? 0) + dt;
    active.frame({ t: active.time, dt: still ? 0 : dt, width, height, shot, still, low });
    renderer.render(active.scene, active.camera);
    drawn += 1;
    if (drawn === 1 || drawn % REPORT_EVERY === 0) canvas.dataset.frames = String(drawn);
    target.classList.add(ON);
  }
  function tick(now) {
    raf = 0;
    if (!shown() || settings().still) return;
    draw(Math.min(MAX_STEP_S, last ? (now - last) / 1000 : 0));
    last = now;
    raf = requestAnimationFrame(tick);
  }
  // Starts the frames if the scene can be seen and moves; else one still frame.
  function wake() {
    if (!shown()) return;
    if (settings().still) return void draw();
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  }
  function leave() {
    cancelAnimationFrame(raf);
    raf = 0;
    sizes?.disconnect();
    sight?.disconnect();
    target = null;
    active = null;
  }

  return {
    sync(root, ctx = {}) {
      context = ctx;
      page = root;
      place();
    },
    /** Gives the renderer back: another sport is being played. The next sync builds it again. */
    release() {
      cancelAnimationFrame(building);
      building = 0;
      page = null;
      leave();
      canvas?.remove();
      scenes.forEach(made => disposeScene(made.scene));
      scenes.clear();
      forgetAthletes();
      forgetNumbers();
      forgetShapes();
      renderer?.renderLists.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer = null;
      canvas = null;
      lost = false;
      drawn = 0;
    },
  };

  // Puts the canvas where the page has a place for a scene, or takes it off a page that has none. A scene not built
  // yet is built after the page has painted (`now` false): the flat art shows for that moment, then the scene.
  function place(now = false) {
    const next = failed || !page ? null : pickTarget(page);
    if (!next) {
      leave();
      canvas?.remove();
      return;
    }
    shot = shotOf({
      slot: next.dataset.st3d,
      classes: [...next.classList],
      mode: document.documentElement.dataset.mode,
      portrait: window.innerHeight > window.innerWidth,
    });
    if (prepared !== true) {
      leave();
      canvas?.remove();
      prepared ??= Promise.resolve()
        .then(prepare)
        .catch(() => {}) // the scenes build without it
        .then(() => {
          prepared = true;
          if (page) place();
        });
      return;
    }
    if (!scenes.has(shot.kind) && !now) {
      leave();
      canvas?.remove();
      building ||= requestAnimationFrame(() =>
        setTimeout(() => {
          building = 0;
          place(true);
        }),
      );
      return;
    }
    if (!renderer && !start()) return void leave();
    if (!scenes.has(shot.kind)) {
      const made = build(shot.kind);
      if (!made) {
        leave();
        canvas.remove();
        return;
      }
      scenes.set(shot.kind, made);
    }
    active = scenes.get(shot.kind);
    active.setContext?.(context);
    if (next !== target) {
      sizes.disconnect();
      sight.disconnect();
      target = next;
      onScreen = true;
      sizes.observe(target);
      sight.observe(target);
    }
    if (canvas.parentNode !== target) target.append(canvas);
    canvas.dataset.kind = shot.kind;
    canvas.dataset.athletes = athleteModel(sport) ? 'model' : 'figure'; // for the browser checks
    draw(); // at once, so the page never shows the canvas empty
    wake();
  }
}
