import {
  flattenBloodParameterTrendPoints,
  getTrendPointsForMarker,
  mergeBloodMarkerHistorySources,
  normalizeBloodParameterTrendsByKey,
  normalizeGroupedBloodParameterTrends,
} from './trendsChartUtils';

const samplePayload = {
  data: [
    {
      date: '2025-12-04',
      engagement_id: 1048,
      data_points: [
        { parameter_name: 'Albumin', parameter_key: 'albumin', unit: 'g/dl', value: 4.05 },
        { parameter_name: 'Zinc', parameter_key: 'zinc', unit: 'µg/dL', value: 51 },
      ],
    },
    {
      date: '2026-09-14',
      engagement_id: 1049,
      data_points: [
        { parameter_name: 'Albumin', parameter_key: 'albumin', unit: 'g/dl', value: 3.63 },
      ],
    },
  ],
};

describe('normalizeBloodParameterTrendsByKey', () => {
  it('indexes all dates by parameter_key and keeps last-year-only markers', () => {
    const byKey = normalizeBloodParameterTrendsByKey(samplePayload);

    expect(byKey.albumin.points.map((point) => point.value)).toEqual([4.05, 3.63]);
    expect(byKey.zinc.points).toEqual([
      { date: '2025-12-04', value: 51, engagementId: 1048 },
    ]);
    expect(byKey.zinc.unit).toBe('µg/dL');
  });

  it('looks up a card by title when parameter_key is missing', () => {
    const byKey = flattenBloodParameterTrendPoints(
      normalizeBloodParameterTrendsByKey(samplePayload),
    );

    expect(getTrendPointsForMarker({ title: 'Albumin' }, byKey).map((point) => point.value))
      .toEqual([4.05, 3.63]);
  });

  it('matches Fasting Sugar to glucose_fasting trends', () => {
    const payload = {
      data: [{
        date: '2025-12-04',
        engagement_id: 1,
        data_points: [
          { parameter_name: 'glucose_fasting', parameter_key: 'glucose_fasting', unit: 'mg/dl', value: 76.73 },
        ],
      }, {
        date: '2026-09-14',
        engagement_id: 2,
        data_points: [
          { parameter_name: 'glucose_fasting', parameter_key: 'glucose_fasting', unit: 'mg/dl', value: 80.1 },
        ],
      }],
    };
    const byKey = normalizeBloodParameterTrendsByKey(payload);

    expect(getTrendPointsForMarker({ title: 'FASTING SUGAR' }, byKey).map((point) => point.value))
      .toEqual([76.73, 80.1]);
  });

  it('merges current-report history with prior-year trend points', () => {
    const merged = mergeBloodMarkerHistorySources(
      [{ date: '2026-09-14', value: 3.63 }],
      [{ date: '2025-12-04', value: 4.05 }, { date: '2026-09-14', value: 3.63 }],
    );

    expect(merged.map((point) => point.date)).toEqual(['2025-12-04', '2026-09-14']);
  });
});

const sampleGroupedPayload = [
  {
    date: '2025-03-10',
    engagement_id: 123,
    test_groups: [
      {
        test_group_name: 'Liver Profile',
        test_group_key: 'liver_profile',
        parameters: [
          { parameter_name: 'Albumin', parameter_key: 'albumin', unit: 'g/dl', value: 4.05 },
        ],
      },
      {
        test_group_name: 'Lipid Profile',
        test_group_key: 'lipid_profile',
        parameters: [
          { parameter_name: 'Total Cholesterol', parameter_key: 'total_cholesterol', unit: 'mg/dL', value: 182 },
        ],
      },
      {
        test_group_name: 'Other',
        test_group_key: 'other',
        parameters: [
          { parameter_name: 'CRP', parameter_key: 'crp', unit: 'mg/L', value: 3.1 },
        ],
      },
      {
        test_group_name: 'Empty Group',
        test_group_key: 'empty_group',
        parameters: [],
      },
    ],
  },
  {
    date: '2026-08-21',
    engagement_id: 456,
    test_groups: [
      {
        test_group_name: 'Liver Profile',
        test_group_key: 'liver_profile',
        parameters: [
          { parameter_name: 'Albumin', parameter_key: 'albumin', unit: 'g/dl', value: 4.3 },
          { parameter_name: 'Alkaline Phosphatase', parameter_key: 'alp', unit: 'U/L', value: 65.2 },
        ],
      },
      {
        test_group_name: 'Lipid Profile',
        test_group_key: 'lipid_profile',
        parameters: [
          { parameter_name: 'Total Cholesterol', parameter_key: 'total_cholesterol', unit: 'mg/dL', value: 175 },
          { parameter_name: 'Triglycerides', parameter_key: 'triglycerides', unit: 'mg/dL', value: 140 },
        ],
      },
      {
        test_group_name: 'Thyroid Profile',
        test_group_key: 'thyroid_profile',
        parameters: [
          { parameter_name: 'TSH', parameter_key: 'tsh', unit: 'uIU/mL', value: 2.4 },
        ],
      },
      {
        test_group_name: 'Other',
        test_group_key: 'other',
        parameters: [
          { parameter_name: 'CRP', parameter_key: 'crp', unit: 'mg/L', value: 2.8 },
        ],
      },
    ],
  },
];

describe('normalizeGroupedBloodParameterTrends', () => {
  it('merges the same group/parameter across dates and puts Other last', () => {
    const { groups, trendsByKey } = normalizeGroupedBloodParameterTrends(sampleGroupedPayload);

    expect(groups.map((group) => group.test_group_key)).toEqual([
      'liver_profile',
      'lipid_profile',
      'thyroid_profile',
      'other',
    ]);
    expect(groups.some((group) => group.test_group_key === 'empty_group')).toBe(false);

    const liver = groups.find((group) => group.test_group_key === 'liver_profile');
    const albumin = liver.parameters.find((param) => param.parameter_key === 'albumin');
    expect(albumin.points.map((point) => point.value)).toEqual([4.05, 4.3]);
    expect(albumin.latestValue).toBe(4.3);

    const lipid = groups.find((group) => group.test_group_key === 'lipid_profile');
    expect(lipid.parameters.map((param) => param.parameter_key).sort()).toEqual([
      'total_cholesterol',
      'triglycerides',
    ]);

    expect(trendsByKey.crp.points.map((point) => point.value)).toEqual([3.1, 2.8]);
    expect(trendsByKey.crp.test_group_key).toBe('other');
  });
});
