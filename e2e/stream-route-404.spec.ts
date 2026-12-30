import { test, expect } from '@playwright/test';

test.describe('Removed stream proxy', () => {
  test('returns 404 for the deleted /api/stream/[channelId] endpoint', async ({ request }) => {
    const res = await request.get('/api/stream/any-channel');

    expect(res.status()).toBe(404);
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
  });

  test('middleware still handles other API routes', async ({ request }) => {
    const res = await request.get('/api/system/worker-health');

    expect(res.status()).toBe(401);
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
  });
});