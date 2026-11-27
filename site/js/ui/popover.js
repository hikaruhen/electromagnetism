/**
 * Contextual HTML Popover Menu for direct object editing.
 *
 * Guarantees (DEVELOPMENT_PLAYBOOK.md §3 & §4):
 * - Freezes simulation while open; restores original play intent when closed
 * - Every option button >= 44 CSS px tall
 * - Clamped inside viewport; repositions or closes cleanly on resize
 * - Esc closes popover without leaking to canvas background; restores focus to anchor
 */

export class PopoverManager {
  constructor(popoverEl, store) {
    this.el = popoverEl;
    this.store = store;
    this.anchorEl = null;
    this.isOpen = false;
    this.currentSpec = null;

    this._onDocPointerDown = (e) => {
      if (!this.isOpen) return;
      if (this.el.contains(e.target)) return;
      if (this.anchorEl && this.anchorEl.contains(e.target)) return;
      this.close();
    };

    this._onKeyDown = (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };

    this._onResize = () => {
      if (this.isOpen) this.position();
    };

    document.addEventListener('pointerdown', this._onDocPointerDown, true);
    window.addEventListener('keydown', this._onKeyDown, true);
    window.addEventListener('resize', this._onResize);
  }

  /**
   * Open contextual popover near anchorEl.
   * spec: {
   *   id: string,
   *   title: string,
   *   groups: [{
   *     label: string,
   *     options: [{ text, active?, danger?, onClick: () => void, closeAfter?: boolean }]
   *   }]
   * }
   */
  open(anchorEl, spec) {
    this.anchorEl = anchorEl;
    this.currentSpec = spec;
    this.isOpen = true;
    this.store.setPopoverFrozen(true, spec.id);
    this._render();
    this.el.classList.remove('hidden');
    this.position();

    const firstBtn = this.el.querySelector('.pop-btn, .popover-close');
    if (firstBtn) firstBtn.focus({ preventScroll: true });
  }

  refresh(spec) {
    if (!this.isOpen) return;
    this.currentSpec = spec;
    this._render();
    this.position();
  }

  close() {
    if (!this.isOpen) return;
    const prevAnchor = this.anchorEl;
    this.isOpen = false;
    this.currentSpec = null;
    this.anchorEl = null;
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
    this.store.setPopoverFrozen(false, null);
    if (prevAnchor && document.body.contains(prevAnchor)) {
      prevAnchor.focus({ preventScroll: true });
    }
  }

  _render() {
    const spec = this.currentSpec;
    if (!spec) return;
    this.el.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'popover-head';

    const title = document.createElement('div');
    title.className = 'popover-title';
    title.textContent = spec.title;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'popover-close';
    closeBtn.setAttribute('aria-label', '關閉選單');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());

    head.appendChild(title);
    head.appendChild(closeBtn);
    this.el.appendChild(head);

    for (const grp of spec.groups) {
      const gEl = document.createElement('div');
      gEl.className = 'popover-group';

      if (grp.label) {
        const lbl = document.createElement('div');
        lbl.className = 'popover-label';
        lbl.textContent = grp.label;
        gEl.appendChild(lbl);
      }

      const row = document.createElement('div');
      row.className = 'popover-row';

      for (const opt of grp.options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `pop-btn${opt.active ? ' active' : ''}${opt.danger ? ' danger' : ''}`;
        btn.textContent = opt.text;
        btn.addEventListener('click', () => {
          opt.onClick();
          if (opt.closeAfter) {
            this.close();
          } else if (spec.rebuild) {
            this.refresh(spec.rebuild());
          }
        });
        row.appendChild(btn);
      }

      gEl.appendChild(row);
      this.el.appendChild(gEl);
    }
  }

  position() {
    if (!this.anchorEl) return;
    const aRect = this.anchorEl.getBoundingClientRect();
    const pRect = this.el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;

    let left = aRect.right + 10;
    let top = aRect.top + (aRect.height - pRect.height) / 2;

    if (left + pRect.width > vw - pad) {
      left = aRect.left - pRect.width - 10;
    }

    // On narrow screens where neither side fits cleanly, place below or above the anchor
    if (left < pad) {
      left = Math.max(pad, Math.min(vw - pRect.width - pad, aRect.left + (aRect.width - pRect.width) / 2));
      if (aRect.bottom + 10 + pRect.height <= vh - pad) {
        top = aRect.bottom + 10;
      } else if (aRect.top - 10 - pRect.height >= pad) {
        top = aRect.top - 10 - pRect.height;
      }
    }

    if (top + pRect.height > vh - pad) top = vh - pRect.height - pad;
    if (top < pad) top = pad;

    this.el.style.left = `${left.toFixed(1)}px`;
    this.el.style.top = `${top.toFixed(1)}px`;
  }
}
