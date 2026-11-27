/**
 * Anatomically true Right-Hand Rule SVG visual aids (zero external assets).
 *
 * CRITICAL CHIRALITY RULE:
 *   NEVER horizontally mirror a right hand (scale(-1, 1) turns a right hand into a left hand!).
 *   - In-plane wire & solenoid grips use pure 2D rotation around +z, which preserves 3D right-handedness.
 *   - Out-of-page (⊙) and into-page (⊗) use two distinct dedicated right-hand views.
 *   - Open-palm rule (2-3A) uses 4 anatomically verified right-hand views for (I front/back) x (B up/down).
 */

const SKIN_FILL = '#fde2c4';
const SKIN_SHADE = '#f3c497';
const SKIN_STROKE = '#9a5b32';
const NAIL_FILL = '#fff5eb';

/**
 * Canonical Right-Hand Grip around a vertical rod/coil:
 *   - Thumb points UP (-y in SVG = +y in World).
 *   - Four curled fingers wrap across the FRONT of the rod from LEFT to RIGHT (+x), fingertips on the right.
 *   - Palm wraps around the back of the rod.
 *
 * Pure 2D SVG rotation preserves right-handedness:
 *   rot =   0 deg : Thumb UP (+y),    front fingers LEFT -> RIGHT (+x)
 *   rot = 180 deg : Thumb DOWN (-y),  front fingers RIGHT -> LEFT (-x)
 *   rot = +90 deg : Thumb RIGHT (+x), front fingers TOP -> BOTTOM (-y)  [Textbook Fig 2-19 Solenoid right=N]
 *   rot = -90 deg : Thumb LEFT (-x),  front fingers BOTTOM -> TOP (+y)  [Solenoid left=N]
 */
function rightHandGripGraphic(cx, cy, rotDeg, { mode = 'wire', scale = 1.0 } = {}) {
  const isSolenoid = mode === 'solenoid';
  const thumbColor = isSolenoid ? '#7c3aed' : '#059669';
  const fingerColor = isSolenoid ? '#059669' : '#7c3aed';

  return `
    <g transform="translate(${cx}, ${cy}) scale(${scale}) rotate(${rotDeg})">
      <!-- Rod / coil core behind fingers -->
      <rect x="-7" y="-44" width="14" height="88" rx="6" fill="${isSolenoid ? '#cbd5e1' : '#d97706'}" stroke="${isSolenoid ? '#64748b' : '#92400e'}" stroke-width="1.6" />

      <!-- Back palm / wrist behind rod on the left side -->
      <path d="M -28 24 C -36 16, -34 -14, -22 -22 L -6 -22 L -6 24 Z" fill="${SKIN_SHADE}" stroke="${SKIN_STROKE}" stroke-width="1.5" />
      <!-- Wrist cuff -->
      <path d="M -26 23 L -22 36 L 6 36 L 10 23 Z" fill="#e2e8f0" stroke="#64748b" stroke-width="1.3" />

      <!-- Right Thumb pointing UP along rod -->
      <path d="M -14 -14 C -18 -30, -14 -45, -4 -46 C 5 -47, 8 -34, 6 -16 Z" fill="${SKIN_FILL}" stroke="${SKIN_STROKE}" stroke-width="1.6" />
      <!-- Thumb nail (facing slightly right-front) -->
      <ellipse cx="-2" cy="-38" rx="3.4" ry="4.8" fill="${NAIL_FILL}" stroke="${SKIN_STROKE}" stroke-width="0.9" />

      <!-- Four curled fingers wrapping OVER the front of the rod from LEFT to RIGHT -->
      <rect x="-19" y="-16" width="38" height="10" rx="5" fill="${SKIN_FILL}" stroke="${SKIN_STROKE}" stroke-width="1.4" />
      <rect x="-20" y="-6"  width="41" height="10" rx="5" fill="${SKIN_FILL}" stroke="${SKIN_STROKE}" stroke-width="1.4" />
      <rect x="-19" y="4"   width="39" height="10" rx="5" fill="${SKIN_FILL}" stroke="${SKIN_STROKE}" stroke-width="1.4" />
      <rect x="-17" y="14"  width="34" height="9"  rx="4.5" fill="${SKIN_FILL}" stroke="${SKIN_STROKE}" stroke-width="1.4" />

      <!-- Fingernails on the RIGHT tips (proving fingers curl LEFT -> RIGHT in front!) -->
      <rect x="12" y="-14" width="5" height="6" rx="2" fill="${NAIL_FILL}" stroke="${SKIN_STROKE}" stroke-width="0.8" />
      <rect x="14" y="-4"  width="5" height="6" rx="2" fill="${NAIL_FILL}" stroke="${SKIN_STROKE}" stroke-width="0.8" />
      <rect x="13" y="6"   width="5" height="6" rx="2" fill="${NAIL_FILL}" stroke="${SKIN_STROKE}" stroke-width="0.8" />
      <rect x="10" y="15.5" width="4.5" height="5.5" rx="2" fill="${NAIL_FILL}" stroke="${SKIN_STROKE}" stroke-width="0.8" />

      <!-- Thumb direction arrow (I for wire, B/N for solenoid) -->
      <line x1="-22" y1="-16" x2="-22" y2="-46" stroke="${thumbColor}" stroke-width="3.2" stroke-linecap="round" marker-end="url(#${isSolenoid ? 'arrow-b' : 'arrow-i'})" />

      <!-- Four-finger wrap arrow across FRONT (LEFT -> RIGHT) -->
      <path d="M -14 0 Q 2 3 26 0" fill="none" stroke="${fingerColor}" stroke-width="3" stroke-linecap="round" marker-end="url(#${isSolenoid ? 'arrow-i' : 'arrow-b'})" />
    </g>
  `;
}

/**
 * 2-2a Tabletop Straight Wire Ampère Right-Hand Rule Card
 * wireOrientation: 'NS' | 'EW'
 * wirePolarity: +1 (S->N or W->E) | -1 (N->S or E->W)
 */
export function renderRightHandAmpereWireCard(x, y, { wireOrientation, wirePolarity, active }) {
  let rotDeg = 0;
  let dirHint = '拇指↑（南→北）｜上方偏東、下方偏西';
  if (wireOrientation === 'NS') {
    rotDeg = wirePolarity > 0 ? 0 : 180;
    dirHint = wirePolarity > 0 ? '拇指↑：上方→右(東)、下方→左(西)' : '拇指↓：上方→左(西)、下方→右(東)';
  } else {
    rotDeg = wirePolarity > 0 ? 90 : -90;
    dirHint = wirePolarity > 0 ? '拇指→：上方→下(南)、下方→上(北)' : '拇指←：上方→上(北)、下方→下(南)';
  }

  return `
    <g class="right-hand-aid" transform="translate(${x}, ${y})" filter="url(#soft-shadow)">
      <rect x="0" y="0" width="168" height="162" rx="12" fill="#ffffff" stroke="#a78bfa" stroke-width="1.6" />
      <text x="10" y="20" font-size="12" font-weight="800" fill="#4c1d95">安培右手定則（長直導線）</text>
      <g opacity="${active ? '1' : '0.35'}">
        ${rightHandGripGraphic(84, 80, rotDeg, { mode: 'wire', scale: 0.92 })}
      </g>
      ${
        active
          ? `<text x="84" y="138" text-anchor="middle" font-size="10.5" font-weight="700" fill="#059669">拇指＝電流 I　四指＝磁場 B</text>
             <text x="84" y="153" text-anchor="middle" font-size="9.5" fill="#475569">${dirHint}</text>`
          : `<text x="84" y="144" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">未通電（無導線磁場）</text>`
      }
    </g>
  `;
}

/**
 * 2-2a Cross-Section Ampère Right-Hand Rule Card (⊙ Out of Page vs ⊗ Into Page)
 * Dedicated anatomically true right-hand views (never horizontally flipped!).
 */
export function renderRightHandAmpereCrossCard(x, y, { wirePolarity, active }) {
  const isOut = wirePolarity > 0;

  // Dedicated anatomically recognizable right-hand fist viewed along thumb axis (with wrist & segmented curled fingers)
  const handSvg = isOut
    ? `
      <!-- ⊙ Out of page: Right fist facing viewer; thumb tip ⊙ in front-center, 4 segmented curled fingers wrap CCW -->
      <g transform="translate(86, 78)">
        <!-- Wrist extending down-right -->
        <path d="M 10 18 L 28 36 L 8 42 L -6 22 Z" fill="#e2e8f0" stroke="#64748b" stroke-width="1.3" />
        <!-- Four segmented curled fingers wrapping COUNTERCLOCKWISE around the center -->
        <path d="M 14 22 C 30 16, 34 -4, 24 -20 C 16 -30, -4 -32, -16 -24 C -28 -16, -30 4, -20 18 C -12 28, 4 28, 14 22 Z" fill="${SKIN_FILL}" stroke="${SKIN_STROKE}" stroke-width="1.6" />
        <!-- Finger separation ridges & knuckles -->
        <path d="M 24 -6 L 12 -3" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <path d="M 10 -26 L 6 -13" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <path d="M -14 -22 L -8 -11" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <path d="M -25 2 L -13 2" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <!-- Fingertip & nail curving CCW toward bottom-right -->
        <ellipse cx="-12" cy="17" rx="5.5" ry="4" transform="rotate(28 -12 17)" fill="${NAIL_FILL}" stroke="${SKIN_STROKE}" stroke-width="1" />
        <!-- Right Thumb tip pointing straight OUT toward viewer (⊙) -->
        <circle cx="2" cy="-1" r="12.5" fill="${SKIN_FILL}" stroke="${SKIN_STROKE}" stroke-width="1.8" />
        <path d="M -5 -7 Q 2 -11 9 -7" fill="none" stroke="${SKIN_STROKE}" stroke-width="1" opacity="0.7" />
        <circle cx="2" cy="-1" r="4.4" fill="#059669" />
        <!-- Bold CCW purple magnetic field arc around fist -->
        <path d="M 38 4 A 38 38 0 1 0 20 33" fill="none" stroke="#7c3aed" stroke-width="3.2" stroke-linecap="round" marker-end="url(#arrow-b)" />
      </g>
    `
    : `
      <!-- ⊗ Into page: Right fist seen from wrist/back side as thumb points INTO page; 4 fingers wrap CW -->
      <g transform="translate(86, 78)">
        <!-- Wrist extending down-left -->
        <path d="M -10 18 L -28 36 L -8 42 L 6 22 Z" fill="#e2e8f0" stroke="#64748b" stroke-width="1.3" />
        <!-- Back of right fist wrapping CLOCKWISE -->
        <path d="M -14 22 C -30 16, -34 -4, -24 -20 C -16 -30, 4 -32, 16 -24 C 28 -16, 30 4, 20 18 C 12 28, -4 28, -14 22 Z" fill="${SKIN_SHADE}" stroke="${SKIN_STROKE}" stroke-width="1.6" />
        <!-- Back knuckle ridges -->
        <path d="M -24 -6 L -12 -3" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <path d="M -10 -26 L -6 -13" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <path d="M 14 -22 L 8 -11" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <path d="M 25 2 L 13 2" stroke="${SKIN_STROKE}" stroke-width="1.3" stroke-linecap="round" />
        <!-- Thumb base receding INTO page (⊗) -->
        <circle cx="-2" cy="-1" r="12.5" fill="#ffffff" stroke="#059669" stroke-width="2" />
        <line x1="-8" y1="-7" x2="4" y2="5" stroke="#059669" stroke-width="2.4" stroke-linecap="round" />
        <line x1="-8" y1="5" x2="4" y2="-7" stroke="#059669" stroke-width="2.4" stroke-linecap="round" />
        <!-- Bold CW purple magnetic field arc around fist -->
        <path d="M -38 4 A 38 38 0 1 1 -20 33" fill="none" stroke="#7c3aed" stroke-width="3.2" stroke-linecap="round" marker-end="url(#arrow-b)" />
      </g>
    `;

  return `
    <g class="right-hand-aid" transform="translate(${x}, ${y})" filter="url(#soft-shadow)">
      <rect x="0" y="0" width="172" height="162" rx="12" fill="#ffffff" stroke="#a78bfa" stroke-width="1.6" />
      <text x="10" y="20" font-size="12" font-weight="800" fill="#4c1d95">安培右手定則（穿板視角）</text>
      <g opacity="${active ? '1' : '0.35'}">
        ${handSvg}
      </g>
      ${
        active
          ? `<text x="86" y="138" text-anchor="middle" font-size="10.8" font-weight="700" fill="#059669">${isOut ? '拇指 ⊙ 朝向你（出紙面）' : '拇指 ⊗ 指向內（入紙面）'}</text>
             <text x="86" y="153" text-anchor="middle" font-size="10.5" font-weight="700" fill="#7c3aed">${isOut ? '四指逆時針 → 磁場逆時針' : '四指順時針 → 磁場順時針'}</text>`
          : `<text x="86" y="144" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">未通電（無導線磁場）</text>`
      }
    </g>
  `;
}

/**
 * 2-2b Solenoid Ampère Right-Hand Rule Card
 * axisSign: +1 (Right end N, front current DOWN -> rotDeg = +90)
 *         | -1 (Left end N, front current UP   -> rotDeg = -90)
 */
export function renderRightHandAmpereSolenoidCard(x, y, { axisSign, active }) {
  const rotDeg = axisSign >= 0 ? 90 : -90;
  const nSide = axisSign >= 0 ? '右端 N 極' : '左端 N 極';
  const curDir = axisSign >= 0 ? '前方電流 ↓' : '前方電流 ↑';

  return `
    <g class="right-hand-aid" transform="translate(${x}, ${y})" filter="url(#soft-shadow)">
      <rect x="0" y="0" width="188" height="160" rx="12" fill="#ffffff" stroke="#a78bfa" stroke-width="1.6" />
      <text x="10" y="20" font-size="12" font-weight="800" fill="#4c1d95">安培右手定則（螺線管）</text>
      <g opacity="${active ? '1' : '0.35'}">
        ${rightHandGripGraphic(94, 78, rotDeg, { mode: 'solenoid', scale: 0.94 })}
      </g>
      ${
        active
          ? `<text x="94" y="136" text-anchor="middle" font-size="10.8" font-weight="700" fill="#059669">四指沿${curDir}</text>
             <text x="94" y="152" text-anchor="middle" font-size="11" font-weight="800" fill="#7c3aed">大拇指指向 → ${nSide}</text>`
          : `<text x="94" y="142" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">未通電（線圈無磁場）</text>`
      }
    </g>
  `;
}

/**
 * 2-3A Right-Hand Open-Palm Rule Card (Textbook Fig 2-23)
 *
 * View orientation inside card:
 *   - Vertical axis on card = Real vertical magnetic field B (↑ N-up / ↓ S-up)
 *   - Horizontal axis on card = Real rail force F (← Left / → Right)
 *   - Depth axis (⊙ toward viewer / ⊗ away) = Real short-rod current I (前/下 vs 後/上)
 *
 * True 3D right-hand open-palm check (4 states):
 *   1. B ↑, I 前(⊙) => Right palm faces LEFT (← F)
 *   2. B ↑, I 後(⊗) => Right palm faces RIGHT (→ F)
 *   3. B ↓, I 前(⊙) => Right palm faces RIGHT (→ F)
 *   4. B ↓, I 後(⊗) => Right palm faces LEFT (← F)
 */
export function renderRightHandOpenPalmCard(x, y, { currentPolarity, fieldMode, forceDirX, active }) {
  const isParallel = fieldMode === 'parallel';
  const bUp = fieldMode !== 'down';
  const iFront = currentPolarity < 0; // -1 = back->front (前)

  let palmSvg = '';
  if (isParallel) {
    palmSvg = `
      <g transform="translate(86, 76)">
        <line x1="-26" y1="22" x2="-26" y2="-24" stroke="#059669" stroke-width="3.2" marker-end="url(#arrow-i)" />
        <line x1="26" y1="22" x2="26" y2="-24" stroke="#7c3aed" stroke-width="3.2" marker-end="url(#arrow-b)" />
        <text x="0" y="4" text-anchor="middle" font-size="15" font-weight="800" fill="#4f46e5">I ∥ B</text>
        <text x="0" y="24" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">平行不受力 F = 0</text>
      </g>
    `;
  } else {
    // Draw true side-3D open right hand:
    // Four extended fingers point along B (up or down), thumb points along I (out/front or in/back), palm faces F (left or right)!
    const fingerDirY = bUp ? -1 : 1; // -1 = UP in SVG, +1 = DOWN in SVG
    const palmDirX = forceDirX !== 0 ? forceDirX : -1; // -1 = palm faces LEFT, +1 = palm faces RIGHT
    const palmColor = palmDirX < 0 ? SKIN_FILL : SKIN_FILL;

    // Hand slab centered at (86, 80)
    const fStartY = fingerDirY * 4;
    const fEndY = fingerDirY * 42;
    const palmMidY = fingerDirY * 14;
    const thumbX = iFront ? -palmDirX * 20 : -palmDirX * 16;
    const thumbY = -fingerDirY * 2;

    palmSvg = `
      <g transform="translate(86, 82)">
        <!-- Wrist cuff -->
        <rect x="-10" y="${bUp ? 12 : -26}" width="20" height="13" rx="3" fill="#e2e8f0" stroke="#64748b" stroke-width="1.2" />
        <!-- Connected thumb extending organically from palm base -->
        <path d="M ${-palmDirX * 8} ${bUp ? 10 : -10} Q ${thumbX} ${bUp ? 12 : -12} ${thumbX} ${thumbY} Q ${thumbX} ${bUp ? -10 : 10} ${-palmDirX * 6} ${bUp ? -6 : 6} Z" fill="${iFront ? SKIN_FILL : SKIN_SHADE}" stroke="${SKIN_STROKE}" stroke-width="1.5" />
        <!-- Palm / hand blade with four straight fingers -->
        <rect x="-11" y="${bUp ? -40 : -14}" width="22" height="54" rx="8" fill="${palmColor}" stroke="${SKIN_STROKE}" stroke-width="1.6" />
        <!-- Four straight fingers lines -->
        <line x1="-5" y1="${bUp ? -40 : 12}" x2="-5" y2="${bUp ? -12 : 40}" stroke="${SKIN_STROKE}" stroke-width="1.1" />
        <line x1="0"  y1="${bUp ? -40 : 12}" x2="0"  y2="${bUp ? -12 : 40}" stroke="${SKIN_STROKE}" stroke-width="1.1" />
        <line x1="5"  y1="${bUp ? -40 : 12}" x2="5"  y2="${bUp ? -12 : 40}" stroke="${SKIN_STROKE}" stroke-width="1.1" />

        <!-- Highlighted PALM side edge (bright orange glow showing palm-outward face!) -->
        <line x1="${palmDirX * 11}" y1="${bUp ? -32 : -8}" x2="${palmDirX * 11}" y2="${bUp ? 8 : 32}" stroke="#ea580c" stroke-width="3.2" stroke-linecap="round" />

        <!-- Thumb tip direction indicator (⊙ toward viewer / ⊗ away) -->
        <circle cx="${thumbX}" cy="${thumbY}" r="8.5" fill="${iFront ? SKIN_FILL : '#ffffff'}" stroke="${iFront ? SKIN_STROKE : '#059669'}" stroke-width="1.6" />
        ${
          iFront
            ? `<circle cx="${thumbX}" cy="${thumbY}" r="3.4" fill="#059669" />`
            : `<line x1="${thumbX - 4}" y1="${thumbY - 4}" x2="${thumbX + 4}" y2="${thumbY + 4}" stroke="#059669" stroke-width="2" />
               <line x1="${thumbX - 4}" y1="${thumbY + 4}" x2="${thumbX + 4}" y2="${thumbY - 4}" stroke="#059669" stroke-width="2" />`
        }
        <text x="${thumbX}" y="${thumbY + 22}" text-anchor="middle" font-size="10" font-weight="800" fill="#059669">拇指 I(${iFront ? '前⊙' : '後⊗'})</text>

        <!-- B Vector (Four straight fingers) -->
        <line x1="0" y1="${fStartY}" x2="0" y2="${fEndY + fingerDirY * 10}" stroke="#7c3aed" stroke-width="3" marker-end="url(#arrow-b)" />
        <text x="18" y="${fEndY}" font-size="10.5" font-weight="800" fill="#7c3aed">四指 B${bUp ? '↑' : '↓'}</text>

        <!-- F Vector (Pushing straight OUT from palm face!) -->
        <line x1="${palmDirX * 13}" y1="${palmMidY}" x2="${palmDirX * 56}" y2="${palmMidY}" stroke="#ea580c" stroke-width="3.8" stroke-linecap="round" marker-end="url(#arrow-f)" />
        <text x="${palmDirX * 42}" y="${palmMidY - 9}" text-anchor="middle" font-size="11" font-weight="800" fill="#ea580c">掌心 F${palmDirX < 0 ? '←' : '→'}</text>
      </g>
    `;
  }

  return `
    <g class="right-hand-aid" transform="translate(${x}, ${y})" filter="url(#soft-shadow)">
      <rect x="0" y="0" width="174" height="172" rx="12" fill="#ffffff" stroke="#fdba74" stroke-width="1.6" />
      <text x="10" y="20" font-size="12" font-weight="800" fill="#9a3412">右手開掌定則（立體對照）</text>
      <g opacity="${active ? '1' : '0.35'}">
        ${palmSvg}
      </g>
      ${
        active
          ? `<text x="87" y="160" text-anchor="middle" font-size="10" font-weight="700" fill="#475569">拇指 I・四指 B・掌心向外 F</text>`
          : `<text x="87" y="160" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">未通電（I = 0，不受力）</text>`
      }
    </g>
  `;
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
