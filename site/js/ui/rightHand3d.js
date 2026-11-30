/**
 * Seamless Organic 3D Right-Hand Open-Palm Renderer (Zero-dependency SO(3) 3D Engine).
 *
 * Visual Craftsmanship:
 *   - Two-Pass Seamless Silhouette Rendering:
 *       Pass 1 draws a single unified warm outer outline behind the entire hand silhouette;
 *       Pass 2 fills the wrist, palm, thumb, and 4 fingers seamlessly with stroke="none" so
 *       there are ZERO dark mechanical seams between the palm and fingers!
 *   - Unmistakable Palm (手心) vs Back-of-Hand (手背) Anatomy:
 *       - Palm (-x): luminous rosy-peach skin, rosy inner-palm hollow, curved fleshy thenar pad,
 *         natural heart/head/life creases, delicate palmar finger creases, warm orange F push ring.
 *       - Back (+x): warmer golden-tan skin, sculpted 3D dorsal knuckle bone protrusions (MCP mounds
 *         with highlight+shadow), subtle raised dorsal metacarpal bone/tendon ridges, ulnar wrist bone
 *         bump, finger knuckle highlights, and 5 pale-ivory fingernails!
 *   - Default Scale = 1.5x (user-adjustable 0.8x .. 2.2x) with strict SO(3) right-hand chirality (I x B = F).
 */

const DEG2RAD = Math.PI / 180;

const VIEW_DIR = normalize3({ x: 0.44, y: 0.28, z: 0.85 });
const LIGHT_DIR = normalize3({ x: -0.36, y: 0.64, z: 0.68 });

function normalize3(v) {
  const m = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / m, y: v.y / m, z: v.z / m };
}

function dot3(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function sub3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function wrapDeg(deg) {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d === -180 && deg > 0) d = 180;
  return Math.round(d);
}

/**
 * Compute exact SO(3) Euler angles (rx, ry, rz in degrees) aligning the 3D right hand
 * with the rail wire's current I and magnetic field B.
 */
export function getAutoOpenPalmEuler(currentPolarity = -1, fieldMode = 'up') {
  const iFront = currentPolarity < 0; // -1: back->front (+z), +1: front->back (-z)
  if (fieldMode === 'parallel') {
    return { rx: 0, ry: iFront ? 18 : -162, rz: 0 };
  }
  const bUp = fieldMode !== 'down';
  if (bUp && iFront) return { rx: 0, ry: 0, rz: 0 };
  if (bUp && !iFront) return { rx: 0, ry: 180, rz: 0 };
  if (!bUp && iFront) return { rx: 0, ry: 0, rz: 180 };
  return { rx: 180, ry: 0, rz: 0 };
}

/**
 * Apply R = Ry(ry) * Rx(rx) * Rz(rz) to a 3D point or vector (det(R) = +1 always).
 */
export function rotatePointXYZ(pt, rxDeg, ryDeg, rzDeg) {
  const rx = rxDeg * DEG2RAD;
  const ry = ryDeg * DEG2RAD;
  const rz = rzDeg * DEG2RAD;

  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x1 = pt.x * cz - pt.y * sz;
  const y1 = pt.x * sz + pt.y * cz;
  const z1 = pt.z;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  return {
    x: x2 * cy + z2 * sy,
    y: y2,
    z: -x2 * sy + z2 * cy,
  };
}

/**
 * Transform canonical right-hand basis (I=+z, B=+y, F=-x) by (rx, ry, rz).
 */
export function transformRightHandBasis(rxDeg, ryDeg, rzDeg) {
  return {
    I: rotatePointXYZ({ x: 0, y: 0, z: 1 }, rxDeg, ryDeg, rzDeg),
    B: rotatePointXYZ({ x: 0, y: 1, z: 0 }, rxDeg, ryDeg, rzDeg),
    F: rotatePointXYZ({ x: -1, y: 0, z: 0 }, rxDeg, ryDeg, rzDeg),
  };
}

function projectHand3D(v, scale = 1.0) {
  const depth = dot3(v, VIEW_DIR);
  const persp = 440 / (440 - depth * 0.55);
  return {
    x: (v.x * 0.90 - v.z * 0.56) * persp * scale,
    y: (-v.y * 0.92 + v.z * 0.34) * persp * scale,
    depth,
    persp: persp * scale,
  };
}

function shadeRgb(baseRgb, diff, ambient = 0.62) {
  const k = Math.max(0.66, Math.min(1.13, ambient + Math.max(0, diff) * 0.48));
  const r = Math.min(255, Math.round(baseRgb[0] * k));
  const g = Math.min(255, Math.round(baseRgb[1] * k));
  const b = Math.min(255, Math.round(baseRgb[2] * k));
  return `rgb(${r},${g},${b})`;
}

/**
 * Smooth closed quadratic Bezier contour through projected control points (organic human curves).
 */
function smoothClosedPath(pts) {
  const n = pts.length;
  if (n < 3) return '';
  const mid = (a, b) => ({ x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
  const start = mid(pts[n - 1], pts[0]);
  let d = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const nextMid = mid(p, pts[(i + 1) % n]);
    d += ` Q ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${nextMid.x.toFixed(1)} ${nextMid.y.toFixed(1)}`;
  }
  return `${d} Z`;
}

// Warm human palettes with clear visual distinction between 手心 (soft rosy peach) & 手背 (warmer golden tan)
const PALM_RGB = [255, 228, 212];
const DORSAL_RGB = [235, 174, 136];
const EDGE_RGB = [244, 198, 166];
const NAIL_RGB = [255, 248, 244];
const INK_OUTLINE = '#8c5338';
const INK_CREASE = '#a86748';
const BONE_SHADOW = '#b56e4b';
const BONE_HIGHLIGHT = '#fde2cc';

/**
 * Build a seamless organic finger/thumb/wrist shape (returns BOTH outer silhouette path for Pass 1
 * and seamless zero-stroke interior fill + details for Pass 2 -> ZERO mechanical palm-finger seams!).
 */
function buildSeamlessDigit(centerPts, radii, rx, ry, rz, scale, { isThumb = false, isWrist = false, palmFacing = false, dorsalFacing = false, bias = 0 } = {}) {
  const wPts = centerPts.map((p) => rotatePointXYZ(p, rx, ry, rz));
  const proj = wPts.map((p) => projectHand3D(p, scale));
  const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / proj.length + bias;

  const baseRgb = palmFacing ? PALM_RGB : dorsalFacing ? DORSAL_RGB : EDGE_RGB;
  const handNormal = rotatePointXYZ({ x: palmFacing ? -1 : 1, y: 0, z: 0 }, rx, ry, rz);
  const diff = dot3(handNormal, LIGHT_DIR);
  const fillMain = shadeRgb(baseRgb, diff, palmFacing ? 0.72 : 0.62);
  const fillHi = palmFacing ? '#fff3ec' : '#fad2b6';
  const fillShadow = shadeRgb(baseRgb, -0.35, 0.56);

  const n = proj.length;
  const leftEdge = [];
  const rightEdge = [];

  for (let i = 0; i < n; i++) {
    const prev = proj[Math.max(0, i - 1)];
    const next = proj[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.8) {
      dx = 0;
      dy = -1;
    } else {
      dx /= len;
      dy /= len;
    }
    const nx = -dy;
    const ny = dx;
    const r = radii[i] * proj[i].persp;
    leftEdge.push({ x: proj[i].x + nx * r, y: proj[i].y + ny * r, r, nx, ny });
    rightEdge.push({ x: proj[i].x - nx * r, y: proj[i].y - ny * r, r, nx, ny });
  }

  const totalLen2d = Math.hypot(proj[n - 1].x - proj[0].x, proj[n - 1].y - proj[0].y);
  let outlineSvg = '';
  let fillSvg = '';

  if (totalLen2d < 3.5 * scale) {
    const tip = proj[n - 1];
    const rt = radii[n - 1] * tip.persp * 1.12;
    outlineSvg = `<circle cx="${tip.x.toFixed(1)}" cy="${tip.y.toFixed(1)}" r="${(rt + 1.5 * scale).toFixed(1)}" fill="${INK_OUTLINE}" />`;
    fillSvg = `
      <circle cx="${tip.x.toFixed(1)}" cy="${tip.y.toFixed(1)}" r="${rt.toFixed(1)}" fill="${fillMain}" />
      <circle cx="${(tip.x - rt * 0.22).toFixed(1)}" cy="${(tip.y - rt * 0.22).toFixed(1)}" r="${(rt * 0.42).toFixed(1)}" fill="${fillHi}" opacity="0.52" />
    `;
  } else {
    const tip = proj[n - 1];
    const prevTip = proj[n - 2];
    const tdx = tip.x - prevTip.x;
    const tdy = tip.y - prevTip.y;
    const tlen = Math.hypot(tdx, tdy) || 1;
    const tux = tdx / tlen;
    const tuy = tdy / tlen;
    const rTip = radii[n - 1] * tip.persp;

    const base = proj[0];
    const nextBase = proj[1];
    const bdx = nextBase.x - base.x;
    const bdy = nextBase.y - base.y;
    const blen = Math.hypot(bdx, bdy) || 1;
    const bux = bdx / blen;
    const buy = bdy / blen;
    const rBase = radii[0] * base.persp;

    const shapePts = [
      ...leftEdge,
      { x: tip.x + tux * rTip * 1.04, y: tip.y + tuy * rTip * 1.04 },
      ...[...rightEdge].reverse(),
      { x: base.x - bux * rBase * (isWrist ? 0.25 : 0.72), y: base.y - buy * rBase * (isWrist ? 0.25 : 0.72) },
    ];
    const shapeD = smoothClosedPath(shapePts);

    // Pass 1: Unified soft outer rim behind ALL shapes (disappears completely at palm-finger interior join!)
    outlineSvg = `<path d="${shapeD}" fill="${INK_OUTLINE}" stroke="${INK_OUTLINE}" stroke-width="${(2.4 * Math.sqrt(scale)).toFixed(1)}" stroke-linejoin="round" />`;

    // Pass 2: Seamless skin fill with ZERO dark outline at the palm junction!
    fillSvg = `<path d="${shapeD}" fill="${fillMain}" stroke="none" />`;

    // Subtle soft inter-finger separation edge ONLY along the free sides (not across the knuckle root!)
    if (!isWrist) {
      let sideL = `M ${leftEdge[1].x.toFixed(1)} ${leftEdge[1].y.toFixed(1)}`;
      let sideR = `M ${rightEdge[1].x.toFixed(1)} ${rightEdge[1].y.toFixed(1)}`;
      for (let i = 2; i < n; i++) {
        sideL += ` L ${leftEdge[i].x.toFixed(1)} ${leftEdge[i].y.toFixed(1)}`;
        sideR += ` L ${rightEdge[i].x.toFixed(1)} ${rightEdge[i].y.toFixed(1)}`;
      }
      fillSvg += `<path d="${sideL}" fill="none" stroke="${fillShadow}" stroke-width="${(1.1 * Math.sqrt(scale)).toFixed(1)}" stroke-linecap="round" opacity="0.58" />`;
      fillSvg += `<path d="${sideR}" fill="none" stroke="${fillShadow}" stroke-width="${(0.95 * Math.sqrt(scale)).toFixed(1)}" stroke-linecap="round" opacity="0.45" />`;
    }

    // Soft organic longitudinal volume highlight
    let hiD = `M ${(proj[0].x + leftEdge[0].nx * leftEdge[0].r * 0.28).toFixed(1)} ${(proj[0].y + leftEdge[0].ny * leftEdge[0].r * 0.28).toFixed(1)}`;
    for (let i = 1; i < n; i++) {
      hiD += ` L ${(proj[i].x + leftEdge[i].nx * leftEdge[i].r * 0.28).toFixed(1)} ${(proj[i].y + leftEdge[i].ny * leftEdge[i].r * 0.28).toFixed(1)}`;
    }
    fillSvg += `<path d="${hiD}" fill="none" stroke="${fillHi}" stroke-width="${Math.max(1.5, rTip * 0.5).toFixed(1)}" stroke-linecap="round" opacity="0.48" />`;

    // PALM SIDE details: delicate thin palmar joint creases + rosy fingertip pad (NO dark seams!)
    if (palmFacing && !isWrist) {
      const creaseIndices = isThumb ? [2] : [1, 2];
      for (const ci of creaseIndices) {
        if (ci >= n - 1) continue;
        const cPt = proj[ci];
        const le = leftEdge[ci];
        const cw = le.r * 0.52;
        fillSvg += `<line x1="${(cPt.x - le.nx * cw).toFixed(1)}" y1="${(cPt.y - le.ny * cw).toFixed(1)}" x2="${(cPt.x + le.nx * cw).toFixed(1)}" y2="${(cPt.y + le.ny * cw).toFixed(1)}" stroke="${INK_CREASE}" stroke-width="${(0.95 * Math.sqrt(scale)).toFixed(1)}" opacity="0.48" stroke-linecap="round" />`;
      }
      fillSvg += `<circle cx="${(tip.x - tux * rTip * 0.08).toFixed(1)}" cy="${(tip.y - tuy * rTip * 0.08).toFixed(1)}" r="${(rTip * 0.5).toFixed(1)}" fill="#f9b5a0" opacity="0.42" />`;
    }

    // DORSAL (BACK OF HAND) details: subtle finger-joint bone highlights (PIP/DIP) + crisp ivory fingernails!
    if (dorsalFacing && !isWrist) {
      // Subtle dorsal finger knuckle highlight bumps
      for (const ji of isThumb ? [2] : [1, 2]) {
        if (ji >= n - 1) continue;
        const jp = proj[ji];
        const jr = radii[ji] * jp.persp;
        fillSvg += `<ellipse cx="${jp.x.toFixed(1)}" cy="${jp.y.toFixed(1)}" rx="${(jr * 0.55).toFixed(1)}" ry="${(jr * 0.34).toFixed(1)}" fill="${BONE_HIGHLIGHT}" opacity="0.44" />`;
        fillSvg += `<line x1="${(jp.x - leftEdge[ji].nx * jr * 0.38).toFixed(1)}" y1="${(jp.y - leftEdge[ji].ny * jr * 0.38).toFixed(1)}" x2="${(jp.x + leftEdge[ji].nx * jr * 0.38).toFixed(1)}" y2="${(jp.y + leftEdge[ji].ny * jr * 0.38).toFixed(1)}" stroke="${BONE_SHADOW}" stroke-width="0.85" opacity="0.32" stroke-linecap="round" />`;
      }

      const tipLocal = centerPts[n - 1];
      const prevLocal = centerPts[n - 2];
      const nailLocal = {
        x: tipLocal.x + radii[n - 1] * 0.72,
        y: tipLocal.y - (tipLocal.y - prevLocal.y) * 0.22,
        z: tipLocal.z - (tipLocal.z - prevLocal.z) * 0.22,
      };
      const np = projectHand3D(rotatePointXYZ(nailLocal, rx, ry, rz), scale);
      const ang = (Math.atan2(tuy, tux) * 180) / Math.PI;
      const nRx = rTip * (isThumb ? 0.96 : 0.90);
      const nRy = rTip * (isThumb ? 0.65 : 0.58);
      fillSvg += `
        <g transform="translate(${np.x.toFixed(1)}, ${np.y.toFixed(1)}) rotate(${ang.toFixed(1)})">
          <ellipse cx="0" cy="0" rx="${nRx.toFixed(1)}" ry="${nRy.toFixed(1)}" fill="${shadeRgb(NAIL_RGB, diff, 0.80)}" stroke="${INK_OUTLINE}" stroke-width="0.95" />
          <path d="M ${(-nRx * 0.55).toFixed(1)} ${(-nRy * 0.52).toFixed(1)} Q ${(-nRx * 0.2).toFixed(1)} 0 ${(-nRx * 0.55).toFixed(1)} ${(nRy * 0.52).toFixed(1)}" fill="none" stroke="#e2b9a5" stroke-width="0.9" opacity="0.85" />
        </g>
      `;
    }
  }

  return { depth: avgDepth, outlineSvg, fillSvg };
}

/**
 * Build a 3D attached vector arrow (I, B, or F) scaled cleanly with the hand model.
 */
function makeVectorItem(pStart, pEnd, color, markerId, labelText, rx, ry, rz, scale, { strokeW = 3.8, bias = 0 } = {}) {
  const w0 = rotatePointXYZ(pStart, rx, ry, rz);
  const w1 = rotatePointXYZ(pEnd, rx, ry, rz);
  const q0 = projectHand3D(w0, scale);
  const q1 = projectHand3D(w1, scale);
  const len2d = Math.hypot(q1.x - q0.x, q1.y - q0.y);
  const avgDepth = (q0.depth + q1.depth) * 0.5 + bias;

  let svg = '';
  if (len2d >= 6) {
    svg += `<line x1="${q0.x.toFixed(1)}" y1="${q0.y.toFixed(1)}" x2="${q1.x.toFixed(1)}" y2="${q1.y.toFixed(1)}" stroke="${color}" stroke-width="${(strokeW * Math.min(1.25, Math.sqrt(scale))).toFixed(1)}" stroke-linecap="round" marker-end="url(#${markerId})" />`;
  } else {
    const pointingOut = q1.depth - q0.depth >= 0;
    svg += `<circle cx="${q1.x.toFixed(1)}" cy="${q1.y.toFixed(1)}" r="7.5" fill="#ffffff" stroke="${color}" stroke-width="2" />`;
    if (pointingOut) {
      svg += `<circle cx="${q1.x.toFixed(1)}" cy="${q1.y.toFixed(1)}" r="3" fill="${color}" />`;
    } else {
      svg += `<line x1="${(q1.x - 3.6).toFixed(1)}" y1="${(q1.y - 3.6).toFixed(1)}" x2="${(q1.x + 3.6).toFixed(1)}" y2="${(q1.y + 3.6).toFixed(1)}" stroke="${color}" stroke-width="2" />`;
      svg += `<line x1="${(q1.x - 3.6).toFixed(1)}" y1="${(q1.y + 3.6).toFixed(1)}" x2="${(q1.x + 3.6).toFixed(1)}" y2="${(q1.y - 3.6).toFixed(1)}" stroke="${color}" stroke-width="2" />`;
    }
  }

  const ux = len2d >= 6 ? (q1.x - q0.x) / len2d : 0;
  const uy = len2d >= 6 ? (q1.y - q0.y) / len2d : -1;
  const lx = q1.x + ux * (15 * Math.min(1.2, Math.sqrt(scale)));
  const ly = q1.y + uy * (13 * Math.min(1.2, Math.sqrt(scale)));
  const estW = Math.max(46, labelText.length * 9.8 + 12);
  svg += `
    <g pointer-events="none">
      <rect x="${(lx - estW / 2).toFixed(1)}" y="${(ly - 9.5).toFixed(1)}" width="${estW.toFixed(1)}" height="19" rx="6" fill="rgba(255,255,255,0.95)" stroke="${color}" stroke-width="1.2" />
      <text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.4" font-weight="800" fill="${color}">${labelText}</text>
    </g>
  `;

  return { depth: avgDepth, svg };
}

/**
 * Render the complete Seamless Organic 3D XYZ-Rotatable Open-Palm Right Hand centered at (x, y).
 * Default scale = 1.5 (adjustable 0.8 .. 2.2).
 * Returns { svg, orbitKnobPos, scale }.
 */
export function render3DRightHandOpenPalm(
  x,
  y,
  {
    rx = 0,
    ry = 0,
    rz = 0,
    scale = 1.5,
    autoAlign = true,
    isParallel = false,
    active = true,
    opacity = 0.88,
  } = {}
) {
  const s = Math.max(0.7, Math.min(2.3, Number(scale) || 1.5));
  const effOpacity = active ? opacity : Math.min(0.48, opacity * 0.56);

  const palmNormalW = rotatePointXYZ({ x: -1, y: 0, z: 0 }, rx, ry, rz);
  const palmDot = dot3(palmNormalW, VIEW_DIR);
  const palmFacing = palmDot > 0.04;
  const dorsalFacing = palmDot < -0.04;

  const skinParts = []; // { depth, outlineSvg, fillSvg }
  const vectorParts = []; // { depth, svg }

  // 1. Sculpted Organic 12-Point Palm Contour (smooth curved transition into finger webs & thumb!)
  const px = 5.8;
  const palmRing = [
    { y: 18, z: 15.8 },  // index web root
    { y: 20, z: 5.2 },   // middle knuckle arch
    { y: 18.5, z: -5.2 },// ring knuckle arch
    { y: 14.5, z: -15.5 },// pinky knuckle
    { y: 2, z: -18.5 },  // soft ulnar edge
    { y: -12, z: -16.2 },// hypothenar heel pad
    { y: -22, z: -10.5 },// wrist ulnar
    { y: -23, z: 0 },    // wrist center
    { y: -22, z: 11.2 }, // wrist radial
    { y: -12, z: 18.8 }, // fleshy thenar thumb-base bulge
    { y: -1, z: 19.6 },  // thumb web lower
    { y: 9.5, z: 17.6 }, // thumb-index web curve
  ];

  // Smooth edge-thickness strips (blended cleanly, NO dark seams)
  for (let i = 0; i < palmRing.length; i++) {
    const a = palmRing[i];
    const b = palmRing[(i + 1) % palmRing.length];
    const wPts = [
      { x: -px, y: a.y, z: a.z },
      { x: px, y: a.y, z: a.z },
      { x: px, y: b.y, z: b.z },
      { x: -px, y: b.y, z: b.z },
    ].map((p) => rotatePointXYZ(p, rx, ry, rz));
    const nrm = normalize3(cross3(sub3(wPts[1], wPts[0]), sub3(wPts[2], wPts[0])));
    if (dot3(nrm, VIEW_DIR) < -0.1) continue;
    const fill = shadeRgb(EDGE_RGB, dot3(nrm, LIGHT_DIR), 0.62);
    const proj = wPts.map((p) => projectHand3D(p, s));
    const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / 4 - 0.8;
    const ptsStr = proj.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
    skinParts.push({
      depth: avgDepth,
      outlineSvg: `<polygon points="${ptsStr}" fill="${INK_OUTLINE}" stroke="${INK_OUTLINE}" stroke-width="${(2.2 * Math.sqrt(s)).toFixed(1)}" stroke-linejoin="round" />`,
      fillSvg: `<polygon points="${ptsStr}" fill="${fill}" stroke="${fill}" stroke-width="0.9" stroke-linejoin="round" />`,
    });
  }

  // PALMAR FACE (手心, -x): seamless rosy-peach fill + palm hollow blush + fleshy thenar pad + natural creases + warm orange F cue!
  {
    const palmarPts = palmRing.map((q) => ({ x: -px, y: q.y, z: q.z }));
    const wPts = palmarPts.map((p) => rotatePointXYZ(p, rx, ry, rz));
    const normal = normalize3(cross3(sub3(wPts[2], wPts[0]), sub3(wPts[5], wPts[0])));
    if (dot3(normal, VIEW_DIR) >= -0.05) {
      const fill = shadeRgb(PALM_RGB, dot3(normal, LIGHT_DIR), 0.72);
      const proj = wPts.map((p) => projectHand3D(p, s));
      const d = smoothClosedPath(proj);
      const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / proj.length;
      const p = (y0, z0) => projectHand3D(rotatePointXYZ({ x: -px - 0.35, y: y0, z: z0 }, rx, ry, rz), s);
      const h1 = p(8, -14), h2 = p(10.5, -2), h3 = p(6, 11);
      const m1 = p(2.5, -12), m2 = p(2, 1), m3 = p(6.5, 14);
      const l1 = p(4, 13.5), l2 = p(-6.5, 8.5), l3 = p(-17.5, 2.5);
      const hollow = p(-1, -1);
      const thenar = p(-8.5, 12.2);
      const hypothenar = p(-9, -11);

      const detailSvg = `
        <path d="${d}" fill="${fill}" stroke="none" />
        <!-- Soft anatomical palm muscle pads & rosy hollow -->
        <ellipse cx="${hollow.x.toFixed(1)}" cy="${hollow.y.toFixed(1)}" rx="${(11.5 * s).toFixed(1)}" ry="${(12 * s).toFixed(1)}" fill="#f7b29c" opacity="0.34" />
        <ellipse cx="${thenar.x.toFixed(1)}" cy="${thenar.y.toFixed(1)}" rx="${(8.5 * s).toFixed(1)}" ry="${(10.5 * s).toFixed(1)}" fill="#fff2ea" opacity="0.58" />
        <ellipse cx="${hypothenar.x.toFixed(1)}" cy="${hypothenar.y.toFixed(1)}" rx="${(6.5 * s).toFixed(1)}" ry="${(9.5 * s).toFixed(1)}" fill="#fff0e6" opacity="0.44" />
        <!-- Natural human palm creases (感情線／智慧線／生命線) -->
        <path d="M ${h1.x.toFixed(1)} ${h1.y.toFixed(1)} Q ${h2.x.toFixed(1)} ${h2.y.toFixed(1)} ${h3.x.toFixed(1)} ${h3.y.toFixed(1)}" fill="none" stroke="${INK_CREASE}" stroke-width="${(1.25 * Math.sqrt(s)).toFixed(1)}" opacity="0.68" stroke-linecap="round" />
        <path d="M ${m1.x.toFixed(1)} ${m1.y.toFixed(1)} Q ${m2.x.toFixed(1)} ${m2.y.toFixed(1)} ${m3.x.toFixed(1)} ${m3.y.toFixed(1)}" fill="none" stroke="${INK_CREASE}" stroke-width="${(1.15 * Math.sqrt(s)).toFixed(1)}" opacity="0.60" stroke-linecap="round" />
        <path d="M ${l1.x.toFixed(1)} ${l1.y.toFixed(1)} Q ${l2.x.toFixed(1)} ${l2.y.toFixed(1)} ${l3.x.toFixed(1)} ${l3.y.toFixed(1)}" fill="none" stroke="${INK_CREASE}" stroke-width="${(1.25 * Math.sqrt(s)).toFixed(1)}" opacity="0.64" stroke-linecap="round" />
        <!-- Warm orange push cue unmistakably marking the open palm -->
        <circle cx="${hollow.x.toFixed(1)}" cy="${hollow.y.toFixed(1)}" r="${(9.2 * s).toFixed(1)}" fill="rgba(234,88,12,0.11)" stroke="#ea580c" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.78" />
        <text x="${hollow.x.toFixed(1)}" y="${(hollow.y + 3.5).toFixed(1)}" text-anchor="middle" font-size="${(9.5 * Math.min(1.25, Math.sqrt(s))).toFixed(1)}" font-weight="800" fill="#9a3412">手心</text>
      `;
      skinParts.push({
        depth: avgDepth,
        outlineSvg: `<path d="${d}" fill="${INK_OUTLINE}" stroke="${INK_OUTLINE}" stroke-width="${(2.4 * Math.sqrt(s)).toFixed(1)}" stroke-linejoin="round" />`,
        fillSvg: detailSvg,
      });
    }
  }

  // DORSAL FACE (手背, +x): warmer golden-tan + sculpted 3D knuckle bone mounds + raised metacarpal bone/tendon ridges + ulnar wrist bone!
  {
    const dorsalPts = [...palmRing].reverse().map((q) => ({ x: px, y: q.y, z: q.z }));
    const wPts = dorsalPts.map((p) => rotatePointXYZ(p, rx, ry, rz));
    const normal = normalize3(cross3(sub3(wPts[2], wPts[0]), sub3(wPts[5], wPts[0])));
    if (dot3(normal, VIEW_DIR) >= -0.05) {
      const fill = shadeRgb(DORSAL_RGB, dot3(normal, LIGHT_DIR), 0.62);
      const proj = wPts.map((p) => projectHand3D(p, s));
      const d = smoothClosedPath(proj);
      const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / proj.length;
      const p = (xOff, y0, z0) => projectHand3D(rotatePointXYZ({ x: px + xOff, y: y0, z: z0 }, rx, ry, rz), s);

      let boneSvg = '';
      // 1. Raised dorsal metacarpal bone/tendon ridges radiating from wrist to all 4 knuckles!
      const boneSpecs = [
        { zW: -8.5, zK: -13.6, yK: 13.0, rK: 4.1 }, // Pinky metacarpal & knuckle
        { zW: -2.8, zK: -4.6,  yK: 15.8, rK: 4.6 }, // Ring metacarpal & knuckle
        { zW: 2.8,  zK: 4.6,   yK: 17.0, rK: 4.9 }, // Middle metacarpal & knuckle (most prominent!)
        { zW: 8.6,  zK: 13.6,  yK: 15.8, rK: 4.7 }, // Index metacarpal & knuckle
      ];
      for (const b of boneSpecs) {
        const wPt = p(0.5, -13, b.zW);
        const kPt = p(1.6, b.yK, b.zK);       // Raised knuckle bone protrusion (+1.6 outward in +x!)
        const kShadow = p(0.4, b.yK - 2.6, b.zK);
        // Shadow edge beside raised tendon/metacarpal ridge
        boneSvg += `<line x1="${(wPt.x + 1.2 * s).toFixed(1)}" y1="${(wPt.y + 0.8 * s).toFixed(1)}" x2="${(kPt.x + 1.4 * s).toFixed(1)}" y2="${(kPt.y + 0.8 * s).toFixed(1)}" stroke="${BONE_SHADOW}" stroke-width="${(2.0 * Math.sqrt(s)).toFixed(1)}" opacity="0.34" stroke-linecap="round" />`;
        // Soft luminous bone/tendon ridge highlight
        boneSvg += `<line x1="${wPt.x.toFixed(1)}" y1="${wPt.y.toFixed(1)}" x2="${kPt.x.toFixed(1)}" y2="${kPt.y.toFixed(1)}" stroke="${BONE_HIGHLIGHT}" stroke-width="${(2.2 * Math.sqrt(s)).toFixed(1)}" opacity="0.56" stroke-linecap="round" />`;
        // 3D Sculpted MCP Knuckle Bone Protrusion (soft shadow trough + warm highlight dome!)
        boneSvg += `<ellipse cx="${kShadow.x.toFixed(1)}" cy="${kShadow.y.toFixed(1)}" rx="${(b.rK * 0.92 * s).toFixed(1)}" ry="${(b.rK * 0.62 * s).toFixed(1)}" fill="${BONE_SHADOW}" opacity="0.30" />`;
        boneSvg += `<ellipse cx="${kPt.x.toFixed(1)}" cy="${kPt.y.toFixed(1)}" rx="${(b.rK * 0.82 * s).toFixed(1)}" ry="${(b.rK * 0.56 * s).toFixed(1)}" fill="${BONE_HIGHLIGHT}" opacity="0.72" />`;
      }

      // 2. Subtle ulnar wrist bone protrusion (手腕外側尺骨小突起) on pinky wrist corner
      const ulnarBone = p(1.4, -19.5, -10.5);
      const ulnarSh = p(0.4, -21.2, -10.5);
      boneSvg += `<ellipse cx="${ulnarSh.x.toFixed(1)}" cy="${ulnarSh.y.toFixed(1)}" rx="${(4.4 * s).toFixed(1)}" ry="${(3.2 * s).toFixed(1)}" fill="${BONE_SHADOW}" opacity="0.28" />`;
      boneSvg += `<ellipse cx="${ulnarBone.x.toFixed(1)}" cy="${ulnarBone.y.toFixed(1)}" rx="${(3.8 * s).toFixed(1)}" ry="${(2.8 * s).toFixed(1)}" fill="${BONE_HIGHLIGHT}" opacity="0.62" />`;

      const mid = p(0.5, -3.5, 0);
      boneSvg += `<text x="${mid.x.toFixed(1)}" y="${(mid.y + 3.5).toFixed(1)}" text-anchor="middle" font-size="${(9.5 * Math.min(1.25, Math.sqrt(s))).toFixed(1)}" font-weight="800" fill="#6b3820" opacity="0.82">手背</text>`;

      skinParts.push({
        depth: avgDepth,
        outlineSvg: `<path d="${d}" fill="${INK_OUTLINE}" stroke="${INK_OUTLINE}" stroke-width="${(2.4 * Math.sqrt(s)).toFixed(1)}" stroke-linejoin="round" />`,
        fillSvg: `<path d="${d}" fill="${fill}" stroke="none" />${boneSvg}`,
      });
    }
  }

  // 2. Smooth Organic Forearm Wrist Taper (no boxy Lego sleeve!)
  skinParts.push(
    buildSeamlessDigit(
      [{ x: 0, y: -15, z: 0 }, { x: 0, y: -27, z: 0 }, { x: 0, y: -39, z: 0 }],
      [11.4, 10.2, 10.8],
      rx,
      ry,
      rz,
      s,
      { isWrist: true, palmFacing, dorsalFacing, bias: -2.0 }
    )
  );

  // 3. Four Seamless Organic Tapered Fingers (+y) — anchored slightly inside the palm so the transition is 100% invisible!
  const fingers = [
    {
      pts: [
        { x: 0, y: 12, z: 13.6 },
        { x: 0, y: 30, z: 14.0 },
        { x: 0, y: 46, z: 14.3 },
        { x: 0, y: 60, z: 14.4 },
      ],
      radii: [5.4, 4.7, 4.2, 3.7],
    },
    {
      pts: [
        { x: 0, y: 13, z: 4.6 },
        { x: 0, y: 33, z: 4.7 },
        { x: 0, y: 51, z: 4.8 },
        { x: 0, y: 66, z: 4.8 },
      ],
      radii: [5.6, 4.9, 4.4, 3.8],
    },
    {
      pts: [
        { x: 0, y: 12, z: -4.6 },
        { x: 0, y: 30, z: -4.8 },
        { x: 0, y: 47, z: -5.0 },
        { x: 0, y: 61, z: -5.1 },
      ],
      radii: [5.2, 4.5, 4.0, 3.5],
    },
    {
      pts: [
        { x: 0, y: 9, z: -13.4 },
        { x: 0, y: 23, z: -13.9 },
        { x: 0, y: 36, z: -14.4 },
        { x: 0, y: 48, z: -14.8 },
      ],
      radii: [4.6, 3.9, 3.4, 3.0],
    },
  ];
  for (const f of fingers) {
    skinParts.push(buildSeamlessDigit(f.pts, f.radii, rx, ry, rz, s, { palmFacing, dorsalFacing }));
  }

  // 4. Natural Curved Opposable Right Thumb (+z at ~90 deg, blending smoothly out of the fleshy thenar pad!)
  skinParts.push(
    buildSeamlessDigit(
      [
        { x: -1.8, y: -11, z: 11.5 },
        { x: -1.7, y: -6.8, z: 25.5 },
        { x: -1.0, y: -3.0, z: 39.5 },
        { x: -0.4, y: -0.5, z: 52.0 },
      ],
      [7.8, 6.2, 5.4, 4.6],
      rx,
      ry,
      rz,
      s,
      { isThumb: true, palmFacing, dorsalFacing, bias: 0.4 }
    )
  );

  // Sort skin parts back-to-front by camera depth
  skinParts.sort((a, b) => a.depth - b.depth);

  // Two-pass rendering:
  //   Pass 1: unified outer outline behind the entire hand
  //   Pass 2: seamless depth-sorted interior skin fills & anatomical reliefs (ZERO dark palm-finger seams!)
  const outlineLayer = skinParts.map((p) => p.outlineSvg).join('');
  const fillLayer = skinParts.map((p) => p.fillSvg).join('');

  // 5. True 3D Attached Orthogonal Vectors (I, B, F)
  if (isParallel && autoAlign) {
    vectorParts.push(makeVectorItem({ x: -12, y: 12, z: 0 }, { x: -12, y: 74, z: 0 }, '#059669', 'arrow-i', 'I ∥ B', rx, ry, rz, s, { bias: 25 }));
    vectorParts.push(makeVectorItem({ x: 12, y: 12, z: 0 }, { x: 12, y: 74, z: 0 }, '#7c3aed', 'arrow-b', '受力=0', rx, ry, rz, s, { bias: 25 }));
  } else {
    vectorParts.push(makeVectorItem({ x: 0, y: 26, z: 0 }, { x: 0, y: 86, z: 0 }, '#7c3aed', 'arrow-b', '四指 B', rx, ry, rz, s, { strokeW: 3.6, bias: 6 }));
    vectorParts.push(makeVectorItem({ x: 0, y: -2, z: 24 }, { x: 0, y: -2, z: 76 }, '#059669', 'arrow-i', '拇指 I', rx, ry, rz, s, { strokeW: 3.6, bias: 6 }));
    vectorParts.push(makeVectorItem({ x: -8, y: 2, z: 0 }, { x: -58, y: 2, z: 0 }, '#ea580c', 'arrow-f', '掌心 F', rx, ry, rz, s, { strokeW: 4.8, bias: 4 }));
  }
  vectorParts.sort((a, b) => a.depth - b.depth);
  const backVectors = vectorParts.filter((v) => v.depth < 0).map((v) => v.svg).join('');
  const frontVectors = vectorParts.filter((v) => v.depth >= 0).map((v) => v.svg).join('');

  // Scaled on-canvas 3D Orbit Knob at top-right of the hand
  const knobOffset = { x: Math.round(44 * s), y: Math.round(-44 * s) };
  const orbitKnobPos = { x: x + knobOffset.x, y: y + knobOffset.y };
  const orbitKnobSvg = `
    <g class="hand-3d-knob" transform="translate(${knobOffset.x}, ${knobOffset.y})" filter="url(#soft-shadow)">
      <circle cx="0" cy="0" r="15.5" fill="${autoAlign ? '#ffffff' : '#ede9fe'}" stroke="#4f46e5" stroke-width="1.8" />
      <text x="0" y="3.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#4338ca">↻3D</text>
    </g>
  `;

  const sideHint = palmFacing ? '手心面' : dorsalFacing ? '手背面' : '側面';
  const angleCaption = autoAlign
    ? (active ? `3D 右手（${sideHint}・${s.toFixed(1)}×）` : `3D 右手（未通電・${s.toFixed(1)}×）`)
    : `${sideHint} X:${wrapDeg(rx)}° Y:${wrapDeg(ry)}° Z:${wrapDeg(rz)}°`;

  const capY = Math.round(60 * s + 12);
  const estCapW = Math.max(126, angleCaption.length * 8.2 + 18);
  const captionSvg = `
    <g pointer-events="none">
      <rect x="${(-estCapW / 2).toFixed(1)}" y="${capY}" width="${estCapW.toFixed(1)}" height="21" rx="7" fill="rgba(255,255,255,0.95)" stroke="${palmFacing ? '#ea580c' : '#4f46e5'}" stroke-width="1.2" />
      <text x="0" y="${capY + 14}" text-anchor="middle" font-size="10.4" font-weight="800" fill="${palmFacing ? '#9a3412' : '#4338ca'}">${angleCaption}</text>
    </g>
  `;

  const svg = `
    <g class="right-hand-aid right-hand-3d" data-hand-mode="open-palm-3d" data-side="${palmFacing ? 'palm' : dorsalFacing ? 'dorsal' : 'edge'}" data-scale="${s.toFixed(2)}" data-rx="${wrapDeg(rx)}" data-ry="${wrapDeg(ry)}" data-rz="${wrapDeg(rz)}" data-auto-align="${autoAlign}" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        ${backVectors}
        <g class="hand-silhouette-outline">${outlineLayer}</g>
        <g class="hand-seamless-fill">${fillLayer}</g>
        ${frontVectors}
      </g>
      ${orbitKnobSvg}
      ${captionSvg}
    </g>
  `;

  return { svg, orbitKnobPos, scale: s };
}
