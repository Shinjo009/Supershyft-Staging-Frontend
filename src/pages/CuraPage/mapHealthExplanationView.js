import { CURA_HEALTH_BODY_DEMO } from './curaHealthBodyDemo';

const LEFT_CATEGORY_IDS = [
  'heart_circulation',
  'kidney_urinary',
  'blood_iron',
  'blood_sugar_metabolism',
  'other_unmapped',
];

const RIGHT_CATEGORY_IDS = [
  'thyroid_health',
  'liver_health',
  'immunity_inflammation',
  'vitamins_nutrition',
];

const AREA_WIDTHS = {
  heart_circulation: 152,
  kidney_urinary: 178,
  blood_iron: 128,
  blood_sugar_metabolism: 168,
  other_unmapped: 156,
  thyroid_health: 128,
  liver_health: 132,
  immunity_inflammation: 172,
  vitamins_nutrition: 148,
};

const TITLE_LINES = {
  blood_iron: ['Blood &', 'Iron'],
  blood_sugar_metabolism: ['Blood Sugar &', 'Metabolism'],
  other_unmapped: ['Other Health', 'Results'],
  thyroid_health: ['Thyroid', 'Health'],
  liver_health: ['Liver', 'Health'],
  immunity_inflammation: ['Immunity &', 'Inflammation'],
  vitamins_nutrition: ['Vitamins &', 'Nutrition'],
};

const formatDisplayDate = (value) => {
  if (!value) {
    return '';
  }
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatMarkerValue = (value) => {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return String(value);
  }
  return Number.isInteger(numeric) ? String(numeric) : String(Math.round(numeric * 100) / 100);
};

const statusToTone = (status = '', riskHighlight = '') => {
  const key = String(status || '').toLowerCase();
  const risk = String(riskHighlight || '').toLowerCase();
  if (key.includes('needs_closer') || risk === 'very_high' || risk === 'high') {
    return 'high';
  }
  if (key.includes('worth_attention') || risk === 'increased' || risk === 'moderate') {
    return 'moderate';
  }
  if (key.includes('looking_good') || key.includes('healthy') || key.includes('optimal')) {
    return 'optimal';
  }
  return 'low';
};

const statusBadgeLabel = (category) => {
  const status = String(category?.status || '').toLowerCase();
  if (status.includes('needs_closer')) {
    return 'High';
  }
  if (status.includes('worth_attention')) {
    return 'Moderate';
  }
  if (status.includes('looking_good') || status.includes('healthy')) {
    return 'Optimal';
  }
  return category?.status_label || 'Low';
};

const markerTone = (finding = {}) => {
  const status = String(finding.status || '').toLowerCase();
  if (status.includes('risk_raised') || status.includes('below_range')) {
    return 'critical';
  }
  if (status.includes('above_range') || status.includes('outside')) {
    return 'caution';
  }
  return 'ok';
};

const splitTitleLines = (title = '') => {
  const cleaned = String(title).trim();
  if (!cleaned.includes('&') && !cleaned.includes(' ')) {
    return undefined;
  }
  if (cleaned.includes('&')) {
    const [left, right] = cleaned.split('&').map((part) => part.trim());
    return [`${left} &`, right];
  }
  const words = cleaned.split(/\s+/);
  if (words.length < 2) {
    return undefined;
  }
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
};

const mapCategoryChip = (category) => {
  if (!category?.id) {
    return null;
  }
  const titleLines = TITLE_LINES[category.id] || splitTitleLines(category.name);
  return {
    id: category.id,
    title: category.name || category.id,
    ...(titleLines ? { titleLines } : {}),
    status: statusBadgeLabel(category),
    tone: statusToTone(category.status, category.risk_highlight),
    width: AREA_WIDTHS[category.id],
  };
};

const buildTimeline = (finding) => {
  const points = [];
  if (finding.previous_value != null && finding.previous_on) {
    points.push({
      label: formatDisplayDate(finding.previous_on),
      value: formatMarkerValue(finding.previous_value),
      tone: 'ok',
    });
  }
  if (finding.previous_score != null && finding.previous_on && finding.value == null) {
    points.push({
      label: formatDisplayDate(finding.previous_on),
      value: formatMarkerValue(finding.previous_score),
      tone: 'ok',
    });
  }
  const latestValue = finding.value ?? finding.score;
  if (latestValue != null) {
    points.push({
      label: formatDisplayDate(finding.measured_on) || 'Latest',
      value: formatMarkerValue(latestValue),
      tone: markerTone(finding) === 'ok' ? 'ok' : 'alert',
    });
  }
  if (points.length === 0) {
    return [
      { label: 'Previous', value: '—', tone: 'ok' },
      { label: 'Latest', value: '—', tone: 'ok' },
    ];
  }
  return points.slice(-3);
};

const mapFindingToMarker = (finding) => {
  const education = finding?.education && typeof finding.education === 'object'
    ? finding.education
    : null;
  const definitionPoints = Array.isArray(education?.definition_points)
    ? education.definition_points.filter(Boolean)
    : [];
  const whatIsBullets = definitionPoints.length > 0
    ? definitionPoints
    : [
      education?.what_it_is || finding.explain || `${finding.name} is one of your health markers.`,
      finding.status_label ? `Current status: ${finding.status_label}.` : null,
      finding.classification ? `Classification: ${finding.classification}.` : null,
    ].filter(Boolean);

  const status = String(finding.status || '');
  // Only results marked by the report get high or low wording.
  const isFlagged = Boolean(finding.important);
  const direction = status.includes('below') ? 'low' : 'high';
  let meaningSource = finding.explain || '';
  if (isFlagged) {
    meaningSource = (direction === 'low' ? education?.if_low : education?.if_high) || meaningSource;
  }
  const factors = isFlagged && Array.isArray(education?.factors) ? education.factors.filter(Boolean) : [];
  const actions = isFlagged && Array.isArray(education?.actions) ? education.actions.filter(Boolean) : [];
  const questions = Array.isArray(education?.questions) ? education.questions.filter(Boolean) : [];

  return {
    id: finding.id,
    name: finding.name || 'Marker',
    status: finding.status_label || finding.status || '—',
    value: formatMarkerValue(finding.value ?? finding.score),
    unit: finding.unit || (finding.score != null ? 'score' : ''),
    tone: markerTone(finding),
    detail: {
      whatIsTitle: education?.name ? `What is ${education.name}?` : `What is ${finding.name}?`,
      whatIsBullets,
      timelineTitle: `Your ${finding.name} levels over time`,
      timelineUnit: finding.unit || '',
      timelineStatus: finding.status_label || finding.status || '',
      timeline: buildTimeline(finding),
      meaningTitle: 'What your results mean?',
      meaningParts: meaningSource
        ? [{ text: meaningSource }]
        : [{ text: finding.explain || 'Your latest results help explain this part of your health.' }],
      limitAvoid: factors.slice(0, 4),
      prefer: actions.slice(0, 4),
      explain: {
        userPrompt: isFlagged
          ? (questions[0] || `Why is my ${finding.name} ${direction}?`)
          : `What does my ${finding.name} result mean?`,
        summaryParts: [
          { text: `Your ${finding.name} is `, muted: true },
          { text: finding.status_label || direction, bold: true },
          {
            text: finding.measured_on
              ? ` on ${formatDisplayDate(finding.measured_on)}.`
              : '.',
            muted: true,
          },
        ],
        steps: factors.slice(0, 3).map((factor) => ({
          title: factor,
          body: education?.common_factors || finding.explain || 'This factor can influence your result.',
        })),
        nextStepsTitle: 'Next Steps you can take',
        nextSteps: actions.length > 0
          ? actions.slice(0, 3)
          : [
            education?.next_step,
            education?.limitations,
            'Discuss these results with your doctor if you have questions.',
          ].filter(Boolean),
        closing: education?.limitations
          || 'I can help you prepare questions for your doctor or explain the specific tests if you want.',
      },
    },
  };
};

export const mapHealthExplanationCategoryDetail = (view, areaId) => {
  const category = view?.categories?.[areaId]
    || (Array.isArray(view?.overview?.categories)
      ? view.overview.categories.find((item) => item.id === areaId)
      : null);
  if (!category) {
    return null;
  }

  // `important_findings` is capped at three, which can hide an out of range result.
  // `findings` is the full list for the area, so use it whenever it is available.
  const allFindings = Array.isArray(category.findings) ? category.findings : [];
  const outOfRange = allFindings.filter((item) => item.important);
  const findings = outOfRange.length > 0
    ? outOfRange
    : (Array.isArray(category.important_findings) ? category.important_findings : []);
  const shownIds = new Set(findings.map((item) => item.id));
  const otherResults = allFindings.filter((item) => (
    item.source_type === 'measured'
    && item.status !== 'no_value'
    && !shownIds.has(item.id)
  ));

  const suggestions = Array.isArray(view?.suggested_questions?.[areaId])
    ? view.suggested_questions[areaId]
    : (Array.isArray(category.follow_ups) ? category.follow_ups : []);

  const bullets = [
    category.description,
    category.summary,
    category.count_line,
  ].filter(Boolean);

  return {
    id: category.id,
    title: category.name,
    userPrompt: category.primary_action?.question || `Tell me more about ${category.name}.`,
    bullets: bullets.length > 0 ? bullets : [category.name],
    markers: findings.map(mapFindingToMarker),
    otherMarkers: otherResults.map(mapFindingToMarker),
    suggestions: suggestions.length > 0 ? suggestions : CURA_HEALTH_BODY_DEMO.suggestions,
  };
};

export const mapHealthExplanationToBodyView = (view) => {
  if (!view || typeof view !== 'object') {
    return CURA_HEALTH_BODY_DEMO;
  }

  const overviewCategories = Array.isArray(view.overview?.categories)
    ? view.overview.categories
    : Object.values(view.categories || {});
  const byId = new Map(overviewCategories.map((item) => [item.id, item]));

  const leftAreas = LEFT_CATEGORY_IDS
    .map((id) => mapCategoryChip(byId.get(id)))
    .filter(Boolean);
  const rightAreas = RIGHT_CATEGORY_IDS
    .map((id) => mapCategoryChip(byId.get(id)))
    .filter(Boolean);

  const remaining = overviewCategories
    .filter((item) => !LEFT_CATEGORY_IDS.includes(item.id) && !RIGHT_CATEGORY_IDS.includes(item.id))
    .map(mapCategoryChip)
    .filter(Boolean);

  const metabolic = view.metabolic_age_insight || {};
  const actualAge = Number(metabolic.actual_age_years);
  const bioAge = Number(metabolic.metabolic_age_years ?? view.metabolic_age);
  const ageDeltaYears = Number.isFinite(Number(metabolic.difference_years))
    ? Math.abs(Number(metabolic.difference_years))
    : (Number.isFinite(actualAge) && Number.isFinite(bioAge) ? Math.abs(actualAge - bioAge) : CURA_HEALTH_BODY_DEMO.ageDeltaYears);

  const suggestionPool = [
    view.overview?.overall_question,
    ...(Array.isArray(view.overview?.priorities)
      ? view.overview.priorities.map((item) => item.title)
      : []),
    ...Object.values(view.suggested_questions || {}).flat(),
  ]
    .map((item) => String(item || '').trim())
    .filter(Boolean);

  const uniqueSuggestions = [...new Set(suggestionPool)].slice(0, 4);

  return {
    userPrompt: view.overview?.overall_question || CURA_HEALTH_BODY_DEMO.userPrompt,
    actualAge: Number.isFinite(actualAge) ? actualAge : CURA_HEALTH_BODY_DEMO.actualAge,
    bioAge: Number.isFinite(bioAge) ? bioAge : CURA_HEALTH_BODY_DEMO.bioAge,
    ageDeltaYears,
    ageComparison: metabolic.comparison || '',
    assessmentDate: formatDisplayDate(view.latest_bio_ai_date) || CURA_HEALTH_BODY_DEMO.assessmentDate,
    snapshotDate: formatDisplayDate(view.latest_blood_date) || CURA_HEALTH_BODY_DEMO.snapshotDate,
    opening: view.overview?.opening || '',
    leftAreas: leftAreas.length > 0 ? leftAreas : CURA_HEALTH_BODY_DEMO.leftAreas,
    rightAreas: rightAreas.length > 0
      ? [...rightAreas, ...remaining]
      : CURA_HEALTH_BODY_DEMO.rightAreas,
    suggestions: uniqueSuggestions.length > 0
      ? uniqueSuggestions
      : CURA_HEALTH_BODY_DEMO.suggestions,
  };
};
