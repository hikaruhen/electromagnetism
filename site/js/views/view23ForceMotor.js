import { clamp } from '../core/coords.js';
import {
  evaluateDcMotor,
  evaluateRailWire,
  stepDcMotor,
  stepRailWire,
} from '../physics/lorentzAndMotor.js';
import { FORCE_MOTOR_CONSTANTS as FMC, STATUS } from '../physics/constants.js';
import {
  createRightHandHitTarget,
  renderFloatingRightHandOpenPalm,
} from '../ui/rightHandAid.js';
import {
  renderBattery,
  renderCurrentFlowPath,
  renderOutInSymbol,
  renderSwitch,
  svgDefs,
} from '../ui/svgPrimitives.js';

function renderRailSubMode({ state, lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const prog = lab.progress;
  const showE = state.viewOpts.showElectronFlow;

  const evalRes = evaluateRailWire(
    {
      switchClosed: cfg.railSwitchClosed,
      batteryCells: cfg.railCells,
      currentPolarity: cfg.railCurrentPolarity,
      fieldMode: cfg.railFieldMode,
    },
    prog
  );

  // Rail coordinates
  const railCenterX = 430;
  const railTopY = 148;
  const railBotY = 262;
  const railHalfW = 215;
  const rodSvgX = railCenterX + (prog.rodX / FMC.RAIL_LIMIT_X) * (railHalfW - 35);
  const rodCenterY = (railTopY + railBotY) / 2;

  const battX = 110;
  const battY = 205;
  const swX = 195;
  const swY = 345;

  // Circuit path connecting battery -> rails -> moving short rod -> return rail -> switch
  const circuitD = `M ${battX} ${battY - 46} L ${battX} ${railTopY} L ${rodSvgX.toFixed(1)} ${railTopY} L ${rodSvgX.toFixed(1)} ${railBotY} L ${swX + 20} ${railBotY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${battX} ${swY} L ${battX} ${battY + 46}`;

  // Magnet visual under rails
  let magnetSvg = '';
  if (cfg.railFieldMode === 'parallel') {
    magnetSvg = `
      <g filter="url(#soft-shadow)">
        <rect x="${railCenterX - 42}" y="${railTopY - 48}" width="84" height="28" rx="6" fill="#2563eb" stroke="#0f172a" stroke-width="1.5" />
        <text x="${railCenterX}" y="${railTopY - 29}" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">S（後）</text>
        <rect x="${railCenterX - 42}" y="${railBotY + 20}" width="84" height="28" rx="6" fill="#dc2626" stroke="#0f172a" stroke-width="1.5" />
        <text x="${railCenterX}" y="${railBotY + 39}" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">N（前）</text>
        <line x1="${railCenterX - 20}" y1="${railBotY + 14}" x2="${railCenterX - 20}" y2="${railTopY - 12}" stroke="#7c3aed" stroke-width="2.2" marker-end="url(#arrow-b)" opacity="0.7" />
        <line x1="${railCenterX + 20}" y1="${railBotY + 14}" x2="${railCenterX + 20}" y2="${railTopY - 12}" stroke="#7c3aed" stroke-width="2.2" marker-end="url(#arrow-b)" opacity="0.7" />
      </g>
    `;
  } else {
    const isUp = cfg.railFieldMode === 'up';
    const topFill = isUp ? '#dc2626' : '#2563eb';
    const topLbl = isUp ? 'N 極朝上' : 'S 極朝上';
    magnetSvg = `
      <g filter="url(#soft-shadow)">
        <circle cx="${railCenterX}" cy="${rodCenterY}" r="54" fill="${topFill}" opacity="0.18" stroke="${topFill}" stroke-width="2" stroke-dasharray="5 4" />
        <circle cx="${railCenterX}" cy="${rodCenterY}" r="30" fill="${topFill}" stroke="#0f172a" stroke-width="1.8" />
        <text x="${railCenterX}" y="${rodCenterY + 5}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${topLbl}</text>
      </g>
    `;
  }

  // Attached vectors on the moving short copper rod (honest pixel length proportional to |F|)
  let vectorsSvg = '';
  if (evalRes.currentMag > 0) {
    const iy1 = cfg.railCurrentPolarity < 0 ? rodCenterY - 34 : rodCenterY + 34;
    const iy2 = cfg.railCurrentPolarity < 0 ? rodCenterY + 34 : rodCenterY - 34;
    vectorsSvg += `
      <line x1="${(rodSvgX + 14).toFixed(1)}" y1="${iy1}" x2="${(rodSvgX + 14).toFixed(1)}" y2="${iy2}" stroke="#059669" stroke-width="3.2" marker-end="url(#arrow-i)" />
      <text x="${(rodSvgX + 28).toFixed(1)}" y="${rodCenterY + 4}" font-size="13" font-weight="800" fill="#059669">I</text>
    `;
  }
  // B indicator cleanly below force line so it never overlaps 受力 F text
  if (cfg.railFieldMode !== 'parallel') {
    vectorsSvg += renderOutInSymbol(rodSvgX - 24, rodCenterY + 34, 11, cfg.railFieldMode === 'up' ? 'out' : 'in', '#7c3aed');
    vectorsSvg += `<text x="${(rodSvgX - 42).toFixed(1)}" y="${rodCenterY + 38}" font-size="12" font-weight="800" fill="#7c3aed">B</text>`;
  }
  // Force F arrow attached to rod center! (Min visible 54px when active, scaled up to 110px for 3 cells)
  if (evalRes.forceMag > 0) {
    const fLen = clamp(32 + evalRes.forceMag * 10, 48, 116);
    const fx2 = rodSvgX + evalRes.forceDirX * fLen;
    vectorsSvg += `
      <line x1="${rodSvgX.toFixed(1)}" y1="${rodCenterY}" x2="${fx2.toFixed(1)}" y2="${rodCenterY}" stroke="#ea580c" stroke-width="5" stroke-linecap="round" marker-end="url(#arrow-f)" />
      <text x="${((rodSvgX + fx2) / 2).toFixed(1)}" y="${rodCenterY - 14}" text-anchor="middle" font-size="14" font-weight="800" fill="#ea580c">受力 F</text>
    `;
  }

  const showHand = state.viewOpts.showRightHandAid;

  svgEl.innerHTML = `
    ${svgDefs()}
    <!-- Transparent acrylic tray -->
    <rect x="${railCenterX - railHalfW - 22}" y="${railTopY - 56}" width="${(railHalfW + 22) * 2}" height="${railBotY - railTopY + 112}" rx="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" />
    <!-- Origin dashed marker (原銅線位置) -->
    <line x1="${railCenterX}" y1="${railTopY - 14}" x2="${railCenterX}" y2="${railBotY + 14}" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 4" />
    <text x="${railCenterX}" y="${railTopY - 18}" text-anchor="middle" font-size="11" fill="#64748b">中央原位</text>

    ${magnetSvg}

    <!-- Parallel long copper rails -->
    <line x1="${railCenterX - railHalfW}" y1="${railTopY}" x2="${railCenterX + railHalfW}" y2="${railTopY}" stroke="url(#copper-grad)" stroke-width="8" stroke-linecap="round" />
    <line x1="${railCenterX - railHalfW}" y1="${railBotY}" x2="${railCenterX + railHalfW}" y2="${railBotY}" stroke="url(#copper-grad)" stroke-width="8" stroke-linecap="round" />

    <!-- Circuit leads + flow -->
    <path d="${circuitD}" fill="none" stroke="#b45309" stroke-width="4" stroke-linejoin="round" />
    ${renderCurrentFlowPath(circuitD, evalRes.currentMag > 0, prog.flowPhase, {
      showElectron: showE,
      reverse: cfg.railCurrentPolarity > 0,
    })}

    <!-- Movable Short Copper Rod -->
    <g filter="url(#soft-shadow)">
      <rect x="${(rodSvgX - 6).toFixed(1)}" y="${railTopY - 16}" width="12" height="${railBotY - railTopY + 32}" rx="6" fill="url(#copper-grad)" stroke="#78350f" stroke-width="1.8" />
    </g>

    ${vectorsSvg}
    ${renderBattery(battX, battY, cfg.railCells, -cfg.railCurrentPolarity, { vertical: true, label: `電池 (${cfg.railCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.railSwitchClosed)}

    <!-- Right-hand Open Palm Summary Card -->
    <g transform="translate(690, 20)">
      <rect x="0" y="0" width="174" height="152" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="22" font-size="12.5" font-weight="700" fill="#0f172a">右手開掌定則讀值</text>
      <text x="12" y="44" font-size="11.5" fill="#059669">● 拇指：電流 I（${evalRes.currentMag === 0 ? '0' : cfg.railCurrentPolarity < 0 ? '後→前' : '前→後'}）</text>
      <text x="12" y="64" font-size="11.5" fill="#7c3aed">● 四指：磁場 B</text>
      <text x="20" y="81" font-size="11" fill="#7c3aed">${evalRes.bLabel}</text>
      <text x="12" y="103" font-size="12" font-weight="700" fill="#ea580c">● 掌心：受力 F</text>
      <text x="20" y="121" font-size="11.5" font-weight="700" fill="#0f172a">
        ${evalRes.forceDirX === 0 ? '0（不受力）' : evalRes.forceDirX < 0 ? '← 向左' : '向右 →'}（|F|=${evalRes.forceMag.toFixed(1)}）
      </text>
      <text x="12" y="141" font-size="11" fill="#64748b">位置 x = ${prog.rodX.toFixed(2)}</text>
    </g>

    <!-- Draggable Floating Right-Hand Open-Palm Overlay -->
    ${
      showHand
        ? renderFloatingRightHandOpenPalm(cfg.railHandPos.x, cfg.railHandPos.y, {
            currentPolarity: cfg.railCurrentPolarity,
            fieldMode: cfg.railFieldMode,
            forceDirX: evalRes.forceDirX,
            active: evalRes.currentMag > 0,
            opacity: state.viewOpts.rightHandOpacity,
          })
        : ''
    }

    <text x="16" y="446" font-size="11.5" fill="#64748b">拖曳右手至短銅線上對照；點開關後按播放觀察滑動，點電池／磁鐵反轉方向</text>
  `;

  hitLayer.setTargets([
    {
      id: 'r23-switch',
      label: `開關（點擊切換${cfg.railSwitchClosed ? '斷路' : '通路'}）`,
      svgRect: { x: swX - 36, y: swY - 24, width: 72, height: 48 },
      zIndex: 5,
      onTap: () => store.update((s) => { s.labs['2-3'].config.railSwitchClosed = !s.labs['2-3'].config.railSwitchClosed; }),
    },
    {
      id: 'r23-battery',
      label: '電池座（點擊反接電流或調顆數）',
      svgRect: { x: battX - 30, y: battY - 52, width: 60, height: 104 },
      zIndex: 5,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-3'].config;
          return {
            id: 'pop-r23-batt',
            title: '電源設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '短銅線電流方向',
                options: [
                  {
                    text: '後 → 前',
                    active: c.railCurrentPolarity < 0,
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railCurrentPolarity = -1; }),
                  },
                  {
                    text: '前 → 後',
                    active: c.railCurrentPolarity > 0,
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railCurrentPolarity = 1; }),
                  },
                ],
              },
              {
                label: '電池顆數',
                options: [0, 1, 2, 3].map((n) => ({
                  text: `${n} 顆`,
                  active: c.railCells === n,
                  onClick: () => store.update((s) => { s.labs['2-3'].config.railCells = n; }),
                })),
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
    {
      id: 'r23-magnet',
      label: '磁鐵（點擊翻轉 N／S 極或切換 I ∥ B 平行磁場）',
      svgRect: { x: railCenterX - 46, y: rodCenterY - 46, width: 92, height: 92 },
      zIndex: 3,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-3'].config;
          return {
            id: 'pop-r23-mag',
            title: '磁場方向設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '切換磁極／磁場方向',
                options: [
                  {
                    text: 'N 極朝上（B 向上 ⊙）',
                    active: c.railFieldMode === 'up',
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railFieldMode = 'up'; }),
                  },
                  {
                    text: 'S 極朝上（B 向下 ⊗）',
                    active: c.railFieldMode === 'down',
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railFieldMode = 'down'; }),
                  },
                  {
                    text: '與電流平行（I ∥ B，受力 = 0）',
                    active: c.railFieldMode === 'parallel',
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railFieldMode = 'parallel'; }),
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
      id: 'r23-rod',
      label: '短銅線（左右拖曳調整位置）',
      svgRect: { x: rodSvgX - 22, y: railTopY - 14, width: 44, height: railBotY - railTopY + 28 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ rodX: prog.rodX }),
      onDragMove: (svgPt, startSvg, snap) => {
        const dxSvg = svgPt.x - startSvg.x;
        const scaleX = FMC.RAIL_LIMIT_X / (railHalfW - 35);
        store.update((s) => {
          s.labs['2-3'].progress.rodX = clamp(snap.rodX + dxSvg * scaleX, -FMC.RAIL_LIMIT_X, FMC.RAIL_LIMIT_X);
          s.labs['2-3'].progress.rodVx = 0;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => { s.labs['2-3'].progress.rodX = snap.rodX; });
      },
      onKeyNudge: (dx) => {
        store.update((s) => {
          s.labs['2-3'].progress.rodX = clamp(s.labs['2-3'].progress.rodX + dx * 1.2, -FMC.RAIL_LIMIT_X, FMC.RAIL_LIMIT_X);
          s.labs['2-3'].progress.rodVx = 0;
        });
      },
      onTap: () => {
        store.update((s) => {
          s.labs['2-3'].progress.rodX = 0;
          s.labs['2-3'].progress.rodVx = 0;
        });
      },
    },
    ...(showHand
      ? [
          createRightHandHitTarget({
            id: 'r23-rail-hand',
            label: '右手開掌（載流導線受力）',
            pos: cfg.railHandPos,
            snapPos: { x: rodSvgX, y: rodCenterY },
            dockPos: { x: 776, y: 286 },
            setPos: (s, p) => { s.labs['2-3'].config.railHandPos = p; },
            store,
            popover,
          }),
        ]
      : []),
  ]);

  return {
    badge:
      evalRes.status === STATUS.STOPPED
        ? evalRes.atStop
          ? '已抵端點'
          : '斷路'
        : evalRes.status === STATUS.ZERO
          ? '受力為 0'
          : '受力中',
    status: evalRes.status,
    text: evalRes.reason,
  };
}

function renderMotorSubMode({ state, lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const prog = lab.progress;
  const showForces = state.viewOpts.showMotorForces;

  const ev = evaluateDcMotor(
    {
      switchClosed: cfg.motorSwitchClosed,
      batteryCells: cfg.motorCells,
      batteryPolarity: cfg.motorPolarity,
      magnetOrientation: cfg.motorMagnet,
    },
    { angleRad: prog.motorAngleRad, omega: prog.motorOmega }
  );

  const cx = 420;
  const cy = 205;
  const armR = 98;

  // Stator magnets (default S on left, N on right per Textbook p.57)
  const leftIsS = cfg.motorMagnet === 'S-N';
  const leftFill = leftIsS ? '#2563eb' : '#dc2626';
  const rightFill = leftIsS ? '#dc2626' : '#2563eb';
  const leftPole = leftIsS ? 'S' : 'N';
  const rightPole = leftIsS ? 'N' : 'S';

  // Field lines N -> S
  let bLines = '';
  const bX1 = leftIsS ? cx + 150 : cx - 150;
  const bX2 = leftIsS ? cx - 150 : cx + 150;
  for (const dy of [-52, 0, 52]) {
    bLines += `<line x1="${bX1}" y1="${cy + dy}" x2="${bX2}" y2="${cy + dy}" stroke="#7c3aed" stroke-width="1.8" stroke-dasharray="6 4" marker-end="url(#arrow-b)" opacity="0.55" />`;
  }

  // Armature A & B end-on positions (world +y is SVG -y)
  const ax = cx + ev.armAPos.x * armR;
  const ay = cy - ev.armAPos.y * armR;
  const bx = cx + ev.armBPos.x * armR;
  const by = cy - ev.armBPos.y * armR;

  // Split-ring commutator rotating with angleRad (two half-rings separated at 90° & 270°)
  const commR = 30;
  const rotSvgDeg = -(ev.angleRad * 180) / Math.PI;
  const gapDeg = FMC.MOTOR_GAP_DEG;
  const arcPath = (startDeg, endDeg) => {
    const r1 = (startDeg * Math.PI) / 180;
    const r2 = (endDeg * Math.PI) / 180;
    const x1 = commR * Math.cos(r1);
    const y1 = commR * Math.sin(r1);
    const x2 = commR * Math.cos(r2);
    const y2 = commR * Math.sin(r2);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${commR} ${commR} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };

  // Optional F arrows (Textbook Q4 p.57: hidden by default, toggleable for enrichment)
  let forceArrows = '';
  if (showForces && Math.abs(ev.armAFy) > 0.01) {
    const len = 54;
    const aDy = -Math.sign(ev.armAFy) * len;
    const bDy = -Math.sign(ev.armBFy) * len;
    forceArrows = `
      <line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${(ay + aDy).toFixed(1)}" stroke="#ea580c" stroke-width="4" marker-end="url(#arrow-f)" />
      <text x="${(ax + 14).toFixed(1)}" y="${(ay + aDy * 0.6).toFixed(1)}" font-size="13" font-weight="800" fill="#ea580c">F</text>
      <line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${(by + bDy).toFixed(1)}" stroke="#ea580c" stroke-width="4" marker-end="url(#arrow-f)" />
      <text x="${(bx + 14).toFixed(1)}" y="${(by + bDy * 0.6).toFixed(1)}" font-size="13" font-weight="800" fill="#ea580c">F</text>
    `;
  }

  // Current direction symbols on Arm A & Arm B
  const armASym =
    ev.armACurrentIntoPage === 0
      ? `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="15" fill="#fff7ed" stroke="#ea580c" stroke-width="2.5" />
         <text x="${ax.toFixed(1)}" y="${(ay + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="#c2410c">A</text>`
      : `${renderOutInSymbol(ax, ay, 15, ev.armACurrentIntoPage > 0 ? 'in' : 'out', '#059669')}
         <text x="${(ax + 20).toFixed(1)}" y="${(ay - 12).toFixed(1)}" font-size="11.5" font-weight="800" fill="#c2410c">邊A</text>`;

  const armBSym =
    ev.armBCurrentIntoPage === 0
      ? `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="15" fill="#f0fdfa" stroke="#0f766e" stroke-width="2.5" />
         <text x="${bx.toFixed(1)}" y="${(by + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="#0f766e">B</text>`
      : `${renderOutInSymbol(bx, by, 15, ev.armBCurrentIntoPage > 0 ? 'in' : 'out', '#059669')}
         <text x="${(bx + 20).toFixed(1)}" y="${(by - 12).toFixed(1)}" font-size="11.5" font-weight="800" fill="#0f766e">邊B</text>`;

  const battX = cx - 65;
  const battY = 382;
  const swX = cx + 85;
  const swY = 382;

  svgEl.innerHTML = `
    ${svgDefs()}
    <!-- Field Magnets (場磁鐵) -->
    <g filter="url(#soft-shadow)">
      <rect x="${cx - 245}" y="${cy - 86}" width="78" height="172" rx="10" fill="${leftFill}" stroke="#0f172a" stroke-width="1.8" />
      <text x="${cx - 206}" y="${cy + 10}" text-anchor="middle" font-size="28" font-weight="800" fill="#fff">${leftPole}</text>
      <rect x="${cx + 167}" y="${cy - 86}" width="78" height="172" rx="10" fill="${rightFill}" stroke="#0f172a" stroke-width="1.8" />
      <text x="${cx + 206}" y="${cy + 10}" text-anchor="middle" font-size="28" font-weight="800" fill="#fff">${rightPole}</text>
      <text x="${cx - 206}" y="${cy - 96}" text-anchor="middle" font-size="12" font-weight="700" fill="#475569">場磁鐵</text>
    </g>

    ${bLines}

    <!-- Armature coil bar connecting Arm A & Arm B -->
    <line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#f59e0b" stroke-width="9" stroke-linecap="round" />

    <!-- Split-ring Commutator (半圓形集電環) rotating with armature -->
    <g transform="translate(${cx}, ${cy}) rotate(${rotSvgDeg.toFixed(1)})">
      <path d="${arcPath(-90 + gapDeg, 90 - gapDeg)}" fill="none" stroke="#ea580c" stroke-width="8" stroke-linecap="butt" />
      <path d="${arcPath(90 + gapDeg, 270 - gapDeg)}" fill="none" stroke="#0d9488" stroke-width="8" stroke-linecap="butt" />
      <circle cx="0" cy="0" r="8" fill="#475569" />
    </g>

    <!-- Fixed Brushes (電刷) -->
    <rect x="${cx - commR - 18}" y="${cy - 8}" width="15" height="16" rx="2" fill="#334155" stroke="#0f172a" stroke-width="1.2" />
    <rect x="${cx + commR + 3}" y="${cy - 8}" width="15" height="16" rx="2" fill="#334155" stroke="#0f172a" stroke-width="1.2" />
    <text x="${cx - commR - 10}" y="${cy + 24}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">電刷</text>
    <text x="${cx + commR + 10}" y="${cy + 24}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">電刷</text>

    <!-- Brush leads to Battery & Switch -->
    <path d="M ${cx - commR - 18} ${cy} L ${cx - commR - 36} ${cy} L ${cx - commR - 36} ${battY} L ${battX - 46} ${battY}" fill="none" stroke="#475569" stroke-width="3.2" stroke-linejoin="round" />
    <path d="M ${cx + commR + 18} ${cy} L ${cx + commR + 36} ${cy} L ${cx + commR + 36} ${swY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${battX + 46} ${battY}" fill="none" stroke="#475569" stroke-width="3.2" stroke-linejoin="round" />

    ${armASym}
    ${armBSym}
    ${forceArrows}

    ${renderBattery(battX, battY, cfg.motorCells, cfg.motorPolarity, { label: `直流電源 (${cfg.motorCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.motorSwitchClosed)}

    <!-- Status / Angle Readout Card -->
    <g transform="translate(686, 48)">
      <rect x="0" y="0" width="178" height="186" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="24" font-size="13" font-weight="700" fill="#0f172a">直流電動機狀態</text>
      <text x="12" y="48" font-size="12" fill="#334155">線圈角度：${ev.angleDeg.toFixed(0)}°</text>
      <text x="12" y="70" font-size="12" fill="#334155">角速度 ω：${ev.omega.toFixed(2)} rad/s</text>
      <text x="12" y="92" font-size="12" fill="#059669">集電環：${ev.inGap ? '位於 90° 斷口' : ev.commutatorState === 'commutated' ? '已換向（電流反轉）' : '正向接觸'}</text>
      <text x="12" y="114" font-size="12" fill="#7c3aed">磁力矩 τ：${ev.torque.toFixed(2)}</text>
      <text x="12" y="140" font-size="11.5" fill="#475569">⊙ 電流出紙面</text>
      <text x="12" y="158" font-size="11.5" fill="#475569">⊗ 電流入紙面</text>
      <text x="12" y="176" font-size="11" fill="#64748b">拖曳線圈可測 0°／90° 位置</text>
    </g>

    <text x="16" y="446" font-size="11.5" fill="#64748b">點開關後按播放；拖動電樞可測 90° 斷口，點場磁鐵或電源反轉轉向</text>
  `;

  hitLayer.setTargets([
    {
      id: 'm23-switch',
      label: `電動機開關（點擊切換${cfg.motorSwitchClosed ? '斷路' : '通路'}）`,
      svgRect: { x: swX - 36, y: swY - 24, width: 72, height: 48 },
      zIndex: 5,
      onTap: () => store.update((s) => { s.labs['2-3'].config.motorSwitchClosed = !s.labs['2-3'].config.motorSwitchClosed; }),
    },
    {
      id: 'm23-battery',
      label: '直流電源（點擊反接正負極或調顆數）',
      svgRect: { x: battX - 52, y: battY - 26, width: 104, height: 52 },
      zIndex: 5,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-3'].config;
          return {
            id: 'pop-m23-batt',
            title: '電動機電源設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '電源極性',
                options: [
                  {
                    text: '右電刷 ＋',
                    active: c.motorPolarity > 0,
                    onClick: () => store.update((s) => { s.labs['2-3'].config.motorPolarity = 1; }),
                  },
                  {
                    text: '左電刷 ＋',
                    active: c.motorPolarity < 0,
                    onClick: () => store.update((s) => { s.labs['2-3'].config.motorPolarity = -1; }),
                  },
                ],
              },
              {
                label: '電池顆數',
                options: [0, 1, 2, 3].map((n) => ({
                  text: `${n} 顆`,
                  active: c.motorCells === n,
                  onClick: () => store.update((s) => { s.labs['2-3'].config.motorCells = n; }),
                })),
              },
            ],
          };
        };
        popover.open(el, buildSpec());
      },
    },
    {
      id: 'm23-magnet',
      label: '場磁鐵（點擊互換 N／S 極）',
      svgRect: { x: cx - 245, y: cy - 86, width: 78, height: 172 },
      zIndex: 3,
      onTap: () =>
        store.update((s) => {
          s.labs['2-3'].config.motorMagnet = s.labs['2-3'].config.motorMagnet === 'S-N' ? 'N-S' : 'S-N';
        }),
    },
    {
      id: 'm23-armature',
      label: '電樞線圈（拖曳旋轉角度，或點擊跳至 0° 水平／90° 垂直斷口）',
      svgRect: { x: ax - 26, y: ay - 26, width: 52, height: 52 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ angleRad: prog.motorAngleRad }),
      onDragMove: (svgPt) => {
        const nextAngle = Math.atan2(-(svgPt.y - cy), svgPt.x - cx);
        store.update((s) => {
          s.labs['2-3'].progress.motorAngleRad = nextAngle;
          s.labs['2-3'].progress.motorOmega = 0;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => { s.labs['2-3'].progress.motorAngleRad = snap.angleRad; });
      },
      onTap: (el) => {
        const buildSpec = () => ({
          id: 'pop-m23-arm',
          title: '電樞位置與輕推',
          rebuild: buildSpec,
          groups: [
            {
              label: '快速定位觀察',
              options: [
                {
                  text: '0° 水平（力矩最大）',
                  closeAfter: true,
                  onClick: () => store.update((s) => { s.labs['2-3'].progress.motorAngleRad = 0; s.labs['2-3'].progress.motorOmega = 0; }),
                },
                {
                  text: '90° 垂直斷口（力矩=0）',
                  closeAfter: true,
                  onClick: () => store.update((s) => { s.labs['2-3'].progress.motorAngleRad = Math.PI / 2; s.labs['2-3'].progress.motorOmega = 0; }),
                },
                {
                  text: '輕推啟動（賦予初速）',
                  closeAfter: true,
                  onClick: () => store.update((s) => { s.labs['2-3'].progress.motorOmega = 2.4; }),
                },
              ],
            },
          ],
        });
        popover.open(el, buildSpec());
      },
    },
  ]);

  return {
    badge: ev.status === STATUS.STOPPED ? '靜止' : ev.status === STATUS.ZERO ? '力矩為 0' : '運轉中',
    status: ev.status,
    text: ev.reason,
  };
}

export const view23ForceMotor = {
  id: '2-3',
  subModes: [
    { id: 'rail', label: '載流導線受力' },
    { id: 'motor', label: '直流電動機' },
  ],
  legend(state) {
    const items = [
      { color: '#059669', text: '電流 I' },
      { color: '#7c3aed', text: '磁場 B' },
    ];
    if (state.labs['2-3'].subMode === 'rail' || state.viewOpts.showMotorForces) {
      items.push({ color: '#ea580c', text: '受力 F' });
    }
    return items;
  },
  usesPlayback() {
    return true;
  },
  step(state, dt) {
    const lab = state.labs['2-3'];
    lab.progress.flowPhase += dt;
    if (lab.subMode === 'rail') {
      const res = stepRailWire(
        {
          switchClosed: lab.config.railSwitchClosed,
          batteryCells: lab.config.railCells,
          currentPolarity: lab.config.railCurrentPolarity,
          fieldMode: lab.config.railFieldMode,
        },
        lab.progress,
        dt
      );
      lab.progress.rodX = res.progress.rodX;
      lab.progress.rodVx = res.progress.rodVx;
    } else {
      const res = stepDcMotor(
        {
          switchClosed: lab.config.motorSwitchClosed,
          batteryCells: lab.config.motorCells,
          batteryPolarity: lab.config.motorPolarity,
          magnetOrientation: lab.config.motorMagnet,
        },
        { angleRad: lab.progress.motorAngleRad, omega: lab.progress.motorOmega },
        dt
      );
      lab.progress.motorAngleRad = res.progress.angleRad;
      lab.progress.motorOmega = res.progress.omega;
    }
  },
  render(ctx) {
    const { state, canvasEl } = ctx;
    const c2d = canvasEl.getContext('2d');
    c2d.clearRect(0, 0, canvasEl.width, canvasEl.height);

    const lab = state.labs['2-3'];
    if (lab.subMode === 'motor') {
      return renderMotorSubMode({ ...ctx, lab });
    }
    return renderRailSubMode({ ...ctx, lab });
  },
  infoHtml: `
    <h3>電流與磁場的交互作用</h3>
    <ul>
      <li><strong>右手開掌定則</strong>：右手打開伸直，拇指指電流 <code>I</code>，四指指磁場 <code>B</code>，掌心向外即為導線受力 <code>F</code> 方向。電流或磁場單獨反向時受力反向；兩者同時反向則受力不變；電流與磁場平行時不受力（<code>F = 0</code>）。右手輔助可直接拖到銅線上疊合對照。</li>
      <li><strong>直流電動機</strong>：由場磁鐵、電樞、半圓形集電環（換向器）與電刷組成，將電能轉為動能。線圈每轉半圈，集電環換接電刷使線圈內電流反轉，靠慣性跨過 <code>90°</code> 垂直斷口後持續同向旋轉。</li>
    </ul>
    <div class="drawer-note">電動機預設不強制顯示受力箭頭，可於下方「檢視設定」開啟「電動機顯示受力 F」供進階對照。未建構導線通電溫升與反電動勢。</div>
  `,
};
