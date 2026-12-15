// The Jerseys page's showcase: the six kits as tank tops on hangers (home, away and midnight; throwback, senior night
// and blackout), each lit from behind. They hang facing front, so every one reads at a glance: a slow sway at most,
// and the one under the pointer or the keyboard's focus turns to show the name on its back. A kit the season has not
// earned is its own design in the dark, with a padlock on its chest and no lettering. All six carry the chosen
// player's name and number.
// One WebGL canvas is created once and moved into whichever page shows it, so switching pages never piles up WebGL
// contexts. The page lays the kits out (a box per kit, [data-jersey-slot]); the canvas lies over them and each jersey
// is drawn in its box, a CSS pixel to a unit, so the picture and the page's plates always line up.
import * as THREE from 'three';
import { KITS, ALL_KITS, SPECIAL_KITS } from './kits.js';
export { KITS };

// The front reads "Lake" / number / "Washington" in a script like the school's real jerseys (Yellowtail, bundled locally).
export const SCRIPT_FONT = '"Yellowtail","Brush Script MT","Segoe Script",cursive';
const BLOCK_FONT = '"Barlow Condensed",Arial,sans-serif';
const LOCKED_SHADE = 'rgba(9, 6, 16, 0.6)'; // laid over a locked kit's cloth: its design shows, in the dark

// The outline of a tank top in a 0..W by 0..H box (y down), drawn into a 2D canvas path.
function outline(x, W, H) {
  const c = W / 2;
  x.beginPath();
  x.moveTo(W * 0.3, 0);
  x.lineTo(W * 0.38, 0);
  x.quadraticCurveTo(c, H * 0.17, W * 0.62, 0);
  x.lineTo(W * 0.7, 0);
  x.bezierCurveTo(W * 0.7, H * 0.2, W * 0.84, H * 0.22, W * 0.96, H * 0.3);
  x.lineTo(W * 0.9, H);
  x.lineTo(W * 0.1, H);
  x.lineTo(W * 0.04, H * 0.3);
  x.bezierCurveTo(W * 0.16, H * 0.22, W * 0.3, H * 0.2, W * 0.3, 0);
  x.closePath();
}
function star(x, cx, cy, r, fill) {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      rad = i % 2 ? r * 0.42 : r;
    x.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  x.closePath();
  x.fillStyle = fill;
  x.fill();
}
function padlock(x, W, H) {
  const cx = W / 2,
    cy = H * 0.52;
  x.save();
  x.lineWidth = 22;
  x.lineCap = 'round';
  x.strokeStyle = '#8f879e';
  x.beginPath();
  x.arc(cx, cy - 34, 46, Math.PI, 0);
  x.lineTo(cx + 46, cy - 6);
  x.moveTo(cx - 46, cy - 34);
  x.lineTo(cx - 46, cy - 6);
  x.stroke();
  x.fillStyle = '#a49cb3';
  x.beginPath();
  x.roundRect(cx - 76, cy - 8, 152, 118, 16);
  x.fill();
  x.fillStyle = '#4a4358';
  x.beginPath();
  x.arc(cx, cy + 38, 14, 0, Math.PI * 2);
  x.fill();
  x.fillRect(cx - 6, cy + 38, 12, 34);
  x.restore();
}
// Fit a line of lettering into a width by shrinking the font size.
function fitText(x, text, maxPx, maxW, weight, font, min = 34) {
  let size = maxPx;
  do {
    x.font = `italic ${weight} ${size}px ${font}`;
    size -= 2;
  } while (x.measureText(text).width > maxW && size > min);
}
// One face of the jersey as a picture: the silhouette (transparent outside), trim along the neck and arm holes, and the
// lettering. Locked, it is the same cloth in the dark with a padlock and no lettering. Also drawn by the art page that
// renders the room behind the Jerseys page (scripts/art/kit-room.html), so the wall's jerseys are the game's own kits.
export function jerseyFace(kit, side, { number, name }, font = BLOCK_FONT, locked = false) {
  const W = 512,
    H = 640,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const x = cv.getContext('2d');
  x.save();
  outline(x, W, H);
  x.clip();
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, kit.body);
  g.addColorStop(1, kit.dark);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  if (kit.sleeves) {
    x.fillStyle = kit.sleeves;
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(W * 0.3, 0);
    x.bezierCurveTo(W * 0.3, H * 0.2, W * 0.16, H * 0.22, W * 0.04, H * 0.3);
    x.lineTo(W * 0.07, H * 0.5);
    x.quadraticCurveTo(W * 0.17, H * 0.4, W * 0.2, H * 0.26);
    x.bezierCurveTo(W * 0.24, H * 0.25, W * 0.27, H * 0.18, W * 0.28, H * 0.06);
    x.lineTo(0, 0);
    x.fill();
    x.beginPath();
    x.moveTo(W, 0);
    x.lineTo(W * 0.7, 0);
    x.bezierCurveTo(W * 0.7, H * 0.2, W * 0.84, H * 0.22, W * 0.96, H * 0.3);
    x.lineTo(W * 0.93, H * 0.5);
    x.quadraticCurveTo(W * 0.83, H * 0.4, W * 0.8, H * 0.26);
    x.bezierCurveTo(W * 0.76, H * 0.25, W * 0.73, H * 0.18, W * 0.72, H * 0.06);
    x.lineTo(W, 0);
    x.fill();
  }
  if (kit.stripe || kit.vintage) {
    // pinstripes (blackout) or a faint cream grain (throwback)
    x.globalAlpha = kit.vintage ? 0.07 : 0.16;
    x.strokeStyle = kit.vintage ? '#6832ab' : kit.accent;
    x.lineWidth = kit.vintage ? 1 : 2;
    for (let k = -H; k < W + H; k += kit.vintage ? 9 : 26) {
      x.beginPath();
      x.moveTo(k, 0);
      x.lineTo(k + H * 0.7, H);
      x.stroke();
    }
    x.globalAlpha = 1;
  }
  // side panels and a hem stripe
  x.fillStyle = kit.trim;
  x.globalAlpha = 0.9;
  x.fillRect(0, H - 26, W, 26);
  x.fillRect(W * 0.04, H * 0.34, 16, H);
  x.fillRect(W - W * 0.04 - 16, H * 0.34, 16, H);
  x.globalAlpha = 1;
  x.fillStyle = kit.stripe || kit.accent;
  x.fillRect(0, H - 34, W, 8);
  if (kit.vintage && side === 'back') {
    // retro chest bands, purple over gold
    const y = H * 0.4;
    x.fillStyle = kit.trim;
    x.fillRect(0, y, W, 22);
    x.fillStyle = kit.accent;
    x.fillRect(0, y + 30, W, 9);
  }
  x.restore();
  // trim around the neck and arm holes
  x.lineWidth = kit.star ? 18 : 14;
  x.strokeStyle = kit.trim;
  x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(W * 0.38, 2);
  x.quadraticCurveTo(W / 2, H * (side === 'front' ? 0.19 : 0.1), W * 0.62, 2);
  x.stroke();
  x.beginPath();
  x.moveTo(W * 0.7, 2);
  x.bezierCurveTo(W * 0.7, H * 0.2, W * 0.84, H * 0.22, W * 0.96, H * 0.3);
  x.stroke();
  x.beginPath();
  x.moveTo(W * 0.3, 2);
  x.bezierCurveTo(W * 0.3, H * 0.2, W * 0.16, H * 0.22, W * 0.04, H * 0.3);
  x.stroke();
  if (locked) {
    x.save();
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = LOCKED_SHADE;
    x.fillRect(0, 0, W, H);
    x.restore();
    padlock(x, W, H);
  } else {
    x.fillStyle = kit.ink;
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.lineJoin = 'round';
    const letter = (text, px, y, weight) => {
      if (kit.vintage) {
        x.strokeStyle = kit.accent;
        x.lineWidth = Math.max(5, px / 22);
        x.strokeText(text, W / 2, y);
      }
      x.fillText(text, W / 2, y);
    };
    if (side === 'front') {
      const script = (text, size, y, maxW, rot) => {
        x.save();
        x.translate(W / 2, y);
        x.rotate(rot);
        if ('letterSpacing' in x) x.letterSpacing = '3px';
        let s = size;
        x.font = `400 ${s}px ${SCRIPT_FONT}`;
        while (x.measureText(text).width > maxW && s > 40) {
          s -= 4;
          x.font = `400 ${s}px ${SCRIPT_FONT}`;
        }
        x.lineWidth = Math.max(6, s / 9);
        x.strokeStyle = kit.scriptLine || kit.trim;
        x.strokeText(text, 0, 0);
        x.fillStyle = kit.script || kit.ink;
        x.fillText(text, 0, 0);
        x.restore();
      };
      script('Lake', 112, H * 0.35, W * 0.4, -0.06);
      x.font = `800 188px ${font}`;
      x.lineWidth = 22;
      x.strokeStyle = kit.numLine || kit.trim;
      x.strokeText(String(number), W / 2, H * 0.635);
      x.fillStyle = kit.num || kit.ink;
      x.fillText(String(number), W / 2, H * 0.635);
      script('Washington', 92, H * 0.81, W * 0.62, -0.045);
    } else {
      fitText(x, name, 92, W * 0.62, 800, font);
      letter(name, 72, H * 0.33);
      x.font = `italic 900 300px ${font}`;
      letter(String(number), 300, H * 0.8);
    }
    if (kit.star && side === 'back') {
      star(x, W / 2, H * 0.9 - 2, 30, kit.accent);
      star(x, W / 2 - 74, H * 0.9 + 6, 17, kit.accent);
      star(x, W / 2 + 74, H * 0.9 + 6, 17, kit.accent);
    }
  }
  return cv;
}
function faceTexture(...args) {
  const t = new THREE.CanvasTexture(jerseyFace(...args));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// The light behind a jersey: a soft disc, white so the material's colour tints it.
function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const x = cv.getContext('2d'),
    g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,.42)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

// A jersey is JERSEY_W by JERSEY_H units and its hanger stands HANGER_H over it; a unit is a CSS pixel times the
// scale that fits the whole of it into its slot.
const JERSEY_W = 2,
  JERSEY_H = 2.5,
  HANGER_H = 0.42,
  BULGE = 0.15, // how far the chest stands out from the side seams
  FIT_W = 0.8, // the share of a slot's width and height a jersey may fill
  FIT_H = 0.92,
  CAMERA_Z = 1000,
  SWAY = 0.09, // radians each way: a hanging shirt, never edge-on
  SWAY_MS = 1100,
  TURN_RATE = 7, // how fast a jersey turns to its back and to the front again (per second)
  EASE_RATE = 9,
  SELECTED_SCALE = 1.05,
  LIFT = 0.07, // units a jersey rises under the pointer
  GLOW = { open: 0xa06bff, selected: 0xf2b233, locked: 0x4a3a66 },
  GLOW_OPACITY = { open: 0.5, selected: 0.72, locked: 0.22 };

function jerseyGeometry() {
  const gm = new THREE.PlaneGeometry(JERSEY_W, JERSEY_H, 28, 36),
    p = gm.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k) / (JERSEY_W / 2);
    p.setZ(k, BULGE * (1 - u * u) * (1 - 0.25 * (p.getY(k) / (JERSEY_H / 2))));
  }
  gm.computeVertexNormals();
  return gm;
}
const clothMaterial = () =>
  new THREE.MeshStandardMaterial({
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.04,
  });

// The hanger: a bar through the shoulders (seen in the neck), a stem and a hook.
function hanger(metal) {
  const g = new THREE.Group(),
    top = JERSEY_H / 2,
    bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, JERSEY_W * 0.52, 10), metal),
    stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), metal),
    hook = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 24, Math.PI * 1.45), metal);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, top - 0.04, -0.02);
  stem.position.set(0, top + 0.07, -0.02);
  hook.position.set(0, top + 0.25, -0.02);
  hook.rotation.z = -Math.PI * 0.72;
  g.add(bar, stem, hook);
  return g;
}

export function createJerseyShowcase({ kitKeys = ALL_KITS } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'jersey-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  // The camera looks straight at the page: x runs right and y up from the canvas's top left corner, in CSS pixels.
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, CAMERA_Z * 2);
  camera.position.z = CAMERA_Z;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3b2760, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(0.5, 0.9, 1);
  const rim = new THREE.DirectionalLight(0x9d5cf2, 1.6);
  rim.position.set(-1, 0.3, -0.7);
  const warm = new THREE.DirectionalLight(0xe9b858, 0.5);
  warm.position.set(0, 1, 0.3);
  scene.add(key, rim, warm);
  const glowMap = glowTexture(),
    metal = new THREE.MeshStandardMaterial({ color: 0x8d8799, roughness: 0.35, metalness: 0.8 });
  const pieces = kitKeys.map((kitKey, i) => {
    const group = new THREE.Group(), // stands in its slot
      turn = new THREE.Group(), // what sways and turns: the cloth and its hanger
      front = new THREE.Mesh(jerseyGeometry(), clothMaterial()),
      back = new THREE.Mesh(jerseyGeometry(), clothMaterial()),
      glow = new THREE.Mesh(
        new THREE.PlaneGeometry(JERSEY_W * 1.9, JERSEY_H * 1.35),
        new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false, opacity: 0 }),
      );
    back.rotation.y = Math.PI;
    glow.position.z = -JERSEY_W; // behind the jersey however it is turned
    turn.add(front, back, hanger(metal));
    group.add(glow, turn);
    group.visible = false; // until its slot is known
    scene.add(group);
    return {
      kitKey,
      group,
      turn,
      front,
      back,
      glow,
      unit: 1,
      x: 0,
      y: 0,
      turned: 0,
      hover: 0,
      sel: 0,
      phase: i * 1.7,
      locked: SPECIAL_KITS.includes(kitKey),
    };
  });
  let resizer = null,
    slots = [],
    player = { number: 11, name: 'KANGS' },
    font = BLOCK_FONT,
    selected = 'home',
    motion = true,
    raf = 0,
    last = performance.now(),
    size = { w: 0, h: 0 },
    focusIdx = -1,
    backsUntil = 0;
  const paint = () => {
    for (const p of pieces) {
      const kit = KITS[p.kitKey];
      for (const [m, side] of [
        [p.front, 'front'],
        [p.back, 'back'],
      ]) {
        m.material.map?.dispose();
        m.material.map = faceTexture(kit, side, player, font, p.locked);
        m.material.needsUpdate = true;
      }
    }
  };
  // The canvas to its box's size, and each jersey to its slot: centred, as large as the slot holds with its hanger.
  function layout() {
    const box = canvas.parentElement?.getBoundingClientRect();
    if (!box || !box.width || !box.height) return false;
    if (Math.abs(box.width - size.w) >= 1 || Math.abs(box.height - size.h) >= 1) {
      size = { w: box.width, h: box.height };
      renderer.setSize(box.width, box.height, false);
      camera.right = box.width;
      camera.bottom = -box.height;
      camera.updateProjectionMatrix();
    }
    pieces.forEach((p, i) => {
      const r = slots[i]?.getBoundingClientRect();
      p.group.visible = !!r && r.width > 0 && r.height > 0;
      if (!p.group.visible) return;
      p.unit = Math.min((r.width * FIT_W) / JERSEY_W, (r.height * FIT_H) / (JERSEY_H + HANGER_H));
      p.x = r.left - box.left + r.width / 2;
      p.y = -(r.top - box.top + r.height / 2) - (HANGER_H / 2) * p.unit;
    });
    return true;
  }
  const facesBack = (p, i, now) => !p.locked && (i === focusIdx || now < backsUntil);
  const stateOf = p => (p.locked ? 'locked' : p.kitKey === selected ? 'selected' : 'open');
  const glowColor = new THREE.Color();
  function frame(now) {
    raf = 0;
    if (!canvas.isConnected || !layout()) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let moving = now < backsUntil;
    pieces.forEach((p, i) => {
      if (!p.group.visible) return;
      const isSel = p.kitKey === selected,
        over = i === focusIdx ? 1 : 0,
        target = facesBack(p, i, now) ? Math.PI : 0,
        ease = rate => (motion ? Math.min(1, dt * rate) : 1);
      p.sel += ((isSel ? 1 : 0) - p.sel) * ease(EASE_RATE);
      p.hover += (over - p.hover) * ease(EASE_RATE);
      p.turned += (target - p.turned) * ease(TURN_RATE);
      if (Math.abs(p.turned - target) < 0.002) p.turned = target;
      else moving = true;
      const sway = motion ? Math.sin(now / SWAY_MS + p.phase) : 0;
      p.turn.rotation.y = p.turned + SWAY * sway;
      p.turn.rotation.z = motion ? 0.012 * Math.sin(now / (SWAY_MS * 1.4) + p.phase) : 0;
      p.group.scale.setScalar(p.unit * (1 + (SELECTED_SCALE - 1) * p.sel));
      p.group.position.set(p.x, p.y + LIFT * p.unit * p.hover, 0);
      const look = stateOf(p);
      p.glow.material.color.lerp(glowColor.set(GLOW[look]), ease(EASE_RATE));
      p.glow.material.opacity +=
        (GLOW_OPACITY[look] + 0.12 * p.hover - p.glow.material.opacity) * ease(EASE_RATE);
      if (Math.abs(p.sel - (isSel ? 1 : 0)) > 0.01 || Math.abs(p.hover - over) > 0.01) moving = true;
    });
    renderer.render(scene, camera);
    if (motion || moving) raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (!raf && canvas.isConnected) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }
  const onVisibility = () => {
    if (!document.hidden) wake();
  };
  document.addEventListener('visibilitychange', onVisibility);
  paint();
  return {
    canvas,
    // Into the page: `container` is the box the canvas fills, and each kit's jersey is drawn in the
    // [data-jersey-slot="<kit>"] box inside it.
    mount(container) {
      if (canvas.parentElement !== container) container.appendChild(canvas);
      slots = kitKeys.map(k => container.querySelector(`[data-jersey-slot="${k}"]`));
      size = { w: 0, h: 0 };
      focusIdx = -1;
      resizer?.disconnect();
      if (globalThis.ResizeObserver) {
        resizer = new ResizeObserver(() => wake());
        resizer.observe(container);
      }
      wake();
    },
    setKit(k) {
      if (kitKeys.includes(k)) {
        selected = k;
        wake();
      }
    },
    // Name and number on the jerseys: only the textures are repainted, the scene stays as it is.
    setPlayer({ name, number: n }) {
      const nm = String(name || 'KANGS').toUpperCase();
      if (nm !== player.name || n !== player.number) {
        player = { name: nm, number: n };
        paint();
        wake();
      }
    },
    setUnlocked(list) {
      let changed = false;
      for (const p of pieces) {
        const lock = SPECIAL_KITS.includes(p.kitKey) && !list?.includes(p.kitKey);
        if (lock !== p.locked) {
          p.locked = lock;
          changed = true;
        }
      }
      if (changed) {
        paint();
        wake();
      }
    },
    // Reduced motion: no sway, and a turn is a cut.
    setMotion(on) {
      motion = !!on;
      wake();
    },
    // The kit under the pointer or the keyboard's focus (-1: none) shows its back.
    focusKit(i) {
      focusIdx = i;
      wake();
    },
    // Every unlocked jersey shows its back for `ms`, then turns to the front again: the name just chosen.
    showBacks(ms) {
      backsUntil = performance.now() + ms;
      wake();
    },
    // Whose name and number the jerseys carry now.
    shows: () => ({ ...player }),
    refreshFont(f) {
      font = f || font;
      paint();
      wake();
    },
    // Each jersey's cloth as it is drawn now, in CSS pixels (its projected box), for the page's checks.
    measure() {
      scene.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      return pieces
        .filter(p => p.group.visible)
        .map(p => {
          const pos = p.front.geometry.attributes.position,
            box = new THREE.Box2();
          for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(p.front.matrixWorld);
            box.expandByPoint(new THREE.Vector2(v.x, v.y));
          }
          return {
            kit: p.kitKey,
            locked: p.locked,
            back: Math.cos(p.turn.rotation.y) < 0, // turned to show the name
            x: box.min.x,
            y: -box.max.y,
            w: box.max.x - box.min.x,
            h: box.max.y - box.min.y,
          };
        });
    },
    dispose() {
      cancelAnimationFrame(raf);
      resizer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      scene.traverse(o => {
        o.geometry?.dispose();
        if (o.material) {
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      glowMap.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
