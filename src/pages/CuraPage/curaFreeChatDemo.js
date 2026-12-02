const DEFAULT_SUGGESTIONS = [
  'How is my recovery?',
  'What needs attention?',
  'Which conditions have worsened over time?',
  'What is improving?',
];

/** Figma demo — simple text reply (node 9509:18977) */
export const CURA_FREE_CHAT_SIMPLE_DEMO = {
  type: 'text',
  paragraphs: [
    [
      { text: 'Eat a ' },
      { text: 'balanced diet', bold: true },
      { text: ', stay ' },
      { text: 'physically active', bold: true },
      { text: ', and aim for ' },
      { text: '7–9 hours of sleep', bold: true },
      { text: ' each night.' },
    ],
    [
      { text: 'Stay ' },
      { text: 'hydrated, manage stress,', bold: true },
      { text: ' and get ' },
      { text: 'regular health checkups', bold: true },
      { text: ' to identify potential risks early.' },
    ],
  ],
  suggestions: DEFAULT_SUGGESTIONS,
};

/** Figma demo — text + numbered steps (node 9509:18877) */
export const CURA_FREE_CHAT_STEPS_DEMO = {
  type: 'steps',
  intro: [
    { text: 'Insulin resistance', bold: true },
    {
      text: " is a condition where the body's cells do not respond properly to insulin, making it harder to manage blood glucose levels.",
    },
  ],
  steps: [
    {
      id: 'step-1',
      title: 'What normally happens?',
      body: 'The pancreas releases insulin, which helps glucose move from the blood into cells for energy.',
    },
    {
      id: 'step-2',
      title: 'What changes with insulin resistance?',
      body: 'Cells respond less effectively to insulin, so the body may need to produce more insulin to help regulate blood sugar.',
    },
    {
      id: 'step-3',
      title: 'Why does it matter?',
      body: 'Over time, blood sugar may rise, increasing the risk of prediabetes and type 2 diabetes, as well as other metabolic conditions.',
    },
  ],
  suggestions: DEFAULT_SUGGESTIONS,
};

const looksLikeStepsQuery = (text) => {
  const value = String(text || '').toLowerCase();
  return (
    value.includes('insulin')
    || value.includes('resistance')
    || value.includes('explain')
    || value.includes('how does')
    || value.includes('what is')
  );
};

const looksLikeSimpleQuery = (text) => {
  const value = String(text || '').toLowerCase();
  return (
    value.includes('improve')
    || value.includes('overall health')
    || value.includes('recovery')
    || value.includes('attention')
    || value.includes('improving')
    || value.includes('worsened')
  );
};

export const buildCuraFreeChatReply = (userText, exchangeIndex = 0) => {
  if (looksLikeStepsQuery(userText) && !looksLikeSimpleQuery(userText)) {
    return { ...CURA_FREE_CHAT_STEPS_DEMO };
  }
  if (looksLikeSimpleQuery(userText)) {
    return { ...CURA_FREE_CHAT_SIMPLE_DEMO };
  }
  return exchangeIndex % 2 === 1
    ? { ...CURA_FREE_CHAT_STEPS_DEMO }
    : { ...CURA_FREE_CHAT_SIMPLE_DEMO };
};
