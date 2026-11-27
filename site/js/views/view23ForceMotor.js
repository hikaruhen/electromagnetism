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
  createRightHandHitTarget,
  renderAddHandPill,
  renderFloatingRightHandOpenPalm,
} from '../ui/rightHandAid.js';
import {
  renderBattery,
  renderCurrentFlowPath,
  renderOutInSymbol,
  renderSwitch,
  svgDefs,
} from '../ui/svgPrimitives.js';

/**
 * Render 3/4 oblique Horseshoe Magnet (馬蹄形磁鐵) cleanly split into:
 *   - backAndLower: drawn BEHIND & UNDER the rails and movable copper rod
 *   - fieldArrows:  vertical (or parallel) B lines passing through the gap
 *   - upperJaw:     drawn ABOVE the rails so the copper rod visibly passes INSIDE the horseshoe jaws!
 */
function buildHorseshoeMagnetLayers(cx, cy, fieldMode) {
  if (fieldMode === 'parallel') {
    // Horseshoe magnet rotated sideways (flat) so B runs back->front PARALLEL to the short copper rod!
    const backAndLower = `
      <g filter="url(#soft-shadow)">
        <!-- Back S pole arm behind back rail -->
        <path d="M ${cx - 32} ${cy - 68} L ${cx + 58} ${cy - 68} L ${cx + 46} ${cy - 44} L ${cx - 44} ${cy - 44} Z" fill="#2563eb" stroke="#0f172a" stroke-width="1.7" stroke-linejoin="round" />
        <text x="${cx + 8}" y="${cy - 51}" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff">S（後）</text>
        <!-- Curved side U-yoke connecting back S to front N along the right -->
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
        <!-- Front N pole arm in front of front rail -->
        <path d="M ${cx - 64} ${cy + 52} L ${cx + 26} ${cy + 52} L ${cx + 14} ${cy + 78} L ${cx - 76} ${cy + 78} Z" fill="#dc2626" stroke="#0f172a" stroke-width="1.7" stroke-linejoin="round" />
        <text x="${cx - 24}" y="${cy + 70}" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff">N（前）</text>
      </g>
    `;
    return { backAndLower, fieldArrows, upperJaw };
  }

  // Vertical Horseshoe Magnet straddling the parallel rails!
  //   'up'   => Lower pole N (red), Upper pole S (blue) => B points UP (↑)
  //   'down' => Upper pole N (red), Lower pole S (blue) => B points DOWN (↓)
  const isUp = fieldMode === 'up';
  const topCol = isUp ? '#2563eb' : '#dc2626';
  const topDark = isUp ? '#1d4ed8' : '#b91c1c';
  const botCol = isUp ? '#dc2626' : '#2563eb';
  const botDark = isUp ? '#b91c1c' : '#1d4ed8';
  const topLbl = isUp ? 'S' : 'N';
  const botLbl = isUp ? 'N' : 'S';

  const topY = cy - 110; // Upper jaw sits cleanly above back rail (cy - 36)
  const botY = cy + 68;  // Lower jaw sits cleanly below front rail (cy + 36)

  const backAndLower = `
    <g filter="url(#soft-shadow)">
      <!-- Curved U-shaped back yoke behind the rails (split top/bottom red-blue) -->
      <path d="M ${cx - 48} ${topY + 12} C ${cx - 108} ${topY + 12}, ${cx - 112} ${cy - 4}, ${cx - 110} ${cy - 2} L ${cx - 78} ${cy - 2} C ${cx - 80} ${cy - 6}, ${cx - 76} ${topY + 38}, ${cx - 48} ${topY + 38} Z" fill="${topDark}" stroke="#0f172a" stroke-width="1.6" />
      <path d="M ${cx - 110} ${cy - 2} C ${cx - 112} ${cy + 30}, ${cx - 108} ${botY + 30}, ${cx - 48} ${botY + 30} L ${cx - 48} ${botY + 4} C ${cx - 76} ${botY + 4}, ${cx - 80} ${cy + 14}, ${cx - 78} ${cy - 2} Z" fill="${botDark}" stroke="#0f172a" stroke-width="1.6" />
      <line x1="${cx - 110}" y1="${cy - 2}" x2="${cx - 78}" y2="${cy - 2}" stroke="#ffffff" stroke-width="1.8" opacity="0.7" />

      <!-- Lower Jaw (3D slab under the rails) -->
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
      <!-- Upper Jaw (3D slab cleanly straddling ABOVE the rails!) -->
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

  // 3/4 Oblique Parallel Rails Geometry
  const railCenterX = 434;
  const railCenterY = 228;
  const backRailY = 192;
  const frontRailY = 264;
  const skewHalfX = 24; // back rail shifted +24 right, front rail shifted -24 left
  const railHalfSpan = 186;
  const travelHalfPx = 152;

  const t = prog.rodX / FMC.RAIL_LIMIT_X; // -1 .. +1
  const rodBackX = railCenterX + skewHalfX + t * travelHalfPx;
  const rodFrontX = railCenterX - skewHalfX + t * travelHalfPx;
  const rodMidX = (rodBackX + rodFrontX) / 2;
  const rodMidY = railCenterY;

  const battX = 96;
  const battY = 220;
  const swX = 184;
  const swY = 368;

  const backLeftX = railCenterX + skewHalfX - railHalfSpan;
  const backRightX = railCenterX + skewHalfX + railHalfSpan;
  const frontLeftX = railCenterX - skewHalfX - railHalfSpan;
  const frontRightX = railCenterX - skewHalfX + railHalfSpan;

  // Circuit path: battery -> back rail -> moving short oblique copper rod -> front rail -> switch -> battery
  const circuitD = `M ${battX} ${battY - 46} L ${battX} ${backRailY} L ${rodBackX.toFixed(1)} ${backRailY} L ${rodFrontX.toFixed(1)} ${frontRailY} L ${frontLeftX} ${frontRailY} L ${swX + 20} ${frontRailY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${battX} ${swY} L ${battX} ${battY + 46}`;

  const magnetLayers = buildHorseshoeMagnetLayers(railCenterX, railCenterY, cfg.railFieldMode);

  // Dynamic motion trail behind the moving copper rod so sliding animation is unmistakable!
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
    // Parallel to 3/4 rod: back->front is (-dx, +dy) ↙; front->back is (+dx, -dy) ↗
    const iFront = cfg.railCurrentPolarity < 0;
    const ix1 = (iFront ? rodBackX : rodFrontX) + 16;
    const iy1 = (iFront ? backRailY + 12 : frontRailY - 12);
    const ix2 = (iFront ? rodFrontX : rodBackX) + 16;
    const iy2 = (iFront ? frontRailY - 12 : backRailY + 12);
    vectorsSvg += `
      <line x1="${ix1.toFixed(1)}" y1="${iy1}" x2="${ix2.toFixed(1)}" y2="${iy2}" stroke="#059669" stroke-width="3.4" marker-end="url(#arrow-i)" />
      <text x="${((ix1 + ix2) / 2 + 14).toFixed(1)}" y="${(rodMidY + 4).toFixed(1)}" font-size="13.5" font-weight="800" fill="#059669">I</text>
    `;
  }

  if (evalRes.forceMag > 0) {
    const fLen = clamp(36 + evalRes.forceMag * 10, 50, 118);
    const fx2 = rodMidX + evalRes.forceDirX * fLen;
    vectorsSvg += `
      <line x1="${rodMidX.toFixed(1)}" y1="${rodMidY}" x2="${fx2.toFixed(1)}" y2="${rodMidY}" stroke="#ea580c" stroke-width="5.2" stroke-linecap="round" marker-end="url(#arrow-f)" />
      <text x="${((rodMidX + fx2) / 2).toFixed(1)}" y="${rodMidY - 14}" text-anchor="middle" font-size="14" font-weight="800" fill="#ea580c">受力 F</text>
    `;
  }

  const handsList = cfg.railHands || [];
  const handsSvg = showHand
    ? handsList
        .map((h) =>
          renderFloatingRightHandOpenPalm(h.x, h.y, {
            currentPolarity: cfg.railCurrentPolarity,
            fieldMode: cfg.railFieldMode,
            forceDirX: evalRes.forceDirX,
            active: evalRes.currentMag > 0,
            opacity: state.viewOpts.rightHandOpacity,
          })
        )
        .join('')
    : '';

  const addHandX = 18;
  const addHandY = 16;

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

    <!-- Parallel 3/4 copper rails + end bumpers -->
    <line x1="${backLeftX}" y1="${backRailY}" x2="${backRightX}" y2="${backRailY}" stroke="url(#copper-grad)" stroke-width="8" stroke-linecap="round" />
    <line x1="${frontLeftX}" y1="${frontRailY}" x2="${frontRightX}" y2="${frontRailY}" stroke="url(#copper-grad)" stroke-width="8" stroke-linecap="round" />
    <circle cx="${backLeftX}" cy="${backRailY}" r="5" fill="#78350f" />
    <circle cx="${backRightX}" cy="${backRailY}" r="5" fill="#78350f" />
    <circle cx="${frontLeftX}" cy="${frontRailY}" r="5" fill="#78350f" />
    <circle cx="${frontRightX}" cy="${frontRailY}" r="5" fill="#78350f" />

    <!-- Circuit leads + animated current flow -->
    <path d="${circuitD}" fill="none" stroke="#b45309" stroke-width="3.8" stroke-linejoin="round" />
    ${renderCurrentFlowPath(circuitD, evalRes.currentMag > 0, prog.flowPhase, {
      showElectron: showE,
      reverse: cfg.railCurrentPolarity > 0,
    })}

    <!-- B field arrows inside horseshoe magnet gap -->
    ${magnetLayers.fieldArrows}

    <!-- Movable Short Copper Rod (3/4 oblique bar sliding smoothly Left <-> Right) -->
    <g filter="url(#soft-shadow)">
      <line x1="${(rodBackX + 5).toFixed(1)}" y1="${backRailY - 9}" x2="${(rodFrontX - 5).toFixed(1)}" y2="${frontRailY + 9}" stroke="#78350f" stroke-width="14" stroke-linecap="round" />
      <line x1="${(rodBackX + 5).toFixed(1)}" y1="${backRailY - 9}" x2="${(rodFrontX - 5).toFixed(1)}" y2="${frontRailY + 9}" stroke="url(#copper-grad)" stroke-width="10.5" stroke-linecap="round" />
      <line x1="${(rodBackX + 4).toFixed(1)}" y1="${backRailY - 8}" x2="${(rodFrontX - 4).toFixed(1)}" y2="${frontRailY + 8}" stroke="#fef3c7" stroke-width="2" stroke-linecap="round" opacity="0.65" />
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

    <text x="16" y="446" font-size="11.5" fill="#64748b">點開關立即受力滑動；點馬蹄形磁鐵或電池反轉方向，可新增多隻右手拖至短銅線對照</text>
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
          if (willClose) {
            // Auto-start smooth sliding animation when user closes the circuit switch!
            s.playIntent.playing = true;
          }
        });
      },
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
      label: '短銅線（左右拖曳調整位置，點擊歸回中央）',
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
    handsList.forEach((h, idx) => {
      targets.push(
        createRightHandHitTarget({
          id: idx === 0 ? 'r23-rail-hand' : `r23-rail-hand-${h.id}`,
          label: `右手開掌 ${idx + 1}（載流導線受力）`,
          pos: h,
          boxSize: { w: 96, h: 124 },
          snapPos: { x: rodMidX, y: rodMidY },
          dockPos: { x: 776, y: 300 },
          setPos: (s, p) => {
            const target = s.labs['2-3'].config.railHands.find((x) => x.id === h.id);
            if (target) { target.x = p.x; target.y = p.y; }
          },
          canRemove: true,
          onRemove: () => store.removeRightHand('2-3-rail', h.id),
          store,
          popover,
        })
      );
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

  const leftIsS = cfg.motorMagnet === 'S-N';
  const leftFill = leftIsS ? '#2563eb' : '#dc2626';
  const rightFill = leftIsS ? '#dc2626' : '#2563eb';
  const leftPole = leftIsS ? 'S' : 'N';
  const rightPole = leftIsS ? 'N' : 'S';

  let bLines = '';
  const bX1 = leftIsS ? cx + 150 : cx - 150;
  const bX2 = leftIsS ? cx - 150 : cx + 150;
  for (const dy of [-52, 0, 52]) {
    bLines += `<line x1="${bX1}" y1="${cy + dy}" x2="${bX2}" y2="${cy + dy}" stroke="#7c3aed" stroke-width="1.8" stroke-dasharray="6 4" marker-end="url(#arrow-b)" opacity="0.55" />`;
  }

  const ax = cx + ev.armAPos.x * armR;
  const ay = cy - ev.armAPos.y * armR;
  const bx = cx + ev.armBPos.x * armR;
  const by = cy - ev.armBPos.y * armR;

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
    <g filter="url(#soft-shadow)">
      <rect x="${cx - 245}" y="${cy - 86}" width="78" height="172" rx="10" fill="${leftFill}" stroke="#0f172a" stroke-width="1.8" />
      <text x="${cx - 206}" y="${cy + 10}" text-anchor="middle" font-size="28" font-weight="800" fill="#fff">${leftPole}</text>
      <rect x="${cx + 167}" y="${cy - 86}" width="78" height="172" rx="10" fill="${rightFill}" stroke="#0f172a" stroke-width="1.8" />
      <text x="${cx + 206}" y="${cy + 10}" text-anchor="middle" font-size="28" font-weight="800" fill="#fff">${rightPole}</text>
      <text x="${cx - 206}" y="${cy - 96}" text-anchor="middle" font-size="12" font-weight="700" fill="#475569">場磁鐵</text>
    </g>

    ${bLines}

    <line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#f59e0b" stroke-width="9" stroke-linecap="round" />

    <g transform="translate(${cx}, ${cy}) rotate(${rotSvgDeg.toFixed(1)})">
      <path d="${arcPath(-90 + gapDeg, 90 - gapDeg)}" fill="none" stroke="#ea580c" stroke-width="8" stroke-linecap="butt" />
      <path d="${arcPath(90 + gapDeg, 270 - gapDeg)}" fill="none" stroke="#0d9488" stroke-width="8" stroke-linecap="butt" />
      <circle cx="0" cy="0" r="8" fill="#475569" />
    </g>

    <rect x="${cx - commR - 18}" y="${cy - 8}" width="15" height="16" rx="2" fill="#334155" stroke="#0f172a" stroke-width="1.2" />
    <rect x="${cx + commR + 3}" y="${cy - 8}" width="15" height="16" rx="2" fill="#334155" stroke="#0f172a" stroke-width="1.2" />
    <text x="${cx - commR - 10}" y="${cy + 24}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">電刷</text>
    <text x="${cx + commR + 10}" y="${cy + 24}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">電刷</text>

    <path d="M ${cx - commR - 18} ${cy} L ${cx - commR - 36} ${cy} L ${cx - commR - 36} ${battY} L ${battX - 46} ${battY}" fill="none" stroke="#475569" stroke-width="3.2" stroke-linejoin="round" />
    <path d="M ${cx + commR + 18} ${cy} L ${cx + commR + 36} ${cy} L ${cx + commR + 36} ${swY} L ${swX + 20} ${swY} M ${swX - 20} ${swY} L ${battX + 46} ${battY}" fill="none" stroke="#475569" stroke-width="3.2" stroke-linejoin="round" />

    ${armASym}
    ${armBSym}
    ${forceArrows}

    ${renderBattery(battX, battY, cfg.motorCells, cfg.motorPolarity, { label: `直流電源 (${cfg.motorCells}顆)` })}
    ${renderSwitch(swX, swY, cfg.motorSwitchClosed)}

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
      <li><strong>馬蹄形磁鐵與右手開掌定則</strong>：馬蹄形磁鐵在上下磁極間建立均勻垂直磁場 <code>B</code>，右手四指指 <code>B</code>、拇指指電流 <code>I</code>，掌心向外即為短銅線受磁力 <code>F</code> 滑動方向；電流與磁場平行（<code>I ∥ B</code>）時不受力。</li>
      <li><strong>直流電動機</strong>：由場磁鐵、電樞、半圓形集電環（換向器）與電刷組成，將電能轉為動能。線圈每轉半圈，集電環換接電刷使線圈內電流反轉，靠慣性跨過 <code>90°</code> 垂直斷口後持續同向旋轉。</li>
    </ul>
    <div class="drawer-note">電動機預設不強制顯示受力箭頭，可於下方「檢視設定」開啟「電動機顯示受力 F」供進階對照。未建構導線通電溫升與反電動勢。</div>
  `,
};
