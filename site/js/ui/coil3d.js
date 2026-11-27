/**
 * Shared 3D Oblique-Perspective Renderer for DC Motor (2-3b) and DC/AC Generator (2-4b).
 *
 * 3D Right-Handed Coordinate Frame centered at coil center (0, 0, 0):
 *   +x : Right (toward right field magnet)
 *   +y : Up
 *   +z : Forward along rotation shaft toward viewer (commutator / slip rings sit at +z)
 *
 * Projection:
 *   sx = cx + x * 0.96 - z * 0.34
 *   sy = cy - y * 0.92 + z * 0.27
 */

export function project3D(x, y, z, cx, cy, zScaleY = 0.27) {
  return {
    x: cx + x * 0.96 - z * 0.34,
    y: cy - y * 0.92 + z * zScaleY,
  };
}

/**
 * Draw a solid shaded 3D rectangular magnet pole block (left or right stator magnet).
 */
export function render3DStatorMagnet(side, pole, cx, cy, { xOffset = 148, halfW = 36, halfH = 68, halfZ = 56, zScaleY = 0.27 } = {}) {
  const isN = pole === 'N';
  const colFront = isN ? '#dc2626' : '#2563eb';
  const colTop = isN ? '#ef4444' : '#3b82f6';
  const colSide = isN ? '#b91c1c' : '#1d4ed8';

  const x0 = side === 'left' ? -xOffset - halfW : xOffset - halfW;
  const x1 = side === 'left' ? -xOffset + halfW : xOffset + halfW;

  const p = (x, y, z) => project3D(x, y, z, cx, cy, zScaleY);
  const fTL = p(x0, halfH, halfZ);
  const fTR = p(x1, halfH, halfZ);
  const fBR = p(x1, -halfH, halfZ);
  const fBL = p(x0, -halfH, halfZ);
  const bTL = p(x0, halfH, -halfZ);
  const bTR = p(x1, halfH, -halfZ);
  const bBR = p(x1, -halfH, -halfZ);

  const pts = (arr) => arr.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
  const labelPos = p((x0 + x1) / 2, 0, halfZ);

  return `
    <g filter="url(#soft-shadow)">
      <!-- Top face -->
      <polygon points="${pts([bTL, bTR, fTR, fTL])}" fill="${colTop}" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round" />
      <!-- Right-facing side face (visible due to 3/4 oblique camera) -->
      <polygon points="${pts([fTR, bTR, bBR, fBR])}" fill="${colSide}" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round" />
      <!-- Front face -->
      <polygon points="${pts([fTL, fTR, fBR, fBL])}" fill="${colFront}" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round" />
      <text x="${labelPos.x.toFixed(1)}" y="${(labelPos.y + 9).toFixed(1)}" text-anchor="middle" font-size="25" font-weight="800" fill="#ffffff">${pole}</text>
    </g>
  `;
}

/**
 * Draw 3D magnetic field lines running between the left and right stator magnets.
 */
export function render3DFieldLines(cx, cy, dirX, { xSpan = 104, ys = [-42, 0, 42], zs = [-26, 26], zScaleY = 0.27 } = {}) {
  let out = '';
  for (const z of zs) {
    for (const y of ys) {
      const a = project3D(dirX > 0 ? -xSpan : xSpan, y, z, cx, cy, zScaleY);
      const b = project3D(dirX > 0 ? xSpan : -xSpan, y, z, cx, cy, zScaleY);
      out += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#7c3aed" stroke-width="1.6" stroke-dasharray="6 4" marker-end="url(#arrow-b)" opacity="${z < 0 ? '0.38' : '0.58'}" />`;
    }
  }
  return out;
}

/**
 * Render a 3D multi-turn wound rectangular armature coil + shaft + optional force & current arrows.
 *
 * Returns { svg, armAMid, armBMid, frontLeadA, frontLeadB, crankPos } so views can attach
 * hit targets, commutators, or hand cranks cleanly!
 */
export function render3DWoundCoil({
  cx,
  cy,
  angleRad,
  radius = 66,
  halfDepth = 48,
  visualTurns = 4,
  armACurrentIntoPage = 0, // +1 => into page (-z), -1 => out of page (+z), 0 => none
  armAFy = 0,              // >0 => UP (+y), <0 => DOWN (-y)
  showForces = false,
  showCrank = false,
  highlightDragArm = false,
  zScaleY = 0.27,
}) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const p = (x, y, z) => project3D(x, y, z, cx, cy, zScaleY);

  // Back axle stub & optional hand crank at z = -halfDepth - 24
  const shaftBack = p(0, 0, -halfDepth - 28);
  const shaftFront = p(0, 0, halfDepth + 46);
  let backShaftSvg = `<line x1="${shaftBack.x.toFixed(1)}" y1="${shaftBack.y.toFixed(1)}" x2="${p(0, 0, -halfDepth).x.toFixed(1)}" y2="${p(0, 0, -halfDepth).y.toFixed(1)}" stroke="#475569" stroke-width="5" stroke-linecap="round" />`;

  let crankPos = null;
  if (showCrank) {
    const crankAngle = angleRad + 0.35;
    const crankLen = 46;
    const cBase = p(0, 0, -halfDepth - 22);
    const cTip = p(crankLen * Math.cos(crankAngle), crankLen * Math.sin(crankAngle), -halfDepth - 22);
    const cGrip = p(crankLen * Math.cos(crankAngle), crankLen * Math.sin(crankAngle), -halfDepth - 44);
    crankPos = cGrip;
    backShaftSvg += `
      <g filter="url(#soft-shadow)">
        <line x1="${cBase.x.toFixed(1)}" y1="${cBase.y.toFixed(1)}" x2="${cTip.x.toFixed(1)}" y2="${cTip.y.toFixed(1)}" stroke="#334155" stroke-width="5.5" stroke-linecap="round" />
        <line x1="${cTip.x.toFixed(1)}" y1="${cTip.y.toFixed(1)}" x2="${cGrip.x.toFixed(1)}" y2="${cGrip.y.toFixed(1)}" stroke="#ea580c" stroke-width="8" stroke-linecap="round" />
        <circle cx="${cGrip.x.toFixed(1)}" cy="${cGrip.y.toFixed(1)}" r="7" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8" />
        <text x="${(cGrip.x + 12).toFixed(1)}" y="${(cGrip.y - 10).toFixed(1)}" font-size="11" font-weight="800" fill="#9a3412">手搖曲柄</text>
      </g>
    `;
  }

  // Build multi-turn rectangular wound loops!
  // Arm A sits at (+r*c, +r*s), Arm B sits at (-r*c, -r*s)
  let backCrossSvg = '';
  let armASvg = '';
  let armBSvg = '';
  let frontCrossSvg = '';

  const turns = Math.max(2, Math.min(6, visualTurns));
  for (let k = 0; k < turns; k++) {
    const rk = radius - k * 4.8;
    const zk = halfDepth - k * 3.8;
    const aBack = p(rk * c, rk * s, -zk);
    const aFront = p(rk * c, rk * s, zk);
    const bBack = p(-rk * c, -rk * s, -zk);
    const bFront = p(-rk * c, -rk * s, zk);

    const strokeW = k === 0 ? 4.4 : 3.2;
    const colA = k === 0 ? '#ea580c' : '#d97706';
    const colB = k === 0 ? '#0d9488' : '#b45309';
    const colEnd = k === 0 ? '#d97706' : '#92400e';

    backCrossSvg += `<line x1="${aBack.x.toFixed(1)}" y1="${aBack.y.toFixed(1)}" x2="${bBack.x.toFixed(1)}" y2="${bBack.y.toFixed(1)}" stroke="${colEnd}" stroke-width="${strokeW}" stroke-linecap="round" opacity="${k === 0 ? 0.95 : 0.72}" />`;
    armASvg += `<line x1="${aBack.x.toFixed(1)}" y1="${aBack.y.toFixed(1)}" x2="${aFront.x.toFixed(1)}" y2="${aFront.y.toFixed(1)}" stroke="${colA}" stroke-width="${strokeW + 0.5}" stroke-linecap="round" opacity="${k === 0 ? 1 : 0.8}" />`;
    armBSvg += `<line x1="${bBack.x.toFixed(1)}" y1="${bBack.y.toFixed(1)}" x2="${bFront.x.toFixed(1)}" y2="${bFront.y.toFixed(1)}" stroke="${colB}" stroke-width="${strokeW + 0.5}" stroke-linecap="round" opacity="${k === 0 ? 1 : 0.8}" />`;

    // Front cross-wires split toward the central shaft so they visibly feed into the commutator/slip rings!
    if (k > 0) {
      frontCrossSvg += `<line x1="${aFront.x.toFixed(1)}" y1="${aFront.y.toFixed(1)}" x2="${bFront.x.toFixed(1)}" y2="${bFront.y.toFixed(1)}" stroke="${colEnd}" stroke-width="${strokeW}" stroke-linecap="round" opacity="0.72" />`;
    }
  }

  // Outer loop front leads curving inward to the shaft to connect to commutator / slip rings
  const aFrontOut = p(radius * c, radius * s, halfDepth);
  const bFrontOut = p(-radius * c, -radius * s, halfDepth);
  const leadAIn = p(16 * c, 16 * s, halfDepth + 8);
  const leadBIn = p(-16 * c, -16 * s, halfDepth + 8);
  frontCrossSvg += `
    <line x1="${aFrontOut.x.toFixed(1)}" y1="${aFrontOut.y.toFixed(1)}" x2="${leadAIn.x.toFixed(1)}" y2="${leadAIn.y.toFixed(1)}" stroke="#ea580c" stroke-width="4.2" stroke-linecap="round" />
    <line x1="${bFrontOut.x.toFixed(1)}" y1="${bFrontOut.y.toFixed(1)}" x2="${leadBIn.x.toFixed(1)}" y2="${leadBIn.y.toFixed(1)}" stroke="#0d9488" stroke-width="4.2" stroke-linecap="round" />
  `;

  // Current direction arrows directly on Arm A and Arm B
  let curArrowsSvg = '';
  if (Math.abs(armACurrentIntoPage) > 1e-4) {
    const aDirZ = armACurrentIntoPage > 0 ? -1 : 1; // +1 into page => -z
    const bDirZ = -aDirZ;
    const z1A = -aDirZ * 26;
    const z2A = aDirZ * 26;
    const z1B = -bDirZ * 26;
    const z2B = bDirZ * 26;

    const a1 = p(radius * c, radius * s, z1A);
    const a2 = p(radius * c, radius * s, z2A);
    const b1 = p(-radius * c, -radius * s, z1B);
    const b2 = p(-radius * c, -radius * s, z2B);

    curArrowsSvg = `
      <line x1="${a1.x.toFixed(1)}" y1="${a1.y.toFixed(1)}" x2="${a2.x.toFixed(1)}" y2="${a2.y.toFixed(1)}" stroke="#059669" stroke-width="3.6" stroke-linecap="round" marker-end="url(#arrow-i)" />
      <line x1="${b1.x.toFixed(1)}" y1="${b1.y.toFixed(1)}" x2="${b2.x.toFixed(1)}" y2="${b2.y.toFixed(1)}" stroke="#059669" stroke-width="3.6" stroke-linecap="round" marker-end="url(#arrow-i)" />
    `;
  }

  // Optional vertical Lorentz force arrows F on Arm A & Arm B
  const armAMid = p(radius * c, radius * s, 0);
  const armBMid = p(-radius * c, -radius * s, 0);
  let forceSvg = '';
  if (showForces && Math.abs(armAFy) > 0.01) {
    const fLen = 48;
    const aEnd = p(radius * c, radius * s + Math.sign(armAFy) * fLen, 0);
    const bEnd = p(-radius * c, -radius * s - Math.sign(armAFy) * fLen, 0);
    forceSvg = `
      <line x1="${armAMid.x.toFixed(1)}" y1="${armAMid.y.toFixed(1)}" x2="${aEnd.x.toFixed(1)}" y2="${aEnd.y.toFixed(1)}" stroke="#ea580c" stroke-width="4.2" marker-end="url(#arrow-f)" />
      <text x="${(aEnd.x + 12).toFixed(1)}" y="${(aEnd.y + 4).toFixed(1)}" font-size="13" font-weight="800" fill="#ea580c">F</text>
      <line x1="${armBMid.x.toFixed(1)}" y1="${armBMid.y.toFixed(1)}" x2="${bEnd.x.toFixed(1)}" y2="${bEnd.y.toFixed(1)}" stroke="#ea580c" stroke-width="4.2" marker-end="url(#arrow-f)" />
      <text x="${(bEnd.x + 12).toFixed(1)}" y="${(bEnd.y + 4).toFixed(1)}" font-size="13" font-weight="800" fill="#ea580c">F</text>
    `;
  }

  // Arm A / B crisp small badges + subtle drag cue on Arm A when draggable
  const badgeA = `
    <g>
      ${highlightDragArm ? `<circle cx="${armAMid.x.toFixed(1)}" cy="${armAMid.y.toFixed(1)}" r="12" fill="rgba(234,88,12,0.18)" stroke="#ea580c" stroke-width="1.6" stroke-dasharray="3 2" />` : ''}
      <rect x="${(armAMid.x + 8).toFixed(1)}" y="${(armAMid.y - 19).toFixed(1)}" width="28" height="17" rx="5" fill="rgba(255,255,255,0.92)" stroke="#ea580c" stroke-width="1.1" />
      <text x="${(armAMid.x + 22).toFixed(1)}" y="${(armAMid.y - 7).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#c2410c">邊A</text>
    </g>
  `;
  const badgeB = `
    <g>
      <rect x="${(armBMid.x + 8).toFixed(1)}" y="${(armBMid.y - 19).toFixed(1)}" width="28" height="17" rx="5" fill="rgba(255,255,255,0.92)" stroke="#0d9488" stroke-width="1.1" />
      <text x="${(armBMid.x + 22).toFixed(1)}" y="${(armBMid.y - 7).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f766e">邊B</text>
    </g>
  `;

  // Depth sort Arm A vs Arm B (higher y is further visually behind lower front shaft; draw higher/right-back first)
  const aIsHigher = s > 0;
  const axleCenterSvg = `<line x1="${p(0, 0, -halfDepth).x.toFixed(1)}" y1="${p(0, 0, -halfDepth).y.toFixed(1)}" x2="${shaftFront.x.toFixed(1)}" y2="${shaftFront.y.toFixed(1)}" stroke="#64748b" stroke-width="4" stroke-dasharray="4 3" opacity="0.6" />`;

  const svg = `
    <g>
      ${backShaftSvg}
      ${backCrossSvg}
      ${aIsHigher ? armASvg : armBSvg}
      ${axleCenterSvg}
      ${aIsHigher ? armBSvg : armASvg}
      ${frontCrossSvg}
      ${curArrowsSvg}
      ${forceSvg}
      ${badgeA}
      ${badgeB}
    </g>
  `;

  return {
    svg,
    armAMid,
    armBMid,
    leadAIn,
    leadBIn,
    crankPos,
  };
}

/**
 * Render 3D Split-Ring Commutator (半圓形集電環) + Stationary Brushes at front of shaft (z = zRing).
 * Returns brush connection endpoints { leftBrush, rightBrush, ringCenter } for wiring external circuits.
 */
export function render3DSplitRingAssembly({ cx, cy, angleRad, zRing = 76, ringR = 21, gapDeg = 10, zScaleY = 0.27 }) {
  const center = project3D(0, 0, zRing, cx, cy, zScaleY);
  const rotSvgDeg = -(angleRad * 180) / Math.PI;

  const arcPath = (startDeg, endDeg) => {
    const r1 = (startDeg * Math.PI) / 180;
    const r2 = (endDeg * Math.PI) / 180;
    const x1 = ringR * Math.cos(r1);
    const y1 = ringR * Math.sin(r1);
    const x2 = ringR * Math.cos(r2);
    const y2 = ringR * Math.sin(r2);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${ringR} ${ringR} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };

  // Two slightly offset cylinders give unmistakable 3D cylindrical depth!
  const backC = project3D(0, 0, zRing - 10, cx, cy, zScaleY);
  const leftBrush = { x: center.x - ringR - 14, y: center.y };
  const rightBrush = { x: center.x + ringR + 14, y: center.y };

  const svg = `
    <g>
      <!-- Back depth rim of split-ring cylinder -->
      <g transform="translate(${backC.x.toFixed(1)}, ${backC.y.toFixed(1)}) rotate(${rotSvgDeg.toFixed(1)})" opacity="0.65">
        <path d="${arcPath(-90 + gapDeg, 90 - gapDeg)}" fill="none" stroke="#c2410c" stroke-width="8" />
        <path d="${arcPath(90 + gapDeg, 270 - gapDeg)}" fill="none" stroke="#0f766e" stroke-width="8" />
      </g>
      <!-- Front face of rotating split-ring commutator -->
      <g transform="translate(${center.x.toFixed(1)}, ${center.y.toFixed(1)}) rotate(${rotSvgDeg.toFixed(1)})" filter="url(#soft-shadow)">
        <path d="${arcPath(-90 + gapDeg, 90 - gapDeg)}" fill="none" stroke="#ea580c" stroke-width="7.5" />
        <path d="${arcPath(90 + gapDeg, 270 - gapDeg)}" fill="none" stroke="#0d9488" stroke-width="7.5" />
        <circle cx="0" cy="0" r="6" fill="#334155" />
      </g>
      <!-- Stationary Graphite Brushes (電刷) pressing cleanly against left & right sides -->
      <rect x="${(center.x - ringR - 17).toFixed(1)}" y="${(center.y - 8).toFixed(1)}" width="15" height="16" rx="2.5" fill="#334155" stroke="#0f172a" stroke-width="1.3" />
      <rect x="${(center.x + ringR + 2).toFixed(1)}" y="${(center.y - 8).toFixed(1)}" width="15" height="16" rx="2.5" fill="#334155" stroke="#0f172a" stroke-width="1.3" />
      <text x="${(center.x - ringR - 22).toFixed(1)}" y="${(center.y + 22).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">電刷</text>
      <text x="${(center.x + ringR + 22).toFixed(1)}" y="${(center.y + 22).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">電刷</text>
    </g>
  `;

  return { svg, ringCenter: center, leftBrush, rightBrush };
}

/**
 * Render 3D Dual Full Slip-Rings (雙圓形集電環) + Stationary Brushes for AC Generator.
 * Ring 1 (orange, z = zRing) connects to Arm A; Ring 2 (teal, z = zRing + 28) connects to Arm B!
 */
export function render3DSlipRingsAssembly({ cx, cy, angleRad, zRing = 72, ringR = 19, zScaleY = 0.27 }) {
  const c1 = project3D(0, 0, zRing, cx, cy, zScaleY);
  const c2 = project3D(0, 0, zRing + 28, cx, cy, zScaleY);

  // Brush 1 touches Ring 1 on right; Brush 2 touches Ring 2 on left
  const rightBrush = { x: c1.x + ringR + 14, y: c1.y };
  const leftBrush = { x: c2.x - ringR - 14, y: c2.y };

  // Rotating contact dots on each ring so students see the rings rotating with the coil!
  const dot1X = c1.x + ringR * Math.cos(-angleRad);
  const dot1Y = c1.y + ringR * Math.sin(-angleRad);
  const dot2X = c2.x - ringR * Math.cos(-angleRad);
  const dot2Y = c2.y - ringR * Math.sin(-angleRad);

  const svg = `
    <g>
      <!-- Shaft connecting both slip rings -->
      <line x1="${c1.x.toFixed(1)}" y1="${c1.y.toFixed(1)}" x2="${c2.x.toFixed(1)}" y2="${c2.y.toFixed(1)}" stroke="#475569" stroke-width="5.5" />
      <!-- Ring 1 (Arm A, orange full ring) -->
      <circle cx="${c1.x.toFixed(1)}" cy="${c1.y.toFixed(1)}" r="${ringR}" fill="none" stroke="#ea580c" stroke-width="6.5" filter="url(#soft-shadow)" />
      <circle cx="${dot1X.toFixed(1)}" cy="${dot1Y.toFixed(1)}" r="3.8" fill="#fef3c7" stroke="#9a3412" stroke-width="1.3" />
      <!-- Brush touching Ring 1 -->
      <rect x="${(c1.x + ringR + 2).toFixed(1)}" y="${(c1.y - 7).toFixed(1)}" width="14" height="14" rx="2.5" fill="#334155" stroke="#0f172a" stroke-width="1.3" />
      <!-- Ring 2 (Arm B, teal full ring in front) -->
      <circle cx="${c2.x.toFixed(1)}" cy="${c2.y.toFixed(1)}" r="${ringR}" fill="none" stroke="#0d9488" stroke-width="6.5" filter="url(#soft-shadow)" />
      <circle cx="${dot2X.toFixed(1)}" cy="${dot2Y.toFixed(1)}" r="3.8" fill="#ccfbf1" stroke="#115e59" stroke-width="1.3" />
      <circle cx="${c2.x.toFixed(1)}" cy="${c2.y.toFixed(1)}" r="5" fill="#334155" />
      <!-- Brush touching Ring 2 -->
      <rect x="${(c2.x - ringR - 16).toFixed(1)}" y="${(c2.y - 7).toFixed(1)}" width="14" height="14" rx="2.5" fill="#334155" stroke="#0f172a" stroke-width="1.3" />
      <text x="${(c2.x - ringR - 22).toFixed(1)}" y="${(c2.y + 20).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">電刷</text>
      <text x="${(c1.x + ringR + 22).toFixed(1)}" y="${(c1.y + 20).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">電刷</text>
    </g>
  `;

  return { svg, ringCenter: c2, leftBrush, rightBrush };
}

/**
 * Render an external, long-arm Hand Crank mounted cleanly OUTSIDE in front of the rings along the shaft (+z),
 * so the user's grip & crank arm never obstruct the rotating coil, magnets, or slip rings!
 */
export function render3DExternalHandCrank({
  cx,
  cy,
  angleRad,
  zStart = 98,
  zHub = 258,
  armLen = 58,
  gripZLen = 40,
  zScaleY = 0.36,
}) {
  const p = (x, y, z) => project3D(x, y, z, cx, cy, zScaleY);
  const shaftStart = p(0, 0, zStart);
  const hub = p(0, 0, zHub);
  const tip = p(armLen * Math.cos(angleRad), armLen * Math.sin(angleRad), zHub);
  const gripEnd = p(armLen * Math.cos(angleRad), armLen * Math.sin(angleRad), zHub + gripZLen);

  const svg = `
    <g>
      <!-- Subtle dashed orbit ring showing full 360° crank sweep clearly outside the machine -->
      <circle cx="${hub.x.toFixed(1)}" cy="${hub.y.toFixed(1)}" r="${(armLen * 0.94).toFixed(1)}" fill="none" stroke="#fb923c" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.55" />
      <!-- Long external drive shaft extending cleanly out the front -->
      <line x1="${shaftStart.x.toFixed(1)}" y1="${shaftStart.y.toFixed(1)}" x2="${hub.x.toFixed(1)}" y2="${hub.y.toFixed(1)}" stroke="#475569" stroke-width="6.5" stroke-linecap="round" />
      <line x1="${shaftStart.x.toFixed(1)}" y1="${(shaftStart.y - 1.5).toFixed(1)}" x2="${hub.x.toFixed(1)}" y2="${(hub.y - 1.5).toFixed(1)}" stroke="#cbd5e1" stroke-width="1.6" opacity="0.7" />
      <circle cx="${hub.x.toFixed(1)}" cy="${hub.y.toFixed(1)}" r="7.5" fill="#334155" stroke="#0f172a" stroke-width="1.5" />

      <!-- Long radial crank arm + bold protruding orange hand grip -->
      <g filter="url(#soft-shadow)">
        <line x1="${hub.x.toFixed(1)}" y1="${hub.y.toFixed(1)}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}" stroke="#1e293b" stroke-width="7.5" stroke-linecap="round" />
        <line x1="${hub.x.toFixed(1)}" y1="${hub.y.toFixed(1)}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}" stroke="#64748b" stroke-width="3.2" stroke-linecap="round" />
        <line x1="${tip.x.toFixed(1)}" y1="${tip.y.toFixed(1)}" x2="${gripEnd.x.toFixed(1)}" y2="${gripEnd.y.toFixed(1)}" stroke="#9a3412" stroke-width="13" stroke-linecap="round" />
        <line x1="${tip.x.toFixed(1)}" y1="${tip.y.toFixed(1)}" x2="${gripEnd.x.toFixed(1)}" y2="${gripEnd.y.toFixed(1)}" stroke="#f97316" stroke-width="9.5" stroke-linecap="round" />
        <circle cx="${gripEnd.x.toFixed(1)}" cy="${gripEnd.y.toFixed(1)}" r="7.5" fill="#fdba74" stroke="#9a3412" stroke-width="1.8" />
      </g>
      <text x="${hub.x.toFixed(1)}" y="${(hub.y + armLen + 18).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#9a3412">外伸手搖曲柄（拖曳旋轉）</text>
    </g>
  `;

  return { svg, hub, gripEnd };
}
