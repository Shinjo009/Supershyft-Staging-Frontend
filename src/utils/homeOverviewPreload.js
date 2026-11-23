/** Marker on `preloadedHomeData` when App finished `preloadHomeScreenData` (success or empty). */
export const HOME_PRELOAD_COMPLETE_KEY = '__preloadComplete';

const HOME_OVERVIEW_CACHE_PREFIX = 'ss_home_overview_last_good_v1:';

/** Bio age 0 is API empty-state for an unfinished cycle — not a real value. */
export function formatMetabolicAgeDisplay(value) {
  const metabolicAge = Number(value);
  if (!Number.isFinite(metabolicAge) || metabolicAge <= 0) {
    return '-';
  }
  return String(Math.round(metabolicAge));
}

export function hasMeaningfulMetabolicAge(value) {
  return formatMetabolicAgeDisplay(value) !== '-';
}

export function hasMeaningfulPositiveWins(data) {
  if (!data || typeof data !== 'object') {
    return false;
  }

  const bags = [
    data.healthy_habits,
    data.healthyHabits,
    data.healthy_profiles,
    data.healthyProfiles,
    data.low_risk,
    data.lowRisk,
  ];

  return bags.some((rows) => Array.isArray(rows) && rows.length > 0);
}

export function hasMeaningfulRiskAnalysis(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return false;
  }

  return rows.some((row) => {
    if (!row || typeof row !== 'object') {
      return false;
    }
    const name = String(row.name || '').trim();
    if (!name || name === '-') {
      return false;
    }
    const score = Number(row.risk_score_scaled ?? row.score);
    return Number.isFinite(score);
  });
}

export function hasRenderableOverviewApiPayload(overview) {
  if (!overview || typeof overview !== 'object') {
    return false;
  }

  const hasMetabolic = hasMeaningfulMetabolicAge(overview?.metabolic_age);
  const positiveWins = overview?.positive_wins;
  const hasPositiveWins = hasMeaningfulPositiveWins(
    positiveWins && typeof positiveWins === 'object'
      ? positiveWins
      : overview,
  );
  const hasRiskAnalysis = hasMeaningfulRiskAnalysis(overview?.risk_analysis);

  return hasMetabolic || hasPositiveWins || hasRiskAnalysis;
}

export function hasRenderableOverviewData(data) {
  if (!data || typeof data !== 'object') {
    return false;
  }

  return hasMeaningfulMetabolicAge(data?.metabolicAgeValue)
    || hasMeaningfulPositiveWins(data?.positiveWinsData)
    || hasMeaningfulRiskAnalysis(data?.riskAnalysisData);
}

/** Keep last-good home blood-marker cards when a refresh returns empty. */
export function mergeHomeBloodMarkers(previous, incoming) {
  const next = Array.isArray(incoming) ? incoming : null;
  const prev = Array.isArray(previous) ? previous : null;
  if (next && next.length > 0) {
    return next;
  }
  if (prev && prev.length > 0) {
    return prev;
  }
  return next || prev || [];
}

/**
 * Keep last-good Bio Age / Risk / Wins / blood markers when a newer incomplete
 * cycle returns 0 / empty.
 */
export function mergeHomeOverviewSnapshots(previous, incoming) {
  const prev = previous && typeof previous === 'object' ? previous : null;
  const next = incoming && typeof incoming === 'object' ? incoming : null;

  if (!next && !prev) {
    return null;
  }
  if (!next) {
    return { ...prev };
  }
  if (!prev) {
    return {
      metabolicAgeValue: formatMetabolicAgeDisplay(next.metabolicAgeValue),
      positiveWinsData: next.positiveWinsData ?? null,
      riskAnalysisData: Array.isArray(next.riskAnalysisData) ? next.riskAnalysisData : [],
      homeBloodMarkers: Array.isArray(next.homeBloodMarkers) ? next.homeBloodMarkers : [],
      healthSpanScores: next.healthSpanScores ?? null,
      anchorAssessmentId: next.anchorAssessmentId ?? null,
      anchorEngagementId: next.anchorEngagementId ?? null,
    };
  }

  const nextMeta = formatMetabolicAgeDisplay(next.metabolicAgeValue);
  const prevMeta = formatMetabolicAgeDisplay(prev.metabolicAgeValue);
  const metabolicAgeValue = nextMeta !== '-' ? nextMeta : prevMeta;

  const nextRiskOk = hasMeaningfulRiskAnalysis(next.riskAnalysisData);
  const prevRiskOk = hasMeaningfulRiskAnalysis(prev.riskAnalysisData);
  const riskAnalysisData = nextRiskOk
    ? next.riskAnalysisData
    : (prevRiskOk ? prev.riskAnalysisData : (Array.isArray(next.riskAnalysisData) ? next.riskAnalysisData : []));

  const nextWinsOk = hasMeaningfulPositiveWins(next.positiveWinsData);
  const prevWinsOk = hasMeaningfulPositiveWins(prev.positiveWinsData);
  const positiveWinsData = nextWinsOk
    ? next.positiveWinsData
    : (prevWinsOk ? prev.positiveWinsData : (next.positiveWinsData ?? null));

  const homeBloodMarkers = mergeHomeBloodMarkers(prev.homeBloodMarkers, next.homeBloodMarkers);

  const keptPreviousReportCore = (nextMeta === '-' && prevMeta !== '-')
    || (!nextRiskOk && prevRiskOk);

  return {
    metabolicAgeValue,
    positiveWinsData,
    riskAnalysisData,
    homeBloodMarkers,
    healthSpanScores: next.healthSpanScores ?? prev.healthSpanScores ?? null,
    anchorAssessmentId: keptPreviousReportCore
      ? (prev.anchorAssessmentId ?? next.anchorAssessmentId ?? null)
      : (next.anchorAssessmentId ?? prev.anchorAssessmentId ?? null),
    anchorEngagementId: keptPreviousReportCore
      ? (prev.anchorEngagementId ?? next.anchorEngagementId ?? null)
      : (next.anchorEngagementId ?? prev.anchorEngagementId ?? null),
  };
}

export function createEmptyPreloadedHome() {
  return {
    [HOME_PRELOAD_COMPLETE_KEY]: true,
    metabolicAgeValue: '-',
    positiveWinsData: null,
    riskAnalysisData: [],
    homeBloodMarkers: [],
    healthSpanScores: null,
    anchorAssessmentId: null,
    anchorEngagementId: null,
  };
}

export function readCachedHomeOverview(userId) {
  const id = Number(userId);
  if (!Number.isFinite(id) || id <= 0 || typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(`${HOME_OVERVIEW_CACHE_PREFIX}${id}`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    return hasRenderableOverviewData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCachedHomeOverview(userId, data) {
  const id = Number(userId);
  if (!Number.isFinite(id) || id <= 0 || typeof window === 'undefined') {
    return;
  }
  if (!hasRenderableOverviewData(data)) {
    return;
  }

  try {
    window.localStorage.setItem(`${HOME_OVERVIEW_CACHE_PREFIX}${id}`, JSON.stringify({
      metabolicAgeValue: formatMetabolicAgeDisplay(data.metabolicAgeValue),
      positiveWinsData: data.positiveWinsData ?? null,
      riskAnalysisData: Array.isArray(data.riskAnalysisData) ? data.riskAnalysisData : [],
      homeBloodMarkers: Array.isArray(data.homeBloodMarkers) ? data.homeBloodMarkers : [],
      anchorAssessmentId: data.anchorAssessmentId ?? null,
      anchorEngagementId: data.anchorEngagementId ?? null,
    }));
  } catch {
    // ignore quota / private mode
  }
}

export function clearCachedHomeOverview(userId) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const id = Number(userId);
    if (Number.isFinite(id) && id > 0) {
      window.localStorage.removeItem(`${HOME_OVERVIEW_CACHE_PREFIX}${id}`);
      return;
    }

    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(HOME_OVERVIEW_CACHE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // ignore
  }
}
