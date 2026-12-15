/**
 * GM3 Ripple & Concurrent Press Controller
 * Reconstructs the Wiz LBaJxb (.UTNHae) + InfoDf / GlFEvb pointer & keyboard pipeline
 * analyzed from Google 계정.html.
 */

(() => {
  'use strict';

  const PRESS_GROW_MS = 450;
  const MINIMUM_PRESS_MS = 225;
  const INITIAL_ORIGIN_SCALE = 0.2;
  const PADDING = 10;
  const SOFT_EDGE_MINIMUM_SIZE = 75;
  const SOFT_EDGE_CONTAINER_RATIO = 0.35;
  const EASING_STANDARD = 'cubic-bezier(0.2, 0, 0, 1)';

  function getSpeedMultiplier() {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue('--demo-speed')
      .trim();
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 1;
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * Attaches GM3 2-layer Ripple + Pointer/Keyboard state controller to a host element.
   * Mirrors:
   *   - Host: InfoDf / GlFEvb (pointerdown/up/enter/leave/cancel/contextmenu + keydown/up/blur)
   *   - Surface: LBaJxb (.UTNHae -> .gm3-ripple)
   */
  class GM3RippleController {
  constructor(hostEl, rippleEl, { label = '', onEvent = null } = {}) {
    this.host = hostEl;
    this.ripple = rippleEl;
    this.label = label;
    this.onEvent = onEvent;

    this.hovered = false;
    this.pressed = false;
    this.growAnimation = null;
    this.activePointers = new Set();
    this.pressStartTime = 0;
    this.releaseTimer = null;

    this._bindEvents();
  }

  _emit(type, detail) {
    if (typeof this.onEvent === 'function') {
      this.onEvent({ type, label: this.label, detail, host: this.host, ripple: this.ripple });
    }
  }

  /**
   * Lazy activation: adds [data-gm3-ripple-activated] only on first interaction.
   * Combined with CSS @starting-style { opacity: 0 !important }, pseudo-elements
   * animate smoothly even on the very first frame they are generated.
   */
  _ensureActivated() {
    if (!this.ripple.hasAttribute('data-gm3-ripple-activated')) {
      this.ripple.setAttribute('data-gm3-ripple-activated', '');
      this._emit('lazy', 'data-gm3-ripple-activated="" 부여 (::before/::after 최초 생성)');
    }
  }

  _determineRippleSize() {
    const { height, width } = this.ripple.getBoundingClientRect();
    const maxDim = Math.max(height, width);
    const softEdgeSize = Math.max(
      SOFT_EDGE_CONTAINER_RATIO * maxDim,
      SOFT_EDGE_MINIMUM_SIZE
    );
    const initialSize = Math.floor(maxDim * INITIAL_ORIGIN_SCALE);
    const hypotenuse = Math.sqrt(width ** 2 + height ** 2);
    const maxRadius = hypotenuse + PADDING;

    return {
      width,
      height,
      initialSize,
      rippleScale: (maxRadius + softEdgeSize) / initialSize,
      rippleSize: `${initialSize}px`,
    };
  }

  _getTranslationCoordinates(event, { width, height, initialSize }) {
    const endPoint = {
      x: (width - initialSize) / 2,
      y: (height - initialSize) / 2,
    };

    let startPoint;
    if (event && typeof event.clientX === 'number') {
      const rect = this.ripple.getBoundingClientRect();
      startPoint = {
        x: event.clientX - rect.left - initialSize / 2,
        y: event.clientY - rect.top - initialSize / 2,
      };
    } else {
      // Keyboard press or synthetic press -> center origin
      startPoint = { ...endPoint };
    }

    return { startPoint, endPoint };
  }

  _startPressAnimation(event) {
    this._ensureActivated();
    clearTimeout(this.releaseTimer);

    this.pressed = true;
    this.pressStartTime = performance.now();
    // Note: .is-hovered (::before) is intentionally preserved while .is-pressed (::after) is added!
    this.ripple.classList.add('is-pressed');

    if (prefersReducedMotion()) {
      this._emit('press', 'pressed (reduced-motion: 리플 확장 생략, opacity만 전환)');
      return;
    }

    const metrics = this._determineRippleSize();
    const { startPoint, endPoint } = this._getTranslationCoordinates(event, metrics);
    const speed = getSpeedMultiplier();

    const translateStart = `${startPoint.x}px, ${startPoint.y}px`;
    const translateEnd = `${endPoint.x}px, ${endPoint.y}px`;

    this.growAnimation?.cancel();

    try {
      this.growAnimation = this.ripple.animate(
        {
          top: [0, 0],
          left: [0, 0],
          height: [metrics.rippleSize, metrics.rippleSize],
          width: [metrics.rippleSize, metrics.rippleSize],
          transform: [
            `translate(${translateStart}) scale(1)`,
            `translate(${translateEnd}) scale(${metrics.rippleScale})`,
          ],
        },
        {
          pseudoElement: '::after',
          duration: PRESS_GROW_MS * speed,
          easing: EASING_STANDARD,
          fill: 'forwards',
        }
      );
    } catch {
      // Fallback for older browsers without pseudoElement WAAPI support
    }

    const originText = event?.clientX != null
      ? `(${Math.round(startPoint.x + metrics.initialSize / 2)}, ${Math.round(startPoint.y + metrics.initialSize / 2)})`
      : 'center(keyboard)';
    this._emit('press', `.is-pressed 추가 + WAAPI ::after 확장 @ ${originText} [hover=${this.hovered}]`);
  }

  _endPressAnimation(reason = 'pointerup') {
    if (!this.pressed) return;

    const speed = getSpeedMultiplier();
    const elapsed = performance.now() - this.pressStartTime;
    const minDuration = MINIMUM_PRESS_MS * speed;
    const remaining = Math.max(0, minDuration - elapsed);

    const finalize = () => {
      if (this.activePointers.size > 0) return;
      this.pressed = false;
      this.ripple.classList.remove('is-pressed');
      this.host.classList.remove('is-kb-pressed');
      this._emit('press', `.is-pressed 해제 (${reason}) → 250ms 페이드아웃 [hover=${this.hovered}]`);
    };

    clearTimeout(this.releaseTimer);
    if (remaining > 0 && reason !== 'pointercancel' && reason !== 'contextmenu') {
      this.releaseTimer = setTimeout(finalize, remaining);
    } else {
      finalize();
    }
  }

  _bindEvents() {
    // 1. Pointer Enter (EX0mI) -> Hover Layer (::before)
    this.host.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      this._ensureActivated();
      this.hovered = true;
      this.ripple.classList.add('is-hovered');
      this._emit('hover', 'pointerenter → .is-hovered (::before 75ms)');
    });

    // 2. Pointer Leave (vpvbp) -> End Hover + Guard Release
    this.host.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') return;
      this.hovered = false;
      this.ripple.classList.remove('is-hovered');
      this._emit('hover', 'pointerleave → .is-hovered 해제');
      if (this.pressed) {
        this._endPressAnimation('pointerleave');
      }
    });

    // 3. Pointer Down (FEiYhc) -> Press Ripple Layer (::after) + Multi-touch Set tracking
    this.host.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.activePointers.add(e.pointerId);
      this._startPressAnimation(e);
    });

    // 4. Pointer Up (mF5Elf) — tracked on window so fingers drifting off still release cleanly
    window.addEventListener('pointerup', (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size === 0) {
        this._endPressAnimation(`pointerup(#${e.pointerId})`);
      }
    });

    // 5. Pointer Cancel (xyn4sd) — e.g., touch scroll takeover / OS gesture
    window.addEventListener('pointercancel', (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size === 0) {
        this._endPressAnimation(`pointercancel(#${e.pointerId})`);
      }
    });

    // 6. Context Menu (xexox) — prevent mobile <a> long-press popup during multi-finger hold
    this.host.addEventListener('contextmenu', (e) => {
      if (this.activePointers.size > 0) {
        e.preventDefault();
        return;
      }
      this._endPressAnimation('contextmenu');
    });

    // 7. Keyboard Press Support (GlFEvb: keydown:jz8gV / keyup:R0otXe / blur:R0otXe)
    this.host.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (e.key === ' ') e.preventDefault();
        this.host.classList.add('is-kb-pressed');
        this._startPressAnimation(null);
      }
    });

    this.host.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        this._endPressAnimation(`keyup(${e.key})`);
        if (e.key === ' ') {
          this.host.click();
        }
      }
    });

    this.host.addEventListener('blur', () => {
      this.host.classList.remove('is-kb-pressed');
      if (this.pressed) {
        this._endPressAnimation('blur');
      }
    });
  }
}

  window.GM3RippleController = GM3RippleController;
})();
