const LEGAL_CONSENT_STORAGE_KEY = 'ss_legal_consent_v1';

const storageKeyForUser = (userId) => {
  const id = userId == null || userId === '' ? 'guest' : String(userId);
  return `${LEGAL_CONSENT_STORAGE_KEY}:${id}`;
};

export const hasAcceptedLegalConsent = (userId) => {
  try {
    return window.localStorage.getItem(storageKeyForUser(userId)) === 'accepted';
  } catch (error) {
    return false;
  }
};

export const markLegalConsentAccepted = (userId) => {
  try {
    window.localStorage.setItem(storageKeyForUser(userId), 'accepted');
  } catch (error) {
    /* ignore storage failures */
  }
};

export const clearLegalConsent = (userId) => {
  try {
    window.localStorage.removeItem(storageKeyForUser(userId));
  } catch (error) {
    /* ignore storage failures */
  }
};

/** Clear all stored legal acceptances so the next login shows the popup again. */
export const clearAllLegalConsent = () => {
  try {
    const keys = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith(`${LEGAL_CONSENT_STORAGE_KEY}:`)) {
        keys.push(key);
      }
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch (error) {
    /* ignore storage failures */
  }
};
