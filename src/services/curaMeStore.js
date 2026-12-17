import { getAccessToken } from '../utils/authStorage';
import { fetchCuraMe } from './curaService';

/**
 * Gets CURA's opening content before the person taps CURA, so the screen opens filled in.
 * Kept in memory only and tied to the signed-in session, so one account never sees another's.
 */
const FRESH_MS = 60 * 1000;
const USABLE_MS = 15 * 60 * 1000;
const ASK_AGAIN_MS = 1500;

let saved = null; // { token, me, at }
let pending = null; // { token, promise }

const isUnknown = (me) => me?.home?.screen === 'unknown';

const savedForSession = (maxAge) => (
  saved && saved.token === getAccessToken() && Date.now() - saved.at < maxAge ? saved.me : null
);

/** The last answer for this session, or null. An "unknown" answer is never reused. */
export const peekCuraMe = () => savedForSession(USABLE_MS);

/** Asks CURA once, however many callers are waiting. */
export const loadCuraMe = () => {
  const token = getAccessToken();
  if (!token) {
    return Promise.resolve(null);
  }
  if (pending?.token === token) {
    return pending.promise;
  }
  const promise = fetchCuraMe()
    .then((result) => {
      const me = result && typeof result === 'object' ? result : null;
      if (me && !isUnknown(me) && pending?.promise === promise) {
        saved = { token, me, at: Date.now() };
      }
      return me;
    })
    .finally(() => {
      if (pending?.promise === promise) {
        pending = null;
      }
    });
  pending = { token, promise };
  return promise;
};

export const clearCuraMe = () => {
  saved = null;
  pending = null;
};

/** Quiet early load. A failure is ignored: opening CURA asks again. */
export const prepareCuraMe = ({ force = false } = {}) => {
  if (!force && savedForSession(FRESH_MS)) {
    return;
  }
  loadCuraMe().catch(() => {});
};

/** Content for an open CURA screen. Asks once more when CURA could not check the reports in time. */
export const loadCuraMeForOpen = async () => {
  const me = await loadCuraMe();
  if (!isUnknown(me)) {
    return me;
  }
  await new Promise((resolve) => { setTimeout(resolve, ASK_AGAIN_MS); });
  return (await loadCuraMe().catch(() => null)) || me;
};

/** True when the two answers would open a different CURA, for example after a first report. */
export const isDifferentCura = (before, after) => {
  const key = (me) => JSON.stringify([
    me?.home?.screen || '',
    Boolean(me?.capabilities?.has_blood_report),
    Boolean(me?.capabilities?.has_bio_ai_report),
  ]);
  return Boolean(after) && !isUnknown(after) && key(before) !== key(after);
};
