/**
 * Right-handed 3D coordinate helpers and SVG <-> World projection.
 * World convention:
 *   +x : Right (East)
 *   +y : Up (North on tabletop)
 *   +z : Out of screen toward viewer (⊙); -z : Into screen (⊗)
 * SVG convention:
 *   +svgX : Right
 *   +svgY : Down
 */

export function vec3(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

export function add3(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale3(v, s) {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function dot3(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function mag3(v) {
  return Math.hypot(v.x, v.y, v.z);
}

export function norm3(v, eps = 1e-9) {
  const m = mag3(v);
  if (m < eps) return { x: 0, y: 0, z: 0 };
  return { x: v.x / m, y: v.y / m, z: v.z / m };
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Convert world (x, y) to SVG (sx, sy) given origin (ox, oy) and pixels-per-unit scale.
 */
export function worldToSvg(x, y, origin = { x: 400, y: 220 }, scale = 40) {
  return {
    x: origin.x + x * scale,
    y: origin.y - y * scale,
  };
}

export function svgToWorld(sx, sy, origin = { x: 400, y: 220 }, scale = 40) {
  return {
    x: (sx - origin.x) / scale,
    y: (origin.y - sy) / scale,
  };
}

/**
 * Normalize angle to (-PI, PI] radians.
 */
export function wrapAngleRad(rad) {
  let a = rad % (2 * Math.PI);
  if (a <= -Math.PI) a += 2 * Math.PI;
  if (a > Math.PI) a -= 2 * Math.PI;
  return a;
}

/**
 * Convert a world 2D vector (vx, vy) to SVG rotation degrees where 0° points right (+x),
 * positive degrees rotate clockwise in SVG (so +y up = -90° in SVG).
 */
export function worldVecToSvgDeg(vx, vy) {
  return (Math.atan2(-vy, vx) * 180) / Math.PI;
}

/**
 * Compass heading in degrees clockwise from North (+y):
 *   0° = North (+y), +90° = East (+x), -90° = West (-x), ±180° = South (-y).
 */
export function worldVecToCompassDeg(vx, vy) {
  return (Math.atan2(vx, vy) * 180) / Math.PI;
}
