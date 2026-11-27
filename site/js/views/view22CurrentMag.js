import { clamp, svgToWorld, worldToSvg, worldVecToCompassDeg } from '../core/coords.js';
import { evaluateStraightWire } from '../physics/straightWire.js';
import { evaluateSolenoidScene } from '../physics/solenoid.js';
import { COMPASS_DYNAMICS, stepCompassNeedle } from '../physics/compassDynamics.js';
import { STATUS } from '../physics/constants.js';
import { MAX_HANDS } from '../state/store.js';
import {
  createRightHandHitTarget,
  renderAddCompassPill,
  renderAddHandPill,
  renderFloatingRightHandCross,
  renderFloatingRightHandGrip,
} from '../ui/rightHandAid.js';
import {
  renderBattery,
  renderCompass,
  renderCurrentFlowPath,
  renderOutInSymbol,
  renderSwitch,
  svgDefs,
} from '../ui/svgPrimitives.js';

const ORIGIN = { x: 440, y: 225 };
const SCALE = 44;

// Rectangular tabletop circuit geometry (all 3 test segments: left vertical, top horizontal, bottom horizontal)
const TABLE_GEO = {
  wireCenterX: 350,
  wireCenterY: 225,
  topY: 86,
  botY: 365,
  battX: 610,
  battY: 225,
  swX: 545,
  swY: 365,
};

/**
 * Resolve effective wire orientation and current polarity for a given segment of the tabletop loop.
 * With wirePolarity > 0 (battery '+' at bottom):
 *   - left vertical  (x=350, y=365->86):  S->N (+y) => orientation 'NS', polarity +1
 *   - top horizontal (y=86, x=350->610):  W->E (+x) => orientation 'EW', polarity +1
 *   - bot horizontal (y=365, x=610->350): E->W (-x) => orientation 'EW', polarity -1
 *   - ew middle wire (y=225, x=200->500): W->E (+x) => orientation 'EW', polarity +1
 */
function getSegmentOrientationAndPolarity(cfg, segment) {
  if (cfg.wireOrientation === 'EW') {
    return { wireOrientation: 'EW', batteryPolarity: cfg.wirePolarity };
  }
  if (segment === 'top') {
    return { wireOrientation: 'EW', batteryPolarity: cfg.wirePolarity };
  }
  if (segment === 'bottom') {
    return { wireOrientation: 'EW', batteryPolarity: -cfg.wirePolarity };
  }
  return { wireOrientation: 'NS', batteryPolarity: cfg.wirePolarity };
}

function getTableCompassSvgPos(cfg, comp) {
  if (cfg.wireOrientation === 'EW') {
    return {
      x: TABLE_GEO.wireCenterX + clamp(comp.alongPos, -2.0, 2.0) * 62,
      y: TABLE_GEO.wireCenterY,
    };
  }
  const seg = comp.segment || 'left';
  if (seg === 'top') {
    return {
      x: 480 + clamp(comp.alongPos, -1.45, 1.45) * 68,
      y: TABLE_GEO.topY,
    };
  }
  if (seg === 'bottom') {
    return {
      x: 430 + clamp(comp.alongPos, -1.0, 1.0) * 62,
      y: TABLE_GEO.botY,
    };
  }
  return {
    x: TABLE_GEO.wireCenterX,
    y: TABLE_GEO.wireCenterY - clamp(comp.alongPos, -1.8, 1.8) * 56,
  };
}

/**
 * Map a free 2D SVG drag point onto the nearest straight wire segment (vertical left OR horizontal top/bottom).
 */
function snapSvgPointToTableSegment(cfg, svgPt) {
  if (cfg.wireOrientation === 'EW') {
    return {
      segment: 'ew',
      alongPos: clamp((svgPt.x - TABLE_GEO.wireCenterX) / 62, -2.0, 2.0),
    };
  }
  const distLeft = Math.hypot(svgPt.x - TABLE_GEO.wireCenterX, svgPt.y - clamp(svgPt.y, 118, 332));
  const distTop = Math.hypot(svgPt.x - clamp(svgPt.x, 382, 578), svgPt.y - TABLE_GEO.topY);
  const distBot = Math.hypot(svgPt.x - clamp(svgPt.x, 368, 492), svgPt.y - TABLE_GEO.botY);

  if (distTop <= distLeft && distTop <= distBot) {
    return { segment: 'top', alongPos: clamp((svgPt.x - 480) / 68, -1.45, 1.45) };
  }
  if (distBot < distLeft && distBot < distTop) {
    return { segment: 'bottom', alongPos: clamp((svgPt.x - 430) / 62, -1.0, 1.0) };
  }
  return { segment: 'left', alongPos: clamp((TABLE_GEO.wireCenterY - svgPt.y) / 56, -1.8, 1.8) };
}

/**
 * Determine right-hand grip rotation (0°, 180°, +90°, -90°) based on which wire segment the hand is closest to!
 */
function resolveTableHandGrip(cfg, handPos) {
  if (cfg.wireOrientation === 'EW') {
    return {
      rotDeg: cfg.wirePolarity > 0 ? 90 : -90,
      snapPos: { x: TABLE_GEO.wireCenterX, y: TABLE_GEO.wireCenterY },
      isHoriz: true,
    };
  }
  const distLeft = Math.hypot(handPos.x - TABLE_GEO.wireCenterX, handPos.y - clamp(handPos.y, 105, 345));
  const distTop = Math.hypot(handPos.x - clamp(handPos.x, 360, 595), handPos.y - TABLE_GEO.topY);
  const distBot = Math.hypot(handPos.x - clamp(handPos.x, 360, 505), handPos.y - TABLE_GEO.botY);

  if (distTop < 110 && distTop <= distLeft && distTop <= distBot) {
    return {
      rotDeg: cfg.wirePolarity > 0 ? 90 : -90,
      snapPos: { x: 480, y: TABLE_GEO.topY },
      isHoriz: true,
    };
  }
  if (distBot < 105 && distBot < distLeft && distBot < distTop) {
    return {
      rotDeg: cfg.wirePolarity > 0 ? -90 : 90,
      snapPos: { x: 430, y: TABLE_GEO.botY },
      isHoriz: true,
    };
  }
  return {
    rotDeg: cfg.wirePolarity > 0 ? 0 : 180,
    snapPos: { x: TABLE_GEO.wireCenterX, y: TABLE_GEO.wireCenterY },
    isHoriz: false,
  };
}

function evalTableCompass(cfg, comp) {
  const eff = getSegmentOrientationAndPolarity(cfg, comp.segment || 'left');
  return evaluateStraightWire({
    viewMode: 'tabletop',
    switchClosed: cfg.wireSwitchClosed,
    batteryCells: cfg.wireCells,
    batteryPolarity: eff.batteryPolarity,
    wireOrientation: eff.wireOrientation,
    earthFieldEnabled: cfg.earthFieldEnabled,
    compass: comp,
  });
}

function renderStraightWireView({ state, lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const showE = state.viewOpts.showElectronFlow;
  const showHand = state.viewOpts.showRightHandAid;

  if (cfg.wireView === 'cross-section') {
    return renderCrossSectionWire({ state, lab, cfg, svgEl, hitLayer, popover, store });
  }

  const isEW = cfg.wireOrientation === 'EW';
  const compassList = cfg.wireTableCompasses;
  const selectedComp = compassList.find((c) => c.id === cfg.selectedTableCompassId) || compassList[0];
  const selectedRes = evalTableCompass(cfg, selectedComp);

  const { wireCenterX, wireCenterY, topY, botY, battX, battY, swX, swY } = TABLE_GEO;

  let wirePathD;
  if (!isEW) {
    wirePathD = `M ${battX} ${battY + 46} L ${battX} ${swY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${wireCenterX} ${swY} L ${wireCenterX} ${topY} L ${battX} ${topY} L ${battX} ${battY - 46}`;
  } else {
    wirePathD = `M ${battX} ${battY + 46} L ${battX} ${swY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L 200 ${swY} L 200 ${wireCenterY} L 500 ${wireCenterY} L 500 ${topY} L ${battX} ${topY} L ${battX} ${battY - 46}`;
  }

  const wireBaseStroke = `
    <path d="${wirePathD}" fill="none" stroke="#b45309" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round" />
  `;
  const wireFlowOverlay = renderCurrentFlowPath(wirePathD, selectedRes.circuitActive, lab.progress.flowPhase, {
    showElectron: showE,
    reverse: cfg.wirePolarity < 0,
    speedScale: Math.max(1, cfg.wireCells),
  });

  // Highlight all usable straight test wire segments (both vertical & horizontal!)
  const testSeg = !isEW
    ? `
      <line x1="${wireCenterX}" y1="${topY + 12}" x2="${wireCenterX}" y2="${botY - 12}" stroke="#d97706" stroke-width="7.5" stroke-linecap="round" />
      <line x1="${wireCenterX + 12}" y1="${topY}" x2="${battX - 16}" y2="${topY}" stroke="#d97706" stroke-width="7.5" stroke-linecap="round" />
      <line x1="${wireCenterX + 12}" y1="${botY}" x2="${swX - 28}" y2="${botY}" stroke="#d97706" stroke-width="7.5" stroke-linecap="round" />
    `
    : `<line x1="210" y1="${wireCenterY}" x2="490" y2="${wireCenterY}" stroke="#d97706" stroke-width="7.5" stroke-linecap="round" />`;

  let currentArrow = '';
  if (selectedRes.circuitActive) {
    if (!isEW) {
      // Left vertical segment current arrow
      const ly1 = cfg.wirePolarity > 0 ? 172 : 132;
      const ly2 = cfg.wirePolarity > 0 ? 132 : 172;
      // Top horizontal segment current arrow
      const tx1 = cfg.wirePolarity > 0 ? 454 : 506;
      const tx2 = cfg.wirePolarity > 0 ? 506 : 454;
      // Bottom horizontal segment current arrow
      const bx1 = cfg.wirePolarity > 0 ? 456 : 406;
      const bx2 = cfg.wirePolarity > 0 ? 406 : 456;
      currentArrow = `
        <line x1="${wireCenterX - 26}" y1="${ly1}" x2="${wireCenterX - 26}" y2="${ly2}" stroke="#059669" stroke-width="3" marker-end="url(#arrow-i)" />
        <text x="${wireCenterX - 40}" y="156" font-size="13" font-weight="800" fill="#059669">I</text>
        <line x1="${tx1}" y1="${topY - 20}" x2="${tx2}" y2="${topY - 20}" stroke="#059669" stroke-width="3" marker-end="url(#arrow-i)" />
        <text x="480" y="${topY - 28}" text-anchor="middle" font-size="12.5" font-weight="800" fill="#059669">I</text>
        <line x1="${bx1}" y1="${botY + 22}" x2="${bx2}" y2="${botY + 22}" stroke="#059669" stroke-width="2.8" marker-end="url(#arrow-i)" />
        <text x="431" y="${botY + 38}" text-anchor="middle" font-size="12" font-weight="800" fill="#059669">I</text>
      `;
    } else {
      const x1 = cfg.wirePolarity > 0 ? 250 : 292;
      const x2 = cfg.wirePolarity > 0 ? 292 : 250;
      currentArrow = `<line x1="${x1}" y1="${wireCenterY - 28}" x2="${x2}" y2="${wireCenterY - 28}" stroke="#059669" stroke-width="3" marker-end="url(#arrow-i)" />
        <text x="271" y="${wireCenterY - 36}" text-anchor="middle" font-size="13" font-weight="800" fill="#059669">I</text>`;
    }
  }

  const compEntries = compassList.map((c, idx) => {
    const res = evalTableCompass(cfg, c);
    const pos = getTableCompassSvgPos(cfg, c);
    const angleSvgDeg = -(c.angleRad * 180) / Math.PI;
    const radius = compassList.length <= 2 ? 32 : 25;
    return {
      comp: c,
      idx,
      res,
      sx: pos.x,
      sy: pos.y,
      radius,
      angleSvgDeg,
      isSelected: c.id === selectedComp.id,
      tag: `${idx + 1}(${c.placement === 'above' ? '上' : '下'})`,
    };
  });

  const renderCompEntry = (e) => {
    // Draw a subtle deflection sector wedge from North (0°) to current LIVE needle angle so 1/2/3 battery jumps animate vividly!
    const liveDeg = worldVecToCompassDeg(Math.cos(e.comp.angleRad), Math.sin(e.comp.angleRad));
    let sectorSvg = '';
    if (Math.abs(liveDeg) > 3 && Math.abs(liveDeg) < 175 && cfg.earthFieldEnabled) {
      const rSec = e.radius - 4;
      const startX = e.sx;
      const startY = e.sy - rSec;
      const endRad = -e.comp.angleRad; // SVG angle where -PI/2 is North
      const endX = e.sx + rSec * Math.cos(endRad);
      const endY = e.sy + rSec * Math.sin(endRad);
      const sweep = liveDeg > 0 ? 1 : 0;
      sectorSvg = `<path d="M ${e.sx.toFixed(1)} ${e.sy.toFixed(1)} L ${startX.toFixed(1)} ${startY.toFixed(1)} A ${rSec} ${rSec} 0 0 ${sweep} ${endX.toFixed(1)} ${endY.toFixed(1)} Z" fill="#f97316" opacity="0.22" pointer-events="none" />`;
    }
    const degLabel =
      cfg.earthFieldEnabled && Math.abs(liveDeg) >= 2
        ? `${Math.abs(liveDeg).toFixed(0)}°`
        : '';
    const fullLabel = compassList.length > 1 ? `${e.tag}${degLabel ? ' ' + degLabel : ''}` : degLabel;
    return `
      <g>
        ${renderCompass(e.sx, e.sy, e.radius, e.angleSvgDeg, {
          zeroField: e.res.compassIndeterminate,
          turningDir: e.comp.turningDir || 0,
          selected: e.isSelected && compassList.length > 1,
          label: fullLabel,
          showRose: compassList.length <= 2,
        })}
        ${sectorSvg}
      </g>
    `;
  };

  const belowCompassesSvg = compEntries.filter((e) => e.comp.placement === 'below').map(renderCompEntry).join('');
  const aboveCompassesSvg = compEntries.filter((e) => e.comp.placement === 'above').map(renderCompEntry).join('');

  const insetX = 92;
  const insetWireY = 240;
  const selAbove = selectedComp.placement === 'above';
  const insetCompY = selAbove ? insetWireY - selectedComp.distance * 30 : insetWireY + selectedComp.distance * 30;

  const headingTxt =
    selectedRes.headingDeg === null
      ? '淨場≈0（維持）'
      : Math.abs(selectedRes.headingDeg) < 0.5
        ? '正北 0°'
        : Math.abs(Math.abs(selectedRes.headingDeg) - 180) < 1
          ? '正南 180°'
          : `${selectedRes.headingDeg > 0 ? '偏東(右)' : '偏西(左)'} ${Math.abs(selectedRes.headingDeg).toFixed(0)}°`;

  const handsList = cfg.wireTableHands || [];
  const handsSvg = showHand
    ? handsList
        .map((h) => {
          const grip = resolveTableHandGrip(cfg, h);
          return renderFloatingRightHandGrip(h.x, h.y, {
            rotDeg: grip.rotDeg,
            mode: 'wire',
            active: selectedRes.circuitActive,
            opacity: state.viewOpts.rightHandOpacity,
          });
        })
        .join('')
    : '';

  const addCompX = 20;
  const addHandX = 156;
  const pillY = 16;

  svgEl.innerHTML = `
    ${svgDefs()}
    ${renderAddCompassPill(addCompX, pillY, compassList.length, COMPASS_DYNAMICS.MAX_COMPASSES)}
    ${renderAddHandPill(addHandX, pillY, handsList.length, MAX_HANDS)}

    <!-- North indicator -->
    <g transform="translate(838, 44)">
      <line x1="0" y1="18" x2="0" y2="-16" stroke="#64748b" stroke-width="2" marker-end="url(#arrow-b)" />
      <text x="0" y="-22" text-anchor="middle" font-size="12" font-weight="800" fill="#334155">北 N</text>
      <text x="0" y="32" text-anchor="middle" font-size="10" fill="#64748b">${cfg.earthFieldEnabled ? '地磁:開' : '地磁:關'}</text>
    </g>

    <!-- Side-profile height slider inset for active compass -->
    <g>
      <rect x="20" y="70" width="144" height="298" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
      <text x="92" y="92" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">
        側面高度${compassList.length > 1 ? `（磁針 ${compassList.indexOf(selectedComp) + 1}）` : ''}
      </text>
      <line x1="38" y1="${insetWireY}" x2="146" y2="${insetWireY}" stroke="#d97706" stroke-width="6" stroke-linecap="round" />
      <text x="146" y="${insetWireY - 7}" text-anchor="end" font-size="10.5" font-weight="700" fill="#92400e">導線</text>
      <line x1="${insetX}" y1="${insetWireY}" x2="${insetX}" y2="${insetCompY.toFixed(1)}" stroke="#7c3aed" stroke-width="1.8" stroke-dasharray="3 3" />
      <circle cx="${insetX}" cy="${insetCompY.toFixed(1)}" r="16" fill="#eff6ff" stroke="#2563eb" stroke-width="2" />
      <text x="${insetX}" y="${(insetCompY + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#1d4ed8">磁針</text>
      <text x="92" y="356" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475569">${selAbove ? '導線上方' : '導線下方'} r=${selectedComp.distance.toFixed(1)}</text>
    </g>

    <!-- Proper depth stack: Below compasses -> Wire Base + Test Segment -> Current Flow Arrows -> Above compasses -->
    ${belowCompassesSvg}
    ${wireBaseStroke}
    ${testSeg}
    ${wireFlowOverlay}
    ${aboveCompassesSvg}
    ${currentArrow}
    ${renderBattery(battX, battY, cfg.wireCells, -cfg.wirePolarity, { vertical: true, label: `電池 (${cfg.wireCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.wireSwitchClosed)}

    <!-- Readout Card (compact top-right) -->
    <g transform="translate(692, 92)">
      <rect x="0" y="0" width="168" height="118" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="10" y="21" font-size="12" font-weight="700" fill="#0f172a">讀值（磁針 ${compassList.indexOf(selectedComp) + 1}/${compassList.length}）</text>
      <text x="10" y="43" font-size="11.5" fill="#334155">目標偏轉：${headingTxt}</text>
      <text x="10" y="63" font-size="11.5" fill="#334155">電流 I：${selectedRes.currentMag.toFixed(1)} A（示意）</text>
      <text x="10" y="83" font-size="11.5" fill="#7c3aed">導線 B：${selectedRes.bWire.magnitude.toFixed(2)}</text>
      <text x="10" y="103" font-size="11" fill="#64748b">${isEW ? '東西向' : '縱／橫迴路'}｜點導線切穿板</text>
    </g>

    ${handsSvg}

    <text x="16" y="446" font-size="11.5" fill="#64748b">磁針與多隻右手皆可拖至縱向或橫向導線段（右手自動對向）；點導線切換東西向或穿板 ⊙／⊗</text>
  `;

  const targets = [
    {
      id: 'w22-add-compass',
      label: `新增磁針（目前 ${compassList.length} / ${COMPASS_DYNAMICS.MAX_COMPASSES} 顆）`,
      svgRect: { x: addCompX, y: pillY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addCompass('2-2-table'),
    },
    {
      id: 'w22-add-hand',
      label: `新增右手模型（目前 ${handsList.length} / ${MAX_HANDS} 隻）`,
      svgRect: { x: addHandX, y: pillY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addRightHand('2-2-table'),
    },
    {
      id: 'w22-switch',
      label: `單刀開關（點擊切換${cfg.wireSwitchClosed ? '斷路' : '通路'}）`,
      svgRect: { x: swX - 36, y: swY - 24, width: 72, height: 48 },
      zIndex: 5,
      onTap: () => store.update((s) => { s.labs['2-2'].config.wireSwitchClosed = !s.labs['2-2'].config.wireSwitchClosed; }),
    },
    {
      id: 'w22-battery',
      label: '電池座（點擊更換電池顆數或反接正負極）',
      svgRect: { x: battX - 30, y: battY - 52, width: 60, height: 104 },
      zIndex: 4,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-2'].config;
          return {
            id: 'pop-w22-batt',
            title: '電源設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '電流方向（電池正負極）',
                options: [
                  {
                    text: '正向（左段南→北、上段西→東）',
                    active: c.wirePolarity > 0,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wirePolarity = 1; }),
                  },
                  {
                    text: '反接（左段北→南、上段東→西）',
                    active: c.wirePolarity < 0,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wirePolarity = -1; }),
                  },
                ],
              },
              {
                label: '串聯電池顆數',
                options: [0, 1, 2, 3].map((n) => ({
                  text: `${n} 顆`,
                  active: c.wireCells === n,
                  onClick: () => store.update((s) => { s.labs['2-2'].config.wireCells = n; }),
                })),
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
    {
      id: 'w22-height-compass',
      label: '側面磁針高度（上下拖曳切換導線上方／下方與距離 r）',
      svgRect: { x: insetX - 24, y: insetCompY - 24, width: 48, height: 48 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ placement: selectedComp.placement, distance: selectedComp.distance }),
      onDragMove: (svgPt) => {
        const dy = svgPt.y - insetWireY;
        const nextPlacement = dy < 0 ? 'above' : 'below';
        const nextDist = clamp(Math.abs(dy) / 30, 0.5, 2.8);
        store.update((s) => {
          const tc = s.labs['2-2'].config.wireTableCompasses.find((x) => x.id === selectedComp.id);
          if (!tc) return;
          tc.placement = nextPlacement;
          tc.distance = nextDist;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          const tc = s.labs['2-2'].config.wireTableCompasses.find((x) => x.id === selectedComp.id);
          if (tc) {
            tc.placement = snap.placement;
            tc.distance = snap.distance;
          }
        });
      },
      onKeyNudge: (_dx, dy) => {
        store.update((s) => {
          const tc = s.labs['2-2'].config.wireTableCompasses.find((x) => x.id === selectedComp.id);
          if (!tc) return;
          const curZ = (tc.placement === 'above' ? 1 : -1) * tc.distance;
          let nextZ = clamp(curZ + dy * 0.8, -2.8, 2.8);
          if (Math.abs(nextZ) < 0.5) nextZ = nextZ >= 0 ? 0.5 : -0.5;
          tc.placement = nextZ >= 0 ? 'above' : 'below';
          tc.distance = Math.abs(nextZ);
        });
      },
      onTap: () => {
        store.update((s) => {
          const tc = s.labs['2-2'].config.wireTableCompasses.find((x) => x.id === selectedComp.id);
          if (tc) tc.placement = tc.placement === 'above' ? 'below' : 'above';
        });
      },
    },
    {
      id: 'w22-wire',
      label: '長直導線與視角設定（點擊切換南北／東西向或垂直穿板 ⊙／⊗ 視角）',
      svgRect: !isEW ? { x: wireCenterX - 22, y: 74, width: 44, height: 52 } : { x: 205, y: wireCenterY - 22, width: 52, height: 44 },
      zIndex: 3,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-2'].config;
          return {
            id: 'pop-w22-wire',
            title: '長直導線與觀察視角',
            rebuild: buildSpec,
            groups: [
              {
                label: '視角切換',
                options: [
                  {
                    text: '桌面視角',
                    active: c.wireView === 'tabletop',
                    closeAfter: true,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wireView = 'tabletop'; }),
                  },
                  {
                    text: '垂直穿板（⊙／⊗ 同心圓）',
                    active: c.wireView === 'cross-section',
                    closeAfter: true,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wireView = 'cross-section'; }),
                  },
                ],
              },
              {
                label: '導線配置與地磁',
                options: [
                  {
                    text: c.wireOrientation === 'NS' ? '切換東西向專用橫線' : '切換矩形迴路（縱＋橫段）',
                    onClick: () => store.update((s) => {
                      const nextOri = s.labs['2-2'].config.wireOrientation === 'NS' ? 'EW' : 'NS';
                      s.labs['2-2'].config.wireOrientation = nextOri;
                      for (const tc of s.labs['2-2'].config.wireTableCompasses) {
                        tc.segment = nextOri === 'EW' ? 'ew' : 'left';
                      }
                    }),
                  },
                  {
                    text: c.earthFieldEnabled ? '地磁：開（真實疊加）' : '地磁：關（僅看導線磁場）',
                    active: c.earthFieldEnabled,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.earthFieldEnabled = !s.labs['2-2'].config.earthFieldEnabled; }),
                  },
                ],
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
  ];

  // Freely draggable tabletop compasses across vertical AND horizontal wire segments!
  for (const e of compEntries) {
    targets.push({
      id: `w22-tc-${e.comp.id}`,
      label: `磁針 ${e.idx + 1}（可自由拖至縱向或橫向導線段，點擊切換上方／下方或移除）`,
      svgRect: { x: e.sx - 26, y: e.sy - 26, width: 52, height: 52 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => {
        store.update((s) => { s.labs['2-2'].config.selectedTableCompassId = e.comp.id; });
        return { segment: e.comp.segment || 'left', alongPos: e.comp.alongPos };
      },
      onDragMove: (svgPt) => {
        const snapped = snapSvgPointToTableSegment(store.getState().labs['2-2'].config, svgPt);
        store.update((s) => {
          const tc = s.labs['2-2'].config.wireTableCompasses.find((x) => x.id === e.comp.id);
          if (!tc) return;
          tc.segment = snapped.segment;
          tc.alongPos = snapped.alongPos;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          const tc = s.labs['2-2'].config.wireTableCompasses.find((x) => x.id === e.comp.id);
          if (tc) {
            tc.segment = snap.segment;
            tc.alongPos = snap.alongPos;
          }
        });
      },
      onTap: (el) => {
        store.update((s) => { s.labs['2-2'].config.selectedTableCompassId = e.comp.id; });
        const buildSpec = () => {
          const curCfg = store.getState().labs['2-2'].config;
          const tc = curCfg.wireTableCompasses.find((x) => x.id === e.comp.id) || curCfg.wireTableCompasses[0];
          const groups = [
            {
              label: `磁針 ${curCfg.wireTableCompasses.indexOf(tc) + 1} 高度（相對於導線）`,
              options: [
                {
                  text: '導線上方',
                  active: tc.placement === 'above',
                  onClick: () => store.update((s) => {
                    const x = s.labs['2-2'].config.wireTableCompasses.find((i) => i.id === tc.id);
                    if (x) x.placement = 'above';
                  }),
                },
                {
                  text: '導線下方',
                  active: tc.placement === 'below',
                  onClick: () => store.update((s) => {
                    const x = s.labs['2-2'].config.wireTableCompasses.find((i) => i.id === tc.id);
                    if (x) x.placement = 'below';
                  }),
                },
              ],
            },
            {
              label: '與導線垂直距離 r',
              options: [0.8, 1.0, 1.8, 2.5].map((rVal) => ({
                text: `r = ${rVal}`,
                active: Math.abs(tc.distance - rVal) < 0.15,
                onClick: () => store.update((s) => {
                  const x = s.labs['2-2'].config.wireTableCompasses.find((i) => i.id === tc.id);
                  if (x) x.distance = rVal;
                }),
              })),
            },
            {
              label: '視角與管理',
              options: [
                {
                  text: '切至垂直穿板（⊙／⊗）',
                  closeAfter: true,
                  onClick: () => store.update((s) => { s.labs['2-2'].config.wireView = 'cross-section'; }),
                },
                ...(curCfg.wireTableCompasses.length > COMPASS_DYNAMICS.MIN_COMPASSES
                  ? [{
                      text: '移除此磁針',
                      danger: true,
                      closeAfter: true,
                      onClick: () => store.removeCompass('2-2-table', tc.id),
                    }]
                  : []),
              ],
            },
          ];
          return {
            id: `pop-w22-tc-${tc.id}`,
            title: `磁針 ${curCfg.wireTableCompasses.indexOf(tc) + 1} 設定`,
            rebuild: buildSpec,
            groups,
          };
        };
        popover.open(el, buildSpec());
      },
    });
  }

  // Multi-instance draggable right hands (0..4), auto-rotating to vertical OR horizontal segments!
  if (showHand) {
    handsList.forEach((h, idx) => {
      const grip = resolveTableHandGrip(cfg, h);
      targets.push(
        createRightHandHitTarget({
          id: idx === 0 ? 'w22-table-hand' : `w22-table-hand-${h.id}`,
          label: `安培右手 ${idx + 1}（拖至縱向或橫向導線自動對向）`,
          pos: h,
          boxSize: grip.isHoriz ? { w: 120, h: 80 } : { w: 86, h: 118 },
          snapPos: grip.snapPos,
          dockPos: { x: 774, y: 312 },
          setPos: (s, p) => {
            const target = s.labs['2-2'].config.wireTableHands.find((x) => x.id === h.id);
            if (target) { target.x = p.x; target.y = p.y; }
          },
          canRemove: true,
          onRemove: () => store.removeRightHand('2-2-table', h.id),
          store,
          popover,
        })
      );
    });
  }

  hitLayer.setTargets(targets);

  return {
    badge: selectedRes.status === STATUS.STOPPED ? '斷路' : selectedRes.status === STATUS.ZERO ? '零值' : '通電中',
    status: selectedRes.status,
    text: selectedRes.reason,
  };
}

function renderCrossSectionWire({ state, cfg, svgEl, hitLayer, popover, store }) {
  const showHand = state.viewOpts.showRightHandAid;
  const cx = 420;
  const cy = 225;
  const allRadii = [54, 98, 144, 188];
  const radii = allRadii.slice(0, Math.min(4, Math.max(2, cfg.wireCells + 1)));

  const baseRes = evaluateStraightWire({
    viewMode: 'cross-section',
    switchClosed: cfg.wireSwitchClosed,
    batteryCells: cfg.wireCells,
    batteryPolarity: cfg.wirePolarity,
    compass: cfg.wireCrossCompasses[0],
  });

  let ringsSvg = '';
  if (baseRes.circuitActive) {
    const ccw = baseRes.concentricSense > 0;
    for (const r of radii) {
      ringsSvg += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#7c3aed" stroke-width="1.8" opacity="${(1.15 - r / 260).toFixed(2)}" />`;
      for (const deg of [0, 90, 180, 270]) {
        const rad = (deg * Math.PI) / 180;
        const ax = cx + r * Math.cos(rad);
        const ay = cy + r * Math.sin(rad);
        const rotDeg = ccw ? deg - 90 : deg + 90;
        ringsSvg += `<polygon points="6.5,0 -3.5,-4 -3.5,4" fill="#7c3aed" transform="translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${rotDeg})" />`;
      }
    }
  }

  const compassList = cfg.wireCrossCompasses;
  const compEntries = compassList.map((c, idx) => {
    const f = baseRes.wireFieldAt(c.x, c.y, 0);
    const sp = worldToSvg(c.x, c.y, { x: cx, y: cy }, SCALE);
    const degSvg = -(c.angleRad * 180) / Math.PI;
    return { comp: c, idx, f, sp, degSvg };
  });

  const compassesSvg = compEntries
    .map((e) =>
      renderCompass(e.sp.x, e.sp.y, 24, e.degSvg, {
        zeroField: !baseRes.circuitActive,
        turningDir: e.comp.turningDir || 0,
        label: `磁針 ${e.idx + 1}`,
        showRose: false,
      })
    )
    .join('');

  const handsList = cfg.wireCrossHands || [];
  const handsSvg = showHand
    ? handsList
        .map((h) =>
          renderFloatingRightHandCross(h.x, h.y, {
            wirePolarity: cfg.wirePolarity,
            active: baseRes.circuitActive,
            opacity: state.viewOpts.rightHandOpacity,
          })
        )
        .join('')
    : '';

  const addCompX = 20;
  const addCompY = 18;
  const addHandX = 20;
  const addHandY = 66;

  svgEl.innerHTML = `
    ${svgDefs()}
    ${renderAddCompassPill(addCompX, addCompY, compassList.length, COMPASS_DYNAMICS.MAX_COMPASSES)}
    ${renderAddHandPill(addHandX, addHandY, handsList.length, MAX_HANDS)}

    <!-- Cardboard square -->
    <rect x="200" y="20" width="440" height="410" rx="18" fill="#fefce8" stroke="#cbd5e1" stroke-width="2" />
    <text x="218" y="44" font-size="12.5" font-weight="700" fill="#475569">垂直穿板視角（由上往下看）</text>
    ${ringsSvg}
    ${compassesSvg}
    <!-- Central wire symbol ⊙ / ⊗ -->
    <g filter="url(#soft-shadow)">
      ${
        baseRes.circuitActive
          ? renderOutInSymbol(cx, cy, 20, cfg.wirePolarity > 0 ? 'out' : 'in', '#059669')
          : `<circle cx="${cx}" cy="${cy}" r="20" fill="#ffffff" stroke="#94a3b8" stroke-width="2.4" />
             <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">斷路</text>`
      }
    </g>
    <text x="${cx}" y="${cy + 36}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">
      ${!baseRes.circuitActive ? '點開關或中央導線通電' : cfg.wirePolarity > 0 ? '⊙ 電流流出紙面' : '⊗ 電流流入紙面'}
    </text>

    <!-- Readout Card -->
    <g transform="translate(674, 24)">
      <rect x="0" y="0" width="172" height="118" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="22" font-size="12.5" font-weight="700" fill="#0f172a">安培定律 B ∝ I / r</text>
      <text x="12" y="45" font-size="12" fill="#334155">電流 I：${baseRes.currentMag.toFixed(1)} A</text>
      <text x="12" y="67" font-size="12" fill="#334155">磁針 1 距離 r：${compEntries[0].f.r.toFixed(2)}</text>
      <text x="12" y="89" font-size="12" fill="#7c3aed">磁針 1 場強 B：${compEntries[0].f.magnitude.toFixed(2)}</text>
      <text x="12" y="109" font-size="11" fill="#64748b">磁針數：${compassList.length} / 6 顆</text>
    </g>

    ${handsSvg}

    ${renderSwitch(84, 225, cfg.wireSwitchClosed, cfg.wireSwitchClosed ? '開關：通路' : '開關：斷路')}
    <text x="16" y="448" font-size="11.5" fill="#64748b">拖曳俯視右手套住中央穿板導線對照逆／順時針；點中央導線切 ⊙／⊗ 或回桌面視角</text>
  `;

  const targets = [
    {
      id: 'w22-cs-add',
      label: `新增磁針（目前 ${compassList.length} / ${COMPASS_DYNAMICS.MAX_COMPASSES} 顆）`,
      svgRect: { x: addCompX, y: addCompY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addCompass('2-2-cross'),
    },
    {
      id: 'w22-cs-add-hand',
      label: `新增右手模型（目前 ${handsList.length} / ${MAX_HANDS} 隻）`,
      svgRect: { x: addHandX, y: addHandY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addRightHand('2-2-cross'),
    },
    {
      id: 'w22-cs-switch',
      label: '開關（點擊通斷電流）',
      svgRect: { x: 48, y: 201, width: 72, height: 48 },
      zIndex: 4,
      onTap: () => store.update((s) => { s.labs['2-2'].config.wireSwitchClosed = !s.labs['2-2'].config.wireSwitchClosed; }),
    },
    {
      id: 'w22-cs-center',
      label: '中央穿板導線（點擊切換 ⊙／⊗、電流大小或返回桌面視角）',
      svgRect: { x: cx - 26, y: cy - 26, width: 52, height: 52 },
      zIndex: 9,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-2'].config;
          return {
            id: 'pop-w22-cs',
            title: '穿板導線設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '電流進出方向',
                options: [
                  {
                    text: '⊙ 流出紙面',
                    active: c.wirePolarity > 0,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wirePolarity = 1; }),
                  },
                  {
                    text: '⊗ 流入紙面',
                    active: c.wirePolarity < 0,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wirePolarity = -1; }),
                  },
                ],
              },
              {
                label: '電池顆數',
                options: [0, 1, 2, 3].map((n) => ({
                  text: `${n} 顆`,
                  active: c.wireCells === n,
                  onClick: () => store.update((s) => { s.labs['2-2'].config.wireCells = n; }),
                })),
              },
              {
                label: '切換視角',
                options: [
                  {
                    text: '回到桌面視角',
                    closeAfter: true,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wireView = 'tabletop'; }),
                  },
                ],
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
  ];

  for (const e of compEntries) {
    targets.push({
      id: `w22-cc-${e.comp.id}`,
      label: `磁針 ${e.idx + 1}（拖曳改變距離 r，點擊查看場強或移除）`,
      svgRect: { x: e.sp.x - 26, y: e.sp.y - 26, width: 52, height: 52 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ x: e.comp.x, y: e.comp.y }),
      onDragMove: (svgPt, startSvg, snap) => {
        const wNow = svgToWorld(svgPt.x, svgPt.y, { x: cx, y: cy }, SCALE);
        const wStart = svgToWorld(startSvg.x, startSvg.y, { x: cx, y: cy }, SCALE);
        store.update((s) => {
          const item = s.labs['2-2'].config.wireCrossCompasses.find((x) => x.id === e.comp.id);
          if (!item) return;
          let nx = clamp(snap.x + (wNow.x - wStart.x), -4.5, 4.5);
          let ny = clamp(snap.y + (wNow.y - wStart.y), -4.0, 4.0);
          if (Math.hypot(nx, ny) < 0.9) {
            const ang = Math.atan2(ny || 0.01, nx || 1);
            nx = Math.cos(ang) * 0.9;
            ny = Math.sin(ang) * 0.9;
          }
          item.x = nx;
          item.y = ny;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          const item = s.labs['2-2'].config.wireCrossCompasses.find((x) => x.id === e.comp.id);
          if (item) { item.x = snap.x; item.y = snap.y; }
        });
      },
      onTap: (el) => {
        const curList = store.getState().labs['2-2'].config.wireCrossCompasses;
        const opts = [];
        if (curList.length > COMPASS_DYNAMICS.MIN_COMPASSES) {
          opts.push({
            text: '移除此磁針',
            danger: true,
            closeAfter: true,
            onClick: () => store.removeCompass('2-2-cross', e.comp.id),
          });
        } else {
          opts.push({ text: '至少保留 1 顆磁針', closeAfter: true, onClick: () => {} });
        }
        popover.open(el, {
          id: `pop-w22-cc-${e.comp.id}`,
          title: `磁針 ${e.idx + 1}（r = ${e.f.r.toFixed(2)}）`,
          groups: [
            {
              label: baseRes.circuitActive ? `該處磁場強度 B ≈ ${e.f.magnitude.toFixed(2)}` : '未通電（磁場 = 0，維持原方向）',
              options: opts,
            },
          ],
        });
      },
    });
  }

  if (showHand) {
    handsList.forEach((h, idx) => {
      targets.push(
        createRightHandHitTarget({
          id: idx === 0 ? 'w22-cross-hand' : `w22-cross-hand-${h.id}`,
          label: `俯視安培右手 ${idx + 1}（穿板視角）`,
          pos: h,
          boxSize: { w: 102, h: 108 },
          snapPos: { x: cx, y: cy },
          dockPos: { x: 760, y: 268 },
          setPos: (s, p) => {
            const target = s.labs['2-2'].config.wireCrossHands.find((x) => x.id === h.id);
            if (target) { target.x = p.x; target.y = p.y; }
          },
          canRemove: true,
          onRemove: () => store.removeRightHand('2-2-cross', h.id),
          store,
          popover,
        })
      );
    });
  }

  hitLayer.setTargets(targets);

  return {
    badge: baseRes.status === STATUS.STOPPED ? '斷路' : baseRes.status === STATUS.ZERO ? '零值' : '同心圓磁場',
    status: baseRes.status,
    text: baseRes.reason,
  };
}

function drawSolenoidHelix(cx, cy, lengthPx, radiusPx, turns, winding, frontDirY, active, showElectron) {
  const visualTurns = Math.max(5, Math.min(12, Math.round(turns / 2)));
  const startX = cx - lengthPx / 2;
  const dx = lengthPx / visualTurns;

  let backLoops = '';
  let frontLoops = '';

  for (let i = 0; i < visualTurns; i++) {
    const x0 = startX + i * dx;
    const x1 = x0 + dx;
    const xm = (x0 + x1) / 2;

    if (winding === 'front-down') {
      backLoops += `<path d="M ${x0.toFixed(1)} ${(cy + radiusPx).toFixed(1)} C ${(x0 - 4).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${(xm + 4).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${xm.toFixed(1)} ${(cy - radiusPx).toFixed(1)}" fill="none" stroke="#92400e" stroke-width="4" opacity="0.55" />`;
      frontLoops += `<path d="M ${xm.toFixed(1)} ${(cy - radiusPx).toFixed(1)} C ${(xm + 8).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${(x1 + 4).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${x1.toFixed(1)} ${(cy + radiusPx).toFixed(1)}" fill="none" stroke="#d97706" stroke-width="5" stroke-linecap="round" />`;
    } else {
      backLoops += `<path d="M ${x0.toFixed(1)} ${(cy - radiusPx).toFixed(1)} C ${(x0 - 4).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${(xm + 4).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${xm.toFixed(1)} ${(cy + radiusPx).toFixed(1)}" fill="none" stroke="#92400e" stroke-width="4" opacity="0.55" />`;
      frontLoops += `<path d="M ${xm.toFixed(1)} ${(cy + radiusPx).toFixed(1)} C ${(xm + 8).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${(x1 + 4).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${x1.toFixed(1)} ${(cy - radiusPx).toFixed(1)}" fill="none" stroke="#d97706" stroke-width="5" stroke-linecap="round" />`;
    }

    if (active && i % 2 === 1 && frontDirY !== 0) {
      const ay1 = frontDirY > 0 ? cy + 12 : cy - 12;
      const ay2 = frontDirY > 0 ? cy - 12 : cy + 12;
      const ax = xm + dx * 0.25;
      frontLoops += `<line x1="${ax.toFixed(1)}" y1="${ay1}" x2="${ax.toFixed(1)}" y2="${ay2}" stroke="#059669" stroke-width="2.6" marker-end="url(#arrow-i)" />`;
      if (showElectron) {
        frontLoops += `<line x1="${(ax + 7).toFixed(1)}" y1="${ay2}" x2="${(ax + 7).toFixed(1)}" y2="${ay1}" stroke="#d97706" stroke-width="2" marker-end="url(#arrow-e)" />`;
      }
    }
  }

  return { backLoops, frontLoops };
}

function renderSolenoidView({ state, lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const showE = state.viewOpts.showElectronFlow;
  const showHand = state.viewOpts.showRightHandAid;

  if (cfg.solenoidMode === 'dual') {
    return renderDualSolenoidView({ state, lab, cfg, svgEl, hitLayer, popover, store });
  }

  const res = evaluateSolenoidScene({
    solenoidMode: 'single',
    switchClosed: cfg.solSwitchClosed,
    batteryCells: cfg.solCells,
    batteryPolarity: cfg.solPolarity,
    winding: cfg.solWinding,
    turns: cfg.solTurns,
    length: cfg.solLength,
    coreX: cfg.coreX,
    compass: cfg.solCompasses[0],
    earthFieldEnabled: cfg.solEarthEnabled,
  });

  const sol = res.solenoid;
  const cx = 345;
  const cy = 202;
  const lenPx = cfg.solLength * SCALE;
  const radPx = 38;

  const { backLoops, frontLoops } = drawSolenoidHelix(
    cx,
    cy,
    lenPx,
    radPx,
    cfg.solTurns,
    cfg.solWinding,
    sol.frontCurrentDirY,
    sol.active,
    showE
  );

  const coreSvgX = cx + cfg.coreX * SCALE;
  const coreW = 4.2 * SCALE;
  const coreH = 38;
  const coreFill = sol.ironCoreMagnetized ? '#64748b' : '#94a3b8';

  let fieldSvg = '';
  if (sol.active) {
    const density = Math.min(5, Math.max(2, Math.round(sol.internalFieldMag * 1.4)));
    const leftX = cx - lenPx / 2 - 22;
    const rightX = cx + lenPx / 2 + 22;
    const xStart = sol.axisSign > 0 ? leftX : rightX;
    const xEnd = sol.axisSign > 0 ? rightX : leftX;

    for (let i = 0; i < density; i++) {
      const frac = density === 1 ? 0 : (i / (density - 1) - 0.5) * 2;
      const ly = cy + frac * 22;
      fieldSvg += `<line x1="${xStart.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${xEnd.toFixed(1)}" y2="${ly.toFixed(1)}" stroke="#7c3aed" stroke-width="2" marker-end="url(#arrow-b)" opacity="0.85" />`;
    }
    for (const arcH of [85, 130]) {
      const sx = sol.axisSign > 0 ? cx + lenPx / 2 : cx - lenPx / 2;
      const ex = sol.axisSign > 0 ? cx - lenPx / 2 : cx + lenPx / 2;
      fieldSvg += `
        <path d="M ${sx} ${cy - 18} C ${sx + sol.axisSign * 65} ${cy - arcH}, ${ex - sol.axisSign * 65} ${cy - arcH}, ${ex} ${cy - 18}" fill="none" stroke="#7c3aed" stroke-width="1.6" opacity="0.55" />
        <path d="M ${sx} ${cy + 18} C ${sx + sol.axisSign * 65} ${cy + arcH}, ${ex - sol.axisSign * 65} ${cy + arcH}, ${ex} ${cy + 18}" fill="none" stroke="#7c3aed" stroke-width="1.6" opacity="0.55" />
      `;
    }
  }

  const poleBadges = sol.active
    ? `
      <circle cx="${(cx - lenPx / 2 - 22).toFixed(1)}" cy="${cy - 44}" r="16" fill="${sol.leftPole === 'N' ? '#dc2626' : '#2563eb'}" />
      <text x="${(cx - lenPx / 2 - 22).toFixed(1)}" y="${cy - 38}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${sol.leftPole}</text>
      <circle cx="${(cx + lenPx / 2 + 22).toFixed(1)}" cy="${cy - 44}" r="16" fill="${sol.rightPole === 'N' ? '#dc2626' : '#2563eb'}" />
      <text x="${(cx + lenPx / 2 + 22).toFixed(1)}" y="${cy - 38}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${sol.rightPole}</text>
    `
    : '';

  const battX = cx - 70;
  const battY = 368;
  const swX = cx + 80;
  const swY = 368;
  const leadL = cx - lenPx / 2;
  const leadR = cx + lenPx / 2;
  const leadY = cfg.solWinding === 'front-down' ? cy + radPx : cy - radPx;
  const wireD = `M ${battX - 46} ${battY} L ${leadL} ${battY} L ${leadL} ${leadY} M ${leadR} ${cy + (cfg.solWinding === 'front-down' ? radPx : -radPx)} L ${leadR} ${battY} L ${swX + 20} ${battY} M ${swX - 20} ${battY} L ${battX + 46} ${battY}`;

  const compList = cfg.solCompasses;
  const compEntries = compList.map((c, idx) => {
    const f = res.fieldAt(c.x, c.y);
    const sp = worldToSvg(c.x, c.y, { x: cx, y: cy }, SCALE);
    const degSvg = -(c.angleRad * 180) / Math.PI;
    return { comp: c, idx, f, sp, degSvg };
  });

  const compassesSvg = compEntries
    .map((e) => {
      const liveDeg = worldVecToCompassDeg(Math.cos(e.comp.angleRad), Math.sin(e.comp.angleRad));
      let sectorSvg = '';
      if (cfg.solEarthEnabled && Math.abs(liveDeg) > 3 && Math.abs(liveDeg) < 175) {
        const rSec = 20;
        const startX = e.sp.x;
        const startY = e.sp.y - rSec;
        const endRad = -e.comp.angleRad;
        const endX = e.sp.x + rSec * Math.cos(endRad);
        const endY = e.sp.y + rSec * Math.sin(endRad);
        const sweep = liveDeg > 0 ? 1 : 0;
        sectorSvg = `<path d="M ${e.sp.x.toFixed(1)} ${e.sp.y.toFixed(1)} L ${startX.toFixed(1)} ${startY.toFixed(1)} A ${rSec} ${rSec} 0 0 ${sweep} ${endX.toFixed(1)} ${endY.toFixed(1)} Z" fill="#f97316" opacity="0.22" pointer-events="none" />`;
      }
      const degTxt = cfg.solEarthEnabled && Math.abs(liveDeg) >= 2 ? ` ${Math.abs(liveDeg).toFixed(0)}°` : '';
      return `
        <g>
          ${renderCompass(e.sp.x, e.sp.y, 24, e.degSvg, {
            zeroField: e.f.status === STATUS.ZERO,
            turningDir: e.comp.turningDir || 0,
            label: `磁針 ${e.idx + 1}${degTxt}`,
            showRose: false,
          })}
          ${sectorSvg}
        </g>
      `;
    })
    .join('');

  const handsList = cfg.solHands || [];
  const solRotDeg =
    (sol.active ? sol.axisSign : (cfg.solWinding === 'front-down' ? 1 : -1) * (cfg.solPolarity >= 0 ? 1 : -1)) >= 0
      ? 90
      : -90;
  const handsSvg = showHand
    ? handsList
        .map((h) =>
          renderFloatingRightHandGrip(h.x, h.y, {
            rotDeg: solRotDeg,
            mode: 'solenoid',
            active: sol.active,
            opacity: state.viewOpts.rightHandOpacity,
          })
        )
        .join('')
    : '';

  const addCompX = 20;
  const addHandX = 156;
  const pillY = 16;

  svgEl.innerHTML = `
    ${svgDefs()}
    ${renderAddCompassPill(addCompX, pillY, compList.length, COMPASS_DYNAMICS.MAX_COMPASSES)}
    ${renderAddHandPill(addHandX, pillY, handsList.length, MAX_HANDS)}

    <path d="${wireD}" fill="none" stroke="#b45309" stroke-width="4.5" stroke-linejoin="round" />
    ${renderCurrentFlowPath(wireD, sol.active, lab.progress.flowPhase, {
      showElectron: showE,
      reverse: cfg.solPolarity < 0,
      speedScale: Math.max(1, cfg.solCells),
    })}

    <rect x="${(cx - lenPx / 2 - 4).toFixed(1)}" y="${cy - radPx + 4}" width="${(lenPx + 8).toFixed(1)}" height="${(radPx - 4) * 2}" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" opacity="0.8" />
    ${backLoops}

    <g filter="url(#soft-shadow)">
      <rect x="${(coreSvgX - coreW / 2).toFixed(1)}" y="${cy - coreH / 2}" width="${coreW.toFixed(1)}" height="${coreH}" rx="7" fill="${coreFill}" stroke="#334155" stroke-width="2" />
      <text x="${coreSvgX.toFixed(1)}" y="${cy + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="#ffffff">
        軟鐵芯 ${sol.ironCoreMagnetized ? '（已磁化）' : '（左右拖曳）'}
      </text>
    </g>

    ${frontLoops}
    ${fieldSvg}
    ${poleBadges}

    ${renderBattery(battX, battY, cfg.solCells, -cfg.solPolarity, { label: `電池 (${cfg.solCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.solSwitchClosed)}
    ${compassesSvg}

    <g transform="translate(676, 16)">
      <rect x="0" y="0" width="188" height="126" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="21" font-size="12.5" font-weight="700" fill="#0f172a">電磁鐵參數</text>
      <text x="12" y="42" font-size="11.5" fill="#334155">電流 I：${sol.currentMag.toFixed(1)} A｜n：${sol.turnDensity.toFixed(1)}</text>
      <text x="12" y="62" font-size="11.5" fill="#334155">鐵芯插入：${Math.round(res.coreInsertion * 100)}%</text>
      <text x="12" y="83" font-size="12" font-weight="700" fill="#7c3aed">管內場強 B：${sol.internalFieldMag.toFixed(2)}</text>
      <text x="12" y="102" font-size="11" fill="#475569">磁針數：${compList.length}/6｜${cfg.solEarthEnabled ? '地磁:開(斷電回北)' : '地磁:關'}</text>
      <text x="12" y="118" font-size="10.5" fill="#64748b">點線圈切雙線圈或地磁開關</text>
    </g>

    <!-- North indicator for solenoid compasses -->
    <g transform="translate(642, 46)">
      <line x1="0" y1="16" x2="0" y2="-14" stroke="#64748b" stroke-width="2" marker-end="url(#arrow-b)" />
      <text x="0" y="-20" text-anchor="middle" font-size="11.5" font-weight="800" fill="#334155">北 N</text>
    </g>

    ${handsSvg}

    <text x="16" y="446" font-size="11.5" fill="#64748b">可新增多隻右手與磁針；拖曳軟鐵芯插入增磁，點線圈改匝數、繞向或切換雙線圈</text>
  `;

  const targets = [
    {
      id: 's22-add-compass',
      label: `新增磁針（目前 ${compList.length} / ${COMPASS_DYNAMICS.MAX_COMPASSES} 顆）`,
      svgRect: { x: addCompX, y: pillY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addCompass('2-2-solenoid'),
    },
    {
      id: 's22-add-hand',
      label: `新增右手模型（目前 ${handsList.length} / ${MAX_HANDS} 隻）`,
      svgRect: { x: addHandX, y: pillY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addRightHand('2-2-solenoid'),
    },
    {
      id: 's22-switch',
      label: `開關（點擊切換${cfg.solSwitchClosed ? '斷路' : '通路'}）`,
      svgRect: { x: swX - 36, y: swY - 24, width: 72, height: 48 },
      zIndex: 5,
      onTap: () => store.update((s) => { s.labs['2-2'].config.solSwitchClosed = !s.labs['2-2'].config.solSwitchClosed; }),
    },
    {
      id: 's22-battery',
      label: '電池座（點擊更換顆數或反接正負極）',
      svgRect: { x: battX - 52, y: battY - 26, width: 104, height: 52 },
      zIndex: 5,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-2'].config;
          return {
            id: 'pop-s22-batt',
            title: '電磁鐵電源設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '電池極性',
                options: [
                  {
                    text: '左端 ＋（電流由左入）',
                    active: c.solPolarity > 0,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solPolarity = 1; }),
                  },
                  {
                    text: '右端 ＋（電流由右入）',
                    active: c.solPolarity < 0,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solPolarity = -1; }),
                  },
                ],
              },
              {
                label: '電池顆數',
                options: [0, 1, 2, 3].map((n) => ({
                  text: `${n} 顆`,
                  active: c.solCells === n,
                  onClick: () => store.update((s) => { s.labs['2-2'].config.solCells = n; }),
                })),
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
    {
      id: 's22-coil',
      label: '螺線形線圈（點擊調整單位長度匝數 n、繞向或切換雙線圈）',
      svgRect: { x: cx - lenPx / 2, y: cy - radPx - 10, width: lenPx, height: radPx * 2 + 20 },
      zIndex: 2,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-2'].config;
          return {
            id: 'pop-s22-coil',
            title: '螺線形線圈設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '單位長度匝數（固定管長，調整匝數 N）',
                options: [8, 12, 20].map((n) => ({
                  text: `${n} 匝`,
                  active: c.solTurns === n,
                  onClick: () => store.update((s) => { s.labs['2-2'].config.solTurns = n; }),
                })),
              },
              {
                label: '線圈纏繞方向',
                options: [
                  {
                    text: '前方往下繞',
                    active: c.solWinding === 'front-down',
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solWinding = 'front-down'; }),
                  },
                  {
                    text: '前方往上繞',
                    active: c.solWinding === 'front-up',
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solWinding = 'front-up'; }),
                  },
                ],
              },
              {
                label: '實驗模式與地磁',
                options: [
                  {
                    text: c.solEarthEnabled ? '地磁：開（斷電回北）' : '地磁：關（僅看電磁鐵）',
                    active: c.solEarthEnabled,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solEarthEnabled = !s.labs['2-2'].config.solEarthEnabled; }),
                  },
                  {
                    text: '切換至雙線圈對照',
                    closeAfter: true,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solenoidMode = 'dual'; }),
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
      id: 's22-core',
      label: '軟鐵芯（左右拖曳插入或移出線圈）',
      svgRect: { x: coreSvgX - coreW / 2, y: cy - 26, width: coreW, height: 52 },
      zIndex: 4,
      draggable: true,
      onDragStart: () => ({ coreX: cfg.coreX }),
      onDragMove: (svgPt, startSvg, snap) => {
        const dxW = (svgPt.x - startSvg.x) / SCALE;
        store.update((s) => {
          s.labs['2-2'].config.coreX = clamp(snap.coreX + dxW, -4.6, 5.8);
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => { s.labs['2-2'].config.coreX = snap.coreX; });
      },
      onKeyNudge: (dx) => {
        store.update((s) => {
          s.labs['2-2'].config.coreX = clamp(s.labs['2-2'].config.coreX + dx, -4.6, 5.8);
        });
      },
      onTap: () => {
        store.update((s) => {
          s.labs['2-2'].config.coreX = Math.abs(s.labs['2-2'].config.coreX) < 1.0 ? 5.0 : 0;
        });
      },
    },
  ];

  for (const e of compEntries) {
    targets.push({
      id: `s22-c-${e.comp.id}`,
      label: `磁針 ${e.idx + 1}（拖曳探測螺線管周圍磁場方向，點擊可移除）`,
      svgRect: { x: e.sp.x - 26, y: e.sp.y - 26, width: 52, height: 52 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ x: e.comp.x, y: e.comp.y }),
      onDragMove: (svgPt, startSvg, snap) => {
        const wNow = svgToWorld(svgPt.x, svgPt.y, { x: cx, y: cy }, SCALE);
        const wStart = svgToWorld(startSvg.x, startSvg.y, { x: cx, y: cy }, SCALE);
        store.update((s) => {
          const item = s.labs['2-2'].config.solCompasses.find((x) => x.id === e.comp.id);
          if (!item) return;
          item.x = clamp(snap.x + (wNow.x - wStart.x), -6.8, 7.2);
          item.y = clamp(snap.y + (wNow.y - wStart.y), -3.8, 3.6);
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          const item = s.labs['2-2'].config.solCompasses.find((x) => x.id === e.comp.id);
          if (item) { item.x = snap.x; item.y = snap.y; }
        });
      },
      onTap: (el) => {
        const curList = store.getState().labs['2-2'].config.solCompasses;
        const opts =
          curList.length > COMPASS_DYNAMICS.MIN_COMPASSES
            ? [{ text: '移除此磁針', danger: true, closeAfter: true, onClick: () => store.removeCompass('2-2-solenoid', e.comp.id) }]
            : [{ text: '至少保留 1 顆磁針', closeAfter: true, onClick: () => {} }];
        popover.open(el, {
          id: `pop-s22-c-${e.comp.id}`,
          title: `磁針 ${e.idx + 1}`,
          groups: [
            {
              label: e.f.status === STATUS.ZERO ? '目前場強 ≈ 0（維持原指向）' : `該處場強 B ≈ ${e.f.magnitude.toFixed(2)}`,
              options: opts,
            },
          ],
        });
      },
    });
  }

  if (showHand) {
    handsList.forEach((h, idx) => {
      targets.push(
        createRightHandHitTarget({
          id: idx === 0 ? 's22-sol-hand' : `s22-sol-hand-${h.id}`,
          label: `安培右手 ${idx + 1}（螺線形線圈）`,
          pos: h,
          boxSize: { w: 120, h: 80 },
          snapPos: { x: cx, y: cy },
          dockPos: { x: 768, y: 268 },
          setPos: (s, p) => {
            const target = s.labs['2-2'].config.solHands.find((x) => x.id === h.id);
            if (target) { target.x = p.x; target.y = p.y; }
          },
          canRemove: true,
          onRemove: () => store.removeRightHand('2-2-solenoid', h.id),
          store,
          popover,
        })
      );
    });
  }

  hitLayer.setTargets(targets);

  return {
    badge: res.status === STATUS.STOPPED ? '斷路' : res.status === STATUS.ZERO ? '零值' : '電磁鐵通電',
    status: res.status,
    text: res.reason,
  };
}

function renderDualSolenoidView({ state, cfg, svgEl, hitLayer, popover, store }) {
  const showE = state.viewOpts.showElectronFlow;
  const showHand = state.viewOpts.showRightHandAid;
  const res = evaluateSolenoidScene({
    solenoidMode: 'dual',
    leftSwitchClosed: cfg.leftSwitchClosed,
    rightSwitchClosed: cfg.rightSwitchClosed,
    leftPolarity: cfg.leftPolarity,
    rightPolarity: cfg.rightPolarity,
    leftWinding: cfg.leftWinding,
    rightWinding: cfg.rightWinding,
    batteryCells: cfg.solCells,
    earthFieldEnabled: cfg.solEarthEnabled,
  });

  const [leftSol, rightSol] = res.solenoids;
  const cy = 195;
  const lx = ORIGIN.x + leftSol.cx * SCALE;
  const rx = ORIGIN.x + rightSol.cx * SCALE;
  const lenPx = leftSol.length * SCALE;

  const leftHelix = drawSolenoidHelix(lx, cy, lenPx, 32, 10, cfg.leftWinding, leftSol.frontCurrentDirY, leftSol.active, showE);
  const rightHelix = drawSolenoidHelix(rx, cy, lenPx, 32, 10, cfg.rightWinding, rightSol.frontCurrentDirY, rightSol.active, showE);

  const probesSvg = res.probes
    .map((p) => {
      const sp = worldToSvg(p.x, p.y, { x: ORIGIN.x, y: cy }, SCALE);
      const ns = cfg.dualNeedleStates[p.id];
      const degSvg = -(ns.angleRad * 180) / Math.PI;
      return renderCompass(sp.x, sp.y, 26, degSvg, {
        zeroField: p.field.status === STATUS.ZERO,
        turningDir: ns.turningDir || 0,
        label: `${p.label} (B≈${p.field.magnitude.toFixed(2)})`,
        showRose: false,
      });
    })
    .join('');

  const polesTag = (s, sx) =>
    s.active
      ? `<text x="${sx - lenPx / 2}" y="${cy - 44}" text-anchor="middle" font-size="15" font-weight="800" fill="${s.leftPole === 'N' ? '#dc2626' : '#2563eb'}">${s.leftPole}</text>
         <text x="${sx + lenPx / 2}" y="${cy - 44}" text-anchor="middle" font-size="15" font-weight="800" fill="${s.rightPole === 'N' ? '#dc2626' : '#2563eb'}">${s.rightPole}</text>`
      : '';

  const handsList = cfg.solHands || [];
  const handsSvg = showHand
    ? handsList
        .map((h) => {
          const nearLeft = Math.abs(h.x - lx) <= Math.abs(h.x - rx);
          const focusSol = nearLeft ? leftSol : rightSol;
          const focusWinding = nearLeft ? cfg.leftWinding : cfg.rightWinding;
          const focusPol = nearLeft ? cfg.leftPolarity : cfg.rightPolarity;
          const rotDeg =
            (focusSol.active ? focusSol.axisSign : (focusWinding === 'front-down' ? 1 : -1) * (focusPol >= 0 ? 1 : -1)) >= 0
              ? 90
              : -90;
          return renderFloatingRightHandGrip(h.x, h.y, {
            rotDeg,
            mode: 'solenoid',
            active: focusSol.active,
            opacity: state.viewOpts.rightHandOpacity,
          });
        })
        .join('')
    : '';

  const addHandX = 550;
  const addHandY = 14;

  svgEl.innerHTML = `
    ${svgDefs()}
    <text x="20" y="34" font-size="13.5" font-weight="700" fill="#0f172a">雙線圈磁場疊加</text>
    ${renderAddHandPill(addHandX, addHandY, handsList.length, MAX_HANDS)}
    <rect x="690" y="14" width="170" height="38" rx="10" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.4" />
    <text x="775" y="38" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1d4ed8">← 回單一電磁鐵</text>

    ${leftHelix.backLoops}${leftHelix.frontLoops}${polesTag(leftSol, lx)}
    ${rightHelix.backLoops}${rightHelix.frontLoops}${polesTag(rightSol, rx)}
    ${probesSvg}
    ${renderSwitch(lx, 320, cfg.leftSwitchClosed, cfg.leftSwitchClosed ? 'S1 通路' : 'S1 斷路')}
    ${renderSwitch(rx, 320, cfg.rightSwitchClosed, cfg.rightSwitchClosed ? 'S2 通路' : 'S2 斷路')}
    ${handsSvg}
    <text x="16" y="446" font-size="11.5" fill="#64748b">點 S1／S2 獨立通斷；點左／右線圈反接電流，可新增兩隻右手同時對照左右線圈</text>
  `;

  const dualTargets = [
    {
      id: 'd22-add-hand',
      label: `新增右手模型（目前 ${handsList.length} / ${MAX_HANDS} 隻）`,
      svgRect: { x: addHandX, y: addHandY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addRightHand('2-2-solenoid'),
    },
    {
      id: 'd22-s1',
      label: '左線圈開關 S1',
      svgRect: { x: lx - 36, y: 296, width: 72, height: 48 },
      zIndex: 4,
      onTap: () => store.update((s) => { s.labs['2-2'].config.leftSwitchClosed = !s.labs['2-2'].config.leftSwitchClosed; }),
    },
    {
      id: 'd22-s2',
      label: '右線圈開關 S2',
      svgRect: { x: rx - 36, y: 296, width: 72, height: 48 },
      zIndex: 4,
      onTap: () => store.update((s) => { s.labs['2-2'].config.rightSwitchClosed = !s.labs['2-2'].config.rightSwitchClosed; }),
    },
    {
      id: 'd22-left-coil',
      label: '左線圈（點擊反接電流方向）',
      svgRect: { x: lx - lenPx / 2, y: cy - 38, width: lenPx, height: 76 },
      zIndex: 3,
      onTap: () => store.update((s) => { s.labs['2-2'].config.leftPolarity *= -1; }),
    },
    {
      id: 'd22-right-coil',
      label: '右線圈（點擊反接電流方向）',
      svgRect: { x: rx - lenPx / 2, y: cy - 38, width: lenPx, height: 76 },
      zIndex: 3,
      onTap: () => store.update((s) => { s.labs['2-2'].config.rightPolarity *= -1; }),
    },
    {
      id: 'd22-back',
      label: '返回單一電磁鐵模式',
      svgRect: { x: 688, y: 12, width: 174, height: 44 },
      zIndex: 5,
      onTap: () => store.update((s) => { s.labs['2-2'].config.solenoidMode = 'single'; }),
    },
  ];

  if (showHand) {
    handsList.forEach((h, idx) => {
      const nearLeft = Math.abs(h.x - lx) <= Math.abs(h.x - rx);
      dualTargets.push(
        createRightHandHitTarget({
          id: idx === 0 ? 'd22-sol-hand' : `d22-sol-hand-${h.id}`,
          label: `安培右手 ${idx + 1}（雙線圈對照）`,
          pos: h,
          boxSize: { w: 120, h: 80 },
          snapPos: { x: nearLeft ? lx : rx, y: cy },
          dockPos: { x: 768, y: 290 },
          setPos: (s, p) => {
            const target = s.labs['2-2'].config.solHands.find((x) => x.id === h.id);
            if (target) { target.x = p.x; target.y = p.y; }
          },
          canRemove: true,
          onRemove: () => store.removeRightHand('2-2-solenoid', h.id),
          store,
          popover,
        })
      );
    });
  }

  hitLayer.setTargets(dualTargets);

  return {
    badge: res.status === STATUS.STOPPED ? '斷路' : '雙線圈疊加',
    status: res.status,
    text: res.reason,
  };
}

export const view22CurrentMag = {
  id: '2-2',
  subModes: [
    { id: 'wire', label: '載流長直導線' },
    { id: 'solenoid', label: '螺線管與電磁鐵' },
  ],
  legend(state) {
    const base = [
      { color: '#059669', text: '電流 I' },
      { color: '#7c3aed', text: '磁場 B' },
      { color: '#dc2626', text: '磁針 N 極' },
    ];
    if (state.viewOpts.showElectronFlow) {
      base.push({ color: '#d97706', text: '電子流 e⁻' });
    }
    return base;
  },
  usesPlayback() {
    return true;
  },
  step(state, dt) {
    state.labs['2-2'].progress.flowPhase += dt;
  },
  tickCompasses(state, dt) {
    const lab = state.labs['2-2'];
    const cfg = lab.config;
    let moved = false;

    if (lab.subMode === 'wire') {
      if (cfg.wireView === 'tabletop') {
        for (const c of cfg.wireTableCompasses) {
          const res = evalTableCompass(cfg, c);
          const prev = c.angleRad;
          const next = stepCompassNeedle(c, { angleRad: res.fieldAngleRad, magnitude: res.bNet.magnitude }, dt);
          c.angleRad = next.angleRad;
          c.omega = next.omega;
          c.turningDir = next.turningDir;
          if (!next.settled || Math.abs(next.angleRad - prev) > 1e-5) moved = true;
        }
      } else {
        const baseRes = evaluateStraightWire({
          viewMode: 'cross-section',
          switchClosed: cfg.wireSwitchClosed,
          batteryCells: cfg.wireCells,
          batteryPolarity: cfg.wirePolarity,
          compass: cfg.wireCrossCompasses[0],
        });
        for (const c of cfg.wireCrossCompasses) {
          const f = baseRes.wireFieldAt(c.x, c.y, 0);
          const fieldObj =
            baseRes.circuitActive && f.magnitude >= 0.04
              ? { angleRad: Math.atan2(f.by, f.bx), magnitude: f.magnitude }
              : { angleRad: null, magnitude: 0 };
          const prev = c.angleRad;
          const next = stepCompassNeedle(c, fieldObj, dt);
          c.angleRad = next.angleRad;
          c.omega = next.omega;
          c.turningDir = next.turningDir;
          if (!next.settled || Math.abs(next.angleRad - prev) > 1e-5) moved = true;
        }
      }
      return moved;
    }

    if (cfg.solenoidMode === 'dual') {
      const res = evaluateSolenoidScene({
        solenoidMode: 'dual',
        leftSwitchClosed: cfg.leftSwitchClosed,
        rightSwitchClosed: cfg.rightSwitchClosed,
        leftPolarity: cfg.leftPolarity,
        rightPolarity: cfg.rightPolarity,
        leftWinding: cfg.leftWinding,
        rightWinding: cfg.rightWinding,
        batteryCells: cfg.solCells,
        earthFieldEnabled: cfg.solEarthEnabled,
      });
      for (const p of res.probes) {
        const ns = cfg.dualNeedleStates[p.id];
        const prev = ns.angleRad;
        const next = stepCompassNeedle(ns, p.field, dt);
        ns.angleRad = next.angleRad;
        ns.omega = next.omega;
        ns.turningDir = next.turningDir;
        if (!next.settled || Math.abs(next.angleRad - prev) > 1e-5) moved = true;
      }
      return moved;
    }

    const res = evaluateSolenoidScene({
      solenoidMode: 'single',
      switchClosed: cfg.solSwitchClosed,
      batteryCells: cfg.solCells,
      batteryPolarity: cfg.solPolarity,
      winding: cfg.solWinding,
      turns: cfg.solTurns,
      length: cfg.solLength,
      coreX: cfg.coreX,
      compass: cfg.solCompasses[0],
      earthFieldEnabled: cfg.solEarthEnabled,
    });
    for (const c of cfg.solCompasses) {
      const f = res.fieldAt(c.x, c.y);
      const prev = c.angleRad;
      const next = stepCompassNeedle(c, f, dt);
      c.angleRad = next.angleRad;
      c.omega = next.omega;
      c.turningDir = next.turningDir;
      if (!next.settled || Math.abs(next.angleRad - prev) > 1e-5) moved = true;
    }
    return moved;
  },
  render(ctx) {
    const { state, canvasEl } = ctx;
    const c2d = canvasEl.getContext('2d');
    c2d.clearRect(0, 0, canvasEl.width, canvasEl.height);

    const lab = state.labs['2-2'];
    if (lab.subMode === 'solenoid') {
      return renderSolenoidView({ ...ctx, lab });
    }
    return renderStraightWireView({ ...ctx, lab });
  },
  infoHtml: `
    <h3>電流的磁效應</h3>
    <ul>
      <li><strong>載流長直導線</strong>：通電導線在周圍建立磁場，強弱與電流 <code>I</code> 成正比、與距離 <code>r</code> 成反比。磁針與多隻右手皆可自由拖曳至縱向或橫向導線段對照，並比較導線上方／下方的相反偏轉。</li>
      <li><strong>安培右手定則</strong>：右手大拇指指電流方向，彎曲四指即為同心圓磁場方向（由上往下看穿板導線：<code>⊙</code> 出紙面為逆時針，<code>⊗</code> 入紙面為順時針）。</li>
      <li><strong>載流螺線形線圈與電磁鐵</strong>：右手四指沿電流彎曲，大拇指指管內磁場方向（指向 N 極）。增強方式：加大電流 <code>I</code>、增加單位長度匝數 <code>n = N/L</code>、插入軟鐵芯。</li>
    </ul>
    <div class="drawer-note">模型界線：磁針採物理磁力矩阻尼轉動，淨磁場為 0 時力矩為 0 而自然維持原指向；鐵芯採線性增幅示意，未建構磁飽和與磁滯曲線。</div>
  `,
};
