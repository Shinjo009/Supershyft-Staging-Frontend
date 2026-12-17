import { findPackagesForConcern } from './packageRecommendationEngine';

const card = (id, title, tags, gender = 'both') => ({
  id, title, apiData: { tags, gender_suitability: gender }, metrics: { parameters: 60 }, pricing: { now: 2000 },
});
const packageCards = [
  card(1, 'Core Health', ['general']),
  card(2, 'Fatigue Check', ['fatigue']),
  card(3, 'Sleep Recovery', ['sleep']),
  card(4, 'Hair Care Women', ['hair'], 'female'),
];
const ids = (concern, gender = 'male') => (
  findPackagesForConcern({ concern, gender, packageCards }).map((pkg) => Number(pkg.id))
);

test('a package named for the concern comes first', () => {
  expect(ids('Sleep Issues')[0]).toBe(3);
  expect(ids('Energy & Fatigue')[0]).toBe(2);
});

test('nothing is offered when no package covers it or it is for another sex', () => {
  expect(ids('Allergies')).toEqual([]);
  expect(ids('Hair Health')).toEqual([]);
  expect(ids('Hair Health', 'female')).toEqual([4]);
  expect(ids('Not a concern')).toEqual([]);
});
