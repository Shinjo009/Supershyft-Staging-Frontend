let mockToken = 'a';
const mockFetch = jest.fn();
jest.mock('../utils/authStorage', () => ({ getAccessToken: () => mockToken }));
jest.mock('./curaService', () => ({ fetchCuraMe: () => mockFetch() }));

const results = { home: { screen: 'has_results' }, capabilities: { has_blood_report: true } };
const newUser = { home: { screen: 'new_user' }, capabilities: {} };
const unknown = { home: { screen: 'unknown' }, capabilities: {} };
let store;

beforeEach(() => {
  jest.resetModules();
  mockFetch.mockReset();
  mockToken = 'a';
  store = require('./curaMeStore');
});

test('an early load is ready when CURA opens, and is asked for once', async () => {
  mockFetch.mockResolvedValue(results);
  store.prepareCuraMe();
  store.prepareCuraMe();
  await store.loadCuraMe();
  expect(store.peekCuraMe()).toBe(results);
  store.prepareCuraMe();
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('another account or a signed out person never gets the saved answer', async () => {
  mockFetch.mockResolvedValue(results);
  await store.loadCuraMe();
  mockToken = 'b';
  expect(store.peekCuraMe()).toBeNull();
  mockToken = '';
  expect(store.peekCuraMe()).toBeNull();
});

test('an answer that arrives after an account switch stays with the old account', async () => {
  let finish;
  mockFetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  const first = store.loadCuraMe();
  mockToken = 'b';
  finish(results);
  await first;
  expect(store.peekCuraMe()).toBeNull();
});

test('unknown is asked again once and never saved', async () => {
  mockFetch.mockResolvedValueOnce(unknown).mockResolvedValueOnce(results);
  const opened = store.loadCuraMeForOpen();
  await store.loadCuraMe();
  expect(store.peekCuraMe()).toBeNull();
  expect(await opened).toBe(results);
  expect(mockFetch).toHaveBeenCalledTimes(2);
});

test('a failed early load is quiet', async () => {
  mockFetch.mockRejectedValue(new Error('down'));
  store.prepareCuraMe();
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  expect(store.peekCuraMe()).toBeNull();
});

test('only a change in what CURA knows replaces an open screen', () => {
  expect(store.isDifferentCura(newUser, results)).toBe(true);
  expect(store.isDifferentCura(results, { ...results, starters: {} })).toBe(false);
  expect(store.isDifferentCura(results, unknown)).toBe(false);
  expect(store.isDifferentCura(results, null)).toBe(false);
});
