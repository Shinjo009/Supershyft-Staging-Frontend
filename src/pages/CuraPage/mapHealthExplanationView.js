import { getRiskBand } from './curaRiskBands';

export const HEALTH_BODY_PROMPT = 'Help me understand my health better.';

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

// An earlier result is judged against the same lab range. Without one, its dot stays neutral.
const previousTone = ({ previous_value: value, reference_low: low, reference_high: high }) => {
  const hasLow = low !== null && low !== undefined;
  const hasHigh = high !== null && high !== undefined;
  if (!hasLow && !hasHigh) {
    return 'unknown';
  }
  return (hasLow && value < low) || (hasHigh && value > high) ? 'outside' : 'ok';
};

const buildTimeline = (finding) => {
  const points = [];
  if (finding.previous_value != null && finding.previous_on) {
    points.push({
      label: formatDisplayDate(finding.previous_on),
      value: formatMarkerValue(finding.previous_value),
      tone: previousTone(finding),
    });
  }
  if (finding.previous_score != null && finding.previous_on && finding.value == null) {
    points.push({
      label: formatDisplayDate(finding.previous_on),
      value: formatMarkerValue(finding.previous_score),
      tone: `band-${getRiskBand(finding.previous_score)?.key || 'unknown'}`,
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

const textList = (value) => (Array.isArray(value) ? value : [value])
  .map((item) => String(item || '').trim())
  .filter(Boolean);

const formatLabRange = ({ reference_low: low, reference_high: high, unit }) => {
  const hasLow = low !== null && low !== undefined;
  const hasHigh = high !== null && high !== undefined;
  const suffix = unit ? ` ${unit}` : '';
  if (hasLow && hasHigh) {
    return `Lab range: ${formatMarkerValue(low)} to ${formatMarkerValue(high)}${suffix}`;
  }
  if (hasHigh) {
    return `Lab range: up to ${formatMarkerValue(high)}${suffix}`;
  }
  if (hasLow) {
    return `Lab range: ${formatMarkerValue(low)}${suffix} or more`;
  }
  return '';
};

const mapFindingToMarker = (finding) => {
  const education = finding?.education && typeof finding.education === 'object'
    ? finding.education
    : null;
  const isPredicted = finding.source_type === 'predicted_risk';
  const bioAi = isPredicted && education?.bio_ai_expanded ? education.bio_ai_expanded : null;
  const statusText = finding.status_label || finding.status || '—';
  // The Predicted tag already says this, so the status only needs the level.
  const displayStatus = isPredicted
    ? statusText.replace(/\s*·?\s*predicted risk$/i, ' risk')
    : statusText;
  const definitionPoints = textList(education?.definition_points);
  const whatIsBullets = definitionPoints.length > 0
    ? definitionPoints
    : textList(
      bioAi?.short_description
      || education?.what_it_is
      || finding.explain
      || `${finding.name} is one of your health markers.`,
    );

  const status = String(finding.status || '');
  // Only results marked by the report get high or low wording.
  const isFlagged = Boolean(finding.important);
  const direction = status.includes('below') ? 'low' : 'high';
  const directionText = direction === 'low' ? education?.if_low : education?.if_high;
  // The report library writes `next_step` for a result inside the range, so it is only true there.
  const inRangeText = finding.status === 'within_range' ? education?.next_step : '';
  let meaning = textList((isFlagged && directionText) || inRangeText || finding.explain);
  if (bioAi) {
    meaning = [
      ...textList(bioAi.risk_band_text || bioAi.risk_band_limitation),
      ...textList(bioAi.risk_meaning),
    ];
  }
  // These are things that can change a result, not things to avoid: they include age, family
  // history and activity. A prediction keeps its note that CURA cannot tell which ones apply.
  const factors = isFlagged || isPredicted ? textList(education?.factors) : [];
  const actions = isFlagged && Array.isArray(education?.actions) ? education.actions.filter(Boolean) : [];

  return {
    id: finding.id,
    name: finding.name || 'Marker',
    status: displayStatus,
    isPredicted,
    date: formatDisplayDate(finding.measured_on),
    score: isPredicted ? finding.score ?? null : null,
    riskBand: isPredicted ? getRiskBand(finding.score, finding.classification) : null,
    value: formatMarkerValue(finding.value ?? finding.score),
    unit: finding.unit || (finding.score != null ? 'out of 100' : ''),
    tone: markerTone(finding),
    detail: {
      whatIsTitle: bioAi?.definition_question || `What is ${education?.name || finding.name}?`,
      whatIsBullets,
      whyItMatters: isPredicted ? [] : textList(education?.why_it_matters),
      timelineTitle: `Your ${finding.name} ${isPredicted ? 'score' : 'levels'} over time`,
      timelineUnit: isPredicted ? 'out of 100' : finding.unit || '',
      timelineStatus: displayStatus,
      timeline: buildTimeline(finding),
      labRange: isPredicted ? '' : formatLabRange(finding),
      meaningTitle: bioAi?.risk_heading || 'What does my result mean?',
      meaning: meaning.length > 0
        ? meaning
        : ['Your latest results help explain this part of your health.'],
      factorsTitle: bioAi?.influence_heading || 'What can affect this result?',
      factors,
      factorsNote: bioAi?.influencing_factors_note || '',
      limitsTitle: bioAi?.diagnosis_question || 'Good to know',
      limits: bioAi
        ? [...textList(bioAi.clinical_limitations), ...textList(bioAi.shared_note)]
        : textList(education?.limitations),
      explain: {
        // The card already holds the rest of the text, so this only opens when there are steps to add.
        available: !isPredicted && actions.length > 0,
        userPrompt: `What can I do about my ${finding.name}?`,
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
        })),
        nextStepsTitle: 'Next Steps you can take',
        nextSteps: actions.length > 0
          ? actions.slice(0, 3)
          : [
            inRangeText,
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
    // How the results fit together. The same sentence can arrive in both fields.
    fitTogether: [...new Set([
      ...textList(category.insight),
      ...(Array.isArray(category.relationships)
        ? category.relationships.flatMap((item) => textList(item.interpretation))
        : []),
      ...textList(category.interpretation),
      ...textList(category.caveat),
    ])],
    nextSteps: (Array.isArray(category.actions) ? category.actions : [])
      .filter((item) => item?.title)
      .map((item) => ({ title: item.title, detail: item.detail || '' })),
    about: String(category.about || '').trim(),
    markers: findings.map(mapFindingToMarker),
    otherMarkers: otherResults.map(mapFindingToMarker),
    suggestions,
  };
};

const toAge = (value) => {
  const age = Number(value);
  return value !== null && value !== undefined && Number.isFinite(age) ? age : null;
};

/**
 * Builds the My Health & Body overview from the user's own report.
 * Anything the report does not provide stays empty. Sample values must never be used here,
 * because the user would read them as their own results.
 */
export const mapHealthExplanationToBodyView = (view) => {
  const source = view && typeof view === 'object' ? view : {};
  const overviewCategories = Array.isArray(source.overview?.categories)
    ? source.overview.categories
    : Object.values(source.categories || {});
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

  const metabolic = source.metabolic_age_insight || {};
  const actualAge = toAge(metabolic.actual_age_years);
  const bioAge = toAge(metabolic.metabolic_age_years ?? source.metabolic_age);

  const suggestionPool = [
    source.overview?.overall_question,
    ...(Array.isArray(source.overview?.priorities)
      ? source.overview.priorities.map((item) => item.title)
      : []),
    ...Object.values(source.suggested_questions || {}).flat(),
  ]
    .map((item) => String(item || '').trim())
    .filter(Boolean);

  return {
    userPrompt: source.overview?.overall_question || HEALTH_BODY_PROMPT,
    hasResults: overviewCategories.length > 0,
    hasAges: actualAge !== null && bioAge !== null,
    actualAge,
    bioAge,
    ageComparison: metabolic.comparison || '',
    assessmentDate: formatDisplayDate(source.latest_bio_ai_date),
    snapshotDate: formatDisplayDate(source.latest_blood_date),
    opening: source.overview?.opening || '',
    leftAreas,
    rightAreas: [...rightAreas, ...remaining],
    suggestions: [...new Set(suggestionPool)].slice(0, 4),
  };
};
