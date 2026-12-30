// The caller keeps the card mounted until release so taps still reach the audio buttons.
function bindSwipe(article, hint, decide, locked, signal, demo = null) {
  let drag, moved, returnMotion, retreat;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function release(cancel) {
    const { owner, id, peek } = drag;
    drag = null;
    if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id);
    hint.hidden = true;
    if (cancel) {
      if (peek) {
        if (reduced.matches || signal.aborted) peek.remove();
        else {
          retreat = peek.animate(
            [
              { opacity: 1, transform: 'none' },
              { opacity: 0, transform: 'translate(-18%, 5%)' },
            ],
            { duration: 185, easing: 'ease-out', fill: 'forwards' },
          );
          retreat.finished.then(
            () => peek.remove(),
            () => peek.remove(),
          );
        }
      }
      const pose = article.style.transform;
      article.style.removeProperty('transform');
      if (pose && !reduced.matches && !signal.aborted) {
        returnMotion = article.animate([{ transform: pose }, { transform: 'none' }], {
          duration: 210,
          easing: 'cubic-bezier(.22,.88,.36,1.12)',
        });
      }
    }
  }
  function cancel() {
    if (drag) release(true);
  }
  function track(e) {
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 9) return false;
    moved = true;
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.35;
    const threshold = Math.min(128, drag.width * 0.25);
    const ready = horizontal && Math.abs(dx) >= threshold;
    if (horizontal && dx < 0 && !reduced.matches) {
      if (!drag.peek) {
        drag.peek = makeRex();
        article.parentElement.append(drag.peek);
      }
      drag.peek.style.setProperty('--pull', Math.min(1, -dx / threshold));
    } else if (drag.peek) {
      drag.peek.remove();
      drag.peek = null;
    }
    hint.hidden = !horizontal;
    hint.textContent = dx < 0 ? 'Feed Rex · Mark known' : 'Keep practicing';
    hint.classList.toggle('ready', ready);
    const x = drag.width * 0.32 * Math.tanh(dx / (drag.width * 0.32));
    if (!reduced.matches)
      article.style.transform = 'translateX(' + x + 'px) rotate(' + (x / drag.width) * 19 + 'deg)';
    return ready;
  }
  article.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0 || locked()) return;
      cancel();
      moved = false;
      returnMotion?.cancel();
      retreat?.cancel();
      const owner = e.target.closest('button') || article;
      owner.setPointerCapture(e.pointerId);
      drag = { owner, id: e.pointerId, x: e.clientX, y: e.clientY, width: article.offsetWidth };
    },
    { signal },
  );
  article.addEventListener(
    'pointermove',
    (e) => {
      if (drag?.id === e.pointerId) track(e);
    },
    { signal },
  );
  article.addEventListener(
    'pointerup',
    (e) => {
      if (drag?.id !== e.pointerId) return;
      if (!track(e)) return cancel();
      const feed = e.clientX < drag.x;
      const peek = drag.peek;
      release(false);
      decide(feed, peek);
      // A blocked or reduced-motion decision doesn't adopt the preview.
      if (peek?.classList.contains('rex-peek')) peek.remove();
    },
    { signal },
  );
  article.addEventListener(
    'click',
    (e) => {
      if (locked() || (moved && e.detail)) e.stopPropagation();
      else if (demo) {
        e.stopPropagation();
        decide(demo === 'rex');
      }
    },
    { signal, capture: true },
  );
  for (const type of ['pointercancel', 'lostpointercapture'])
    article.addEventListener(
      type,
      (e) => {
        if (drag?.id === e.pointerId) cancel();
      },
      { signal },
    );
  window.addEventListener('blur', cancel, { signal });
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') cancel();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      cancel();
      retreat?.cancel();
      returnMotion?.cancel();
    },
    { once: true },
  );
  return { active: () => !!drag, cancel };
}

// Learn arrows make the same decision as a completed swipe. Review only browses.
function bindCardArrows(left, right, act, signal, review = false) {
  const keys = new Map();
  for (const [control, isLeft, key, alias, label] of [
    [left, true, 'ArrowLeft', 'K', review ? 'Previous word' : 'Feed Rex and mark known'],
    [right, false, 'ArrowRight', 'P', review ? 'Next word' : 'Keep practicing'],
  ]) {
    control.setAttribute('aria-label', label);
    control.setAttribute('aria-keyshortcuts', review ? key : key + ' ' + alias);
    control.title = label;
    const perform = () => {
      if (!control.hidden) act(isLeft);
    };
    control.addEventListener('click', perform, { signal });
    keys.set(key, perform);
    if (!review) keys.set(alias.toLowerCase(), perform);
  }
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.repeat ||
        event.isComposing
      )
        return;
      if (event.target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
      const perform = keys.get(event.key) || keys.get(event.key.toLowerCase());
      if (!perform) return;
      event.preventDefault();
      perform();
    },
    { signal },
  );
}
