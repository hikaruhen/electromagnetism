import { cross3, vec3, worldVecToCompassDeg } from '../core/coords.js';
import { CURRENT_CONSTANTS as CC, STATUS } from './constants.js';

/**
 * 2-2a Straight Current-Carrying Wire (Experiment 2-1 & Cross-Section View)
 *
 * Right-handed 3D coordinates:
 *   +x : East (Right)
 *   +y : North (Up on tabletop)
 *   +z : Upward out of table / out of screen (⊙); -z : into table / screen (⊗)
 *
 * Config:
 *   viewMode: 'tabletop' | 'cross-section'
 *   switchClosed: boolean
 *   batteryCells: 0 | 1 | 2 | 3
 *   batteryPolarity: 1 | -1
 *     - In tabletop mode (wireOrientation 'NS'): +1 => current flows South→North (+y); -1 => North→South (-y)
 *     - In tabletop mode (wireOrientation 'EW'): +1 => current flows West→East (+x); -1 => East→West (-x)
 *     - In cross-section mode: +1 => current OUT of page (+z, ⊙); -1 => INTO page (-z, ⊗)
 *   wireOrientation: 'NS' | 'EW' (tabletop mode)
 *   earthFieldEnabled: boolean
 *   compass:
 *     - tabletop: { placement: 'below' | 'above', distance: number (0.5..3.0), lateralOffset: number }
 *       (z = -distance if below, +distance if above)
 *     - cross-section: { x, y } in world units around wire at (0, 0)
 */
export function evaluateStraightWire(config) {
  const {
    viewMode = 'tabletop',
    switchClosed = false,
    batteryCells = 1,
    batteryPolarity = 1,
    wireOrientation = 'NS',
    earthFieldEnabled = true,
  } = config;

  const currentMag = switchClosed ? batteryCells * CC.CURRENT_PER_CELL : 0;
  const currentSigned = currentMag * (batteryPolarity >= 0 ? 1 : -1);
  const circuitActive = currentMag > 0;

  let currentDirVec;
  if (viewMode === 'cross-section') {
    currentDirVec = vec3(0, 0, batteryPolarity >= 0 ? 1 : -1);
  } else if (wireOrientation === 'EW') {
    currentDirVec = vec3(batteryPolarity >= 0 ? 1 : -1, 0, 0);
  } else {
    currentDirVec = vec3(0, batteryPolarity >= 0 ? 1 : -1, 0);
  }

  const earthVec = earthFieldEnabled && viewMode === 'tabletop' ? vec3(0, CC.EARTH_FIELD, 0) : vec3(0, 0, 0);

  /**
   * Compute 3D B_wire at a given 3D point relative to the wire (passing through origin).
   */
  function wireFieldAt(px, py, pz) {
    if (!circuitActive) return { bx: 0, by: 0, bz: 0, r: 0, magnitude: 0 };

    // Perpendicular displacement vector from wire axis to point P
    let rVec;
    if (viewMode === 'cross-section') {
      rVec = vec3(px, py, 0);
    } else if (wireOrientation === 'EW') {
      rVec = vec3(0, py, pz);
    } else {
      rVec = vec3(px, 0, pz);
    }

    const rRaw = Math.hypot(rVec.x, rVec.y, rVec.z);
    const r = Math.max(CC.WIRE_MIN_R, rRaw);
    const rHat = rRaw > 1e-9 ? { x: rVec.x / rRaw, y: rVec.y / rRaw, z: rVec.z / rRaw } : vec3(0, 0, 0);

    // Ampère's right-hand rule: B_dir = I_hat × r_hat
    const dir = cross3(currentDirVec, rHat);
    const bMag = (CC.WIRE_K * currentMag) / r;
    return {
      bx: dir.x * bMag,
      by: dir.y * bMag,
      bz: dir.z * bMag,
      r,
      magnitude: bMag,
    };
  }

  // Evaluate primary compass
  let compassPos;
  if (viewMode === 'cross-section') {
    const cx = config.compass?.x ?? 2.2;
    const cy = config.compass?.y ?? 0;
    compassPos = vec3(cx, cy, 0);
  } else {
    const dist = Math.max(CC.WIRE_MIN_R, config.compass?.distance ?? 1.0);
    const zSign = config.compass?.placement === 'above' ? 1 : -1;
    const lateral = config.compass?.lateralOffset ?? 0;
    compassPos = wireOrientation === 'NS' ? vec3(lateral, 0, zSign * dist) : vec3(0, lateral, zSign * dist);
  }

  const bWire = wireFieldAt(compassPos.x, compassPos.y, compassPos.z);
  // Horizontal compass only rotates in the x-y plane
  const bNetX = bWire.bx + earthVec.x;
  const bNetY = bWire.by + earthVec.y;
  const bNetHorizMag = Math.hypot(bNetX, bNetY);

  const wireHorizMag = Math.hypot(bWire.bx, bWire.by);
  const netIsZero = bNetHorizMag < CC.NULL_FIELD_THRESHOLD;

  const headingDeg = netIsZero ? null : worldVecToCompassDeg(bNetX, bNetY);
  const fieldAngleRad = netIsZero ? null : Math.atan2(bNetY, bNetX);

  let status = STATUS.ACTIVE;
  let reason = '';

  if (!switchClosed) {
    status = STATUS.STOPPED;
    reason =
      viewMode === 'tabletop' && earthFieldEnabled
        ? '斷路（I = 0）：無導線磁場，磁針僅受地磁作用指向北方'
        : '斷路（I = 0）：無電流通過，導線周圍無磁場';
  } else if (batteryCells === 0) {
    status = STATUS.ZERO;
    reason =
      viewMode === 'tabletop' && earthFieldEnabled
        ? '電池 0 顆（I = 0）：無導線磁場，磁針僅指向北方'
        : '電池 0 顆（I = 0）：無導線磁場';
  } else if (netIsZero) {
    status = STATUS.ZERO;
    reason = '導線磁場與地磁等大反向相消（淨水平磁場 ≈ 0），磁針無固定指向';
  } else if (viewMode === 'tabletop' && wireHorizMag < CC.NULL_FIELD_THRESHOLD && bWire.magnitude > CC.NULL_FIELD_THRESHOLD) {
    status = STATUS.ACTIVE;
    reason = '導線磁場垂直桌面，水平磁針不因導線磁場偏轉';
  } else if (viewMode === 'tabletop' && earthFieldEnabled && Math.abs(bWire.bx) < 1e-5 && bWire.by > 0) {
    status = STATUS.ACTIVE;
    reason = '導線磁場與地磁同向（皆向北），加大電流磁針仍指向北方不偏轉';
  } else if (viewMode === 'cross-section') {
    const sense = batteryPolarity >= 0 ? '逆時針（電流流出紙面 ⊙）' : '順時針（電流流入紙面 ⊗）';
    reason = `同心圓磁場方向：${sense}，距離愈遠磁場愈弱`;
  } else {
    const sideLabel = config.compass?.placement === 'above' ? '導線上方' : '導線下方';
    const deflectDir =
      Math.abs(headingDeg) < 1
        ? '指向正北'
        : headingDeg > 0
          ? `向東（右）偏轉 ${Math.abs(headingDeg).toFixed(0)}°`
          : `向西（左）偏轉 ${Math.abs(headingDeg).toFixed(0)}°`;
    reason = `磁針在${sideLabel}：${deflectDir}（B_導線 ∝ I / r）`;
  }

  return {
    viewMode,
    switchClosed,
    batteryCells,
    currentMag,
    currentSigned,
    currentDirVec,
    circuitActive,
    earthVec,
    compassPos,
    bWire,
    bNet: { x: bNetX, y: bNetY, magnitude: bNetHorizMag },
    headingDeg,
    fieldAngleRad,
    compassIndeterminate: netIsZero,
    wireFieldAt,
    // For cross-section concentric rings: +1 = CCW (⊙), -1 = CW (⊗), 0 = none
    concentricSense: !circuitActive ? 0 : batteryPolarity >= 0 ? 1 : -1,
    status,
    reason,
  };
}
