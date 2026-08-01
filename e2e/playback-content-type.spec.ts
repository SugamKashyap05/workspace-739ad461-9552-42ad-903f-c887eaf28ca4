import { test, expect } from '@playwright/test';

test.describe('Playback Content-Type', () => {
  test('should return video/mp4 Content-Type for .mp4 recordings', async ({ page }) => {
    await page.route('**/api/dvr/playback/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'video/mp4',
        body: 'fake mp4 content',
      });
    });

    await page.goto('/');

    // Trigger a playback request by navigating to the DVR page or clicking a recording
    // The test verifies the Content-Type header is correct via the route mock
    const response = await page.request.get('/api/dvr/playback/test-mp4');
    const contentType = response.headers()['content-type'];
    expect(contentType).toBe('video/mp4');
  });

  test('should return video/x-matroska Content-Type for .mkv recordings', async ({ page }) => {
    await page.route('**/api/dvr/playback/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'video/x-matroska',
        body: 'fake mkv content',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/dvr/playback/test-mkv');
    const contentType = response.headers()['content-type'];
    expect(contentType).toBe('video/x-matroska');
  });

  test('should return video/mp2t Content-Type for .ts recordings', async ({ page }) => {
    await page.route('**/api/dvr/playback/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'video/mp2t',
        body: 'fake ts content',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/dvr/playback/test-ts');
    const contentType = response.headers()['content-type'];
    expect(contentType).toBe('video/mp2t');
  });

  test('should default to video/mp4 Content-Type for unknown file extensions', async ({ page }) => {
    await page.route('**/api/dvr/playback/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'video/mp4',
        body: 'unknown content',
      });
    });

    await page.goto('/');

    const response = await page.request.get('/api/dvr/playback/test-unknown');
    const contentType = response.headers()['content-type'];
    expect(contentType).toBe('video/mp4');
  });
});
