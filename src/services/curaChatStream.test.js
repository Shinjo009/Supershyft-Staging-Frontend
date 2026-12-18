import { streamCuraChat } from './curaChatStream';

jest.mock('../utils/authStorage', () => ({ getAccessToken: () => 'token' }));

const answer = {
  conversation_id: 'c1',
  answer: 'Yes. These packages include thyroid tests.',
  meta: {
    packages: [
      { id: '7', name: 'Thyroid Care', price: 799, original_price: 999, matched_tests: ['TSH', 'T3'], test_count: 3, most_popular: true },
      { id: null, name: 'Broken' },
    ],
  },
};

test('package cards from the finished answer reach the chat', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    headers: { get: () => 'application/json' },
    body: null,
    text: async () => JSON.stringify(answer),
  });
  const result = await streamCuraChat({ message: 'Is there any thyroid package?' });
  expect(result.packages).toEqual([
    {
      id: '7', name: 'Thyroid Care', price: 799, originalPrice: 999, matchedTests: ['TSH', 'T3'], testCount: 3, mostPopular: true,
    },
  ]);
});
