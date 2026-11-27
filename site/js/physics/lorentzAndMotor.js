import { clamp, cross3, vec3 } from '../core/coords.js';
import { FORCE_MOTOR_CONSTANTS as FMC, STATUS } from './constants.js';

/**
 * 2-3A Force on Current-Carrying Wire on Parallel Rails (Activity 2-3, Textbook p.52-55)
 *
 * Right-handed 3D coordinate system (tabletop view looking down):
 *   +x : Right along the parallel rails
 *   +y : Back/Up on screen across the rails
 *   +z : Vertically UPWARD out of the table (⊙)
 *
 * Config:
 *   switchClosed: boolean
 *   batteryCells: 0 | 1 | 2 | 3
 *   currentPolarity: -1 | +1
 *     -1 => current along short rod goes back-to-front (-y, matches Fig 2-21 "直接通電")
 *     +1 => current along short rod goes front-to-back (+y, matches Fig 2-21 "改變電流方向")
 *   fieldMode: 'up' (N on top, B = +z) | 'down' (S on top, B = -z) | 'parallel' (B along +y, parallel to I => F = 0)
 *
 * Progress:
 *   rodX: number in [-RAIL_LIMIT_X, +RAIL_LIMIT_X]
 *   rodVx: number
 */
export function evaluateRailWire(config, progress = { rodX: 0, rodVx: 0 }) {
  const {
    switchClosed = false,
    batteryCells = 2,
    currentPolarity = -1,
    fieldMode = 'up',
  } = config;

  const currentMag = switchClosed ? batteryCells : 0;
  const iVec = currentMag > 0 ? vec3(0, currentPolarity * currentMag, 0) : vec3(0, 0, 0);

  let bVec;
  let bLabel;
  if (fieldMode === 'down') {
    bVec = vec3(0, 0, -1);
    bLabel = '向下（S 極朝上，⊗）';
  } else if (fieldMode === 'parallel') {
    bVec = vec3(0, 1, 0);
    bLabel = '與導線平行（沿軌道橫向）';
  } else {
    bVec = vec3(0, 0, 1);
    bLabel = '向上（N 極朝上，⊙）';
  }

  // Exact Lorentz force F = k * (I_vec × B_vec)
  const fRaw = cross3(iVec, bVec);
  const fVec = {
    x: FMC.RAIL_FORCE_K * fRaw.x,
    y: FMC.RAIL_FORCE_K * fRaw.y,
    z: FMC.RAIL_FORCE_K * fRaw.z,
  };
  const forceMag = Math.hypot(fVec.x, fVec.y, fVec.z);

  const atLeftStop = progress.rodX <= -FMC.RAIL_LIMIT_X + 1e-4 && fVec.x < 0;
  const atRightStop = progress.rodX >= FMC.RAIL_LIMIT_X - 1e-4 && fVec.x > 0;
  const atStop = atLeftStop || atRightStop;

  let status = STATUS.ACTIVE;
  let reason = '';

  if (!switchClosed) {
    status = STATUS.STOPPED;
    reason = '斷路（I = 0）：無電流通過，短銅線不受磁力作用';
  } else if (batteryCells === 0) {
    status = STATUS.ZERO;
    reason = '電池 0 顆（I = 0）：受力為 0';
  } else if (fieldMode === 'parallel' || forceMag < 1e-6) {
    status = STATUS.ZERO;
    reason = '電流方向與磁場方向平行（I ∥ B），導線不受磁力（F = 0）';
  } else if (atStop) {
    status = STATUS.STOPPED;
    const dirTxt = fVec.x < 0 ? '左' : '右';
    reason = `短銅線受向${dirTxt}磁力，已抵軌道${dirTxt}端停止（可反接電流／磁極或拖回中央）`;
  } else {
    const dirTxt = fVec.x < 0 ? '向左' : '向右';
    reason = `右手開掌定則：電流與磁場垂直，短銅線受磁力${dirTxt}移動（|F| = ${forceMag.toFixed(1)}）`;
  }

  return {
    currentMag,
    iVec,
    bVec,
    bLabel,
    fVec,
    forceMag,
    forceDirX: Math.abs(fVec.x) < 1e-6 ? 0 : Math.sign(fVec.x),
    atStop,
    status,
    reason,
  };
}

export function stepRailWire(config, progress, dt = 0.016) {
  const evalResult = evaluateRailWire(config, progress);
  let x = progress.rodX ?? 0;
  let vx = progress.rodVx ?? 0;

  const ax = (evalResult.fVec.x - FMC.RAIL_DAMPING * vx) / FMC.RAIL_ROD_MASS;
  vx += ax * dt;
  x += vx * dt;

  if (x <= -FMC.RAIL_LIMIT_X) {
    x = -FMC.RAIL_LIMIT_X;
    if (vx < 0) vx = 0;
  } else if (x >= FMC.RAIL_LIMIT_X) {
    x = FMC.RAIL_LIMIT_X;
    if (vx > 0) vx = 0;
  }

  if (Math.abs(evalResult.fVec.x) < 1e-6 && Math.abs(vx) < 0.01) {
    vx = 0;
  }

  const nextProgress = { rodX: x, rodVx: vx };
  return {
    progress: nextProgress,
    derived: evaluateRailWire(config, nextProgress),
  };
}

/**
 * 2-3B DC Motor with Split-Ring Commutator (Textbook p.56-57)
 *
 * End-on view looking along the rotation axis:
 *   +x : Right
 *   +y : Up
 *   +z : Out of page toward viewer (so Arm A current INTO page is -ẑ)
 *
 * Config:
 *   switchClosed: boolean
 *   batteryCells: 0 | 1 | 2 | 3
 *   batteryPolarity: +1 (right brush +, left brush -: matches Textbook p.57) | -1 (reversed)
 *   magnetOrientation: 'S-N' (S on left, N on right => B = -x̂, matches Textbook p.57) | 'N-S' (B = +x̂)
 *
 * Progress:
 *   angleRad: number (0 = horizontal arm A on right; PI/2 = vertical dead-spot at commutator gap)
 *   omega: number (rad/s, >0 = CCW matching Textbook p.57, <0 = CW)
 */
export function evaluateDcMotor(config, progress = { angleRad: 0, omega: 0 }) {
  const {
    switchClosed = false,
    batteryCells = 2,
    batteryPolarity = 1,
    magnetOrientation = 'S-N',
  } = config;

  const angleRad = progress.angleRad ?? 0;
  const omega = progress.omega ?? 0;

  const bX = magnetOrientation === 'S-N' ? -1 : 1; // S on left, N on right => B points left (-x)
  const supplyCurrent = switchClosed ? batteryCells * (batteryPolarity >= 0 ? 1 : -1) : 0;

  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const gapSin = Math.sin((FMC.MOTOR_GAP_DEG * Math.PI) / 180);
  const inGap = Math.abs(c) < gapSin;

  // Commutator brush contact:
  // When cos(angle) > gapSin: Arm A (at +cos) touches right brush -> I_armA_into_page = +supplyCurrent
  // When cos(angle) < -gapSin: Arm A (at -cos) touches left brush -> I_armA_into_page = -supplyCurrent
  let commutatorState = 'gap';
  let armACurrentIntoPage = 0; // positive = into page (-ẑ), negative = out of page (+ẑ)
  if (!inGap && supplyCurrent !== 0) {
    if (c > 0) {
      commutatorState = 'normal';
      armACurrentIntoPage = supplyCurrent;
    } else {
      commutatorState = 'commutated';
      armACurrentIntoPage = -supplyCurrent;
    }
  }

  // Exact 3D cross product on Arm A and Arm B:
  // Arm A current vector = (0, 0, -armACurrentIntoPage)
  // B vector = (bX, 0, 0)
  // F_A = I_A_vec × B_vec = (0, -armACurrentIntoPage * bX, 0)
  const fA_y = -armACurrentIntoPage * bX;
  const fB_y = -fA_y;

  // Torque around +z (CCW positive): tau = r_A.x * F_A.y + r_B.x * F_B.y = 2 * R * cos(angle) * fA_y
  const torque = inGap || supplyCurrent === 0 ? 0 : FMC.MOTOR_TORQUE_K * c * fA_y;

  const degNorm = (((angleRad * 180) / Math.PI) % 360 + 360) % 360;

  let status = STATUS.ACTIVE;
  let reason = '';

  if (!switchClosed) {
    status = Math.abs(omega) > FMC.MOTOR_STOP_OMEGA ? STATUS.ACTIVE : STATUS.STOPPED;
    reason =
      Math.abs(omega) > FMC.MOTOR_STOP_OMEGA
        ? '已斷電，電樞因慣性減速中'
        : '斷路（I = 0）：未通電，電動機靜止';
  } else if (batteryCells === 0) {
    status = STATUS.ZERO;
    reason = '電池 0 顆（I = 0）：無磁力矩';
  } else if (inGap) {
    if (Math.abs(omega) <= FMC.MOTOR_STOP_OMEGA) {
      status = STATUS.ZERO;
      reason = '線圈位於垂直集電環斷口（力矩 = 0），靜止時無法自轉，請輕推或拖動電樞';
    } else {
      status = STATUS.ACTIVE;
      reason = '經過 90° 垂直斷口：力矩瞬間為 0，靠轉動慣性跨過並完成集電環換向';
    }
  } else {
    const dirTxt = torque > 0 ? '逆時針（CCW）' : '順時針（CW）';
    const commTxt = commutatorState === 'commutated' ? '（集電環已換向，線圈內電流反轉）' : '';
    reason = `電樞受磁力矩朝${dirTxt}轉動${commTxt}`;
  }

  return {
    angleRad,
    angleDeg: degNorm,
    omega,
    bX,
    supplyCurrent,
    inGap,
    commutatorState,
    armACurrentIntoPage,
    armBCurrentIntoPage: -armACurrentIntoPage,
    armAFy: fA_y,
    armBFy: fB_y,
    // World positions of Arm A and Arm B on unit circle
    armAPos: { x: c, y: s },
    armBPos: { x: -c, y: -s },
    torque,
    status,
    reason,
  };
}

export function stepDcMotor(config, progress, dt = 0.016) {
  const evalNow = evaluateDcMotor(config, progress);
  let angleRad = progress.angleRad ?? 0;
  let omega = progress.omega ?? 0;

  // Sub-step for smooth passage across the 8° commutator gap
  const subSteps = 4;
  const subDt = dt / subSteps;
  for (let i = 0; i < subSteps; i++) {
    const ev = evaluateDcMotor(config, { angleRad, omega });
    const alpha = (ev.torque - FMC.MOTOR_DAMPING * omega) / FMC.MOTOR_INERTIA;
    omega += alpha * subDt;
    if (ev.torque === 0 && Math.abs(omega) < FMC.MOTOR_STOP_OMEGA) {
      omega = 0;
    }
    angleRad += omega * subDt;
  }

  const nextProgress = { angleRad, omega };
  return {
    progress: nextProgress,
    derived: evaluateDcMotor(config, nextProgress),
  };
}
