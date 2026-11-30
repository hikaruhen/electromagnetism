/**
 * 2-1C Magnet Cutting Physics Engine (Bar, Disc, Horseshoe — Arbitrary Angle & Multi-Cut).
 *
 * Physical principle:
 *   A magnet is composed of aligned microscopic magnetic domains (magnetization vector field M).
 *   Cutting a magnet of ANY shape at ANY angle NEVER creates an isolated monopole:
 *   each resulting connected fragment inherits the local internal magnetization field M,
 *   so the end where M exits becomes a North (N) pole and the end where M enters becomes a South (S) pole.
 *
 * Representation:
 *   - Every magnet starts as a connected set of convex 2D polygon cells along its spine.
 *   - Each cell stores: { poly: [{x, y}, ...], mx, my, s0, s1 }
 *     where (mx, my) is unit local magnetization and s in [0, 1] is the continuous magnetization
 *     potential coordinate along the magnet (s=0 at S-end, s=1 at N-end).
 *   - Cutting by ANY infinite line (px, py, angleRad) clips every convex cell via exact
 *     Sutherland-Hodgman half-plane clipping, groups surviving cells on each side by geometric
 *     adjacency (BFS connected components), and splits each resulting piece cleanly at its own
 *     midpoint potential sMid into its BLUE (S) and RED (N) halves!
 */

const EPS = 1e-5;

function polyAreaAndCentroid(poly) {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const cr = a.x * b.y - b.x * a.y;
    area2 += cr;
    cx += (a.x + b.x) * cr;
    cy += (a.y + b.y) * cr;
  }
  const area = Math.abs(area2) * 0.5;
  if (area < 1e-7) return { area: 0, cx: poly[0]?.x || 0, cy: poly[0]?.y || 0 };
  return { area, cx: cx / (3 * area2), cy: cy / (3 * area2) };
}

/**
 * Clip a convex polygon against half-plane: dot(P - linePt, normal) >= 0.
 * Interpolates scalar attribute `s` (magnetization potential) smoothly along clipped vertices!
 */
export function clipConvexPolygon(poly, linePt, normal) {
  if (!poly || poly.length < 3) return [];
  const evalDist = (p) => (p.x - linePt.x) * normal.x + (p.y - linePt.y) * normal.y;
  const out = [];
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const cur = poly[i];
    const prev = poly[(i + n - 1) % n];
    const dCur = evalDist(cur);
    const dPrev = evalDist(prev);
    const curIn = dCur >= -EPS;
    const prevIn = dPrev >= -EPS;

    if (curIn !== prevIn) {
      const denom = dPrev - dCur;
      const t = Math.abs(denom) > 1e-12 ? Math.max(0, Math.min(1, dPrev / denom)) : 0.5;
      out.push({
        x: prev.x + (cur.x - prev.x) * t,
        y: prev.y + (cur.y - prev.y) * t,
        s: prev.s + (cur.s - prev.s) * t,
      });
    }
    if (curIn) {
      out.push({ x: cur.x, y: cur.y, s: cur.s });
    }
  }

  // Deduplicate near-coincident vertices
  const clean = [];
  for (const pt of out) {
    const last = clean[clean.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 1e-4) {
      clean.push(pt);
    }
  }
  if (clean.length >= 2 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) <= 1e-4) {
    clean.pop();
  }
  return clean.length >= 3 && polyAreaAndCentroid(clean).area > 0.015 ? clean : [];
}

/**
 * Split a convex cell by scalar attribute `s = sMid` into S-side (s <= sMid) and N-side (s >= sMid).
 */
function clipCellByScalarS(poly, sMid, keepGreater) {
  if (!poly || poly.length < 3) return [];
  const evalD = (p) => (keepGreater ? p.s - sMid : sMid - p.s);
  const out = [];
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const cur = poly[i];
    const prev = poly[(i + n - 1) % n];
    const dCur = evalD(cur);
    const dPrev = evalD(prev);
    const curIn = dCur >= -1e-6;
    const prevIn = dPrev >= -1e-6;

    if (curIn !== prevIn) {
      const denom = dPrev - dCur;
      const t = Math.abs(denom) > 1e-12 ? Math.max(0, Math.min(1, dPrev / denom)) : 0.5;
      out.push({
        x: prev.x + (cur.x - prev.x) * t,
        y: prev.y + (cur.y - prev.y) * t,
        s: prev.s + (cur.s - prev.s) * t,
      });
    }
    if (curIn) out.push({ x: cur.x, y: cur.y, s: cur.s });
  }
  return out.length >= 3 && polyAreaAndCentroid(out).area > 0.004 ? out : [];
}

/**
 * Check if two convex polygons touch/share a boundary (within tolerance) for connected-component grouping.
 */
function polygonsTouch(pA, pB, tol = 0.08) {
  // Fast bbox reject
  let minAx = Infinity, maxAx = -Infinity, minAy = Infinity, maxAy = -Infinity;
  for (const p of pA) {
    if (p.x < minAx) minAx = p.x;
    if (p.x > maxAx) maxAx = p.x;
    if (p.y < minAy) minAy = p.y;
    if (p.y > maxAy) maxAy = p.y;
  }
  let minBx = Infinity, maxBx = -Infinity, minBy = Infinity, maxBy = -Infinity;
  for (const p of pB) {
    if (p.x < minBx) minBx = p.x;
    if (p.x > maxBx) maxBx = p.x;
    if (p.y < minBy) minBy = p.y;
    if (p.y > maxBy) maxBy = p.y;
  }
  if (maxAx + tol < minBx || maxBx + tol < minAx || maxAy + tol < minBy || maxBy + tol < minAy) {
    return false;
  }
  // Check vertex-to-segment distance between pA and pB
  const ptSegDist = (p, a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };
  for (const p of pA) {
    for (let i = 0; i < pB.length; i++) {
      if (ptSegDist(p, pB[i], pB[(i + 1) % pB.length]) <= tol) return true;
    }
  }
  for (const p of pB) {
    for (let i = 0; i < pA.length; i++) {
      if (ptSegDist(p, pA[i], pA[(i + 1) % pA.length]) <= tol) return true;
    }
  }
  return false;
}

function groupConnectedCells(cells) {
  const visited = new Array(cells.length).fill(false);
  const groups = [];
  for (let i = 0; i < cells.length; i++) {
    if (visited[i]) continue;
    const queue = [i];
    visited[i] = true;
    const comp = [];
    while (queue.length) {
      const idx = queue.shift();
      comp.push(cells[idx]);
      for (let j = 0; j < cells.length; j++) {
        if (!visited[j] && polygonsTouch(cells[idx].poly, cells[j].poly)) {
          visited[j] = true;
          queue.push(j);
        }
      }
    }
    groups.push(comp);
  }
  return groups;
}

/**
 * Compute exact N-half polygons, S-half polygons, pole label positions, and internal domain arrows for a piece.
 */
export function analyzeCutPiece(piece) {
  let sMin = Infinity;
  let sMax = -Infinity;
  let totalArea = 0;
  let cxAll = 0;
  let cyAll = 0;

  for (const cell of piece.cells) {
    const info = polyAreaAndCentroid(cell.poly);
    totalArea += info.area;
    cxAll += info.cx * info.area;
    cyAll += info.cy * info.area;
    for (const pt of cell.poly) {
      if (pt.s < sMin) sMin = pt.s;
      if (pt.s > sMax) sMax = pt.s;
    }
  }
  if (totalArea < 1e-6) return null;
  cxAll /= totalArea;
  cyAll /= totalArea;

  const sMid = (sMin + sMax) * 0.5;
  const nPolys = [];
  const sPolys = [];
  let nArea = 0, nCx = 0, nCy = 0;
  let sArea = 0, sCx = 0, sCy = 0;
  const domains = [];

  for (const cell of piece.cells) {
    const nPoly = clipCellByScalarS(cell.poly, sMid, true);
    if (nPoly.length >= 3) {
      const inf = polyAreaAndCentroid(nPoly);
      nPolys.push(nPoly);
      nArea += inf.area;
      nCx += inf.cx * inf.area;
      nCy += inf.cy * inf.area;
    }
    const sPoly = clipCellByScalarS(cell.poly, sMid, false);
    if (sPoly.length >= 3) {
      const inf = polyAreaAndCentroid(sPoly);
      sPolys.push(sPoly);
      sArea += inf.area;
      sCx += inf.cx * inf.area;
      sCy += inf.cy * inf.area;
    }
    const cInf = polyAreaAndCentroid(cell.poly);
    if (cInf.area > 0.08) {
      domains.push({ x: cInf.cx, y: cInf.cy, mx: cell.mx, my: cell.my });
    }
  }

  const nPos = nArea > 1e-6 ? { x: nCx / nArea, y: nCy / nArea } : { x: cxAll + 0.3, y: cyAll };
  const sPos = sArea > 1e-6 ? { x: sCx / sArea, y: sCy / sArea } : { x: cxAll - 0.3, y: cyAll };

  return {
    id: piece.id,
    offsetX: piece.offsetX || 0,
    offsetY: piece.offsetY || 0,
    area: totalArea,
    centroid: { x: cxAll, y: cyAll },
    sMin,
    sMax,
    sMid,
    nPolys,
    sPolys,
    nPos,
    sPos,
    domains,
    hasBothPoles: nPolys.length > 0 && sPolys.length > 0,
  };
}

let pieceSeq = 1;

/**
 * Create an initial intact magnet piece for 'bar' | 'disc' | 'horseshoe'.
 * World coordinates centered at (0, 0), approx width ~4.6..5.4 world units.
 */
export function createCutMagnet(shape = 'bar') {
  pieceSeq = 1;
  if (shape === 'disc') {
    // Circular disc magnet (R = 2.0), diametrically magnetized: left S (s=0), right N (s=1)
    const R = 2.05;
    const segs = 32;
    const poly = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = R * Math.cos(a);
      const y = R * Math.sin(a);
      poly.push({ x, y, s: (x + R) / (2 * R) });
    }
    // Split into 4x4 grid-clipped cells? No, single 32-gon is convex, and we also generate sample domain grid points!
    // Actually splitting into 6 vertical convex strips gives crisp distributed domain arrows across the disc!
    const strips = [];
    const nStrips = 6;
    for (let k = 0; k < nStrips; k++) {
      const x0 = -R + (k / nStrips) * 2 * R;
      const x1 = -R + ((k + 1) / nStrips) * 2 * R;
      let cellPoly = clipConvexPolygon(poly, { x: x0, y: 0 }, { x: 1, y: 0 });
      cellPoly = clipConvexPolygon(cellPoly, { x: x1, y: 0 }, { x: -1, y: 0 });
      if (cellPoly.length >= 3) {
        strips.push({ poly: cellPoly, mx: 1, my: 0 });
      }
    }
    return [{ id: `cut-${pieceSeq++}`, offsetX: 0, offsetY: 0, cells: strips }];
  }

  if (shape === 'horseshoe') {
    // Curved horseshoe (U-shaped) magnet opening to the RIGHT:
    // Spine runs continuously from Lower Arm Tip (S, s=0) -> Left Semicircular Yoke (s=0.5) -> Upper Arm Tip (N, s=1)!
    // Internal magnetization M smoothly follows the curved spine (S -> bend -> N)!
    const halfW = 0.42; // arm half-thickness
    const armY = 1.38;  // arm centerline y = +/- 1.38
    const bendCx = -0.75;
    const tipX = 2.25;
    const spine = [];

    // 1. Lower arm: right tip (tipX, -armY) -> bend start (bendCx, -armY) [3 segments]
    for (let i = 0; i <= 3; i++) {
      const t = i / 3;
      spine.push({ x: tipX + (bendCx - tipX) * t, y: -armY, tx: -1, ty: 0 });
    }
    // 2. Semicircular left bend: angle -PI/2 -> -PI -> -3*PI/2 (curving left around bendCx) [8 segments]
    for (let i = 1; i <= 8; i++) {
      const a = -Math.PI / 2 - (i / 8) * Math.PI;
      const x = bendCx + armY * Math.cos(a);
      const y = armY * Math.sin(a);
      // Tangent along decreasing angle `a`: dx/da = -sin(a), dy/da = cos(a) -> negated = (+sin(a), -cos(a))
      const tx = Math.sin(a);
      const ty = -Math.cos(a);
      spine.push({ x, y, tx, ty });
    }
    // 3. Upper arm: bend end (bendCx, +armY) -> right tip (tipX, +armY) [3 segments]
    for (let i = 1; i <= 3; i++) {
      const t = i / 3;
      spine.push({ x: bendCx + (tipX - bendCx) * t, y: armY, tx: 1, ty: 0 });
    }

    // Compute normalized arc-length potential s in [0..1] along the curved spine
    const cumS = [0];
    for (let i = 1; i < spine.length; i++) {
      cumS.push(cumS[i - 1] + Math.hypot(spine[i].x - spine[i - 1].x, spine[i].y - spine[i - 1].y));
    }
    const totalLen = cumS[cumS.length - 1] || 1;
    const sVals = cumS.map((v) => v / totalLen);

    const cells = [];
    for (let i = 0; i < spine.length - 1; i++) {
      const p0 = spine[i];
      const p1 = spine[i + 1];
      const s0 = sVals[i];
      const s1 = sVals[i + 1];
      // Perpendicular normals at p0 and p1
      const n0x = -p0.ty, n0y = p0.tx;
      const n1x = -p1.ty, n1y = p1.tx;
      const quad = [
        { x: p0.x - n0x * halfW, y: p0.y - n0y * halfW, s: s0 },
        { x: p1.x - n1x * halfW, y: p1.y - n1y * halfW, s: s1 },
        { x: p1.x + n1x * halfW, y: p1.y + n1y * halfW, s: s1 },
        { x: p0.x + n0x * halfW, y: p0.y + n0y * halfW, s: s0 },
      ];
      const mx = p0.tx + p1.tx;
      const my = p0.ty + p1.ty;
      const ml = Math.hypot(mx, my) || 1;
      cells.push({ poly: quad, mx: mx / ml, my: my / ml });
    }

    return [{ id: `cut-${pieceSeq++}`, offsetX: 0, offsetY: 0, cells }];
  }

  // Default: Bar magnet (length 5.2, height 1.48), S on left (s=0), N on right (s=1), M = (+1, 0)
  const halfL = 2.6;
  const halfH = 0.76;
  const cells = [];
  const nSegs = 6;
  for (let k = 0; k < nSegs; k++) {
    const x0 = -halfL + (k / nSegs) * 2 * halfL;
    const x1 = -halfL + ((k + 1) / nSegs) * 2 * halfL;
    const s0 = k / nSegs;
    const s1 = (k + 1) / nSegs;
    cells.push({
      poly: [
        { x: x0, y: -halfH, s: s0 },
        { x: x1, y: -halfH, s: s1 },
        { x: x1, y: halfH, s: s1 },
        { x: x0, y: halfH, s: s0 },
      ],
      mx: 1,
      my: 0,
    });
  }
  return [{ id: `cut-${pieceSeq++}`, offsetX: 0, offsetY: 0, cells }];
}

/**
 * Slice all magnet pieces by a straight cut line passing through (lineX, lineY) at angleRad.
 * Automatically separates newly split halves perpendicular to the cut line so new N/S poles are immediately visible!
 * Returns { pieces, didCut, newCount }.
 */
export function applyCutLine(pieces, { lineX = 0, lineY = 0, angleRad = Math.PI / 2, separateGap = 0.42, maxPieces = 8 } = {}) {
  if (!pieces || pieces.length === 0) return { pieces: [], didCut: false, newCount: 0 };

  // Line tangent (cos a, sin a), unit normal (-sin a, cos a)
  const nx = -Math.sin(angleRad);
  const ny = Math.cos(angleRad);
  const nextPieces = [];
  let didCut = false;

  for (const piece of pieces) {
    if (nextPieces.length >= maxPieces) {
      nextPieces.push(piece);
      continue;
    }

    // Transform cut line into piece's local coordinates (accounting for piece offset)
    const localLinePt = { x: lineX - (piece.offsetX || 0), y: lineY - (piece.offsetY || 0) };
    const posCells = [];
    const negCells = [];

    for (const cell of piece.cells) {
      const pPos = clipConvexPolygon(cell.poly, localLinePt, { x: nx, y: ny });
      if (pPos.length >= 3) posCells.push({ poly: pPos, mx: cell.mx, my: cell.my });
      const pNeg = clipConvexPolygon(cell.poly, localLinePt, { x: -nx, y: -ny });
      if (pNeg.length >= 3) negCells.push({ poly: pNeg, mx: cell.mx, my: cell.my });
    }

    // Only actually split if BOTH sides have substantial pieces!
    if (posCells.length > 0 && negCells.length > 0) {
      didCut = true;
      const posGroups = groupConnectedCells(posCells);
      const negGroups = groupConnectedCells(negCells);

      for (const grp of posGroups) {
        nextPieces.push({
          id: `cut-${pieceSeq++}`,
          offsetX: (piece.offsetX || 0) + nx * separateGap,
          offsetY: (piece.offsetY || 0) + ny * separateGap,
          cells: grp,
        });
      }
      for (const grp of negGroups) {
        nextPieces.push({
          id: `cut-${pieceSeq++}`,
          offsetX: (piece.offsetX || 0) - nx * separateGap,
          offsetY: (piece.offsetY || 0) - ny * separateGap,
          cells: grp,
        });
      }
    } else {
      nextPieces.push(piece);
    }
  }

  return { pieces: nextPieces, didCut, newCount: nextPieces.length };
}

let layerSeq = 1;

/**
 * Create initial axial thickness layer for a cylindrical disc magnet (top = N, bottom = S).
 * World vertical thickness spans z in [-0.76, +0.76].
 */
export function createDiscLayers() {
  layerSeq = 1;
  return [{ id: `layer-${layerSeq++}`, z0: -0.76, z1: 0.76, offsetY: 0 }];
}

/**
 * Slice axial disc layers horizontally at world Y = lineY (in Side View).
 * Each resulting thinner disc layer immediately retains N on its top half and S on its bottom half!
 */
export function cutDiscLayersHorizontal(layers, lineY, { separateGap = 0.28, maxLayers = 4 } = {}) {
  if (!layers || !layers.length) return { layers: [], didCut: false };
  const next = [];
  let didCut = false;

  for (const lay of layers) {
    const wy0 = lay.z0 + (lay.offsetY || 0);
    const wy1 = lay.z1 + (lay.offsetY || 0);
    const minThick = 0.22;
    if (next.length < maxLayers && lineY > wy0 + minThick && lineY < wy1 - minThick) {
      didCut = true;
      const localCut = lineY - (lay.offsetY || 0);
      next.push({
        id: `layer-${layerSeq++}`,
        z0: lay.z0,
        z1: localCut,
        offsetY: (lay.offsetY || 0) - separateGap,
      });
      next.push({
        id: `layer-${layerSeq++}`,
        z0: localCut,
        z1: lay.z1,
        offsetY: (lay.offsetY || 0) + separateGap,
      });
    } else {
      next.push(lay);
    }
  }
  return { layers: next, didCut };
}

/**
 * Project 2D planar disc pieces into distinct X-columns for Side View,
 * grouping front/back pieces that share virtually the same X-interval (e.g. after a top-view horizontal cut).
 */
export function getDiscSideColumns(pieces) {
  if (!pieces || !pieces.length) return [];
  const raw = pieces.map((p) => {
    let minX = Infinity;
    let maxX = -Infinity;
    for (const c of p.cells) {
      for (const pt of c.poly) {
        const wx = pt.x + (p.offsetX || 0);
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
      }
    }
    return { pieceId: p.id, minX, maxX, offsetX: p.offsetX || 0 };
  });

  raw.sort((a, b) => a.minX - b.minX);
  const cols = [];
  for (const item of raw) {
    const match = cols.find(
      (col) => Math.abs(col.minX - item.minX) < 0.18 && Math.abs(col.maxX - item.maxX) < 0.18
    );
    if (match) {
      match.pieceIds.push(item.pieceId);
      match.frontBackCount += 1;
    } else {
      cols.push({
        id: `col-${item.pieceId}`,
        pieceIds: [item.pieceId],
        minX: item.minX,
        maxX: item.maxX,
        cx: (item.minX + item.maxX) * 0.5,
        width: item.maxX - item.minX,
        frontBackCount: 1,
      });
    }
  }
  return cols;
}
