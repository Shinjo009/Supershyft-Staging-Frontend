import { authorizedRequest as apiAuthorizedRequest } from './apiClient';
import { switchAccount } from './authService';
import { extractTokensFromResponse, getAccessToken, saveAuthTokens } from '../utils/authStorage';

const PROFILE_CACHE_TTL_MS = 30000;
let myProfileCache = null;
let myProfileInFlight = null;

const authorizedProfileRequest = async (path, method = 'GET', payload, options = {}) => {
  return apiAuthorizedRequest(path, {
    method,
    payload,
    ...options,
  });
};

const unwrapAddressResult = (result) => (
  result?.data && typeof result.data === 'object' ? result.data : result
);

export const getMyProfile = (options) => getMyProfileCached(options);

export const getMyProfileCached = async ({ forceRefresh = false } = {}) => {
  const accessToken = getAccessToken();

  if (!forceRefresh
    && myProfileCache
    && myProfileCache.token === accessToken
    && myProfileCache.expiresAt > Date.now()) {
    return myProfileCache.value;
  }

  if (!forceRefresh
    && myProfileInFlight
    && myProfileInFlight.token === accessToken) {
    return myProfileInFlight.promise;
  }

  const promise = authorizedProfileRequest('/users/me')
    .then((value) => {
      myProfileCache = {
        token: accessToken,
        value,
        expiresAt: Date.now() + PROFILE_CACHE_TTL_MS,
      };

      return value;
    })
    .finally(() => {
      if (myProfileInFlight?.token === accessToken) {
        myProfileInFlight = null;
      }
    });

  myProfileInFlight = { token: accessToken, promise };
  return promise;
};

export const getMyProfileWithCache = getMyProfileCached;

export const invalidateMyProfileCache = () => {
  myProfileCache = null;
  myProfileInFlight = null;
};

export const updateMyProfile = async (payload) => {
  const result = await authorizedProfileRequest('/users/me', 'PUT', payload);
  invalidateMyProfileCache();
  return result;
};

const unwrapList = (response) => {
  if (Array.isArray(response?.data)) {
    return response.data;
  }
  if (Array.isArray(response)) {
    return response;
  }
  return [];
};

export const listMyAddresses = async () => {
  const response = await authorizedProfileRequest('/users/me/addresses');
  return unwrapList(response);
};

export const createMyAddress = async (payload) => {
  const result = await authorizedProfileRequest('/users/me/addresses', 'POST', payload);
  invalidateMyProfileCache();
  return unwrapAddressResult(result);
};

/**
 * Save an address on a linked member while the primary session stays signed in.
 * POST /users/me/addresses always writes to the token's user, so a sub account
 * is reached with a short-lived account switch, then the primary tokens are restored.
 */
export const createAddressForAccount = async (userId, payload, currentUserId) => {
  const targetId = Number(userId);
  const actorId = Number(currentUserId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    throw new Error('Could not save this address for the selected member.');
  }
  if (!Number.isInteger(actorId) || actorId <= 0 || targetId === actorId) {
    return createMyAddress(payload);
  }

  const switched = extractTokensFromResponse(await switchAccount(targetId));
  if (!switched.accessToken || !switched.refreshToken) {
    throw new Error('Could not save this address for the selected member.');
  }

  const isolated = { accessToken: switched.accessToken, isolateSession: true };
  let created = null;
  let addressError = null;
  try {
    const result = await authorizedProfileRequest('/users/me/addresses', 'POST', payload, isolated);
    created = unwrapAddressResult(result);
  } catch (error) {
    addressError = error;
  }

  let restored = null;
  let restoreError = null;
  try {
    const restoredBody = await apiAuthorizedRequest(`/auth/switch/${actorId}`, {
      method: 'POST',
      payload: {},
      ...isolated,
    });
    restored = extractTokensFromResponse(restoredBody);
  } catch (error) {
    restoreError = error;
  }

  if (restored?.accessToken && restored?.refreshToken) {
    saveAuthTokens(restored);
    invalidateMyProfileCache();
  } else {
    saveAuthTokens(switched);
    invalidateMyProfileCache();
    throw restoreError instanceof Error
      ? restoreError
      : new Error('Could not return to your account after saving the address.');
  }

  if (addressError) {
    throw addressError;
  }
  return created;
};

export const updateMyAddress = async (userAddressId, payload) => {
  const result = await authorizedProfileRequest(`/users/me/addresses/${userAddressId}`, 'PUT', payload);
  invalidateMyProfileCache();
  return result?.data && typeof result.data === 'object' ? result.data : result;
};

export const deleteMyAddress = async (userAddressId) => {
  const result = await authorizedProfileRequest(`/users/me/addresses/${userAddressId}`, 'DELETE');
  invalidateMyProfileCache();
  return result;
};
