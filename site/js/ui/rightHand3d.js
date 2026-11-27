/**
 * True 3D Sculpted Right-Hand Open-Palm Renderer (Zero-dependency SO(3) 3D Engine).
 *
 * Canonical Local Right-Hand Frame (strictly right-handed, NEVER mirrored):
 *   +y : 4 straight extended fingers (Magnetic Field B)
 *   +z : Thumb abducted 90 deg from fingers (Current I)
 *   -x : Open Palm Normal (Lorentz Force F = I x B = (+z) x (+y) = -x)
 *   +x : Dorsal back of hand (knuckles & fingernails)
 *   -y : Wrist & forearm cuff
 *
 * Rotation Matrix: R = Ry(ry) * Rx(rx) * Rz(rz) (strictly det(R) = +1 -> chirality always preserved!)
 * Exact 4 physical rail-wire orientations:
 *   B up  (+y), I front (+z) => F left  (-x) : rx=  0, ry=  0, rz=  0
 *   B up  (+y), I back  (-z) => F right (+x) : rx=  0, ry=180, rz=  0
 *   B down(-y), I front (+z) => F right (+x) : rx=  0, ry=  0, rz=180
 *   B down(-y), I back  (-z) => F left  (-x) : rx=180, ry=  0, rz=  0
 */

const DEG2RAD = Math.PI / 180;

// 3/4 oblique camera with rich depth spread so all 4 fingers, palm face, and thumb read cleanly in 3D:
// +x -> right, +y -> up, +z -> forward-down-left (aligned with oblique copper rod!)
const VIEW_DIR = normalize3({ x: 0.44, y: 0.28, z: 0.85 });
const LIGHT_DIR = normalize3({ x: -0.38, y: 0.62, z: 0.68 });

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
 * Apply R = Ry(ry) * Rx(rx) * Rz(rz) to a 3D point or vector.
 */
export function rotatePointXYZ(pt, rxDeg, ryDeg, rzDeg) {
  const rx = rxDeg * DEG2RAD;
  const ry = ryDeg * DEG2RAD;
  const rz = rzDeg * DEG2RAD;

  // 1. Rz
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x1 = pt.x * cz - pt.y * sz;
  const y1 = pt.x * sz + pt.y * cz;
  const z1 = pt.z;

  // 2. Rx
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  // 3. Ry
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  return {
    x: x2 * cy + z2 * sy,
    y: y2,
    z: -x2 * sy + z2 * cy,
  };
}

/**
 * Transform the canonical right-hand physical basis (I=+z, B=+y, F=-x) by (rx, ry, rz).
 * Useful for both rendering and unit tests verifying strict right-hand chirality (I x B = F).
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

function shadeRgb(baseRgb, diff, ambient = 0.42) {
  const k = Math.max(0.54, Math.min(1.16, ambient + Math.max(0, diff) * 0.72));
  const r = Math.min(255, Math.round(baseRgb[0] * k));
  const g = Math.min(255, Math.round(baseRgb[1] * k));
  const b = Math.min(255, Math.round(baseRgb[2] * k));
  return `rgb(${r},${g},${b})`;
}

const SKIN_RGB = [248, 187, 148];
const PALM_RGB = [253, 206, 174];
const NAIL_RGB = [253, 232, 220];
const CUFF_RGB = [96, 132, 184];
const INK = '#794229';

/**
 * Build a 3D shaded polygon face item for painter's depth sorting.
 */
function makeFaceItem(localPts, baseRgb, rx, ry, rz, { stroke = INK, strokeW = 1.35, doubleSided = false, extraSvgFn = null, bias = 0 } = {}) {
  const wPts = localPts.map((p) => rotatePointXYZ(p, rx, ry, rz));
  const e1 = sub3(wPts[1], wPts[0]);
  const e2 = sub3(wPts[2], wPts[0]);
  const normal = normalize3(cross3(e1, e2));
  const facing = dot3(normal, VIEW_DIR);
  if (!doubleSided && facing < -0.05) return null;

  const effNormal = facing < 0 ? { x: -normal.x, y: -normal.y, z: -normal.z } : normal;
  const diff = dot3(effNormal, LIGHT_DIR);
  const fill = shadeRgb(baseRgb, diff);
  const proj = wPts.map((p) => projectHand3D(p));
  const avgDepth = proj.reduce((acc, q) => acc + q.depth, 0) / proj.length + bias;
  const ptsStr = proj.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');

  let svg = `<polygon points="${ptsStr}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />`;
  if (extraSvgFn) {
    svg += extraSvgFn(proj, effNormal, facing);
  }
  return { depth: avgDepth, svg };
}

/**
 * Build a 3D tapered capsule segment (for fingers, thumb, wrist) with smooth directional lighting & round ends.
 */
function makeCapsuleItem(pA, pB, rA, rB, baseRgb, rx, ry, rz, { stroke = INK, strokeW = 1.55, nailOnDorsal = false, creaseMid = false, bias = 0 } = {}) {
  const wA = rotatePointXYZ(pA, rx, ry, rz);
  const wB = rotatePointXYZ(pB, rx, ry, rz);
  const prA = projectHand3D(wA);
  const prB = projectHand3D(wB);

  const dx = prB.x - prA.x;
  const dy = prB.y - prA.y;
  const len2d = Math.hypot(dx, dy);
  const avgDepth = (prA.depth + prB.depth) * 0.5 + bias;

  const ra = rA * prA.persp;
  const rb = rB * prB.persp;

  // Compute approximate radial normal facing viewer-light midpoint for rich 3D cylindrical shading
  const axisW = normalize3(sub3(wB, wA));
  const toCam = normalize3(sub3(VIEW_DIR, { x: axisW.x * dot3(VIEW_DIR, axisW), y: axisW.y * dot3(VIEW_DIR, axisW), z: axisW.z * dot3(VIEW_DIR, axisW) }));
  const diff = dot3(toCam, LIGHT_DIR);
  const fillMain = shadeRgb(baseRgb, diff, 0.45);
  const fillHi = shadeRgb([255, 228, 206], Math.max(0.2, diff + 0.25), 0.52);

  let bodySvg = '';
  if (len2d < 1.2) {
    // Foreshortened head-on finger/thumb cylinder -> crisp shaded circle!
    const rMax = Math.max(ra, rb);
    bodySvg = `
      <circle cx="${prB.x.toFixed(1)}" cy="${prB.y.toFixed(1)}" r="${rMax.toFixed(1)}" fill="${fillMain}" stroke="${stroke}" stroke-width="${strokeW}" />
      <circle cx="${(prB.x - rMax * 0.24).toFixed(1)}" cy="${(prB.y - rMax * 0.24).toFixed(1)}" r="${(rMax * 0.42).toFixed(1)}" fill="${fillHi}" opacity="0.58" />
    `;
  } else {
    const nx = -dy / len2d;
    const ny = dx / len2d;
    const ax1 = prA.x + nx * ra;
    const ay1 = prA.y + ny * ra;
    const ax2 = prA.x - nx * ra;
    const ay2 = prA.y - ny * ra;
    const bx1 = prB.x + nx * rb;
    const by1 = prB.y + ny * rb;
    const bx2 = prB.x - nx * rb;
    const by2 = prB.y - ny * rb;

    const pathD = `M ${ax1.toFixed(1)} ${ay1.toFixed(1)} L ${bx1.toFixed(1)} ${by1.toFixed(1)} A ${rb.toFixed(1)} ${rb.toFixed(1)} 0 0 0 ${bx2.toFixed(1)} ${by2.toFixed(1)} L ${ax2.toFixed(1)} ${ay2.toFixed(1)} A ${ra.toFixed(1)} ${ra.toFixed(1)} 0 0 0 ${ax1.toFixed(1)} ${ay1.toFixed(1)} Z`;
    const hiX1 = prA.x + nx * ra * 0.35;
    const hiY1 = prA.y + ny * ra * 0.35;
    const hiX2 = prB.x + nx * rb * 0.35;
    const hiY2 = prB.y + ny * rb * 0.35;

    bodySvg = `
      <path d="${pathD}" fill="${fillMain}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />
      <line x1="${hiX1.toFixed(1)}" y1="${hiY1.toFixed(1)}" x2="${hiX2.toFixed(1)}" y2="${hiY2.toFixed(1)}" stroke="${fillHi}" stroke-width="${Math.max(1.4, (ra + rb) * 0.24).toFixed(1)}" stroke-linecap="round" opacity="0.62" />
    `;

    if (creaseMid) {
      const mx = (prA.x + prB.x) * 0.5;
      const my = (prA.y + prB.y) * 0.5;
      const rm = (ra + rb) * 0.34;
      bodySvg += `<line x1="${(mx - nx * rm).toFixed(1)}" y1="${(my - ny * rm).toFixed(1)}" x2="${(mx + nx * rm).toFixed(1)}" y2="${(my + ny * rm).toFixed(1)}" stroke="${INK}" stroke-width="1.05" opacity="0.52" stroke-linecap="round" />`;
    }
  }

  // Optional 3D dorsal fingernail plate (ONLY visible when dorsal +x side faces camera!)
  if (nailOnDorsal) {
    const dorsalN = rotatePointXYZ({ x: 1, y: 0, z: 0 }, rx, ry, rz);
    if (dot3(dorsalN, VIEW_DIR) > 0.14) {
      const nailW = rotatePointXYZ({ x: pB.x + rB * 0.72, y: pB.y - (pB.y - pA.y) * 0.14, z: pB.z - (pB.z - pA.z) * 0.14 }, rx, ry, rz);
      const np = projectHand3D(nailW);
      const nailCol = shadeRgb(NAIL_RGB, dot3(dorsalN, LIGHT_DIR), 0.62);
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      bodySvg += `<ellipse cx="${np.x.toFixed(1)}" cy="${np.y.toFixed(1)}" rx="${(rb * 0.72).toFixed(1)}" ry="${(rb * 0.48).toFixed(1)}" transform="rotate(${ang.toFixed(1)} ${np.x.toFixed(1)} ${np.y.toFixed(1)})" fill="${nailCol}" stroke="${INK}" stroke-width="0.95" opacity="0.95" />`;
    }
  }

  return { depth: avgDepth, svg: bodySvg };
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
    // Vector pointing almost directly toward or away from viewer -> show clean ⊙ / ⊗ badge!
    const pointingOut = (q1.depth - q0.depth) >= 0;
    svg += `<circle cx="${q1.x.toFixed(1)}" cy="${q1.y.toFixed(1)}" r="7" fill="#ffffff" stroke="${color}" stroke-width="2" />`;
    if (pointingOut) {
      svg += `<circle cx="${q1.x.toFixed(1)}" cy="${q1.y.toFixed(1)}" r="2.8" fill="${color}" />`;
    } else {
      svg += `<line x1="${(q1.x - 3.5).toFixed(1)}" y1="${(q1.y - 3.5).toFixed(1)}" x2="${(q1.x + 3.5).toFixed(1)}" y2="${(q1.y + 3.5).toFixed(1)}" stroke="${color}" stroke-width="2" />`;
      svg += `<line x1="${(q1.x - 3.5).toFixed(1)}" y1="${(q1.y + 3.5).toFixed(1)}" x2="${(q1.x + 3.5).toFixed(1)}" y2="${(q1.y - 3.5).toFixed(1)}" stroke="${color}" stroke-width="2" />`;
    }
  }

  // Offset label cleanly beyond arrowhead tip
  const ux = len2d >= 6 ? (q1.x - q0.x) / len2d : 0;
  const uy = len2d >= 6 ? (q1.y - q0.y) / len2d : -1;
  const lx = q1.x + ux * 16;
  const ly = q1.y + uy * 14;
  const estW = Math.max(46, labelText.length * 9.8 + 12);
  svg += `
    <g pointer-events="none">
      <rect x="${(lx - estW / 2).toFixed(1)}" y="${(ly - 9.5).toFixed(1)}" width="${estW.toFixed(1)}" height="19" rx="6" fill="rgba(255,255,255,0.94)" stroke="${color}" stroke-width="1.2" />
      <text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.2" font-weight="800" fill="${color}">${labelText}</text>
    </g>
  `;

  return { depth: avgDepth, svg };
}

/**
 * Render the complete 3D XYZ-rotatable Open-Palm Right Hand centered at (x, y).
 * Returns { svg, orbitKnobPos } so the view can bind a direct 3D orbit-drag hit target!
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
    opacity = 0.86,
  } = {}
) {
  const effOpacity = active ? opacity : Math.min(0.45, opacity * 0.55);
  const items = [];

  // 1. Sculpted 3D Rounded Palm Slab (x in [-6.5, +6.5], y in [-22, +17], z in [-18, +18])
  const px = 6.5;
  // Octagonal profile in (y, z) plane so palm corners look anatomical (wider at knuckles, tapered at wrist!)
  const palmRing = [
    { y: 17, z: 16 },   // index knuckle
    { y: 18, z: 4 },    // middle knuckle
    { y: 17, z: -8 },   // ring knuckle
    { y: 14, z: -18 },  // pinky knuckle
    { y: -12, z: -17 }, // ulnar heel
    { y: -22, z: -11 }, // wrist ulnar
    { y: -22, z: 12 },  // wrist radial
    { y: -6, z: 19 },   // thumb base bulge
  ];

  // Palmar face (normal = -x; winding chosen so cross(e1, e2) points -x!)
  const palmarPts = palmRing.map((q) => ({ x: -px, y: q.y, z: q.z }));
  const palmarFace = makeFaceItem(palmarPts, PALM_RGB, rx, ry, rz, {
    extraSvgFn: () => {
      // Subtle anatomical palm creases & thenar pad curve strictly on the -x palm face!
      const c1a = projectHand3D(rotatePointXYZ({ x: -px - 0.4, y: 7, z: -14 }, rx, ry, rz));
      const c1b = projectHand3D(rotatePointXYZ({ x: -px - 0.4, y: 9, z: 2 }, rx, ry, rz));
      const c1c = projectHand3D(rotatePointXYZ({ x: -px - 0.4, y: 4, z: 14 }, rx, ry, rz));
      const c2a = projectHand3D(rotatePointXYZ({ x: -px - 0.4, y: -1, z: -11 }, rx, ry, rz));
      const c2b = projectHand3D(rotatePointXYZ({ x: -px - 0.4, y: -5, z: 4 }, rx, ry, rz));
      const c2c = projectHand3D(rotatePointXYZ({ x: -px - 0.4, y: -14, z: 12 }, rx, ry, rz));
      const tagPt = projectHand3D(rotatePointXYZ({ x: -px - 0.6, y: -2, z: 0 }, rx, ry, rz));
      return `
        <path d="M ${c1a.x.toFixed(1)} ${c1a.y.toFixed(1)} Q ${c1b.x.toFixed(1)} ${c1b.y.toFixed(1)} ${c1c.x.toFixed(1)} ${c1c.y.toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1.25" opacity="0.52" stroke-linecap="round" />
        <path d="M ${c2a.x.toFixed(1)} ${c2a.y.toFixed(1)} Q ${c2b.x.toFixed(1)} ${c2b.y.toFixed(1)} ${c2c.x.toFixed(1)} ${c2c.y.toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1.15" opacity="0.44" stroke-linecap="round" />
        <text x="${tagPt.x.toFixed(1)}" y="${(tagPt.y + 3).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#9a3412" opacity="0.82">掌心</text>
      `;
    },
  });
  if (palmarFace) items.push(palmarFace);

  // Dorsal back face (normal = +x; reverse ring winding!)
  const dorsalPts = [...palmRing].reverse().map((q) => ({ x: px, y: q.y, z: q.z }));
  const dorsalFace = makeFaceItem(dorsalPts, SKIN_RGB, rx, ry, rz, {
    extraSvgFn: () => {
      // Subtle dorsal metacarpal tendon lines on the back of the hand (+x)
      let lines = '';
      for (const zf of [-11, -3, 5, 12]) {
        const a = projectHand3D(rotatePointXYZ({ x: px + 0.4, y: -12, z: zf * 0.72 }, rx, ry, rz));
        const b = projectHand3D(rotatePointXYZ({ x: px + 0.4, y: 12, z: zf }, rx, ry, rz));
        lines += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${INK}" stroke-width="1.05" opacity="0.34" stroke-linecap="round" />`;
      }
      const tagPt = projectHand3D(rotatePointXYZ({ x: px + 0.6, y: -2, z: 0 }, rx, ry, rz));
      lines += `<text x="${tagPt.x.toFixed(1)}" y="${(tagPt.y + 3).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="${INK}" opacity="0.62">手背</text>`;
      return lines;
    },
  });
  if (dorsalFace) items.push(dorsalFace);

  // Perimeter bevel strips giving the palm solid 3D thickness from EVERY angle
  for (let i = 0; i < palmRing.length; i++) {
    const a = palmRing[i];
    const b = palmRing[(i + 1) % palmRing.length];
    const side = makeFaceItem(
      [
        { x: -px, y: a.y, z: a.z },
        { x: px, y: a.y, z: a.z },
        { x: px, y: b.y, z: b.z },
        { x: -px, y: b.y, z: b.z },
      ],
      SKIN_RGB,
      rx,
      ry,
      rz,
      { strokeW: 1.15 }
    );
    if (side) items.push(side);
  }

  // 2. 3D Wrist & Shirt Cuff (-y)
  items.push(
    makeCapsuleItem({ x: 0, y: -19, z: 0 }, { x: 0, y: -39, z: 0 }, 11.5, 10.5, SKIN_RGB, rx, ry, rz, { strokeW: 1.5, bias: -2 })
  );
  items.push(
    makeCapsuleItem({ x: 0, y: -39, z: 0 }, { x: 0, y: -49, z: 0 }, 12.2, 12.6, CUFF_RGB, rx, ry, rz, { stroke: '#1e3a8a', strokeW: 1.5, bias: -2.5 })
  );

  // 3. Four Straight Extended 3D Fingers (+y): Index (+14), Middle (+4.6), Ring (-4.6), Pinky (-14)
  const fingerSpecs = [
    { z: 13.8, y0: 15, yMid: 38, yTip: 60, r0: 5.0, rMid: 4.5, rTip: 3.9 }, // Index
    { z: 4.6,  y0: 16, yMid: 42, yTip: 66, r0: 5.2, rMid: 4.6, rTip: 4.0 }, // Middle
    { z: -4.6, y0: 15, yMid: 39, yTip: 61, r0: 4.9, rMid: 4.3, rTip: 3.8 }, // Ring
    { z: -13.6, y0: 12, yMid: 31, yTip: 48, r0: 4.3, rMid: 3.8, rTip: 3.3 }, // Pinky
  ];
  for (const f of fingerSpecs) {
    items.push(
      makeCapsuleItem(
        { x: 0, y: f.y0, z: f.z },
        { x: 0, y: f.yMid, z: f.z },
        f.r0,
        f.rMid,
        SKIN_RGB,
        rx,
        ry,
        rz,
        { creaseMid: true }
      )
    );
    items.push(
      makeCapsuleItem(
        { x: 0, y: f.yMid, z: f.z },
        { x: 0, y: f.yTip, z: f.z },
        f.rMid,
        f.rTip,
        SKIN_RGB,
        rx,
        ry,
        rz,
        { nailOnDorsal: true }
      )
    );
  }

  // 4. Opposable 3D Right Thumb (+z at 90 deg to the 4 fingers!)
  items.push(
    makeCapsuleItem(
      { x: -1.5, y: -9, z: 14 },
      { x: -1.2, y: -4, z: 34 },
      7.2,
      5.8,
      PALM_RGB,
      rx,
      ry,
      rz,
      { creaseMid: true }
    )
  );
  items.push(
    makeCapsuleItem(
      { x: -1.2, y: -4, z: 34 },
      { x: -0.6, y: -1, z: 52 },
      5.7,
      4.7,
      SKIN_RGB,
      rx,
      ry,
      rz,
      { nailOnDorsal: true }
    )
  );

  // 5. True 3D Attached Orthogonal Vectors (rotate WITH the 3D hand!)
  if (isParallel && autoAlign) {
    items.push(makeVectorItem({ x: -12, y: 12, z: 0 }, { x: -12, y: 74, z: 0 }, '#059669', 'arrow-i', 'I ∥ B', rx, ry, rz, { bias: 25 }));
    items.push(makeVectorItem({ x: 12, y: 12, z: 0 }, { x: 12, y: 74, z: 0 }, '#7c3aed', 'arrow-b', '受力=0', rx, ry, rz, { bias: 25 }));
  } else {
    // Purple B arrow along 4 fingers (+y)
    items.push(makeVectorItem({ x: 0, y: 24, z: 0 }, { x: 0, y: 92, z: 0 }, '#7c3aed', 'arrow-b', '四指 B', rx, ry, rz, { strokeW: 3.6, bias: 6 }));
    // Green I arrow along thumb (+z)
    items.push(makeVectorItem({ x: 0, y: -2, z: 22 }, { x: 0, y: -2, z: 80 }, '#059669', 'arrow-i', '拇指 I', rx, ry, rz, { strokeW: 3.6, bias: 6 }));
    // Bold Orange F arrow shooting straight out of the OPEN PALM (-x)!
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

  const angleCaption = autoAlign
    ? (active ? '3D 右手開掌（可拖 ↻3D 旋轉）' : '3D 右手開掌（未通電）')
    : `X:${wrapDeg(rx)}° Y:${wrapDeg(ry)}° Z:${wrapDeg(rz)}°`;

  const estCapW = Math.max(122, angleCaption.length * 8.2 + 18);
  const captionSvg = `
    <g pointer-events="none">
      <rect x="${(-estCapW / 2).toFixed(1)}" y="78" width="${estCapW.toFixed(1)}" height="21" rx="7" fill="rgba(255,255,255,0.94)" stroke="${autoAlign ? '#9a3412' : '#4f46e5'}" stroke-width="1.2" />
      <text x="0" y="92" text-anchor="middle" font-size="10.4" font-weight="800" fill="${autoAlign ? '#9a3412' : '#4338ca'}">${angleCaption}</text>
    </g>
  `;

  const svg = `
    <g class="right-hand-aid right-hand-3d" data-hand-mode="open-palm-3d" data-rx="${wrapDeg(rx)}" data-ry="${wrapDeg(ry)}" data-rz="${wrapDeg(rz)}" data-auto-align="${autoAlign}" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        ${handMeshSvg}
      </g>
      ${orbitKnobSvg}
      ${captionSvg}
    </g>
  `;

  return { svg, orbitKnobPos };
}
