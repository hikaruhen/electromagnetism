import { COMPASS_DYNAMICS, createNeedleState } from '../physics/compassDynamics.js';

/**
 * Central application state store.
 * Cleanly separates:
 *   - config     : device setup & parameters
 *   - progress   : time-evolving state & history (compass needles, magnetization, kinematics, waveform)
 *   - playIntent : user's desired play/pause & speed (default PAUSED)
 *   - transient  : open popover / modal freeze state (never corrupts progress)
 */

let nextCompassSeq = 100;
function makeCompassId(prefix) {
  nextCompassSeq += 1;
  return `${prefix}-${nextCompassSeq}`;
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
          magnetSetup: 'single-bar', // 'single-bar' | 'unlike-bars' | 'like-bars' | 'u-magnet'
          showFieldLines: true,
          showFilings: true,
          magnets: [
            { id: 'mag-1', type: 'bar', x: 0, y: 0, angle: Math.PI, halfLength: 1.65, strength: 1, flipped: false },
          ],
          // 1..6 freely addable/removable compasses, each with smooth physical needle state
          compasses: [
            { id: 'comp-1', x: 0, y: 2.35, ...createNeedleState(0) },
            { id: 'comp-2', x: 3.1, y: 0, ...createNeedleState(Math.PI) },
          ],
          // Activity 2-1 Magnetization
          magnetY: 4.2,
          bottomPole: 'N',
          material: 'iron', // 'iron' | 'steel' | 'rubber'
        },
        progress: {
          magnetization: 0,
          remanence: 0,
          clipsHeld: 0,
        },
      },
      '2-2': {
        subMode: 'wire', // 'wire' | 'solenoid'
        config: {
          // 2-2a Straight wire
          wireView: 'tabletop', // 'tabletop' | 'cross-section'
          wireSwitchClosed: false,
          wireCells: 1,
          wirePolarity: 1, // +1: S->N (tabletop) or ⊙ out (cross-section)
          wireOrientation: 'NS', // 'NS' | 'EW'
          earthFieldEnabled: true,
          // Tabletop compasses (1..6), each independently configurable above/below wire & distance r
          selectedTableCompassId: 'wt-1',
          wireTableCompasses: [
            { id: 'wt-1', placement: 'below', distance: 1.0, alongPos: 0, lateralOffset: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
          ],
          // Cross-section compasses (1..6), all draggable, start pointing North normally (never '?')
          wireCrossCompasses: [
            { id: 'wc-1', x: 2.4, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'wc-2', x: 0, y: 2.4, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'wc-3', x: -2.4, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'wc-4', x: 0, y: -2.4, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
          ],
          // Draggable right-hand overlay positions (SVG coords)
          wireTableHandPos: { x: 774, y: 312 },
          wireCrossHandPos: { x: 760, y: 268 },
          solHandPos: { x: 768, y: 268 },
          // 2-2b Solenoid
          solenoidMode: 'single', // 'single' | 'dual'
          solSwitchClosed: false,
          solCells: 2,
          solPolarity: 1,
          solWinding: 'front-down', // 'front-down' | 'front-up'
          solTurns: 12,
          solLength: 4.4,
          coreX: 5.0,
          solEarthEnabled: false,
          // Solenoid compasses (1..6), start pointing North normally (never '?')
          solCompasses: [
            { id: 'sc-1', x: 3.7, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
            { id: 'sc-2', x: -3.7, y: 0, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) },
          ],
          // Dual solenoid (Example 2-4)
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
          // 2-3A Rail Wire
          railSwitchClosed: false,
          railCells: 2,
          railCurrentPolarity: -1,
          railFieldMode: 'up', // 'up' | 'down' | 'parallel'
          railHandPos: { x: 776, y: 286 },
          // 2-3B DC Motor
          motorSwitchClosed: false,
          motorCells: 2,
          motorPolarity: 1, // +1: right brush +, matches p.57
          motorMagnet: 'S-N', // 'S-N' (S left, N right, matches p.57) | 'N-S'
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
          // 2-4A Magnet + Coil
          indPoleDir: -1, // -1: N left, S right (matches Fig 2-25)
          indTurns: 20, // 10 | 20 | 40
          indWinding: 'front-down',
          indCircuitClosed: true,
          indAutoMotion: 'manual', // 'manual' | 'slow' | 'fast' | 'co-move'
          // 2-4B Generator
          genRingType: 'ac', // 'ac' | 'dc'
          genMagnet: 'N-S', // 'N-S' | 'S-N'
          genTurns: 20, // 10 | 20 | 40
          genOmega: 2.2, // rad/s (0, ±1.2, ±2.2, ±3.8)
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
          genWaveHistory: [],
          flowPhase: 0,
        },
      },
    },
  };
}

/**
 * Pick the candidate slot farthest from existing compasses so newly added compasses never pile on top of each other.
 */
function pickBestSlot(existing, candidates, distFn) {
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
        list.push({ id: makeCompassId('comp'), x: slot.x, y: slot.y, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) });
        notify();
        return true;
      }
      if (scope === '2-2-table') {
        const cfg = state.labs['2-2'].config;
        const list = cfg.wireTableCompasses;
        if (list.length >= COMPASS_DYNAMICS.MAX_COMPASSES) return false;
        const slot = pickBestSlot(
          list,
          [
            { alongPos: 0, placement: 'below', distance: 1.0 },
            { alongPos: 0.95, placement: 'above', distance: 1.0 },
            { alongPos: -0.95, placement: 'below', distance: 2.0 },
            { alongPos: 1.85, placement: 'above', distance: 2.0 },
            { alongPos: -1.85, placement: 'above', distance: 1.0 },
            { alongPos: 0.45, placement: 'below', distance: 1.5 },
          ],
          (a, b) => Math.abs(a.alongPos - b.alongPos) + (a.placement === b.placement ? 0 : 0.3)
        );
        const item = {
          id: makeCompassId('wt'),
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
        list.push({ id: makeCompassId('wc'), x: slot.x, y: slot.y, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) });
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
        list.push({ id: makeCompassId('sc'), x: slot.x, y: slot.y, ...createNeedleState(COMPASS_DYNAMICS.NORTH_RAD) });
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
