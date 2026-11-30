import { clamp, svgToWorld, worldToSvg } from '../core/coords.js';
import {
  analyzeCutPiece,
  applyCutLine,
  createCutMagnet,
  createDiscLayers,
  cutDiscLayersHorizontal,
  getDiscSideColumns,
} from '../physics/magnetCut.js';
import {
  evaluateMagnetField,
  isInsideMagnetBody,
  stepMagnetInteractions,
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
let draggingMagnetId = null;

function applyPresetSetup(cfg, progress, setup) {
  cfg.magnetSetup = setup;
  progress.magnetVelocities = {};
  progress.lastInteractionMode = 'idle';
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
      <path d="M ${halfLen * 0.9} ${-armY - thick / 2} L ${-halfLen} ${-armY - thick / 2} Q ${-halfLen - 18} ${-armY - thick / 2} ${-halfLen - 18} 0 L ${-halfLen + thick} 0 Q ${-halfLen + thick} ${-armY + thick / 2} ${-halfLen + thick + 10} ${-armY + thick / 2} L ${halfLen * 0.9} ${-armY + thick / 2} Z" fill="${upperColor}" stroke="#0f172a" stroke-width="1.6" />
      <path d="M ${halfLen * 0.9} ${armY + thick / 2} L ${-halfLen} ${armY + thick / 2} Q ${-halfLen - 18} ${armY + thick / 2} ${-halfLen - 18} 0 L ${-halfLen + thick} 0 Q ${-halfLen + thick} ${armY - thick / 2} ${-halfLen + thick + 10} ${armY - thick / 2} L ${halfLen * 0.9} ${armY - thick / 2} Z" fill="${lowerColor}" stroke="#0f172a" stroke-width="1.6" />
      <text x="${halfLen * 0.55}" y="${-armY + 6}" text-anchor="middle" font-size="16" font-weight="800" fill="#ffffff">${upperLabel}</text>
      <text x="${halfLen * 0.55}" y="${armY + 6}" text-anchor="middle" font-size="16" font-weight="800" fill="#ffffff">${lowerLabel}</text>
    </g>
  `;
}

/**
 * Render background canvas layers: Iron Filings (切線鐵粉) and/or Background Mini-Needle Grid (背景小磁針陣列).
 */
function drawBackgroundFieldCanvas(canvas, svgEl, magnets, { showFilings, showBgNeedles }) {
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

  if ((!showFilings && !showBgNeedles) || !magnets.length) return;

  const ctm = svgEl.getScreenCTM();
  if (!ctm) return;
  const stageRect = canvas.getBoundingClientRect();

  const toCanvasPt = (wx, wy) => {
    const sp = worldToSvg(wx, wy, ORIGIN, SCALE);
    const pt = svgEl.createSVGPoint();
    pt.x = sp.x;
    pt.y = sp.y;
    const scr = pt.matrixTransform(ctm);
    return { x: scr.x - stageRect.left, y: scr.y - stageRect.top };
  };

  if (showFilings) {
    const step = 0.58;
    ctx.lineCap = 'round';
    for (let wx = -9.2; wx <= 9.2; wx += step) {
      for (let wy = -4.6; wy <= 4.6; wy += step) {
        let inside = false;
        for (const m of magnets) {
          if (isInsideMagnetBody(wx, wy, m, 0.14)) { inside = true; break; }
        }
        if (inside) continue;

        const f = evaluateMagnetField(wx, wy, magnets);
        if (f.magnitude < 0.08) continue;

        const c = toCanvasPt(wx, wy);
        const alpha = clamp(0.14 + Math.log1p(f.magnitude) * 0.28, 0.14, 0.68);
        const halfSeg = 5.5;
        const ux = f.bx / f.magnitude;
        const uy = -f.by / f.magnitude;

        ctx.strokeStyle = `rgba(51, 65, 85, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(c.x - ux * halfSeg, c.y - uy * halfSeg);
        ctx.lineTo(c.x + ux * halfSeg, c.y + uy * halfSeg);
        ctx.stroke();
      }
    }
  }

  if (showBgNeedles) {
    const step = 1.05;
    for (let wx = -8.6; wx <= 8.6; wx += step) {
      for (let wy = -4.2; wy <= 4.2; wy += step) {
        let inside = false;
        for (const m of magnets) {
          if (isInsideMagnetBody(wx, wy, m, 0.22)) { inside = true; break; }
        }
        if (inside) continue;

        const f = evaluateMagnetField(wx, wy, magnets);
        if (f.magnitude < 0.06) continue;

        const c = toCanvasPt(wx, wy);
        const alpha = clamp(0.28 + Math.log1p(f.magnitude) * 0.34, 0.28, 0.9);
        const ux = f.bx / f.magnitude;
        const uy = -f.by / f.magnitude;
        const px = -uy;
        const py = ux;
        const tipL = 9.5;
        const halfW = 3.0;

        // Red N-tip triangle
        ctx.fillStyle = `rgba(220, 38, 38, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(c.x + ux * tipL, c.y + uy * tipL);
        ctx.lineTo(c.x + px * halfW, c.y + py * halfW);
        ctx.lineTo(c.x - px * halfW, c.y - py * halfW);
        ctx.closePath();
        ctx.fill();

        // Dark slate S-tail triangle
        ctx.fillStyle = `rgba(71, 85, 105, ${(alpha * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(c.x - ux * tipL, c.y - uy * tipL);
        ctx.lineTo(c.x + px * halfW, c.y + py * halfW);
        ctx.lineTo(c.x - px * halfW, c.y - py * halfW);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

export const view21Magnet = {
  id: '2-1',
  subModes: [
    { id: 'field', label: '磁場與磁力線' },
    { id: 'magnetize', label: '磁化與磁性保持' },
    { id: 'cut', label: '切割磁鐵' },
  ],
  legend(state) {
    const sm = state.labs['2-1'].subMode;
    if (sm === 'magnetize') {
      return [
        { color: '#dc2626', text: 'N 極' },
        { color: '#2563eb', text: 'S 極' },
        { color: '#64748b', text: '拖曳磁鐵靠近／移離' },
      ];
    }
    if (sm === 'cut') {
      return [
        { color: '#dc2626', text: 'N 極（磁化流出端）' },
        { color: '#2563eb', text: 'S 極（磁化流入端）' },
        { color: '#e11d48', text: '✂ 橫切／縱切線（整條可拖曳）' },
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
    return state.labs['2-1'].subMode !== 'cut';
  },
  step(state, dt) {
    const lab = state.labs['2-1'];
    if (lab.subMode === 'magnetize') {
      const res = stepMagnetization(lab.config, lab.progress, dt);
      lab.progress.magnetization = res.progress.magnetization;
      lab.progress.remanence = res.progress.remanence;
      lab.progress.clipsHeld = res.progress.clipsHeld;
      return;
    }
    const inter = stepMagnetInteractions(lab.config.magnets, lab.progress.magnetVelocities, dt, {
      pinnedId: draggingMagnetId || rotatingMagnetId,
    });
    lab.progress.lastInteractionMode = inter.mode;
  },
  tickVisualFx(state, dt) {
    const lab = state.labs['2-1'];
    if (lab.subMode !== 'magnetize') return false;
    const prog = lab.progress;
    if (!prog.clipAnims) return false;

    const evalRes = stepMagnetization(lab.config, prog, 0);
    const heldCount = evalRes.derived.clipsHeld;
    prog.clipSwayTime = (prog.clipSwayTime || 0) + dt;

    const cx = 440;
    const objBottomY = 248 + 62; // 310
    const trayY = 406;
    const restXs = [376, 440, 504];
    const restAngles = [-16, 6, 20];
    let anyMoving = false;

    for (let i = 0; i < 3; i++) {
      const clip = prog.clipAnims[i];
      const shouldHold = i < heldCount;

      if (shouldHold) {
        // Sequential chain pickup: lower clips leap shortly after the upper clip starts rising
        const prevClip = i > 0 ? prog.clipAnims[i - 1] : null;
        const readyToLeap = i === 0 || (prevClip && prevClip.y < trayY - 14);
        if (!readyToLeap) {
          anyMoving = true;
          continue;
        }
        const swayAmp = 2.6 + i * 1.8;
        const swayDeg = Math.sin(prog.clipSwayTime * 4.4 - i * 0.75) * swayAmp;
        const targetX = cx + Math.sin((swayDeg * Math.PI) / 180) * (10 + i * 14);
        const targetY = objBottomY + 14 + i * 26;

        const dx = targetX - clip.x;
        const dy = targetY - clip.y;
        const dist = Math.hypot(dx, dy);

        // Crisp magnetic snap spring with damping so clip leaps vividly upward off the tray!
        const k = 155;
        const damp = 14;
        clip.vx += (k * dx - damp * clip.vx) * dt;
        clip.vy += (k * dy - damp * clip.vy) * dt;
        clip.x += clip.vx * dt;
        clip.y += clip.vy * dt;

        const dAng = swayDeg - clip.angleDeg;
        clip.vAng += (110 * dAng - 12 * clip.vAng) * dt;
        clip.angleDeg += clip.vAng * dt;
        clip.attached = dist < 10;
        anyMoving = true; // keep gentle lifelike hanging sway alive while held
      } else {
        clip.attached = false;
        const atTray = clip.y >= trayY - 0.5 && Math.abs(clip.vy) < 12;
        if (!atTray) {
          // Gravity fall + gentle horizontal scatter + realistic tumble!
          if (Math.abs(clip.vx) < 1 && Math.abs(clip.y - trayY) > 10) {
            clip.vx = (restXs[i] - clip.x) * 1.45;
            clip.vAng = (i - 1) * 180 + (i === 1 ? 120 : 0);
          }
          clip.vy += 980 * dt;
          clip.x = clamp(clip.x + clip.vx * dt, 278, 602);
          clip.y += clip.vy * dt;
          clip.angleDeg += clip.vAng * dt;

          if (clip.y >= trayY) {
            clip.y = trayY;
            if (Math.abs(clip.vy) > 45) {
              clip.vy = -clip.vy * 0.34;
              clip.vx *= 0.65;
              clip.vAng *= 0.45;
            } else {
              clip.vy = 0;
              clip.vx = 0;
              clip.vAng = 0;
            }
          }
          anyMoving = true;
        } else {
          // Gently settle onto resting angle on tray
          const targetAng = restAngles[i];
          const diff = targetAng - clip.angleDeg;
          if (Math.abs(diff) > 0.6) {
            clip.angleDeg += diff * Math.min(1, 10 * dt);
            anyMoving = true;
          } else {
            clip.angleDeg = targetAng;
          }
        }
      }
    }

    return anyMoving;
  },
  tickCompasses(state, dt) {
    const lab = state.labs['2-1'];
    if (lab.subMode !== 'field') return false;
    const cfg = lab.config;
    if (!cfg.showCompasses) return false;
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
    if (lab.subMode === 'cut') {
      const ctx = canvasEl.getContext('2d');
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      return renderCutSubMode({ lab, svgEl, hitLayer, popover, store });
    }

    drawBackgroundFieldCanvas(canvasEl, svgEl, cfg.magnets, {
      showFilings: cfg.showFilings,
      showBgNeedles: cfg.showBgNeedles,
    });

    let fieldSvg = '';
    if (cfg.showFieldLines && cfg.magnets.length > 0) {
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
    const compassInfos = cfg.showCompasses
      ? cfg.compasses.map((c, idx) => {
          const f = evaluateMagnetField(c.x, c.y, cfg.magnets);
          if (cfg.magnets.length > 0 && f.status === STATUS.ZERO) zeroFound = true;
          const sp = worldToSvg(c.x, c.y, ORIGIN, SCALE);
          const degSvg = -(c.angleRad * 180) / Math.PI;
          return { ...c, sp, f, degSvg, label: `磁針 ${idx + 1}` };
        })
      : [];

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

    const emptyNotice =
      cfg.magnets.length === 0
        ? `<text x="440" y="228" text-anchor="middle" font-size="15" font-weight="700" fill="#94a3b8">目前畫布無磁鐵（|B| = 0）— 點右上角「＋ 加磁鐵」新增</text>`
        : '';

    const layerBtnX = 18;
    const addMagPillX = 596;
    const addCompPillX = 734;
    const pillY = 14;

    const layerPillSvg = `
      <g filter="url(#soft-shadow)">
        <rect x="${layerBtnX}" y="${pillY}" width="118" height="38" rx="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5" />
        <text x="${layerBtnX + 59}" y="${pillY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#334155">圖層顯示 ▾</text>
      </g>
    `;

    svgEl.innerHTML = `
      ${svgDefs()}
      <g>${fieldSvg}</g>
      ${emptyNotice}
      <g>${handlesSvg}</g>
      <g>${magnetsSvg}</g>
      <g>${compassesSvg}</g>
      ${layerPillSvg}
      ${renderAddMagnetPill(addMagPillX, pillY, cfg.magnets.length, MAX_MAGNETS)}
      ${renderAddCompassPill(addCompPillX, pillY, cfg.compasses.length, COMPASS_DYNAMICS.MAX_COMPASSES)}
      <text x="16" y="446" font-size="11.5" fill="#64748b">拖曳磁鐵平移、拖曳 ↻ 把手旋轉；按「▶ 播放」觀察近距異極相吸／同極相斥；左上可切換背景小磁針與圖層</text>
    `;

    const targets = [
      {
        id: 'm21-layers',
        label: '圖層顯示設定（開關磁力線、背景鐵粉、背景小磁針與可拖曳大磁針）',
        svgRect: { x: layerBtnX, y: pillY - 2, width: 118, height: 44 },
        zIndex: 7,
        onTap: (el) => {
          const buildSpec = () => {
            const curCfg = store.getState().labs['2-1'].config;
            return {
              id: 'pop-m21-layers',
              title: '背景與磁場圖層',
              rebuild: buildSpec,
              groups: [
                {
                  label: '磁場視覺圖層',
                  options: [
                    {
                      text: curCfg.showFieldLines ? '磁力線：開' : '磁力線：關',
                      active: curCfg.showFieldLines,
                      onClick: () => store.update((s) => { s.labs['2-1'].config.showFieldLines = !s.labs['2-1'].config.showFieldLines; }),
                    },
                    {
                      text: curCfg.showFilings ? '背景鐵粉：開' : '背景鐵粉：關',
                      active: curCfg.showFilings,
                      onClick: () => store.update((s) => { s.labs['2-1'].config.showFilings = !s.labs['2-1'].config.showFilings; }),
                    },
                    {
                      text: curCfg.showBgNeedles ? '背景小磁針：開' : '背景小磁針：關',
                      active: curCfg.showBgNeedles,
                      onClick: () => store.update((s) => { s.labs['2-1'].config.showBgNeedles = !s.labs['2-1'].config.showBgNeedles; }),
                    },
                  ],
                },
                {
                  label: '可拖曳磁針顯示',
                  options: [
                    {
                      text: curCfg.showCompasses ? '前景磁針：顯示' : '前景磁針：隱藏',
                      active: curCfg.showCompasses,
                      onClick: () => store.update((s) => { s.labs['2-1'].config.showCompasses = !s.labs['2-1'].config.showCompasses; }),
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
        id: 'm21-add-magnet',
        label: `新增或清空磁鐵（目前 ${cfg.magnets.length} / ${MAX_MAGNETS} 顆）`,
        svgRect: { x: addMagPillX, y: pillY - 2, width: 128, height: 44 },
        zIndex: 7,
        onTap: (el) => {
          const buildSpec = () => {
            const curCfg = store.getState().labs['2-1'].config;
            const full = curCfg.magnets.length >= MAX_MAGNETS;
            const addOpts = full
              ? [{ text: '磁鐵已滿 (6/6)', closeAfter: true, onClick: () => {} }]
              : [
                  { text: '＋ 新增條形磁鐵', closeAfter: true, onClick: () => store.addMagnet('bar') },
                  { text: '＋ 新增 U 形磁鐵', closeAfter: true, onClick: () => store.addMagnet('u') },
                ];
            if (curCfg.magnets.length > 0) {
              addOpts.push({
                text: '清空所有磁鐵',
                danger: true,
                closeAfter: true,
                onClick: () => store.clearMagnets(),
              });
            }
            return {
              id: 'pop-m21-add-mag',
              title: `磁鐵管理（${curCfg.magnets.length}/${MAX_MAGNETS}）`,
              rebuild: buildSpec,
              groups: [
                {
                  label: '新增與清空',
                  options: addOpts,
                },
                {
                  label: '快速經典組合',
                  options: [
                    {
                      text: '單磁棒',
                      active: curCfg.magnetSetup === 'single-bar',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, s.labs['2-1'].progress, 'single-bar')),
                    },
                    {
                      text: '異名極相對（按播放相吸）',
                      active: curCfg.magnetSetup === 'unlike-bars',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, s.labs['2-1'].progress, 'unlike-bars')),
                    },
                    {
                      text: '同名極相對（按播放相斥）',
                      active: curCfg.magnetSetup === 'like-bars',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, s.labs['2-1'].progress, 'like-bars')),
                    },
                    {
                      text: 'U 形磁鐵',
                      active: curCfg.magnetSetup === 'u-magnet',
                      closeAfter: true,
                      onClick: () => store.update((s) => applyPresetSetup(s.labs['2-1'].config, s.labs['2-1'].progress, 'u-magnet')),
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
        onTap: () => {
          store.update((s) => { s.labs['2-1'].config.showCompasses = true; });
          store.addCompass('2-1');
        },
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
        onDragStart: () => {
          draggingMagnetId = mag.id;
          store.update((s) => {
            s.labs['2-1'].progress.magnetVelocities[mag.id] = { vx: 0, vy: 0, omega: 0 };
          });
          return { x: mag.x, y: mag.y };
        },
        onDragMove: (svgPt, startSvg, snap) => {
          const wNow = svgToWorld(svgPt.x, svgPt.y, ORIGIN, SCALE);
          const wStart = svgToWorld(startSvg.x, startSvg.y, ORIGIN, SCALE);
          store.update((s) => {
            const targetMag = s.labs['2-1'].config.magnets.find((m) => m.id === mag.id);
            if (!targetMag) return;
            targetMag.x = clamp(snap.x + (wNow.x - wStart.x), -7.4, 7.4);
            targetMag.y = clamp(snap.y + (wNow.y - wStart.y), -3.6, 3.6);
            s.labs['2-1'].progress.magnetVelocities[mag.id] = { vx: 0, vy: 0, omega: 0 };
          });
        },
        onDragEnd: () => {
          draggingMagnetId = null;
        },
        onDragCancel: (snap) => {
          draggingMagnetId = null;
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
            targetMag.x = clamp(targetMag.x + dx, -7.4, 7.4);
            targetMag.y = clamp(targetMag.y + dy, -3.6, 3.6);
          });
        },
        onTap: (el) => {
          const buildSpec = () => {
            const curCfg = store.getState().labs['2-1'].config;
            const curMag = curCfg.magnets.find((m) => m.id === mag.id);
            if (!curMag) return { id: `pop-${mag.id}`, title: '磁鐵設定', groups: [] };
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
                  label: '磁極與管理',
                  options: manageOpts,
                },
              ],
            };
          };
          popover.open(el, buildSpec());
        },
      });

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
            s.labs['2-1'].progress.magnetVelocities[mag.id] = { vx: 0, vy: 0, omega: 0 };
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

    if (cfg.magnets.length === 0) {
      return {
        badge: '無磁鐵',
        status: STATUS.ZERO,
        text: '目前畫布無磁鐵（|B| = 0），磁針不受磁力矩維持原方向',
      };
    }

    const isPlaying = store.isSimulationRunning();
    const interMode = lab.progress.lastInteractionMode;
    if (isPlaying && cfg.magnets.length >= 2 && interMode !== 'idle') {
      const modeBadge = interMode === 'attract' ? '異極相吸' : interMode === 'repel' ? '同極相斥' : '磁極互動';
      const modeDesc =
        interMode === 'attract'
          ? '有效距離內偵測到異名極相吸，磁鐵靠攏並自動對齊'
          : interMode === 'repel'
            ? '有效距離內偵測到同名極相斥，磁鐵互相推開'
            : '多顆磁鐵同時產生近距吸引與排斥作用';
      return {
        badge: modeBadge,
        status: STATUS.ACTIVE,
        text: modeDesc,
      };
    }

    const primary = compassInfos[0];
    return {
      badge: zeroFound ? '零場點' : '磁場觀察',
      status: zeroFound ? STATUS.ZERO : STATUS.ACTIVE,
      text: zeroFound
        ? '偵測到磁場相消零點（|B| ≈ 0），該處磁針不受磁力矩、維持原指向'
        : `磁鐵 ${cfg.magnets.length}/${MAX_MAGNETS} 顆｜${primary ? `磁針 1 場強 ≈ ${primary.f.magnitude.toFixed(2)}` : '前景磁針已隱藏'}｜放 2 顆以上按播放看相吸／相斥`,
    };
  },
  infoHtml: `
    <h3>磁鐵與磁場</h3>
    <ul>
      <li><strong>多磁鐵自由操作與相吸／相斥</strong>：可自由新增 0～6 顆條形或 U 形磁鐵，拖曳本體平移、拖曳 <code>↻</code> 把手 360° 旋轉；按下 <code>▶ 播放</code> 後，有效距離內的異名極會相吸對齊、同名極會相斥推開。</li>
      <li><strong>背景圖層與磁力線</strong>：左上「圖層顯示」可獨立開關磁力線、背景鐵粉、背景小磁針陣列與前景大磁針。</li>
      <li><strong>零場點</strong>：同名極相對中央磁場相消（<code>|B| ≈ 0</code>），磁針不受磁力矩而維持原方向。</li>
      <li><strong>磁化與磁性保持</strong>：鐵製迴紋針為暫時磁鐵，移離磁鐵後消磁掉落；鋼釘為永久磁鐵，移離後仍保留磁性；橡皮筋為非磁性物質。</li>
    </ul>
    <div class="drawer-note">模型界線：磁場與磁極交互作用採二維偶極／磁極疊加與平滑截斷距離示意模型（含剛體碰撞防穿透，忽略地磁與非線性磁滯飽和）。</div>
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
  const clipAnims = lab.progress.clipAnims || [
    { x: 376, y: 406, angleDeg: -16, attached: false },
    { x: 440, y: 406, angleDeg: 6, attached: false },
    { x: 504, y: 406, angleDeg: 20, attached: false },
  ];
  for (let i = 0; i < 3; i++) {
    const cAnim = clipAnims[i];
    const isHeld = i < d.clipsHeld;
    const isLeaping = isHeld && !cAnim.attached && cAnim.y > objTopSvgY + objH + 22 + i * 26;
    if (isLeaping) {
      const anchorY = objTopSvgY + objH + i * 24;
      clipsSvg += `<path d="M ${cx} ${anchorY} Q ${((cx + cAnim.x) / 2 + (i - 1) * 14).toFixed(1)} ${((anchorY + cAnim.y) / 2).toFixed(1)} ${cAnim.x.toFixed(1)} ${(cAnim.y - 10).toFixed(1)}" fill="none" stroke="#8b5cf6" stroke-width="2" stroke-dasharray="3 3" opacity="0.78" />`;
    }
    const strokeMain = isHeld ? '#334155' : '#64748b';
    const strokeInner = isHeld ? '#94a3b8' : '#cbd5e1';
    clipsSvg += `
      <g class="mag-paperclip" data-clip-y="${cAnim.y.toFixed(1)}" transform="translate(${cAnim.x.toFixed(1)}, ${cAnim.y.toFixed(1)}) rotate(${cAnim.angleDeg.toFixed(1)})">
        <rect x="-8" y="-12" width="16" height="24" rx="8" fill="none" stroke="${strokeMain}" stroke-width="3.2" />
        <rect x="-4" y="-7" width="8" height="14" rx="4" fill="none" stroke="${strokeInner}" stroke-width="2" />
      </g>
    `;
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
          s.labs['2-1'].progress.magnetization = res.progress.magnetization;
          s.labs['2-1'].progress.remanence = res.progress.remanence;
          s.labs['2-1'].progress.clipsHeld = res.progress.clipsHeld;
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
          s.labs['2-1'].progress.magnetization = res.progress.magnetization;
          s.labs['2-1'].progress.remanence = res.progress.remanence;
          s.labs['2-1'].progress.clipsHeld = res.progress.clipsHeld;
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
                        s.labs['2-1'].progress.magnetization = 0;
                        s.labs['2-1'].progress.remanence = 0;
                        s.labs['2-1'].progress.clipsHeld = 0;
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
                        s.labs['2-1'].progress.magnetization = 0;
                        s.labs['2-1'].progress.remanence = 0;
                        s.labs['2-1'].progress.clipsHeld = 0;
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
                        s.labs['2-1'].progress.magnetization = 0;
                        s.labs['2-1'].progress.remanence = 0;
                        s.labs['2-1'].progress.clipsHeld = 0;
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

/**
 * 2-1C Cut Magnet Sub-Mode:
 * - Bar, Disc (axial top-N / bottom-S with synced Top View & Side View), and Horseshoe magnets
 * - Simplified strictly to Horizontal (橫切 ─) & Vertical (縱切 │) cuts
 * - Full-length 52px-wide zIndex:9 cut-line drag strip so moving the cut line NEVER misses!
 */
function renderCutSubMode({ lab, svgEl, hitLayer, store }) {
  const cfg = lab.config;
  const prog = lab.progress;
  const cutOrigin = { x: 368, y: 256 };
  const cutScale = 48;

  const shape = cfg.cutShape || 'bar';
  const cutDir = cfg.cutDir || 'vert'; // 'vert' | 'horiz'
  const isVert = cutDir === 'vert';
  const isDisc = shape === 'disc';
  const isDiscSide = isDisc && cfg.cutDiscView === 'side';
  const topFace = cfg.cutDiscTopFace || 'N';

  if (!prog.cutPieces || !prog.cutPieces.length) {
    prog.cutPieces = createCutMagnet(shape);
  }
  if (!prog.cutDiscLayers || !prog.cutDiscLayers.length) {
    prog.cutDiscLayers = createDiscLayers();
  }

  const toSvgPt = (wx, wy, ox = 0, oy = 0) => worldToSvg(wx + ox, wy + oy, cutOrigin, cutScale);
  const polyToPath = (poly, ox, oy) =>
    poly
      .map((pt, i) => {
        const sp = toSvgPt(pt.x, pt.y, ox, oy);
        return `${i === 0 ? 'M' : 'L'}${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
      })
      .join(' ') + ' Z';

  let piecesSvg = '';
  const pieceTargets = [];
  let displayPieceCount = prog.cutPieces.length;
  let extraViewNote = '';

  if (isDiscSide) {
    // =====================================================
    // DISC SIDE VIEW (側面觀察：上 N 紅、下 S 藍，支援橫切剖薄層 & 縱切分左右!)
    // =====================================================
    const cols = getDiscSideColumns(prog.cutPieces);
    const layers = prog.cutDiscLayers;
    displayPieceCount = cols.length * layers.length;
    const anyFrontBack = cols.some((c) => c.frontBackCount > 1);
    if (anyFrontBack) {
      extraViewNote = `（俯視另已前後切分，共 ${prog.cutPieces.length * layers.length} 塊）`;
    }

    for (const col of cols) {
      for (const lay of layers) {
        const wyBot = lay.z0 + (lay.offsetY || 0);
        const wyTop = lay.z1 + (lay.offsetY || 0);
        const wyMid = (wyBot + wyTop) * 0.5;

        const tl = toSvgPt(col.minX, wyTop);
        const br = toSvgPt(col.maxX, wyBot);
        const midY = toSvgPt(col.cx, wyMid).y;
        const wPx = Math.max(12, br.x - tl.x);
        const hPx = Math.max(14, br.y - tl.y);
        const halfH = hPx * 0.5;
        const lblSize = halfH < 18 ? 11.5 : halfH < 28 ? 13.5 : 16;

        // Subtle upward micro-domain arrows (S -> N) inside each side-view block
        let domSvg = '';
        if (cfg.cutShowDomains && hPx >= 24) {
          const nArr = Math.max(1, Math.min(4, Math.round(wPx / 46)));
          for (let k = 0; k < nArr; k++) {
            const ax = tl.x + ((k + 0.5) / nArr) * wPx;
            const ay = midY;
            const aHalf = Math.min(13, hPx * 0.3);
            domSvg += `
              <g opacity="0.68">
                <line x1="${ax.toFixed(1)}" y1="${(ay + aHalf).toFixed(1)}" x2="${ax.toFixed(1)}" y2="${(ay - aHalf + 4).toFixed(1)}" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" />
                <polygon points="${ax.toFixed(1)},${(ay - aHalf - 2).toFixed(1)} ${(ax - 3.4).toFixed(1)},${(ay - aHalf + 4.5).toFixed(1)} ${(ax + 3.4).toFixed(1)},${(ay - aHalf + 4.5).toFixed(1)}" fill="#fef08a" />
              </g>
            `;
          }
        }

        const fbBadge =
          col.frontBackCount > 1
            ? `<text x="${(tl.x + wPx / 2).toFixed(1)}" y="${(tl.y - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569">前後 ${col.frontBackCount} 塊</text>`
            : '';

        piecesSvg += `
          <g class="cut-magnet-piece cut-disc-side-piece" data-piece-id="${col.id}-${lay.id}" data-has-both-poles="true" filter="url(#soft-shadow)">
            <!-- Top N half (red) + Bottom S half (blue) -->
            <rect x="${tl.x.toFixed(1)}" y="${tl.y.toFixed(1)}" width="${wPx.toFixed(1)}" height="${halfH.toFixed(1)}" rx="3" fill="#dc2626" />
            <rect x="${tl.x.toFixed(1)}" y="${midY.toFixed(1)}" width="${wPx.toFixed(1)}" height="${halfH.toFixed(1)}" rx="3" fill="#2563eb" />
            <line x1="${tl.x.toFixed(1)}" y1="${midY.toFixed(1)}" x2="${(tl.x + wPx).toFixed(1)}" y2="${midY.toFixed(1)}" stroke="rgba(255,255,255,0.65)" stroke-width="1.2" />
            <rect x="${tl.x.toFixed(1)}" y="${tl.y.toFixed(1)}" width="${wPx.toFixed(1)}" height="${hPx.toFixed(1)}" rx="4" fill="none" stroke="#0f172a" stroke-width="2" />
            ${domSvg}
            <text x="${(tl.x + wPx / 2).toFixed(1)}" y="${(tl.y + halfH * 0.5 + lblSize * 0.35).toFixed(1)}" text-anchor="middle" font-size="${lblSize}" font-weight="800" fill="#ffffff">N</text>
            <text x="${(tl.x + wPx / 2).toFixed(1)}" y="${(midY + halfH * 0.5 + lblSize * 0.35).toFixed(1)}" text-anchor="middle" font-size="${lblSize}" font-weight="800" fill="#ffffff">S</text>
            ${fbBadge}
          </g>
        `;

        pieceTargets.push({
          id: `c21-side-${col.id}-${lay.id}`,
          label: '餅形側面碎片（可左右／上下拖曳拉開觀察）',
          svgRect: { x: tl.x, y: tl.y, width: Math.max(44, wPx), height: Math.max(44, hPx) },
          zIndex: 4,
          draggable: true,
          onDragStart: () => ({
            layerOffY: lay.offsetY || 0,
            pieceOffs: col.pieceIds.map((pid) => {
              const p = prog.cutPieces.find((x) => x.id === pid);
              return { pid, ox: p ? p.offsetX || 0 : 0 };
            }),
          }),
          onDragMove: (svgPt, startSvg, snap) => {
            const dxW = (svgPt.x - startSvg.x) / cutScale;
            const dyW = -(svgPt.y - startSvg.y) / cutScale;
            store.update((s) => {
              const l = s.labs['2-1'].progress.cutDiscLayers.find((x) => x.id === lay.id);
              if (l) l.offsetY = clamp(snap.layerOffY + dyW, -2.5, 2.5);
              for (const po of snap.pieceOffs) {
                const p = s.labs['2-1'].progress.cutPieces.find((x) => x.id === po.pid);
                if (p) p.offsetX = clamp(po.ox + dxW, -5.5, 5.5);
              }
            });
          },
          onDragCancel: (snap) => {
            if (!snap) return;
            store.update((s) => {
              const l = s.labs['2-1'].progress.cutDiscLayers.find((x) => x.id === lay.id);
              if (l) l.offsetY = snap.layerOffY;
              for (const po of snap.pieceOffs) {
                const p = s.labs['2-1'].progress.cutPieces.find((x) => x.id === po.pid);
                if (p) p.offsetX = po.ox;
              }
            });
          },
        });
      }
    }
  } else if (isDisc) {
    // =====================================================
    // DISC TOP VIEW (俯視圓面：整面為 N 紅，或翻面為 S 藍；若側面已橫剖多層則顯示疊層厚度與層數!)
    // =====================================================
    const analyzed = prog.cutPieces.map((p) => analyzeCutPiece(p)).filter(Boolean);
    const layerCount = prog.cutDiscLayers.length;
    displayPieceCount = analyzed.length * layerCount;
    const isNFront = topFace === 'N';
    const faceFill = isNFront ? '#dc2626' : '#2563eb';
    const backRimFill = isNFront ? '#2563eb' : '#dc2626';
    const frontTxt = isNFront ? 'N' : 'S';
    const backTxt = isNFront ? 'S' : 'N';
    if (layerCount > 1) {
      extraViewNote = `（側面已橫剖為上下 ${layerCount} 層）`;
    }

    for (const a of analyzed) {
      const ox = a.offsetX;
      const oy = a.offsetY;
      const allPolys = [...a.sPolys, ...a.nPolys];

      // Subtle 3D stacked bottom rim(s) showing the opposite-pole back face & multiple axial layers!
      let stackRimSvg = '';
      const rimLayers = Math.min(4, layerCount);
      for (let k = rimLayers; k >= 1; k--) {
        const dyPx = k * 5.5;
        stackRimSvg += `<g transform="translate(0, ${dyPx.toFixed(1)})">${allPolys
          .map((poly) => `<path d="${polyToPath(poly, ox, oy)}" fill="${backRimFill}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round" opacity="${k === 1 ? '0.92' : '0.68'}" />`)
          .join('')}</g>`;
      }

      const borderSvg = allPolys
        .map((poly) => `<path d="${polyToPath(poly, ox, oy)}" fill="#0f172a" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round" />`)
        .join('');
      const faceSvg = allPolys
        .map((poly) => `<path d="${polyToPath(poly, ox, oy)}" fill="${faceFill}" stroke="${faceFill}" stroke-width="0.9" stroke-linejoin="round" />`)
        .join('');

      // Micro-domain ⊙ (N facing viewer) / ⊗ (S facing viewer) symbols inside the disc face
      let domSvg = '';
      if (cfg.cutShowDomains) {
        for (const d of a.domains) {
          const sp = toSvgPt(d.x, d.y, ox, oy);
          domSvg += isNFront
            ? `<g opacity="0.58"><circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="5.5" fill="none" stroke="#ffffff" stroke-width="1.4" /><circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="2" fill="#fef08a" /></g>`
            : `<g opacity="0.58"><circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="5.5" fill="none" stroke="#ffffff" stroke-width="1.4" /><line x1="${(sp.x - 3).toFixed(1)}" y1="${(sp.y - 3).toFixed(1)}" x2="${(sp.x + 3).toFixed(1)}" y2="${(sp.y + 3).toFixed(1)}" stroke="#fef08a" stroke-width="1.4" /><line x1="${(sp.x - 3).toFixed(1)}" y1="${(sp.y + 3).toFixed(1)}" x2="${(sp.x + 3).toFixed(1)}" y2="${(sp.y - 3).toFixed(1)}" stroke="#fef08a" stroke-width="1.4" /></g>`;
        }
      }

      const cSp = toSvgPt(a.centroid.x, a.centroid.y, ox, oy);
      const lblSize = a.area < 2.2 ? 15 : 20;
      const subLbl = layerCount > 1 ? `正面${frontTxt}・${layerCount}層` : `背面為 ${backTxt}`;

      piecesSvg += `
        <g class="cut-magnet-piece cut-disc-top-piece" data-piece-id="${a.id}" data-has-both-poles="true" data-top-face="${frontTxt}" filter="url(#soft-shadow)">
          ${stackRimSvg}
          ${borderSvg}
          ${faceSvg}
          ${domSvg}
          <circle cx="${cSp.x.toFixed(1)}" cy="${(cSp.y - 5).toFixed(1)}" r="${(lblSize * 0.78).toFixed(1)}" fill="rgba(15,23,42,0.34)" />
          <text x="${cSp.x.toFixed(1)}" y="${(cSp.y - 5 + lblSize * 0.35).toFixed(1)}" text-anchor="middle" font-size="${lblSize}" font-weight="800" fill="#ffffff">${frontTxt}</text>
          <text x="${cSp.x.toFixed(1)}" y="${(cSp.y + lblSize * 0.95).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff7ed">${subLbl}</text>
        </g>
      `;

      const boxR = clamp(Math.sqrt(a.area) * cutScale * 0.52, 24, 58);
      pieceTargets.push({
        id: `c21-piece-${a.id}`,
        label: '餅形磁鐵碎片（可拖曳拉開觀察）',
        svgRect: { x: cSp.x - boxR, y: cSp.y - boxR, width: Math.max(46, boxR * 2), height: Math.max(46, boxR * 2) },
        zIndex: 4,
        draggable: true,
        onDragStart: () => ({ ox, oy }),
        onDragMove: (svgPt, startSvg, snap) => {
          const wNow = svgToWorld(svgPt.x, svgPt.y, cutOrigin, cutScale);
          const wStart = svgToWorld(startSvg.x, startSvg.y, cutOrigin, cutScale);
          store.update((s) => {
            const target = s.labs['2-1'].progress.cutPieces.find((x) => x.id === a.id);
            if (!target) return;
            target.offsetX = clamp(snap.ox + (wNow.x - wStart.x), -5.6, 5.6);
            target.offsetY = clamp(snap.oy + (wNow.y - wStart.y), -3.0, 3.0);
          });
        },
        onDragCancel: (snap) => {
          if (!snap) return;
          store.update((s) => {
            const target = s.labs['2-1'].progress.cutPieces.find((x) => x.id === a.id);
            if (target) { target.offsetX = snap.ox; target.offsetY = snap.oy; }
          });
        },
      });
    }
  } else {
    // =====================================================
    // BAR & HORSESHOE MAGNETS (seamless solid red N / blue S halves)
    // =====================================================
    const analyzed = prog.cutPieces.map((p) => analyzeCutPiece(p)).filter(Boolean);
    displayPieceCount = analyzed.length;

    for (const a of analyzed) {
      const ox = a.offsetX;
      const oy = a.offsetY;
      const borderSvg = [...a.sPolys, ...a.nPolys]
        .map((poly) => `<path d="${polyToPath(poly, ox, oy)}" fill="#0f172a" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round" />`)
        .join('');
      const sSvg = a.sPolys
        .map((poly) => `<path d="${polyToPath(poly, ox, oy)}" fill="#2563eb" stroke="#2563eb" stroke-width="0.8" stroke-linejoin="round" />`)
        .join('');
      const nSvg = a.nPolys
        .map((poly) => `<path d="${polyToPath(poly, ox, oy)}" fill="#dc2626" stroke="#dc2626" stroke-width="0.8" stroke-linejoin="round" />`)
        .join('');

      let domSvg = '';
      if (cfg.cutShowDomains) {
        for (const d of a.domains) {
          const sp = toSvgPt(d.x, d.y, ox, oy);
          const degSvg = -(Math.atan2(d.my, d.mx) * 180) / Math.PI;
          domSvg += `
            <g transform="translate(${sp.x.toFixed(1)},${sp.y.toFixed(1)}) rotate(${degSvg.toFixed(1)})" opacity="0.62">
              <line x1="-8" y1="0" x2="5" y2="0" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" />
              <polygon points="9,0 3,-3.2 3,3.2" fill="#fef08a" />
            </g>
          `;
        }
      }

      const nSp = toSvgPt(a.nPos.x, a.nPos.y, ox, oy);
      const sSp = toSvgPt(a.sPos.x, a.sPos.y, ox, oy);
      const lblSize = a.area < 1.2 ? 12.5 : a.area < 2.5 ? 14.5 : 17;

      piecesSvg += `
        <g class="cut-magnet-piece" data-piece-id="${a.id}" data-has-both-poles="${a.hasBothPoles}" filter="url(#soft-shadow)">
          ${borderSvg}
          ${sSvg}
          ${nSvg}
          ${domSvg}
          <circle cx="${sSp.x.toFixed(1)}" cy="${sSp.y.toFixed(1)}" r="${(lblSize * 0.72).toFixed(1)}" fill="rgba(30,58,138,0.58)" />
          <text x="${sSp.x.toFixed(1)}" y="${(sSp.y + lblSize * 0.35).toFixed(1)}" text-anchor="middle" font-size="${lblSize}" font-weight="800" fill="#ffffff">S</text>
          <circle cx="${nSp.x.toFixed(1)}" cy="${nSp.y.toFixed(1)}" r="${(lblSize * 0.72).toFixed(1)}" fill="rgba(153,27,27,0.58)" />
          <text x="${nSp.x.toFixed(1)}" y="${(nSp.y + lblSize * 0.35).toFixed(1)}" text-anchor="middle" font-size="${lblSize}" font-weight="800" fill="#ffffff">N</text>
        </g>
      `;

      const cSp = toSvgPt(a.centroid.x, a.centroid.y, ox, oy);
      const boxR = clamp(Math.sqrt(a.area) * cutScale * 0.55, 24, 58);
      pieceTargets.push({
        id: `c21-piece-${a.id}`,
        label: '磁鐵碎片（可自由拖曳拉開觀察新磁極）',
        svgRect: { x: cSp.x - boxR, y: cSp.y - boxR, width: Math.max(46, boxR * 2), height: Math.max(46, boxR * 2) },
        zIndex: 4,
        draggable: true,
        onDragStart: () => ({ ox, oy }),
        onDragMove: (svgPt, startSvg, snap) => {
          const wNow = svgToWorld(svgPt.x, svgPt.y, cutOrigin, cutScale);
          const wStart = svgToWorld(startSvg.x, startSvg.y, cutOrigin, cutScale);
          store.update((s) => {
            const target = s.labs['2-1'].progress.cutPieces.find((x) => x.id === a.id);
            if (!target) return;
            target.offsetX = clamp(snap.ox + (wNow.x - wStart.x), -5.6, 5.6);
            target.offsetY = clamp(snap.oy + (wNow.y - wStart.y), -3.0, 3.0);
          });
        },
        onDragCancel: (snap) => {
          if (!snap) return;
          store.update((s) => {
            const target = s.labs['2-1'].progress.cutPieces.find((x) => x.id === a.id);
            if (target) { target.offsetX = snap.ox; target.offsetY = snap.oy; }
          });
        },
      });
    }
  }

  // =====================================================
  // FULL-LENGTH DRAGGABLE CUT LINE (Horizontal ─ or Vertical │)
  // Entire 310px line is a wide 52px zIndex:9 grab strip — 100% reliable to drag anywhere!
  // =====================================================
  const lineSp = toSvgPt(isVert ? (cfg.cutLineX || 0) : 0, isVert ? 0 : (cfg.cutLineY || 0));
  const halfSpan = 152;
  const lx1 = isVert ? lineSp.x : cutOrigin.x - halfSpan;
  const ly1 = isVert ? 108 : lineSp.y;
  const lx2 = isVert ? lineSp.x : 602;
  const ly2 = isVert ? 404 : lineSp.y;
  const cutStripRect = isVert
    ? { x: lineSp.x - 26, y: ly1, width: 52, height: ly2 - ly1 }
    : { x: lx1, y: lineSp.y - 26, width: lx2 - lx1, height: 52 };

  const cutPillX = isVert ? lineSp.x : 556;
  const cutPillY = isVert ? ly1 + 14 : lineSp.y;
  const cutLineSvg = `
    <g class="cut-guide-line" data-cut-dir="${cutDir}">
      <!-- Subtle soft glow band highlighting the full draggable grab strip -->
      <line x1="${lx1.toFixed(1)}" y1="${ly1.toFixed(1)}" x2="${lx2.toFixed(1)}" y2="${ly2.toFixed(1)}" stroke="#fda4af" stroke-width="14" stroke-linecap="round" opacity="0.22" />
      <line x1="${lx1.toFixed(1)}" y1="${ly1.toFixed(1)}" x2="${lx2.toFixed(1)}" y2="${ly2.toFixed(1)}" stroke="#e11d48" stroke-width="2.8" stroke-dasharray="9 6" opacity="0.92" />
      <g transform="translate(${cutPillX.toFixed(1)}, ${cutPillY.toFixed(1)})" filter="url(#soft-shadow)">
        <rect x="-46" y="-13" width="92" height="26" rx="13" fill="#fff1f2" stroke="#e11d48" stroke-width="1.8" />
        <text x="0" y="4" text-anchor="middle" font-size="11" font-weight="800" fill="#be123c">${isVert ? '↔ 拖曳切線' : '↕ 拖曳切線'}</text>
      </g>
    </g>
  `;

  // Top-left Shape Switcher Pills
  const shapes = [
    { id: 'bar', label: '條狀磁鐵', x: 18, w: 92 },
    { id: 'disc', label: '餅形磁鐵', x: 116, w: 92 },
    { id: 'horseshoe', label: '馬蹄形磁鐵', x: 214, w: 104 },
  ];
  const pillY = 14;
  const shapePillsSvg = shapes
    .map((sh) => {
      const act = shape === sh.id;
      return `
        <g filter="url(#soft-shadow)">
          <rect x="${sh.x}" y="${pillY}" width="${sh.w}" height="38" rx="10" fill="${act ? '#eff6ff' : '#ffffff'}" stroke="${act ? '#2563eb' : '#cbd5e1'}" stroke-width="${act ? 2 : 1.4}" />
          <text x="${sh.x + sh.w / 2}" y="${pillY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${act ? '#1d4ed8' : '#334155'}">${sh.label}</text>
        </g>
      `;
    })
    .join('');

  // Top-right Simplified Actions: [橫切 ─] [縱切 │] [✂ 切開！] [↺ 還原]
  const horizX = 446;
  const vertX = 532;
  const doCutX = 620;
  const resetCutX = 724;
  const actionPillsSvg = `
    <g filter="url(#soft-shadow)">
      <rect x="${horizX}" y="${pillY}" width="80" height="38" rx="10" fill="${!isVert ? '#fff1f2' : '#ffffff'}" stroke="${!isVert ? '#e11d48' : '#cbd5e1'}" stroke-width="${!isVert ? 2 : 1.4}" />
      <text x="${horizX + 40}" y="${pillY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${!isVert ? '#be123c' : '#334155'}">橫切 ─</text>

      <rect x="${vertX}" y="${pillY}" width="80" height="38" rx="10" fill="${isVert ? '#fff1f2' : '#ffffff'}" stroke="${isVert ? '#e11d48' : '#cbd5e1'}" stroke-width="${isVert ? 2 : 1.4}" />
      <text x="${vertX + 40}" y="${pillY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${isVert ? '#be123c' : '#334155'}">縱切 │</text>

      <rect x="${doCutX}" y="${pillY}" width="96" height="38" rx="10" fill="#e11d48" stroke="#be123c" stroke-width="1.6" />
      <text x="${doCutX + 48}" y="${pillY + 24}" text-anchor="middle" font-size="13" font-weight="800" fill="#ffffff">✂ 切開！</text>

      <rect x="${resetCutX}" y="${pillY}" width="84" height="38" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" />
      <text x="${resetCutX + 42}" y="${pillY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#334155">↺ 還原</text>
    </g>
  `;

  // Disc-only Second Row Controls (left side below shape pills): [俯視（圓面）] [側面觀察（厚度）] + [翻面看 S/N]
  let discControlsSvg = '';
  const discSubY = 62;
  if (isDisc) {
    discControlsSvg = `
      <g filter="url(#soft-shadow)">
        <rect x="18" y="${discSubY}" width="106" height="36" rx="9" fill="${!isDiscSide ? '#eef2ff' : '#ffffff'}" stroke="${!isDiscSide ? '#4f46e5' : '#cbd5e1'}" stroke-width="${!isDiscSide ? 2 : 1.4}" />
        <text x="71" y="${discSubY + 22.5}" text-anchor="middle" font-size="12" font-weight="700" fill="${!isDiscSide ? '#4338ca' : '#334155'}">俯視（圓面）</text>

        <rect x="130" y="${discSubY}" width="118" height="36" rx="9" fill="${isDiscSide ? '#eef2ff' : '#ffffff'}" stroke="${isDiscSide ? '#4f46e5' : '#cbd5e1'}" stroke-width="${isDiscSide ? 2 : 1.4}" />
        <text x="189" y="${discSubY + 22.5}" text-anchor="middle" font-size="12" font-weight="700" fill="${isDiscSide ? '#4338ca' : '#334155'}">側面觀察（厚度）</text>

        ${!isDiscSide ? `
          <rect x="254" y="${discSubY}" width="100" height="36" rx="9" fill="#ffffff" stroke="#94a3b8" stroke-width="1.4" />
          <text x="304" y="${discSubY + 22.5}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">翻面看 ${topFace === 'N' ? 'S 面' : 'N 面'}</text>
        ` : ''}
      </g>
    `;
  }

  // Domain toggle pill right below readout card
  const domBtnX = 650;
  const domBtnY = 266;
  const domToggleSvg = `
    <g filter="url(#soft-shadow)">
      <rect x="${domBtnX}" y="${domBtnY}" width="212" height="38" rx="10" fill="${cfg.cutShowDomains ? '#f0fdf4' : '#ffffff'}" stroke="${cfg.cutShowDomains ? '#10b981' : '#cbd5e1'}" stroke-width="1.5" />
      <text x="${domBtnX + 106}" y="${domBtnY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${cfg.cutShowDomains ? '#047857' : '#475569'}">
        ${cfg.cutShowDomains ? '內部磁疇箭頭：開' : '內部磁疇箭頭：關'}
      </text>
    </g>
  `;

  const shapeTitle = isDisc
    ? `餅形磁鐵（${isDiscSide ? '側面：上 N 下 S' : `俯視：正面 ${topFace}`}）`
    : shape === 'horseshoe'
      ? '馬蹄形磁鐵（彎曲磁化）'
      : '條狀磁鐵（左 S 右 N）';

  svgEl.innerHTML = `
    ${svgDefs()}
    ${shapePillsSvg}
    ${actionPillsSvg}
    ${discControlsSvg}
    ${piecesSvg}
    ${cutLineSvg}

    <!-- Readout Card -->
    <g transform="translate(650, 74)">
      <rect x="0" y="0" width="212" height="182" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
      <text x="12" y="23" font-size="13" font-weight="700" fill="#0f172a">切割磁極分布觀察</text>
      <text x="12" y="45" font-size="11.5" fill="#475569">${shapeTitle}</text>
      <text x="12" y="67" font-size="12" font-weight="700" fill="#e11d48">目前模式：${isVert ? '縱切（左右切開）' : '橫切（上下切開）'}</text>
      <text x="12" y="89" font-size="12" font-weight="700" fill="#0f172a">畫面塊數：${displayPieceCount} 塊（已切 ${prog.cutCount || 0} 刀）</text>
      <text x="12" y="110" font-size="11" fill="#475569">${extraViewNote || '每塊皆同時保有完整 N、S 兩極'}</text>
      <text x="12" y="132" font-size="11" fill="#64748b">● 餅形磁鐵上下兩大圓面為 N／S</text>
      <text x="12" y="150" font-size="11" fill="#64748b">● 切側面可橫剖變薄或縱切分塊</text>
      <text x="12" y="168" font-size="11" fill="#64748b">● 整條紅虛線皆可直接拖曳定位</text>
    </g>

    ${domToggleSvg}

    <text x="16" y="446" font-size="11.5" fill="#64748b">選擇「橫切 ─／縱切 │」，直接拖曳紅色切線任意處定位後按「✂ 切開！」；切開後各碎片仍可自由拖曳拉開</text>
  `;

  const targets = [];

  for (const sh of shapes) {
    targets.push({
      id: `c21-shape-${sh.id}`,
      label: `切換至${sh.label}`,
      svgRect: { x: sh.x, y: pillY - 2, width: sh.w, height: 44 },
      zIndex: 7,
      onTap: () => {
        store.update((s) => {
          s.labs['2-1'].config.cutShape = sh.id;
          s.labs['2-1'].config.cutLineX = 0;
          s.labs['2-1'].config.cutLineY = 0;
          s.labs['2-1'].config.cutDir = sh.id === 'horseshoe' ? 'horiz' : 'vert';
          s.labs['2-1'].config.cutDiscView = 'top';
          s.labs['2-1'].config.cutDiscTopFace = 'N';
          s.labs['2-1'].progress.cutPieces = createCutMagnet(sh.id);
          s.labs['2-1'].progress.cutDiscLayers = createDiscLayers();
          s.labs['2-1'].progress.cutCount = 0;
        });
      },
    });
  }

  if (isDisc) {
    targets.push(
      {
        id: 'c21-disc-top',
        label: '切換至餅形磁鐵俯視（看圓面）',
        svgRect: { x: 18, y: discSubY - 4, width: 106, height: 44 },
        zIndex: 7,
        onTap: () => store.update((s) => { s.labs['2-1'].config.cutDiscView = 'top'; }),
      },
      {
        id: 'c21-disc-side',
        label: '切換至餅形磁鐵側面觀察（看厚度與上下 N／S 極）',
        svgRect: { x: 130, y: discSubY - 4, width: 118, height: 44 },
        zIndex: 7,
        onTap: () => store.update((s) => { s.labs['2-1'].config.cutDiscView = 'side'; }),
      }
    );
    if (!isDiscSide) {
      targets.push({
        id: 'c21-disc-flip',
        label: '翻轉餅形磁鐵觀看另一面磁極',
        svgRect: { x: 254, y: discSubY - 4, width: 100, height: 44 },
        zIndex: 7,
        onTap: () => store.update((s) => { s.labs['2-1'].config.cutDiscTopFace = s.labs['2-1'].config.cutDiscTopFace === 'N' ? 'S' : 'N'; }),
      });
    }
  }

  targets.push(
    {
      id: 'c21-dir-horiz',
      label: '切換為橫切（上下切開）',
      svgRect: { x: horizX, y: pillY - 2, width: 80, height: 44 },
      zIndex: 7,
      onTap: () => store.update((s) => { s.labs['2-1'].config.cutDir = 'horiz'; s.labs['2-1'].config.cutLineY = 0; }),
    },
    {
      id: 'c21-dir-vert',
      label: '切換為縱切（左右切開）',
      svgRect: { x: vertX, y: pillY - 2, width: 80, height: 44 },
      zIndex: 7,
      onTap: () => store.update((s) => { s.labs['2-1'].config.cutDir = 'vert'; s.labs['2-1'].config.cutLineX = 0; }),
    },
    {
      id: 'c21-do-cut',
      label: '沿紅色切線切開磁鐵',
      svgRect: { x: doCutX, y: pillY - 2, width: 96, height: 44 },
      zIndex: 7,
      onTap: () => {
        store.update((s) => {
          const c = s.labs['2-1'].config;
          const p = s.labs['2-1'].progress;
          if (c.cutShape === 'disc' && c.cutDiscView === 'side' && c.cutDir === 'horiz') {
            const res = cutDiscLayersHorizontal(p.cutDiscLayers, c.cutLineY || 0);
            if (res.didCut) {
              p.cutDiscLayers = res.layers;
              p.cutCount = (p.cutCount || 0) + 1;
            }
          } else {
            const vert = (c.cutDir || 'vert') === 'vert';
            const res = applyCutLine(p.cutPieces, {
              lineX: vert ? (c.cutLineX || 0) : 0,
              lineY: vert ? 0 : (c.cutLineY || 0),
              angleRad: vert ? Math.PI / 2 : 0,
            });
            if (res.didCut) {
              p.cutPieces = res.pieces;
              p.cutCount = (p.cutCount || 0) + 1;
            }
          }
        });
      },
    },
    {
      id: 'c21-reset-cut',
      label: '還原為完整未切割磁鐵',
      svgRect: { x: resetCutX, y: pillY - 2, width: 84, height: 44 },
      zIndex: 7,
      onTap: () => {
        store.update((s) => {
          const sh = s.labs['2-1'].config.cutShape || 'bar';
          s.labs['2-1'].config.cutLineX = 0;
          s.labs['2-1'].config.cutLineY = 0;
          s.labs['2-1'].progress.cutPieces = createCutMagnet(sh);
          s.labs['2-1'].progress.cutDiscLayers = createDiscLayers();
          s.labs['2-1'].progress.cutCount = 0;
        });
      },
    },
    {
      id: 'c21-toggle-domains',
      label: '切換顯示內部微觀磁疇箭頭',
      svgRect: { x: domBtnX, y: domBtnY - 3, width: 212, height: 44 },
      zIndex: 7,
      onTap: () => store.update((s) => { s.labs['2-1'].config.cutShowDomains = !s.labs['2-1'].config.cutShowDomains; }),
    },
    // Full-span wide cut-line drag target (zIndex: 9 -> ALWAYS wins over magnet fragments underneath!)
    {
      id: 'c21-cut-move',
      label: isVert ? '縱切線（左右拖曳整條紅線移動切割位置）' : '橫切線（上下拖曳整條紅線移動切割位置）',
      svgRect: cutStripRect,
      zIndex: 9,
      draggable: true,
      onDragStart: () => ({ x: cfg.cutLineX || 0, y: cfg.cutLineY || 0 }),
      onDragMove: (svgPt, startSvg, snap) => {
        const wNow = svgToWorld(svgPt.x, svgPt.y, cutOrigin, cutScale);
        const wStart = svgToWorld(startSvg.x, startSvg.y, cutOrigin, cutScale);
        store.update((s) => {
          if ((s.labs['2-1'].config.cutDir || 'vert') === 'vert') {
            s.labs['2-1'].config.cutLineX = clamp(snap.x + (wNow.x - wStart.x), -4.8, 4.8);
          } else {
            s.labs['2-1'].config.cutLineY = clamp(snap.y + (wNow.y - wStart.y), -2.5, 2.3);
          }
        });
      },
      onDragCancel: (snap) => {
        if (!snap) return;
        store.update((s) => {
          s.labs['2-1'].config.cutLineX = snap.x;
          s.labs['2-1'].config.cutLineY = snap.y;
        });
      },
      onKeyNudge: (dx, dy) => {
        store.update((s) => {
          if ((s.labs['2-1'].config.cutDir || 'vert') === 'vert') {
            s.labs['2-1'].config.cutLineX = clamp((s.labs['2-1'].config.cutLineX || 0) + dx * 0.4, -4.8, 4.8);
          } else {
            s.labs['2-1'].config.cutLineY = clamp((s.labs['2-1'].config.cutLineY || 0) + dy * 0.4, -2.5, 2.3);
          }
        });
      },
    },
    ...pieceTargets
  );

  hitLayer.setTargets(targets);

  return {
    badge: prog.cutCount > 0 ? `已切為 ${displayPieceCount} 塊` : '切割準備中',
    status: STATUS.ACTIVE,
    text:
      prog.cutCount > 0
        ? `${shapeTitle}已完成切割（畫面 ${displayPieceCount} 塊）${extraViewNote}：每塊皆立即保有完整 N、S 兩極`
        : `拖曳整條紅色${isVert ? '縱切線' : '橫切線'}調整位置後按「✂ 切開！」；餅形磁鐵可切換俯視與側面觀察`,
  };
}
