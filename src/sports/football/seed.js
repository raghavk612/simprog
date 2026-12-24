// Seeds are passed in as neighbours (1, 2, 3..., or a season's base + week), and the generator in src/engine.js is a
// linear congruential one: the first number it draws from seeds a step apart differs by only 1664525 / 2^32, about
// 0.0004, so the opening coin toss (and a generated roster's size) came out the same for a thousand seeds in a row.
// Mixing a seed before its first use sends neighbours far apart.

/** MurmurHash3's 32-bit finaliser: a bijection on unsigned 32-bit integers in which every input bit moves about
    half of the output bits. */
export function scramble(seed) {
  let h = seed >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
