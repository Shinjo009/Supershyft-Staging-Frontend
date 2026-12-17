/**
 * What to say while CURA works on an answer. CURA reports its real stage, so each line matches what
 * it is doing at that moment. A long stage moves through its own lines so the wait never looks stuck.
 */
const START = ['Let me look into this for you'];

const STAGE_LINES = {
  REQUEST_RECEIVED: START,
  PLANNING: START,
  FETCHING_PERSONAL_DATA: ['Looking at your health results'],
  FETCHING_BLOOD_DATA: ['Going through your blood results'],
  FETCHING_BIOAI_DATA: ['Going through your Bio-AI results'],
  FETCHING_QUESTIONNAIRE: ['Thinking about your daily habits'],
  FETCHING_HISTORY: ['Looking back at your earlier results'],
  READING_DOCUMENT: ['Reading your report'],
  RETRIEVING_DOCUMENT_SECTION: ['Finding the part you asked about'],
  CHECKING_MEDICAL_EVIDENCE: ['Looking up trusted health information for you'],
  COMPARING_RESULTS: ['Comparing your results'],
  ANALYZING_TRENDS: ['Seeing how your health has changed'],
  PERSONALIZING: ['Connecting your results with your lifestyle'],
  REASONING: [
    'Finding what matters most for you',
    'Putting it in simple words for you',
    'Writing your personal answer',
  ],
  CHECKING_SAFETY: ['Reading it once more for you', 'Your answer is almost here'],
  COMPOSING_RESPONSE: ['Your answer is almost here'],
};

/** Stays on the last line of a stage, so a long wait never loops back to an earlier step. */
export const thinkingLine = (stage, step = 0) => {
  const lines = STAGE_LINES[stage] || START;
  return lines[Math.min(step, lines.length - 1)];
};

export const stageOf = (payload) => {
  const stage = String(payload?.stage || '').toUpperCase();
  return STAGE_LINES[stage] ? stage : '';
};
