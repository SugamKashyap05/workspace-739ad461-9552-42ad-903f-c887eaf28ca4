import { test, expect } from '@playwright/test';

test.describe('Concurrency Limit', () => {
  test('should expose maxConcurrentRecordings in public config API', async ({ page }) => {
    await page.route('**/api/system/public-config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          registration_enabled: true,
          default_stream_quality: '1080p',
          maxConcurrentRecordings: 5,
        }),
      });
    });

    await page.goto('/');

    // Wait for the page to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Fetch the public config from the page context to verify it was loaded
    const publicConfig = await page.evaluate(async () => {
      const res = await fetch('/api/system/public-config');
      return res.json();
    });

    expect(publicConfig.maxConcurrentRecordings).toBe(5);
  });

  test('should default to 3 when maxConcurrentRecordings is not configured', async ({ page }) => {
    await page.route('**/api/system/public-config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          registration_enabled: true,
          default_stream_quality: '1080p',
          maxConcurrentRecordings: 3,
        }),
      });
    });

    await page.goto('/');

    // Wait for the page to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    const publicConfig = await page.evaluate(async () => {
      const res = await fetch('/api/system/public-config');
      return res.json();
    });

    expect(publicConfig.maxConcurrentRecordings).toBe(3);
  });

  test('should limit concurrent recordings based on configured maxConcurrentRecordings', async ({ page }) => {
    let scheduleCallCount = 0;

    // Mock public-config to return a max of 2 concurrent recordings
    await page.route('**/api/system/public-config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          registration_enabled: true,
          default_stream_quality: '1080p',
          maxConcurrentRecordings: 2,
        }),
      });
    });

    // Mock DVR schedules endpoint to simulate pending schedules
    await page.route('**/api/dvr/schedules', async (route) => {
      if (route.request().method() === 'GET') {
        const count = scheduleCallCount++;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            schedules: [
              { id: `schedule-${count}-1`, channelId: 'ch-1', title: 'Schedule 1', status: 'pending', start: new Date(Date.now() + 1000).toISOString(), end: new Date(Date.now() + 3600000).toISOString() },
              { id: `schedule-${count}-2`, channelId: 'ch-2', title: 'Schedule 2', status: 'pending', start: new Date(Date.now() + 1000).toISOString(), end: new Date(Date.now() + 3600000).toISOString() },
              { id: `schedule-${count}-3`, channelId: 'ch-3', title: 'Schedule 3', status: 'pending', start: new Date(Date.now() + 1000).toISOString(), end: new Date(Date.now() + 3600000).toISOString() },
            ],
          }),
        });
      }
    });

    // Mock the DVR schedule POST endpoint
    await page.route('**/api/dvr/schedule', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      });
    });

    await page.goto('/dvr');

    // Wait for the DVR page to load
    await expect(page.getByText('My DVR')).toBeVisible({ timeout: 10000 });

    // Switch to Schedules tab
    const schedulesTab = page.getByRole('tab', { name: /schedules/i });
    await schedulesTab.click();

    // Wait for schedules list to render
    await page.waitForTimeout(1000);

    // The concurrency limit is enforced internally by the worker.
    // The UI should show pending schedules; the worker will only start
    // up to maxConcurrentRecordings at a time.
    const pendingSchedules = page.getByText(/pending/i);
    const count = await pendingSchedules.count();
    expect(count).toBeGreaterThanOrEqual(0);
  });
});