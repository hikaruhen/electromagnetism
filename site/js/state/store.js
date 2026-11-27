/**
 * Central application state store.
 * Cleanly separates:
 *   - config     : device setup & parameters
 *   - progress   : time-evolving state & history (magnetization, kinematics, waveform)
 *   - playIntent : user's desired play/pause & speed (default PAUSED)
 *   - transient  : open popover / modal freeze state (never corrupts progress)
 */

export function createInitialState() {
  return {
    activeTab: '2-1',
    viewOpts: {
      showElectronFlow: false,
      showMotorForces: false,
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
          compasses: [
            { id: 'comp-1', x: 0, y: 2.35 },
            { id: 'comp-2', x: 3.1, y: 0 },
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
          wireCompass: { placement: 'below', distance: 1.0, lateralOffset: 0, x: 2.3, y: 0 },
          // 2-2b Solenoid
          solenoidMode: 'single', // 'single' | 'dual'
          solSwitchClosed: false,
          solCells: 2,
          solPolarity: 1,
          solWinding: 'front-down', // 'front-down' | 'front-up'
          solTurns: 12,
          solLength: 4.4,
          coreX: 5.0,
          solCompass: { x: 3.7, y: 0 },
          solEarthEnabled: false,
          // Dual solenoid (Example 2-4)
          leftSwitchClosed: false,
          rightSwitchClosed: false,
          leftPolarity: 1,
          rightPolarity: 1,
          leftWinding: 'front-up',
          rightWinding: 'front-up',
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
          railCurrentPolarity: -1, // -1: back->front (-y), matches Fig 2-21
          railFieldMode: 'up', // 'up' | 'down' | 'parallel'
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
      // Switching lab defaults to paused so students inspect the new apparatus first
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
