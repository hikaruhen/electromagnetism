/**
 * Organic Sculpted 3D Right-Hand Open-Palm Renderer (Zero-dependency SO(3) 3D Engine).
 *
 * Canonical Local Right-Hand Frame (strictly right-handed, NEVER mirrored):
 *   +y : 4 straight extended fingers (Magnetic Field B)
 *   +z : Thumb abducted 90 deg from fingers (Current I)
 *   -x : Open Palm Normal (Lorentz Force F = I x B = (+z) x (+y) = -x)
 *   +x : Dorsal back of hand (knuckles & pale-ivory fingernails)
 *   -y : Wrist & forearm cuff
 *
 * Visual Clarity Between Palm (手心) vs Back-of-Hand (手背):
 *   - Palm (-x): luminous rosy-peach skin, warm rosy inner-palm blush, anatomical palm creases
 *     (heart, head, life lines) + raised fleshy thenar thumb pad + palmar finger creases + warm orange push ring!
 *   - Back (+x): noticeably deeper warm tan skin tone, soft dorsal knuckle highlights & metacarpal contours,
 *     and 5 distinct rounded ivory fingernails with curved cuticles!
 */

const DEG2RAD = Math.PI / 180;

// 3/4 oblique camera with generous 3D depth spread so all 4 organic fingers, palm, and thumb read naturally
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
    persp,
  };
}

function shadeRgb(baseRgb, diff, ambient = 0.52) {
  const k = Math.max(0.62, Math.min(1.14, ambient + Math.max(0, diff) * 0.56));
  const r = Math.min(255, Math.round(baseRgb[0] * k));
  const g = Math.min(255, Math.round(baseRgb[1] * k));
  const b = Math.min(255, Math.round(baseRgb[2] * k));
  return `rgb(${r},${g},${b})`;
}

/**
 * Convert a closed loop of 2D projected points into a silky-smooth organic quadratic Bezier path
 * (zero harsh polygon corners -> human anatomical curvature!).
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

// Distinct warm human skin palettes so 手心 (luminous rosy-peach) and 手背 (warmer golden-tan) are unmistakably distinct!
const PALM_RGB = [255, 228, 212];
const DORSAL_RGB = [235, 170, 130];
const EDGE_RGB = [245, 194, 160];
const NAIL_RGB = [255, 248, 244];
const CUFF_RGB = [78, 116, 174];
const INK_SOFT = '#8c5338';
const INK_CREASE = '#a86748';

/**
 * Render ONE continuous, seamless organic tapered finger or curved thumb spline in 3D!
 * Zero dark robotic mid-joint seams; automatically switches visual details depending on
 * whether the Palm (-x) or Back-of-Hand (+x) faces the camera.
 */
function makeOrganicDigit(centerPts, radii, rx, ry, rz, { isThumb = false, palmFacing = false, dorsalFacing = false, bias = 0 } = {}) {
  const wPts = centerPts.map((p) => rotatePointXYZ(p, rx, ry, rz));
  const proj = wPts.map((p) => projectHand3D(p));
  const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / proj.length + bias;

  // Choose palm-peach vs dorsal-tan tone cleanly based on which side of the hand faces viewer!
  const baseRgb = palmFacing ? PALM_RGB : dorsalFacing ? DORSAL_RGB : EDGE_RGB;
  const handNormal = rotatePointXYZ({ x: palmFacing ? -1 : 1, y: 0, z: 0 }, rx, ry, rz);
  const diff = dot3(handNormal, LIGHT_DIR);
  const fillMain = shadeRgb(baseRgb, diff, palmFacing ? 0.68 : 0.58);
  const fillHi = palmFacing ? '#fff2ea' : '#f7c5a6';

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
  let svg = '';

  if (totalLen2d < 3.5) {
    // End-on foreshortened fingertip view -> soft rounded fingertip pad
    const tip = proj[n - 1];
    const rt = radii[n - 1] * tip.persp * 1.15;
    svg += `
      <circle cx="${tip.x.toFixed(1)}" cy="${tip.y.toFixed(1)}" r="${rt.toFixed(1)}" fill="${fillMain}" stroke="${INK_SOFT}" stroke-width="1.35" />
      <circle cx="${(tip.x - rt * 0.25).toFixed(1)}" cy="${(tip.y - rt * 0.25).toFixed(1)}" r="${(rt * 0.42).toFixed(1)}" fill="${fillHi}" opacity="0.55" />
    `;
  } else {
    // Build ONE smooth continuous organic closed curve around the entire digit (rounded base + rounded fingertip!)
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

    const outline = [
      ...leftEdge,
      { x: tip.x + tux * rTip * 1.05, y: tip.y + tuy * rTip * 1.05 },
      ...[...rightEdge].reverse(),
      { x: base.x - bux * rBase * 0.65, y: base.y - buy * rBase * 0.65 },
    ];

    svg += `<path d="${smoothClosedPath(outline)}" fill="${fillMain}" stroke="${INK_SOFT}" stroke-width="1.35" stroke-linejoin="round" />`;

    // Soft organic longitudinal volume highlight
    const hiPts = proj.map((q, idx) => {
      const le = leftEdge[idx];
      return { x: q.x + le.nx * le.r * 0.3, y: q.y + le.ny * le.r * 0.3 };
    });
    let hiD = `M ${hiPts[0].x.toFixed(1)} ${hiPts[0].y.toFixed(1)}`;
    for (let i = 1; i < hiPts.length; i++) {
      hiD += ` L ${hiPts[i].x.toFixed(1)} ${hiPts[i].y.toFixed(1)}`;
    }
    svg += `<path d="${hiD}" fill="none" stroke="${fillHi}" stroke-width="${Math.max(1.5, rTip * 0.55).toFixed(1)}" stroke-linecap="round" opacity="0.52" />`;

    // PALM SIDE details: delicate soft horizontal finger-joint creases + rosy fingertip pad!
    if (palmFacing) {
      const creaseIndices = isThumb ? [1] : [1, 2];
      for (const ci of creaseIndices) {
        if (ci >= n - 1) continue;
        const cPt = proj[ci];
        const le = leftEdge[ci];
        const cw = le.r * 0.58;
        svg += `<line x1="${(cPt.x - le.nx * cw).toFixed(1)}" y1="${(cPt.y - le.ny * cw).toFixed(1)}" x2="${(cPt.x + le.nx * cw).toFixed(1)}" y2="${(cPt.y + le.ny * cw).toFixed(1)}" stroke="${INK_CREASE}" stroke-width="1.0" opacity="0.58" stroke-linecap="round" />`;
      }
      // Rosy fingertip touch pad
      svg += `<circle cx="${(tip.x - tux * rTip * 0.1).toFixed(1)}" cy="${(tip.y - tuy * rTip * 0.1).toFixed(1)}" r="${(rTip * 0.52).toFixed(1)}" fill="#f9b5a0" opacity="0.45" />`;
    }

    // DORSAL (BACK OF HAND) details: crisp pale-ivory oval fingernail with curved cuticle!
    if (dorsalFacing) {
      const tipLocal = centerPts[n - 1];
      const prevLocal = centerPts[n - 2];
      const nailLocal = {
        x: tipLocal.x + radii[n - 1] * 0.72,
        y: tipLocal.y - (tipLocal.y - prevLocal.y) * 0.22,
        z: tipLocal.z - (tipLocal.z - prevLocal.z) * 0.22,
      };
      const np = projectHand3D(rotatePointXYZ(nailLocal, rx, ry, rz));
      const ang = (Math.atan2(tuy, tux) * 180) / Math.PI;
      const nRx = rTip * (isThumb ? 0.96 : 0.92);
      const nRy = rTip * (isThumb ? 0.66 : 0.60);
      svg += `
        <g transform="translate(${np.x.toFixed(1)}, ${np.y.toFixed(1)}) rotate(${ang.toFixed(1)})">
          <ellipse cx="0" cy="0" rx="${nRx.toFixed(1)}" ry="${nRy.toFixed(1)}" fill="${shadeRgb(NAIL_RGB, diff, 0.78)}" stroke="${INK_SOFT}" stroke-width="1.0" />
          <path d="M ${(-nRx * 0.55).toFixed(1)} ${(-nRy * 0.52).toFixed(1)} Q ${(-nRx * 0.2).toFixed(1)} 0 ${(-nRx * 0.55).toFixed(1)} ${(nRy * 0.52).toFixed(1)}" fill="none" stroke="#e2b9a5" stroke-width="0.9" opacity="0.85" />
        </g>
      `;
    }
  }

  return { depth: avgDepth, svg };
}

/**
 * Build an organic 3D smooth palm face (Palmar -x or Dorsal +x) with unmistakable anatomical details.
 */
function makeOrganicPalmFace(localPts, baseRgb, rx, ry, rz, extraSvgFn) {
  const wPts = localPts.map((p) => rotatePointXYZ(p, rx, ry, rz));
  const e1 = sub3(wPts[2], wPts[0]);
  const e2 = sub3(wPts[5], wPts[0]);
  const normal = normalize3(cross3(e1, e2));
  const facing = dot3(normal, VIEW_DIR);
  if (facing < -0.04) return null;

  const diff = dot3(normal, LIGHT_DIR);
  const fill = shadeRgb(baseRgb, diff, baseRgb === PALM_RGB ? 0.68 : 0.58);
  const proj = wPts.map((p) => projectHand3D(p));
  const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / proj.length;

  let svg = `<path d="${smoothClosedPath(proj)}" fill="${fill}" stroke="${INK_SOFT}" stroke-width="1.4" stroke-linejoin="round" />`;
  if (extraSvgFn) {
    svg += extraSvgFn(proj, normal, facing);
  }
  return { depth: avgDepth, svg };
}

/**
 * Build a 3D attached vector arrow (I, B, or F) with crisp pill label.
 */
function makeVectorItem(pStart, pEnd, color, markerId, labelText, rx, ry, rz, { strokeW = 3.8, bias = 0 } = {}) {
  const w0 = rotatePointXYZ(pStart, rx, ry, rz);
  const w1 = rotatePointXYZ(pEnd, rx, ry, rz);
  const q0 = projectHand3D(w0);
  const q1 = projectHand3D(w1);
  const len2d = Math.hypot(q1.x - q0.x, q1.y - q0.y);
  const avgDepth = (q0.depth + q1.depth) * 0.5 + bias;

  let svg = '';
  if (len2d >= 6) {
    svg += `<line x1="${q0.x.toFixed(1)}" y1="${q0.y.toFixed(1)}" x2="${q1.x.toFixed(1)}" y2="${q1.y.toFixed(1)}" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" marker-end="url(#${markerId})" />`;
  } else {
    const pointingOut = q1.depth - q0.depth >= 0;
    svg += `<circle cx="${q1.x.toFixed(1)}" cy="${q1.y.toFixed(1)}" r="7" fill="#ffffff" stroke="${color}" stroke-width="2" />`;
    if (pointingOut) {
      svg += `<circle cx="${q1.x.toFixed(1)}" cy="${q1.y.toFixed(1)}" r="2.8" fill="${color}" />`;
    } else {
      svg += `<line x1="${(q1.x - 3.5).toFixed(1)}" y1="${(q1.y - 3.5).toFixed(1)}" x2="${(q1.x + 3.5).toFixed(1)}" y2="${(q1.y + 3.5).toFixed(1)}" stroke="${color}" stroke-width="2" />`;
      svg += `<line x1="${(q1.x - 3.5).toFixed(1)}" y1="${(q1.y + 3.5).toFixed(1)}" x2="${(q1.x + 3.5).toFixed(1)}" y2="${(q1.y - 3.5).toFixed(1)}" stroke="${color}" stroke-width="2" />`;
    }
  }

  const ux = len2d >= 6 ? (q1.x - q0.x) / len2d : 0;
  const uy = len2d >= 6 ? (q1.y - q0.y) / len2d : -1;
  const lx = q1.x + ux * 16;
  const ly = q1.y + uy * 14;
  const estW = Math.max(46, labelText.length * 9.8 + 12);
  svg += `
    <g pointer-events="none">
      <rect x="${(lx - estW / 2).toFixed(1)}" y="${(ly - 9.5).toFixed(1)}" width="${estW.toFixed(1)}" height="19" rx="6" fill="rgba(255,255,255,0.95)" stroke="${color}" stroke-width="1.2" />
      <text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.2" font-weight="800" fill="${color}">${labelText}</text>
    </g>
  `;

  return { depth: avgDepth, svg };
}

/**
 * Render the complete Organic 3D XYZ-Rotatable Open-Palm Right Hand centered at (x, y).
 * Returns { svg, orbitKnobPos }.
 */
export function render3DRightHandOpenPalm(
  x,
  y,
  {
    rx = 0,
    ry = 0,
    rz = 0,
    autoAlign = true,
    isParallel = false,
    active = true,
    opacity = 0.88,
  } = {}
) {
  const effOpacity = active ? opacity : Math.min(0.48, opacity * 0.56);
  const items = [];

  // Determine cleanly which side of the hand faces the camera!
  const palmNormalW = rotatePointXYZ({ x: -1, y: 0, z: 0 }, rx, ry, rz);
  const palmDot = dot3(palmNormalW, VIEW_DIR);
  const palmFacing = palmDot > 0.04;
  const dorsalFacing = palmDot < -0.04;

  // 1. Sculpted Organic 12-Point Palm Contour (smooth anatomical curves, rounded thenar thumb pad!)
  const px = 6.2;
  const palmRing = [
    { y: 17, z: 15.5 },  // index knuckle
    { y: 19, z: 5.5 },   // middle knuckle (arch peak)
    { y: 17.5, z: -5.5 },// ring knuckle
    { y: 13.5, z: -15.5 },// pinky knuckle
    { y: 2, z: -18.5 },  // soft ulnar outer curve
    { y: -12, z: -16.5 },// hypothenar heel pad
    { y: -22, z: -11 },  // wrist ulnar
    { y: -23, z: 0 },    // wrist center
    { y: -22, z: 11.5 }, // wrist radial
    { y: -12, z: 18.5 }, // fleshy thenar thumb-base bulge
    { y: -1, z: 19.5 },  // thumb web lower
    { y: 9, z: 17.5 },   // thumb-index web curve
  ];

  // Smooth side thickness strips (blend softly without harsh dark robot stripes!)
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
    if (dot3(nrm, VIEW_DIR) < -0.08) continue;
    const fill = shadeRgb(EDGE_RGB, dot3(nrm, LIGHT_DIR), 0.54);
    const proj = wPts.map((p) => projectHand3D(p));
    const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / 4 - 0.8;
    const ptsStr = proj.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
    items.push({
      depth: avgDepth,
      svg: `<polygon points="${ptsStr}" fill="${fill}" stroke="${fill}" stroke-width="0.9" stroke-linejoin="round" />`,
    });
  }

  // PALMAR FACE (手心, -x): light rosy peach + soft pink palm-hollow blush + bold anatomical palm lines + glowing orange F push cue!
  const palmarPts = palmRing.map((q) => ({ x: -px, y: q.y, z: q.z }));
  const palmarFace = makeOrganicPalmFace(palmarPts, PALM_RGB, rx, ry, rz, () => {
    const p = (y0, z0) => projectHand3D(rotatePointXYZ({ x: -px - 0.4, y: y0, z: z0 }, rx, ry, rz));
    const h1 = p(8, -14), h2 = p(10, -2), h3 = p(6, 11);       // Heart line (感情線)
    const m1 = p(3, -12), m2 = p(2, 1),   m3 = p(6, 14);       // Head line (智慧線)
    const l1 = p(4, 13),  l2 = p(-6, 8),  l3 = p(-17, 2);      // Life line (生命線 curving around thumb pad!)
    const hollow = p(-1, -1);
    const thenar = p(-8, 12);
    return `
      <!-- Soft rosy palm-hollow blush & fleshy thenar thumb pad -->
      <ellipse cx="${hollow.x.toFixed(1)}" cy="${hollow.y.toFixed(1)}" rx="11" ry="12" fill="#f7b29c" opacity="0.34" />
      <ellipse cx="${thenar.x.toFixed(1)}" cy="${thenar.y.toFixed(1)}" rx="8" ry="10" fill="#fff0e6" opacity="0.52" />
      <!-- Natural human palm creases -->
      <path d="M ${h1.x.toFixed(1)} ${h1.y.toFixed(1)} Q ${h2.x.toFixed(1)} ${h2.y.toFixed(1)} ${h3.x.toFixed(1)} ${h3.y.toFixed(1)}" fill="none" stroke="${INK_CREASE}" stroke-width="1.35" opacity="0.72" stroke-linecap="round" />
      <path d="M ${m1.x.toFixed(1)} ${m1.y.toFixed(1)} Q ${m2.x.toFixed(1)} ${m2.y.toFixed(1)} ${m3.x.toFixed(1)} ${m3.y.toFixed(1)}" fill="none" stroke="${INK_CREASE}" stroke-width="1.25" opacity="0.64" stroke-linecap="round" />
      <path d="M ${l1.x.toFixed(1)} ${l1.y.toFixed(1)} Q ${l2.x.toFixed(1)} ${l2.y.toFixed(1)} ${l3.x.toFixed(1)} ${l3.y.toFixed(1)}" fill="none" stroke="${INK_CREASE}" stroke-width="1.35" opacity="0.68" stroke-linecap="round" />
      <!-- Subtle warm orange push-ring showing unmistakable PALM side -->
      <circle cx="${hollow.x.toFixed(1)}" cy="${hollow.y.toFixed(1)}" r="9.5" fill="rgba(234,88,12,0.12)" stroke="#ea580c" stroke-width="1.2" stroke-dasharray="2.5 2" opacity="0.82" />
      <text x="${hollow.x.toFixed(1)}" y="${(hollow.y + 3.2).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#9a3412">手心</text>
    `;
  });
  if (palmarFace) items.push(palmarFace);

  // DORSAL FACE (手背, +x): noticeably deeper warm tan + knuckle dimple highlights + soft dorsal tendons + 手背 label!
  const dorsalPts = [...palmRing].reverse().map((q) => ({ x: px, y: q.y, z: q.z }));
  const dorsalFace = makeOrganicPalmFace(dorsalPts, DORSAL_RGB, rx, ry, rz, () => {
    const p = (y0, z0) => projectHand3D(rotatePointXYZ({ x: px + 0.4, y: y0, z: z0 }, rx, ry, rz));
    let out = '';
    // Soft dorsal tendons + subtle lighter knuckle mounds across the top bridge
    for (const [zBase, zTop] of [[-11, -14], [-3.5, -4.8], [3.5, 4.8], [10.5, 13.8]]) {
      const a = p(-11, zBase);
      const b = p(13, zTop);
      const k = p(14.5, zTop);
      out += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${INK_SOFT}" stroke-width="1.15" opacity="0.34" stroke-linecap="round" />`;
      out += `<circle cx="${k.x.toFixed(1)}" cy="${k.y.toFixed(1)}" r="3.4" fill="#f5c09e" opacity="0.52" />`;
    }
    const mid = p(-2, 0);
    out += `<text x="${mid.x.toFixed(1)}" y="${(mid.y + 3.2).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#6b3820" opacity="0.82">手背</text>`;
    return out;
  });
  if (dorsalFace) items.push(dorsalFace);

  // 2. Smooth Organic Wrist & Soft Blue Sleeve Cuff (-y)
  items.push(
    makeOrganicDigit(
      [{ x: 0, y: -17, z: 0 }, { x: 0, y: -28, z: 0 }, { x: 0, y: -39, z: 0 }],
      [11.2, 10.2, 10.6],
      rx,
      ry,
      rz,
      { palmFacing, dorsalFacing, bias: -2.2 }
    )
  );
  // Sleeve cuff ring
  {
    const c0 = projectHand3D(rotatePointXYZ({ x: 0, y: -38, z: 0 }, rx, ry, rz));
    const c1 = projectHand3D(rotatePointXYZ({ x: 0, y: -49, z: 0 }, rx, ry, rz));
    const dx = c1.x - c0.x;
    const dy = c1.y - c0.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const r0 = 11.8 * c0.persp;
    const r1 = 12.8 * c1.persp;
    const cuffPts = [
      { x: c0.x + nx * r0, y: c0.y + ny * r0 },
      { x: c1.x + nx * r1, y: c1.y + ny * r1 },
      { x: c1.x - nx * r1, y: c1.y - ny * r1 },
      { x: c0.x - nx * r0, y: c0.y - ny * r0 },
    ];
    items.push({
      depth: (c0.depth + c1.depth) * 0.5 - 2.6,
      svg: `<path d="${smoothClosedPath(cuffPts)}" fill="${shadeRgb(CUFF_RGB, 0.35, 0.62)}" stroke="#1e3a8a" stroke-width="1.35" />`,
    });
  }

  // 3. Four Seamless Organic Tapered Fingers (+y): slightly fanned naturally with anatomical proportions!
  const fingers = [
    // Index (+z = +13.6)
    {
      pts: [
        { x: 0, y: 15, z: 13.6 },
        { x: 0, y: 31, z: 14.0 },
        { x: 0, y: 47, z: 14.3 },
        { x: 0, y: 60, z: 14.4 },
      ],
      radii: [5.2, 4.7, 4.3, 3.8],
    },
    // Middle (+z = +4.6)
    {
      pts: [
        { x: 0, y: 16, z: 4.6 },
        { x: 0, y: 34, z: 4.7 },
        { x: 0, y: 52, z: 4.8 },
        { x: 0, y: 66, z: 4.8 },
      ],
      radii: [5.4, 4.9, 4.4, 3.9],
    },
    // Ring (-z = -4.6)
    {
      pts: [
        { x: 0, y: 15, z: -4.6 },
        { x: 0, y: 31, z: -4.8 },
        { x: 0, y: 48, z: -5.0 },
        { x: 0, y: 61, z: -5.1 },
      ],
      radii: [5.0, 4.5, 4.1, 3.6],
    },
    // Pinky (-z = -13.6)
    {
      pts: [
        { x: 0, y: 12, z: -13.4 },
        { x: 0, y: 24, z: -13.9 },
        { x: 0, y: 37, z: -14.4 },
        { x: 0, y: 48, z: -14.8 },
      ],
      radii: [4.4, 3.9, 3.5, 3.1],
    },
  ];
  for (const f of fingers) {
    items.push(makeOrganicDigit(f.pts, f.radii, rx, ry, rz, { palmFacing, dorsalFacing }));
  }

  // 4. Natural Curved Opposable Right Thumb (+z at ~90 deg, emerging smoothly from fleshy thenar pad!)
  items.push(
    makeOrganicDigit(
      [
        { x: -2.0, y: -10, z: 13.5 },
        { x: -1.8, y: -6.5, z: 26 },
        { x: -1.1, y: -3.0, z: 40 },
        { x: -0.4, y: -0.5, z: 52 },
      ],
      [7.4, 6.1, 5.4, 4.7],
      rx,
      ry,
      rz,
      { isThumb: true, palmFacing, dorsalFacing, bias: 0.5 }
    )
  );

  // 5. True 3D Attached Orthogonal Vectors (rotate WITH the 3D hand!)
  if (isParallel && autoAlign) {
    items.push(makeVectorItem({ x: -12, y: 12, z: 0 }, { x: -12, y: 74, z: 0 }, '#059669', 'arrow-i', 'I ∥ B', rx, ry, rz, { bias: 25 }));
    items.push(makeVectorItem({ x: 12, y: 12, z: 0 }, { x: 12, y: 74, z: 0 }, '#7c3aed', 'arrow-b', '受力=0', rx, ry, rz, { bias: 25 }));
  } else {
    items.push(makeVectorItem({ x: 0, y: 24, z: 0 }, { x: 0, y: 92, z: 0 }, '#7c3aed', 'arrow-b', '四指 B', rx, ry, rz, { strokeW: 3.6, bias: 6 }));
    items.push(makeVectorItem({ x: 0, y: -2, z: 22 }, { x: 0, y: -2, z: 80 }, '#059669', 'arrow-i', '拇指 I', rx, ry, rz, { strokeW: 3.6, bias: 6 }));
    items.push(makeVectorItem({ x: -8, y: 2, z: 0 }, { x: -64, y: 2, z: 0 }, '#ea580c', 'arrow-f', '掌心 F', rx, ry, rz, { strokeW: 4.8, bias: 4 }));
  }

  // Painter's sort back-to-front by camera depth
  items.sort((a, b) => a.depth - b.depth);
  const handMeshSvg = items.map((it) => it.svg).join('');

  // Compact on-canvas 3D Orbit Knob at top-right of the hand for direct drag rotation!
  const knobOffset = { x: 52, y: -50 };
  const orbitKnobPos = { x: x + knobOffset.x, y: y + knobOffset.y };
  const orbitKnobSvg = `
    <g class="hand-3d-knob" transform="translate(${knobOffset.x}, ${knobOffset.y})" filter="url(#soft-shadow)">
      <circle cx="0" cy="0" r="15" fill="${autoAlign ? '#ffffff' : '#ede9fe'}" stroke="#4f46e5" stroke-width="1.8" />
      <text x="0" y="3.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#4338ca">↻3D</text>
    </g>
  `;

  const sideHint = palmFacing ? '手心面' : dorsalFacing ? '手背面' : '側面';
  const angleCaption = autoAlign
    ? (active ? `3D 右手（${sideHint}・可拖 ↻3D）` : '3D 右手開掌（未通電）')
    : `${sideHint} X:${wrapDeg(rx)}° Y:${wrapDeg(ry)}° Z:${wrapDeg(rz)}°`;

  const estCapW = Math.max(128, angleCaption.length * 8.2 + 18);
  const captionSvg = `
    <g pointer-events="none">
      <rect x="${(-estCapW / 2).toFixed(1)}" y="78" width="${estCapW.toFixed(1)}" height="21" rx="7" fill="rgba(255,255,255,0.95)" stroke="${palmFacing ? '#ea580c' : '#4f46e5'}" stroke-width="1.2" />
      <text x="0" y="92" text-anchor="middle" font-size="10.4" font-weight="800" fill="${palmFacing ? '#9a3412' : '#4338ca'}">${angleCaption}</text>
    </g>
  `;

  const svg = `
    <g class="right-hand-aid right-hand-3d" data-hand-mode="open-palm-3d" data-side="${palmFacing ? 'palm' : dorsalFacing ? 'dorsal' : 'edge'}" data-rx="${wrapDeg(rx)}" data-ry="${wrapDeg(ry)}" data-rz="${wrapDeg(rz)}" data-auto-align="${autoAlign}" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        ${handMeshSvg}
      </g>
      ${orbitKnobSvg}
      ${captionSvg}
    </g>
  `;

  return { svg, orbitKnobPos };
}
