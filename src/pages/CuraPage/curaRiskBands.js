/**
 * Bio-AI score bands, the same ranges and colours as the Disease Detail page.
 * The report's own label always wins. The scale is only drawn when that label and the score agree.
 */
export const RISK_BANDS = [
  { key: 'healthy', label: 'Healthy', min: 0, max: 25 },
  { key: 'increased', label: 'Increased', min: 26, max: 50 },
  { key: 'high', label: 'High', min: 51, max: 75 },
  { key: 'very-high', label: 'Very high', min: 76, max: 100 },
];

const toBandKey = (classification) => String(classification || '')
  .trim()
  .toLowerCase()
  .replace(/\s+risk$/, '')
  .replace(/\s+/g, '-');

export const getRiskBand = (score, classification) => {
  if (score === null || score === undefined || score === '') {
    return null;
  }
  const value = Math.round(Number(score));
  const band = RISK_BANDS.find((item) => value >= item.min && value <= item.max);
  if (!band || (classification && band.key !== toBandKey(classification))) {
    return null;
  }
  return band;
};
