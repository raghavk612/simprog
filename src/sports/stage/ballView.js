// Puts a sport's ball (what buildSoccerBall and buildFootball give: { mesh, radius, fly }) where the motion code has
// it: its place and its own turn, as numbers. The ball's builders point a ball along its flight themselves (`fly`);
// a compiled scene carries the ball's turn from one moment to the next (it rolls as far as it goes, a spiral turns
// about its own length), so here it is simply set.
/**
 * @param {{ mesh: object }} ball the sport's ball
 * @param {number[]} p its middle, [x, y, z]
 * @param {number[]} q its turn, a quaternion [x, y, z, w]
 */
export function putBall(ball, p, q) {
  const { mesh } = ball;
  mesh.position.set(p[0], p[1], p[2]);
  mesh.quaternion.set(q[0], q[1], q[2], q[3]);
  // the soccer ball's skin has a spin of its own under `fly`: none here, the turn above is all of it
  const skin = mesh.children[0];
  if (skin && skin.rotation.x !== 0) skin.rotation.x = 0;
  return ball;
}
