import {
  CURA_FREE_CHAT_SIMPLE_DEMO,
  CURA_FREE_CHAT_STEPS_DEMO,
  buildCuraFreeChatReply,
} from './curaFreeChatDemo';

const DEFAULT_SUGGESTIONS = [
  'How is my recovery?',
  'What needs attention?',
  'Which conditions have worsened over time?',
  'What is improving?',
];

const toRichParts = (value) => {
  if (Array.isArray(value)) {
    return value.map((part) => (
      typeof part === 'string'
        ? { text: part }
        : {
          text: String(part?.text ?? ''),
          bold: Boolean(part?.bold),
        }
    ));
  }
  if (value == null) {
    return [];
  }
  return [{ text: String(value) }];
};

const toParagraphs = (value) => {
  if (!Array.isArray(value) || value.length === 0) {
    return [];
  }
  if (Array.isArray(value[0]) || (value[0] && typeof value[0] === 'object' && 'text' in value[0])) {
    const looksLikeSingleParagraphParts = value.every(
      (item) => typeof item === 'string' || (item && typeof item === 'object' && 'text' in item),
    );
    if (looksLikeSingleParagraphParts && !Array.isArray(value[0])) {
      return [toRichParts(value)];
    }
  }
  return value.map((paragraph) => toRichParts(paragraph));
};

const toSteps = (steps) => (
  (Array.isArray(steps) ? steps : [])
    .map((step, index) => ({
      id: step?.id || `step-${index + 1}`,
      title: String(step?.title || step?.heading || `Step ${index + 1}`),
      body: String(step?.body || step?.description || step?.text || ''),
    }))
    .filter((step) => step.title || step.body)
);

/**
 * Normalize backend / API nutrition reply payloads into UI shapes:
 * - steps + intro  → Figma 9509:18877
 * - text / paragraphs only → Figma 9509:18977
 */
export const normalizeCuraNutritionReply = (payload = {}) => {
  const suggestions = Array.isArray(payload.suggestions) && payload.suggestions.length > 0
    ? payload.suggestions
    : DEFAULT_SUGGESTIONS;

  const steps = toSteps(payload.steps || payload.points || payload.bullets);
  const hasSteps = steps.length > 0 || payload.type === 'steps';

  if (hasSteps && steps.length > 0) {
    return {
      type: 'steps',
      intro: toRichParts(payload.intro || payload.summary || payload.title || ''),
      steps,
      suggestions,
    };
  }

  const paragraphs = toParagraphs(
    payload.paragraphs
    || payload.texts
    || (payload.text != null ? [payload.text] : null)
    || (payload.body != null ? [payload.body] : null)
    || [],
  );

  if (paragraphs.length > 0) {
    return {
      type: 'text',
      paragraphs,
      suggestions,
    };
  }

  if (payload.type === 'steps') {
    return {
      ...CURA_FREE_CHAT_STEPS_DEMO,
      suggestions,
    };
  }

  return {
    ...CURA_FREE_CHAT_SIMPLE_DEMO,
    suggestions,
  };
};

/** Figma 9509:18877 — Better Nutrition with intro + numbered points */
export const CURA_NUTRITION_STEPS_DEMO = {
  userPrompt: 'What is insulin resistance?',
  reply: normalizeCuraNutritionReply({
    type: 'steps',
    intro: CURA_FREE_CHAT_STEPS_DEMO.intro,
    steps: CURA_FREE_CHAT_STEPS_DEMO.steps,
    suggestions: DEFAULT_SUGGESTIONS,
  }),
};

/** Figma 9509:18977 — Better Nutrition text-only reply */
export const CURA_NUTRITION_TEXT_DEMO = {
  userPrompt: 'How can I improve my overall health?',
  reply: normalizeCuraNutritionReply({
    type: 'text',
    paragraphs: CURA_FREE_CHAT_SIMPLE_DEMO.paragraphs,
    suggestions: DEFAULT_SUGGESTIONS,
  }),
};

/** Landing exchange when opening Better Nutrition from home */
export const CURA_NUTRITION_CHAT_DEMO = CURA_NUTRITION_STEPS_DEMO;

export const buildCuraNutritionReply = (userText, exchangeIndex = 0) => (
  normalizeCuraNutritionReply(buildCuraFreeChatReply(userText, exchangeIndex))
);

export const buildCuraNutritionSeedMessages = () => {
  const stamp = Date.now();
  return [
    {
      id: `nutrition-user-${stamp}`,
      role: 'user',
      text: CURA_NUTRITION_CHAT_DEMO.userPrompt,
    },
    {
      id: `nutrition-bot-${stamp + 1}`,
      role: 'assistant',
      reply: CURA_NUTRITION_CHAT_DEMO.reply,
    },
  ];
};

/** Kept for any older imports that still expect the blueprint object */
export const CURA_NUTRITION_DEMO = {
  title: 'Your Nutrition Blueprint',
  subtitle:
    "Based on your health profile and latest blood report, here's the ideal balance of food groups to support your energy, metabolism and long-term health.",
  recommended: [],
  limitAvoid: [],
};
