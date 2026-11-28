import { clamp, svgToWorld, worldToSvg } from '../core/coords.js';
import { evaluateGenerator, evaluateInduction } from '../physics/inductionAndGenerator.js';
import { INDUCTION_CONSTANTS as IC, STATUS } from '../physics/constants.js';
import {
  render3DExternalHandCrank,
  render3DFieldLines,
  render3DSlipRingsAssembly,
  render3DSplitRingAssembly,
  render3DStatorMagnet,
  render3DWoundCoil,
} from '../ui/coil3d.js';
import {
  renderCurrentFlowPath,
  renderGalvanometer,
  renderSwitch,
  svgDefs,
} from '../ui/svgPrimitives.js';

const ORIGIN = { x: 420, y: 274 };
const SCALE = 44;

// Track live drag velocity timestamps for both 2-4A induction and 2-4B manual generator cranking
let dragLastTime = 0;
let isManualDragging = false;
let genDragLastTime = 0;
let isGenDragging = false;

function drawCoilHelix(cx, cy, lenPx, radPx, turns, frontDirY, active, showElectron) {
  const visTurns = turns <= 10 ? 5 : turns <= 20 ? 8 : 12;
  const startX = cx - lenPx / 2;
  const dx = lenPx / visTurns;
  let back = '';
  let front = '';

  for (let i = 0; i < visTurns; i++) {
    const x0 = startX + i * dx;
    const x1 = x0 + dx;
    const xm = (x0 + x1) / 2;
    back += `<path d="M ${x0.toFixed(1)} ${(cy + radPx).toFixed(1)} C ${(x0 - 4).toFixed(1)} ${(cy - radPx).toFixed(1)}, ${(xm + 4).toFixed(1)} ${(cy - radPx).toFixed(1)}, ${xm.toFixed(1)} ${(cy - radPx).toFixed(1)}" fill="none" stroke="#92400e" stroke-width="4" opacity="0.52" />`;
    front += `<path d="M ${xm.toFixed(1)} ${(cy - radPx).toFixed(1)} C ${(xm + 8).toFixed(1)} ${(cy - radPx).toFixed(1)}, ${(x1 + 4).toFixed(1)} ${(cy + radPx).toFixed(1)}, ${x1.toFixed(1)} ${(cy + radPx).toFixed(1)}" fill="none" stroke="#d97706" stroke-width="5" stroke-linecap="round" />`;

    if (active && i % 2 === 1 && frontDirY !== 0) {
      const ay1 = frontDirY > 0 ? cy + 12 : cy - 12;
      const ay2 = frontDirY > 0 ? cy - 12 : cy + 12;
      const ax = xm + dx * 0.25;
      front += `<line x1="${ax.toFixed(1)}" y1="${ay1}" x2="${ax.toFixed(1)}" y2="${ay2}" stroke="#059669" stroke-width="2.6" marker-end="url(#arrow-i)" />`;
      if (showElectron) {
        front += `<line x1="${(ax + 7).toFixed(1)}" y1="${ay2}" x2="${(ax + 7).toFixed(1)}" y2="${ay1}" stroke="#d97706" stroke-width="2" marker-end="url(#arrow-e)" />`;
      }
    }
  }
  return { back, front };
}

/**
 * Classify the 4 clear physical stages of the automatic full pass-through & return cycle:
 *   靠近 (approaching coil) -> 通過 (passing through coil center) -> 出去 (exiting coil) -> 遠離 (far away turning back)
 */
function getPassThroughStageLabel(dx, vRelX) {
  const absDx = Math.abs(dx);
  const approaching = dx * vRelX < -0.05;
  const receding = dx * vRelX > 0.05;
  if (absDx <= 1.5) return '② 通過線圈（中央 dΦ/dt 過零反號）';
  if (absDx <= 3.7) {
    return approaching ? '① 靠近線圈（磁通量增加）' : receding ? '③ 穿出線圈（磁通量減少，電流反向）' : '通過線圈';
  }
  return '④ 遠離線圈（原路徑折返重複）';
}

function renderInductionSubMode({ state, lab, svgEl, canvasEl, hitLayer, popover, store }) {
  const c2d = canvasEl.getContext('2d');
  c2d.clearRect(0, 0, canvasEl.width, canvasEl.height);

  const cfg = lab.config;
  const prog = lab.progress;
  const showE = state.viewOpts.showElectronFlow;

  const ev = evaluateInduction(
    {
      poleDir: cfg.indPoleDir,
      turns: cfg.indTurns,
      winding: cfg.indWinding,
      circuitClosed: cfg.indCircuitClosed,
    },
    prog
  );

  const coilSp = worldToSvg(prog.coilX, prog.coilY, ORIGIN, SCALE);
  const magSp = worldToSvg(prog.magnetX, prog.magnetY, ORIGIN, SCALE);
  const coilLenPx = 152;
  const coilRadPx = 42;
  const magLenPx = IC.MAGNET_HALF_LENGTH * 2 * SCALE;
  const magH = 38;

  const galvoX = coilSp.x;
  const galvoY = 108;
  const swX = coilSp.x + 112;
  const swY = 108;

  const { back, front } = drawCoilHelix(
    coilSp.x,
    coilSp.y,
    coilLenPx,
    coilRadPx,
    cfg.indTurns,
    ev.frontCurrentDirY,
    ev.hasCurrent,
    showE
  );

  const leadL = coilSp.x - coilLenPx / 2;
  const leadR = coilSp.x + coilLenPx / 2;
  const wireD = `M ${leadL.toFixed(1)} ${(coilSp.y + coilRadPx).toFixed(1)} L ${leadL.toFixed(1)} ${galvoY} L ${(galvoX - 42).toFixed(1)} ${galvoY} M ${(galvoX + 42).toFixed(1)} ${galvoY} L ${(swX - 20).toFixed(1)} ${galvoY} M ${(swX + 20).toFixed(1)} ${galvoY} L ${(leadR + 48).toFixed(1)} ${galvoY} L ${(leadR + 48).toFixed(1)} ${(coilSp.y + coilRadPx).toFixed(1)} L ${leadR.toFixed(1)} ${(coilSp.y + coilRadPx).toFixed(1)}`;

  const coilPoleBadges =
    ev.hasCurrent && ev.inducedLeftPole
      ? `
        <circle cx="${(leadL - 16).toFixed(1)}" cy="${coilSp.y - 52}" r="14" fill="${ev.inducedLeftPole === 'N' ? '#dc2626' : '#2563eb'}" />
        <text x="${(leadL - 16).toFixed(1)}" y="${coilSp.y - 47}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${ev.inducedLeftPole}</text>
        <circle cx="${(leadR + 16).toFixed(1)}" cy="${coilSp.y - 52}" r="14" fill="${ev.inducedRightPole === 'N' ? '#dc2626' : '#2563eb'}" />
        <text x="${(leadR + 16).toFixed(1)}" y="${coilSp.y - 47}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${ev.inducedRightPole}</text>
        <text x="${coilSp.x.toFixed(1)}" y="${coilSp.y - 54}" text-anchor="middle" font-size="11" font-weight="700" fill="#059669">感應磁極（冷次定律）</text>
      `
      : '';

  const nOnLeft = cfg.indPoleDir < 0;
  const leftFill = nOnLeft ? '#dc2626' : '#2563eb';
  const rightFill = nOnLeft ? '#2563eb' : '#dc2626';
  const leftLbl = nOnLeft ? 'N' : 'S';
  const rightLbl = nOnLeft ? 'S' : 'N';

  // 5 textbook-accurate purple magnetic field lines (1 central axial + 2 inner loops + 2 outer loops)
  // Always emerge from N and enter S, and dynamically highlight vivid violet when threading through the coil bore!
  const halfM = magLenPx / 2;
  const coilMinX = coilSp.x - coilLenPx * 0.48;
  const coilMaxX = coilSp.x + coilLenPx * 0.48;
  const coilMinY = coilSp.y - coilRadPx + 5;
  const coilMaxY = coilSp.y + coilRadPx - 5;

  const evalCubic = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  };

  const arrowPoly = (ax, ay, angDeg, col, op) =>
    `<polygon points="5.5,0 -3.5,-3.6 -1.5,0 -3.5,3.6" fill="${col}" opacity="${op}" transform="translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${angDeg.toFixed(1)})" />`;

  // Define the 5 lines in local magnet coords (centered at magSp), N->S oriented:
  // If nOnLeft: N is at -halfM, S is at +halfM -> outer arcs go LEFT (-halfM) -> TOP/BOTTOM -> RIGHT (+halfM)!
  // If !nOnLeft: N is at +halfM, S is at -halfM -> outer arcs go RIGHT (+halfM) -> TOP/BOTTOM -> LEFT (-halfM)!
  const nX = nOnLeft ? -halfM : halfM;
  const sX = nOnLeft ? halfM : -halfM;
  const nDir = nOnLeft ? -1 : 1; // outward direction from N pole

  const loopSpecs = [
    { id: 1, yEnd: -15, ctrlX: 112, ctrlY: -120 }, // Top Outer (enters bore after inner loops)
    { id: 2, yEnd: -7,  ctrlX: 108, ctrlY: -54 },  // Top Inner (tighter near axis -> enters bore right after center line!)
    { id: 4, yEnd: 7,   ctrlX: 108, ctrlY: 54 },   // Bottom Inner
    { id: 5, yEnd: 15,  ctrlX: 112, ctrlY: 120 },  // Bottom Outer
  ];

  let linesThrough = 0;
  let fiveLinesSvg = '';

  // Line 3: Central Axial Field Line (passes straight out of N and straight into S along y = 0!)
  {
    const ext = 112;
    const lStart = magSp.x - halfM - ext;
    const lEnd = magSp.x + halfM + ext;
    const centerInCoil =
      magSp.y >= coilMinY && magSp.y <= coilMaxY && lEnd >= coilMinX && lStart <= coilMaxX;
    if (centerInCoil) linesThrough += 1;
    const col = centerInCoil ? '#7c3aed' : '#8b5cf6';
    const sw = centerInCoil ? '2.4' : '1.7';
    const op = centerInCoil ? '0.94' : '0.52';
    const axDeg = nOnLeft ? 180 : 0; // Outside poles, axial B points LEFT when N is on left, RIGHT when N is on right!
    fiveLinesSvg += `
      <g data-induction-field-line="3" data-through-coil="${centerInCoil}">
        <line x1="${(-halfM - ext).toFixed(1)}" y1="0" x2="${(-halfM).toFixed(1)}" y2="0" stroke="${col}" stroke-width="${sw}" opacity="${op}" />
        <line x1="${halfM.toFixed(1)}" y1="0" x2="${(halfM + ext).toFixed(1)}" y2="0" stroke="${col}" stroke-width="${sw}" opacity="${op}" />
        ${arrowPoly(-halfM - ext * 0.48, 0, axDeg, col, op)}
        ${arrowPoly(halfM + ext * 0.48, 0, axDeg, col, op)}
      </g>
    `;
  }

  // Lines 1, 2, 4, 5: Upper & Lower Inner/Outer Dipole Loops (N -> S)
  for (const sp of loopSpecs) {
    const p0 = { x: nX, y: sp.yEnd };
    const p1 = { x: nX + nDir * sp.ctrlX, y: sp.ctrlY };
    const p2 = { x: sX - nDir * sp.ctrlX, y: sp.ctrlY };
    const p3 = { x: sX, y: sp.yEnd };

    // Sample curve to detect whether this field line actually threads through the coil bore!
    let threadsCoil = false;
    for (let k = 1; k <= 18; k++) {
      const pt = evalCubic(p0, p1, p2, p3, k / 19);
      const wx = magSp.x + pt.x;
      const wy = magSp.y + pt.y;
      if (wx >= coilMinX && wx <= coilMaxX && wy >= coilMinY && wy <= coilMaxY) {
        threadsCoil = true;
        break;
      }
    }
    if (threadsCoil) linesThrough += 1;

    const col = threadsCoil ? '#7c3aed' : '#8b5cf6';
    const sw = threadsCoil ? '2.3' : '1.6';
    const op = threadsCoil ? '0.92' : '0.46';
    const pathD = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;

    // Place 3 crisp N->S arrowheads along each loop (emerging from N, mid-arch apex, entering S)
    let arrows = '';
    for (const t of [0.16, 0.5, 0.84]) {
      const a = evalCubic(p0, p1, p2, p3, Math.max(0, t - 0.02));
      const b = evalCubic(p0, p1, p2, p3, Math.min(1, t + 0.02));
      const mid = evalCubic(p0, p1, p2, p3, t);
      const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      arrows += arrowPoly(mid.x, mid.y, ang, col, op);
    }

    fiveLinesSvg += `
      <g data-induction-field-line="${sp.id}" data-through-coil="${threadsCoil}">
        <path d="${pathD}" fill="none" stroke="${col}" stroke-width="${sw}" opacity="${op}" />
        ${arrows}
      </g>
    `;
  }

  const magFieldPreview = `
    <g class="induction-field-lines" data-lines-through="${linesThrough}" transform="translate(${magSp.x.toFixed(1)}, ${magSp.y.toFixed(1)})" pointer-events="none">
      ${fiveLinesSvg}
    </g>
  `;

  const isPassThrough = cfg.indAutoMotion === 'pass-through' || cfg.indAutoMotion === 'slow' || cfg.indAutoMotion === 'fast';
  const autoLabel =
    cfg.indAutoMotion === 'manual'
      ? '手動拖曳'
      : cfg.indAutoMotion === 'co-move'
        ? '自動：等速同移'
        : '自動：全路徑穿越往返';

  const isPausedAuto = cfg.indAutoMotion !== 'manual' && !store.isSimulationRunning();
  const stageBadgeSvg = isPassThrough
    ? `
      <g transform="translate(18, 66)">
        <rect x="0" y="0" width="234" height="28" rx="8" fill="#f0fdf4" stroke="#86efac" stroke-width="1.3" />
        <text x="117" y="18" text-anchor="middle" font-size="11.5" font-weight="700" fill="#166534">${getPassThroughStageLabel(ev.dx, ev.vRelX)}</text>
      </g>
    `
    : '';

  const autoBtnX = 18;
  const autoBtnY = 16;
  const autoBtnW = isPassThrough ? 214 : 176;
  const autoPillSvg = `
    <g filter="url(#soft-shadow)">
      <rect x="${autoBtnX}" y="${autoBtnY}" width="${autoBtnW}" height="40" rx="10" fill="${isPassThrough ? '#ecfdf5' : '#eff6ff'}" stroke="${isPassThrough ? '#10b981' : '#60a5fa'}" stroke-width="1.6" />
      <text x="${autoBtnX + autoBtnW / 2}" y="${autoBtnY + 25}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${isPassThrough ? '#047857' : '#1d4ed8'}">
        ${isPassThrough ? '自動穿越：開（可單步／慢速）' : '▶ 開啟自動穿越往返'}
      </text>
    </g>
  `;

  svgEl.innerHTML = `
    ${svgDefs()}
    ${autoPillSvg}
    ${stageBadgeSvg}

    <!-- Full pass-through track guideline -->
    <line x1="56" y1="${ORIGIN.y}" x2="824" y2="${ORIGIN.y}" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="6 5" />

    <!-- Coil circuit leads & galvanometer -->
    <path d="${wireD}" fill="none" stroke="#b45309" stroke-width="3.6" stroke-linejoin="round" />
    ${renderCurrentFlowPath(wireD, ev.hasCurrent, prog.flowPhase, {
      showElectron: showE,
      reverse: ev.galvoCurrentMa > 0,
      speedScale: clamp(Math.abs(ev.galvoCurrentMa) / 14, 0.8, 3.0),
    })}
    ${renderGalvanometer(galvoX, galvoY, 40, ev.galvoAngleDeg, ev.galvoCurrentMa, {
      paused: isPausedAuto,
      openCircuit: !cfg.indCircuitClosed,
    })}
    ${renderSwitch(swX, swY, cfg.indCircuitClosed, cfg.indCircuitClosed ? '通路' : '斷路')}

    <!-- Back coil turns -->
    <rect x="${(coilSp.x - coilLenPx / 2).toFixed(1)}" y="${(coilSp.y - coilRadPx + 5).toFixed(1)}" width="${coilLenPx}" height="${(coilRadPx - 5) * 2}" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.4" opacity="0.7" />
    ${back}

    <!-- Bar Magnet (passes cleanly INSIDE coil between back and front loops!) -->
    ${magFieldPreview}
    <g transform="translate(${magSp.x.toFixed(1)}, ${magSp.y.toFixed(1)})" filter="url(#soft-shadow)">
      <rect x="${(-magLenPx / 2).toFixed(1)}" y="${-magH / 2}" width="${(magLenPx / 2).toFixed(1)}" height="${magH}" rx="5" fill="${leftFill}" stroke="#0f172a" stroke-width="1.6" />
      <rect x="0" y="${-magH / 2}" width="${(magLenPx / 2).toFixed(1)}" height="${magH}" rx="5" fill="${rightFill}" stroke="#0f172a" stroke-width="1.6" />
      <text x="${(-magLenPx / 4).toFixed(1)}" y="6" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${leftLbl}</text>
      <text x="${(magLenPx / 4).toFixed(1)}" y="6" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${rightLbl}</text>
      <text x="0" y="34" text-anchor="middle" font-size="11.5" font-weight="700" fill="#334155">磁棒（拖曳／點翻轉）</text>
    </g>

    <!-- Front coil turns & induced pole badges -->
    ${front}
    ${coilPoleBadges}
    <text x="${coilSp.x.toFixed(1)}" y="${coilSp.y + coilRadPx + 22}" text-anchor="middle" font-size="12" font-weight="700" fill="#92400e">
      線圈（N = ${cfg.indTurns} 匝，可拖曳）
    </text>

    <!-- Readout Card -->
    <g transform="translate(664, 18)">
      <rect x="0" y="0" width="198" height="164" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="23" font-size="13" font-weight="700" fill="#0f172a">電磁感應即時數據</text>
      <text x="12" y="45" font-size="11.5" fill="#475569">模式：${autoLabel}</text>
      <text x="12" y="66" font-size="12" fill="#334155">相對速率 |v|：${ev.relSpeed.toFixed(1)}</text>
      <text x="12" y="87" font-size="12" font-weight="700" fill="#7c3aed">穿過磁力線：${linesThrough} / 5 條</text>
      <text x="12" y="108" font-size="12" fill="#7c3aed">磁通量 Φ：${ev.flux.toFixed(1)}</text>
      <text x="12" y="129" font-size="12" fill="#059669">感應電流：${ev.galvoCurrentMa >= 0 ? '+' : ''}${ev.galvoCurrentMa.toFixed(1)} mA</text>
      <text x="12" y="150" font-size="11" fill="#64748b">開啟自動穿越可搭播放／慢速／單步</text>
    </g>

    <text x="16" y="446" font-size="11.5" fill="#64748b">拖曳磁棒或線圈感應電流；左上可一鍵開啟「自動穿越往返（靠近→通過→出去→遠離→原路返回）」搭配慢速／單步觀察</text>
  `;

  const enablePassThrough = (s) => {
    s.labs['2-4'].config.indAutoMotion = 'pass-through';
    // Center coil slightly so magnet has symmetric clearance on BOTH left and right sides!
    s.labs['2-4'].progress.coilX = -0.25;
    s.labs['2-4'].progress.coilVx = 0;
    s.labs['2-4'].progress.magnetY = 0;
    s.labs['2-4'].progress.magnetVy = 0;
    s.labs['2-4'].progress.autoPhase = 0;
    s.labs['2-4'].progress.magnetX = -0.25 + 5.2;
    s.labs['2-4'].progress.magnetVx = 0;
  };

  hitLayer.setTargets([
    {
      id: 'i24-auto-toggle',
      label: '切換自動穿越往返模式（靠近→通過→出去→遠離→原路徑返回重複，可搭配播放／慢速／單步）',
      svgRect: { x: autoBtnX, y: autoBtnY - 2, width: autoBtnW, height: 44 },
      zIndex: 7,
      onTap: () => {
        store.update((s) => {
          const cur = s.labs['2-4'].config.indAutoMotion;
          if (cur === 'manual' || cur === 'co-move') {
            enablePassThrough(s);
          } else {
            s.labs['2-4'].config.indAutoMotion = 'manual';
            s.playIntent.playing = false;
            s.labs['2-4'].progress.magnetVx = 0;
          }
        });
      },
    },
    {
      id: 'i24-switch',
      label: `線圈開關（點擊切換${cfg.indCircuitClosed ? '斷路' : '通路'}）`,
      svgRect: { x: swX - 36, y: swY - 24, width: 72, height: 48 },
      zIndex: 6,
      onTap: () => store.update((s) => { s.labs['2-4'].config.indCircuitClosed = !s.labs['2-4'].config.indCircuitClosed; }),
    },
    {
      id: 'i24-magnet',
      label: '條形磁棒（拖曳移動產生感應電流，點擊翻轉 N／S 或切換自動穿越往返）',
      svgRect: { x: magSp.x - magLenPx / 2, y: magSp.y - 26, width: magLenPx, height: 52 },
      zIndex: 5,
      draggable: true,
      onDragStart: () => {
        isManualDragging = true;
        dragLastTime = performance.now();
        return { magnetX: prog.magnetX, magnetY: prog.magnetY };
      },
      onDragMove: (svgPt, startSvg, snap) => {
        const now = performance.now();
        const dt = Math.max(0.012, (now - dragLastTime) / 1000);
        dragLastTime = now;
        const wNow = svgToWorld(svgPt.x, svgPt.y, ORIGIN, SCALE);
        const wStart = svgToWorld(startSvg.x, startSvg.y, ORIGIN, SCALE);
        const targetX = clamp(snap.magnetX + (wNow.x - wStart.x), -7.6, 8.2);
        const targetY = clamp(snap.magnetY + (wNow.y - wStart.y), -2.2, 2.5);

        store.update((s) => {
          const p = s.labs['2-4'].progress;
          s.labs['2-4'].config.indAutoMotion = 'manual';
          const vx = clamp((targetX - p.magnetX) / dt, -14, 14);
          const vy = clamp((targetY - p.magnetY) / dt, -14, 14);
          p.magnetVx = p.magnetVx * 0.4 + vx * 0.6;
          p.magnetVy = p.magnetVy * 0.4 + vy * 0.6;
          p.magnetX = targetX;
          p.magnetY = targetY;
          p.coilVx = 0;
          p.coilVy = 0;
        });
      },
      onDragEnd: () => {
        isManualDragging = false;
      },
      onDragCancel: (snap) => {
        isManualDragging = false;
        if (!snap) return;
        store.update((s) => {
          s.labs['2-4'].progress.magnetX = snap.magnetX;
          s.labs['2-4'].progress.magnetY = snap.magnetY;
          s.labs['2-4'].progress.magnetVx = 0;
          s.labs['2-4'].progress.magnetVy = 0;
        });
      },
      onKeyNudge: (dx, dy) => {
        store.update((s) => {
          const p = s.labs['2-4'].progress;
          s.labs['2-4'].config.indAutoMotion = 'manual';
          p.magnetX = clamp(p.magnetX + dx * 1.1, -7.6, 8.2);
          p.magnetY = clamp(p.magnetY + dy * 1.1, -2.2, 2.5);
          p.magnetVx = dx * 9;
          p.magnetVy = dy * 9;
        });
      },
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-4'].config;
          return {
            id: 'pop-i24-mag',
            title: '磁棒與自動演示模式',
            rebuild: buildSpec,
            groups: [
              {
                label: '磁棒極性',
                options: [
                  {
                    text: 'N 左・S 右',
                    active: c.indPoleDir < 0,
                    onClick: () => store.update((s) => { s.labs['2-4'].config.indPoleDir = -1; }),
                  },
                  {
                    text: 'S 左・N 右',
                    active: c.indPoleDir > 0,
                    onClick: () => store.update((s) => { s.labs['2-4'].config.indPoleDir = 1; }),
                  },
                ],
              },
              {
                label: '運動方式（自動模式可搭播放／慢速／單步）',
                options: [
                  {
                    text: '手動拖曳',
                    active: c.indAutoMotion === 'manual',
                    onClick: () => store.update((s) => { s.labs['2-4'].config.indAutoMotion = 'manual'; s.playIntent.playing = false; }),
                  },
                  {
                    text: '自動穿越往返（靠近→通過→出去→遠離）',
                    active: c.indAutoMotion === 'pass-through' || c.indAutoMotion === 'slow' || c.indAutoMotion === 'fast',
                    onClick: () => store.update((s) => enablePassThrough(s)),
                  },
                  {
                    text: '兩者等速同移（無感應）',
                    active: c.indAutoMotion === 'co-move',
                    onClick: () => store.update((s) => { s.labs['2-4'].config.indAutoMotion = 'co-move'; s.labs['2-4'].progress.magnetY = 0; }),
                  },
                ],
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
    {
      id: 'i24-coil',
      label: '線圈（左右拖曳移動線圈，點擊更改總匝數 N）',
      svgRect: { x: coilSp.x - coilLenPx / 2, y: coilSp.y - coilRadPx - 4, width: coilLenPx, height: coilRadPx * 2 + 8 },
      zIndex: 4,
      draggable: true,
      onDragStart: () => {
        isManualDragging = true;
        dragLastTime = performance.now();
        return { coilX: prog.coilX };
      },
      onDragMove: (svgPt, startSvg, snap) => {
        const now = performance.now();
        const dt = Math.max(0.012, (now - dragLastTime) / 1000);
        dragLastTime = now;
        const dxW = (svgPt.x - startSvg.x) / SCALE;
        const targetX = clamp(snap.coilX + dxW, -5.8, 3.6);
        store.update((s) => {
          const p = s.labs['2-4'].progress;
          s.labs['2-4'].config.indAutoMotion = 'manual';
          const vx = clamp((targetX - p.coilX) / dt, -14, 14);
          p.coilVx = p.coilVx * 0.4 + vx * 0.6;
          p.coilX = targetX;
          p.magnetVx = 0;
          p.magnetVy = 0;
        });
      },
      onDragEnd: () => {
        isManualDragging = false;
      },
      onDragCancel: (snap) => {
        isManualDragging = false;
        if (!snap) return;
        store.update((s) => {
          s.labs['2-4'].progress.coilX = snap.coilX;
          s.labs['2-4'].progress.coilVx = 0;
        });
      },
      onKeyNudge: (dx) => {
        store.update((s) => {
          const p = s.labs['2-4'].progress;
          s.labs['2-4'].config.indAutoMotion = 'manual';
          p.coilX = clamp(p.coilX + dx * 1.1, -5.8, 3.6);
          p.coilVx = dx * 9;
        });
      },
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-4'].config;
          return {
            id: 'pop-i24-coil',
            title: '感應線圈設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '線圈總匝數 N（匝數愈多感應電流愈大）',
                options: [10, 20, 40].map((n) => ({
                  text: `${n} 匝`,
                  active: c.indTurns === n,
                  onClick: () => store.update((s) => { s.labs['2-4'].config.indTurns = n; }),
                })),
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
  ]);

  return {
    badge: ev.status === STATUS.STOPPED ? '斷路' : ev.status === STATUS.ZERO ? '電流 = 0' : '感應電流',
    status: ev.status,
    text: ev.reason,
  };
}

function drawGeneratorWaveCanvas(canvas, svgEl, history, ringType) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);

  const ctm = svgEl.getScreenCTM();
  if (!ctm) return;

  const toCanvas = (sx, sy) => {
    const pt = svgEl.createSVGPoint();
    pt.x = sx;
    pt.y = sy;
    const scr = pt.matrixTransform(ctm);
    return { x: scr.x - rect.left, y: scr.y - rect.top };
  };

  const cardTl = toCanvas(548, 224);
  const cardBr = toCanvas(856, 404);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cardTl.x, cardTl.y, cardBr.x - cardTl.x, cardBr.y - cardTl.y);

  const tl = toCanvas(556, 252);
  const br = toCanvas(848, 386);
  const w = br.x - tl.x;
  const h = br.y - tl.y;
  const midY = tl.y + h / 2;

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y + h * 0.12);
  ctx.lineTo(br.x, tl.y + h * 0.12);
  ctx.moveTo(tl.x, tl.y + h * 0.88);
  ctx.lineTo(br.x, tl.y + h * 0.88);
  ctx.stroke();

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(tl.x, midY);
  ctx.lineTo(br.x, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  if (history.length < 2) return;

  ctx.strokeStyle = ringType === 'dc' ? '#2563eb' : '#059669';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const maxSamples = 140;
  for (let i = 0; i < history.length; i++) {
    const x = tl.x + (i / (maxSamples - 1)) * w;
    const norm = clamp(history[i] / IC.GALVO_MAX_MA, -1, 1);
    const y = midY - norm * (h * 0.42);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function renderGeneratorSubMode({ state, lab, svgEl, canvasEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const prog = lab.progress;
  const isRunning = store.isSimulationRunning();
  const showE = state.viewOpts.showElectronFlow;

  const activeOmega = isRunning ? cfg.genOmega : (prog.genManualOmega || 0);
  const ev = evaluateGenerator(
    {
      ringType: cfg.genRingType,
      magnetOrientation: cfg.genMagnet,
      turns: cfg.genTurns,
      omega: activeOmega,
    },
    { thetaRad: prog.genThetaRad }
  );

  drawGeneratorWaveCanvas(canvasEl, svgEl, prog.genWaveHistory, cfg.genRingType);

  // Shifted slightly right & up with steeper zScaleY=0.36 so the long external front hand-crank sits completely OUTSIDE!
  const cx = 304;
  const cy = 142;
  const zScaleY = 0.36;
  const leftIsN = cfg.genMagnet === 'N-S';
  const leftLbl = leftIsN ? 'N' : 'S';
  const rightLbl = leftIsN ? 'S' : 'N';
  const isDC = cfg.genRingType === 'dc';

  const leftMagnetSvg = render3DStatorMagnet('left', leftLbl, cx, cy, { xOffset: 130, halfW: 30, halfH: 54, halfZ: 42, zScaleY });
  const rightMagnetSvg = render3DStatorMagnet('right', rightLbl, cx, cy, { xOffset: 130, halfW: 30, halfH: 54, halfZ: 42, zScaleY });
  const fieldLinesSvg = render3DFieldLines(cx, cy, ev.bSign, { xSpan: 94, ys: [-30, 0, 30], zs: [-20, 20], zScaleY });

  const visTurns = cfg.genTurns <= 10 ? 3 : cfg.genTurns <= 20 ? 4 : 5;
  const coilCurrentSign = Math.abs(ev.coilEmf) > 0.4 ? Math.sign(ev.coilEmf) : 0;
  const coil3d = render3DWoundCoil({
    cx,
    cy,
    angleRad: prog.genThetaRad,
    radius: 56,
    halfDepth: 40,
    visualTurns: visTurns,
    armACurrentIntoPage: coilCurrentSign,
    showForces: false,
    showCrank: false, // Hand crank is now mounted externally out front!
    highlightDragArm: false,
    zScaleY,
  });

  const ringAsm = isDC
    ? render3DSplitRingAssembly({ cx, cy, angleRad: prog.genThetaRad, zRing: 78, ringR: 19, gapDeg: 10, zScaleY })
    : render3DSlipRingsAssembly({ cx, cy, angleRad: prog.genThetaRad, zRing: 68, ringR: 17, zScaleY });

  // External long-arm hand crank extending cleanly out the front shaft (+z = 288) — zero obstruction!
  const crank = render3DExternalHandCrank({
    cx,
    cy,
    angleRad: prog.genThetaRad,
    zStart: isDC ? 82 : 98,
    zHub: 288,
    armLen: 56,
    gripZLen: 42,
    zScaleY,
  });

  const galvoX = 626;
  const galvoY = 108;
  const bulbX = 776;
  const bulbY = 108;
  const bulbGlow = ev.bulbBrightness;
  const bulbFill = bulbGlow > 0.04 ? `rgba(250, 204, 21, ${(0.28 + bulbGlow * 0.72).toFixed(2)})` : '#f1f5f9';

  // Route BOTH brush wires cleanly down the open corridor (x=292 & x=322) completely clear of the front-left hand crank AND the right magnet!
  const rightDropX = Math.max(ringAsm.rightBrush.x + 12, 322);
  const leftDropX = 290;
  const leftJogY = ringAsm.leftBrush.y + 30;
  const wireExtD = `M ${ringAsm.rightBrush.x.toFixed(1)} ${ringAsm.rightBrush.y.toFixed(1)} L ${rightDropX.toFixed(1)} ${ringAsm.rightBrush.y.toFixed(1)} L ${rightDropX.toFixed(1)} 284 L 500 284 L 500 ${galvoY} L ${galvoX - 42} ${galvoY} M ${galvoX + 42} ${galvoY} L ${bulbX - 26} ${bulbY} M ${bulbX + 26} ${bulbY} L 832 ${bulbY} L 832 198 L 516 198 L 516 318 L ${leftDropX} 318 L ${leftDropX} ${leftJogY.toFixed(1)} L ${ringAsm.leftBrush.x.toFixed(1)} ${leftJogY.toFixed(1)} L ${ringAsm.leftBrush.x.toFixed(1)} ${ringAsm.leftBrush.y.toFixed(1)}`;
  const hasOutput = Math.abs(ev.externalCurrentMa) > 0.4;

  const fluxLinesThrough = Math.round(ev.fluxNormalized * 5);
  const ringBadgeX = 398;
  const ringBadgeY = 376;

  svgEl.innerHTML = `
    ${svgDefs()}
    ${leftMagnetSvg}
    ${fieldLinesSvg}
    ${coil3d.svg}
    ${rightMagnetSvg}
    ${ringAsm.svg}

    <text x="${cx}" y="30" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">
      線圈角度 ${ev.angleDeg.toFixed(0)}°｜穿過磁力線：${fluxLinesThrough} / 5 條（${Math.round(ev.fluxNormalized * 100)}%）
    </text>

    <!-- Continuous Copper Circuit connecting Brushes -> Galvanometer -> Light Bulb -->
    <path d="${wireExtD}" fill="none" stroke="#b45309" stroke-width="3.5" stroke-linejoin="round" />
    ${renderCurrentFlowPath(wireExtD, hasOutput, prog.flowPhase, {
      showElectron: showE,
      reverse: ev.externalCurrentMa < 0,
      speedScale: clamp(Math.abs(ev.externalCurrentMa) / 14, 0.8, 3.2),
    })}

    <!-- Long External Hand Crank cleanly OUTSIDE in the front-left foreground -->
    ${crank.svg}

    <!-- Clickable AC / DC Ring Switch Pill -->
    <g filter="url(#soft-shadow)">
      <rect x="${ringBadgeX - 114}" y="${ringBadgeY - 18}" width="228" height="42" rx="11" fill="#ffffff" stroke="${isDC ? '#2563eb' : '#059669'}" stroke-width="1.8" />
      <text x="${ringBadgeX}" y="${ringBadgeY + 1}" text-anchor="middle" font-size="12" font-weight="800" fill="${isDC ? '#1d4ed8' : '#047857'}">
        ${isDC ? '半圓形集電環（直流 DC）' : '雙圓形集電環（交流 AC）'}
      </text>
      <text x="${ringBadgeX}" y="${ringBadgeY + 16}" text-anchor="middle" font-size="10.5" fill="#64748b">點擊切換直流／交流集電環</text>
    </g>

    ${renderGalvanometer(galvoX, galvoY, 40, ev.galvoAngleDeg, ev.externalCurrentMa, { paused: !isRunning && Math.abs(activeOmega) < 0.05 })}

    <g data-gen-bulb="true" data-bulb-brightness="${bulbGlow.toFixed(3)}" filter="url(#soft-shadow)">
      ${bulbGlow > 0.05 ? `<circle cx="${bulbX}" cy="${bulbY}" r="${(30 + bulbGlow * 22).toFixed(1)}" fill="#fde047" opacity="${(bulbGlow * 0.55).toFixed(2)}" />` : ''}
      <circle cx="${bulbX}" cy="${bulbY}" r="25" fill="${bulbFill}" stroke="${bulbGlow > 0.1 ? '#d97706' : '#475569'}" stroke-width="2.2" />
      <path d="M ${bulbX - 8} ${bulbY + 8} L ${bulbX - 4} ${bulbY - 4} L ${bulbX + 4} ${bulbY - 4} L ${bulbX + 8} ${bulbY + 8}" fill="none" stroke="${bulbGlow > 0.08 ? '#b45309' : '#64748b'}" stroke-width="2.3" />
      <rect x="${bulbX - 11}" y="${bulbY + 23}" width="22" height="10" rx="2" fill="#64748b" />
      <text x="${bulbX}" y="${bulbY + 48}" text-anchor="middle" font-size="12" font-weight="700" fill="#334155">
        燈泡 ${bulbGlow > 0.04 ? `(${Math.round(bulbGlow * 100)}%)` : '(熄滅)'}
      </text>
    </g>

    <!-- Oscilloscope Frame -->
    <g>
      <rect x="548" y="224" width="308" height="180" rx="12" fill="none" stroke="#cbd5e1" stroke-width="1.8" />
      <text x="560" y="244" font-size="12.5" font-weight="700" fill="#0f172a">
        即時輸出電流波形（${isDC ? '直流：單向脈動' : '交流：正負交替'}）
      </text>
      <text x="560" y="399" font-size="11" fill="#64748b">
        ${isRunning ? `自動轉速 ω = ${cfg.genOmega.toFixed(1)}` : Math.abs(activeOmega) > 0.05 ? `手搖轉速 ω = ${activeOmega.toFixed(1)}` : '靜止（手搖曲柄或按播放）'} rad/s｜匝數 N = ${cfg.genTurns}
      </text>
    </g>

    <text x="16" y="446" font-size="11.5" fill="#64748b">拖曳左側外伸手搖曲柄即時發電點亮燈泡；點集電環按鈕切換 AC／DC，點線圈調匝數與自動轉速</text>
  `;

  const makeDragHandler = (pivotX, pivotY) => ({
    draggable: true,
    onDragStart: () => {
      isGenDragging = true;
      genDragLastTime = performance.now();
      return { thetaRad: prog.genThetaRad, lastTime: performance.now(), lastTheta: prog.genThetaRad };
    },
    onDragMove: (svgPt, _startSvg, snap) => {
      const now = performance.now();
      const dt = Math.max(0.014, (now - snap.lastTime) / 1000);
      genDragLastTime = now;
      const nextTheta = Math.atan2(-(svgPt.y - pivotY), svgPt.x - pivotX);
      let dTheta = nextTheta - snap.lastTheta;
      if (dTheta > Math.PI) dTheta -= 2 * Math.PI;
      if (dTheta < -Math.PI) dTheta += 2 * Math.PI;
      snap.lastTime = now;
      snap.lastTheta = nextTheta;
      const estOmega = clamp(dTheta / dt, -5.5, 5.5);
      store.update((s) => {
        const g = s.labs['2-4'];
        g.progress.genThetaRad = nextTheta;
        g.progress.genManualOmega = (g.progress.genManualOmega || 0) * 0.35 + estOmega * 0.65;
        g.progress.flowPhase += dt;
        const evDrag = evaluateGenerator(
          {
            ringType: g.config.genRingType,
            magnetOrientation: g.config.genMagnet,
            turns: g.config.genTurns,
            omega: g.progress.genManualOmega,
          },
          { thetaRad: nextTheta }
        );
        g.progress.genWaveHistory.push(evDrag.externalCurrentMa);
        if (g.progress.genWaveHistory.length > 140) g.progress.genWaveHistory.shift();
      });
    },
    onDragEnd: () => {
      isGenDragging = false;
    },
    onDragCancel: (snap) => {
      isGenDragging = false;
      if (!snap) return;
      store.update((s) => {
        s.labs['2-4'].progress.genThetaRad = snap.thetaRad;
        s.labs['2-4'].progress.genManualOmega = 0;
      });
    },
  });

  const openCoilPopover = (el) => {
    const buildSpec = () => {
      const c = store.getState().labs['2-4'].config;
      return {
        id: 'pop-g24-coil',
        title: '發電機轉速與線圈匝數',
        rebuild: buildSpec,
        groups: [
          {
            label: '自動轉速 ω（0 為靜止，負值反向轉動）',
            options: [
              { text: '停止 (0)', active: c.genOmega === 0, onClick: () => store.update((s) => { s.labs['2-4'].config.genOmega = 0; }) },
              { text: '慢速 (+1.2)', active: c.genOmega === 1.2, onClick: () => store.update((s) => { s.labs['2-4'].config.genOmega = 1.2; }) },
              { text: '中速 (+2.2)', active: c.genOmega === 2.2, onClick: () => store.update((s) => { s.labs['2-4'].config.genOmega = 2.2; }) },
              { text: '快速 (+3.8)', active: c.genOmega === 3.8, onClick: () => store.update((s) => { s.labs['2-4'].config.genOmega = 3.8; }) },
              { text: '反向 (-2.2)', active: c.genOmega === -2.2, onClick: () => store.update((s) => { s.labs['2-4'].config.genOmega = -2.2; }) },
            ],
          },
          {
            label: '線圈匝數 N',
            options: [10, 20, 40].map((n) => ({
              text: `${n} 匝`,
              active: c.genTurns === n,
              onClick: () => store.update((s) => { s.labs['2-4'].config.genTurns = n; }),
            })),
          },
        ],
      };
    };
    popover.open(el, buildSpec());
  };

  hitLayer.setTargets([
    {
      id: 'g24-ring',
      label: '集電環（點擊切換半圓形直流 DC 與雙圓形交流 AC）',
      svgRect: { x: ringBadgeX - 114, y: ringBadgeY - 20, width: 228, height: 46 },
      zIndex: 5,
      onTap: () =>
        store.update((s) => {
          s.labs['2-4'].config.genRingType = s.labs['2-4'].config.genRingType === 'ac' ? 'dc' : 'ac';
          s.labs['2-4'].progress.genWaveHistory = [];
        }),
    },
    {
      id: 'g24-magnet',
      label: '場磁鐵（點擊翻轉 N／S 極）',
      svgRect: { x: cx - 190, y: cy - 66, width: 80, height: 132 },
      zIndex: 3,
      onTap: () =>
        store.update((s) => {
          s.labs['2-4'].config.genMagnet = s.labs['2-4'].config.genMagnet === 'N-S' ? 'S-N' : 'N-S';
        }),
    },
    {
      id: 'g24-coil',
      label: '外伸手搖曲柄（拖曳旋轉立即發電點亮燈泡，點擊調轉速與匝數 N）',
      svgRect: { x: crank.gripEnd.x - 28, y: crank.gripEnd.y - 28, width: 56, height: 56 },
      zIndex: 7,
      ...makeDragHandler(crank.hub.x, crank.hub.y),
      onTap: openCoilPopover,
    },
    {
      id: 'g24-coil-body',
      label: '3D 繞線圈（拖曳轉動發電，點擊調轉速與匝數 N）',
      svgRect: { x: cx - 44, y: cy - 44, width: 88, height: 88 },
      zIndex: 5,
      ...makeDragHandler(cx, cy),
      onTap: openCoilPopover,
    },
  ]);

  return {
    badge: ev.status === STATUS.STOPPED ? '靜止' : ev.status === STATUS.ZERO ? '90° 過零' : isDC ? '直流發電' : '交流發電',
    status: ev.status,
    text: ev.reason,
  };
}

export const view24Induction = {
  id: '2-4',
  subModes: [
    { id: 'induction', label: '磁棒與線圈感應' },
    { id: 'generator', label: '直流／交流發電機' },
  ],
  legend(state) {
    const items = [
      { color: '#dc2626', text: 'N 極' },
      { color: '#2563eb', text: 'S 極' },
      { color: '#059669', text: '感應電流 I' },
    ];
    if (state.viewOpts.showElectronFlow && state.labs['2-4'].subMode === 'induction') {
      items.push({ color: '#d97706', text: '電子流 e⁻' });
    }
    return items;
  },
  usesPlayback(state) {
    const lab = state.labs['2-4'];
    if (lab.subMode === 'generator') return true;
    return lab.config.indAutoMotion !== 'manual';
  },
  tickManualDecay(state, dt) {
    const lab = state.labs['2-4'];
    const p = lab.progress;

    if (lab.subMode === 'generator') {
      if (Math.abs(p.genManualOmega || 0) < 1e-4) return false;
      const now = performance.now();
      if (!isGenDragging || now - genDragLastTime > 65) {
        p.genManualOmega *= Math.exp(-8.5 * dt);
        if (Math.abs(p.genManualOmega) < 0.05) {
          p.genManualOmega = 0;
        }
        p.flowPhase += dt;
        return true;
      }
      return false;
    }

    if (lab.config.indAutoMotion !== 'manual') return false;
    const speed = Math.hypot(p.magnetVx, p.magnetVy, p.coilVx, p.coilVy);
    if (speed < 1e-4) return false;

    const now = performance.now();
    if (!isManualDragging || now - dragLastTime > 45) {
      const factor = Math.exp(-16 * dt);
      p.magnetVx *= factor;
      p.magnetVy *= factor;
      p.coilVx *= factor;
      p.coilVy *= factor;
      if (Math.hypot(p.magnetVx, p.magnetVy, p.coilVx, p.coilVy) < 0.04) {
        p.magnetVx = 0;
        p.magnetVy = 0;
        p.coilVx = 0;
        p.coilVy = 0;
      }
      p.flowPhase += dt;
      return true;
    }
    return false;
  },
  step(state, dt) {
    const lab = state.labs['2-4'];
    const cfg = lab.config;
    const p = lab.progress;
    p.flowPhase += dt;

    if (lab.subMode === 'induction') {
      if (cfg.indAutoMotion === 'manual') return;
      if (cfg.indAutoMotion === 'co-move') {
        const freq = 2.0;
        p.autoPhase += dt * freq;
        const offset = 2.0 * Math.sin(p.autoPhase);
        const vel = 2.0 * freq * Math.cos(p.autoPhase);
        p.coilX = -2.2 + offset;
        p.magnetX = 1.4 + offset;
        p.coilVx = vel;
        p.magnetVx = vel;
        p.magnetVy = 0;
      } else {
        // Full symmetric pass-through & return cycle:
        // Far Right -> Approach -> Pass through center -> Exit Left -> Far Left -> Return along same path!
        const freq = cfg.indAutoMotion === 'fast' ? 2.2 : cfg.indAutoMotion === 'slow' ? 0.9 : 1.3;
        p.autoPhase += dt * freq;
        const amp = 5.2;
        p.magnetX = p.coilX + amp * Math.cos(p.autoPhase);
        p.magnetVx = -amp * freq * Math.sin(p.autoPhase);
        p.magnetY = 0;
        p.magnetVy = 0;
        p.coilVx = 0;
        p.coilVy = 0;
      }
      return;
    }

    p.genManualOmega = 0;
    p.genThetaRad += cfg.genOmega * dt;
    const ev = evaluateGenerator(
      {
        ringType: cfg.genRingType,
        magnetOrientation: cfg.genMagnet,
        turns: cfg.genTurns,
        omega: cfg.genOmega,
      },
      { thetaRad: p.genThetaRad }
    );
    p.genWaveHistory.push(ev.externalCurrentMa);
    if (p.genWaveHistory.length > 140) p.genWaveHistory.shift();
  },
  render(ctx) {
    const lab = ctx.state.labs['2-4'];
    if (lab.subMode === 'generator') {
      return renderGeneratorSubMode({ ...ctx, lab });
    }
    return renderInductionSubMode({ ...ctx, lab });
  },
  infoHtml: `
    <h3>電磁感應與發電機</h3>
    <ul>
      <li><strong>法拉第電磁感應與全路徑穿越</strong>：可手動拖曳或開啟「自動穿越往返（靠近→通過→出去→遠離→原路徑返回）」搭配播放、慢速與單步，逐步觀察磁通量增減、中央過零與電流反向。</li>
      <li><strong>立體直流與交流發電機</strong>：轉動外伸手搖曲柄或按播放使 3D 多匝繞線圈旋轉，經雙圓形（AC）或半圓形（DC）集電環與碳刷點亮燈泡。</li>
    </ul>
    <div class="drawer-note">模型界線：磁通量採連續有限長磁棒解析互感模型，檢流計讀值以 ±50 mA 示意刻度顯示；未建構線圈自感與渦流阻尼煞車效應。</div>
  `,
};
