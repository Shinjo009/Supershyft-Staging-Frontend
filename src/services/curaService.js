import { CURA_API_BASE_URL } from '../config/appConfig';
import { getAccessToken } from '../utils/authStorage';
import { authorizedRequest, parseResponseBody, getErrorMessage } from './apiClient';

/**
 * Bootstrap payload for Cura (greeting, capabilities, starters, home copy).
 * GET https://api-cura.supershyft.com/api/me
 */
export const fetchCuraMe = async () => {
  const response = await authorizedRequest('/api/me', {
    method: 'GET',
    baseUrl: CURA_API_BASE_URL,
    missingAuthMessage: 'You are not logged in. Please login again to open Cura.',
  });
  return response?.data || response;
};

/**
 * Unified health explanation snapshot for My Health & Body.
 * GET https://api-cura.supershyft.com/api/health-explanation/view
 */
export const fetchHealthExplanationView = async () => {
  const response = await authorizedRequest('/api/health-explanation/view', {
    method: 'GET',
    baseUrl: CURA_API_BASE_URL,
    missingAuthMessage: 'You are not logged in. Please login again to open Cura.',
  });
  return response?.data || response;
};

const pickTranscriptText = (payload) => {
  if (payload == null) {
    return '';
  }
  if (typeof payload === 'string') {
    return payload.trim();
  }
  if (typeof payload !== 'object') {
    return '';
  }
  const candidates = [
    payload.text,
    payload.transcript,
    payload.transcription,
    payload.result,
    payload.message,
    payload.data?.text,
    payload.data?.transcript,
    payload.data?.transcription,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
};

/**
 * Transcribe a recorded voice clip for the Cura composer.
 * GET https://api-cura.supershyft.com/api/voice/transcribe
 *
 * Note: browsers cannot attach multipart audio to GET, so when a recording
 * blob is provided we POST the same path with FormData. If the server is
 * GET-only and returns transcript text without upload, that response is used.
 */
export const transcribeCuraVoice = async (audioBlob, { signal } = {}) => {
  const accessToken = getAccessToken();
  if (!accessToken) {
    throw new Error('You are not logged in. Please login again to use voice input.');
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json',
  };
  const url = `${CURA_API_BASE_URL}/api/voice/transcribe`;

  if (audioBlob) {
    const mime = String(audioBlob.type || 'audio/webm');
    const extension = mime.includes('mp4') || mime.includes('m4a')
      ? 'm4a'
      : mime.includes('ogg')
        ? 'ogg'
        : mime.includes('wav')
          ? 'wav'
          : 'webm';
    const file = audioBlob instanceof File
      ? audioBlob
      : new File([audioBlob], `cura-voice.${extension}`, { type: mime });
    const form = new FormData();
    form.append('file', file);
    form.append('audio', file);

    const uploadResponse = await fetch(url, {
      method: 'POST',
      headers,
      body: form,
      signal,
    });
    const uploadedBody = await parseResponseBody(uploadResponse);
    if (uploadResponse.ok) {
      const text = pickTranscriptText(uploadedBody);
      if (text) {
        return { text, raw: uploadedBody };
      }
    }
    // Fall through to documented GET if POST is not accepted.
    if (![404, 405, 415].includes(uploadResponse.status) && !uploadResponse.ok) {
      throw new Error(getErrorMessage(uploadedBody) || `Voice transcription failed (${uploadResponse.status}).`);
    }
  }

  const response = await fetch(url, {
    method: 'GET',
    headers,
    signal,
  });
  const parsedBody = await parseResponseBody(response);
  if (!response.ok) {
    throw new Error(getErrorMessage(parsedBody) || `Voice transcription failed (${response.status}).`);
  }
  const text = pickTranscriptText(parsedBody);
  if (!text) {
    throw new Error('No speech was recognized. Please try again.');
  }
  return { text, raw: parsedBody };
};
