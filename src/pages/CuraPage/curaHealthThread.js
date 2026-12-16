/**
 * My Health & Body keeps opened areas and chat turns in separate state.
 * Every entry carries an increasing `order`, so they can be shown as one conversation.
 */
export const mergeHealthThread = (depthMessages = [], chatMessages = []) => (
  [
    ...depthMessages.map((entry) => ({ kind: 'depth', entry })),
    ...chatMessages.map((entry) => ({ kind: 'chat', entry })),
  ].sort((a, b) => (a.entry.order ?? 0) - (b.entry.order ?? 0))
);

/**
 * Tells Cura which health area a question was asked from.
 * It only names the area. Health values are never sent from the browser.
 */
export const buildHealthAreaContextRef = (areaId) => {
  const categoryId = String(areaId || '').trim();
  if (!categoryId) {
    return null;
  }
  return {
    type: 'bio_ai_report',
    source: 'supershyft',
    entry_point: 'health_area',
    category_id: categoryId,
  };
};
