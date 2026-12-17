import { parseCuraReplyMarkdown, parseInlineMarkdown } from './curaReplyMarkdown';

/**
 * What the Better Nutrition card asks CURA. The wording matters: CURA reads this as a food question
 * about the member's own results, so check the answer again before changing it.
 */
export const NUTRITION_PROMPT = 'Based on my health results and eating habits, how can I eat better?';

const toRichParts = (value) => {
  if (Array.isArray(value)) {
    return value.flatMap((part) => {
      if (typeof part === 'string') {
        return parseInlineMarkdown(part);
      }
      if (part && typeof part === 'object' && part.bold) {
        return [{ text: String(part?.text ?? ''), bold: true }];
      }
      return parseInlineMarkdown(part?.text ?? '');
    });
  }
  if (value == null) {
    return [];
  }
  return parseInlineMarkdown(value);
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
 * - steps + intro     → Figma 9509:18877
 * - text / paragraphs → Figma 9509:18977
 * - structured        → Figma 9745:27692
 */
export const normalizeCuraNutritionReply = (payload = {}) => {
  const suggestions = Array.isArray(payload.suggestions)
    ? payload.suggestions
    : [];
  const streaming = Boolean(payload.streaming);

  const explicitSteps = toSteps(payload.steps || payload.points || payload.bullets);
  if (explicitSteps.length > 0 || payload.type === 'steps') {
    if (explicitSteps.length > 0) {
      return {
        type: 'steps',
        intro: toRichParts(payload.intro || payload.summary || payload.title || ''),
        steps: explicitSteps,
        nextStepsTitle: String(payload.nextStepsTitle || ''),
        nextSteps: Array.isArray(payload.nextSteps) ? payload.nextSteps : [],
        closing: toRichParts(payload.closing || ''),
        paragraphs: [],
        suggestions,
        streaming,
      };
    }
  }

  if (payload.type === 'structured') {
    return {
      type: 'structured',
      intro: toRichParts(payload.intro || ''),
      steps: toSteps(payload.steps),
      nextStepsTitle: String(payload.nextStepsTitle || 'Next Steps you can take'),
      nextSteps: Array.isArray(payload.nextSteps) ? payload.nextSteps : [],
      closing: toRichParts(payload.closing || ''),
      paragraphs: [],
      suggestions,
      streaming,
    };
  }

  const rawText = payload.text != null
    ? String(payload.text)
    : payload.body != null
      ? String(payload.body)
      : '';

  if (Array.isArray(payload.paragraphs) || Array.isArray(payload.texts)) {
    return {
      type: 'text',
      paragraphs: toParagraphs(payload.paragraphs || payload.texts || []),
      intro: [],
      steps: [],
      nextStepsTitle: '',
      nextSteps: [],
      closing: [],
      suggestions,
      streaming,
    };
  }

  if (rawText || streaming || payload.type === 'text') {
    const parsed = parseCuraReplyMarkdown(rawText, { streaming });
    return {
      ...parsed,
      suggestions,
      streaming,
      paragraphs: parsed.paragraphs?.length
        ? parsed.paragraphs
        : (parsed.type === 'text' ? [[{ text: '' }]] : []),
    };
  }

  // Nothing to show yet. Never fill the gap with sample text.
  return {
    type: 'text',
    paragraphs: [],
    intro: [],
    steps: [],
    nextStepsTitle: '',
    nextSteps: [],
    closing: [],
    suggestions,
    streaming,
  };
};
