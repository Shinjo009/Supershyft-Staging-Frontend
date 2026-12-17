/**
 * The four lines shown while CURA works on an answer. CURA reports its real stage, and each stage
 * belongs to one line, so a line never claims something CURA is not doing.
 */
export const THINKING_LINES = [
  'Let me look into this for you',
  'Going through your health records',
  'Finding what matters most for you',
  'Putting it in simple words for you',
];

const LINE_OF_STAGE = {
  REQUEST_RECEIVED: 0,
  PLANNING: 0,
  // Only these read the person's own data.
  FETCHING_PERSONAL_DATA: 1,
  FETCHING_BLOOD_DATA: 1,
  FETCHING_BIOAI_DATA: 1,
  FETCHING_QUESTIONNAIRE: 1,
  FETCHING_HISTORY: 1,
  READING_DOCUMENT: 1,
  RETRIEVING_DOCUMENT_SECTION: 1,
  CHECKING_MEDICAL_EVIDENCE: 2,
  COMPARING_RESULTS: 2,
  ANALYZING_TRENDS: 2,
  PERSONALIZING: 2,
  REASONING: 2,
  CHECKING_SAFETY: 3,
  COMPOSING_RESPONSE: 3,
};

export const lineForStage = (stage) => LINE_OF_STAGE[stage] ?? 0;

/** CURA works out and writes the answer in one long stage, so that stage moves on to the last line. */
export const isWritingStage = (stage) => stage === 'REASONING';

export const stageOf = (payload) => {
  const stage = String(payload?.stage || '').toUpperCase();
  return stage in LINE_OF_STAGE ? stage : '';
};
