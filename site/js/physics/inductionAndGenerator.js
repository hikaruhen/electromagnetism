import { clamp } from '../core/coords.js';
import { INDUCTION_CONSTANTS as IC, STATUS } from './constants.js';

/**
 * 2-4A Faraday Electromagnetic Induction: Bar Magnet + Coil + Galvanometer (Activity 2-4, p.58-59)
 *
 * Exact continuous mutual-flux model for a finite bar magnet of half-length L_m and a circular coil of radius R:
 *   dx = magnetX - coilX, dy = magnetY - coilY
 *   poleDir = -1 (N on left, S on right, matches Textbook Fig 2-25) | +1 (S on left, N on right)
 *   R_eff^2 = R^2 + dy^2
 *   Phi_single(dx, dy) = poleDir * [ (dx + L_m) / sqrt((dx + L_m)^2 + R_eff^2)
 *                                  - (dx - L_m) / sqrt((dx - L_m)^2 + R_eff^2) ] * lateralDecay(dy)
 *
 * Physical properties guaranteed:
 *   - Completely continuous through dx = 0 (magnet passing straight through coil)
 *   - Even in dx (left/right mirror symmetry)
 *   - Depends ONLY on relative position (dx, dy) and relative velocity (vx_rel, vy_rel)
 *   - Exact analytical partial derivatives dPhi/dx and dPhi/dy for Lenz's law
 */
export function computeCoilFluxAndGrad(dx, dy, poleDir = -1, turns = 20) {
  const R = IC.COIL_RADIUS;
  const L = IC.MAGNET_HALF_LENGTH;
  const a = dx + L;
  const b = dx - L;
  const r2 = R * R + dy * dy;

  const da = Math.sqrt(a * a + r2);
  const db = Math.sqrt(b * b + r2);

  // Base flux along +x through 1 turn (positive = net magnetic field pointing right +x)
  const g = a / da - b / db;
  const dg_dx = r2 / (da * da * da) - r2 / (db * db * db);
  const dg_dy = (-a * dy) / (da * da * da) + (b * dy) / (db * db * db);

  const scale = IC.FLUX_K * turns * (poleDir >= 0 ? 1 : -1);
  return {
    flux: scale * g,
    dFlux_dx: scale * dg_dx,
    dFlux_dy: scale * dg_dy,
  };
}

/**
 * Evaluate induced EMF, Lenz's law magnetic pole, coil current arrow, and galvanometer reading.
 *
 * Config:
 *   poleDir: -1 (N left, S right) | +1 (S left, N right)
 *   turns: 10 | 20 | 40
 *   winding: 'front-down' | 'front-up'
 *   circuitClosed: boolean (default true; if false -> open circuit, EMF exists conceptually, I = 0)
 *
 * State:
 *   magnetX, magnetY, magnetVx, magnetVy
 *   coilX, coilY, coilVx, coilVy
 */
export function evaluateInduction(config, state) {
  const {
    poleDir = -1,
    turns = 20,
    winding = 'front-down',
    circuitClosed = true,
  } = config;

  const dx = (state.magnetX ?? 3.2) - (state.coilX ?? -1.6);
  const dy = (state.magnetY ?? 0) - (state.coilY ?? 0);
  const vRelX = (state.magnetVx ?? 0) - (state.coilVx ?? 0);
  const vRelY = (state.magnetVy ?? 0) - (state.coilVy ?? 0);
  const relSpeed = Math.hypot(vRelX, vRelY);

  const { flux, dFlux_dx, dFlux_dy } = computeCoilFluxAndGrad(dx, dy, poleDir, turns);

  // Rate of change of magnetic flux through coil: dPhi/dt = grad(Phi) · v_rel
  const dFlux_dt = dFlux_dx * vRelX + dFlux_dy * vRelY;

  // Faraday-Lenz law: induced axial magnetic field opposes dPhi/dt
  // emfAxis > 0 => induced B_ind points RIGHT (+x) => Right end of coil acts as N pole
  // emfAxis < 0 => induced B_ind points LEFT (-x) => Left end of coil acts as N pole
  const emfAxis = -dFlux_dt * IC.EMF_SCALE;
  const inducedCurrentAxis = circuitClosed ? emfAxis : 0;

  // Map induced B_ind direction to front-face current & galvanometer deflection via winding chirality
  // Recall solenoid rule: axisSign = -frontCurrentDirY => frontCurrentDirY = -sign(inducedCurrentAxis)
  const windingSign = winding === 'front-up' ? 1 : -1;
  // Current entering left lead -> exiting right lead has sign = frontCurrentDirY * windingSign
  // Therefore current flowing RIGHT->LEFT through the top galvanometer bridge has sign = +leadRightToLeft
  // When front-down (windingSign=-1) and emfAxis > 0 (N on right, repelling incoming N from right):
  //   frontCurrentDirY = -1 (DOWN in front)
  //   leadLeftToRight = frontCurrentDirY * windingSign = (-1)*(-1) = +1 (into left lead, out right lead)
  //   Top bridge through galvanometer G flows RIGHT -> LEFT => galvoCurrent < 0 (deflects LEFT, matching Fig 2-25!)
  const leadLeftToRightCurrent = -inducedCurrentAxis * windingSign;
  const rawGalvo = clamp(-leadLeftToRightCurrent, -IC.GALVO_MAX_MA, IC.GALVO_MAX_MA);
  const galvoCurrentMa = Math.abs(rawGalvo) < 1e-12 ? 0 : rawGalvo;
  const galvoAngleDeg = galvoCurrentMa === 0 ? 0 : (galvoCurrentMa / IC.GALVO_MAX_MA) * 52;

  const hasCurrent = Math.abs(inducedCurrentAxis) > 0.12;
  const inducedLeftPole = !hasCurrent ? null : inducedCurrentAxis < 0 ? 'N' : 'S';
  const inducedRightPole = !hasCurrent ? null : inducedCurrentAxis > 0 ? 'N' : 'S';

  let status = STATUS.ACTIVE;
  let reason = '';

  if (!circuitClosed) {
    status = STATUS.STOPPED;
    reason =
      Math.abs(emfAxis) > 0.12
        ? '線圈斷路：磁通量雖在變化，但迴路未閉合，感應電流 = 0'
        : '線圈斷路且相對靜止：感應電流 = 0';
  } else if (relSpeed < 0.02) {
    status = STATUS.ZERO;
    const bothMoving = Math.hypot(state.magnetVx ?? 0, state.magnetVy ?? 0) > 0.05;
    reason = bothMoving
      ? '磁棒與線圈等速同向移動（無相對運動，dΦ/dt = 0），感應電流 = 0'
      : '磁棒與線圈相對靜止（磁通量未變化），檢流計指針歸零';
  } else if (!hasCurrent) {
    status = STATUS.ZERO;
    reason = '目前位置磁通量變化率接近零（如正通過線圈正中央或距離過遠），感應電流 ≈ 0';
  } else {
    const dirTxt = galvoCurrentMa < 0 ? '向左偏轉' : '向右偏轉';
    reason = `感應電流 ${Math.abs(galvoCurrentMa).toFixed(1)} mA（示意），檢流計${dirTxt}；線圈感應極性 左${inducedLeftPole}・右${inducedRightPole}`;
  }

  return {
    dx,
    dy,
    vRelX,
    vRelY,
    relSpeed,
    flux,
    dFlux_dt,
    emfAxis,
    inducedCurrentAxis,
    frontCurrentDirY: !hasCurrent ? 0 : inducedCurrentAxis > 0 ? -1 : 1,
    galvoCurrentMa,
    galvoAngleDeg,
    inducedLeftPole,
    inducedRightPole,
    hasCurrent,
    status,
    reason,
  };
}

/**
 * 2-4B DC / AC Generator (Textbook p.60-61, Fig 2-27, 2-28)
 *
 * Angle convention matching Fig 2-27:
 *   theta = 0°  : coil plane parallel to B -> 0 field lines pass through face (Phi = 0), max |dPhi/dt|
 *   theta = 45° : partial field lines pass through face
 *   theta = 90° : coil plane perpendicular to B -> max field lines pass through face (|Phi| = max), dPhi/dt = 0
 *
 * Config:
 *   ringType: 'dc' (半圓形集電環) | 'ac' (雙圓形集電環)
 *   magnetOrientation: 'N-S' (N on left, S on right => B = +x, matches Fig 2-27/2-28) | 'S-N' (B = -x)
 *   turns: 10 | 20 | 40
 *   omega: number (rad/s; 0 = stopped, positive = CW as in Fig 2-28, negative = reverse)
 *
 * Progress:
 *   thetaRad: number
 */
export function evaluateGenerator(config, progress = { thetaRad: 0 }) {
  const {
    ringType = 'ac',
    magnetOrientation = 'N-S',
    turns = 20,
    omega = 0,
  } = config;

  const thetaRad = progress.thetaRad ?? 0;
  const bSign = magnetOrientation === 'N-S' ? 1 : -1;

  // Flux Phi = N * B * A * sin(theta)
  const flux = turns * bSign * IC.GEN_AREA_B * Math.sin(thetaRad);
  const fluxNormalized = Math.abs(Math.sin(thetaRad)); // 0 at 0° (parallel), 1 at 90° (perpendicular)

  // Internal coil EMF: -dPhi/dt = -N * B * A * omega * cos(theta)
  const cosT = Math.cos(thetaRad);
  const coilEmf = -turns * bSign * IC.GEN_AREA_B * omega * cosT * IC.GEN_EMF_SCALE;

  let externalCurrentMa = 0;
  let inCommutatorGap = false;
  if (ringType === 'dc') {
    if (Math.abs(cosT) < IC.GEN_GAP_COS) {
      inCommutatorGap = true;
      externalCurrentMa = 0;
    } else {
      // Split-ring commutator rectifies coil EMF so external current stays unidirectional
      // Polarity reverses if omega or magnet orientation reverses
      const dcSign = -Math.sign(bSign * omega || 1);
      externalCurrentMa = dcSign * Math.abs(coilEmf);
    }
  } else {
    // Slip rings pass coil EMF directly as AC
    externalCurrentMa = coilEmf;
  }

  externalCurrentMa = clamp(externalCurrentMa, -IC.GALVO_MAX_MA, IC.GALVO_MAX_MA);
  if (Math.abs(externalCurrentMa) < 1e-12) externalCurrentMa = 0;
  const galvoAngleDeg = externalCurrentMa === 0 ? 0 : (externalCurrentMa / IC.GALVO_MAX_MA) * 52;
  const bulbBrightness = clamp((Math.abs(externalCurrentMa) / IC.GALVO_MAX_MA) ** 1.35, 0, 1);
  const angleDeg = (((thetaRad * 180) / Math.PI) % 360 + 360) % 360;

  let status = STATUS.ACTIVE;
  let reason = '';

  if (Math.abs(omega) < 1e-4) {
    status = STATUS.STOPPED;
    reason = '線圈靜止（轉速 = 0）：穿過線圈面的磁力線數未改變，感應電流 = 0，燈泡不亮';
  } else if (inCommutatorGap || Math.abs(externalCurrentMa) < 0.25) {
    status = STATUS.ZERO;
    reason = '線圈轉至垂直磁場（90°／270°）：穿過磁力線數最多，但瞬間變化率為 0，感應電流過零';
  } else {
    const modeLabel = ringType === 'dc' ? '直流發電機（半圓形集電環：電流方向固定）' : '交流發電機（雙圓形集電環：電流正負交替）';
    reason = `${modeLabel}｜輸出 ${externalCurrentMa >= 0 ? '+' : ''}${externalCurrentMa.toFixed(1)} mA（示意）`;
  }

  return {
    ringType,
    thetaRad,
    angleDeg,
    omega,
    bSign,
    flux,
    fluxNormalized,
    coilEmf,
    externalCurrentMa,
    galvoAngleDeg,
    bulbBrightness,
    inCommutatorGap,
    status,
    reason,
  };
}
