import { clamp } from '../core/coords.js';

/**
 * Natural, freely draggable semi-transparent Right-Hand Rule overlays.
 *
 * Uses natural textbook-illustrated transparent PNGs (site/assets/hands/)
 * plus a palette-matched organic Bezier back-of-right-hand fist for ⊗ into-page.
 * NEVER horizontally mirrors a right hand (always preserves true right-hand chirality).
 */

const SKIN = '#f9b992';
const SKIN_SHADE = '#e5a782';
const INK = '#794229';

function floatingTag(x, y, text, color = '#0f172a', bg = 'rgba(255,255,255,0.92)') {
  const estW = Math.max(66, text.length * 10.5 + 16);
  return `
    <g pointer-events="none">
      <rect x="${(x - estW / 2).toFixed(1)}" y="${(y - 11).toFixed(1)}" width="${estW.toFixed(1)}" height="21" rx="7" fill="${bg}" stroke="${color}" stroke-width="1.2" opacity="0.96" />
      <text x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="${color}">${text}</text>
    </g>
  `;
}

/**
 * 2-2a Straight Wire (tabletop) & 2-2b Solenoid: Draggable Right-Hand Grip
 *
 * Canonical hand-grip.png (197x360):
 *   - Thumb points straight UP (-y SVG = +y World)
 *   - 4 curled fingers wrap across FRONT from LEFT to RIGHT (+x), nails on right
 * Pure 2D rotation around center preserves true right-hand chirality:
 *   rotDeg =   0 : Thumb UP (+y)   [NS wire +I]
 *   rotDeg = 180 : Thumb DOWN (-y) [NS wire -I]
 *   rotDeg = +90 : Thumb RIGHT (+x)[EW wire +I & Solenoid right=N]
 *   rotDeg = -90 : Thumb LEFT (-x) [EW wire -I & Solenoid left=N]
 */
export function renderFloatingRightHandGrip(x, y, { rotDeg = 0, mode = 'wire', active = true, opacity = 0.86 } = {}) {
  const isSolenoid = mode === 'solenoid';
  const thumbColor = isSolenoid ? '#7c3aed' : '#059669';
  const fingerColor = isSolenoid ? '#059669' : '#7c3aed';
  const effOpacity = active ? opacity : Math.min(0.36, opacity * 0.45);

  const w = 96;
  const h = 176;
  const caption = !active
    ? '右手輔助（未通電・可拖曳）'
    : isSolenoid
      ? (rotDeg > 0 ? '四指＝電流↓ ・ 拇指＝右端 N' : '四指＝電流↑ ・ 拇指＝左端 N')
      : '拇指＝電流 I ・ 四指＝磁場 B';

  return `
    <g class="right-hand-aid" data-hand-mode="${mode}" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        <g transform="rotate(${rotDeg})">
          <!-- Natural transparent right-hand grip illustration -->
          <image href="./assets/hands/hand-grip.png" x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" />
          <!-- Thumb vector arrow aligned along thumb -->
          <line x1="0" y1="-34" x2="0" y2="-92" stroke="${thumbColor}" stroke-width="4" stroke-linecap="round" marker-end="url(#${isSolenoid ? 'arrow-b' : 'arrow-i'})" />
          <!-- Four-finger wrap arrow across FRONT (LEFT -> RIGHT) -->
          <path d="M -36 2 Q 2 10 46 2" fill="none" stroke="${fingerColor}" stroke-width="3.8" stroke-linecap="round" marker-end="url(#${isSolenoid ? 'arrow-i' : 'arrow-b'})" />
        </g>
      </g>
      ${floatingTag(0, 74, caption, active ? '#4c1d95' : '#64748b')}
    </g>
  `;
}

/**
 * 2-2a Cross-Section: Draggable Right-Hand Fist (⊙ Out of Page CCW vs ⊗ Into Page CW)
 */
export function renderFloatingRightHandCross(x, y, { wirePolarity = 1, active = true, opacity = 0.86 } = {}) {
  const isOut = wirePolarity > 0;
  const effOpacity = active ? opacity : Math.min(0.36, opacity * 0.45);

  const handBody = isOut
    ? `
      <!-- Natural transparent right-hand fist facing viewer (⊙ out of page, fingers curl CCW) -->
      <image href="./assets/hands/hand-fist-out.png" x="-58" y="-66" width="116" height="136" preserveAspectRatio="xMidYMid meet" />
      <!-- Green ⊙ thumb indicator -->
      <circle cx="4" cy="-6" r="10" fill="rgba(255,255,255,0.9)" stroke="#059669" stroke-width="2.2" />
      <circle cx="4" cy="-6" r="3.8" fill="#059669" />
      <!-- Bold CCW purple magnetic field arc -->
      <path d="M 52 10 A 52 52 0 1 0 28 45" fill="none" stroke="#7c3aed" stroke-width="4" stroke-linecap="round" marker-end="url(#arrow-b)" />
    `
    : `
      <!-- Palette-matched organic Bezier dorsal RIGHT-HAND fist (wrist bottom-right, thumb into page ⊗, fingers curl CW) -->
      <g>
        <!-- Forearm/wrist entering smoothly from bottom-right -->
        <path d="M 10 26 C 20 38, 28 48, 36 60 L 54 48 C 46 34, 38 22, 30 12 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" />
        <!-- Back of right hand + curled fingers wrapping CLOCKWISE (left -> top -> right) -->
        <path d="M -26 24 C -42 12, -46 -12, -34 -30 C -22 -46, 4 -50, 24 -38 C 40 -28, 46 -6, 36 16 C 28 32, 8 38, -10 34 C -18 32, -22 28, -26 24 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2.2" />
        <!-- Soft dorsal shading & natural knuckle creases -->
        <path d="M -30 -8 C -16 -14, 6 -14, 24 -4 C 32 2, 34 14, 24 24 C 12 32, -10 32, -22 22 C -32 14, -36 2, -30 -8 Z" fill="${SKIN_SHADE}" opacity="0.55" />
        <path d="M -24 -28 C -18 -20, -14 -14, -10 -10" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" />
        <path d="M -4 -42 C -2 -32, -1 -24, 0 -18" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" />
        <path d="M 18 -34 C 14 -26, 12 -20, 10 -14" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" />
        <path d="M 34 -12 C 26 -10, 20 -8, 15 -6" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" />
        <!-- Foreshortened thumb tucked on left pointing INTO page (⊗) -->
        <circle cx="-6" cy="2" r="13" fill="rgba(255,255,255,0.92)" stroke="#059669" stroke-width="2.4" />
        <line x1="-12" y1="-4" x2="0" y2="8" stroke="#059669" stroke-width="2.6" stroke-linecap="round" />
        <line x1="-12" y1="8" x2="0" y2="-4" stroke="#059669" stroke-width="2.6" stroke-linecap="round" />
        <!-- Bold CW purple magnetic field arc -->
        <path d="M -52 10 A 52 52 0 1 1 -28 45" fill="none" stroke="#7c3aed" stroke-width="4" stroke-linecap="round" marker-end="url(#arrow-b)" />
      </g>
    `;

  const caption = !active
    ? '右手輔助（未通電・可拖曳）'
    : isOut
      ? '拇指 ⊙ 出紙面 ・ 四指逆時針'
      : '拇指 ⊗ 入紙面 ・ 四指順時針';

  return `
    <g class="right-hand-aid" data-hand-mode="cross" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        ${handBody}
      </g>
      ${floatingTag(0, 74, caption, active ? '#4c1d95' : '#64748b')}
    </g>
  `;
}

/**
 * 2-3a Rail Wire: Draggable Natural Open Right Hand (Right-Hand Open-Palm Rule)
 *
 * Uses natural transparent hand-open-palm.png (214x360, true right hand, palm facing outward,
 * 4 straight fingers UP, thumb RIGHT).
 * - Never horizontally mirrored! Rotated 0° when B ↑ (N-up) or 180° when B ↓ (S-up).
 * - Displays crisp, unmistakable I (thumb), B (4 fingers), and F (palm outward) arrows & direction tags.
 */
export function renderFloatingRightHandOpenPalm(
  x,
  y,
  { currentPolarity = -1, fieldMode = 'up', forceDirX = -1, active = true, opacity = 0.86 } = {}
) {
  const isParallel = fieldMode === 'parallel';
  const bUp = fieldMode !== 'down';
  const iFront = currentPolarity < 0;
  const effOpacity = active ? opacity : Math.min(0.36, opacity * 0.45);
  const rotDeg = isParallel ? 0 : bUp ? 0 : 180;

  const w = 104;
  const h = 175;

  let overlayVectors = '';
  if (isParallel) {
    overlayVectors = `
      <line x1="-18" y1="30" x2="-18" y2="-56" stroke="#059669" stroke-width="3.6" marker-end="url(#arrow-i)" />
      <line x1="18" y1="30" x2="18" y2="-56" stroke="#7c3aed" stroke-width="3.6" marker-end="url(#arrow-b)" />
      ${floatingTag(0, 4, 'I ∥ B 平行不受力', '#4f46e5')}
    `;
  } else {
    const fDir = forceDirX !== 0 ? forceDirX : -1;
    const bDy = bUp ? -1 : 1;
    // B arrow along the 4 straight fingers (up when B↑, down when B↓)
    // I label on thumb (current direction back->front vs front->back)
    // F bold orange arrow pushing outward from palm along actual rail direction (← or →)
    const thumbSideX = bUp ? 42 : -42;
    const thumbSideY = bUp ? 12 : -12;
    overlayVectors = `
      <!-- B vector along 4 straight fingers -->
      <line x1="0" y1="${bDy * 8}" x2="0" y2="${bDy * 86}" stroke="#7c3aed" stroke-width="3.8" stroke-linecap="round" marker-end="url(#arrow-b)" />
      ${floatingTag(bUp ? -36 : 36, bDy * 66, bUp ? '四指 B↑' : '四指 B↓', '#7c3aed')}

      <!-- I vector indicator at thumb -->
      <circle cx="${thumbSideX}" cy="${thumbSideY}" r="10" fill="rgba(255,255,255,0.92)" stroke="#059669" stroke-width="2.2" />
      ${
        iFront
          ? `<circle cx="${thumbSideX}" cy="${thumbSideY}" r="3.8" fill="#059669" />`
          : `<line x1="${thumbSideX - 4.5}" y1="${thumbSideY - 4.5}" x2="${thumbSideX + 4.5}" y2="${thumbSideY + 4.5}" stroke="#059669" stroke-width="2.2" />
             <line x1="${thumbSideX - 4.5}" y1="${thumbSideY + 4.5}" x2="${thumbSideX + 4.5}" y2="${thumbSideY - 4.5}" stroke="#059669" stroke-width="2.2" />`
      }
      ${floatingTag(thumbSideX + (bUp ? 12 : -12), thumbSideY + 24, iFront ? '拇指 I(前)' : '拇指 I(後)', '#059669')}

      <!-- Bold F vector pushing straight out from palm center toward rail force direction -->
      <line x1="${fDir * 6}" y1="${bDy * 6}" x2="${fDir * 68}" y2="${bDy * 6}" stroke="#ea580c" stroke-width="4.8" stroke-linecap="round" marker-end="url(#arrow-f)" />
      ${floatingTag(fDir * 44, bDy * 6 - 20, fDir < 0 ? '掌心 F←' : '掌心 F→', '#ea580c')}
    `;
  }

  const caption = !active
    ? '右手開掌（未通電・可拖曳）'
    : isParallel
      ? 'I ∥ B（不受力 F = 0）'
      : '拖曳右手至導線上對照';

  return `
    <g class="right-hand-aid" data-hand-mode="open-palm" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        <g transform="rotate(${rotDeg})">
          <image href="./assets/hands/hand-open-palm.png" x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" />
        </g>
        ${overlayVectors}
      </g>
      ${floatingTag(0, 96, caption, active ? '#9a3412' : '#64748b')}
    </g>
  `;
}

/**
 * Shared HitLayer target factory for any freely draggable Right Hand overlay.
 * Allows dragging anywhere over the canvas, keyboard arrow nudging, and tap popover
 * (snap to apparatus, return to side dock, toggle translucency, or hide).
 */
export function createRightHandHitTarget({
  id,
  label,
  pos,
  snapPos,
  dockPos,
  setPos,
  store,
  popover,
}) {
  return {
    id,
    label: `${label}（拖曳移動至指定位置對照，點擊可貼齊裝置或調透明度）`,
    svgRect: { x: pos.x - 46, y: pos.y - 54, width: 92, height: 108 },
    zIndex: 8,
    draggable: true,
    onDragStart: () => ({ x: pos.x, y: pos.y }),
    onDragMove: (svgPt, startSvg, snap) => {
      const nx = clamp(snap.x + (svgPt.x - startSvg.x), 66, 814);
      const ny = clamp(snap.y + (svgPt.y - startSvg.y), 66, 392);
      store.update((s) => setPos(s, { x: nx, y: ny }));
    },
    onDragCancel: (snap) => {
      if (!snap) return;
      store.update((s) => setPos(s, { x: snap.x, y: snap.y }));
    },
    onKeyNudge: (dx, dy) => {
      store.update((s) => {
        const cur = pos;
        setPos(s, {
          x: clamp(cur.x + dx * 28, 66, 814),
          y: clamp(cur.y - dy * 28, 66, 392),
        });
      });
    },
    onTap: (el) => {
      const buildSpec = () => {
        const vo = store.getState().viewOpts;
        return {
          id: `pop-${id}`,
          title: '右手輔助工具',
          rebuild: buildSpec,
          groups: [
            {
              label: '快速定位',
              options: [
                {
                  text: '貼齊裝置對照',
                  closeAfter: true,
                  onClick: () => store.update((s) => setPos(s, { x: snapPos.x, y: snapPos.y })),
                },
                {
                  text: '歸回側邊停靠',
                  closeAfter: true,
                  onClick: () => store.update((s) => setPos(s, { x: dockPos.x, y: dockPos.y })),
                },
              ],
            },
            {
              label: '透明度（疊放導線上時可透視）',
              options: [
                {
                  text: '半透明 70%',
                  active: vo.rightHandOpacity <= 0.75,
                  onClick: () => store.update((s) => { s.viewOpts.rightHandOpacity = 0.7; }),
                },
                {
                  text: '清晰 95%',
                  active: vo.rightHandOpacity > 0.75,
                  onClick: () => store.update((s) => { s.viewOpts.rightHandOpacity = 0.95; }),
                },
              ],
            },
            {
              label: '顯示狀態',
              options: [
                {
                  text: '暫時隱藏右手（可由檢視設定重開）',
                  danger: true,
                  closeAfter: true,
                  onClick: () => store.update((s) => { s.viewOpts.showRightHandAid = false; }),
                },
              ],
            },
          ],
        };
      };
      popover.open(el, buildSpec());
    },
  };
}

/**
 * Compact SVG pill button for "+ 加磁針 (n/6)"
 */
export function renderAddCompassPill(x, y, count, max = 6) {
  const full = count >= max;
  return `
    <g filter="url(#soft-shadow)">
      <rect x="${x}" y="${y}" width="136" height="40" rx="10" fill="${full ? '#f1f5f9' : '#eff6ff'}" stroke="${full ? '#cbd5e1' : '#60a5fa'}" stroke-width="1.6" />
      <text x="${x + 68}" y="${y + 25}" text-anchor="middle" font-size="13" font-weight="700" fill="${full ? '#94a3b8' : '#1d4ed8'}">
        ${full ? `磁針已滿 (${count}/${max})` : `＋ 加磁針 (${count}/${max})`}
      </text>
    </g>
  `;
}
