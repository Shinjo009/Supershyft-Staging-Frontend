/**
 * Dictation for the CURA composer: words appear in the box while the person speaks, and nothing is
 * sent until they press send. CURA never receives the audio. Speech is turned into text by the
 * SuperShyft app on the device (window.CuraNativeSpeech) or, in a browser, by the browser itself.
 * Contract: docs/native-speech.md in the CURA repository.
 */
const LANGUAGES = {
  en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', pa: 'pa-IN', gu: 'gu-IN', bn: 'bn-IN',
  ta: 'ta-IN', te: 'te-IN', kn: 'kn-IN', ml: 'ml-IN', ur: 'ur-IN',
};
const PROBE_MS = 400;
const START_MS = 4000;
const STOP_MS = 1500;

const MESSAGES = {
  unsupported: "Voice input isn't available here. Use the mic on your keyboard, or type your question.",
  'not-allowed': 'Your microphone is blocked. Allow it in your browser settings, or type your question.',
  'audio-capture': "I couldn't find a microphone. Please check it, or type your question.",
  'no-speech': "I didn't hear anything. Tap the mic to try again, or type your question.",
  network: "Voice input couldn't connect. Use the mic on your keyboard, or type your question.",
};
MESSAGES.permission = MESSAGES['not-allowed'];
MESSAGES['service-not-allowed'] = MESSAGES['not-allowed'];

export const BROWSER_SPEECH_NOTICE = 'Your browser may use its own speech service to turn your voice into text.';

export const speechErrorMessage = (code) => (
  MESSAGES[code] || 'Voice input stopped. Tap the mic to try again, or type your question.'
);

export const speechLanguage = (navigatorLanguage) => {
  const value = String(navigatorLanguage || 'en').toLowerCase();
  return LANGUAGES[value.slice(0, 2)] || 'en-IN';
};

/** Everything heard so far. Rebuilt each time, so a corrected word replaces the earlier guess. */
export const heardText = (results) => Array.from(results || [])
  .map((result) => String(result?.[0]?.transcript || '').trim())
  .filter(Boolean)
  .join(' ');

export const joinDraft = (before, heard) => [String(before || '').trim(), heard].filter(Boolean).join(' ');

const recognitionClass = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;

const nativeBridge = () => {
  const bridge = window.CuraNativeSpeech;
  return typeof bridge?.available === 'function' && typeof bridge?.start === 'function' ? bridge : null;
};

/** Newer browsers can do this on the device. Use that when the language is already there. */
const canRunOnDevice = async (Recognition, lang) => {
  if (typeof Recognition.available !== 'function') {
    return false;
  }
  const options = { langs: [lang], processLocally: true };
  try {
    const status = await Promise.race([
      Recognition.available(options),
      new Promise((resolve) => { setTimeout(() => resolve('slow'), PROBE_MS); }),
    ]);
    return status === 'available';
  } catch {
    return false;
  }
};

const startNative = async (bridge, lang, { onText, onError, onEnd, onReady }) => {
  const ready = await bridge.available().catch(() => null);
  if (!ready?.onDevice) {
    onError('unsupported');
    return null;
  }
  let finals = '';
  const handlers = {
    onPartial: (text) => onText(joinDraft(finals, text)),
    onFinal: (text) => {
      finals = joinDraft(finals, text);
      onText(finals);
    },
    onError,
    onEnd,
  };
  const onMessage = (event) => {
    const data = event.data;
    if (event.source !== window || event.origin !== window.location.origin || data?.source !== 'cura.nativeSpeech') {
      return;
    }
    const text = typeof data.text === 'string' ? data.text : '';
    if (data.type === 'partial') handlers.onPartial(text);
    if (data.type === 'final') handlers.onFinal(text);
    if (data.type === 'error') handlers.onError(data.code);
    if (data.type === 'end') handlers.onEnd();
  };
  window.addEventListener('message', onMessage);
  window.__curaSpeech = handlers;
  await bridge.start(lang);
  onReady();
  return {
    stop: () => bridge.stop?.().catch(() => {}),
    release: () => {
      window.removeEventListener('message', onMessage);
      if (window.__curaSpeech === handlers) delete window.__curaSpeech;
      bridge.cancel?.().catch(() => {});
    },
  };
};

// Trouble with the browser's speech service, not with the person. Worth one quiet second try.
const RETRY = new Set(['aborted', 'network', 'language-not-supported', 'service-not-allowed', 'no-start']);

const startBrowser = async (Recognition, lang, { onText, onError, onEnd, onNotice, onReady }) => {
  const onDevice = await canRunOnDevice(Recognition, lang);
  let recognition = null;
  let timer = null;
  let running = false;
  let heardAny = false;
  let closed = false;
  let retried = false;

  const close = () => {
    closed = true;
    clearTimeout(timer);
  };

  const listen = (useDevice) => {
    const current = new Recognition();
    recognition = current;
    running = false;
    // A replaced attempt may still send events. Only the current one counts.
    const live = () => !closed && recognition === current;

    const fail = (code) => {
      if (!live()) {
        return;
      }
      if (!retried && !heardAny && RETRY.has(code)) {
        retried = true;
        clearTimeout(timer);
        listen(false);
        try { current.abort(); } catch { /* it never started */ }
        return;
      }
      close();
      onError(code);
    };

    if (useDevice) {
      current.processLocally = true;
    } else {
      onNotice(BROWSER_SPEECH_NOTICE);
    }
    current.lang = lang;
    current.interimResults = true;
    // Android repeats earlier words in this mode, so there it stops at a pause like the keyboard mic.
    current.continuous = !/android/i.test(navigator.userAgent);
    current.onstart = () => {
      if (live()) {
        clearTimeout(timer);
        running = true;
        onReady();
      }
    };
    current.onresult = (event) => {
      if (live()) {
        heardAny = true;
        onText(heardText(event.results));
      }
    };
    current.onerror = (event) => fail(event.error || 'error');
    current.onend = () => {
      if (live()) {
        close();
        onEnd();
      }
    };
    timer = setTimeout(() => fail('no-start'), START_MS);
    current.start();
  };

  listen(onDevice);
  return {
    stop: () => {
      if (closed) {
        return;
      }
      // Chrome never reports the end of a session that was stopped before it began.
      clearTimeout(timer);
      const finish = () => {
        if (!closed) {
          close();
          onEnd();
        }
      };
      if (!running) {
        finish();
        return;
      }
      recognition.stop();
      timer = setTimeout(finish, STOP_MS);
    },
    release: () => {
      close();
      try { recognition.abort(); } catch { /* it never started */ }
    },
  };
};

/** Starts listening. `stop` keeps the last words. `cancel` ends at once and ignores anything later. */
export const startDictation = ({
  onText, onError, onEnd, onNotice, onReady = () => {},
}) => {
  const lang = speechLanguage(navigator.language);
  let session = null;
  let over = false;

  const finish = (code) => {
    if (over) {
      return;
    }
    over = true;
    session?.release();
    if (code) {
      // The reason only, never what was said.
      console.warn('Cura dictation stopped:', code);
      onError(speechErrorMessage(code));
    }
    onEnd();
  };
  const handlers = {
    onText: (text) => !over && text && onText(text),
    onNotice: (text) => !over && onNotice(text),
    onReady: () => !over && onReady(),
    onError: (code) => finish(code || 'error'),
    onEnd: () => finish(''),
  };

  const bridge = nativeBridge();
  const Recognition = recognitionClass();
  const begin = async () => {
    if (bridge) {
      return startNative(bridge, lang, handlers);
    }
    if (!Recognition) {
      handlers.onError('unsupported');
      return null;
    }
    return startBrowser(Recognition, lang, handlers);
  };
  begin().then((started) => {
    session = started;
    if (over) {
      started?.release();
    }
  }).catch(() => finish('error'));

  return {
    stop: () => {
      if (session) {
        session.stop();
      } else {
        finish('');
      }
    },
    cancel: () => {
      over = true;
      session?.release();
    },
  };
};
