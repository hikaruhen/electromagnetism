import { clamp, svgToWorld, worldToSvg, worldVecToSvgDeg } from '../core/coords.js';
import { evaluateStraightWire } from '../physics/straightWire.js';
import { evaluateSolenoidScene } from '../physics/solenoid.js';
import { STATUS } from '../physics/constants.js';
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

function renderStraightWireView({ state, lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const showE = state.viewOpts.showElectronFlow;
  const res = evaluateStraightWire({
    viewMode: cfg.wireView,
    switchClosed: cfg.wireSwitchClosed,
    batteryCells: cfg.wireCells,
    batteryPolarity: cfg.wirePolarity,
    wireOrientation: cfg.wireOrientation,
    earthFieldEnabled: cfg.earthFieldEnabled,
    compass: cfg.wireCompass,
  });

  if (cfg.wireView === 'cross-section') {
    return renderCrossSectionWire({ state, lab, cfg, res, svgEl, hitLayer, popover, store });
  }

  // Tabletop View (Experiment 2-1)
  const isEW = cfg.wireOrientation === 'EW';
  const isAbove = cfg.wireCompass.placement === 'above';
  const dist = cfg.wireCompass.distance;

  // Circuit geometry centered around (390, 225)
  const wireCenterX = 360;
  const wireCenterY = 225;
  const battX = 635;
  const battY = 225;
  const swX = 500;
  const swY = 360;

  let wirePathD;
  if (!isEW) {
    // Straight NS wire passes vertically through (wireCenterX, 85..360)
    wirePathD = `M ${battX} ${battY + 46} L ${battX} ${swY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${wireCenterX} ${swY} L ${wireCenterX} 90 L ${battX} 90 L ${battX} ${battY - 46}`;
  } else {
    // Straight EW wire passes horizontally through (210..510, wireCenterY)
    wirePathD = `M ${battX} ${battY + 46} L ${battX} ${swY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L 200 ${swY} L 200 ${wireCenterY} L 520 ${wireCenterY} L 520 90 L ${battX} 90 L ${battX} ${battY - 46}`;
  }

  // Visual cue for compass distance & above/below relative to wire
  const compassX = wireCenterX;
  const compassY = wireCenterY;
  const compassAngleSvg = res.fieldAngleRad === null ? 0 : worldVecToSvgDeg(res.bNet.x, res.bNet.y);

  const wireStroke = `
    <path d="${wirePathD}" fill="none" stroke="#b45309" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round" />
    ${renderCurrentFlowPath(wirePathD, res.circuitActive, lab.progress.flowPhase, {
      showElectron: showE,
      reverse: cfg.wirePolarity < 0,
    })}
  `;

  // Highlight straight test segment
  const testSeg = !isEW
    ? `<line x1="${wireCenterX}" y1="110" x2="${wireCenterX}" y2="340" stroke="#d97706" stroke-width="7.5" stroke-linecap="round" />`
    : `<line x1="220" y1="${wireCenterY}" x2="500" y2="${wireCenterY}" stroke="#d97706" stroke-width="7.5" stroke-linecap="round" />`;

  // Current direction arrow beside test wire
  let currentArrow = '';
  if (res.circuitActive) {
    if (!isEW) {
      const y1 = cfg.wirePolarity > 0 ? 155 : 118;
      const y2 = cfg.wirePolarity > 0 ? 118 : 155;
      currentArrow = `<line x1="${wireCenterX - 24}" y1="${y1}" x2="${wireCenterX - 24}" y2="${y2}" stroke="#059669" stroke-width="3" marker-end="url(#arrow-i)" />
        <text x="${wireCenterX - 38}" y="140" font-size="13" font-weight="800" fill="#059669">I</text>`;
    } else {
      const x1 = cfg.wirePolarity > 0 ? 255 : 295;
      const x2 = cfg.wirePolarity > 0 ? 295 : 255;
      currentArrow = `<line x1="${x1}" y1="${wireCenterY - 24}" x2="${x2}" y2="${wireCenterY - 24}" stroke="#059669" stroke-width="3" marker-end="url(#arrow-i)" />
        <text x="275" y="${wireCenterY - 32}" text-anchor="middle" font-size="13" font-weight="800" fill="#059669">I</text>`;
    }
  }

  const compassSvg = renderCompass(compassX, compassY, 44, compassAngleSvg, {
    indeterminate: res.compassIndeterminate,
    showRose: true,
  });

  // Side-elevation inset on left: clearly shows compass ABOVE vs BELOW wire + draggable vertical height!
  const insetX = 95;
  const insetWireY = 225;
  const insetCompY = isAbove ? insetWireY - dist * 34 : insetWireY + dist * 34;

  // Z-ordering: when compass is BELOW wire, wire renders ON TOP of compass; when ABOVE, compass renders ON TOP of wire!
  const centerStack = isAbove
    ? `${wireStroke}${testSeg}${compassSvg}`
    : `${compassSvg}${wireStroke}${testSeg}`;

  const headingTxt =
    res.headingDeg === null
      ? '不定（相消）'
      : Math.abs(res.headingDeg) < 0.5
        ? '正北 0°'
        : `${res.headingDeg > 0 ? '偏東(右)' : '偏西(左)'} ${Math.abs(res.headingDeg).toFixed(0)}°`;

  svgEl.innerHTML = `
    ${svgDefs()}
    <!-- North indicator -->
    <g transform="translate(815, 58)">
      <line x1="0" y1="22" x2="0" y2="-18" stroke="#64748b" stroke-width="2" marker-end="url(#arrow-b)" />
      <text x="0" y="-24" text-anchor="middle" font-size="13" font-weight="800" fill="#334155">北 N</text>
      <text x="0" y="38" text-anchor="middle" font-size="10.5" fill="#64748b">${cfg.earthFieldEnabled ? '地磁：開' : '地磁：關'}</text>
    </g>

    <!-- Side-profile height slider inset (draggable vertically!) -->
    <g>
      <rect x="24" y="88" width="142" height="274" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
      <text x="95" y="109" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">側面高度（上下拖曳）</text>
      <line x1="42" y1="${insetWireY}" x2="148" y2="${insetWireY}" stroke="#d97706" stroke-width="6" stroke-linecap="round" />
      <text x="148" y="${insetWireY - 7}" text-anchor="end" font-size="10.5" font-weight="700" fill="#92400e">導線</text>
      <line x1="${insetX}" y1="${insetWireY}" x2="${insetX}" y2="${insetCompY.toFixed(1)}" stroke="#7c3aed" stroke-width="1.8" stroke-dasharray="3 3" />
      <circle cx="${insetX}" cy="${insetCompY.toFixed(1)}" r="16" fill="#eff6ff" stroke="#2563eb" stroke-width="2" />
      <text x="${insetX}" y="${(insetCompY + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#1d4ed8">磁針</text>
      <text x="95" y="352" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475569">${isAbove ? '導線上方' : '導線下方'} r=${dist.toFixed(1)}</text>
    </g>

    ${centerStack}
    ${currentArrow}
    ${renderBattery(battX, battY, cfg.wireCells, cfg.wirePolarity, { vertical: true, label: `電池 (${cfg.wireCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.wireSwitchClosed)}

    <!-- Readout Card -->
    <g transform="translate(708, 130)">
      <rect x="0" y="0" width="154" height="126" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="23" font-size="12.5" font-weight="700" fill="#0f172a">磁針讀值</text>
      <text x="12" y="47" font-size="12" fill="#334155">偏轉：${headingTxt}</text>
      <text x="12" y="69" font-size="12" fill="#334155">電流 I：${res.currentMag.toFixed(1)} A（示意）</text>
      <text x="12" y="91" font-size="12" fill="#7c3aed">導線 B：${res.bWire.magnitude.toFixed(2)}</text>
      <text x="12" y="113" font-size="11.5" fill="#64748b">方向：${isEW ? '東西向' : '南北向'}</text>
    </g>

    <text x="16" y="446" font-size="12" fill="#64748b">提示：點開關通斷、點電池換顆數／反接、上下拖曳左側「側面磁針」移動上下方與距離；點導線可切換穿板 ⊙／⊗ 視角</text>
  `;

  hitLayer.setTargets([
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
            title: '電源設定（實驗 2-1）',
            rebuild: buildSpec,
            groups: [
              {
                label: '電流方向（電池正負極）',
                options: [
                  {
                    text: '正向（＋朝上／南→北）',
                    active: c.wirePolarity > 0,
                    onClick: () => store.update((s) => { s.labs['2-2'].config.wirePolarity = 1; }),
                  },
                  {
                    text: '反接（＋朝下／北→南）',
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
      onDragStart: () => ({ placement: cfg.wireCompass.placement, distance: cfg.wireCompass.distance }),
      onDragMove: (svgPt) => {
        const dy = svgPt.y - insetWireY;
        const nextPlacement = dy < 0 ? 'above' : 'below';
        const nextDist = clamp(Math.abs(dy) / 34, 0.5, 2.8);
        store.update((s) => {
          s.labs['2-2'].config.wireCompass.placement = nextPlacement;
          s.labs['2-2'].config.wireCompass.distance = nextDist;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          s.labs['2-2'].config.wireCompass.placement = snap.placement;
          s.labs['2-2'].config.wireCompass.distance = snap.distance;
        });
      },
      onKeyNudge: (_dx, dy) => {
        store.update((s) => {
          const curZ = (s.labs['2-2'].config.wireCompass.placement === 'above' ? 1 : -1) * s.labs['2-2'].config.wireCompass.distance;
          let nextZ = clamp(curZ + dy * 0.8, -2.8, 2.8);
          if (Math.abs(nextZ) < 0.5) nextZ = nextZ >= 0 ? 0.5 : -0.5;
          s.labs['2-2'].config.wireCompass.placement = nextZ >= 0 ? 'above' : 'below';
          s.labs['2-2'].config.wireCompass.distance = Math.abs(nextZ);
        });
      },
      onTap: () => {
        store.update((s) => {
          s.labs['2-2'].config.wireCompass.placement =
            s.labs['2-2'].config.wireCompass.placement === 'above' ? 'below' : 'above';
        });
      },
    },
    {
      id: 'w22-wire',
      label: '長直導線與視角設定（點擊切換南北／東西向或垂直穿板 ⊙／⊗ 視角）',
      svgRect: { x: compassX - 48, y: compassY - 48, width: 96, height: 96 },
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
                    text: '桌面視角（實驗 2-1）',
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
                label: '磁針位置與導線方向',
                options: [
                  {
                    text: c.wireCompass.placement === 'above' ? '移至導線下方' : '移至導線上方',
                    onClick: () => store.update((s) => {
                      s.labs['2-2'].config.wireCompass.placement =
                        s.labs['2-2'].config.wireCompass.placement === 'above' ? 'below' : 'above';
                    }),
                  },
                  {
                    text: c.wireOrientation === 'NS' ? '改東西向（例題 2-3）' : '改南北向（實驗 2-1）',
                    onClick: () => store.update((s) => {
                      s.labs['2-2'].config.wireOrientation = s.labs['2-2'].config.wireOrientation === 'NS' ? 'EW' : 'NS';
                    }),
                  },
                ],
              },
              {
                label: '地球磁場',
                options: [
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
  ]);

  return {
    badge: res.status === STATUS.STOPPED ? '斷路' : res.status === STATUS.ZERO ? '零值' : '通電中',
    status: res.status,
    text: res.reason,
  };
}

function renderCrossSectionWire({ lab, cfg, res, svgEl, hitLayer, popover, store }) {
  const cx = 440;
  const cy = 225;
  const radii = [56, 100, 146, 192];

  let ringsSvg = '';
  if (res.circuitActive) {
    const ccw = res.concentricSense > 0;
    for (const r of radii) {
      ringsSvg += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#7c3aed" stroke-width="1.8" opacity="${(1.15 - r / 260).toFixed(2)}" />`;
      // Place 4 crisp tangent arrowheads along each concentric circle
      for (const deg of [0, 90, 180, 270]) {
        const rad = (deg * Math.PI) / 180;
        const ax = cx + r * Math.cos(rad);
        const ay = cy + r * Math.sin(rad);
        // In SVG (y-down), CCW is decreasing angle (-90 deg tangent), CW is +90 deg tangent
        const rotDeg = ccw ? deg - 90 : deg + 90;
        ringsSvg += `<polygon points="6.5,0 -3.5,-4 -3.5,4" fill="#7c3aed" transform="translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${rotDeg})" />`;
      }
    }
  }

  // Draggable probe compass
  const probeSp = worldToSvg(cfg.wireCompass.x, cfg.wireCompass.y, { x: cx, y: cy }, SCALE);
  const probeAngleSvg = res.fieldAngleRad === null ? 0 : worldVecToSvgDeg(res.bNet.x, res.bNet.y);

  // 4 fixed reference compasses (N, E, S, W at r=2.3)
  const fixedPts = [
    { x: 0, y: 2.6 },
    { x: 0, y: -2.6 },
    { x: -2.6, y: 0 },
  ];
  const fixedCompasses = fixedPts
    .map((pt) => {
      const f = res.wireFieldAt(pt.x, pt.y, 0);
      const sp = worldToSvg(pt.x, pt.y, { x: cx, y: cy }, SCALE);
      const ang = f.magnitude < 0.04 ? 0 : worldVecToSvgDeg(f.bx, f.by);
      return renderCompass(sp.x, sp.y, 22, ang, { indeterminate: f.magnitude < 0.04, showRose: false });
    })
    .join('');

  svgEl.innerHTML = `
    ${svgDefs()}
    <!-- Cardboard square -->
    <rect x="210" y="20" width="460" height="410" rx="18" fill="#fefce8" stroke="#cbd5e1" stroke-width="2" />
    <text x="230" y="45" font-size="12.5" font-weight="700" fill="#475569">垂直穿板視角（課本圖 2-13）</text>
    ${ringsSvg}
    ${fixedCompasses}
    ${renderCompass(probeSp.x, probeSp.y, 26, probeAngleSvg, {
      indeterminate: res.compassIndeterminate,
      label: '可拖磁針',
      showRose: false,
    })}
    <!-- Central wire symbol ⊙ / ⊗ -->
    <g filter="url(#soft-shadow)">
      ${
        res.circuitActive
          ? renderOutInSymbol(cx, cy, 20, cfg.wirePolarity > 0 ? 'out' : 'in', '#059669')
          : `<circle cx="${cx}" cy="${cy}" r="20" fill="#ffffff" stroke="#94a3b8" stroke-width="2.4" />
             <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">斷路</text>`
      }
    </g>
    <text x="${cx}" y="${cy + 36}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">
      ${!res.circuitActive ? '點擊中央導線通電' : cfg.wirePolarity > 0 ? '⊙ 電流流出紙面' : '⊗ 電流流入紙面'}
    </text>

    <!-- Readout Card -->
    <g transform="translate(692, 60)">
      <rect x="0" y="0" width="172" height="148" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="23" font-size="12.5" font-weight="700" fill="#0f172a">安培定律 B ∝ I / r</text>
      <text x="12" y="48" font-size="12" fill="#334155">電流 I：${res.currentMag.toFixed(1)} A</text>
      <text x="12" y="70" font-size="12" fill="#334155">探測距離 r：${res.bWire.r.toFixed(2)}</text>
      <text x="12" y="92" font-size="12" fill="#7c3aed">該處場強 B：${res.bWire.magnitude.toFixed(2)}</text>
      <text x="12" y="116" font-size="11.5" fill="#475569">⊙ 流出紙面 → 逆時針</text>
      <text x="12" y="135" font-size="11.5" fill="#475569">⊗ 流入紙面 → 順時針</text>
    </g>

    ${renderSwitch(105, 225, cfg.wireSwitchClosed, cfg.wireSwitchClosed ? '開關：通路' : '開關：斷路')}
    <text x="16" y="448" font-size="12" fill="#64748b">提示：點中央導線可切換 ⊙／⊗ 與電池顆數或切回桌面視角；拖曳可拖磁針觀察 B 隨距離 r 反比變化</text>
  `;

  hitLayer.setTargets([
    {
      id: 'w22-cs-switch',
      label: '開關（點擊通斷電流）',
      svgRect: { x: 69, y: 201, width: 72, height: 48 },
      zIndex: 4,
      onTap: () => store.update((s) => { s.labs['2-2'].config.wireSwitchClosed = !s.labs['2-2'].config.wireSwitchClosed; }),
    },
    {
      id: 'w22-cs-center',
      label: '中央穿板導線（點擊切換 ⊙／⊗、電流大小或返回桌面視角）',
      svgRect: { x: cx - 28, y: cy - 28, width: 56, height: 56 },
      zIndex: 5,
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
                    text: '回到桌面視角（實驗 2-1）',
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
    {
      id: 'w22-cs-compass',
      label: '可拖磁針（拖曳改變與導線距離 r）',
      svgRect: { x: probeSp.x - 28, y: probeSp.y - 28, width: 56, height: 56 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ x: cfg.wireCompass.x, y: cfg.wireCompass.y }),
      onDragMove: (svgPt, startSvg, snap) => {
        const wNow = svgToWorld(svgPt.x, svgPt.y, { x: cx, y: cy }, SCALE);
        const wStart = svgToWorld(startSvg.x, startSvg.y, { x: cx, y: cy }, SCALE);
        store.update((s) => {
          let nx = clamp(snap.x + (wNow.x - wStart.x), -4.6, 4.6);
          let ny = clamp(snap.y + (wNow.y - wStart.y), -4.0, 4.0);
          if (Math.hypot(nx, ny) < 0.9) {
            const ang = Math.atan2(ny || 0.01, nx || 1);
            nx = Math.cos(ang) * 0.9;
            ny = Math.sin(ang) * 0.9;
          }
          s.labs['2-2'].config.wireCompass.x = nx;
          s.labs['2-2'].config.wireCompass.y = ny;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          s.labs['2-2'].config.wireCompass.x = snap.x;
          s.labs['2-2'].config.wireCompass.y = snap.y;
        });
      },
    },
  ]);

  return {
    badge: res.status === STATUS.STOPPED ? '斷路' : res.status === STATUS.ZERO ? '零值' : '同心圓磁場',
    status: res.status,
    text: res.reason,
  };
}

/**
 * Draw true front/back helix loops of a solenoid so winding chirality is visually unambiguous.
 */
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
      // Back goes bottom-left -> top-mid behind core; Front goes top-mid -> bottom-right in front of core
      backLoops += `<path d="M ${x0.toFixed(1)} ${(cy + radiusPx).toFixed(1)} C ${(x0 - 4).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${(xm + 4).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${xm.toFixed(1)} ${(cy - radiusPx).toFixed(1)}" fill="none" stroke="#92400e" stroke-width="4" opacity="0.55" />`;
      frontLoops += `<path d="M ${xm.toFixed(1)} ${(cy - radiusPx).toFixed(1)} C ${(xm + 8).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${(x1 + 4).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${x1.toFixed(1)} ${(cy + radiusPx).toFixed(1)}" fill="none" stroke="#d97706" stroke-width="5" stroke-linecap="round" />`;
    } else {
      // Back goes top-left -> bottom-mid behind core; Front goes bottom-mid -> top-right in front of core
      backLoops += `<path d="M ${x0.toFixed(1)} ${(cy - radiusPx).toFixed(1)} C ${(x0 - 4).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${(xm + 4).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${xm.toFixed(1)} ${(cy + radiusPx).toFixed(1)}" fill="none" stroke="#92400e" stroke-width="4" opacity="0.55" />`;
      frontLoops += `<path d="M ${xm.toFixed(1)} ${(cy + radiusPx).toFixed(1)} C ${(xm + 8).toFixed(1)} ${(cy + radiusPx).toFixed(1)}, ${(x1 + 4).toFixed(1)} ${(cy - radiusPx).toFixed(1)}, ${x1.toFixed(1)} ${(cy - radiusPx).toFixed(1)}" fill="none" stroke="#d97706" stroke-width="5" stroke-linecap="round" />`;
    }

    // Crisp current arrow on every 2nd front turn when active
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
    compass: cfg.solCompass,
    earthFieldEnabled: cfg.solEarthEnabled,
  });

  const sol = res.solenoid;
  const cx = 390;
  const cy = 200;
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

  // Iron core visual (draggable horizontally)
  const coreSvgX = cx + cfg.coreX * SCALE;
  const coreW = 4.2 * SCALE;
  const coreH = 38;
  const coreFill = sol.ironCoreMagnetized ? '#64748b' : '#94a3b8';

  // Internal uniform field lines & external dipole arcs when energized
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
    // Outer return loops (N -> S outside)
    for (const arcH of [85, 130]) {
      const sx = sol.axisSign > 0 ? cx + lenPx / 2 : cx - lenPx / 2;
      const ex = sol.axisSign > 0 ? cx - lenPx / 2 : cx + lenPx / 2;
      fieldSvg += `
        <path d="M ${sx} ${cy - 18} C ${sx + sol.axisSign * 65} ${cy - arcH}, ${ex - sol.axisSign * 65} ${cy - arcH}, ${ex} ${cy - 18}" fill="none" stroke="#7c3aed" stroke-width="1.6" opacity="0.55" marker-mid="url(#arrow-b)" />
        <path d="M ${sx} ${cy + 18} C ${sx + sol.axisSign * 65} ${cy + arcH}, ${ex - sol.axisSign * 65} ${cy + arcH}, ${ex} ${cy + 18}" fill="none" stroke="#7c3aed" stroke-width="1.6" opacity="0.55" />
      `;
    }
  }

  // Pole badges on solenoid ends
  const poleBadges = sol.active
    ? `
      <circle cx="${(cx - lenPx / 2 - 22).toFixed(1)}" cy="${cy - 44}" r="16" fill="${sol.leftPole === 'N' ? '#dc2626' : '#2563eb'}" />
      <text x="${(cx - lenPx / 2 - 22).toFixed(1)}" y="${cy - 38}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${sol.leftPole}</text>
      <circle cx="${(cx + lenPx / 2 + 22).toFixed(1)}" cy="${cy - 44}" r="16" fill="${sol.rightPole === 'N' ? '#dc2626' : '#2563eb'}" />
      <text x="${(cx + lenPx / 2 + 22).toFixed(1)}" y="${cy - 38}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${sol.rightPole}</text>
    `
    : '';

  // Circuit wires below solenoid
  const battX = cx - 70;
  const battY = 365;
  const swX = cx + 80;
  const swY = 365;
  const leadL = cx - lenPx / 2;
  const leadR = cx + lenPx / 2;
  const leadY = cfg.solWinding === 'front-down' ? cy + radPx : cy - radPx;
  const wireD = `M ${battX - 46} ${battY} L ${leadL} ${battY} L ${leadL} ${leadY} M ${leadR} ${cy + (cfg.solWinding === 'front-down' ? radPx : -radPx)} L ${leadR} ${battY} L ${swX + 20} ${battY} M ${swX - 20} ${battY} L ${battX + 46} ${battY}`;

  // Draggable compass
  const compSp = worldToSvg(cfg.solCompass.x, cfg.solCompass.y, { x: cx, y: cy }, SCALE);
  const compField = res.compass.field;
  const compAng = compField.angleRad === null ? 0 : worldVecToSvgDeg(compField.bx, compField.by);

  svgEl.innerHTML = `
    ${svgDefs()}
    <!-- Circuit leads -->
    <path d="${wireD}" fill="none" stroke="#b45309" stroke-width="4.5" stroke-linejoin="round" />
    ${renderCurrentFlowPath(wireD, sol.active, lab.progress.flowPhase, {
      showElectron: showE,
      reverse: cfg.solPolarity < 0,
    })}

    <!-- Solenoid glass tube + Back helix -->
    <rect x="${(cx - lenPx / 2 - 4).toFixed(1)}" y="${cy - radPx + 4}" width="${(lenPx + 8).toFixed(1)}" height="${(radPx - 4) * 2}" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" opacity="0.8" />
    ${backLoops}

    <!-- Draggable Soft Iron Core (sits INSIDE helix between back and front loops!) -->
    <g filter="url(#soft-shadow)">
      <rect x="${(coreSvgX - coreW / 2).toFixed(1)}" y="${cy - coreH / 2}" width="${coreW.toFixed(1)}" height="${coreH}" rx="7" fill="${coreFill}" stroke="#334155" stroke-width="2" />
      <text x="${coreSvgX.toFixed(1)}" y="${cy + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="#ffffff">
        軟鐵芯 ${sol.ironCoreMagnetized ? '（已磁化）' : '（左右拖曳）'}
      </text>
    </g>

    <!-- Front helix + Field lines -->
    ${frontLoops}
    ${fieldSvg}
    ${poleBadges}

    <!-- Battery & Switch -->
    ${renderBattery(battX, battY, cfg.solCells, -cfg.solPolarity, { label: `電池 (${cfg.solCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.solSwitchClosed)}

    <!-- Draggable Compass -->
    ${renderCompass(compSp.x, compSp.y, 26, compAng, {
      indeterminate: compField.status === STATUS.ZERO,
      label: '磁針',
      showRose: false,
    })}

    <!-- Parameter Readout Card -->
    <g transform="translate(675, 22)">
      <rect x="0" y="0" width="188" height="134" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="22" font-size="12.5" font-weight="700" fill="#0f172a">電磁鐵參數</text>
      <text x="12" y="44" font-size="12" fill="#334155">電流 I：${sol.currentMag.toFixed(1)} A（示意）</text>
      <text x="12" y="64" font-size="12" fill="#334155">單位長度匝數 n：${sol.turnDensity.toFixed(1)}</text>
      <text x="12" y="84" font-size="12" fill="#334155">鐵芯插入：${Math.round(res.coreInsertion * 100)}%</text>
      <text x="12" y="106" font-size="12.5" font-weight="700" fill="#7c3aed">管內場強 B：${sol.internalFieldMag.toFixed(2)}</text>
      <text x="12" y="124" font-size="11" fill="#64748b">點線圈可切「雙線圈例題 2-4」</text>
    </g>

    <text x="16" y="446" font-size="12" fill="#64748b">提示：直接左右拖曳「軟鐵芯」插入線圈；點線圈改匝數密度 n、繞向或切換雙線圈對照；點電池／開關改電流</text>
  `;

  hitLayer.setTargets([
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
                    text: '前方往下繞（圖 2-19）',
                    active: c.solWinding === 'front-down',
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solWinding = 'front-down'; }),
                  },
                  {
                    text: '前方往上繞（反向繞）',
                    active: c.solWinding === 'front-up',
                    onClick: () => store.update((s) => { s.labs['2-2'].config.solWinding = 'front-up'; }),
                  },
                ],
              },
              {
                label: '實驗模式',
                options: [
                  {
                    text: '切換至雙線圈對照（例題 2-4）',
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
          s.labs['2-2'].config.coreX = clamp(snap.coreX + dxW, -5.2, 6.2);
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => { s.labs['2-2'].config.coreX = snap.coreX; });
      },
      onKeyNudge: (dx) => {
        store.update((s) => {
          s.labs['2-2'].config.coreX = clamp(s.labs['2-2'].config.coreX + dx, -5.2, 6.2);
        });
      },
      onTap: () => {
        store.update((s) => {
          s.labs['2-2'].config.coreX = Math.abs(s.labs['2-2'].config.coreX) < 1.0 ? 5.0 : 0;
        });
      },
    },
    {
      id: 's22-compass',
      label: '磁針（拖曳探測螺線管周圍磁場方向）',
      svgRect: { x: compSp.x - 28, y: compSp.y - 28, width: 56, height: 56 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ x: cfg.solCompass.x, y: cfg.solCompass.y }),
      onDragMove: (svgPt, startSvg, snap) => {
        const wNow = svgToWorld(svgPt.x, svgPt.y, { x: cx, y: cy }, SCALE);
        const wStart = svgToWorld(startSvg.x, startSvg.y, { x: cx, y: cy }, SCALE);
        store.update((s) => {
          s.labs['2-2'].config.solCompass.x = clamp(snap.x + (wNow.x - wStart.x), -7.5, 9.5);
          s.labs['2-2'].config.solCompass.y = clamp(snap.y + (wNow.y - wStart.y), -4.0, 3.6);
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          s.labs['2-2'].config.solCompass.x = snap.x;
          s.labs['2-2'].config.solCompass.y = snap.y;
        });
      },
    },
  ]);

  return {
    badge: res.status === STATUS.STOPPED ? '斷路' : res.status === STATUS.ZERO ? '零值' : '電磁鐵通電',
    status: res.status,
    text: res.reason,
  };
}

function renderDualSolenoidView({ state, cfg, svgEl, hitLayer, popover, store }) {
  const showE = state.viewOpts.showElectronFlow;
  const res = evaluateSolenoidScene({
    solenoidMode: 'dual',
    leftSwitchClosed: cfg.leftSwitchClosed,
    rightSwitchClosed: cfg.rightSwitchClosed,
    leftPolarity: cfg.leftPolarity,
    rightPolarity: cfg.rightPolarity,
    leftWinding: cfg.leftWinding,
    rightWinding: cfg.rightWinding,
    batteryCells: cfg.solCells,
    earthFieldEnabled: false,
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
      const ang = p.field.angleRad === null ? 0 : worldVecToSvgDeg(p.field.bx, p.field.by);
      return renderCompass(sp.x, sp.y, 26, ang, {
        indeterminate: p.field.status === STATUS.ZERO,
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

  svgEl.innerHTML = `
    ${svgDefs()}
    <text x="20" y="34" font-size="13.5" font-weight="700" fill="#0f172a">雙線圈磁場疊加（對應課本 p.51 例題 2-4）</text>
    ${leftHelix.backLoops}${leftHelix.frontLoops}${polesTag(leftSol, lx)}
    ${rightHelix.backLoops}${rightHelix.frontLoops}${polesTag(rightSol, rx)}
    ${probesSvg}
    ${renderSwitch(lx, 320, cfg.leftSwitchClosed, cfg.leftSwitchClosed ? 'S1 通路' : 'S1 斷路')}
    ${renderSwitch(rx, 320, cfg.rightSwitchClosed, cfg.rightSwitchClosed ? 'S2 通路' : 'S2 斷路')}
    <rect x="690" y="16" width="170" height="36" rx="9" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.4" />
    <text x="775" y="39" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1d4ed8">← 回單一電磁鐵</text>
    <text x="16" y="446" font-size="12" fill="#64748b">提示：點 S1／S2 獨立通斷；點左／右線圈可反接極性，觀察甲、乙、丙三磁針偏轉與磁力強弱變化</text>
  `;

  hitLayer.setTargets([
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
  ]);

  return {
    badge: res.status === STATUS.STOPPED ? '斷路' : '雙線圈疊加',
    status: res.status,
    text: res.reason,
  };
}

export const view22CurrentMag = {
  id: '2-2',
  subModes: [
    { id: 'wire', label: '長直導線（實驗 2-1）' },
    { id: 'solenoid', label: '螺線形線圈與電磁鐵' },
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
    <h3>2-2 電流的磁效應（教材 p.45–51）</h3>
    <ul>
      <li><strong>實驗 2-1 載流長直導線</strong>：通電導線在周圍建立磁場，強弱與電流 <code>I</code> 成正比、與距離 <code>r</code> 成反比。磁針在導線上／下方偏轉方向相反。</li>
      <li><strong>安培右手定則（長直導線）</strong>：右手大拇指指電流方向，彎曲四指即為同心圓磁場方向（<code>⊙</code> 流出紙面為逆時針，<code>⊗</code> 流入紙面為順時針）。</li>
      <li><strong>載流螺線形線圈與電磁鐵</strong>：右手四指沿電流彎曲，大拇指指管內磁場方向（指向 N 極）。增強方式：加大電流 <code>I</code>、增加<strong>單位長度匝數 <code>n = N/L</code></strong>、插入軟鐵芯。斷電時軟鐵芯磁性立即消失。</li>
    </ul>
    <div class="drawer-note">模型界線：斷路時導線磁場為 0，但地磁（若開啟）仍使磁針指向北方；鐵芯採線性增幅示意，未建構磁飽和與磁滯曲線。</div>
  `,
};
