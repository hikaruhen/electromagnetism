import { clamp } from '../core/coords.js';
import { getAutoOpenPalmEuler, render3DRightHandOpenPalm } from './rightHand3d.js';

/**
 * Natural, freely draggable semi-transparent Right-Hand Rule overlays (multi-instance 0..4).
 *
 * Palette matches site/assets/hands/hand-grip.png (#fdd2b3 highlight, #f7b78f base, #df9971 shade, #794229 ink).
 * NEVER horizontally mirrors a right hand — every pose and rotation preserves 100% true right-hand chirality.
 */

const SKIN_HI = '#fde0c8';
const SKIN = '#f8b991';
const SKIN_MID = '#eba47c';
const SKIN_DEEP = '#d28962';
const NAIL = '#fce7da';
const INK = '#794229';

function floatingTag(x, y, text, color = '#0f172a', bg = 'rgba(255,255,255,0.94)') {
  const estW = Math.max(62, text.length * 10.2 + 16);
  return `
    <g pointer-events="none">
      <rect x="${(x - estW / 2).toFixed(1)}" y="${(y - 10.5).toFixed(1)}" width="${estW.toFixed(1)}" height="21" rx="7" fill="${bg}" stroke="${color}" stroke-width="1.2" opacity="0.97" />
      <text x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.8" font-weight="800" fill="${color}">${text}</text>
    </g>
  `;
}

/**
 * 2-2a Straight Wire (tabletop NS & EW segments) & 2-2b Solenoid: Draggable Right-Hand Grip
 *
 * Canonical hand-grip.png (197x360):
 *   - Thumb points straight UP (-y SVG = +y World)
 *   - 4 curled fingers wrap across FRONT (top of wire) from LEFT to RIGHT (+x), nails on right
 * Pure 2D rotation around center preserves true right-hand chirality:
 *   rotDeg =   0 : Thumb UP (+y)    [vertical wire +I]
 *   rotDeg = 180 : Thumb DOWN (-y)  [vertical wire -I]
 *   rotDeg = +90 : Thumb RIGHT (+x) [horizontal wire +I & Solenoid right=N]
 *   rotDeg = -90 : Thumb LEFT (-x)  [horizontal wire -I & Solenoid left=N]
 */
export function renderFloatingRightHandGrip(x, y, { rotDeg = 0, mode = 'wire', active = true, opacity = 0.86 } = {}) {
  const isSolenoid = mode === 'solenoid';
  const thumbColor = isSolenoid ? '#7c3aed' : '#059669';
  const fingerColor = isSolenoid ? '#059669' : '#7c3aed';
  const effOpacity = active ? opacity : Math.min(0.42, opacity * 0.5);

  const w = 92;
  const h = 168;
  const isHoriz = Math.abs(Math.abs(rotDeg) - 90) < 10;
  const tagY = isHoriz ? 62 : 76;

  const caption = !active
    ? '右手輔助（未通電・可拖曳）'
    : isSolenoid
      ? (rotDeg > 0 ? '四指＝電流↓ ・ 拇指＝右端 N' : '四指＝電流↑ ・ 拇指＝左端 N')
      : '拇指＝電流 I ・ 四指＝上方 B';

  // For straight wire tabletop, also add a subtle dashed rear-wrap arrow showing opposite B direction BELOW the wire!
  const backWrapCue = !isSolenoid
    ? `<path d="M 32 -22 Q 0 -30 -32 -22" fill="none" stroke="${fingerColor}" stroke-width="2.4" stroke-dasharray="4 3" stroke-linecap="round" marker-end="url(#arrow-b)" opacity="0.62" />`
    : '';

  return `
    <g class="right-hand-aid" data-hand-mode="${mode}" data-rot-deg="${rotDeg}" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        <g transform="rotate(${rotDeg})">
          ${backWrapCue}
          <image href="./assets/hands/hand-grip.png" x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" />
          <!-- Thumb vector arrow aligned along thumb -->
          <line x1="0" y1="-32" x2="0" y2="-88" stroke="${thumbColor}" stroke-width="4" stroke-linecap="round" marker-end="url(#${isSolenoid ? 'arrow-b' : 'arrow-i'})" />
          <!-- Four-finger wrap arrow across FRONT (LEFT -> RIGHT) -->
          <path d="M -36 4 Q 2 13 44 4" fill="none" stroke="${fingerColor}" stroke-width="3.8" stroke-linecap="round" marker-end="url(#${isSolenoid ? 'arrow-i' : 'arrow-b'})" />
        </g>
      </g>
      ${floatingTag(0, tagY, caption, active ? '#4c1d95' : '#64748b')}
    </g>
  `;
}

/**
 * 2-2a Cross-Section (由上往下看垂直穿板導線): Natural Top-Down Gripping Right Hand
 *
 * Anatomically true top-down views of a right hand hugging a vertical wire at (0, 0):
 *  - isOut (⊙ current OUT toward viewer):
 *      Wrist enters from bottom-right; index finger (closest to viewer) & stacked fingers curve smoothly
 *      COUNTER-CLOCKWISE around the central wire aperture (right -> top -> left -> down-left);
 *      thumb tip & oval nail point straight up toward viewer on the inner-right rim beside ⊙.
 *  - !isOut (⊗ current INTO page away from viewer):
 *      Hand pronated thumb-down so pinky/dorsal edge is closest to viewer; wrist enters from bottom-left;
 *      dorsal metacarpals & curled fingers wrap smoothly CLOCKWISE around the central wire aperture
 *      (left -> top -> right -> down-right); thumb plunges downward beside ⊗.
 */
export function renderFloatingRightHandCross(x, y, { wirePolarity = 1, active = true, opacity = 0.86 } = {}) {
  const isOut = wirePolarity > 0;
  const effOpacity = active ? opacity : Math.min(0.42, opacity * 0.5);

  const handBody = isOut
    ? `
      <g>
        <!-- Wrist / forearm entering naturally from bottom-right -->
        <path d="M 28 32 C 42 46, 52 60, 62 72 L 32 82 C 22 68, 14 56, 6 44 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
        <path d="M 24 42 C 34 54, 42 66, 48 76 L 34 80 C 26 68, 18 56, 10 46 Z" fill="${SKIN_MID}" opacity="0.5" />

        <!-- Lower stacked fingers (ring & pinky peeking naturally underneath on outer-left arc) -->
        <path d="M -32 -14 C -46 -4, -48 16, -34 30 C -24 40, -8 44, 6 42 C 12 40, 14 34, 8 30 C -4 30, -18 26, -24 16 C -30 6, -28 -4, -24 -10 Z" fill="${SKIN_DEEP}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" />
        <!-- Middle finger peeking slightly above ring finger along top-left arc -->
        <path d="M -18 -34 C -36 -30, -48 -14, -44 6 C -40 22, -26 34, -10 34 C -2 34, 2 27, -4 23 C -16 22, -26 14, -28 2 C -30 -10, -22 -20, -10 -24 Z" fill="${SKIN_MID}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round" />

        <!-- Heel of palm & right-side metacarpal ridge -->
        <path d="M 22 -28 C 40 -18, 48 6, 40 28 C 34 42, 16 48, 2 44 C -8 40, -8 30, 2 24 C 14 22, 22 14, 22 0 C 22 -12, 14 -20, 4 -24 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
        <path d="M 28 -18 C 40 -8, 44 10, 36 26 C 30 36, 18 42, 8 40 C 20 34, 28 22, 28 4 C 28 -6, 26 -14, 24 -18 Z" fill="${SKIN_MID}" opacity="0.48" />

        <!-- Top-most INDEX FINGER (closest to viewer, wrapping cleanly CCW: right -> top -> left -> tip at bottom-left) -->
        <path d="M 32 -18 C 24 -38, 2 -46, -18 -38 C -36 -30, -44 -10, -36 10 C -32 20, -22 28, -10 28 C -2 28, 2 21, -2 15 C -6 10, -14 11, -18 5 C -24 -4, -22 -18, -10 -24 C 2 -29, 16 -24, 22 -12 C 25 -6, 34 -10, 32 -18 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round" />
        <!-- Soft top highlight along index finger arch -->
        <path d="M 22 -22 C 12 -36, -6 -40, -20 -32 C -30 -26, -36 -14, -34 -2 C -30 -12, -22 -22, -10 -27 C 4 -32, 16 -28, 22 -18 Z" fill="${SKIN_HI}" opacity="0.72" />
        <!-- Index knuckle creases & CCW-pointing fingertip nail -->
        <path d="M 4 -38 C 2 -32, 2 -27, 4 -24" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity="0.75" />
        <path d="M -26 -24 C -21 -19, -18 -16, -16 -14" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity="0.75" />
        <ellipse cx="-8" cy="21" rx="5.5" ry="4" transform="rotate(-24 -8 21)" fill="${NAIL}" stroke="${INK}" stroke-width="1.3" />

        <!-- Foreshortened RIGHT THUMB standing straight UP toward viewer (⊙) on inner-right rim -->
        <path d="M 10 26 C 22 26, 32 16, 30 4 C 28 -6, 18 -12, 8 -8 C 0 -5, -2 6, 2 16 C 4 22, 6 26, 10 26 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2" />
        <path d="M 12 22 C 20 22, 26 14, 25 5 C 24 -2, 16 -6, 10 -4 C 16 -2, 20 5, 19 13 C 18 18, 15 21, 12 22 Z" fill="${SKIN_MID}" opacity="0.45" />
        <!-- Thumb nail facing viewer on thumb tip -->
        <ellipse cx="14" cy="4" rx="6.2" ry="7.8" transform="rotate(14 14 4)" fill="${NAIL}" stroke="${INK}" stroke-width="1.4" />

        <!-- Central wire pass-through hole & green ⊙ indicator -->
        <circle cx="-1" cy="-2" r="10.5" fill="rgba(255,255,255,0.94)" stroke="#059669" stroke-width="2.3" />
        <circle cx="-1" cy="-2" r="4" fill="#059669" />

        <!-- Crisp CCW magnetic field curl arrow around outer fingers -->
        <path d="M 52 -4 A 52 52 0 1 0 18 49" fill="none" stroke="#7c3aed" stroke-width="4" stroke-linecap="round" marker-end="url(#arrow-b)" />
      </g>
    `
    : `
      <g>
        <!-- Wrist / forearm entering naturally from bottom-left (pronated right hand, thumb pointing straight DOWN ⊗) -->
        <path d="M -28 32 C -42 46, -52 60, -62 72 L -32 82 C -22 68, -14 56, -6 44 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
        <path d="M -24 42 C -34 54, -42 66, -48 76 L -34 80 C -26 68, -18 56, -10 46 Z" fill="${SKIN_MID}" opacity="0.5" />

        <!-- Lower stacked fingers (index & middle peeking underneath on outer-right arc, curling CW) -->
        <path d="M 32 -14 C 46 -4, 48 16, 34 30 C 24 40, 8 44, -6 42 C -12 40, -14 34, -8 30 C 4 30, 18 26, 24 16 C 30 6, 28 -4, 24 -10 Z" fill="${SKIN_DEEP}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" />
        <!-- Ring finger layer -->
        <path d="M 18 -34 C 36 -30, 48 -14, 44 6 C 40 22, 26 34, 10 34 C 2 34, -2 27, 4 23 C 16 22, 26 14, 28 2 C 30 -10, 22 -20, 10 -24 Z" fill="${SKIN_MID}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round" />

        <!-- Dorsal back of right hand (left-side metacarpals + subtle tendon shading) -->
        <path d="M -22 -28 C -40 -18, -48 6, -40 28 C -34 42, -16 48, -2 44 C 8 40, 8 30, -2 24 C -14 22, -22 14, -22 0 C -22 -12, -14 -20, -4 -24 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" />
        <!-- Subtle dorsal tendon lines -->
        <path d="M -32 22 C -32 8, -28 -6, -22 -16" fill="none" stroke="${INK}" stroke-width="1.2" opacity="0.45" stroke-linecap="round" />
        <path d="M -24 30 C -22 18, -18 6, -12 -6" fill="none" stroke="${INK}" stroke-width="1.2" opacity="0.45" stroke-linecap="round" />

        <!-- Top-most PINKY / DORSAL FINGER ARCH (closest to viewer when thumb points DOWN, wrapping cleanly CW: left -> top -> right -> tip at bottom-right) -->
        <path d="M -32 -18 C -24 -38, -2 -46, 18 -38 C 36 -30, 44 -10, 36 10 C 32 20, 22 28, 10 28 C 2 28, -2 21, 2 15 C 6 10, 14 11, 18 5 C 24 -4, 22 -18, 10 -24 C -2 -29, -16 -24, -22 -12 C -25 -6, -34 -10, -32 -18 Z" fill="${SKIN}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round" />
        <path d="M -22 -22 C -12 -36, 6 -40, 20 -32 C 30 -26, 36 -14, 34 -2 C 30 -12, 22 -22, 10 -27 C -4 -32, -16 -28, -22 -18 Z" fill="${SKIN_HI}" opacity="0.7" />
        <!-- Knuckle creases & CW-pointing fingertip nail -->
        <path d="M -4 -38 C -2 -32, -2 -27, -4 -24" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity="0.75" />
        <path d="M 26 -24 C 21 -19, 18 -16, 16 -14" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity="0.75" />
        <ellipse cx="8" cy="21" rx="5.2" ry="3.8" transform="rotate(24 8 21)" fill="${NAIL}" stroke="${INK}" stroke-width="1.3" />

        <!-- Thumb base plunging downward into board (⊗) -->
        <path d="M -14 22 C -22 14, -20 0, -10 -6 C -4 -9, 2 -4, 0 4 C -2 12, -6 22, -14 22 Z" fill="${SKIN_MID}" stroke="${INK}" stroke-width="1.8" />

        <!-- Central wire pass-through hole & green ⊗ indicator -->
        <circle cx="1" cy="-2" r="10.5" fill="rgba(255,255,255,0.94)" stroke="#059669" stroke-width="2.3" />
        <line x1="-4.5" y1="-7.5" x2="6.5" y2="3.5" stroke="#059669" stroke-width="2.4" stroke-linecap="round" />
        <line x1="-4.5" y1="3.5" x2="6.5" y2="-7.5" stroke="#059669" stroke-width="2.4" stroke-linecap="round" />

        <!-- Crisp CW magnetic field curl arrow around outer fingers -->
        <path d="M -52 -4 A 52 52 0 1 1 -18 49" fill="none" stroke="#7c3aed" stroke-width="4" stroke-linecap="round" marker-end="url(#arrow-b)" />
      </g>
    `;

  const caption = !active
    ? '俯視右手（未通電・可拖曳）'
    : isOut
      ? '拇指 ⊙ 出紙面 ・ 四指逆時針'
      : '拇指 ⊗ 入紙面 ・ 四指順時針';

  return `
    <g class="right-hand-aid" data-hand-mode="cross" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})">
      <g opacity="${effOpacity.toFixed(2)}">
        ${handBody}
      </g>
      ${floatingTag(0, 68, caption, active ? '#4c1d95' : '#64748b')}
    </g>
  `;
}

/**
 * 2-3a Rail Wire (3/4 Oblique Horseshoe Magnet View):
 * True 3D XYZ-Rotatable Right-Hand Open-Palm Model!
 * Automatically aligns in exact SO(3) to (I, B, F) when autoAlign=true,
 * and allows arbitrary X / Y / Z 3D rotation via direct ↻3D knob or popover sliders.
 */
export function renderFloatingRightHandOpenPalm(
  x,
  y,
  {
    currentPolarity = -1,
    fieldMode = 'up',
    rx = 0,
    ry = 0,
    rz = 0,
    scale = 1.5,
    autoAlign = true,
    active = true,
    opacity = 0.86,
  } = {}
) {
  const auto = getAutoOpenPalmEuler(currentPolarity, fieldMode);
  const effRx = autoAlign ? auto.rx : rx;
  const effRy = autoAlign ? auto.ry : ry;
  const effRz = autoAlign ? auto.rz : rz;
  return render3DRightHandOpenPalm(x, y, {
    rx: effRx,
    ry: effRy,
    rz: effRz,
    scale,
    autoAlign,
    isParallel: fieldMode === 'parallel',
    active,
    opacity,
  });
}

/**
 * Shared HitLayer target factory for any freely draggable Right Hand overlay (multi-instance 0..4).
 */
export function createRightHandHitTarget({
  id,
  label,
  pos,
  boxSize = { w: 92, h: 108 },
  snapPos,
  dockPos,
  setPos,
  canRemove = true,
  onRemove = null,
  extraGroups = null,
  store,
  popover,
}) {
  return {
    id,
    label: `${label}（拖曳移動至指定位置對照，點擊可貼齊、旋轉、調透明度或移除）`,
    svgRect: { x: pos.x - boxSize.w / 2, y: pos.y - boxSize.h / 2, width: boxSize.w, height: boxSize.h },
    zIndex: 8,
    draggable: true,
    onDragStart: () => ({ x: pos.x, y: pos.y }),
    onDragMove: (svgPt, startSvg, snap) => {
      const nx = clamp(snap.x + (svgPt.x - startSvg.x), 60, 820);
      const ny = clamp(snap.y + (svgPt.y - startSvg.y), 60, 396);
      store.update((s) => setPos(s, { x: nx, y: ny }));
    },
    onDragCancel: (snap) => {
      if (!snap) return;
      store.update((s) => setPos(s, { x: snap.x, y: snap.y }));
    },
    onKeyNudge: (dx, dy) => {
      store.update((s) => {
        setPos(s, {
          x: clamp(pos.x + dx * 28, 60, 820),
          y: clamp(pos.y - dy * 28, 60, 396),
        });
      });
    },
    onTap: (el) => {
      const buildSpec = () => {
        const vo = store.getState().viewOpts;
        const groups = [];
        if (typeof extraGroups === 'function') {
          groups.push(...extraGroups(store.getState()));
        }
        groups.push(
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
          }
        );

        const manageOpts = [];
        if (canRemove && onRemove) {
          manageOpts.push({
            text: '移除此右手',
            danger: true,
            closeAfter: true,
            onClick: onRemove,
          });
        }
        manageOpts.push({
          text: '全部隱藏（可於檢視設定重開）',
          closeAfter: true,
          onClick: () => store.update((s) => { s.viewOpts.showRightHandAid = false; }),
        });
        groups.push({ label: '右手管理', options: manageOpts });

        return {
          id: `pop-${id}`,
          title: '右手輔助工具',
          rebuild: buildSpec,
          groups,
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
      <rect x="${x}" y="${y}" width="128" height="38" rx="10" fill="${full ? '#f1f5f9' : '#eff6ff'}" stroke="${full ? '#cbd5e1' : '#60a5fa'}" stroke-width="1.6" />
      <text x="${x + 64}" y="${y + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${full ? '#94a3b8' : '#1d4ed8'}">
        ${full ? `磁針已滿 (${count}/${max})` : `＋ 加磁針 (${count}/${max})`}
      </text>
    </g>
  `;
}

/**
 * Compact SVG pill button for "+ 加右手 (n/4)"
 */
export function renderAddHandPill(x, y, count, max = 4) {
  const full = count >= max;
  return `
    <g filter="url(#soft-shadow)">
      <rect x="${x}" y="${y}" width="128" height="38" rx="10" fill="${full ? '#f1f5f9' : '#fff7ed'}" stroke="${full ? '#cbd5e1' : '#fb923c'}" stroke-width="1.6" />
      <text x="${x + 64}" y="${y + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${full ? '#94a3b8' : '#c2410c'}">
        ${full ? `右手已滿 (${count}/${max})` : `＋ 加右手 (${count}/${max})`}
      </text>
    </g>
  `;
}

/**
 * Compact SVG pill button for "+ 加磁鐵 (n/6)"
 */
export function renderAddMagnetPill(x, y, count, max = 6) {
  const full = count >= max;
  return `
    <g filter="url(#soft-shadow)">
      <rect x="${x}" y="${y}" width="128" height="38" rx="10" fill="${full ? '#f1f5f9' : '#fef2f2'}" stroke="${full ? '#cbd5e1' : '#f87171'}" stroke-width="1.6" />
      <text x="${x + 64}" y="${y + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${full ? '#94a3b8' : '#b91c1c'}">
        ${full ? `磁鐵已滿 (${count}/${max})` : `＋ 加磁鐵 (${count}/${max})`}
      </text>
    </g>
  `;
}
