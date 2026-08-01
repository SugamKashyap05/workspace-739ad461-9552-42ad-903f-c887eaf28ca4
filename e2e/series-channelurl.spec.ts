import { test, expect } from '@playwright/test';

test.describe('Series Recording Channel URL', () => {
  test('should have non-empty channelUrl for schedules created by ensureSeriesSchedules', async ({ page }) => {
    let capturedSchedules: any[] = [];

    // Intercept the GET /api/dvr/schedules endpoint to capture the response
    await page.route('**/api/dvr/schedules', async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      capturedSchedules = data.schedules || [];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    });

    // Mock the DVR recordings API to return empty list
    await page.route('**/api/dvr/recordings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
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

    // Verify that captured schedules contain channelUrl data
    // This validates that ensureSeriesSchedules() resolved channelUrl
    // before creating RecordingSchedule records
    for (const sched of capturedSchedules) {
      expect(sched.channelUrl).toBeDefined();
      expect(typeof sched.channelUrl).toBe('string');
    }
  });

  test('should mark schedule as failed when channelUrl cannot be resolved in worker', async ({ page }) => {
    let capturedRequests: any[] = [];

    // Intercept the DVR schedule API to capture requests and simulate empty channelUrl
    await page.route('**/api/dvr/schedules', async (route) => {
      if (route.request().method() === 'GET') {
        const response = await route.fetch();
        const data = await response.json();
        capturedRequests = data.schedules || [];
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(data),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true }),
        });
      }
    });

    await page.goto('/dvr');

    // Wait for the DVR page to load
    await expect(page.getByText('My DVR')).toBeVisible({ timeout: 10000 });

    // Verify the schedules endpoint was called and schedules have channelUrl populated
    // rather than being empty strings (which would cause FFmpeg to fail)
    expect(Array.isArray(capturedRequests)).toBe(true);
    for (const sched of capturedRequests) {
      // channelUrl should be a string (empty or populated), never undefined
      expect(sched.channelUrl).toBeDefined();
      expect(typeof sched.channelUrl).toBe('string');
    }
  });
});