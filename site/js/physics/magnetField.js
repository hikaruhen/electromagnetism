import { clamp } from '../core/coords.js';
import { MAGNET_CONSTANTS as MC, STATUS } from './constants.js';

/**
 * Compute pole positions for a bar magnet or U-shaped magnet.
 * Magnet definition:
 *   { id, type: 'bar'|'u', x, y, angle, halfLength, strength }
 * Convention:
 *   - Bar magnet: angle = 0 => N at +x, S at -x. angle = PI => N at -x, S at +x.
 *   - U magnet: angle = 0 => opening faces right (+x), N on upper tip (+y), S on lower tip (-y).
 *     flipped: true swaps N and S poles.
 */
export function getMagnetPoles(magnet) {
  const halfLen = magnet.halfLength ?? MC.DEFAULT_HALF_LENGTH;
  const q = (magnet.strength ?? 1) * MC.POLE_STRENGTH;
  const c = Math.cos(magnet.angle || 0);
  const s = Math.sin(magnet.angle || 0);

  if (magnet.type === 'u') {
    const tipX = halfLen * 0.85;
    const armY = magnet.armHalfSep ?? MC.U_ARM_HALF_SEP;
    const sign = magnet.flipped ? -1 : 1;
    // Local coords: upper jaw (+tipX, +armY), lower jaw (+tipX, -armY)
    const upper = {
      x: magnet.x + tipX * c - armY * s,
      y: magnet.y + tipX * s + armY * c,
      q: sign * q,
      pole: sign > 0 ? 'N' : 'S',
    };
    const lower = {
      x: magnet.x + tipX * c - (-armY) * s,
      y: magnet.y + tipX * s + (-armY) * c,
      q: -sign * q,
      pole: sign > 0 ? 'S' : 'N',
    };
    return [upper, lower];
  }

  // Bar magnet
  const sign = magnet.flipped ? -1 : 1;
  const nX = magnet.x + sign * halfLen * c;
  const nY = magnet.y + sign * halfLen * s;
  const sX = magnet.x - sign * halfLen * c;
  const sY = magnet.y - sign * halfLen * s;
  return [
    { x: nX, y: nY, q: +q, pole: 'N' },
    { x: sX, y: sY, q: -q, pole: 'S' },
  ];
}

/**
 * Evaluate 2D magnetic field B(x, y) from an array of magnets by pole-pair superposition.
 */
export function evaluateMagnetField(x, y, magnets) {
  let bx = 0;
  let by = 0;
  const soft2 = MC.SOFTENING * MC.SOFTENING;

  for (const mag of magnets) {
    if (!mag || mag.strength === 0) continue;
    const poles = getMagnetPoles(mag);
    for (const p of poles) {
      const dx = x - p.x;
      const dy = y - p.y;
      const r2 = dx * dx + dy * dy + soft2;
      const invR3 = 1 / (r2 * Math.sqrt(r2));
      bx += p.q * dx * invR3;
      by += p.q * dy * invR3;
    }
  }

  const magnitude = Math.hypot(bx, by);
  const isZero = magnitude < MC.NULL_FIELD_THRESHOLD;

  return {
    bx,
    by,
    magnitude,
    angleRad: isZero ? null : Math.atan2(by, bx),
    status: isZero ? STATUS.ZERO : STATUS.ACTIVE,
    reason: isZero ? '磁場相消（零場點），磁針無固定指向' : '磁針 N 極指向該處磁場切線方向',
  };
}

/**
 * Check if point (x, y) is inside a magnet's solid body (so external field lines stop cleanly at poles).
 */
export function isInsideMagnetBody(x, y, magnet, pad = 0.06) {
  const dx = x - magnet.x;
  const dy = y - magnet.y;
  const c = Math.cos(-(magnet.angle || 0));
  const s = Math.sin(-(magnet.angle || 0));
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const halfLen = magnet.halfLength ?? MC.DEFAULT_HALF_LENGTH;

  if (magnet.type === 'u') {
    const armY = magnet.armHalfSep ?? MC.U_ARM_HALF_SEP;
    const thick = 0.36 + pad;
    // Back yoke on left, upper and lower arms extending right
    const inBack = lx >= -halfLen - pad && lx <= -halfLen + 0.62 + pad && Math.abs(ly) <= armY + thick;
    const inUpper = lx >= -halfLen - pad && lx <= halfLen * 0.92 + pad && Math.abs(ly - armY) <= thick;
    const inLower = lx >= -halfLen - pad && lx <= halfLen * 0.92 + pad && Math.abs(ly + armY) <= thick;
    return inBack || inUpper || inLower;
  }

  const halfH = 0.42 + pad;
  return Math.abs(lx) <= halfLen + pad && Math.abs(ly) <= halfH;
}

/**
 * Trace smooth non-intersecting RK4 magnetic field lines from every N pole (and backward from S poles if needed).
 * Returns array of polylines: [{ points: [{x, y}, ...], arrows: [{x, y, angleRad}] }]
 */
export function traceMagneticFieldLines(magnets, bounds = { minX: -9, maxX: 9, minY: -5, maxY: 5 }, seedsPerPole) {
  const effectiveSeeds =
    seedsPerPole ?? (magnets.length <= 2 ? 10 : magnets.length <= 4 ? 8 : 6);
  const lines = [];
  const step = 0.14;
  const maxSteps = 220;

  function traceFrom(startX, startY, dir) {
    const pts = [{ x: startX, y: startY }];
    let cx = startX;
    let cy = startY;

    for (let i = 0; i < maxSteps; i++) {
      const k1 = evaluateMagnetField(cx, cy, magnets);
      if (k1.magnitude < 1e-4) break;
      const ux1 = (dir * k1.bx) / k1.magnitude;
      const uy1 = (dir * k1.by) / k1.magnitude;

      const k2 = evaluateMagnetField(cx + 0.5 * step * ux1, cy + 0.5 * step * uy1, magnets);
      if (k2.magnitude < 1e-4) break;
      const ux2 = (dir * k2.bx) / k2.magnitude;
      const uy2 = (dir * k2.by) / k2.magnitude;

      const k3 = evaluateMagnetField(cx + 0.5 * step * ux2, cy + 0.5 * step * uy2, magnets);
      if (k3.magnitude < 1e-4) break;
      const ux3 = (dir * k3.bx) / k3.magnitude;
      const uy3 = (dir * k3.by) / k3.magnitude;

      const k4 = evaluateMagnetField(cx + step * ux3, cy + step * uy3, magnets);
      if (k4.magnitude < 1e-4) break;
      const ux4 = (dir * k4.bx) / k4.magnitude;
      const uy4 = (dir * k4.by) / k4.magnitude;

      const nx = cx + (step / 6) * (ux1 + 2 * ux2 + 2 * ux3 + ux4);
      const ny = cy + (step / 6) * (uy1 + 2 * uy2 + 2 * uy3 + uy4);

      if (nx < bounds.minX - 0.5 || nx > bounds.maxX + 0.5 || ny < bounds.minY - 0.5 || ny > bounds.maxY + 0.5) {
        pts.push({ x: nx, y: ny });
        break;
      }

      let hitBody = false;
      for (const m of magnets) {
        if (i > 2 && isInsideMagnetBody(nx, ny, m, 0.02)) {
          pts.push({ x: nx, y: ny });
          hitBody = true;
          break;
        }
      }
      if (hitBody) break;

      pts.push({ x: nx, y: ny });
      cx = nx;
      cy = ny;
    }

    if (dir < 0) pts.reverse();
    return pts;
  }

  for (const mag of magnets) {
    const poles = getMagnetPoles(mag);
    const nPole = poles.find((p) => p.pole === 'N');
    const sPole = poles.find((p) => p.pole === 'S');

    // Emit around N pole (outward along +B)
    if (nPole) {
      for (let k = 0; k < effectiveSeeds; k++) {
        const theta = ((k + 0.5) / effectiveSeeds) * 2 * Math.PI;
        const sx = nPole.x + 0.52 * Math.cos(theta);
        const sy = nPole.y + 0.52 * Math.sin(theta);
        if (isInsideMagnetBody(sx, sy, mag, 0.01)) continue;
        const pts = traceFrom(sx, sy, +1);
        if (pts.length >= 6) {
          lines.push({ points: pts });
        }
      }
    }

    // Also emit inward lines from S pole for open lines reaching boundary (makes single-bar & like-pole diagrams symmetric)
    if (sPole) {
      const sSeeds = Math.max(5, Math.floor(effectiveSeeds * 0.8));
      for (let k = 0; k < sSeeds; k++) {
        const theta = ((k + 0.5) / sSeeds) * 2 * Math.PI;
        const sx = sPole.x + 0.52 * Math.cos(theta);
        const sy = sPole.y + 0.52 * Math.sin(theta);
        if (isInsideMagnetBody(sx, sy, mag, 0.01)) continue;
        const pts = traceFrom(sx, sy, -1);
        const start = pts[0];
        const fromEdge =
          start.x <= bounds.minX || start.x >= bounds.maxX || start.y <= bounds.minY || start.y >= bounds.maxY;
        if (fromEdge && pts.length >= 6) {
          lines.push({ points: pts });
        }
      }
    }
  }

  // Compute clean arrow placement along each polyline (guaranteed tangent to +B)
  return lines.map((line) => {
    const pts = line.points;
    const arrows = [];
    const midIdx = Math.floor(pts.length * 0.48);
    if (midIdx > 1 && midIdx < pts.length - 1) {
      const a = pts[midIdx - 1];
      const b = pts[midIdx + 1];
      arrows.push({
        x: pts[midIdx].x,
        y: pts[midIdx].y,
        angleRad: Math.atan2(b.y - a.y, b.x - a.x),
      });
    }
    return { points: pts, arrows };
  });
}

/**
 * Activity 2-1: Magnetization & History Model (Temporary vs Permanent vs Non-magnetic).
 *
 * Setup:
 *   - Vertical bar magnet draggable vertically at y = magnetY (bottom pole at magnetY - 1.3).
 *   - bottomPole: 'N' | 'S' (polarity facing downward toward object).
 *   - material: 'iron' (鐵製迴紋針 - temporary) | 'steel' (鋼釘 - permanent) | 'rubber' (橡皮筋 - non-magnetic).
 *   - progress: { magnetization: number (-1..1), remanence: number (-1..1), clipsHeld: number (0..3) }
 *
 * Sign convention:
 *   magnetization > 0 => top of object is S, bottom of object is N (induced when magnet bottom is N).
 *   magnetization < 0 => top of object is N, bottom of object is S (induced when magnet bottom is S).
 */
export function stepMagnetization(config, progress, dt = 0.016) {
  const { magnetY, bottomPole = 'N', material = 'iron' } = config;
  const objectTopY = 0.3;
  const magnetBottomY = magnetY - 1.3;
  const gap = Math.max(0.05, magnetBottomY - objectTopY);

  // Field at object top due to magnet bottom pole
  const poleSign = bottomPole === 'N' ? 1 : -1;
  const bMag = MC.POLE_STRENGTH / ((gap + 0.65) ** 2);
  const bSigned = poleSign * bMag;

  let m = progress.magnetization ?? 0;
  let rem = progress.remanence ?? 0;

  if (material === 'rubber') {
    return {
      progress: { magnetization: 0, remanence: 0, clipsHeld: 0 },
      derived: {
        bExt: bMag,
        gap,
        magnetization: 0,
        remanence: 0,
        topPole: null,
        bottomPole: null,
        attractedToMagnet: false,
        clipsHeld: 0,
        status: STATUS.ZERO,
        reason: '橡皮筋為非磁性物質，無法被磁化也不受磁力吸引',
      },
    };
  }

  if (material === 'iron') {
    const targetM =
      bMag >= MC.IRON_MAG_THRESHOLD
        ? poleSign * clamp((bMag - MC.IRON_MAG_THRESHOLD) / (MC.IRON_SATURATION - MC.IRON_MAG_THRESHOLD), 0, 1)
        : 0;
    const rate = Math.abs(targetM) > Math.abs(m) ? 10.0 : MC.IRON_DECAY_RATE;
    const alpha = clamp(rate * dt, 0, 1);
    m = m + (targetM - m) * alpha;
    if (Math.abs(m) < 0.01 && targetM === 0) m = 0;
    rem = 0;
  } else if (material === 'steel') {
    // Hard ferromagnetic: once field exceeds coercive threshold, updates permanent remanence
    if (bMag >= MC.STEEL_COERCIVE_B) {
      const inducedRem =
        poleSign *
        clamp(
          ((bMag - MC.STEEL_COERCIVE_B) / (MC.IRON_SATURATION - MC.STEEL_COERCIVE_B)) * MC.STEEL_MAX_REMANENT,
          0,
          MC.STEEL_MAX_REMANENT
        );
      // Either strengthens same-sign remanence or reverses it if strong opposite pole approaches
      if (Math.sign(inducedRem) === Math.sign(rem)) {
        rem = Math.abs(inducedRem) > Math.abs(rem) ? inducedRem : rem;
      } else {
        rem = inducedRem;
      }
    }
    const instantExtra =
      bMag >= MC.IRON_MAG_THRESHOLD
        ? poleSign * clamp((bMag - MC.IRON_MAG_THRESHOLD) / (MC.IRON_SATURATION * 2.5), 0, 0.2)
        : 0;
    const targetM = clamp(rem + instantExtra, -1, 1);
    const alpha = clamp(8.0 * dt, 0, 1);
    m = m + (targetM - m) * alpha;
  }

  const absM = Math.abs(m);
  const attractedToMagnet = bMag >= MC.IRON_MAG_THRESHOLD && gap <= 2.4;
  // Number of chain paperclips below object held by its current magnetization
  let clipsHeld = 0;
  if (absM >= 0.72) clipsHeld = 3;
  else if (absM >= 0.48) clipsHeld = 2;
  else if (absM >= MC.IRON_PICKUP_MIN_M) clipsHeld = 1;

  const topPole = absM >= 0.12 ? (m > 0 ? 'S' : 'N') : null;
  const inducedBottomPole = absM >= 0.12 ? (m > 0 ? 'N' : 'S') : null;

  let status = STATUS.ACTIVE;
  let reason = '';
  if (absM < 0.05) {
    status = STATUS.ZERO;
    reason =
      material === 'iron'
        ? '磁鐵遠離，鐵製迴紋針磁性消失（暫時磁鐵），下方迴紋針掉落'
        : '尚未靠近強磁鐵磁化，鋼釘目前無磁性';
  } else if (material === 'steel' && bMag < MC.IRON_MAG_THRESHOLD) {
    reason = `磁鐵已移離，鋼釘仍保有殘餘磁性（永久磁鐵），可吸住 ${clipsHeld} 根迴紋針`;
  } else if (material === 'iron' && bMag < MC.IRON_MAG_THRESHOLD) {
    reason = '磁鐵移離中，鐵製迴紋針磁性快速消退，下方迴紋針陸續掉落';
  } else {
    const label = material === 'iron' ? '鐵製迴紋針' : '鋼釘';
    reason = `${label}受磁化（上端 ${topPole}、下端 ${inducedBottomPole}），可吸引下方 ${clipsHeld} 根迴紋針`;
  }

  return {
    progress: { magnetization: m, remanence: rem, clipsHeld },
    derived: {
      bExt: bMag,
      bSigned,
      gap,
      magnetization: m,
      remanence: rem,
      topPole,
      bottomPole: inducedBottomPole,
      attractedToMagnet,
      clipsHeld,
      status,
      reason,
    },
  };
}
