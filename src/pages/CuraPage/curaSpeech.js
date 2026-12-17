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
    if (status === 'downloadable') {
      // Ready for next time, without making this person wait for a download.
      Promise.resolve(Recognition.install?.(options)).catch(() => {});
    }
    return status === 'available';
  } catch {
    return false;
  }
};

const startNative = async (bridge, lang, { onText, onError, onEnd }) => {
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
  return {
    stop: () => bridge.stop?.().catch(() => {}),
    release: () => {
      window.removeEventListener('message', onMessage);
      if (window.__curaSpeech === handlers) delete window.__curaSpeech;
      bridge.cancel?.().catch(() => {});
    },
  };
};

const startBrowser = async (Recognition, lang, { onText, onError, onEnd, onNotice }) => {
  const onDevice = await canRunOnDevice(Recognition, lang);
  const recognition = new Recognition();
  if (onDevice) {
    recognition.processLocally = true;
  } else {
    onNotice(BROWSER_SPEECH_NOTICE);
  }
  recognition.lang = lang;
  recognition.interimResults = true;
  // Android repeats earlier words in this mode, so there it stops at a pause like the keyboard mic.
  recognition.continuous = !/android/i.test(navigator.userAgent);
  recognition.onresult = (event) => onText(heardText(event.results));
  recognition.onerror = (event) => {
    if (event.error !== 'aborted') {
      onError(event.error);
    }
  };
  recognition.onend = onEnd;
  recognition.start();
  return { stop: () => recognition.stop(), release: () => recognition.abort() };
};

/** Starts listening. `stop` keeps the last words. `cancel` ends at once and ignores anything later. */
export const startDictation = ({ onText, onError, onEnd, onNotice }) => {
  const lang = speechLanguage(navigator.language);
  let session = null;
  let over = false;
  let stopAsked = false;

  const finish = (code) => {
    if (over) {
      return;
    }
    over = true;
    session?.release();
    if (code) {
      onError(speechErrorMessage(code));
    }
    onEnd();
  };
  const handlers = {
    onText: (text) => !over && text && onText(text),
    onNotice: (text) => !over && onNotice(text),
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
    } else if (stopAsked) {
      started?.stop();
    }
  }).catch(() => finish('error'));

  return {
    stop: () => {
      stopAsked = true;
      session?.stop();
    },
    cancel: () => {
      over = true;
      session?.release();
    },
  };
};
