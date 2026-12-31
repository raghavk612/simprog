// A shoulder's or a hip's turn, two ways: as a quaternion, which is how the clips keep it (three angles cannot be
// drawn between keys where a limb points straight out sideways), and as the three angles a pose has. The angles
// (a, b, c) mean Rx(a) Rz(b) Ry(c): swing forward or back, open sideways, then turn about the limb itself; a pose's
// swing (or hip) is -a, its out is side * b and its twist side * c, `side` +1 for the left limb and -1 for the right.
const POLE = 1 - 1e-9; // the sine of `b` from which the limb points straight out sideways, where a and c are one turn

/** The angles [a, b, c] of a unit quaternion (x, y, z, w), b within a right angle either way. */
export function ballAngles(x, y, z, w) {
  const m01 = 2 * (x * y - z * w);
  if (Math.abs(m01) > POLE) {
    // straight out sideways: only a - c (or a + c) is fixed; all of it goes to the swing
    const m20 = 2 * (x * z - y * w),
      m22 = 1 - 2 * (x * x + y * y);
    return [Math.atan2(m01 < 0 ? m20 : -m20, m22), m01 < 0 ? Math.PI / 2 : -Math.PI / 2, 0];
  }
  return [
    Math.atan2(2 * (y * z + x * w), 1 - 2 * (x * x + z * z)),
    Math.asin(-m01),
    Math.atan2(2 * (x * z + y * w), 1 - 2 * (y * y + z * z)),
  ];
}

const times = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];
/** The unit quaternion [x, y, z, w] of the angles (a, b, c). */
export function ballQuaternion(a, b, c) {
  const about = (axis, angle) => {
    const q = [0, 0, 0, Math.cos(angle / 2)];
    q[axis] = Math.sin(angle / 2);
    return q;
  };
  return times(times(about(0, a), about(2, b)), about(1, c));
}
