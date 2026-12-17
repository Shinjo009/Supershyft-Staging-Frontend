import { getAccessToken } from '../utils/authStorage';
import { fetchHealthExplanationView } from './curaService';

/**
 * Gets My Health & Body ready while the person is still on the CURA home screen.
 * Kept in memory only and tied to the signed-in session, so one account never sees another's.
 */
const USABLE_MS = 5 * 60 * 1000;

let saved = null; // { token, view, at }
let pending = null; // { token, promise }

export const clearHealthView = () => {
  saved = null;
  pending = null;
};

export const peekHealthView = () => (
  saved && saved.token === getAccessToken() && Date.now() - saved.at < USABLE_MS ? saved.view : null
);

/** Asks once, however many callers are waiting. */
export const loadHealthView = () => {
  const token = getAccessToken();
  const ready = peekHealthView();
  if (ready) {
    return Promise.resolve(ready);
  }
  if (pending && pending.token === token) {
    return pending.promise;
  }
  const promise = fetchHealthExplanationView()
    .then((view) => {
      // A part that could not be read is shown, but asked for again next time.
      if (view && typeof view === 'object' && view.state === 'ready' && pending?.promise === promise) {
        saved = { token, view, at: Date.now() };
      }
      return view;
    })
    .finally(() => {
      if (pending?.promise === promise) {
        pending = null;
      }
    });
  pending = { token, promise };
  return promise;
};

/** Quiet early load. A failure is ignored: the card asks again. */
export const prepareHealthView = () => {
  if (getAccessToken()) {
    loadHealthView().catch(() => {});
  }
};
