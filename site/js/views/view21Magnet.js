import { clamp, svgToWorld, worldToSvg } from '../core/coords.js';
import {
  evaluateMagnetField,
  isInsideMagnetBody,
  stepMagnetization,
  traceMagneticFieldLines,
} from '../physics/magnetField.js';
import { COMPASS_DYNAMICS, stepCompassNeedle } from '../physics/compassDynamics.js';
import { STATUS } from '../physics/constants.js';
import { MAX_MAGNETS, MIN_MAGNETS } from '../state/store.js';
import { renderAddCompassPill, renderAddMagnetPill } from '../ui/rightHandAid.js';
import { renderCompass, svgDefs } from '../ui/svgPrimitives.js';

const ORIGIN = { x: 440, y: 230 };
const SCALE = 44;

let rotatingMagnetId = null;

function applyPresetSetup(cfg, setup) {
  cfg.magnetSetup = setup;
  if (setup === 'single-bar') {
    cfg.magnets = [
      { id: 'mag-1', type: 'bar', x: 0, y: 0, angle: Math.PI, halfLength: 1.65, strength: 1, flipped: false },
    ];
  } else if (setup === 'unlike-bars') {
    cfg.magnets = [
      { id: 'mag-1', type: 'bar', x: -3.2, y: 0, angle: 0, halfLength: 1.55, strength: 1, flipped: false },
      { id: 'mag-2', type: 'bar', x: 3.2, y: 0, angle: 0, halfLength: 1.55, strength: 1, flipped: false },
    ];
  } else if (setup === 'like-bars') {
    cfg.magnets = [
      { id: 'mag-1', type: 'bar', x: -3.2, y: 0, angle: 0, halfLength: 1.55, strength: 1, flipped: false },
      { id: 'mag-2', type: 'bar', x: 3.2, y: 0, angle: Math.PI, halfLength: 1.55, strength: 1, flipped: false },
    ];
  } else if (setup === 'u-magnet') {
    cfg.magnets = [
      { id: 'mag-1', type: 'u', x: -0.6, y: 0, angle: 0, halfLength: 1.75, armHalfSep: 1.15, strength: 1, flipped: false },
    ];
  }
}

/**
 * Compute world & SVG coordinates of a magnet's direct 360-deg rotation handle knob.
 * - Bar magnet: just outside +halfLength along mag.angle
 * - U magnet: just outside curved back yoke along mag.angle + PI
 */
function getRotateHandlePos(mag) {
  const halfLen = mag.halfLength ?? (mag.type === 'u' ? 1.75 : 1.65);
  const localDist = mag.type === 'u' ? -(halfLen + 0.88) : halfLen + 0.68;
  const wx = mag.x + localDist * Math.cos(mag.angle || 0);
  const wy = mag.y + localDist * Math.sin(mag.angle || 0);
  const svg = worldToSvg(wx, wy, ORIGIN, SCALE);
  return { wx, wy, x: svg.x, y: svg.y };
}

function renderRotateHandleSvg(mag) {
  const sp = worldToSvg(mag.x, mag.y, ORIGIN, SCALE);
  const hPos = getRotateHandlePos(mag);
  const active = rotatingMagnetId === mag.id;
  const deg = (((mag.angle * 180) / Math.PI) % 360 + 360) % 360;
  const badge = active
    ? `<g transform="translate(${(hPos.x + 22).toFixed(1)}, ${(hPos.y - 16).toFixed(1)})">
         <rect x="-22" y="-11" width="44" height="20" rx="6" fill="#312e81" opacity="0.94" />
         <text x="0" y="3" text-anchor="middle" font-size="11" font-weight="800" fill="#ffffff">${Math.round(deg)}°</text>
       </g>`
    : '';

  return `
    <g class="magnet-rotate-handle" data-mag-id="${mag.id}">
      <line x1="${sp.x.toFixed(1)}" y1="${sp.y.toFixed(1)}" x2="${hPos.x.toFixed(1)}" y2="${hPos.y.toFixed(1)}" stroke="#6366f1" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.55" />
      <circle cx="${hPos.x.toFixed(1)}" cy="${hPos.y.toFixed(1)}" r="${active ? 13 : 11}" fill="${active ? '#eef2ff' : '#ffffff'}" stroke="#4f46e5" stroke-width="${active ? 2.4 : 1.8}" filter="url(#soft-shadow)" />
      <text x="${hPos.x.toFixed(1)}" y="${(hPos.y + 4.2).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="800" fill="#4338ca">↻</text>
      ${badge}
    </g>
  `;
}

function renderBarMagnetSvg(mag) {
  const pos = worldToSvg(mag.x, mag.y, ORIGIN, SCALE);
  const w = (mag.halfLength ?? 1.65) * 2 * SCALE;
  const h = 38;
  const degSvg = -(mag.angle * 180) / Math.PI;
  const nOnRight = !mag.flipped;

  const leftColor = nOnRight ? '#2563eb' : '#dc2626';
  const rightColor = nOnRight ? '#dc2626' : '#2563eb';
  const leftText = nOnRight ? 'S' : 'N';
  const rightText = nOnRight ? 'N' : 'S';

  return `
    <g transform="translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}) rotate(${degSvg.toFixed(1)})" filter="url(#soft-shadow)">
      <rect x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${(w / 2).toFixed(1)}" height="${h}" rx="5" fill="${leftColor}" stroke="#0f172a" stroke-width="1.6" />
      <rect x="0" y="${(-h / 2).toFixed(1)}" width="${(w / 2).toFixed(1)}" height="${h}" rx="5" fill="${rightColor}" stroke="#0f172a" stroke-width="1.6" />
      <line x1="0" y1="${(-h / 2).toFixed(1)}" x2="0" y2="${(h / 2).toFixed(1)}" stroke="#ffffff" stroke-width="1.4" opacity="0.6" />
      <text x="${(-w / 4).toFixed(1)}" y="7" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">${leftText}</text>
      <text x="${(w / 4).toFixed(1)}" y="7" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">${rightText}</text>
    </g>
  `;
}

function renderUMagnetSvg(mag) {
  const pos = worldToSvg(mag.x, mag.y, ORIGIN, SCALE);
  const halfLen = (mag.halfLength ?? 1.75) * SCALE;
  const armY = (mag.armHalfSep ?? 1.15) * SCALE;
  const thick = 28;
  const degSvg = -(mag.angle * 180) / Math.PI;
  const upperIsN = !mag.flipped;
  const upperColor = upperIsN ? '#dc2626' : '#2563eb';
  const lowerColor = upperIsN ? '#2563eb' : '#dc2626';
  const upperLabel = upperIsN ? 'N' : 'S';
  const lowerLabel = upperIsN ? 'S' : 'N';

  return `
    <g transform="translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}) rotate(${degSvg.toFixed(1)})" filter="url(#soft-shadow)">
      <!-- Upper half of U -->
      <path d="M ${halfLen * 0.9} ${-armY - thick / 2} L ${-halfLen} ${-armY - thick / 2} Q ${-halfLen - 18} ${-armY - thick / 2} ${-halfLen - 18} 0 L ${-halfLen + thick} 0 Q ${-halfLen + thick} ${-armY + thick / 2} ${-halfLen + thick + 10} ${-armY + thick / 2} L ${halfLen * 0.9} ${-armY + thick / 2} Z" fill="${upperColor}" stroke="#0f172a" stroke-width="1.6" />
      <!-- Lower half of U -->
      <path d="M ${halfLen * 0.9} ${armY + thick / 2} L ${-halfLen} ${armY + thick / 2} Q ${-halfLen - 18} ${armY + thick / 2} ${-halfLen - 18} 0 L ${-halfLen + thick} 0 Q ${-halfLen + thick} ${armY - thick / 2} ${-halfLen + thick + 10} ${armY - thick / 2} L ${halfLen * 0.9} ${armY - thick / 2} Z" fill="${lowerColor}" stroke="#0f172a" stroke-width="1.6" />
      <text x="${halfLen * 0.55}" y="${-armY + 6}" text-anchor="middle" font-size="16" font-weight="800" fill="#ffffff">${upperLabel}</text>
      <text x="${halfLen * 0.55}" y="${armY + 6}" text-anchor="middle" font-size="16" font-weight="800" fill="#ffffff">${lowerLabel}</text>
    </g>
  `;
}

function drawIronFilings(canvas, svgEl, magnets) {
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
  const stageRect = canvas.getBoundingClientRect();

  const step = 0.58;
  ctx.lineCap = 'round';

  for (let wx = -9.2; wx <= 9.2; wx += step) {
    for (let wy = -4.6; wy <= 4.6; wy += step) {
      let inside = false;
      for (const m of magnets) {
        if (isInsideMagnetBody(wx, wy, m, 0.14)) {
          inside = true;
          break;
        }
      }
      if (inside) continue;

      const f = evaluateMagnetField(wx, wy, magnets);
      if (f.magnitude < 0.08) continue;

      const sp = worldToSvg(wx, wy, ORIGIN, SCALE);
      const pt = svgEl.createSVGPoint();
      pt.x = sp.x;
      pt.y = sp.y;
      const scr = pt.matrixTransform(ctm);
      const cx = scr.x - stageRect.left;
      const cy = scr.y - stageRect.top;

      const alpha = clamp(0.14 + Math.log1p(f.magnitude) * 0.28, 0.14, 0.68);
      const halfSeg = 5.5;
      const ux = f.bx / f.magnitude;
      const uy = -f.by / f.magnitude;

      ctx.strokeStyle = `rgba(51, 65, 85, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - ux * halfSeg, cy - uy * halfSeg);
      ctx.lineTo(cx + ux * halfSeg, cy + uy * halfSeg);
      ctx.stroke();
    }
  }
}

export const view21Magnet = {
  id: '2-1',
  subModes: [
    { id: 'field', label: '磁場與磁力線' },
    { id: 'magnetize', label: '磁化與磁性保持' },
  ],
  legend(state) {
    if (state.labs['2-1'].subMode === 'magnetize') {
      return [
        { color: '#dc2626', text: 'N 極' },
        { color: '#2563eb', text: 'S 極' },
        { color: '#64748b', text: '拖曳磁鐵靠近／移離' },
      ];
    }
    return [
      { color: '#dc2626', text: 'N 極' },
      { color: '#2563eb', text: 'S 極' },
      { color: '#7c3aed', text: '磁力線（外 N→S）' },
      { color: '#4f46e5', text: '↻ 自由旋轉把手' },
    ];
  },
  usesPlayback(state) {
    return state.labs['2-1'].subMode === 'magnetize';
  },
  step(state, dt) {
    const lab = state.labs['2-1'];
    if (lab.subMode !== 'magnetize') return;
    const res = stepMagnetization(lab.config, lab.progress, dt);
    lab.progress = res.progress;
  },
  tickCompasses(state, dt) {
    const lab = state.labs['2-1'];
    if (lab.subMode !== 'field') return false;
    const cfg = lab.config;
    let moved = false;
    for (const c of cfg.compasses) {
      const f = evaluateMagnetField(c.x, c.y, cfg.magnets);
      const prevAngle = c.angleRad;
      const next = stepCompassNeedle(c, f, dt);
      c.angleRad = next.angleRad;
      c.omega = next.omega;
      c.turningDir = next.turningDir;
      if (!next.settled || Math.abs(next.angleRad - prevAngle) > 1e-5) {
        moved = true;
      }
    }
    return moved;
  },
  render({ state, svgEl, canvasEl, hitLayer, popover, store }) {
    const lab = state.labs['2-1'];
    const cfg = lab.config;

    if (lab.subMode === 'magnetize') {
      const ctx = canvasEl.getContext('2d');
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      return renderMagnetizeSubMode({ lab, svgEl, hitLayer, popover, store });
    }

    if (cfg.showFilings) {
      drawIronFilings(canvasEl, svgEl, cfg.magnets);
    } else {
      const ctx = canvasEl.getContext('2d');
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    }

    let fieldSvg = '';
    if (cfg.showFieldLines) {
      const lines = traceMagneticFieldLines(cfg.magnets);
      for (const line of lines) {
        const d = line.points
          .map((p, idx) => {
            const sp = worldToSvg(p.x, p.y, ORIGIN, SCALE);
            return `${idx === 0 ? 'M' : 'L'}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
          })
          .join(' ');
        fieldSvg += `<path d="${d}" fill="none" stroke="#7c3aed" stroke-width="1.7" opacity="0.72" />`;
        for (const a of line.arrows) {
          const sp = worldToSvg(a.x, a.y, ORIGIN, SCALE);
          const deg = -(a.angleRad * 180) / Math.PI;
          fieldSvg += `<polygon points="7,0 -4,-4.2 -4,4.2" fill="#7c3aed" transform="translate(${sp.x.toFixed(1)},${sp.y.toFixed(1)}) rotate(${deg.toFixed(1)})" opacity="0.9" />`;
        }
      }
    }

    const handlesSvg = cfg.magnets.map((m) => renderRotateHandleSvg(m)).join('');
    const magnetsSvg = cfg.magnets.map((m) => (m.type === 'u' ? renderUMagnetSvg(m) : renderBarMagnetSvg(m))).join('');

    let zeroFound = false;
    const compassInfos = cfg.compasses.map((c, idx) => {
      const f = evaluateMagnetField(c.x, c.y, cfg.magnets);
      if (f.status === STATUS.ZERO) zeroFound = true;
      const sp = worldToSvg(c.x, c.y, ORIGIN, SCALE);
      const degSvg = -(c.angleRad * 180) / Math.PI;
      return { ...c, sp, f, degSvg, label: `磁針 ${idx + 1}` };
    });

    const compassesSvg = compassInfos
      .map((c) =>
        renderCompass(c.sp.x, c.sp.y, 24, c.degSvg, {
          zeroField: c.f.status === STATUS.ZERO,
          turningDir: c.turningDir || 0,
          label: c.label,
          showRose: false,
        })
      )
      .join('');

    const addMagPillX = 596;
    const addCompPillX = 734;
    const pillY = 14;

    svgEl.innerHTML = `
      ${svgDefs()}
      <g>${fieldSvg}</g>
      <g>${handlesSvg}</g>
      <g>${magnetsSvg}</g>
      <g>${compassesSvg}</g>
      ${renderAddMagnetPill(addMagPillX, pillY, cfg.magnets.length, MAX_MAGNETS)}
      ${renderAddCompassPill(addCompPillX, pillY, cfg.compasses.length, COMPASS_DYNAMICS.MAX_COMPASSES)}
      <text x="16" y="446" font-size="11.5" fill="#64748b">拖曳磁鐵平移、拖曳 ↻ 把手自由旋轉；點擊磁鐵翻轉極性或移除，可自由新增多顆磁鐵與磁針</text>
    `;

    // Build hit targets
    const targets = [
      {
        id: 'm21-add-magnet',
        label: `新增磁鐵（目前 ${cfg.magnets.length} / ${MAX_MAGNETS} 顆）`,
        svgRect: { x: addMagPillX, y: pillY - 2, width: 128, height: 44 },
        zIndex: 7,
        onTap: (el) => {
          const buildSpec = () => {
            const curCfg = store.getState().labs['2-1'].config;
            const full = curCfg.magnets.length >= MAX_MAGNETS;
            return {
              id: 'pop-m21-add-mag',
              title: `磁鐵管理（${curCfg.magnets.length}/${MAX_MAGNETS}）`,
              rebuild: buildSpec,
              groups: [
                {
                  label: full ? '已達上限（可點擊任一磁鐵移除）' : '直接新增一顆磁鐵',
                  options: full
                    ? [{ text: '磁鐵已滿 (6/6)', closeAfter: true, onClick: () => {} }]
                    : [
                        {
                          text: '＋ 新增條形磁鐵',
                          closeAfter: true,
                          onClick: () => store.addMagnet('bar'),
                        },
                        {
                          text: '＋ 新增 U 形磁鐵',
                          closeAfter: true,
                          onClick: () => store.addMagnet('u'),
                        },
                      ],
                },
                {
                  label: '快速經典組合',
                  options: [
                    {
                      text: '單磁棒',
                      active: curCfg.magnetSetup === 'single-bar',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, 'single-bar')),
                    },
                    {
                      text: '異名極相對',
                      active: curCfg.magnetSetup === 'unlike-bars',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, 'unlike-bars')),
                    },
                    {
                      text: '同名極相對',
                      active: curCfg.magnetSetup === 'like-bars',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, 'like-bars')),
                    },
                    {
                      text: 'U 形磁鐵',
                      active: curCfg.magnetSetup === 'u-magnet',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, 'u-magnet')),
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
        id: 'm21-add-compass',
        label: `新增磁針（目前 ${cfg.compasses.length} / ${COMPASS_DYNAMICS.MAX_COMPASSES} 顆）`,
        svgRect: { x: addCompPillX, y: pillY - 2, width: 128, height: 44 },
        zIndex: 7,
        onTap: () => store.addCompass('2-1'),
      },
    ];

    for (const mag of cfg.magnets) {
      const sp = worldToSvg(mag.x, mag.y, ORIGIN, SCALE);
      const localHalfW = (mag.halfLength ?? (mag.type === 'u' ? 1.75 : 1.65)) * SCALE;
      const localHalfH = mag.type === 'u' ? ((mag.armHalfSep ?? 1.15) * SCALE + 16) : 22;
      const ca = Math.abs(Math.cos(mag.angle || 0));
      const sa = Math.abs(Math.sin(mag.angle || 0));
      const boxW = Math.max(58, (localHalfW * ca + localHalfH * sa) * 1.75);
      const boxH = Math.max(54, (localHalfW * sa + localHalfH * ca) * 1.75);

      targets.push({
        id: `m21-${mag.id}`,
        label: '磁鐵本體（拖曳平移，點擊翻轉極性、切換形狀或移除）',
        svgRect: { x: sp.x - boxW / 2, y: sp.y - boxH / 2, width: boxW, height: boxH },
        zIndex: 2,
        draggable: true,
        onDragStart: () => ({ x: mag.x, y: mag.y }),
        onDragMove: (svgPt, startSvg, snap) => {
          const wNow = svgToWorld(svgPt.x, svgPt.y, ORIGIN, SCALE);
          const wStart = svgToWorld(startSvg.x, startSvg.y, ORIGIN, SCALE);
          store.update((s) => {
            const targetMag = s.labs['2-1'].config.magnets.find((m) => m.id === mag.id);
            if (!targetMag) return;
            targetMag.x = clamp(snap.x + (wNow.x - wStart.x), -7.6, 7.6);
            targetMag.y = clamp(snap.y + (wNow.y - wStart.y), -3.8, 3.8);
          });
        },
        onDragCancel: (snap) => {
          if (!snap) return;
          store.update((s) => {
            const targetMag = s.labs['2-1'].config.magnets.find((m) => m.id === mag.id);
            if (targetMag) {
              targetMag.x = snap.x;
              targetMag.y = snap.y;
            }
          });
        },
        onKeyNudge: (dx, dy) => {
          store.update((s) => {
            const targetMag = s.labs['2-1'].config.magnets.find((m) => m.id === mag.id);
            if (!targetMag) return;
            targetMag.x = clamp(targetMag.x + dx, -7.6, 7.6);
            targetMag.y = clamp(targetMag.y + dy, -3.8, 3.8);
          });
        },
        onTap: (el) => {
          const buildSpec = () => {
            const curCfg = store.getState().labs['2-1'].config;
            const curMag = curCfg.magnets.find((m) => m.id === mag.id) || curCfg.magnets[0];
            const manageOpts = [
              {
                text: '翻轉 N ↔ S',
                onClick: () =>
                  store.update((s) => {
                    const m = s.labs['2-1'].config.magnets.find((x) => x.id === curMag.id);
                    if (m) m.flipped = !m.flipped;
                  }),
              },
              {
                text: curMag.type === 'u' ? '改為條形磁鐵' : '改為 U 形磁鐵',
                onClick: () =>
                  store.update((s) => {
                    const m = s.labs['2-1'].config.magnets.find((x) => x.id === curMag.id);
                    if (!m) return;
                    if (m.type === 'u') {
                      m.type = 'bar';
                      m.halfLength = 1.55;
                    } else {
                      m.type = 'u';
                      m.halfLength = 1.65;
                      m.armHalfSep = 1.05;
                    }
                    s.labs['2-1'].config.magnetSetup = 'custom';
                  }),
              },
            ];
            if (curCfg.magnets.length > MIN_MAGNETS) {
              manageOpts.push({
                text: '移除此磁鐵',
                danger: true,
                closeAfter: true,
                onClick: () => store.removeMagnet(curMag.id),
              });
            }

            return {
              id: `pop-${mag.id}`,
              title: '磁鐵設定（旋轉請直接拖曳 ↻ 把手）',
              rebuild: buildSpec,
              groups: [
                {
                  label: '磁極與形狀',
                  options: manageOpts,
                },
                {
                  label: '視覺圖層',
                  options: [
                    {
                      text: curCfg.showFieldLines ? '磁力線：開' : '磁力線：關',
                      active: curCfg.showFieldLines,
                      onClick: () => store.update((s) => { s.labs['2-1'].config.showFieldLines = !s.labs['2-1'].config.showFieldLines; }),
                    },
                    {
                      text: curCfg.showFilings ? '鐵粉：開' : '鐵粉：關',
                      active: curCfg.showFilings,
                      onClick: () => store.update((s) => { s.labs['2-1'].config.showFilings = !s.labs['2-1'].config.showFilings; }),
                    },
                  ],
                },
              ],
            };
          };
          popover.open(el, buildSpec());
        },
      });

      // Direct 360-deg free rotation handle (no button needed!)
      const hPos = getRotateHandlePos(mag);
      targets.push({
        id: `m21-rot-${mag.id}`,
        label: '磁鐵旋轉把手（拖曳 360° 自由旋轉）',
        svgRect: { x: hPos.x - 22, y: hPos.y - 22, width: 44, height: 44 },
        zIndex: 5,
        draggable: true,
        onDragStart: () => {
          rotatingMagnetId = mag.id;
          return { angle: mag.angle };
        },
        onDragMove: (svgPt) => {
          const wNow = svgToWorld(svgPt.x, svgPt.y, ORIGIN, SCALE);
          store.update((s) => {
            const targetMag = s.labs['2-1'].config.magnets.find((m) => m.id === mag.id);
            if (!targetMag) return;
            const raw = Math.atan2(wNow.y - targetMag.y, wNow.x - targetMag.x);
            targetMag.angle = targetMag.type === 'u' ? raw + Math.PI : raw;
          });
        },
        onDragEnd: () => {
          rotatingMagnetId = null;
          store.update(() => {});
        },
        onDragCancel: (snap) => {
          rotatingMagnetId = null;
          if (!snap) return;
          store.update((s) => {
            const targetMag = s.labs['2-1'].config.magnets.find((m) => m.id === mag.id);
            if (targetMag) targetMag.angle = snap.angle;
          });
        },
        onKeyNudge: (dx) => {
          store.update((s) => {
            const targetMag = s.labs['2-1'].config.magnets.find((m) => m.id === mag.id);
            if (targetMag) targetMag.angle -= dx * 0.45;
          });
        },
      });
    }

    for (const comp of compassInfos) {
      targets.push({
        id: `m21-${comp.id}`,
        label: `${comp.label}（拖曳探測磁場方向，點擊移至中央或移除）`,
        svgRect: { x: comp.sp.x - 26, y: comp.sp.y - 26, width: 52, height: 52 },
        zIndex: 6,
        draggable: true,
        onDragStart: () => ({ x: comp.x, y: comp.y }),
        onDragMove: (svgPt, startSvg, snap) => {
          const wNow = svgToWorld(svgPt.x, svgPt.y, ORIGIN, SCALE);
          const wStart = svgToWorld(startSvg.x, startSvg.y, ORIGIN, SCALE);
          store.update((s) => {
            const targetC = s.labs['2-1'].config.compasses.find((c) => c.id === comp.id);
            if (!targetC) return;
            targetC.x = clamp(snap.x + (wNow.x - wStart.x), -8.8, 8.8);
            targetC.y = clamp(snap.y + (wNow.y - wStart.y), -4.3, 4.3);
          });
        },
        onDragCancel: (snap) => {
          if (!snap) return;
          store.update((s) => {
            const targetC = s.labs['2-1'].config.compasses.find((c) => c.id === comp.id);
            if (targetC) {
              targetC.x = snap.x;
              targetC.y = snap.y;
            }
          });
        },
        onKeyNudge: (dx, dy) => {
          store.update((s) => {
            const targetC = s.labs['2-1'].config.compasses.find((c) => c.id === comp.id);
            if (!targetC) return;
            targetC.x = clamp(targetC.x + dx, -8.8, 8.8);
            targetC.y = clamp(targetC.y + dy, -4.3, 4.3);
          });
        },
        onTap: (el) => {
          const curCfg = store.getState().labs['2-1'].config;
          const f = evaluateMagnetField(comp.x, comp.y, curCfg.magnets);
          const opts = [
            {
              text: '移至畫面中央 (0, 0)',
              closeAfter: true,
              onClick: () =>
                store.update((s) => {
                  const targetC = s.labs['2-1'].config.compasses.find((c) => c.id === comp.id);
                  if (targetC) { targetC.x = 0; targetC.y = 0; }
                }),
            },
          ];
          if (curCfg.compasses.length > COMPASS_DYNAMICS.MIN_COMPASSES) {
            opts.push({
              text: '移除此磁針',
              danger: true,
              closeAfter: true,
              onClick: () => store.removeCompass('2-1', comp.id),
            });
          }
          popover.open(el, {
            id: `pop-${comp.id}`,
            title: `${comp.label}讀值`,
            groups: [
              {
                label: f.status === STATUS.ZERO ? '淨磁場 ≈ 0（不受磁力矩，維持原方向）' : `相對磁場強度 ≈ ${f.magnitude.toFixed(2)}`,
                options: opts,
              },
            ],
          });
        },
      });
    }

    hitLayer.setTargets(targets);

    const primary = compassInfos[0];
    return {
      badge: zeroFound ? '零場點' : '磁場觀察',
      status: zeroFound ? STATUS.ZERO : STATUS.ACTIVE,
      text: zeroFound
        ? '偵測到磁場相消零點（|B| ≈ 0），該處磁針不受磁力矩、維持原指向'
        : `磁鐵 ${cfg.magnets.length}/${MAX_MAGNETS} 顆｜磁針 ${cfg.compasses.length}/6 顆｜拖曳 ↻ 把手可自由旋轉（磁針 1 場強 ≈ ${primary.f.magnitude.toFixed(2)}）`,
    };
  },
  infoHtml: `
    <h3>磁鐵與磁場</h3>
    <ul>
      <li><strong>多磁鐵與自由旋轉</strong>：可自由新增至 6 顆條形或 U 形磁鐵，拖曳本體移動位置、拖曳 <code>↻</code> 把手即可 360° 連續旋轉，即時觀察磁場疊加。</li>
      <li><strong>磁力線性質</strong>：外部由 N 極出發繞回 S 極，任兩條磁力線永不相交；愈密處磁場愈強。</li>
      <li><strong>零場點</strong>：同名極相對或場強相消處（<code>|B| ≈ 0</code>），磁針不受磁力矩而維持原方向。</li>
      <li><strong>磁化與磁性保持</strong>：鐵製迴紋針為暫時磁鐵，移離磁鐵後消磁掉落；鋼釘為永久磁鐵，移離後仍保留磁性；橡皮筋為非磁性物質。</li>
    </ul>
    <div class="drawer-note">模型界線：磁場採二維偶極／磁極疊加示意模型（忽略地球磁場與鐵磁非線性磁滯飽和），磁場強度為相對比例單位。</div>
  `,
};

function renderMagnetizeSubMode({ lab, svgEl, hitLayer, popover, store }) {
  const cfg = lab.config;
  const evalRes = stepMagnetization(cfg, lab.progress, 0);
  const d = evalRes.derived;

  const cx = 440;
  const magSvgY = 235 - (cfg.magnetY - 1.5) * 44;
  const objTopSvgY = 248;
  const objH = 62;

  const bottomIsN = cfg.bottomPole === 'N';
  const topColor = bottomIsN ? '#2563eb' : '#dc2626';
  const botColor = bottomIsN ? '#dc2626' : '#2563eb';
  const topTxt = bottomIsN ? 'S' : 'N';
  const botTxt = bottomIsN ? 'N' : 'S';

  const matName =
    cfg.material === 'iron' ? '鐵製迴紋針（暫時磁鐵）' : cfg.material === 'steel' ? '鋼釘（永久磁鐵）' : '橡皮筋（非磁性）';
  const matColor = cfg.material === 'iron' ? '#64748b' : cfg.material === 'steel' ? '#334155' : '#eab308';

  let clipsSvg = '';
  for (let i = 0; i < 3; i++) {
    const isHeld = i < d.clipsHeld;
    if (isHeld) {
      const cy = objTopSvgY + objH + 14 + i * 26;
      clipsSvg += `
        <g transform="translate(${cx}, ${cy})">
          <rect x="-8" y="-12" width="16" height="24" rx="8" fill="none" stroke="#475569" stroke-width="3.2" />
          <rect x="-4" y="-7" width="8" height="14" rx="4" fill="none" stroke="#94a3b8" stroke-width="2" />
        </g>
      `;
    } else {
      const rx = cx - 64 + i * 64;
      const ry = 406;
      clipsSvg += `
        <g transform="translate(${rx}, ${ry}) rotate(${-15 + i * 18})">
          <rect x="-12" y="-6" width="24" height="12" rx="6" fill="none" stroke="#94a3b8" stroke-width="2.8" />
        </g>
      `;
    }
  }

  const poleBadges =
    d.topPole && d.bottomPole
      ? `
        <circle cx="${cx + 36}" cy="${objTopSvgY + 14}" r="11" fill="${d.topPole === 'N' ? '#dc2626' : '#2563eb'}" />
        <text x="${cx + 36}" y="${objTopSvgY + 18}" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">${d.topPole}</text>
        <circle cx="${cx + 36}" cy="${objTopSvgY + objH - 14}" r="11" fill="${d.bottomPole === 'N' ? '#dc2626' : '#2563eb'}" />
        <text x="${cx + 36}" y="${objTopSvgY + objH - 10}" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">${d.bottomPole}</text>
      `
      : '';

  const mPct = Math.round(Math.abs(d.magnetization) * 100);
  const remPct = Math.round(Math.abs(d.remanence) * 100);

  svgEl.innerHTML = `
    ${svgDefs()}
    <rect x="250" y="418" width="380" height="12" rx="6" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1.2" />
    <text x="440" y="446" text-anchor="middle" font-size="11.5" fill="#64748b">上下拖曳磁鐵靠近或移離；點擊下方物件切換材質</text>

    <g transform="translate(${cx}, ${magSvgY.toFixed(1)})" filter="url(#soft-shadow)">
      <rect x="-28" y="-56" width="56" height="56" rx="5" fill="${topColor}" stroke="#0f172a" stroke-width="1.6" />
      <rect x="-28" y="0" width="56" height="56" rx="5" fill="${botColor}" stroke="#0f172a" stroke-width="1.6" />
      <text x="0" y="-22" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${topTxt}</text>
      <text x="0" y="34" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${botTxt}</text>
      <text x="42" y="4" font-size="11.5" font-weight="600" fill="#475569">↕ 上下拖曳磁鐵</text>
    </g>

    ${d.attractedToMagnet ? `<line x1="${cx}" y1="${(magSvgY + 58).toFixed(1)}" x2="${cx}" y2="${objTopSvgY - 4}" stroke="#7c3aed" stroke-width="2.5" stroke-dasharray="4 4" />` : ''}

    <g filter="url(#soft-shadow)">
      <rect x="${cx - 18}" y="${objTopSvgY}" width="36" height="${objH}" rx="${cfg.material === 'steel' ? 4 : 16}" fill="${cfg.material === 'rubber' ? 'none' : matColor}" stroke="${matColor}" stroke-width="${cfg.material === 'rubber' ? 6 : 2}" />
      ${cfg.material === 'steel' ? `<rect x="${cx - 26}" y="${objTopSvgY - 6}" width="52" height="9" rx="3" fill="#1e293b" />` : ''}
      <text x="${cx - 110}" y="${objTopSvgY + 35}" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">${matName}</text>
      ${poleBadges}
    </g>

    <g>${clipsSvg}</g>

    <g transform="translate(650, 120)">
      <rect x="0" y="0" width="205" height="142" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
      <text x="14" y="24" font-size="13" font-weight="700" fill="#0f172a">磁化狀態（含歷程）</text>
      <text x="14" y="48" font-size="12" fill="#475569">目前磁化強度：${mPct}%</text>
      <rect x="14" y="56" width="176" height="10" rx="5" fill="#e2e8f0" />
      <rect x="14" y="56" width="${(1.76 * mPct).toFixed(1)}" height="10" rx="5" fill="#7c3aed" />
      <text x="14" y="88" font-size="12" fill="#475569">永久剩磁紀錄：${remPct}%</text>
      <rect x="14" y="96" width="176" height="10" rx="5" fill="#e2e8f0" />
      <rect x="14" y="96" width="${(1.76 * remPct).toFixed(1)}" height="10" rx="5" fill="#dc2626" />
      <text x="14" y="128" font-size="12" font-weight="700" fill="#0f172a">吸附下方迴紋針：${d.clipsHeld} / 3 根</text>
    </g>
  `;

  hitLayer.setTargets([
    {
      id: 'm21-vert-magnet',
      label: '條形磁鐵（上下拖曳靠近或移離，點擊翻轉磁極）',
      svgRect: { x: cx - 34, y: magSvgY - 58, width: 68, height: 116 },
      zIndex: 3,
      draggable: true,
      onDragStart: () => ({ magnetY: cfg.magnetY }),
      onDragMove: (svgPt, startSvg, snap) => {
        const dySvg = svgPt.y - startSvg.y;
        const nextY = clamp(snap.magnetY - dySvg / 44, 1.72, 5.2);
        store.update((s) => {
          s.labs['2-1'].config.magnetY = nextY;
          const res = stepMagnetization(s.labs['2-1'].config, s.labs['2-1'].progress, 0.14);
          s.labs['2-1'].progress = res.progress;
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => { s.labs['2-1'].config.magnetY = snap.magnetY; });
      },
      onKeyNudge: (_dx, dy) => {
        store.update((s) => {
          s.labs['2-1'].config.magnetY = clamp(s.labs['2-1'].config.magnetY + dy, 1.72, 5.2);
          const res = stepMagnetization(s.labs['2-1'].config, s.labs['2-1'].progress, 0.18);
          s.labs['2-1'].progress = res.progress;
        });
      },
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-1'].config;
          return {
            id: 'pop-m21-vmag',
            title: '磁鐵設定',
            rebuild: buildSpec,
            groups: [
              {
                label: '朝下磁極',
                options: [
                  {
                    text: 'N 極朝下',
                    active: c.bottomPole === 'N',
                    onClick: () => store.update((s) => { s.labs['2-1'].config.bottomPole = 'N'; }),
                  },
                  {
                    text: 'S 極朝下',
                    active: c.bottomPole === 'S',
                    onClick: () => store.update((s) => { s.labs['2-1'].config.bottomPole = 'S'; }),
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
      id: 'm21-test-obj',
      label: '受測物件（點擊更換鐵製迴紋針、鋼釘或橡皮筋）',
      svgRect: { x: cx - 34, y: objTopSvgY - 6, width: 68, height: objH + 12 },
      zIndex: 2,
      draggable: false,
      onTap: (el) => {
        const buildSpec = () => {
          const c = store.getState().labs['2-1'].config;
          return {
            id: 'pop-m21-mat',
            title: '更換受測材質',
            rebuild: buildSpec,
            groups: [
              {
                label: '切換材質會建立新的磁化觀察歷程',
                options: [
                  {
                    text: '鐵製迴紋針（暫時磁鐵）',
                    active: c.material === 'iron',
                    closeAfter: true,
                    onClick: () =>
                      store.update((s) => {
                        if (s.labs['2-1'].config.material === 'iron') return;
                        s.labs['2-1'].config.material = 'iron';
                        s.labs['2-1'].progress = { magnetization: 0, remanence: 0, clipsHeld: 0 };
                      }),
                  },
                  {
                    text: '鋼釘（永久磁鐵）',
                    active: c.material === 'steel',
                    closeAfter: true,
                    onClick: () =>
                      store.update((s) => {
                        if (s.labs['2-1'].config.material === 'steel') return;
                        s.labs['2-1'].config.material = 'steel';
                        s.labs['2-1'].progress = { magnetization: 0, remanence: 0, clipsHeld: 0 };
                      }),
                  },
                  {
                    text: '橡皮筋（非磁性）',
                    active: c.material === 'rubber',
                    closeAfter: true,
                    onClick: () =>
                      store.update((s) => {
                        if (s.labs['2-1'].config.material === 'rubber') return;
                        s.labs['2-1'].config.material = 'rubber';
                        s.labs['2-1'].progress = { magnetization: 0, remanence: 0, clipsHeld: 0 };
                      }),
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
    badge: d.status === STATUS.ZERO ? '無磁性' : '已磁化',
    status: d.status,
    text: d.reason,
  };
}
