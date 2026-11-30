import { COMPASS_DYNAMICS, createNeedleState } from '../physics/compassDynamics.js';
import { createCutMagnet, createDiscLayers } from '../physics/magnetCut.js';

/**
 * Central application state store.
 * Cleanly separates:
 *   - config     : device setup & parameters
 *   - progress   : time-evolving state & history (compass needles, magnetization, kinematics, waveform)
 *   - playIntent : user's desired play/pause & speed (default PAUSED)
 *   - transient  : open popover / modal freeze state (never corrupts progress)
 */

export const MAX_MAGNETS = 6;
export const MIN_MAGNETS = 0;
export const MAX_HANDS = 4;
export const MIN_HANDS = 0;

let nextSeq = 100;
function makeId(prefix) {
  nextSeq += 1;
  return `${prefix}-${nextSeq}`;
}

export function createInitialState() {
  return {
    activeTab: '2-1',
    viewOpts: {
      showElectronFlow: false,
      showMotorForces: false,
      showRightHandAid: true,
      rightHandOpacity: 0.84,
    },
    playIntent: {
      playing: false, // Default PAUSED per requirement #3
      slow: false,
    },
    transient: {
      popoverTarget: null,
      frozenByPopover: false,
      infoOpen: false,
    },
    labs: {
      '2-1': {
        subMode: 'field', // 'field' | 'magnetize'
        config: {
          magnetSetup: 'single-bar', // 'single-bar' | 'unlike-bars' | 'like-bars' | 'u-magnet' | 'custom' | 'empty'
          showFieldLines: true,
          showFilings: true,
          showBgNeedles: false,
          showCompasses: true,
          // 0..6 freely addable, draggable, & 360-deg rotatable magnets
          magnets: [
            { id: 'mag-1', type: 'bar', x: 0, y: 0, angle: Math.PI, halfLength: 1.65, strength: 1, flipped: false },
          ],
          // 1..6 freely addable/removable compasses, each with smooth physical needle state
          compasses: [
            { id: 'comp-1', x: 0, y: 2.35, ...createNeedleState(0) },
            { id: 'comp-2', x: 3.1, y: 0, ...createNeedleState(Math.PI) },
          ],
          // Magnetization submode
          magnetY: 4.2,
          bottomPole: 'N',
          material: 'iron', // 'iron' | 'steel' | 'rubber'
          // Cut-magnet submode ('bar' | 'disc' | 'horseshoe'), simplified to Horizontal / Vertical cuts
          cutShape: 'bar',
          cutDir: 'vert', // 'vert' (縱切 │) | 'horiz' (橫切 ─)
          cutLineX: 0,
          cutLineY: 0,
          cutDiscView: 'top', // 'top' (俯視圓面) | 'side' (側面觀察厚度)
          cutDiscTopFace: 'N', // 'N' (看紅N面) | 'S' (翻面看藍S面)
          cutShowDomains: true,
        },
        progress: {
          magnetization: 0,
          remanence: 0,
          clipsHeld: 0,
          clipAnims: [
            { x: 376, y: 406, vx: 0, vy: 0, angleDeg: -16, vAng: 0, attached: false },
            { x: 440, y: 406, vx: 0, vy: 0, angleDeg: 6, vAng: 0, attached: false },
            { x: 504, y: 406, vx: 0, vy: 0, angleDeg: 20, vAng: 0, attached: false },
          ],
          clipSwayTime: 0,
          magnetVelocities: {},
          lastInteractionMode: 'idle',
          cutPieces: createCutMagnet('bar'),
          cutDiscLayers: createDiscLayers(),
          cutCount: 0,
        },
      },
      '2-2': {
        subMode: 'wire', // 'wire' | 'solenoid'
        config: {
          // 2-2a Straight wire
          wireView: 'tabletop', // 'tabletop' | 'cross-section'
          wireSwitchClosed: false,
          wireCells: 1,
          wirePolarity: 1, // +1: S->N on left vertical (or W->E on EW test wire) / ⊙ out in cross-section
          wireOrientation: 'NS', // 'NS' | 'EW'
          earthFieldEnabled: true,
          // Tabletop compasses (1..6), freely placeable on vertical OR horizontal segments, each with above/below & distance r
          selectedTableCompassId: 'wt-1',
          wireTableCompasses: [
            { id: 'wt-1', segment: 'left', placement: 'below', distance: 1.0, alongPos: 0, lateralOffset: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
          ],
          // Cross-section compasses (1..6), all draggable, start pointing North normally (never '?')
          wireCrossCompasses: [
            { id: 'wc-1', x: 2.4, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'wc-2', x: 0, y: 2.4, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'wc-3', x: -2.4, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'wc-4', x: 0, y: -2.4, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
          ],
          // Multi-instance draggable right-hand overlays (0..4 each, SVG coords)
          wireTableHands: [{ id: 'ht-1', x: 774, y: 312 }],
          wireCrossHands: [{ id: 'hc-1', x: 760, y: 268 }],
          solHands: [{ id: 'hs-1', x: 768, y: 268 }],
          // 2-2b Solenoid
          solenoidMode: 'single', // 'single' | 'dual'
          solSwitchClosed: false,
          solCells: 2,
          solPolarity: 1,
          solWinding: 'front-down', // 'front-down' | 'front-up'
          solTurns: 12,
          solLength: 4.4,
          coreX: 5.0,
          solEarthEnabled: true,
          // Solenoid compasses (1..6), start pointing North normally (never '?')
          solCompasses: [
            { id: 'sc-1', x: 3.7, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'sc-2', x: -3.7, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
          ],
          // Dual solenoid
          leftSwitchClosed: false,
          rightSwitchClosed: false,
          leftPolarity: 1,
          rightPolarity: 1,
          leftWinding: 'front-up',
          rightWinding: 'front-up',
          dualNeedleStates: {
            jia: createNeedleState(COMPASS_DYNAMICS.NORTH_RAD),
            yi: createNeedleState(COMPASS_DYNAMICS.NORTH_RAD),
            bing: createNeedleState(COMPASS_DYNAMICS.NORTH_RAD),
          },
        },
        progress: {
          flowPhase: 0,
        },
      },
      '2-3': {
        subMode: 'rail', // 'rail' | 'motor'
        config: {
          // 2-3A Rail Wire with Horseshoe Magnet
          railSwitchClosed: false,
          railCells: 2,
          railCurrentPolarity: -1, // -1: back->front (-y), +1: front->back (+y)
          railFieldMode: 'up', // 'up' (bottom N, top S -> B↑) | 'down' (top N, bottom S -> B↓) | 'parallel' (I ∥ B)
          railHands: [{ id: 'hr-1', x: 752, y: 294, rx: 0, ry: 0, rz: 0, scale: 1.5, autoAlign: true }],
          // 2-3B DC Motor
          motorSwitchClosed: false,
          motorCells: 2,
          motorPolarity: 1,
          motorMagnet: 'S-N',
        },
        progress: {
          rodX: 0,
          rodVx: 0,
          motorAngleRad: 0,
          motorOmega: 0,
          flowPhase: 0,
        },
      },
      '2-4': {
        subMode: 'induction', // 'induction' | 'generator'
        config: {
          indPoleDir: -1,
          indTurns: 20,
          indWinding: 'front-down',
          indCircuitClosed: true,
          indAutoMotion: 'manual',
          genRingType: 'ac',
          genMagnet: 'N-S',
          genTurns: 20,
          genOmega: 2.2,
        },
        progress: {
          magnetX: 3.2,
          magnetY: 0,
          magnetVx: 0,
          magnetVy: 0,
          coilX: -2.0,
          coilY: 0,
          coilVx: 0,
          coilVy: 0,
          autoPhase: 0,
          genThetaRad: 0,
          genManualOmega: 0,
          genWaveHistory: [],
          flowPhase: 0,
        },
      },
    },
  };
}

/**
 * Pick the candidate slot farthest from existing items so newly added objects never pile on top of each other.
 */
function pickBestSlot(existing, candidates, distFn) {
  if (!existing.length) return candidates[0];
  let best = candidates[0];
  let bestMinDist = -1;
  for (const cand of candidates) {
    let minDist = Infinity;
    for (const ex of existing) {
      const d = distFn(cand, ex);
      if (d < minDist) minDist = d;
    }
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      best = cand;
    }
  }
  return best;
}

export function createStore() {
  let state = createInitialState();
  const listeners = new Set();

  function notify() {
    for (const fn of listeners) fn(state);
  }

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    update(mutator) {
      mutator(state);
      notify();
    },
    isSimulationRunning() {
      return state.playIntent.playing && !state.transient.frozenByPopover;
    },
    setActiveTab(tab) {
      if (state.activeTab === tab) return;
      state.activeTab = tab;
      state.transient.popoverTarget = null;
      state.transient.frozenByPopover = false;
      state.playIntent.playing = false;
      notify();
    },
    setSubMode(tab, subMode) {
      const lab = state.labs[tab];
      if (!lab || lab.subMode === subMode) return;
      lab.subMode = subMode;
      state.transient.popoverTarget = null;
      state.transient.frozenByPopover = false;
      state.playIntent.playing = false;
      notify();
    },
    togglePlay() {
      state.playIntent.playing = !state.playIntent.playing;
      notify();
    },
    setPlaying(playing) {
      if (state.playIntent.playing === playing) return;
      state.playIntent.playing = playing;
      notify();
    },
    toggleSlow() {
      state.playIntent.slow = !state.playIntent.slow;
      notify();
    },
    setPopoverFrozen(frozen, target = null) {
      state.transient.frozenByPopover = frozen;
      state.transient.popoverTarget = frozen ? target : null;
      notify();
    },
    addMagnet(type = 'bar') {
      const cfg = state.labs['2-1'].config;
      if (cfg.magnets.length >= MAX_MAGNETS) return false;
      const slot = pickBestSlot(
        cfg.magnets,
        [
          { x: 0, y: 0 },
          { x: 3.4, y: 0 },
          { x: -3.4, y: 0 },
          { x: 0, y: 2.3 },
          { x: 0, y: -2.3 },
          { x: -3.4, y: 2.1 },
          { x: 3.4, y: -2.1 },
        ],
        (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
      );
      if (type === 'u') {
        cfg.magnets.push({
          id: makeId('mag'),
          type: 'u',
          x: slot.x,
          y: slot.y,
          angle: 0,
          halfLength: 1.65,
          armHalfSep: 1.05,
          strength: 1,
          flipped: false,
        });
      } else {
        cfg.magnets.push({
          id: makeId('mag'),
          type: 'bar',
          x: slot.x,
          y: slot.y,
          angle: 0,
          halfLength: 1.55,
          strength: 1,
          flipped: false,
        });
      }
      cfg.magnetSetup = 'custom';
      notify();
      return true;
    },
    removeMagnet(id) {
      const cfg = state.labs['2-1'].config;
      if (cfg.magnets.length <= MIN_MAGNETS) return false;
      const idx = cfg.magnets.findIndex((m) => m.id === id);
      if (idx === -1) return false;
      cfg.magnets.splice(idx, 1);
      delete state.labs['2-1'].progress.magnetVelocities[id];
      cfg.magnetSetup = cfg.magnets.length === 0 ? 'empty' : 'custom';
      notify();
      return true;
    },
    clearMagnets() {
      const cfg = state.labs['2-1'].config;
      cfg.magnets = [];
      cfg.magnetSetup = 'empty';
      state.labs['2-1'].progress.magnetVelocities = {};
      state.labs['2-1'].progress.lastInteractionMode = 'idle';
      notify();
    },
    addRightHand(scope) {
      let list = null;
      let prefix = 'h';
      let candidates = [];
      if (scope === '2-2-table') {
        list = state.labs['2-2'].config.wireTableHands;
        prefix = 'ht';
        candidates =
          state.labs['2-2'].config.wireOrientation === 'EW'
            ? [
                { x: 350, y: 225 },
                { x: 774, y: 312 },
                { x: 250, y: 225 },
                { x: 450, y: 225 },
              ]
            : [
                { x: 480, y: 92 },
                { x: 350, y: 225 },
                { x: 774, y: 312 },
                { x: 480, y: 356 },
              ];
      } else if (scope === '2-2-cross') {
        list = state.labs['2-2'].config.wireCrossHands;
        prefix = 'hc';
        candidates = [
          { x: 760, y: 268 },
          { x: 420, y: 225 },
          { x: 112, y: 335 },
          { x: 760, y: 370 },
        ];
      } else if (scope === '2-2-solenoid') {
        list = state.labs['2-2'].config.solHands;
        prefix = 'hs';
        candidates =
          state.labs['2-2'].config.solenoidMode === 'dual'
            ? [
                { x: 260, y: 195 },
                { x: 620, y: 195 },
                { x: 768, y: 290 },
                { x: 440, y: 310 },
              ]
            : [
                { x: 345, y: 202 },
                { x: 768, y: 268 },
                { x: 165, y: 202 },
                { x: 560, y: 268 },
              ];
      } else if (scope === '2-3-rail') {
        list = state.labs['2-3'].config.railHands;
        prefix = 'hr';
        candidates = [
          { x: 776, y: 300 },
          { x: 430, y: 208 },
          { x: 640, y: 300 },
          { x: 280, y: 208 },
        ];
      }
      if (!list || list.length >= MAX_HANDS) return false;
      const openSlot = candidates.find((cand) =>
        list.every((ex) => Math.hypot(cand.x - ex.x, cand.y - ex.y) > 85)
      );
      const slot = openSlot || pickBestSlot(list, candidates, (a, b) => Math.hypot(a.x - b.x, a.y - b.y));
      const nextHand =
        scope === '2-3-rail'
          ? { id: makeId(prefix), x: slot.x, y: slot.y, rx: 0, ry: 0, rz: 0, scale: 1.5, autoAlign: true }
          : { id: makeId(prefix), x: slot.x, y: slot.y };
      list.push(nextHand);
      state.viewOpts.showRightHandAid = true;
      notify();
      return true;
    },
    removeRightHand(scope, id) {
      let list = null;
      if (scope === '2-2-table') list = state.labs['2-2'].config.wireTableHands;
      else if (scope === '2-2-cross') list = state.labs['2-2'].config.wireCrossHands;
      else if (scope === '2-2-solenoid') list = state.labs['2-2'].config.solHands;
      else if (scope === '2-3-rail') list = state.labs['2-3'].config.railHands;

      if (!list || list.length <= MIN_HANDS) return false;
      const idx = list.findIndex((h) => h.id === id);
      if (idx === -1) return false;
      list.splice(idx, 1);
      notify();
      return true;
    },
    addCompass(scope) {
      if (scope === '2-1') {
        const list = state.labs['2-1'].config.compasses;
        if (list.length >= COMPASS_DYNAMICS.MAX_COMPASSES) return false;
        const slot = pickBestSlot(
          list,
          [
            { x: 0, y: 2.35 },
            { x: 3.1, y: 0 },
            { x: 0, y: -2.35 },
            { x: -3.1, y: 0 },
            { x: 2.4, y: 2.1 },
            { x: -2.4, y: -2.1 },
          ],
          (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
        );
        list.push({ id: makeId('comp'), x: slot.x, y: slot.y, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) });
        notify();
        return true;
      }
      if (scope === '2-2-table') {
        const cfg = state.labs['2-2'].config;
        const list = cfg.wireTableCompasses;
        if (list.length >= COMPASS_DYNAMICS.MAX_COMPASSES) return false;
        const isEW = cfg.wireOrientation === 'EW';
        const slots = isEW
          ? [
              { segment: 'ew', alongPos: 0, placement: 'below', distance: 1.0 },
              { segment: 'ew', alongPos: 1.0, placement: 'above', distance: 1.0 },
              { segment: 'ew', alongPos: -1.0, placement: 'above', distance: 1.0 },
              { segment: 'ew', alongPos: 1.7, placement: 'below', distance: 1.6 },
              { segment: 'ew', alongPos: -1.7, placement: 'below', distance: 1.6 },
              { segment: 'ew', alongPos: 0.45, placement: 'above', distance: 1.8 },
            ]
          : [
              { segment: 'left', alongPos: 0, placement: 'below', distance: 1.0 },
              { segment: 'left', alongPos: 1.0, placement: 'above', distance: 1.0 },
              { segment: 'top', alongPos: 0, placement: 'above', distance: 1.0 },
              { segment: 'left', alongPos: -1.0, placement: 'below', distance: 1.8 },
              { segment: 'top', alongPos: 0.85, placement: 'below', distance: 1.0 },
              { segment: 'bottom', alongPos: -0.9, placement: 'above', distance: 1.0 },
            ];
        const slot = pickBestSlot(
          list,
          slots,
          (a, b) => (a.segment === b.segment ? Math.abs(a.alongPos - b.alongPos) : 3.2) + (a.placement === b.placement ? 0 : 0.25)
        );
        const item = {
          id: makeId('wt'),
          segment: slot.segment,
          placement: slot.placement,
          distance: slot.distance,
          alongPos: slot.alongPos,
          lateralOffset: 0,
          ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD),
        };
        list.push(item);
        cfg.selectedTableCompassId = item.id;
        notify();
        return true;
      }
      if (scope === '2-2-cross') {
        const list = state.labs['2-2'].config.wireCrossCompasses;
        if (list.length >= COMPASS_DYNAMICS.MAX_COMPASSES) return false;
        const slot = pickBestSlot(
          list,
          [
            { x: 2.4, y: 0 },
            { x: 0, y: 2.4 },
            { x: -2.4, y: 0 },
            { x: 0, y: -2.4 },
            { x: 3.3, y: 2.2 },
            { x: -3.3, y: -2.2 },
          ],
          (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
        );
        list.push({ id: makeId('wc'), x: slot.x, y: slot.y, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) });
        notify();
        return true;
      }
      if (scope === '2-2-solenoid') {
        const list = state.labs['2-2'].config.solCompasses;
        if (list.length >= COMPASS_DYNAMICS.MAX_COMPASSES) return false;
        const slot = pickBestSlot(
          list,
          [
            { x: 3.7, y: 0 },
            { x: -3.7, y: 0 },
            { x: 0, y: 2.35 },
            { x: 0, y: -2.35 },
            { x: 2.6, y: 1.95 },
            { x: -2.6, y: 1.95 },
          ],
          (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
        );
        list.push({ id: makeId('sc'), x: slot.x, y: slot.y, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) });
        notify();
        return true;
      }
      return false;
    },
    removeCompass(scope, id) {
      let list = null;
      if (scope === '2-1') list = state.labs['2-1'].config.compasses;
      else if (scope === '2-2-table') list = state.labs['2-2'].config.wireTableCompasses;
      else if (scope === '2-2-cross') list = state.labs['2-2'].config.wireCrossCompasses;
      else if (scope === '2-2-solenoid') list = state.labs['2-2'].config.solCompasses;

      if (!list || list.length <= COMPASS_DYNAMICS.MIN_COMPASSES) return false;
      const idx = list.findIndex((c) => c.id === id);
      if (idx === -1) return false;
      list.splice(idx, 1);
      if (scope === '2-2-table' && state.labs['2-2'].config.selectedTableCompassId === id) {
        state.labs['2-2'].config.selectedTableCompassId = list[0].id;
      }
      notify();
      return true;
    },
    resetCurrentLab() {
      const fresh = createInitialState();
      const tab = state.activeTab;
      const keepSubMode = state.labs[tab].subMode;
      state.labs[tab] = fresh.labs[tab];
      state.labs[tab].subMode = keepSubMode;
      state.playIntent.playing = false;
      state.transient.popoverTarget = null;
      state.transient.frozenByPopover = false;
      notify();
    },
  };
}
