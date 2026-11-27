const AREA_COLORS = ['#e95d5c', '#f79d1f', '#f7ec33'];

/** Figma demo values (node 9509:18151) used until live report data is available. */
export const CURA_BLOOD_REPORT_DEMO_SUMMARY = {
  totalMarkers: 89,
  outsideRange: 17,
  withinRange: 48,
  mainAreasCount: 3,
  mainAreas: [
    {
      id: 'demo-blood-sugar',
      title: 'Blood sugar',
      description: 'Your sugar levels are higher than expected.',
      color: '#e95d5c',
    },
    {
      id: 'demo-cholesterol',
      title: 'Cholesterol and blood fats',
      description: 'Your blood fat levels are elevated and may need attention.',
      color: '#f79d1f',
    },
    {
      id: 'demo-iron-vitamin-d',
      title: 'Iron and vitamin D',
      description: 'Some markers suggest that your iron and vitamin D levels may be low.',
      color: '#f7ec33',
    },
  ],
  hasData: true,
  isDemo: true,
};

const isOutsideRange = (riskKey) => riskKey === 'high' || riskKey === 'low';

const formatAreaTitle = (raw = '') => {
  const title = String(raw || '').trim();
  if (!title) {
    return 'General markers';
  }
  return title;
};

const buildAreaDescription = (areaName, markers) => {
  const highs = markers.filter((m) => m.riskKey === 'high').length;
  const lows = markers.filter((m) => m.riskKey === 'low').length;
  const name = formatAreaTitle(areaName).toLowerCase();

  if (highs > 0 && lows > 0) {
    return `Some ${name} markers are outside the expected range and may need attention.`;
  }
  if (highs > 0) {
    return `Your ${name} levels are higher than expected.`;
  }
  if (lows > 0) {
    return `Some markers suggest that your ${name} levels may be low.`;
  }
  return `Your ${name} markers may need attention.`;
};

/**
 * Build Cura Blood Report card data from homepage-style blood marker rows.
 * @param {Array<{ riskKey?: string, disease?: string, profile?: string, displayName?: string }>} markers
 */
export const buildCuraBloodReportSummary = (markers = []) => {
  const rows = Array.isArray(markers) ? markers : [];
  const totalMarkers = rows.length;
  const outsideRange = rows.filter((row) => isOutsideRange(row?.riskKey)).length;
  const withinRange = Math.max(0, totalMarkers - outsideRange);

  const outsideByArea = new Map();
  rows.forEach((row) => {
    if (!isOutsideRange(row?.riskKey)) {
      return;
    }
    const areaKey = String(row?.disease || row?.profile || 'General').trim() || 'General';
    if (!outsideByArea.has(areaKey)) {
      outsideByArea.set(areaKey, []);
    }
    outsideByArea.get(areaKey).push(row);
  });

  const rankedAreas = Array.from(outsideByArea.entries())
    .map(([name, areaMarkers]) => {
      const highCount = areaMarkers.filter((m) => m.riskKey === 'high').length;
      return {
        name,
        markers: areaMarkers,
        priority: highCount * 10 + areaMarkers.length,
      };
    })
    .sort((a, b) => b.priority - a.priority);

  const mainAreas = rankedAreas.slice(0, 3).map((area, index) => ({
    id: `area-${index}-${area.name}`,
    title: formatAreaTitle(area.name),
    description: buildAreaDescription(area.name, area.markers),
    color: AREA_COLORS[index] || AREA_COLORS[AREA_COLORS.length - 1],
  }));

  if (totalMarkers <= 0) {
    return { ...CURA_BLOOD_REPORT_DEMO_SUMMARY };
  }

  return {
    totalMarkers,
    outsideRange,
    withinRange,
    mainAreasCount: mainAreas.length,
    mainAreas,
    hasData: true,
    isDemo: false,
  };
};
