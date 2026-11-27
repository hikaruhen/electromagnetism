import { createStore } from './state/store.js';
import { HitLayer } from './ui/hitLayer.js';
import { PopoverManager } from './ui/popover.js';
import { view21Magnet } from './views/view21Magnet.js';
import { view22CurrentMag } from './views/view22CurrentMag.js';
import { view23ForceMotor } from './views/view23ForceMotor.js';
import { view24Induction } from './views/view24Induction.js';

const VIEWS = {
  '2-1': view21Magnet,
  '2-2': view22CurrentMag,
  '2-3': view23ForceMotor,
  '2-4': view24Induction,
};

const store = createStore();

// DOM references
const stageEl = document.getElementById('canvas-stage');
const svgEl = document.getElementById('lab-svg');
const canvasEl = document.getElementById('bg-canvas');
const hitLayerEl = document.getElementById('hit-layer');
const popoverEl = document.getElementById('object-popover');

const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
const submodeEl = document.getElementById('submode-switch');
const legendEl = document.getElementById('stage-legend');

const btnPlay = document.getElementById('btn-play');
const btnSlow = document.getElementById('btn-slow');
const btnStep = document.getElementById('btn-step');
const btnReset = document.getElementById('btn-reset');
const btnViewOpts = document.getElementById('btn-view-opts');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnInfo = document.getElementById('btn-info');
const landscapeBanner = document.getElementById('landscape-banner');
const btnLandscapeFs = document.getElementById('btn-landscape-fs');
const btnDismissBanner = document.getElementById('btn-dismiss-banner');

const statusBadge = document.getElementById('status-badge');
const statusText = document.getElementById('status-text');

const infoDrawer = document.getElementById('info-drawer');
const drawerTitle = document.getElementById('drawer-title');
const drawerBody = document.getElementById('drawer-body');
const btnCloseDrawer = document.getElementById('btn-close-drawer');

const hitLayer = new HitLayer(stageEl, svgEl, hitLayerEl);
const popover = new PopoverManager(popoverEl, store);

const TAB_TITLES = {
  '2-1': '磁鐵與磁場',
  '2-2': '電流磁效應',
  '2-3': '磁力與電動機',
  '2-4': '電磁感應',
};

let lastSubmodeKey = '';
let lastLegendKey = '';
let lastDrawerTab = '';

function renderChrome(state, activeView) {
  // Update tabs
  for (const btn of tabBtns) {
    const isAct = btn.dataset.tab === state.activeTab;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  }

  // Sub-mode segmented buttons (keep stable DOM nodes; only rebuild when tab changes!)
  const curSub = state.labs[state.activeTab].subMode;
  if (lastSubmodeKey !== state.activeTab) {
    lastSubmodeKey = state.activeTab;
    submodeEl.innerHTML = '';
    for (const sm of activeView.subModes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn';
      b.dataset.submode = sm.id;
      b.textContent = sm.label;
      b.addEventListener('click', () => {
        popover.close();
        store.setSubMode(store.getState().activeTab, sm.id);
      });
      submodeEl.appendChild(b);
    }
  }
  for (const b of submodeEl.querySelectorAll('.seg-btn')) {
    b.classList.toggle('active', b.dataset.submode === curSub);
  }

  // Legend items (only update DOM when content changes)
  const legendItems = activeView.legend(state);
  const legendKey = JSON.stringify(legendItems);
  if (lastLegendKey !== legendKey) {
    lastLegendKey = legendKey;
    legendEl.innerHTML = legendItems
      .map(
        (item) =>
          `<span class="legend-item"><span class="legend-swatch" style="background:${item.color}"></span>${item.text}</span>`
      )
      .join('');
  }

  // Playback buttons
  const hasPlayback = activeView.usesPlayback(state);
  const playing = state.playIntent.playing;
  const frozen = state.transient.frozenByPopover;

  btnPlay.disabled = !hasPlayback;
  btnSlow.disabled = !hasPlayback;
  btnStep.disabled = !hasPlayback;

  btnPlay.textContent = playing ? (frozen ? '⏸ 已凍結' : '⏸ 暫停') : '▶ 播放';
  btnPlay.classList.toggle('playing', playing && !frozen);
  btnPlay.setAttribute('aria-pressed', String(playing));

  btnSlow.classList.toggle('active', state.playIntent.slow);
  btnSlow.setAttribute('aria-pressed', String(state.playIntent.slow));
  btnSlow.textContent = state.playIntent.slow ? '慢速 0.35×' : '慢速';

  // Info drawer contents (only update when tab changes so scroll position persists)
  if (lastDrawerTab !== state.activeTab) {
    lastDrawerTab = state.activeTab;
    drawerTitle.textContent = `${TAB_TITLES[state.activeTab] || ''} 原理與說明`;
    drawerBody.innerHTML = activeView.infoHtml;
  }
}

function renderAll() {
  const state = store.getState();
  const activeView = VIEWS[state.activeTab];
  renderChrome(state, activeView);

  const statusInfo = activeView.render({
    state,
    svgEl,
    canvasEl,
    hitLayer,
    popover,
    store,
  });

  if (statusInfo) {
    const frozenNote = state.transient.frozenByPopover ? '（選單開啟，模擬暫時凍結）' : '';
    const pausedNote =
      activeView.usesPlayback(state) && !state.playIntent.playing && !state.transient.frozenByPopover
        ? '（預設暫停）'
        : '';
    statusBadge.className = `status-badge ${statusInfo.status}`;
    statusBadge.textContent = statusInfo.badge;
    statusText.textContent = `${statusInfo.text}${frozenNote || pausedNote}`;
  }
}

// Bind chapter tabs
for (const btn of tabBtns) {
  btn.addEventListener('click', () => {
    popover.close();
    store.setActiveTab(btn.dataset.tab);
  });
}

// Playback controls
btnPlay.addEventListener('click', () => {
  popover.close();
  store.togglePlay();
});

btnSlow.addEventListener('click', () => {
  store.toggleSlow();
});

btnStep.addEventListener('click', () => {
  popover.close();
  const state = store.getState();
  const view = VIEWS[state.activeTab];
  if (!view.usesPlayback(state)) return;
  store.setPlaying(false);
  view.step(state, 0.08);
  renderAll();
});

btnReset.addEventListener('click', () => {
  popover.close();
  store.resetCurrentLab();
});

// View Options Popover (Electron flow, Advanced Motor Forces, etc.)
btnViewOpts.addEventListener('click', () => {
  if (popover.isOpen && popover.currentSpec?.id === 'pop-view-opts') {
    popover.close();
    return;
  }
  const buildSpec = () => {
    const s = store.getState();
    return {
      id: 'pop-view-opts',
      title: '檢視設定',
      rebuild: buildSpec,
      groups: [
        {
          label: '可拖曳右手輔助（安培右手／右手開掌）',
          options: [
            {
              text: s.viewOpts.showRightHandAid ? '右手輔助：開' : '右手輔助：關',
              active: s.viewOpts.showRightHandAid,
              onClick: () =>
                store.update((st) => {
                  st.viewOpts.showRightHandAid = !st.viewOpts.showRightHandAid;
                }),
            },
          ],
        },
        {
          label: '電流表示法（預設為傳統電流 I）',
          options: [
            {
              text: s.viewOpts.showElectronFlow ? '顯示電子流 e⁻：開' : '顯示電子流 e⁻：關',
              active: s.viewOpts.showElectronFlow,
              onClick: () =>
                store.update((st) => {
                  st.viewOpts.showElectronFlow = !st.viewOpts.showElectronFlow;
                }),
            },
          ],
        },
        {
          label: '進階顯示',
          options: [
            {
              text: s.viewOpts.showMotorForces ? '電動機顯示受力 F：開' : '電動機顯示受力 F：關',
              active: s.viewOpts.showMotorForces,
              onClick: () =>
                store.update((st) => {
                  st.viewOpts.showMotorForces = !st.viewOpts.showMotorForces;
                }),
            },
          ],
        },
      ],
    };
  };
  popover.open(btnViewOpts, buildSpec());
});

// Collapsible Info Drawer
function setInfoOpen(open) {
  infoDrawer.classList.toggle('hidden', !open);
  btnInfo.setAttribute('aria-expanded', String(open));
  if (open) {
    popover.close();
    btnCloseDrawer.focus({ preventScroll: true });
  } else {
    btnInfo.focus({ preventScroll: true });
  }
}

btnInfo.addEventListener('click', () => setInfoOpen(infoDrawer.classList.contains('hidden')));
btnCloseDrawer.addEventListener('click', () => setInfoOpen(false));

// Landscape Fullscreen toggle (requests native fullscreen + landscape orientation lock where supported)
function syncFullscreenBtn() {
  if (!btnFullscreen) return;
  const isFs = Boolean(document.fullscreenElement);
  btnFullscreen.textContent = isFs ? '⤢ 退出全螢幕' : '⛶ 全螢幕';
  btnFullscreen.classList.toggle('active', isFs);
  btnFullscreen.setAttribute('aria-pressed', String(isFs));
}

async function enterLandscapeFullscreen() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch (_) {
    // Some browsers or embedded webviews restrict fullscreen; fall back gracefully
  }
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (_) {
    // Orientation lock is only allowed on supported mobile/tablet fullscreen contexts
  }
  syncFullscreenBtn();
  renderAll();
}

async function toggleLandscapeFullscreen() {
  if (document.fullscreenElement) {
    try {
      await document.exitFullscreen();
    } catch (_) {}
    syncFullscreenBtn();
    renderAll();
  } else {
    await enterLandscapeFullscreen();
  }
}

if (btnFullscreen) {
  btnFullscreen.addEventListener('click', () => { toggleLandscapeFullscreen(); });
}
if (btnLandscapeFs) {
  btnLandscapeFs.addEventListener('click', () => { enterLandscapeFullscreen(); });
}
if (btnDismissBanner && landscapeBanner) {
  btnDismissBanner.addEventListener('click', () => {
    landscapeBanner.classList.add('dismissed');
    renderAll();
  });
}
document.addEventListener('fullscreenchange', () => {
  syncFullscreenBtn();
  renderAll();
});
syncFullscreenBtn();

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !infoDrawer.classList.contains('hidden')) {
    e.preventDefault();
    e.stopPropagation();
    setInfoOpen(false);
  }
});

// Re-sync aligned hit-layer and canvas on viewport resize
window.addEventListener('resize', () => {
  renderAll();
});

// Subscribe to store updates
store.subscribe(() => {
  renderAll();
});

// Main animation loop (respects paused default, slow factor, and popover freeze)
let lastTs = performance.now();
function loop(ts) {
  const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;

  const state = store.getState();
  const activeView = VIEWS[state.activeTab];
  const speedScale = state.playIntent.slow ? 0.35 : 1.0;
  let needsRender = false;

  if (store.isSimulationRunning() && activeView.usesPlayback(state)) {
    activeView.step(state, rawDt * speedScale);
    needsRender = true;
  } else if (activeView.tickManualDecay && activeView.tickManualDecay(state, rawDt)) {
    needsRender = true;
  }

  // Smooth physical torque settling for compass needles:
  // ALWAYS runs live (even while parameter popovers are open!) so changing battery cells / r / turns
  // immediately animates compass needle deflection in front of students.
  if (activeView.tickCompasses) {
    if (activeView.tickCompasses(state, rawDt * speedScale)) {
      needsRender = true;
    }
  }

  // Smooth visual physics effects (e.g., paperclips leaping & falling during magnetization)
  if (!state.transient.frozenByPopover && activeView.tickVisualFx) {
    if (activeView.tickVisualFx(state, rawDt * speedScale)) {
      needsRender = true;
    }
  }

  if (needsRender) {
    renderAll();
  }

  requestAnimationFrame(loop);
}

// Initial render (default PAUSED)
renderAll();
requestAnimationFrame(loop);

// Expose read-only diagnostic hook for automated QA inspection (never mutates physics)
window.__EM_LAB_DEBUG__ = {
  getState: () => store.getState(),
  isRunning: () => store.isSimulationRunning(),
};
