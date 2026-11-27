import { clamp, worldVecToCompassDeg } from '../core/coords.js';
import { CURRENT_CONSTANTS as CC, MAGNET_CONSTANTS as MC, STATUS } from './constants.js';

/**
 * 2-2b Solenoid & Electromagnet (Textbook p.49-51, Fig 2-18, 2-19, 2-20, Example 2-4)
 *
 * Solenoid lies horizontally along x-axis:
 *   center: (cx, cy), length: L, totalTurns: N => turnDensity n = N / L
 *   winding: 'front-down' (like Fig 2-19 when + on left -> front wires go DOWN -> thumb RIGHT -> right is N)
 *            | 'front-up' (when + on left -> front wires go UP -> thumb LEFT -> left is N)
 *   batteryPolarity: +1 (left terminal +, right terminal -: current enters left, exits right)
 *                  | -1 (right terminal +, left terminal -: current enters right, exits left)
 *   switchClosed: boolean
 *   batteryCells: 0 | 1 | 2 | 3
 *   coreInsertion: 0..1 (fraction of soft iron core inside solenoid)
 */
export function evaluateSingleSolenoid(sol) {
  const {
    cx = 0,
    cy = 0,
    length = 4.4,
    turns = 12,
    winding = 'front-down',
    switchClosed = false,
    batteryCells = 2,
    batteryPolarity = 1,
    coreInsertion = 0,
  } = sol;

  const currentMag = switchClosed ? batteryCells * CC.CURRENT_PER_CELL : 0;
  const active = currentMag > 0;
  const turnDensity = turns / length; // n = N / L (Textbook Q3 p.57)
  const clampedInsertion = clamp(coreInsertion, 0, 1);

  // Direction of current on the FRONT face of the horizontal coil (+1 = UP, -1 = DOWN)
  const leadSign = batteryPolarity >= 0 ? 1 : -1;
  const windingSign = winding === 'front-up' ? 1 : -1;
  const frontCurrentDirY = active ? leadSign * windingSign : 0;

  // Ampère's Right-Hand Rule:
  // Front face is at +z; vector from front wire to coil axis is -z.
  // (frontCurrentDirY * ŷ) × (-ẑ) = -frontCurrentDirY * x̂
  // => front DOWN (-1) gives +x (Right end = N); front UP (+1) gives -x (Left end = N).
  const axisSign = active ? -frontCurrentDirY : 0;

  const coreFactor = 1 + CC.CORE_GAIN * clampedInsertion;
  const internalFieldMag = active ? CC.SOLENOID_K * currentMag * turnDensity * coreFactor : 0;

  const leftPole = !active ? null : axisSign < 0 ? 'N' : 'S';
  const rightPole = !active ? null : axisSign > 0 ? 'N' : 'S';

  return {
    cx,
    cy,
    length,
    turns,
    turnDensity,
    winding,
    switchClosed,
    batteryCells,
    batteryPolarity,
    coreInsertion: clampedInsertion,
    currentMag,
    active,
    frontCurrentDirY,
    axisSign,
    internalFieldMag,
    leftPole,
    rightPole,
    ironCoreMagnetized: active && clampedInsertion > 0.05,
  };
}

/**
 * Evaluate magnetic field vector B(x, y) produced by one or more energized solenoids.
 * Inside the solenoid bore, the field is uniform along axisSign * x̂ with magnitude internalFieldMag.
 * Outside the solenoid, the field matches the equivalent dipole pole-pair at its left/right ends,
 * smoothly blended near the bore ends.
 */
export function evaluateSolenoidFieldAt(x, y, evaluatedSolenoids, earthField = { x: 0, y: 0 }) {
  let bx = earthField.x;
  let by = earthField.y;
  let bSolX = 0;
  let bSolY = 0;
  const soft2 = 0.45 * 0.45;

  for (const s of evaluatedSolenoids) {
    if (!s.active || s.internalFieldMag <= 0) continue;

    const halfL = s.length / 2;
    const halfR = 0.65;
    const dx = x - s.cx;
    const dy = y - s.cy;

    // Inside the solenoid bore: uniform internal field (S -> N inside coil)
    if (Math.abs(dx) <= halfL * 0.92 && Math.abs(dy) <= halfR) {
      bSolX += s.axisSign * s.internalFieldMag;
      continue;
    }

    // Outside: equivalent end-poles at left (-halfL) and right (+halfL)
    // Scale pole strength so external axial field just outside end matches internalFieldMag smoothly
    const q = s.axisSign * s.internalFieldMag * 1.9;
    const rightX = s.cx + halfL;
    const leftX = s.cx - halfL;

    const dxR = x - rightX;
    const dyR = y - s.cy;
    const r2R = dxR * dxR + dyR * dyR + soft2;
    const invR3R = 1 / (r2R * Math.sqrt(r2R));

    const dxL = x - leftX;
    const dyL = y - s.cy;
    const r2L = dxL * dxL + dyL * dyL + soft2;
    const invR3L = 1 / (r2L * Math.sqrt(r2L));

    bSolX += q * (dxR * invR3R - dxL * invR3L);
    bSolY += q * (dyR * invR3R - dyL * invR3L);
  }

  bx += bSolX;
  by += bSolY;
  const solMag = Math.hypot(bSolX, bSolY);
  const netMag = Math.hypot(bx, by);
  const isZero = netMag < CC.NULL_FIELD_THRESHOLD;

  return {
    bx,
    by,
    bSolX,
    bSolY,
    solMagnitude: solMag,
    magnitude: netMag,
    angleRad: isZero ? null : Math.atan2(by, bx),
    headingDeg: isZero ? null : worldVecToCompassDeg(bx, by),
    status: isZero ? STATUS.ZERO : STATUS.ACTIVE,
  };
}

/**
 * Evaluate full 2-2b Solenoid scene (single electromagnet or Example 2-4 dual-coil mode).
 */
export function evaluateSolenoidScene(config) {
  const mode = config.solenoidMode || 'single'; // 'single' | 'dual'
  const earthEnabled = config.earthFieldEnabled ?? false;
  const earthField = earthEnabled ? { x: 0, y: CC.EARTH_FIELD * 0.55 } : { x: 0, y: 0 };

  if (mode === 'dual') {
    const leftSol = evaluateSingleSolenoid({
      cx: -3.2,
      cy: 0,
      length: 3.2,
      turns: config.turns ?? 12,
      winding: config.leftWinding ?? 'front-up',
      switchClosed: config.leftSwitchClosed ?? false,
      batteryCells: config.batteryCells ?? 2,
      batteryPolarity: config.leftPolarity ?? 1,
      coreInsertion: 0,
    });
    const rightSol = evaluateSingleSolenoid({
      cx: 3.2,
      cy: 0,
      length: 3.2,
      turns: config.turns ?? 12,
      winding: config.rightWinding ?? 'front-up',
      switchClosed: config.rightSwitchClosed ?? false,
      batteryCells: config.batteryCells ?? 2,
      batteryPolarity: config.rightPolarity ?? 1,
      coreInsertion: 0,
    });
    const solenoids = [leftSol, rightSol];
    const probes = [
      { id: 'jia', label: '甲', x: -6.0, y: 0 },
      { id: 'yi', label: '乙', x: 0, y: 0 },
      { id: 'bing', label: '丙', x: 6.0, y: 0 },
    ].map((p) => ({ ...p, field: evaluateSolenoidFieldAt(p.x, p.y, solenoids, earthField) }));

    const anyActive = leftSol.active || rightSol.active;
    const status = anyActive ? STATUS.ACTIVE : STATUS.STOPPED;
    let reason = !anyActive
      ? '兩開關均斷開（無電流），線圈無磁場'
      : `左線圈(${leftSol.active ? `${leftSol.leftPole}-${leftSol.rightPole}` : '斷路'})、右線圈(${rightSol.active ? `${rightSol.leftPole}-${rightSol.rightPole}` : '斷路'})`;

    return {
      mode,
      solenoids,
      probes,
      fieldAt: (x, y) => evaluateSolenoidFieldAt(x, y, solenoids, earthField),
      status,
      reason,
    };
  }

  // Single electromagnet mode
  const coreX = config.coreX ?? 4.8;
  const solHalfL = (config.length ?? 4.4) / 2;
  const coreHalfL = 2.1;
  // Geometric overlap between iron core [coreX - coreHalfL, coreX + coreHalfL] and coil [-solHalfL, +solHalfL]
  const overlapStart = Math.max(-solHalfL, coreX - coreHalfL);
  const overlapEnd = Math.min(solHalfL, coreX + coreHalfL);
  const overlapLen = Math.max(0, overlapEnd - overlapStart);
  const coreInsertion = clamp(overlapLen / (solHalfL * 2), 0, 1);

  const sol = evaluateSingleSolenoid({
    cx: 0,
    cy: 0,
    length: config.length ?? 4.4,
    turns: config.turns ?? 12,
    winding: config.winding ?? 'front-down',
    switchClosed: config.switchClosed ?? false,
    batteryCells: config.batteryCells ?? 2,
    batteryPolarity: config.batteryPolarity ?? 1,
    coreInsertion,
  });

  const compassX = config.compass?.x ?? 3.6;
  const compassY = config.compass?.y ?? 0;
  const compassField = evaluateSolenoidFieldAt(compassX, compassY, [sol], earthField);

  let status = STATUS.ACTIVE;
  let reason = '';
  if (!sol.switchClosed) {
    status = STATUS.STOPPED;
    reason = coreInsertion > 0.05
      ? '斷路（I = 0）：線圈與軟鐵芯磁性皆消失，無磁場產生'
      : '斷路（I = 0）：未通電，線圈無磁場';
  } else if (sol.batteryCells === 0) {
    status = STATUS.ZERO;
    reason = '電池 0 顆（I = 0）：無磁場產生';
  } else {
    const coreTxt = coreInsertion > 0.1 ? `，已插入鐵芯（磁場放大 ${(1 + CC.CORE_GAIN * coreInsertion).toFixed(1)} 倍）` : '（未插鐵芯）';
    reason = `通電電磁鐵：左端 ${sol.leftPole} 極、右端 ${sol.rightPole} 極，n = ${sol.turnDensity.toFixed(1)} 匝/單位長${coreTxt}`;
  }

  return {
    mode,
    solenoid: sol,
    solenoids: [sol],
    coreX,
    coreInsertion,
    compass: { x: compassX, y: compassY, field: compassField },
    fieldAt: (x, y) => evaluateSolenoidFieldAt(x, y, [sol], earthField),
    status,
    reason,
  };
}
