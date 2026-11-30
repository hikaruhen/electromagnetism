import { clamp } from '../core/coords.js';
import {
  evaluateDcMotor,
  evaluateRailWire,
  stepDcMotor,
  stepRailWire,
} from '../physics/lorentzAndMotor.js';
import { FORCE_MOTOR_CONSTANTS as FMC, STATUS } from '../physics/constants.js';
import { MAX_HANDS } from '../state/store.js';
import {
  render3DFieldLines,
  render3DSplitRingAssembly,
  render3DStatorMagnet,
  render3DWoundCoil,
} from '../ui/coil3d.js';
import {
  createRightHandHitTarget,
  renderAddHandPill,
  renderFloatingRightHandOpenPalm,
} from '../ui/rightHandAid.js';
import { getAutoOpenPalmEuler, wrapDeg } from '../ui/rightHand3d.js';
import {
  renderBattery,
  renderCurrentFlowPath,
  renderSwitch,
  svgDefs,
} from '../ui/svgPrimitives.js';

/**
 * Render 3/4 oblique Horseshoe Magnet (馬蹄形磁鐵) split into back/lower, field arrows, and upper jaw.
 */
function buildHorseshoeMagnetLayers(cx, cy, fieldMode) {
  if (fieldMode === 'parallel') {
    const backAndLower = `
      <g filter="url(#soft-shadow)">
        <path d="M ${cx - 32} ${cy - 68} L ${cx + 58} ${cy - 68} L ${cx + 46} ${cy - 44} L ${cx - 44} ${cy - 44} Z" fill="#2563eb" stroke="#0f172a" stroke-width="1.7" stroke-linejoin="round" />
        <text x="${cx + 8}" y="${cy - 51}" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff">S（後）</text>
        <path d="M ${cx + 54} ${cy - 66} C ${cx + 104} ${cy - 66}, ${cx + 104} ${cy + 74}, ${cx + 22} ${cy + 74} L ${cx + 10} ${cy + 50} C ${cx + 72} ${cy + 50}, ${cx + 72} ${cy - 44}, ${cx + 44} ${cy - 44} Z" fill="#64748b" stroke="#0f172a" stroke-width="1.6" />
      </g>
    `;
    const fieldArrows = `
      <g opacity="0.82">
        <line x1="${cx - 12}" y1="${cy + 46}" x2="${cx + 16}" y2="${cy - 38}" stroke="#7c3aed" stroke-width="2.4" stroke-dasharray="5 3" marker-end="url(#arrow-b)" />
        <line x1="${cx + 14}" y1="${cy + 46}" x2="${cx + 42}" y2="${cy - 38}" stroke="#7c3aed" stroke-width="2.4" stroke-dasharray="5 3" marker-end="url(#arrow-b)" />
      </g>
    `;
    const upperJaw = `
      <g filter="url(#soft-shadow)">
        <path d="M ${cx - 64} ${cy + 52} L ${cx + 26} ${cy + 52} L ${cx + 14} ${cy + 78} L ${cx - 76} ${cy + 78} Z" fill="#dc2626" stroke="#0f172a" stroke-width="1.7" stroke-linejoin="round" />
        <text x="${cx - 24}" y="${cy + 70}" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff">N（前）</text>
      </g>
    `;
    return { backAndLower, fieldArrows, upperJaw };
  }

  const isUp = fieldMode === 'up';
  const topCol = isUp ? '#2563eb' : '#dc2626';
  const topDark = isUp ? '#1d4ed8' : '#b91c1c';
  const botCol = isUp ? '#dc2626' : '#2563eb';
  const botDark = isUp ? '#b91c1c' : '#1d4ed8';
  const topLbl = isUp ? 'S' : 'N';
  const botLbl = isUp ? 'N' : 'S';

  const topY = cy - 110;
  const botY = cy + 68;

  const backAndLower = `
    <g filter="url(#soft-shadow)">
      <path d="M ${cx - 48} ${topY + 12} C ${cx - 108} ${topY + 12}, ${cx - 112} ${cy - 4}, ${cx - 110} ${cy - 2} L ${cx - 78} ${cy - 2} C ${cx - 80} ${cy - 6}, ${cx - 76} ${topY + 38}, ${cx - 48} ${topY + 38} Z" fill="${topDark}" stroke="#0f172a" stroke-width="1.6" />
      <path d="M ${cx - 110} ${cy - 2} C ${cx - 112} ${cy + 30}, ${cx - 108} ${botY + 30}, ${cx - 48} ${botY + 30} L ${cx - 48} ${botY + 4} C ${cx - 76} ${botY + 4}, ${cx - 80} ${cy + 14}, ${cx - 78} ${cy - 2} Z" fill="${botDark}" stroke="#0f172a" stroke-width="1.6" />
      <line x1="${cx - 110}" y1="${cy - 2}" x2="${cx - 78}" y2="${cy - 2}" stroke="#ffffff" stroke-width="1.8" opacity="0.7" />

      <polygon points="${cx - 56},${botY + 4} ${cx + 74},${botY + 4} ${cx + 56},${botY + 28} ${cx - 74},${botY + 28}" fill="${botCol}" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round" />
      <polygon points="${cx - 74},${botY + 28} ${cx + 56},${botY + 28} ${cx + 56},${botY + 44} ${cx - 74},${botY + 44}" fill="${botDark}" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round" />
      <polygon points="${cx + 56},${botY + 28} ${cx + 74},${botY + 4} ${cx + 74},${botY + 20} ${cx + 56},${botY + 44}" fill="${botDark}" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round" />
      <text x="${cx - 8}" y="${botY + 40}" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff">${botLbl} 極</text>
    </g>
  `;

  const y1 = isUp ? botY + 8 : topY + 44;
  const y2 = isUp ? topY + 48 : botY + 4;
  const fieldArrows = `
    <g opacity="0.78">
      <line x1="${cx - 32}" y1="${y1}" x2="${cx - 32}" y2="${y2}" stroke="#7c3aed" stroke-width="2.2" stroke-dasharray="5 4" marker-end="url(#arrow-b)" />
      <line x1="${cx + 6}" y1="${y1}" x2="${cx + 6}" y2="${y2}" stroke="#7c3aed" stroke-width="2.4" stroke-dasharray="5 4" marker-end="url(#arrow-b)" />
      <line x1="${cx + 44}" y1="${y1}" x2="${cx + 44}" y2="${y2}" stroke="#7c3aed" stroke-width="2.2" stroke-dasharray="5 4" marker-end="url(#arrow-b)" />
      <text x="${cx + 56}" y="${cy - 46}" font-size="13" font-weight="800" fill="#7c3aed">B${isUp ? '↑' : '↓'}</text>
    </g>
  `;

  const upperJaw = `
    <g filter="url(#soft-shadow)">
      <polygon points="${cx - 42},${topY} ${cx + 88},${topY} ${cx + 70},${topY + 24} ${cx - 60},${topY + 24}" fill="${topCol}" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round" />
      <polygon points="${cx - 60},${topY + 24} ${cx + 70},${topY + 24} ${cx + 70},${topY + 40} ${cx - 60},${topY + 40}" fill="${topDark}" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round" />
      <polygon points="${cx + 70},${topY + 24} ${cx + 88},${topY} ${cx + 88},${topY + 16} ${cx + 70},${topY + 40}" fill="${topDark}" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round" />
      <text x="${cx + 5}" y="${topY + 36}" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff">${topLbl} 極</text>
      <text x="${cx - 88}" y="${topY + 8}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#475569">馬蹄形磁鐵</text>
    </g>
  `;

  return { backAndLower, fieldArrows, upperJaw };
}

function renderRailSubMode({ state, lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const prog = lab.progress;
  const showE = state.viewOpts.showElectronFlow;
  const showHand = state.viewOpts.showRightHandAid;

  const evalRes = evaluateRailWire(
    {
      switchClosed: cfg.railSwitchClosed,
      batteryCells: cfg.railCells,
      currentPolarity: cfg.railCurrentPolarity,
      fieldMode: cfg.railFieldMode,
    },
    prog
  );

  // 3/4 Oblique Fixed Parallel Rails Geometry
  const railCenterX = 434;
  const railCenterY = 228;
  const backRailY = 192;
  const frontRailY = 264;
  const skewHalfX = 24;
  const railHalfSpan = 186;
  const travelHalfPx = 152;

  const t = prog.rodX / FMC.RAIL_LIMIT_X;
  const rodBackX = railCenterX + skewHalfX + t * travelHalfPx;
  const rodFrontX = railCenterX - skewHalfX + t * travelHalfPx;
  const rodMidX = (rodBackX + rodFrontX) / 2;
  const rodMidY = railCenterY;

  const battX = 96;
  const battY = 220;
  const swX = 184;
  const swY = 368;

  // FIXED full-length supporting rails (NEVER shorten or change length!)
  const backLeftX = railCenterX + skewHalfX - railHalfSpan;
  const backRightX = railCenterX + skewHalfX + railHalfSpan;
  const frontLeftX = railCenterX - skewHalfX - railHalfSpan;
  const frontRightX = railCenterX - skewHalfX + railHalfSpan;

  // FIXED external copper leads connecting ONLY to the fixed left rail terminal posts!
  const fixedLeadsD = `M ${battX} ${battY - 46} L ${battX} ${backRailY} L ${backLeftX} ${backRailY} M ${frontLeftX} ${frontRailY} L ${swX + 20} ${frontRailY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${battX} ${swY} L ${battX} ${battY + 46}`;

  // Animated green current-flow path ONLY (no dark wire stroke — so the full-length fixed rails NEVER appear to shrink!)
  const activeFlowD = `M ${battX} ${battY - 46} L ${battX} ${backRailY} L ${rodBackX.toFixed(1)} ${backRailY} L ${rodFrontX.toFixed(1)} ${frontRailY} L ${frontLeftX} ${frontRailY} L ${swX + 20} ${frontRailY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${battX} ${swY} L ${battX} ${battY + 46}`;

  const magnetLayers = buildHorseshoeMagnetLayers(railCenterX, railCenterY, cfg.railFieldMode);

  // Dynamic motion trail behind the movable copper rod
  let motionTrailSvg = '';
  const speed = Math.abs(prog.rodVx || 0);
  if (Math.abs(prog.rodX) > 0.08 || speed > 0.12) {
    const startBackX = railCenterX + skewHalfX;
    const startFrontX = railCenterX - skewHalfX;
    motionTrailSvg = `
      <polygon points="${startBackX},${backRailY} ${rodBackX.toFixed(1)},${backRailY} ${rodFrontX.toFixed(1)},${frontRailY} ${startFrontX},${frontRailY}" fill="#fb923c" opacity="${speed > 0.15 ? '0.24' : '0.13'}" />
    `;
  }

  // Attached live vectors on the moving short copper rod
  let vectorsSvg = '';
  if (evalRes.currentMag > 0) {
    // 100% collinear with exact copper rod vector (rodBack -> rodFront), offset perpendicularly by +19px
    const rdx = rodFrontX - rodBackX;
    const rdy = frontRailY - backRailY;
    const rLen = Math.hypot(rdx, rdy);
    const nx = rdy / rLen;  // perpendicular pointing right-down
    const ny = -rdx / rLen;
    const off = 19;
    const iFront = cfg.railCurrentPolarity < 0;
    const p0 = iFront ? 0.14 : 0.86;
    const p1 = iFront ? 0.86 : 0.14;
    const ix1 = rodBackX + rdx * p0 + nx * off;
    const iy1 = backRailY + rdy * p0 + ny * off;
    const ix2 = rodBackX + rdx * p1 + nx * off;
    const iy2 = backRailY + rdy * p1 + ny * off;
    vectorsSvg += `
      <line data-rod-current-arrow="true" x1="${ix1.toFixed(1)}" y1="${iy1.toFixed(1)}" x2="${ix2.toFixed(1)}" y2="${iy2.toFixed(1)}" stroke="#059669" stroke-width="3.4" stroke-linecap="round" marker-end="url(#arrow-i)" />
      <text x="${((ix1 + ix2) / 2 + 13).toFixed(1)}" y="${((iy1 + iy2) / 2 + 4).toFixed(1)}" font-size="13.5" font-weight="800" fill="#059669">I</text>
    `;
  }

  if (evalRes.forceMag > 0) {
    // Distinct battery scaling: 1 cell≈46px, 2 cells≈80px, 3 cells≈114px
    const fLen = clamp(12 + evalRes.forceMag * 13, 44, 118);
    const fx2 = rodMidX + evalRes.forceDirX * fLen;
    vectorsSvg += `
      <line x1="${rodMidX.toFixed(1)}" y1="${rodMidY}" x2="${fx2.toFixed(1)}" y2="${rodMidY}" stroke="#ea580c" stroke-width="5.2" stroke-linecap="round" marker-end="url(#arrow-f)" />
      <text x="${((rodMidX + fx2) / 2).toFixed(1)}" y="${rodMidY - 14}" text-anchor="middle" font-size="14" font-weight="800" fill="#ea580c">受力 F</text>
    `;
  }

  const handsList = cfg.railHands || [];
  const handRenders = showHand
    ? handsList.map((h) => ({
        hand: h,
        rendered: renderFloatingRightHandOpenPalm(h.x, h.y, {
          currentPolarity: cfg.railCurrentPolarity,
          fieldMode: cfg.railFieldMode,
          rx: h.rx || 0,
          ry: h.ry || 0,
          rz: h.rz || 0,
          scale: h.scale ?? 1.5,
          autoAlign: h.autoAlign !== false,
          active: evalRes.currentMag > 0,
          opacity: state.viewOpts.rightHandOpacity,
        }),
      }))
    : [];
  const handsSvg = handRenders.map((hr) => hr.rendered.svg).join('');

  const addHandX = 18;
  const addHandY = 16;

  // Insulating support posts for the fixed full-length rails
  const postSvg = (px, py) => `
    <rect x="${px - 5}" y="${py - 2}" width="10" height="16" rx="3" fill="#475569" stroke="#0f172a" stroke-width="1.2" />
    <circle cx="${px}" cy="${py}" r="5.5" fill="#92400e" stroke="#451a03" stroke-width="1.4" />
  `;

  svgEl.innerHTML = `
    ${svgDefs()}
    ${renderAddHandPill(addHandX, addHandY, handsList.length, MAX_HANDS)}

    <!-- 3/4 Acrylic support base -->
    <polygon points="${backLeftX - 18},${backRailY - 14} ${backRightX + 18},${backRailY - 14} ${frontRightX + 18},${frontRailY + 20} ${frontLeftX - 18},${frontRailY + 20}" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.8" />

    <!-- Horseshoe Magnet: Back yoke & Lower Jaw -->
    ${magnetLayers.backAndLower}

    <!-- Origin dashed line (中央原位) -->
    <line x1="${railCenterX + skewHalfX}" y1="${backRailY - 8}" x2="${railCenterX - skewHalfX}" y2="${frontRailY + 12}" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="4 4" />
    <text x="${railCenterX - skewHalfX}" y="${frontRailY + 26}" text-anchor="middle" font-size="11" fill="#64748b">中央原位</text>

    <!-- Sliding motion trail -->
    ${motionTrailSvg}

    <!-- FIXED external leads connecting strictly to fixed left rail posts -->
    <path d="${fixedLeadsD}" fill="none" stroke="#92400e" stroke-width="4.2" stroke-linejoin="round" />

    <!-- FIXED Full-Length Parallel Copper Supporting Rails (NEVER shrink or shorten!) -->
    <g>
      <line data-fixed-rail="back" x1="${backLeftX}" y1="${backRailY}" x2="${backRightX}" y2="${backRailY}" stroke="#78350f" stroke-width="11" stroke-linecap="round" />
      <line x1="${backLeftX}" y1="${backRailY}" x2="${backRightX}" y2="${backRailY}" stroke="url(#copper-grad)" stroke-width="7.2" stroke-linecap="round" />
      <line x1="${backLeftX + 2}" y1="${backRailY - 1.5}" x2="${backRightX - 2}" y2="${backRailY - 1.5}" stroke="#fef3c7" stroke-width="1.5" opacity="0.6" />

      <line data-fixed-rail="front" x1="${frontLeftX}" y1="${frontRailY}" x2="${frontRightX}" y2="${frontRailY}" stroke="#78350f" stroke-width="11" stroke-linecap="round" />
      <line x1="${frontLeftX}" y1="${frontRailY}" x2="${frontRightX}" y2="${frontRailY}" stroke="url(#copper-grad)" stroke-width="7.2" stroke-linecap="round" />
      <line x1="${frontLeftX + 2}" y1="${frontRailY - 1.5}" x2="${frontRightX - 2}" y2="${frontRailY - 1.5}" stroke="#fef3c7" stroke-width="1.5" opacity="0.6" />

      ${postSvg(backLeftX, backRailY)}
      ${postSvg(backRightX, backRailY)}
      ${postSvg(frontLeftX, frontRailY)}
      ${postSvg(frontRightX, frontRailY)}
    </g>

    <!-- Animated current flow dashes ONLY along closed path through the movable rod -->
    ${renderCurrentFlowPath(activeFlowD, evalRes.currentMag > 0, prog.flowPhase, {
      showElectron: showE,
      reverse: cfg.railCurrentPolarity > 0,
      speedScale: Math.max(1, cfg.railCells),
    })}

    <!-- B field arrows inside horseshoe magnet gap -->
    ${magnetLayers.fieldArrows}

    <!-- Movable Short Copper Rod sliding smoothly across the fixed rails -->
    <g filter="url(#soft-shadow)">
      <line data-movable-rod="true" x1="${(rodBackX + 5).toFixed(1)}" y1="${backRailY - 9}" x2="${(rodFrontX - 5).toFixed(1)}" y2="${frontRailY + 9}" stroke="#78350f" stroke-width="14" stroke-linecap="round" />
      <line x1="${(rodBackX + 5).toFixed(1)}" y1="${backRailY - 9}" x2="${(rodFrontX - 5).toFixed(1)}" y2="${frontRailY + 9}" stroke="url(#copper-grad)" stroke-width="10.5" stroke-linecap="round" />
      <line x1="${(rodBackX + 4).toFixed(1)}" y1="${backRailY - 8}" x2="${(rodFrontX - 4).toFixed(1)}" y2="${frontRailY + 8}" stroke="#fef3c7" stroke-width="2" stroke-linecap="round" opacity="0.7" />
    </g>

    <!-- Horseshoe Magnet: Upper Jaw straddling cleanly ABOVE the rails -->
    ${magnetLayers.upperJaw}

    ${vectorsSvg}
    ${renderBattery(battX, battY, cfg.railCells, -cfg.railCurrentPolarity, { vertical: true, label: `電池 (${cfg.railCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.railSwitchClosed)}

    <!-- Right-hand Open Palm Summary Card -->
    <g transform="translate(690, 16)">
      <rect x="0" y="0" width="174" height="154" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="22" font-size="12.5" font-weight="700" fill="#0f172a">右手開掌定則讀值</text>
      <text x="12" y="44" font-size="11.5" fill="#059669">● 拇指：電流 I（${evalRes.currentMag === 0 ? '0' : cfg.railCurrentPolarity < 0 ? '後→前' : '前→後'}）</text>
      <text x="12" y="64" font-size="11.5" fill="#7c3aed">● 四指：磁場 B</text>
      <text x="20" y="81" font-size="11" fill="#7c3aed">${cfg.railFieldMode === 'up' ? '下 N 上 S（B 向上 ↑）' : cfg.railFieldMode === 'down' ? '上 N 下 S（B 向下 ↓）' : '與電流平行（I ∥ B）'}</text>
      <text x="12" y="103" font-size="12" font-weight="700" fill="#ea580c">● 掌心：受力 F</text>
      <text x="20" y="121" font-size="11.5" font-weight="700" fill="#0f172a">
        ${evalRes.forceDirX === 0 ? '0（不受力）' : evalRes.forceDirX < 0 ? '← 向左' : '向右 →'}（|F|=${evalRes.forceMag.toFixed(1)}）
      </text>
      <text x="12" y="142" font-size="11" fill="#64748b">位置 x = ${prog.rodX.toFixed(2)}｜點銅線歸中</text>
    </g>

    ${handsSvg}

    <text x="16" y="446" font-size="11.5" fill="#64748b">點開關立即沿固定導軌滑動；點電池調整顆數比較受力大小，點馬蹄形磁鐵反轉磁場</text>
  `;

  const targets = [
    {
      id: 'r23-add-hand',
      label: `新增右手開掌模型（目前 ${handsList.length} / ${MAX_HANDS} 隻）`,
      svgRect: { x: addHandX, y: addHandY - 2, width: 128, height: 44 },
      zIndex: 7,
      onTap: () => store.addRightHand('2-3-rail'),
    },
    {
      id: 'r23-switch',
      label: `開關（點擊切換${cfg.railSwitchClosed ? '斷路' : '通路'}，接通後自動播放受力滑動動畫）`,
      svgRect: { x: swX - 36, y: swY - 24, width: 72, height: 48 },
      zIndex: 5,
      onTap: () => {
        const willClose = !store.getState().labs['2-3'].config.railSwitchClosed;
        store.update((s) => {
          s.labs['2-3'].config.railSwitchClosed = willClose;
          if (willClose) s.playIntent.playing = true;
        });
      },
    },
    {
      id: 'r23-battery',
      label: '電池座（點擊反接電流或調顆數比較受力大小）',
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
                    text: '後 → 前（↙）',
                    active: c.railCurrentPolarity < 0,
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railCurrentPolarity = -1; }),
                  },
                  {
                    text: '前 → 後（↗）',
                    active: c.railCurrentPolarity > 0,
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railCurrentPolarity = 1; }),
                  },
                ],
              },
              {
                label: '串聯電池顆數（受力 F ∝ I）',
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
      label: '馬蹄形磁鐵（點擊翻轉上／下磁極或切換 I ∥ B 平行磁場）',
      svgRect:
        cfg.railFieldMode === 'parallel'
          ? { x: railCenterX - 78, y: railCenterY + 46, width: 116, height: 44 }
          : { x: railCenterX - 90, y: railCenterY - 114, width: 176, height: 54 },
      zIndex: 4,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-3'].config;
          return {
            id: 'pop-r23-mag',
            title: '馬蹄形磁鐵方向',
            rebuild: buildSpec,
            groups: [
              {
                label: '切換磁極／磁場方向',
                options: [
                  {
                    text: '下 N 上 S（B 向上 ↑）',
                    active: c.railFieldMode === 'up',
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railFieldMode = 'up'; }),
                  },
                  {
                    text: '上 N 下 S（B 向下 ↓）',
                    active: c.railFieldMode === 'down',
                    onClick: () => store.update((s) => { s.labs['2-3'].config.railFieldMode = 'down'; }),
                  },
                  {
                    text: '磁鐵側放平行（I ∥ B，受力 = 0）',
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
      label: '活動短銅線（左右拖曳調整位置，點擊歸回中央）',
      svgRect: { x: rodMidX - 30, y: backRailY - 10, width: 60, height: frontRailY - backRailY + 20 },
      zIndex: 6,
      draggable: true,
      onDragStart: () => ({ rodX: prog.rodX }),
      onDragMove: (svgPt, startSvg, snap) => {
        const dxSvg = svgPt.x - startSvg.x;
        const scaleX = FMC.RAIL_LIMIT_X / travelHalfPx;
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
  ];

  if (showHand) {
    handRenders.forEach(({ hand: h, rendered }, idx) => {
      const baseId = idx === 0 ? 'r23-rail-hand' : `r23-rail-hand-${h.id}`;
      const getCurrentAngles = (curCfg, curHand) => {
        if (curHand.autoAlign !== false) {
          return getAutoOpenPalmEuler(curCfg.railCurrentPolarity, curCfg.railFieldMode);
        }
        return { rx: curHand.rx || 0, ry: curHand.ry || 0, rz: curHand.rz || 0 };
      };

      const curScale = rendered.scale || h.scale || 1.5;
      targets.push(
        createRightHandHitTarget({
          id: baseId,
          label: `3D 右手開掌 ${idx + 1}（拖曳移動位置；點擊調整大小、X／Y／Z 三軸旋轉或自動對齊）`,
          pos: h,
          boxSize: { w: Math.round(74 * curScale), h: Math.round(96 * curScale) },
          snapPos: { x: rodMidX, y: rodMidY },
          dockPos: { x: 752, y: 294 },
          setPos: (s, p) => {
            const target = s.labs['2-3'].config.railHands.find((x) => x.id === h.id);
            if (target) { target.x = p.x; target.y = p.y; }
          },
          canRemove: true,
          onRemove: () => store.removeRightHand('2-3-rail', h.id),
          extraGroups: (st) => {
            const curCfg = st.labs['2-3'].config;
            const curH = curCfg.railHands.find((x) => x.id === h.id) || h;
            const ang = getCurrentAngles(curCfg, curH);
            const hScale = Number((curH.scale ?? 1.5).toFixed(1));
            const setScale = (val) => {
              store.update((s) => {
                const target = s.labs['2-3'].config.railHands.find((x) => x.id === h.id);
                if (target) target.scale = clamp(Number(val), 0.8, 2.2);
              });
            };
            const setAxis = (axis, val) => {
              store.update((s) => {
                const target = s.labs['2-3'].config.railHands.find((x) => x.id === h.id);
                if (!target) return;
                if (target.autoAlign !== false) {
                  const seed = getAutoOpenPalmEuler(s.labs['2-3'].config.railCurrentPolarity, s.labs['2-3'].config.railFieldMode);
                  target.rx = seed.rx;
                  target.ry = seed.ry;
                  target.rz = seed.rz;
                  target.autoAlign = false;
                }
                target[axis] = wrapDeg(val);
              });
            };
            const bumpAxis = (axis, delta) => {
              const cur = getCurrentAngles(store.getState().labs['2-3'].config, store.getState().labs['2-3'].config.railHands.find((x) => x.id === h.id) || h);
              setAxis(axis, cur[axis] + delta);
            };
            return [
              {
                label: '模型大小（預設 1.5×，可自由縮放）',
                sliders: [
                  { id: 'scale', label: '縮放倍率', min: 0.8, max: 2.2, step: 0.1, value: hScale, unit: '×', onInput: (v) => setScale(v) },
                ],
                options: [
                  { text: '1.0×', active: Math.abs(hScale - 1.0) < 0.06, onClick: () => setScale(1.0) },
                  { text: '1.5× 預設', active: Math.abs(hScale - 1.5) < 0.06, onClick: () => setScale(1.5) },
                  { text: '2.0×', active: Math.abs(hScale - 2.0) < 0.06, onClick: () => setScale(2.0) },
                ],
              },
              {
                label: '3D 自由旋轉（X／Y／Z 三軸）',
                sliders: [
                  { id: 'rx', label: 'X 軸俯仰', min: -180, max: 180, step: 5, value: wrapDeg(ang.rx), unit: '°', onInput: (v) => setAxis('rx', v) },
                  { id: 'ry', label: 'Y 軸左右轉', min: -180, max: 180, step: 5, value: wrapDeg(ang.ry), unit: '°', onInput: (v) => setAxis('ry', v) },
                  { id: 'rz', label: 'Z 軸滾轉', min: -180, max: 180, step: 5, value: wrapDeg(ang.rz), unit: '°', onInput: (v) => setAxis('rz', v) },
                ],
                options: [
                  { text: 'X +90°', onClick: () => bumpAxis('rx', 90) },
                  { text: 'Y +90°', onClick: () => bumpAxis('ry', 90) },
                  { text: 'Z +90°', onClick: () => bumpAxis('rz', 90) },
                ],
              },
              {
                options: [
                  {
                    text: '自動對齊 I·B·F',
                    active: curH.autoAlign !== false,
                    onClick: () =>
                      store.update((s) => {
                        const target = s.labs['2-3'].config.railHands.find((x) => x.id === h.id);
                        if (target) { target.autoAlign = true; target.rx = 0; target.ry = 0; target.rz = 0; }
                      }),
                  },
                ],
              },
            ];
          },
          store,
          popover,
        })
      );

      // Direct on-canvas ↻3D orbit drag knob (dx -> Y-axis yaw, dy -> X-axis pitch; tap bumps Z +90°!)
      const kp = rendered.orbitKnobPos;
      targets.push({
        id: idx === 0 ? 'r23-rail-hand-rot3d' : `r23-rail-hand-rot3d-${h.id}`,
        label: `3D 旋轉把手（拖曳自由轉動 X／Y 軸，點擊 Z 軸轉 90°）`,
        svgRect: { x: kp.x - 22, y: kp.y - 22, width: 44, height: 44 },
        zIndex: 9,
        draggable: true,
        onDragStart: () => {
          const curCfg = store.getState().labs['2-3'].config;
          const curH = curCfg.railHands.find((x) => x.id === h.id) || h;
          const seed = getCurrentAngles(curCfg, curH);
          return { rx: seed.rx, ry: seed.ry, rz: seed.rz, autoAlign: curH.autoAlign !== false };
        },
        onDragMove: (svgPt, startSvg, snap) => {
          const dx = svgPt.x - startSvg.x;
          const dy = svgPt.y - startSvg.y;
          store.update((s) => {
            const target = s.labs['2-3'].config.railHands.find((x) => x.id === h.id);
            if (!target) return;
            target.autoAlign = false;
            target.ry = wrapDeg(snap.ry + dx * 1.45);
            target.rx = wrapDeg(snap.rx + dy * 1.45);
            target.rz = snap.rz;
          });
        },
        onDragCancel: (snap) => {
          if (!snap) return;
          store.update((s) => {
            const target = s.labs['2-3'].config.railHands.find((x) => x.id === h.id);
            if (target) {
              target.rx = snap.rx;
              target.ry = snap.ry;
              target.rz = snap.rz;
              target.autoAlign = snap.autoAlign;
            }
          });
        },
        onTap: () => {
          store.update((s) => {
            const curCfg = s.labs['2-3'].config;
            const target = curCfg.railHands.find((x) => x.id === h.id);
            if (!target) return;
            const seed = getCurrentAngles(curCfg, target);
            target.autoAlign = false;
            target.rx = seed.rx;
            target.ry = seed.ry;
            target.rz = wrapDeg(seed.rz + 90);
          });
        },
      });
    });
  }

  hitLayer.setTargets(targets);

  return {
    badge:
      evalRes.status === STATUS.STOPPED
        ? evalRes.atStop
          ? '已抵端點'
          : '斷路'
        : evalRes.status === STATUS.ZERO
          ? '受力為 0'
          : '受力滑動中',
    status: evalRes.status,
    text: evalRes.reason,
  };
}

function renderMotorSubMode({ state, lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const prog = lab.progress;
  const showForces = state.viewOpts.showMotorForces;
  const showE = state.viewOpts.showElectronFlow;

  const ev = evaluateDcMotor(
    {
      switchClosed: cfg.motorSwitchClosed,
      batteryCells: cfg.motorCells,
      batteryPolarity: cfg.motorPolarity,
      magnetOrientation: cfg.motorMagnet,
    },
    { angleRad: prog.motorAngleRad, omega: prog.motorOmega }
  );

  const cx = 376;
  const cy = 192;

  const leftIsS = cfg.motorMagnet === 'S-N';
  const leftPole = leftIsS ? 'S' : 'N';
  const rightPole = leftIsS ? 'N' : 'S';

  const leftMagnetSvg = render3DStatorMagnet('left', leftPole, cx, cy, { xOffset: 146, halfW: 34, halfH: 66, halfZ: 54 });
  const rightMagnetSvg = render3DStatorMagnet('right', rightPole, cx, cy, { xOffset: 146, halfW: 34, halfH: 66, halfZ: 54 });
  const fieldLinesSvg = render3DFieldLines(cx, cy, ev.bX, { xSpan: 104, ys: [-38, 0, 38], zs: [-24, 24] });

  const coil3d = render3DWoundCoil({
    cx,
    cy,
    angleRad: ev.angleRad,
    radius: 68,
    halfDepth: 50,
    visualTurns: 4,
    armACurrentIntoPage: ev.armACurrentIntoPage,
    armAFy: ev.armAFy,
    showForces,
    showCrank: false,
    highlightDragArm: true,
  });

  const ringAsm = render3DSplitRingAssembly({
    cx,
    cy,
    angleRad: ev.angleRad,
    zRing: 82,
    ringR: 22,
    gapDeg: FMC.MOTOR_GAP_DEG,
  });

  const battX = 290;
  const battY = 382;
  const swX = 448;
  const swY = 382;

  const circuitD = `M ${battX + 46} ${battY} L ${swX - 20} ${swY} M ${swX + 20} ${swY} L ${ringAsm.rightBrush.x.toFixed(1)} ${swY} L ${ringAsm.rightBrush.x.toFixed(1)} ${ringAsm.rightBrush.y.toFixed(1)} M ${ringAsm.leftBrush.x.toFixed(1)} ${ringAsm.leftBrush.y.toFixed(1)} L ${ringAsm.leftBrush.x.toFixed(1)} ${battY} L ${battX - 46} ${battY}`;
  const circuitActive = cfg.motorSwitchClosed && cfg.motorCells > 0 && !ev.inGap;

  svgEl.innerHTML = `
    ${svgDefs()}
    <!-- 3D Stator Magnets + Field Lines + Multi-Turn Wound Rectangular Coil + 3D Split-Ring Commutator -->
    ${leftMagnetSvg}
    ${fieldLinesSvg}
    ${coil3d.svg}
    ${rightMagnetSvg}
    ${ringAsm.svg}

    <text x="${cx - 165}" y="${cy - 86}" text-anchor="middle" font-size="12" font-weight="700" fill="#475569">立體場磁鐵</text>
    <text x="${ringAsm.ringCenter.x.toFixed(1)}" y="${(ringAsm.ringCenter.y + 42).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">半圓形集電環</text>

    <!-- Brush leads to Battery & Switch -->
    <path d="${circuitD}" fill="none" stroke="#475569" stroke-width="3.6" stroke-linejoin="round" />
    ${renderCurrentFlowPath(circuitD, circuitActive, prog.flowPhase, {
      showElectron: showE,
      reverse: cfg.motorPolarity < 0,
      speedScale: Math.max(1, cfg.motorCells),
    })}

    ${renderBattery(battX, battY, cfg.motorCells, cfg.motorPolarity, { label: `直流電源 (${cfg.motorCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.motorSwitchClosed)}

    <!-- Status / Angle Readout Card -->
    <g transform="translate(674, 34)">
      <rect x="0" y="0" width="188" height="196" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="24" font-size="13" font-weight="700" fill="#0f172a">立體直流電動機狀態</text>
      <text x="12" y="48" font-size="12" fill="#334155">線圈角度：${ev.angleDeg.toFixed(0)}°</text>
      <text x="12" y="70" font-size="12" fill="#334155">角速度 ω：${ev.omega.toFixed(2)} rad/s</text>
      <text x="12" y="92" font-size="12" fill="#059669">集電環：${ev.inGap ? '位於 90° 斷口' : ev.commutatorState === 'commutated' ? '已換向（電流反轉）' : '正向接觸'}</text>
      <text x="12" y="114" font-size="12" fill="#7c3aed">磁力矩 τ：${ev.torque.toFixed(2)}</text>
      <text x="12" y="138" font-size="11.5" fill="#475569">電源顆數：${cfg.motorCells} 顆（影響轉速）</text>
      <text x="12" y="160" font-size="11.5" fill="#ea580c">● 邊A（橘線）可拖曳旋轉</text>
      <text x="12" y="180" font-size="11" fill="#64748b">● 邊B（青線）隨換向反轉電流</text>
    </g>

    <text x="16" y="446" font-size="11.5" fill="#64748b">點開關後按播放；拖曳立體繞線圈邊 A 可測 90° 斷口，點電池調顆數比較轉速</text>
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
      label: '直流電源（點擊反接正負極或調顆數比較轉速）',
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
                label: '串聯電池顆數（力矩與轉速）',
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
      svgRect: { x: cx - 210, y: cy - 78, width: 92, height: 156 },
      zIndex: 3,
      onTap: () =>
        store.update((s) => {
          s.labs['2-3'].config.motorMagnet = s.labs['2-3'].config.motorMagnet === 'S-N' ? 'N-S' : 'S-N';
        }),
    },
    {
      id: 'm23-armature',
      label: '立體繞線圈電樞（拖曳旋轉角度，或點擊跳至 0° 水平／90° 垂直斷口）',
      svgRect: { x: coil3d.armAMid.x - 28, y: coil3d.armAMid.y - 28, width: 56, height: 56 },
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
      <li><strong>馬蹄形磁鐵與固定導軌</strong>：兩條平行固定銅軌承載活動短銅線，通電後受磁力沿導軌滑動；增加串聯電池顆數會顯著放大電流 <code>I</code> 與受力 <code>F</code>。</li>
      <li><strong>立體直流電動機</strong>：由立體場磁鐵、多匝繞製矩形電樞線圈、半圓形集電環（換向器）與碳刷組成。線圈每轉半圈換接電刷使電流反轉，靠慣性跨過 <code>90°</code> 垂直斷口持續同向旋轉。</li>
    </ul>
    <div class="drawer-note">電動機預設不強制顯示受力箭頭，可於下方「檢視設定」開啟「電動機顯示受力 F」供進階對照。未建構導線通電溫升與反電動勢。</div>
  `,
};
