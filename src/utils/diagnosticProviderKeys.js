/**
 * Normalize provider labels from API (`Healthians`, `orange_health`, `Orange Health`)
 * to a stable lowercase underscore key for package_group / serviceability matching.
 */
export const normalizeProviderKey = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '');

/** Look up a package_group entry with case/format-insensitive provider keys. */
export const findPackageGroupEntry = (packageGroup, providerKey) => {
  if (!packageGroup || typeof packageGroup !== 'object') {
    return null;
  }

  const target = normalizeProviderKey(providerKey);
  if (!target) {
    return null;
  }

  if (packageGroup[providerKey] && typeof packageGroup[providerKey] === 'object') {
    return packageGroup[providerKey];
  }

  const matchKey = Object.keys(packageGroup).find(
    (key) => normalizeProviderKey(key) === target,
  );
  if (!matchKey) {
    return null;
  }

  const entry = packageGroup[matchKey];
  return entry && typeof entry === 'object' ? entry : null;
};

export const getPackageGroupPackageId = (entry) => {
  const id = Number(entry?.package_id ?? entry?.diagnostic_package_id ?? 0);
  return Number.isFinite(id) && id > 0 ? id : null;
};

export const getPackageGroupPrice = (entry) => {
  const price = Number(entry?.price);
  return Number.isFinite(price) && price >= 0 ? price : null;
};
