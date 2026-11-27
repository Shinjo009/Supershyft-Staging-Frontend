export const normalizeCuraGender = (gender) => {
  const value = String(gender || '').trim().toLowerCase();
  if (!value) {
    return 'female';
  }
  if (value.startsWith('f') || value.includes('woman') || value === 'female') {
    return 'female';
  }
  if (value.startsWith('m') || value.includes('man') || value === 'male') {
    return 'male';
  }
  return 'female';
};

const RISK_TONES = {
  optimal: {
    key: 'optimal',
    label: 'Optimal',
    border: 'rgba(20, 184, 166, 0.5)',
    badgeBg: 'rgba(20, 184, 166, 0.2)',
    badgeBorder: 'rgba(20, 184, 166, 0.4)',
    badgeColor: '#0aff99',
    shadow: 'rgba(4, 47, 46, 0.4)',
  },
  moderate: {
    key: 'moderate',
    label: 'Moderate',
    border: 'rgba(245, 144, 11, 0.5)',
    badgeBg: 'rgba(245, 158, 11, 0.2)',
    badgeBorder: 'rgba(245, 158, 11, 0.4)',
    badgeColor: '#f5900b',
    shadow: 'rgba(69, 26, 3, 0.4)',
  },
  low: {
    key: 'low',
    label: 'Low',
    border: 'rgba(247, 222, 48, 0.5)',
    badgeBg: 'rgba(247, 222, 48, 0.2)',
    badgeBorder: 'rgba(247, 222, 48, 0.4)',
    badgeColor: '#f7de30',
    shadow: 'rgba(30, 27, 75, 0.4)',
  },
  high: {
    key: 'high',
    label: 'High',
    border: 'rgba(236, 72, 75, 0.5)',
    badgeBg: 'rgba(236, 72, 75, 0.2)',
    badgeBorder: 'rgba(236, 72, 75, 0.4)',
    badgeColor: '#ff6c6e',
    shadow: 'rgba(76, 5, 25, 0.4)',
  },
};

const card = (id, title, score, toneKey) => ({
  id,
  title,
  score,
  tone: RISK_TONES[toneKey] || RISK_TONES.low,
});

/** Figma demo — female Bio-AI (node 9509:19423) */
export const CURA_BIO_AI_DEMO_FEMALE = {
  overallScore: 72,
  overallLabel: 'Moderate Risk',
  snapshotDate: '08 Aug 2026',
  leftCards: [
    card('ox-stress', 'Oxidative Stress', 20, 'optimal'),
    card('cardiac', 'Cardiac Health', 62, 'moderate'),
    card('pcos', 'PCOS/PCOD', 44, 'low'),
    card('dyslipidemia', 'Dyslipidemia', 84, 'high'),
    card('hypertension', 'Hypertension', 69, 'moderate'),
  ],
  rightCards: [
    card('thyroid', 'Thyroid Health', 44, 'low'),
    card('nafld', 'NAFLD', 38, 'low'),
    card('metabolic', 'Metabolic Syndrome', 38, 'low'),
    card('diabetes', 'Type 2 Diabetes', 94, 'high'),
    card('obesity', 'Obesity', 39, 'low'),
  ],
  summaryParts: [
    { text: 'Your Bio-AI report highlights higher estimated risk in ' },
    { text: 'blood-fat health', bold: true },
    { text: ' and ' },
    { text: 'Type 2 diabetes', bold: true },
    { text: ', alongside increased scores in metabolic and cardiovascular-related areas.' },
  ],
};

/** Figma demo — male Bio-AI (node 9509:19232) */
export const CURA_BIO_AI_DEMO_MALE = {
  overallScore: 72,
  overallLabel: 'Moderate Risk',
  snapshotDate: '08 Aug 2026',
  leftCards: [
    card('ox-stress', 'Oxidative Stress', 20, 'optimal'),
    card('cardiac', 'Cardiac Health', 62, 'moderate'),
    card('metabolic', 'Metabolic Syndrome', 38, 'low'),
    card('dyslipidemia', 'Dyslipidemia', 84, 'high'),
    card('hypertension', 'Hypertension', 69, 'moderate'),
  ],
  rightCards: [
    card('thyroid', 'Thyroid Health', 44, 'low'),
    card('nafld', 'NAFLD', 38, 'low'),
    card('diabetes', 'Type 2 Diabetes', 94, 'high'),
    card('obesity', 'Obesity', 39, 'low'),
  ],
  summaryParts: [
    { text: 'Your Bio-AI report highlights higher estimated risk in ' },
    { text: 'blood-fat health', bold: true },
    { text: ' and ' },
    { text: 'Type 2 diabetes', bold: true },
    { text: ', alongside increased scores in metabolic and cardiovascular-related areas.' },
  ],
};

export const getCuraBioAiDemoSummary = (gender) => (
  normalizeCuraGender(gender) === 'male'
    ? CURA_BIO_AI_DEMO_MALE
    : CURA_BIO_AI_DEMO_FEMALE
);
