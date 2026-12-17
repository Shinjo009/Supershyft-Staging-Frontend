/**
 * Shows a finished answer word by word. CURA checks an answer before it sends any of it, so the whole
 * text lands at once. This paces it on screen without ever showing unchecked text.
 */
const TICK_MS = 40;
const CHARS_PER_SECOND = 180;
const MAX_SECONDS = 6;

/** Cut at a word end, so a half written word or marker never shows. */
export const revealSlice = (text, length) => {
  if (length >= text.length) {
    return text;
  }
  const cut = text.slice(0, Math.max(0, length)).search(/\s\S*$/);
  return cut > 0 ? text.slice(0, cut) : '';
};

export const createReveal = (onText) => {
  let target = '';
  let shown = 0;
  let last = 0;
  let timer = null;
  let finish = null;

  const stop = () => {
    clearInterval(timer);
    timer = null;
    finish?.();
    finish = null;
  };

  const tick = () => {
    const now = Date.now();
    const speed = Math.max(CHARS_PER_SECOND, target.length / MAX_SECONDS);
    shown = Math.min(target.length, shown + ((now - last) / 1000) * speed);
    last = now;
    const text = revealSlice(target, Math.floor(shown));
    if (text) {
      onText(text);
    }
    if (finish && shown >= target.length) {
      stop();
    }
  };

  return {
    add: (text) => {
      target = text;
      if (!timer && text) {
        last = Date.now();
        timer = setInterval(tick, TICK_MS);
      }
    },
    /** Resolves when the last word is on screen. */
    done: (text) => new Promise((resolve) => {
      target = text;
      if (!timer) {
        resolve();
        return;
      }
      finish = resolve;
    }),
    stop,
  };
};

export const prefersReducedMotion = () => (
  typeof window !== 'undefined'
  && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
);
