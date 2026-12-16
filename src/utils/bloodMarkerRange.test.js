import { hasReferenceRange } from './bloodMarkerRange';
import { canonicalizeBloodParameterKey } from './trendsChartUtils';

describe('hasReferenceRange', () => {
  it('does not read a missing range as 0 to 0', () => {
    expect(hasReferenceRange(null, null)).toBe(false);
    expect(hasReferenceRange(undefined, undefined)).toBe(false);
    expect(hasReferenceRange('', ' ')).toBe(false);
    expect(hasReferenceRange(3, null)).toBe(false);
  });

  it('accepts real ranges, including those that start at zero', () => {
    expect(hasReferenceRange(0, 0.2)).toBe(true);
    expect(hasReferenceRange('3', '50')).toBe(true);
  });
});

describe('backend catalogue names', () => {
  it.each([
    ['alt_value', 'sgpt_alt'],
    ['ast_value', 'sgot_ast'],
    ['hdlc_value', 'hdl_cholestrol_direct'],
    ['platelets', 'platelate_count'],
    ['mpv_value', 'mpv_mean_platelate_count'],
    ['thyroxine', 't4'],
  ])('matches %s with %s so its range is found', (trendKey, catalogueKey) => {
    expect(canonicalizeBloodParameterKey(trendKey)).toBe(canonicalizeBloodParameterKey(catalogueKey));
  });
});
