/**
 * Reference range helpers for blood markers.
 *
 * `Number(null)` and `Number('')` are both 0, so a missing range must be ruled out
 * before converting. Otherwise it reads as "0 to 0" and every result looks high.
 */
export const hasRangeBound = (bound) => (
  bound !== null
  && bound !== undefined
  && String(bound).trim() !== ''
  && Number.isFinite(Number(bound))
);

export const hasReferenceRange = (lower, upper) => hasRangeBound(lower) && hasRangeBound(upper);
