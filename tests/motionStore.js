// The plays the tests simulate (basketball.js motionOf: playsim's bodies and ballsim's ball), kept on disk so that each
// is worked out once for a version of the code instead of once per test file. Imported for its effect by the test files
// that simulate many plays; the unit tests of the simulation itself (playsim, ballsim) do not use it.
//   - Deterministic: an entry is what motionOf would work out, by the play's key (playsim playKey), for the code it was
//     worked out with: the store's folder is named by a hash of every source file under src/ and the Node version, so any
//     change to the code (or to Node) starts an empty one, and the old folders are removed.
//   - node_modules/.cache/kangs-motion/<hash>/ (not in the repository). KANGS_MOTION_STORE=0 turns it off.
//   - Each entry is written to a file of its own, first under a temporary name: files running at the same time share
//     it safely.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { setMotionStore } from '../src/basketball.js';

const root = new URL('..', import.meta.url).pathname,
  ARRAYS = { Float64Array, Float32Array, Int8Array, Uint8Array, Int16Array, Int32Array };

/* Every source file under src/ (sorted) and the Node version, hashed. */
function codeHash() {
  const h = crypto.createHash('sha1').update(`motion-store 1|${process.version}|`),
    walk = dir => {
      for (const e of fs
        .readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(m?js|json)$/.test(e.name))
          h.update(`${path.relative(root, p)}\n`).update(fs.readFileSync(p));
      }
    };
  walk(path.join(root, 'src'));
  return h.digest('hex').slice(0, 16);
}
/* A value with typed arrays in it, as JSON (each array as its type and its bytes, base64), and back. */
export const pack = v =>
  JSON.stringify(v, (k, x) =>
    ArrayBuffer.isView(x)
      ? { $a: x.constructor.name, b: Buffer.from(x.buffer, x.byteOffset, x.byteLength).toString('base64') }
      : x,
  );
export const unpack = text =>
  JSON.parse(text, (k, x) => {
    if (!x || typeof x !== 'object' || !x.$a) return x;
    const buf = Buffer.from(x.b, 'base64'),
      A = ARRAYS[x.$a],
      out = new A(buf.byteLength / A.BYTES_PER_ELEMENT);
    new Uint8Array(out.buffer).set(buf);
    return out;
  });

if (process.env.KANGS_MOTION_STORE !== '0') {
  try {
    // (a source tree that cannot be read, like a folder that cannot be written, leaves the store off)
    const base = path.join(root, 'node_modules/.cache/kangs-motion'),
      hash = codeHash(),
      dir = path.join(base, hash),
      file = key => path.join(dir, `${crypto.createHash('sha1').update(key).digest('hex')}.json`);
    fs.mkdirSync(dir, { recursive: true });
    for (const old of fs.readdirSync(base))
      if (old !== hash) fs.rmSync(path.join(base, old), { recursive: true, force: true });
    setMotionStore({
      get(key) {
        try {
          return unpack(fs.readFileSync(file(key), 'utf8'));
        } catch {
          return null;
        }
      },
      set(key, value) {
        try {
          const f = file(key),
            tmp = `${f}.${process.pid}.tmp`;
          fs.writeFileSync(tmp, pack(value));
          fs.renameSync(tmp, f);
        } catch {
          // (a store that cannot be written is only slower)
        }
      },
    });
  } catch {
    // (no folder to keep it in: every play is worked out, as without the store)
  }
}
