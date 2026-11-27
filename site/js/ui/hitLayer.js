/**
 * Synchronized HTML Hit-Target Overlay for SVG Interactive Apparatus.
 *
 * Addresses documented Chrome/mobile SVG touch-action issues (DEVELOPMENT_PLAYBOOK.md §4):
 * - Stable DOM <button> nodes keyed by id (never recreated per frame -> pointer capture persists)
 * - Enforces minimum 44x44 CSS px (target 48px) touch area
 * - Uses 10 CSS px drag threshold so slight finger jitter triggers tap, not accidental drag
 * - Multi-touch cancellation: second active pointer cancels uncommitted drag cleanly for pinch-zoom
 * - Suppresses synthetic click duplication; supports keyboard Tab / Enter / Space / Arrow nudging
 */

const DRAG_THRESHOLD_PX = 10;
const MIN_HIT_PX = 44;

export class HitLayer {
  constructor(stageEl, svgEl, layerEl) {
    this.stageEl = stageEl;
    this.svgEl = svgEl;
    this.layerEl = layerEl;
    this.items = new Map(); // id -> { el, spec }
    this.activePointers = new Set();
    this.dragState = null;

    this._onWindowResize = () => this.syncPositions();
    this._onKeyDownGlobal = (e) => {
      if (e.key === 'Escape' && this.dragState) {
        this._cancelDrag();
      }
    };

    window.addEventListener('resize', this._onWindowResize);
    window.addEventListener('scroll', this._onWindowResize, { passive: true });
    window.addEventListener('keydown', this._onKeyDownGlobal);

    // Track multi-touch pointers anywhere on the stage so 2nd finger cancels drag cleanly
    this.stageEl.addEventListener('pointerdown', (e) => {
      this.activePointers.add(e.pointerId);
      if (this.activePointers.size >= 2 && this.dragState) {
        this._cancelDrag();
      }
    }, true);

    const releaseGlobalPointer = (e) => {
      this.activePointers.delete(e.pointerId);
    };
    window.addEventListener('pointerup', releaseGlobalPointer, true);
    window.addEventListener('pointercancel', releaseGlobalPointer, true);
  }

  /**
   * Convert an SVG coordinate rect { x, y, width, height } into CSS pixels relative to stageEl.
   */
  svgRectToStageCss(rect) {
    const ctm = this.svgEl.getScreenCTM();
    if (!ctm) return null;
    const stageRect = this.stageEl.getBoundingClientRect();

    const p1 = this.svgEl.createSVGPoint();
    p1.x = rect.x;
    p1.y = rect.y;
    const s1 = p1.matrixTransform(ctm);

    const p2 = this.svgEl.createSVGPoint();
    p2.x = rect.x + rect.width;
    p2.y = rect.y + rect.height;
    const s2 = p2.matrixTransform(ctm);

    const rawLeft = Math.min(s1.x, s2.x) - stageRect.left;
    const rawTop = Math.min(s1.y, s2.y) - stageRect.top;
    const rawW = Math.abs(s2.x - s1.x);
    const rawH = Math.abs(s2.y - s1.y);

    const w = Math.max(MIN_HIT_PX, rawW);
    const h = Math.max(MIN_HIT_PX, rawH);
    const cx = rawLeft + rawW / 2;
    const cy = rawTop + rawH / 2;

    const left = Math.max(0, Math.min(stageRect.width - w, cx - w / 2));
    const top = Math.max(0, Math.min(stageRect.height - h, cy - h / 2));
    return { left, top, width: w, height: h };
  }

  clientToSvg(clientX, clientY) {
    const ctm = this.svgEl.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = this.svgEl.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const res = pt.matrixTransform(ctm.inverse());
    return { x: res.x, y: res.y };
  }

  /**
   * Declaratively update active hit targets for the current frame.
   * Each spec:
   *   {
   *     id: string,
   *     label: string,
   *     svgRect: { x, y, width, height },
   *     zIndex?: number,
   *     draggable?: boolean,
   *     onTap?: (el, spec) => void,
   *     onDragStart?: (svgPt) => snapshot,
   *     onDragMove?: (svgPt, startSvgPt, snapshot) => void,
   *     onDragEnd?: (svgPt, snapshot) => void,
   *     onDragCancel?: (snapshot) => void,
   *     onKeyNudge?: (dx, dy) => void,
   *   }
   */
  setTargets(specs) {
    const nextIds = new Set(specs.map((s) => s.id));

    // Remove stale hit nodes (skip if currently being dragged)
    for (const [id, entry] of this.items.entries()) {
      if (!nextIds.has(id)) {
        if (this.dragState && this.dragState.id === id) {
          this._cancelDrag();
        }
        entry.el.remove();
        this.items.delete(id);
      }
    }

    // Create or update stable nodes
    for (const spec of specs) {
      let entry = this.items.get(spec.id);
      if (!entry) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'hit-target';
        el.dataset.hitId = spec.id;
        this._bindEvents(el, spec.id);
        this.layerEl.appendChild(el);
        entry = { el, spec };
        this.items.set(spec.id, entry);
      } else {
        entry.spec = spec;
      }

      entry.el.setAttribute('aria-label', spec.label);
      entry.el.title = spec.label;
      entry.el.classList.toggle('draggable', Boolean(spec.draggable));
      entry.el.style.zIndex = String(spec.zIndex ?? 1);
    }

    this.syncPositions();
  }

  syncPositions() {
    for (const entry of this.items.values()) {
      const css = this.svgRectToStageCss(entry.spec.svgRect);
      if (!css) continue;
      entry.el.style.left = `${css.left.toFixed(1)}px`;
      entry.el.style.top = `${css.top.toFixed(1)}px`;
      entry.el.style.width = `${css.width.toFixed(1)}px`;
      entry.el.style.height = `${css.height.toFixed(1)}px`;
    }
  }

  _bindEvents(el, id) {
    el.addEventListener('pointerdown', (e) => {
      // Only primary button for mouse
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.activePointers.size >= 2) return;

      const entry = this.items.get(id);
      if (!entry) return;

      e.stopPropagation();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events in tests may not support capture
      }

      const startSvg = this.clientToSvg(e.clientX, e.clientY);
      this.dragState = {
        id,
        el,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startSvg,
        isDragging: false,
        snapshot: null,
      };
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.dragState || this.dragState.id !== id || this.dragState.pointerId !== e.pointerId) return;
      const entry = this.items.get(id);
      if (!entry || !entry.spec.draggable) return;

      const dist = Math.hypot(e.clientX - this.dragState.startClientX, e.clientY - this.dragState.startClientY);
      if (!this.dragState.isDragging) {
        if (dist < DRAG_THRESHOLD_PX) return;
        this.dragState.isDragging = true;
        this.dragState.snapshot = entry.spec.onDragStart ? entry.spec.onDragStart(this.dragState.startSvg) : null;
        el.classList.add('dragging');
      }

      const curSvg = this.clientToSvg(e.clientX, e.clientY);
      if (entry.spec.onDragMove) {
        entry.spec.onDragMove(curSvg, this.dragState.startSvg, this.dragState.snapshot);
      }
    });

    el.addEventListener('pointerup', (e) => {
      if (!this.dragState || this.dragState.id !== id || this.dragState.pointerId !== e.pointerId) return;
      const ds = this.dragState;
      this.dragState = null;
      el.classList.remove('dragging');
      try {
        if (el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      const entry = this.items.get(id);
      if (!entry) return;

      if (ds.isDragging) {
        const endSvg = this.clientToSvg(e.clientX, e.clientY);
        if (entry.spec.onDragEnd) entry.spec.onDragEnd(endSvg, ds.snapshot);
      } else {
        if (entry.spec.onTap) entry.spec.onTap(el, entry.spec);
      }
    });

    const handleAbort = (e) => {
      if (!this.dragState || this.dragState.id !== id || this.dragState.pointerId !== e.pointerId) return;
      this._cancelDrag();
    };
    el.addEventListener('pointercancel', handleAbort);
    el.addEventListener('lostpointercapture', handleAbort);

    // Suppress native ghost click after touch pointerup so newly-opened popovers never receive a stray click
    el.addEventListener('touchend', (e) => {
      if (e.touches.length === 0 && e.changedTouches.length === 1) {
        e.preventDefault();
      }
    }, { passive: false });

    // Suppress native click so pointerup never double-fires on touch/mouse
    el.addEventListener('click', (e) => {
      // Allow programmatic el.click() (e.detail === 0 & not triggered by pointer) ONLY if keyboard did not handle it
      if (e.detail > 0) {
        e.preventDefault();
        e.stopPropagation();
      }
    });

    // Keyboard accessibility: Enter/Space to tap, Arrow keys to nudge draggable targets
    el.addEventListener('keydown', (e) => {
      const entry = this.items.get(id);
      if (!entry) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (entry.spec.onTap) entry.spec.onTap(el, entry.spec);
        return;
      }
      if (entry.spec.onKeyNudge) {
        const step = e.shiftKey ? 0.6 : 0.25;
        if (e.key === 'ArrowLeft') { e.preventDefault(); entry.spec.onKeyNudge(-step, 0); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); entry.spec.onKeyNudge(step, 0); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); entry.spec.onKeyNudge(0, step); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); entry.spec.onKeyNudge(0, -step); }
      }
    });
  }

  _cancelDrag() {
    if (!this.dragState) return;
    const ds = this.dragState;
    this.dragState = null;
    ds.el.classList.remove('dragging');
    try {
      if (ds.el.hasPointerCapture && ds.el.hasPointerCapture(ds.pointerId)) {
        ds.el.releasePointerCapture(ds.pointerId);
      }
    } catch {
      // Ignore
    }
    const entry = this.items.get(ds.id);
    if (ds.isDragging && entry && entry.spec.onDragCancel) {
      entry.spec.onDragCancel(ds.snapshot);
    }
  }
}
