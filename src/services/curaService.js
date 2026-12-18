import { CURA_API_BASE_URL } from '../config/appConfig';
import { authorizedRequest } from './apiClient';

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

/**
 * One saved chat, to reopen it from "Let's pick up where we left off".
 * GET https://api-cura.supershyft.com/api/conversations/{id}
 */
export const fetchCuraConversation = async (conversationId) => {
  const response = await authorizedRequest(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'GET',
    baseUrl: CURA_API_BASE_URL,
    missingAuthMessage: 'You are not logged in. Please login again to open Cura.',
  });
  return response?.data || response;
};
