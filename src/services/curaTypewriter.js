/**
 * ChatGPT-style progressive reveal using promise-chained ticks.
 * Stream chunks (or a full answer) are typed onto the screen smoothly.
 */
export const createCuraTypewriter = ({
  onFrame,
  signal,
  charsPerTick = 6,
  delayMs = 10,
} = {}) => {
  let shown = '';
  let target = '';
  let conversationId = '';
  let suggestions = [];
  let streamDone = false;
  let chain = Promise.resolve();
  let pumping = false;

  const emit = (streaming) => {
    onFrame?.({
      conversationId,
      text: shown,
      suggestions,
      done: !streaming && streamDone && shown.length >= target.length,
      streaming,
    });
  };

  const wait = (ms) => new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });

  const pump = async () => {
    if (pumping) {
      return;
    }
    pumping = true;
    try {
      while (!signal?.aborted && shown.length < target.length) {
        // Catch up faster when the stream is far ahead of the typed text.
        const backlog = target.length - shown.length;
        const step = backlog > 120
          ? Math.min(24, backlog)
          : backlog > 40
            ? Math.min(10, backlog)
            : Math.min(charsPerTick, backlog);
        shown = target.slice(0, shown.length + step);
        emit(true);
        await wait(delayMs);
      }

      if (!signal?.aborted && streamDone && shown.length >= target.length) {
        emit(false);
      }
    } finally {
      pumping = false;
    }
  };

  return {
    /**
     * Queue the latest streamed text. Returns a promise that resolves
     * when typing has caught up to this target (or was aborted).
     */
    push({ conversationId: nextId = '', text = '', suggestions: nextSuggestions, done = false } = {}) {
      if (nextId) {
        conversationId = nextId;
      }
      if (Array.isArray(nextSuggestions)) {
        suggestions = nextSuggestions;
      }

      const nextText = String(text || '');
      if (nextText && shown && !nextText.startsWith(shown) && !nextText.startsWith(target)) {
        // Server sent a full replacement that does not extend current text.
        shown = '';
      }
      target = nextText;
      streamDone = Boolean(done);

      chain = chain.then(pump);
      return chain;
    },

    async finish() {
      streamDone = true;
      await chain;
      if (signal?.aborted) {
        return {
          conversationId,
          text: shown,
          suggestions,
        };
      }
      shown = target;
      emit(false);
      return {
        conversationId,
        text: shown,
        suggestions,
      };
    },
  };
};
