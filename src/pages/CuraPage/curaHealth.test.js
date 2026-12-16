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
    expect(otherMarkers[0].detail.meaningParts).toEqual([{ text: 'Platelets help stop bleeding.' }]);
    expect(otherMarkers[0].detail.limitAvoid).toEqual([]);
    expect(otherMarkers[0].detail.explain.userPrompt).toBe('What does my Platelets result mean?');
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
