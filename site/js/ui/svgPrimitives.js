/**
 * Shared SVG primitive generators for laboratory instruments:
 *   - Compass (磁針) with N red tip / S dark tail + indeterminate null indicator
 *   - Battery pack (電池座) with +/- polarity labels & cell count
 *   - Knife switch (單刀開關)
 *   - Galvanometer (檢流計 G) with center zero, ± scale, live needle
 *   - Directional arrow / vector helper & ⊙ / ⊗ symbol
 */

export function svgDefs() {
  return `
    <defs>
      <marker id="arrow-b" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
        <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#7c3aed" />
      </marker>
      <marker id="arrow-i" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
        <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#059669" />
      </marker>
      <marker id="arrow-e" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#d97706" />
      </marker>
      <marker id="arrow-f" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
        <path d="M 0.5 1 L 9 5 L 0.5 9 z" fill="#ea580c" />
      </marker>
      <linearGradient id="metal-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e2e8f0" />
        <stop offset="50%" stop-color="#94a3b8" />
        <stop offset="100%" stop-color="#64748b" />
      </linearGradient>
      <linearGradient id="copper-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fbbf24" />
        <stop offset="55%" stop-color="#d97706" />
        <stop offset="100%" stop-color="#92400e" />
      </linearGradient>
      <filter id="soft-shadow" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.16" />
      </filter>
    </defs>
  `;
}

/**
 * Render a laboratory compass at (cx, cy) with radius r.
 * angleSvgDeg: SVG degrees where 0 = pointing right (+x), -90 = pointing up (North).
 *
 * Always renders a real physical magnetic needle (never '?').
 * - zeroField: draws a subtle dashed violet outer ring indicating |B_net| ≈ 0 (zero torque; needle rests in place).
 * - turningDir: +1 (CCW world / CCW SVG) or -1 (CW) shows a crisp curved turn-direction arc while rotating.
 * - selected: highlights the active compass in multi-compass tabletop mode.
 */
export function renderCompass(
  cx,
  cy,
  r,
  angleSvgDeg,
  { zeroField = false, turningDir = 0, selected = false, label = '', showRose = true } = {}
) {
  const rose = showRose
    ? `
      <text x="${cx}" y="${cy - r + 11}" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b">N</text>
      <text x="${cx}" y="${cy + r - 4}" text-anchor="middle" font-size="8" font-weight="600" fill="#94a3b8">S</text>
      <text x="${cx + r - 6}" y="${cy + 3}" text-anchor="middle" font-size="8" font-weight="600" fill="#94a3b8">E</text>
      <text x="${cx - r + 6}" y="${cy + 3}" text-anchor="middle" font-size="8" font-weight="600" fill="#94a3b8">W</text>
    `
    : '';

  const needleLen = r * 0.7;
  const needleW = Math.max(4, r * 0.21);

  const zeroRing = zeroField
    ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 4).toFixed(1)}" fill="none" stroke="#6366f1" stroke-dasharray="4 3" stroke-width="1.8" opacity="0.85" />`
    : '';

  const selectRing = selected
    ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 5).toFixed(1)}" fill="none" stroke="#2563eb" stroke-width="2.2" opacity="0.8" />`
    : '';

  // Subtle curved turn-direction cue while compass needle is actively swinging under magnetic torque
  let turnCue = '';
  if (turningDir !== 0) {
    const ar = r + 7;
    // In SVG (y-down), world CCW (+1) is decreasing SVG angle (sweep-flag 0); world CW (-1) is sweep-flag 1
    const arcD =
      turningDir > 0
        ? `M ${(cx + ar * 0.75).toFixed(1)} ${(cy - ar * 0.66).toFixed(1)} A ${ar} ${ar} 0 0 0 ${(cx - ar * 0.75).toFixed(1)} ${(cy - ar * 0.66).toFixed(1)}`
        : `M ${(cx - ar * 0.75).toFixed(1)} ${(cy - ar * 0.66).toFixed(1)} A ${ar} ${ar} 0 0 1 ${(cx + ar * 0.75).toFixed(1)} ${(cy - ar * 0.66).toFixed(1)}`;
    turnCue = `<path d="${arcD}" fill="none" stroke="#ea580c" stroke-width="2.2" stroke-linecap="round" marker-end="url(#arrow-f)" opacity="0.9" />`;
  }

  const needle = `
    <g class="compass-needle" data-angle-deg="${angleSvgDeg.toFixed(1)}" transform="translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${angleSvgDeg.toFixed(1)})">
      <polygon points="0,${-needleW} ${needleLen.toFixed(1)},0 0,${needleW}" fill="#dc2626" />
      <polygon points="0,${-needleW} ${(-needleLen).toFixed(1)},0 0,${needleW}" fill="#334155" />
      <circle cx="0" cy="0" r="3" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2" />
    </g>
  `;

  const tag = label
    ? `<text x="${cx.toFixed(1)}" y="${(cy + r + 14).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">${label}</text>`
    : '';

  return `
    <g class="svg-compass" filter="url(#soft-shadow)">
      ${selectRing}
      ${zeroRing}
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="#ffffff" stroke="${selected ? '#1d4ed8' : '#475569'}" stroke-width="2.2" />
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r - 3}" fill="none" stroke="#e2e8f0" stroke-width="1" />
      ${rose}
      ${needle}
      ${turnCue}
      ${tag}
    </g>
  `;
}

/**
 * Render battery pack centered at (cx, cy).
 * polarity: +1 means positive terminal is on the RIGHT (or TOP if vertical); -1 reverses it.
 */
export function renderBattery(cx, cy, cells, polarity = 1, { vertical = false, label = '' } = {}) {
  const rot = vertical ? -90 : 0;
  const count = Math.max(0, Math.min(3, cells));
  const boxW = 92;
  const boxH = 38;

  let inner = '';
  if (count === 0) {
    inner = `
      <rect x="${-boxW / 2}" y="${-boxH / 2}" width="${boxW}" height="${boxH}" rx="7" fill="#f1f5f9" stroke="#94a3b8" stroke-dasharray="4 3" stroke-width="1.8" />
      <text x="0" y="5" text-anchor="middle" font-size="12" font-weight="700" fill="#64748b">0 顆電池</text>
    `;
  } else {
    const cellW = 24;
    const gap = 3;
    const totalW = count * cellW + (count - 1) * gap;
    const startX = -totalW / 2;
    let cellsSvg = '';
    for (let i = 0; i < count; i++) {
      const x = startX + i * (cellW + gap);
      const isPosRight = polarity >= 0;
      const capX = isPosRight ? x + cellW - 2 : x - 3;
      const bandX = isPosRight ? x + cellW - 7 : x;
      cellsSvg += `
        <rect x="${x}" y="-12" width="${cellW}" height="24" rx="3" fill="#334155" stroke="#0f172a" stroke-width="1.2" />
        <rect x="${bandX}" y="-12" width="7" height="24" rx="1.5" fill="#f59e0b" />
        <rect x="${capX}" y="-5" width="4" height="10" rx="1" fill="#e2e8f0" stroke="#475569" stroke-width="0.8" />
      `;
    }
    const leftSign = polarity >= 0 ? '－' : '＋';
    const rightSign = polarity >= 0 ? '＋' : '－';
    const leftCol = polarity >= 0 ? '#2563eb' : '#dc2626';
    const rightCol = polarity >= 0 ? '#dc2626' : '#2563eb';
    inner = `
      <rect x="${-boxW / 2}" y="${-boxH / 2}" width="${boxW}" height="${boxH}" rx="8" fill="#ffffff" stroke="#475569" stroke-width="1.8" />
      ${cellsSvg}
      <text x="${-boxW / 2 - 12}" y="5" text-anchor="middle" font-size="15" font-weight="800" fill="${leftCol}">${leftSign}</text>
      <text x="${boxW / 2 + 12}" y="5" text-anchor="middle" font-size="15" font-weight="800" fill="${rightCol}">${rightSign}</text>
    `;
  }

  const caption = label
    ? `<text x="${cx}" y="${cy + (vertical ? 64 : 33)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475569">${label}</text>`
    : '';

  return `
    <g filter="url(#soft-shadow)">
      <g transform="translate(${cx}, ${cy}) rotate(${rot})">
        ${inner}
      </g>
      ${caption}
    </g>
  `;
}

/**
 * Render knife switch centered at (cx, cy).
 */
export function renderSwitch(cx, cy, closed, label = '') {
  const bladeEnd = closed ? { x: cx + 22, y: cy } : { x: cx + 19, y: cy - 20 };
  const stateColor = closed ? '#059669' : '#dc2626';
  const stateText = closed ? '通路' : '斷路';
  return `
    <g filter="url(#soft-shadow)">
      <rect x="${cx - 32}" y="${cy - 18}" width="64" height="36" rx="8" fill="#ffffff" stroke="${stateColor}" stroke-width="1.8" />
      <circle cx="${cx - 20}" cy="${cy}" r="4.5" fill="#334155" />
      <circle cx="${cx + 20}" cy="${cy}" r="4.5" fill="#334155" />
      <line x1="${cx - 20}" y1="${cy}" x2="${bladeEnd.x}" y2="${bladeEnd.y}" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round" />
      <circle cx="${bladeEnd.x}" cy="${bladeEnd.y}" r="3.5" fill="${stateColor}" />
      <text x="${cx}" y="${cy + 32}" text-anchor="middle" font-size="12" font-weight="700" fill="${stateColor}">${label || stateText}</text>
    </g>
  `;
}

/**
 * Render center-zero Galvanometer (G) at (cx, cy) with radius r.
 * angleDeg: -52 (left) .. 0 (center) .. +52 (right).
 */
export function renderGalvanometer(cx, cy, r, angleDeg, currentMa, { paused = false, openCircuit = false } = {}) {
  const ticks = [-48, -32, -16, 0, 16, 32, 48]
    .map((deg) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      const x1 = cx + (r - 12) * Math.cos(rad);
      const y1 = cy + (r - 12) * Math.sin(rad);
      const x2 = cx + (r - 5) * Math.cos(rad);
      const y2 = cy + (r - 5) * Math.sin(rad);
      const w = deg === 0 ? 2 : 1.2;
      const col = deg === 0 ? '#0f172a' : '#64748b';
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${w}" />`;
    })
    .join('');

  const readout = openCircuit
    ? '斷路 (0)'
    : `${currentMa >= 0 ? '+' : ''}${currentMa.toFixed(1)} mA`;

  return `
    <g filter="url(#soft-shadow)">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="#334155" stroke-width="2.5" />
      <circle cx="${cx}" cy="${cy}" r="${r - 4}" fill="none" stroke="#e2e8f0" stroke-width="1" />
      ${ticks}
      <text x="${cx}" y="${cy - r + 23}" text-anchor="middle" font-size="10" font-weight="700" fill="#475569">0</text>
      <text x="${cx - r + 15}" y="${cy - 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#64748b">－</text>
      <text x="${cx + r - 15}" y="${cy - 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#64748b">＋</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="14" font-weight="800" fill="#1e293b">G</text>
      <g transform="translate(${cx}, ${cy + 6}) rotate(${angleDeg.toFixed(1)})">
        <line x1="0" y1="6" x2="0" y2="${-(r - 14)}" stroke="#dc2626" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="0" cy="0" r="4.2" fill="#0f172a" />
      </g>
      <rect x="${cx - 46}" y="${cy + r + 5}" width="92" height="22" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
      <text x="${cx}" y="${cy + r + 20}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">${readout}${paused ? ' ⏸' : ''}</text>
    </g>
  `;
}

/**
 * Render ⊙ (out of page) or ⊗ (into page) vector symbol.
 */
export function renderOutInSymbol(cx, cy, r, mode, color = '#059669') {
  if (mode === 'out') {
    return `
      <g>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="${color}" stroke-width="2.4" />
        <circle cx="${cx}" cy="${cy}" r="${Math.max(3, r * 0.3)}" fill="${color}" />
      </g>
    `;
  }
  const d = r * 0.56;
  return `
    <g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="${color}" stroke-width="2.4" />
      <line x1="${cx - d}" y1="${cy - d}" x2="${cx + d}" y2="${cy + d}" stroke="${color}" stroke-width="2.4" stroke-linecap="round" />
      <line x1="${cx - d}" y1="${cy + d}" x2="${cx + d}" y2="${cy - d}" stroke="${color}" stroke-width="2.4" stroke-linecap="round" />
    </g>
  `;
}

/**
 * Parse M/L commands from an SVG path string into straight line segments [{x1,y1,x2,y2,len,ux,uy,angDeg}].
 * Used by renderCurrentFlowPath to place unobtrusive directional chevron arrowheads along wires.
 */
function parseStraightSegments(pathD) {
  const segs = [];
  const tokens = pathD.match(/[MLml]|-?\d*\.?\d+/g);
  if (!tokens) return segs;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let i = 0;
  while (i < tokens.length) {
    const tk = tokens[i];
    if (/^[MLml]$/.test(tk)) {
      cmd = tk;
      i += 1;
      continue;
    }
    const nx = Number(tokens[i]);
    const ny = Number(tokens[i + 1]);
    if (Number.isNaN(nx) || Number.isNaN(ny)) break;
    i += 2;
    const tx = cmd === 'm' || cmd === 'l' ? cx + nx : nx;
    const ty = cmd === 'm' || cmd === 'l' ? cy + ny : ny;
    if (cmd === 'L' || cmd === 'l') {
      const dx = tx - cx;
      const dy = ty - cy;
      const len = Math.hypot(dx, dy);
      if (len >= 42) {
        segs.push({
          x1: cx,
          y1: cy,
          x2: tx,
          y2: ty,
          len,
          ux: dx / len,
          uy: dy / len,
          angDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
        });
      }
    }
    cx = tx;
    cy = ty;
    if (cmd === 'M') cmd = 'L';
    if (cmd === 'm') cmd = 'l';
  }
  return segs;
}

/**
 * Render animated/static current flow indicator dashes AND crisp, unobtrusive directional arrowheads
 * along an SVG circuit path.
 *
 * - Never blocks components or corners: skips segments < 42px and keeps 22px end-margin on every segment.
 * - Arrowheads always point in the true physical current direction even while paused!
 * - When active === false, renders nothing (no fake motion!).
 */
export function renderCurrentFlowPath(
  pathD,
  active,
  phase,
  { showElectron = false, reverse = false, speedScale = 1, showArrows = true } = {}
) {
  if (!active) return '';
  const dir = reverse ? 1 : -1;
  const speed = 28 * Math.max(0.6, speedScale);
  const offset = (phase * dir * speed) % 28;
  const sw = Math.min(4.2, 2.4 + (speedScale - 1) * 0.65);

  let out = `
    <path d="${pathD}" fill="none" stroke="#059669" stroke-width="${sw.toFixed(1)}" stroke-dasharray="9 19" stroke-dashoffset="${offset.toFixed(1)}" stroke-linecap="round" opacity="0.82" />
  `;

  if (showArrows) {
    const segs = parseStraightSegments(pathD);
    const stepPx = 92;
    const marginPx = 22;
    const travel = ((phase * speed) % stepPx + stepPx) % stepPx;
    let arrowsSvg = '';

    for (const s of segs) {
      const usable = s.len - marginPx * 2;
      if (usable < 12) continue;

      // Conventional current arrows (sleek small emerald arrowheads with thin white halo for crisp readability without clutter)
      const iAng = reverse ? s.angDeg + 180 : s.angDeg;
      const count = Math.max(1, Math.min(4, Math.floor(usable / stepPx) + 1));
      const spacing = usable / count;
      const shift = reverse ? ((spacing - (travel % spacing)) % spacing) : (travel % spacing);

      for (let k = 0; k < count; k++) {
        const d = marginPx + ((k + 0.5) * spacing + shift) % usable;
        const ax = s.x1 + s.ux * d;
        const ay = s.y1 + s.uy * d;
        arrowsSvg += `<polygon data-current-arrow="I" points="5.2,0 -3.4,-3.6 -1.6,0 -3.4,3.6" fill="#059669" stroke="#ffffff" stroke-width="0.9" stroke-linejoin="round" opacity="0.95" transform="translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${iAng.toFixed(1)})" />`;
      }

      // Optional electron flow arrows (opposite direction, offset by half spacing so they never overlap I arrows!)
      if (showElectron) {
        const eAng = reverse ? s.angDeg : s.angDeg + 180;
        const eShift = reverse ? (travel % spacing) : ((spacing - (travel % spacing)) % spacing);
        for (let k = 0; k < count; k++) {
          const d = marginPx + ((k + 0.15) * spacing + eShift) % usable;
          const ax = s.x1 + s.ux * d;
          const ay = s.y1 + s.uy * d;
          arrowsSvg += `<polygon data-current-arrow="e" points="4.5,0 -3.0,-3.0 -1.4,0 -3.0,3.0" fill="#d97706" stroke="#ffffff" stroke-width="0.8" stroke-linejoin="round" opacity="0.92" transform="translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${eAng.toFixed(1)})" />`;
        }
      }
    }

    if (arrowsSvg) {
      out += `<g class="current-flow-arrows" pointer-events="none">${arrowsSvg}</g>`;
    }
  }

  if (showElectron) {
    const eOffset = (-phase * dir * speed) % 24;
    out += `
      <path d="${pathD}" fill="none" stroke="#d97706" stroke-width="2.2" stroke-dasharray="4 20" stroke-dashoffset="${eOffset.toFixed(1)}" stroke-linecap="round" opacity="0.88" />
    `;
  }
  return out;
}
