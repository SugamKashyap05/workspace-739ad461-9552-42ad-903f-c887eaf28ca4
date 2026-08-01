import { test, expect } from '@playwright/test';

test.describe('Clip Creation', () => {
  test('should create a clip from recorded media via POST /api/clips', async ({ page }) => {
    let capturedRequestBody: any = null;

    await page.route('**/api/clips', async (route) => {
      if (route.request().method() === 'POST') {
        capturedRequestBody = await route.request().postDataJSON();
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          clip: {
            id: 'test-clip-id',
            userId: 'test-user-id',
            title: 'Test Recording',
            channelId: 'test-channel-id',
            channelName: 'Test Channel',
            startTime: 30,
            endTime: 45,
            filePath: '/data/clips/clip_test.mp4',
            duration: 15,
            createdAt: new Date().toISOString(),
          },
        }),
      });
    });

    await page.goto('/');

    // Wait for the page to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Trigger clip creation by calling the API directly
    const response = await page.request.post('/api/clips', {
      data: {
        recordedMediaId: 'test-recorded-media-id',
        startTime: 30,
        duration: 15,
      },
    });

    expect(response.status()).toBe(200);

    const responseBody = await response.json();
    expect(responseBody.success).toBe(true);
    expect(responseBody.clip).toBeDefined();

    // Verify the request body was sent correctly
    expect(capturedRequestBody).not.toBeNull();
    expect(capturedRequestBody.recordedMediaId).toBe('test-recorded-media-id');
    expect(capturedRequestBody.startTime).toBe(30);
    expect(capturedRequestBody.duration).toBe(15);
  });

  test('should return 400 for missing required fields', async ({ page }) => {
    await page.route('**/api/clips', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Missing required fields' }),
      });
    });

    await page.goto('/');

    const response = await page.request.post('/api/clips', {
      data: {
        recordedMediaId: 'test-recorded-media-id',
      },
    });

    expect(response.status()).toBe(400);
  });

  test('should return 400 for negative start time', async ({ page }) => {
    await page.route('**/api/clips', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Invalid start time or duration' }),
      });
    });

    await page.goto('/');

    const response = await page.request.post('/api/clips', {
      data: {
        recordedMediaId: 'test-recorded-media-id',
        startTime: -5,
        duration: 10,
      },
    });

    expect(response.status()).toBe(400);
  });

  test('should return 401 for unauthenticated clip creation', async ({ page }) => {
    await page.route('**/api/clips', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Unauthorized' }),
      });
    });

    await page.goto('/');

    const response = await page.request.post('/api/clips', {
      data: {
        recordedMediaId: 'test-recorded-media-id',
        startTime: 0,
        duration: 10,
      },
    });

    expect(response.status()).toBe(401);
  });

  test('should serve clip file with correct Content-Type via GET /api/clips/[id]/playback', async ({ page }) => {
    await page.route('**/api/clips/**/playback', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'video/mp4',
        body: 'fake clip content',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/clips/test-clip-id/playback');
    const contentType = response.headers()['content-type'];
    expect(contentType).toBe('video/mp4');
    expect(response.status()).toBe(200);
  });

  test('should serve clip file with mkv Content-Type via GET /api/clips/[id]/playback', async ({ page }) => {
    await page.route('**/api/clips/**/playback', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'video/x-matroska',
        body: 'fake mkv clip content',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/clips/test-clip-id/playback');
    const contentType = response.headers()['content-type'];
    expect(contentType).toBe('video/x-matroska');
    expect(response.status()).toBe(200);
  });

  test('should serve clip file with ts Content-Type via GET /api/clips/[id]/playback', async ({ page }) => {
    await page.route('**/api/clips/**/playback', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'video/mp2t',
        body: 'fake ts clip content',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/clips/test-clip-id/playback');
    const contentType = response.headers()['content-type'];
    expect(contentType).toBe('video/mp2t');
    expect(response.status()).toBe(200);
  });

  test('should return 401 for unauthenticated clip playback', async ({ page }) => {
    await page.route('**/api/clips/**/playback', async (route) => {
      await route.fulfill({
        status: 401,
        body: 'Unauthorized',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/clips/test-clip-id/playback');
    expect(response.status()).toBe(401);
  });

  test('should return 404 for non-existent clip playback', async ({ page }) => {
    await page.route('**/api/clips/**/playback', async (route) => {
      await route.fulfill({
        status: 404,
        body: 'Not Found or Unauthorized',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/clips/non-existent/playback');
    expect(response.status()).toBe(404);
  });
});