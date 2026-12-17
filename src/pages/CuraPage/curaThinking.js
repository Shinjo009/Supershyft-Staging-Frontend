/**
 * What to say while CURA works on an answer. CURA reports its real stage, so each line matches what
 * it is doing at that moment. A long stage moves through its own lines so the wait never looks stuck.
 */
const START = ['Understanding your question'];

const STAGE_LINES = {
  REQUEST_RECEIVED: START,
  PLANNING: START,
  FETCHING_PERSONAL_DATA: ['Reviewing your health data'],
  FETCHING_BLOOD_DATA: ['Reading your blood results'],
  FETCHING_BIOAI_DATA: ['Reviewing your Bio-AI results'],
  FETCHING_QUESTIONNAIRE: ['Looking at your habits and lifestyle'],
  FETCHING_HISTORY: ['Looking through your previous results'],
  READING_DOCUMENT: ['Reading your report'],
  RETRIEVING_DOCUMENT_SECTION: ['Finding the right part of your report'],
  CHECKING_MEDICAL_EVIDENCE: ['Checking trusted health information'],
  COMPARING_RESULTS: ['Comparing your results'],
  ANALYZING_TRENDS: ['Looking at what changed over time'],
  PERSONALIZING: ['Connecting your results and lifestyle'],
  REASONING: [
    'Working out what matters most',
    'Putting it in simple words',
    'Writing your answer',
  ],
  CHECKING_SAFETY: ['Adding the finishing touches', 'Almost ready'],
  COMPOSING_RESPONSE: ['Getting your answer ready'],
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
