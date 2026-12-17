let mockToken = 'a';
const mockFetch = jest.fn();
jest.mock('../utils/authStorage', () => ({ getAccessToken: () => mockToken }));
jest.mock('./curaService', () => ({ fetchHealthExplanationView: () => mockFetch() }));
const view = { state: 'ready', overview: {} };
let store;

beforeEach(() => {
  jest.resetModules();
  mockFetch.mockReset();
  mockToken = 'a';
  store = require('./curaHealthViewStore');
});

test('a tap uses the early load instead of asking again', async () => {
  mockFetch.mockResolvedValue(view);
  store.prepareHealthView();
  expect(await store.loadHealthView()).toBe(view);
  expect(await store.loadHealthView()).toBe(view);
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('another account, a logout or a late answer never shares results', async () => {
  let finish;
  mockFetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  const first = store.loadHealthView();
  store.clearHealthView();
  finish(view);
  await first;
  expect(store.peekHealthView()).toBeNull();
  mockFetch.mockResolvedValue(view);
  await store.loadHealthView();
  mockToken = 'b';
  expect(store.peekHealthView()).toBeNull();
});

test('a failed or partial load is asked for again', async () => {
  mockFetch.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ state: 'partial' }).mockResolvedValueOnce(view);
  store.prepareHealthView();
  await expect(store.loadHealthView()).rejects.toThrow('down');
  expect((await store.loadHealthView()).state).toBe('partial');
  expect(await store.loadHealthView()).toBe(view);
});
