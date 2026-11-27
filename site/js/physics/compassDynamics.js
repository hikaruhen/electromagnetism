import { clamp, wrapAngleRad } from '../core/coords.js';

/**
 * Physical damped dipole torque dynamics for magnetic compass needles.
 *
 * World angle convention (radians):
 *   0        : East (+x)
 *   +PI / 2  : North (+y)  [default resting heading]
 *   -PI / 2  : South (-y)
 *   +-PI     : West (-x)
 *
 * Key physical guarantees:
 * - A compass ALWAYS has a real needle angle; it never turns into '?'.
 * - When net |B| is zero (fieldResult.angleRad === null), magnetic torque tau = 0:
 *   the needle simply decelerates via bearing damping and stays at its current angle.
 * - When net |B| > 0, dipole torque tau = k * |B|_eff * sin(theta_B - theta) smoothly
 *   turns the needle along the shortest arc with realistic underdamped settling (~0.5-0.7s).
 */

export const COMPASS_DYNAMICS = {
  MAX_COMPASSES: 6,
  MIN_COMPASSES: 1,
  NORTH_RAD: Math.PI / 2,
  TORQUE_K: 48.0,
  DAMPING: 11.5,
  MIN_B_EFF: 0.55,
  MAX_B_EFF: 2.8,
  SETTLE_ANGLE_EPS: 0.004,
  SETTLE_OMEGA_EPS: 0.015,
  TURN_CUE_OMEGA: 0.25,
};

export function createNeedleState(initialAngleRad = COMPASS_DYNAMICS.NORTH_RAD) {
  return {
    angleRad: wrapAngleRad(initialAngleRad),
    omega: 0,
    turningDir: 0, // +1 CCW (world), -1 CW (world), 0 settled
  };
}

/**
 * Advance a single compass needle by dt seconds under fieldResult { angleRad, magnitude }.
 * Returns updated needle state + { settled, zeroField }.
 */
export function stepCompassNeedle(needle, fieldResult, dt = 0.016) {
  const safeDt = clamp(dt, 0.001, 0.05);
  let angleRad = Number.isFinite(needle?.angleRad) ? wrapAngleRad(needle.angleRad) : COMPASS_DYNAMICS.NORTH_RAD;
  let omega = Number.isFinite(needle?.omega) ? needle.omega : 0;

  const hasField = fieldResult && fieldResult.angleRad !== null && Number.isFinite(fieldResult.angleRad);

  if (!hasField) {
    // True zero net field -> zero magnetic torque; friction brings needle gently to rest at current angle
    const decay = Math.exp(-COMPASS_DYNAMICS.DAMPING * safeDt);
    omega *= decay;
    angleRad = wrapAngleRad(angleRad + omega * safeDt);
    if (Math.abs(omega) < COMPASS_DYNAMICS.SETTLE_OMEGA_EPS) {
      omega = 0;
    }
    return {
      angleRad,
      omega,
      turningDir: Math.abs(omega) >= COMPASS_DYNAMICS.TURN_CUE_OMEGA ? Math.sign(omega) : 0,
      settled: omega === 0,
      zeroField: true,
    };
  }

  const targetRad = wrapAngleRad(fieldResult.angleRad);
  const bEff = clamp(fieldResult.magnitude ?? 1.0, COMPASS_DYNAMICS.MIN_B_EFF, COMPASS_DYNAMICS.MAX_B_EFF);

  // Sub-step for unconditional numerical stability even at strong magnetic fields
  const subSteps = 3;
  const h = safeDt / subSteps;
  for (let i = 0; i < subSteps; i++) {
    let diff = wrapAngleRad(targetRad - angleRad);
    // Break exact 180-deg unstable anti-parallel equilibrium crisply so polarity flips start turning immediately
    if (Math.abs(Math.abs(diff) - Math.PI) < 0.12 && Math.abs(omega) < 0.4) {
      diff = diff >= 0 ? Math.PI - 0.35 : -Math.PI + 0.35;
    }
    const torque = COMPASS_DYNAMICS.TORQUE_K * bEff * Math.sin(diff);
    const alpha = torque - COMPASS_DYNAMICS.DAMPING * omega;
    omega += alpha * h;
    angleRad = wrapAngleRad(angleRad + omega * h);
  }

  const finalDiff = Math.abs(wrapAngleRad(targetRad - angleRad));
  const settled = finalDiff < COMPASS_DYNAMICS.SETTLE_ANGLE_EPS && Math.abs(omega) < COMPASS_DYNAMICS.SETTLE_OMEGA_EPS;
  if (settled) {
    angleRad = targetRad;
    omega = 0;
  }

  return {
    angleRad,
    omega,
    turningDir: !settled && Math.abs(omega) >= COMPASS_DYNAMICS.TURN_CUE_OMEGA ? Math.sign(omega) : 0,
    settled,
    zeroField: false,
  };
}

/**
 * Clamp compass array addition/removal safely within [MIN_COMPASSES, MAX_COMPASSES].
 */
export function canAddCompass(list) {
  return Array.isArray(list) && list.length < COMPASS_DYNAMICS.MAX_COMPASSES;
}

export function canRemoveCompass(list) {
  return Array.isArray(list) && list.length > COMPASS_DYNAMICS.MIN_COMPASSES;
}
