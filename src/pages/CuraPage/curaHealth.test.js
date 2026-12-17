import {
  BROWSER_SPEECH_NOTICE, joinDraft, speechLanguage, startDictation,
} from './curaSpeech';
import { getErrorMessage } from '../../services/apiClient';
import { createReveal, revealSlice } from './curaReveal';
import { parseCuraReplyMarkdown } from './curaReplyMarkdown';
import { THINKING_LINES, lineForStage, stageOf } from './curaThinking';
import { NUTRITION_PROMPT, normalizeCuraNutritionReply } from './curaNutritionSummary';
import { getRiskBand } from './curaRiskBands';
import { buildHealthAreaContextRef, mergeHealthThread } from './curaHealthThread';
import { mapHealthExplanationCategoryDetail, mapHealthExplanationToBodyView } from './mapHealthExplanationView';

const finding = (id, name, status, extra = {}) => ({
  id,
  name,
  status,
  source_type: 'measured',
  status_label: status,
  important: ['above_range', 'below_range', 'critical'].includes(status),
  value: 1,
  ...extra,
});

describe('mergeHealthThread', () => {
  it('places an area opened after a chat below that chat', () => {
    const thread = mergeHealthThread(
      [{ id: 'liver', order: 1 }, { id: 'blood', order: 4 }],
      [{ id: 'question', order: 2 }, { id: 'answer', order: 3 }],
    );
    expect(thread.map((item) => item.entry.id)).toEqual(['liver', 'question', 'answer', 'blood']);
  });
});

describe('buildHealthAreaContextRef', () => {
  it('names the area only', () => {
    expect(buildHealthAreaContextRef('liver_health')).toEqual({
      type: 'bio_ai_report',
      source: 'supershyft',
      entry_point: 'health_area',
      category_id: 'liver_health',
    });
    expect(buildHealthAreaContextRef(undefined)).toBeNull();
  });
});

describe('mapHealthExplanationCategoryDetail', () => {
  const findings = [
    finding('1', 'Absolute Lymphocyte Count', 'above_range'),
    finding('2', 'Eosinophils', 'below_range'),
    finding('3', 'ESR', 'above_range'),
    finding('4', 'Hemoglobin', 'below_range'),
    finding('5', 'Iron Serum', 'below_range'),
    finding('6', 'Platelets', 'within_range', {
      explain: 'Platelets help stop bleeding.',
      education: { if_high: 'High wording', factors: ['A factor'] },
    }),
    finding('7', 'Ferritin', 'no_value', { value: null }),
  ];
  const view = {
    categories: {
      blood_iron: {
        id: 'blood_iron', name: 'Blood & Iron', findings, important_findings: findings.slice(0, 3),
      },
    },
  };

  it('shows every out of range result, not only the first three', () => {
    const detail = mapHealthExplanationCategoryDetail(view, 'blood_iron');
    expect(detail.markers.map((item) => item.name)).toEqual([
      'Absolute Lymphocyte Count', 'Eosinophils', 'ESR', 'Hemoglobin', 'Iron Serum',
    ]);
  });

  it('lists in range results separately, without high or low wording', () => {
    const { otherMarkers } = mapHealthExplanationCategoryDetail(view, 'blood_iron');
    expect(otherMarkers.map((item) => item.name)).toEqual(['Platelets']);
    expect(otherMarkers[0].detail.meaning).toEqual(['Platelets help stop bleeding.']);
    expect(otherMarkers[0].detail.factors).toEqual([]);
    expect(otherMarkers[0].detail.explain.available).toBe(false);
  });

  it('still uses the short list when the full list is missing', () => {
    const detail = mapHealthExplanationCategoryDetail(
      { overview: { categories: [{ id: 'x', name: 'X', important_findings: findings.slice(0, 1) }] } },
      'x',
    );
    expect(detail.markers).toHaveLength(1);
  });
});

describe('mapHealthExplanationToBodyView', () => {
  it.each([[null], [undefined], [{}]])('never fills in sample results for %p', (view) => {
    expect(mapHealthExplanationToBodyView(view)).toMatchObject({
      hasResults: false,
      hasAges: false,
      actualAge: null,
      bioAge: null,
      snapshotDate: '',
      leftAreas: [],
      rightAreas: [],
      suggestions: [],
    });
    expect(mapHealthExplanationCategoryDetail(view, 'thyroid_health')).toBeNull();
  });
});

describe('Bio-AI score scale', () => {
  it.each([[0, 'healthy'], [25, 'healthy'], [26, 'increased'], [30, 'increased'], [67, 'high'], [87, 'very-high'], [100, 'very-high']])(
    'puts %p in the %s band',
    (score, key) => expect(getRiskBand(score).key).toBe(key),
  );

  it('draws no scale when the score is missing or does not match the report label', () => {
    expect(getRiskBand(null)).toBeNull();
    expect(getRiskBand(140)).toBeNull();
    expect(getRiskBand(30, 'Very high')).toBeNull();
    expect(getRiskBand(30, 'Increased Risk').key).toBe('increased');
  });

  it('marks predictions and lab results apart', () => {
    const risk = {
      id: 'risk:heart', name: 'Heart Health', source_type: 'predicted_risk', status: 'risk_raised',
      status_label: 'Increased · predicted risk', classification: 'Increased', score: 30, important: true, measured_on: '2026-07-09',
    };
    const { markers } = mapHealthExplanationCategoryDetail({
      categories: { heart: { id: 'heart', name: 'Heart', findings: [risk, finding('1', 'LDL', 'above_range', { measured_on: '2026-12-10' })] } },
    }, 'heart');
    expect(markers[0]).toMatchObject({ isPredicted: true, status: 'Increased risk', unit: 'out of 100', date: '09 Jul 2026' });
    expect(markers[1]).toMatchObject({ isPredicted: false, riskBand: null, date: '10 Dec 2026' });
  });
});

describe('written content from the CURA response', () => {
  const same = 'They measure different things.';
  const view = {
    categories: {
      heart: {
        id: 'heart',
        name: 'Heart',
        about: 'The heart pumps blood.',
        interpretation: [same],
        relationships: [{ interpretation: 'Read these together.' }, { interpretation: same }],
        actions: [{ title: 'Review your results', detail: 'Talk to your doctor.' }],
        findings: [
          {
            id: 'risk:heart', name: 'Heart Health', source_type: 'predicted_risk', status: 'risk_raised',
            status_label: 'Increased · predicted risk', classification: 'Increased', score: 30, important: true,
            education: {
              name: 'Heart Health',
              factors: ['Smoking', 'How much you move during the day'],
              bio_ai_expanded: {
                definition_question: 'What is Heart Health?',
                short_description: 'How well your heart pumps.',
                risk_heading: 'What does my risk mean?',
                risk_band_text: 'You are in the increased group.',
                risk_meaning: ['Fat can build up.'],
                influence_heading: 'What can influence this risk?',
                influencing_factors_note: 'We do not know which apply to you.',
                diagnosis_question: 'Does this mean I have heart disease?',
                clinical_limitations: ['No.'],
                shared_note: 'This is not a diagnosis.',
              },
            },
          },
          finding('1', 'LDL', 'above_range', {
            unit: 'mg/dL', reference_low: 0, reference_high: 100,
            education: { name: 'LDL', if_high: 'High text.', next_step: 'LDL is within range.', why_it_matters: 'Why.', limitations: 'Limit.' },
          }),
        ],
      },
    },
  };
  const detail = mapHealthExplanationCategoryDetail(view, 'heart');

  it('keeps the area text and does not repeat a sentence', () => {
    expect(detail.fitTogether).toEqual(['Read these together.', same]);
    expect(detail.nextSteps).toEqual([{ title: 'Review your results', detail: 'Talk to your doctor.' }]);
    expect(detail.about).toBe('The heart pumps blood.');
  });

  it('keeps the risk text, including that it is not a diagnosis', () => {
    expect(detail.markers[0].detail).toMatchObject({
      whatIsBullets: ['How well your heart pumps.'],
      meaning: ['You are in the increased group.', 'Fat can build up.'],
      factorsTitle: 'What can influence this risk?',
      factorsNote: 'We do not know which apply to you.',
      limitsTitle: 'Does this mean I have heart disease?',
      limits: ['No.', 'This is not a diagnosis.'],
    });
  });

  it('keeps the lab text and never tells a high result it is within range', () => {
    const ldl = detail.markers[1].detail;
    expect(ldl).toMatchObject({
      meaning: ['High text.'], whyItMatters: ['Why.'], limits: ['Limit.'], labRange: 'Lab range: 0 to 100 mg/dL',
    });
    expect(JSON.stringify(ldl)).not.toContain('LDL is within range.');
  });

  it('judges an earlier result by the lab range instead of always showing green', () => {
    const toneFor = (extra) => mapHealthExplanationCategoryDetail({
      categories: { a: { id: 'a', name: 'A', findings: [finding('1', 'LDL', 'above_range', { value: 138, previous_on: '2026-07-09', ...extra })] } },
    }, 'a').markers[0].detail.timeline[0].tone;
    expect(toneFor({ previous_value: 142, reference_low: 0, reference_high: 100 })).toBe('outside');
    expect(toneFor({ previous_value: 90, reference_low: 0, reference_high: 100 })).toBe('ok');
    expect(toneFor({ previous_value: 90 })).toBe('unknown');
  });
});

describe('Better Nutrition', () => {
  it('asks CURA about the member, not a fixed sample question', () => {
    expect(NUTRITION_PROMPT).toBe('Based on my health results and eating habits, how can I eat better?');
  });

  it('never fills an empty reply with sample text or suggestions', () => {
    [{}, { type: 'steps' }, { type: 'text', text: '' }].forEach((payload) => {
      const reply = normalizeCuraNutritionReply(payload);
      expect(reply.suggestions).toEqual([]);
      expect(reply.steps).toEqual([]);
      expect(reply.paragraphs.flat().map((part) => part.text).join('')).toBe('');
    });
  });
});

describe('CURA reply layout', () => {
  const flat = (parts) => parts.map((part) => part.text).join('');

  it('turns headings and bullets into sections, with no raw markers left', () => {
    const reply = normalizeCuraNutritionReply({
      type: 'text',
      text: 'Eat **more** pulses.\n\n## Foods to include\n\n- Dal and chana\n- Whole grains\n\n## Foods to limit\n\n- Fried foods\n\nAsk your doctor before taking iron.',
    });
    expect(reply.type).toBe('sections');
    expect(reply.sections.map((item) => item.kind)).toEqual([
      'paragraph', 'heading', 'bullets', 'heading', 'bullets', 'paragraph',
    ]);
    expect(reply.sections[2].items.map(flat)).toEqual(['Dal and chana', 'Whole grains']);
    expect(flat(reply.sections[5].parts)).toBe('Ask your doctor before taking iron.');
    expect(JSON.stringify(reply.sections)).not.toMatch(/##|\*\*|- /);
  });

  it('never shows a half arrived marker while streaming', () => {
    const { sections } = parseCuraReplyMarkdown('Intro.\n\n## Foods\n\n- Dal\n- ', { streaming: true });
    expect(sections.at(-1).items.map(flat)).toEqual(['Dal']);
  });

  it('keeps the designs for numbered steps, next steps and plain text', () => {
    expect(parseCuraReplyMarkdown('Intro.\n\n1. One\nBody').type).toBe('steps');
    expect(parseCuraReplyMarkdown('Intro.\n\n1. One\n\n## Next steps\n\n- Walk').type).toBe('structured');
    expect(parseCuraReplyMarkdown('Just a sentence.').type).toBe('text');
  });
});

describe('thinking lines', () => {
  it('has four lines, and only mentions health records when CURA reads them', () => {
    expect(THINKING_LINES).toHaveLength(4);
    expect(lineForStage('FETCHING_BLOOD_DATA')).toBe(1);
    expect(lineForStage('CHECKING_MEDICAL_EVIDENCE')).not.toBe(1);
  });

  it('falls back safely for a stage it does not know', () => {
    expect(stageOf({ stage: 'SOMETHING_NEW' })).toBe('');
    expect(lineForStage('')).toBe(0);
  });
});

describe('showing an answer word by word', () => {
  it('only cuts between words', () => {
    expect(revealSlice('Eat more dal', 7)).toBe('Eat');
    expect(revealSlice('Eat more dal', 99)).toBe('Eat more dal');
    expect(revealSlice('Eat', 2)).toBe('');
  });

  it('ends with the whole answer, and stops when the chat is left', async () => {
    jest.useFakeTimers();
    const seen = [];
    const text = 'Dal, fruit and vegetables. '.repeat(60).trim();
    const reveal = createReveal((shown) => seen.push(shown));
    reveal.add(text);
    const done = reveal.done(text);
    jest.advanceTimersByTime(1000);
    expect(seen.at(-1).length).toBeGreaterThan(50);
    expect(seen.at(-1).length).toBeLessThan(text.length);
    jest.advanceTimersByTime(9000);
    await done;
    expect(seen.at(-1)).toBe(text);

    const left = [];
    const other = createReveal((shown) => left.push(shown));
    other.add(text);
    other.stop();
    jest.advanceTimersByTime(5000);
    expect(left).toEqual([]);
    jest.useRealTimers();
  });

  it('treats a short unmarked line above a list as a heading', () => {
    const { sections } = parseCuraReplyMarkdown('Intro sentence.\n\nKey immune signals\n\n- One\n\nTry these two things:\n\n- Two');
    expect(sections.map((item) => item.kind)).toEqual(['paragraph', 'heading', 'bullets', 'paragraph', 'bullets']);
  });
});

it('shows the reason CURA gives, such as voice input being unavailable', () => {
  expect(getErrorMessage({ error: { code: 'VOICE_UNAVAILABLE', message: 'Please type your message.' } }))
    .toBe('Please type your message.');
  expect(getErrorMessage({})).toBe('Request failed. Please try again.');
});

describe('dictation', () => {
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
  let last;
  class Recognition {
    constructor() {
      last = this;
      this.start = jest.fn();
      this.stop = jest.fn(() => this.onend());
      this.abort = jest.fn();
    }
  }
  const listen = () => {
    const calls = { text: [], error: [], notice: [], end: 0 };
    const session = startDictation({
      onText: (value) => calls.text.push(value),
      onError: (value) => calls.error.push(value),
      onNotice: (value) => calls.notice.push(value),
      onEnd: () => { calls.end += 1; },
    });
    return { calls, session };
  };
  const heard = (...words) => ({ results: words.map((transcript) => [{ transcript }]) });

  beforeEach(() => { window.webkitSpeechRecognition = Recognition; });
  afterEach(() => {
    delete window.webkitSpeechRecognition;
    delete window.CuraNativeSpeech;
    delete window.__curaSpeech;
  });

  it('shows words as they are spoken, and corrects an earlier guess', async () => {
    const { calls, session } = listen();
    await settle();
    last.onresult(heard('what is my'));
    last.onresult(heard('what is my', 'L D L'));
    last.onresult(heard('what is my', 'LDL'));
    expect(calls.text).toEqual(['what is my', 'what is my L D L', 'what is my LDL']);
    expect(calls.notice).toEqual([BROWSER_SPEECH_NOTICE]);
    last.onstart();
    session.stop();
    expect(calls.end).toBe(1);
    expect(calls.error).toEqual([]);
  });

  it('ignores anything that arrives after it is cancelled', async () => {
    const { calls, session } = listen();
    await settle();
    session.cancel();
    last.onresult(heard('late words'));
    expect(calls.text).toEqual([]);
    expect(last.abort).toHaveBeenCalled();
  });

  it('says why when the microphone is blocked or voice is not supported', async () => {
    const blocked = listen();
    await settle();
    last.onerror({ error: 'not-allowed' });
    last.onend();
    expect(blocked.calls.error[0]).toMatch(/microphone is blocked/i);
    expect(blocked.calls.end).toBe(1);

    delete window.webkitSpeechRecognition;
    const missing = listen();
    await settle();
    expect(missing.calls.error[0]).toMatch(/mic on your keyboard/i);
  });

  it('can always be started again, even when stopped before the browser was ready', async () => {
    const first = listen();
    first.session.stop();
    expect(first.calls.end).toBe(1);
    await settle();
    const second = listen();
    await settle();
    last.stop = jest.fn(); // Chrome sends no end event here
    second.session.stop();
    expect(second.calls.end).toBe(1);
    const third = listen();
    await settle();
    last.onstart();
    last.onresult(heard('third question'));
    expect(third.calls.text).toEqual(['third question']);
  });

  it('tries once more by itself when the browser speech service fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { calls } = listen();
    await settle();
    const firstTry = last;
    firstTry.onerror({ error: 'network' });
    firstTry.onend();
    expect(last).not.toBe(firstTry);
    expect(calls.error).toEqual([]);
    last.onstart();
    last.onresult(heard('hello'));
    expect(calls.text).toEqual(['hello']);
    last.onerror({ error: 'network' });
    expect(calls.error[0]).toMatch(/couldn't connect/);
    expect(calls.end).toBe(1);
    warn.mockRestore();
  });

  it('uses the SuperShyft app on the device when it offers speech', async () => {
    window.CuraNativeSpeech = {
      available: async () => ({ onDevice: true, languages: ['en-IN'] }),
      start: jest.fn(async () => {}), stop: jest.fn(async () => {}), cancel: jest.fn(async () => {}),
    };
    const { calls } = listen();
    await settle();
    window.__curaSpeech.onPartial('how is');
    window.__curaSpeech.onFinal('how is my sleep');
    expect(calls.text).toEqual(['how is', 'how is my sleep']);
    expect(calls.notice).toEqual([]);
  });

  it('keeps typed words and picks an Indian language', () => {
    expect(joinDraft('Hello ', 'how are you')).toBe('Hello how are you');
    expect(speechLanguage('hi')).toBe('hi-IN');
    expect(speechLanguage('en-US')).toBe('en-IN');
    expect(speechLanguage('fr')).toBe('en-IN');
  });
});
