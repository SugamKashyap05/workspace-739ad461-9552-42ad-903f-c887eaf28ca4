import { test, expect } from '@playwright/test';

test.describe('DVR Schedule Deduplication', () => {
  test('should load schedules from the canonical /api/dvr/schedule endpoint', async ({ page }) => {
    let fetchCalled = false;
    let fetchUrl = '';

    await page.route('**/api/dvr/schedule', async (route) => {
      fetchCalled = true;
      fetchUrl = route.request().url();
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            schedules: [
              {
                id: 'dedup-test-1',
                title: 'Test Show',
                channelId: 'test-channel',
                programId: 'test-program',
                start: new Date(Date.now() + 3600000).toISOString(),
                end: new Date(Date.now() + 7200000).toISOString(),
                status: 'pending',
                createdAt: new Date().toISOString(),
                recordedMedia: null,
              },
            ],
          }),
        });
      } else {
        await route.passThrough();
      }
    });

    await page.goto('/dvr');

    // Wait for the DVR page to load
    await expect(page.getByText('My DVR')).toBeVisible({ timeout: 10000 });

    // Switch to Schedules tab
    const schedulesTab = page.getByRole('tab', { name: /schedules/i });
    await schedulesTab.click();

    // Wait for schedules list to render
    await page.waitForTimeout(1000);

    // Verify the GET request was made to the canonical /api/dvr/schedule endpoint
    expect(fetchCalled).toBe(true);
    expect(fetchUrl).toMatch(/\/api\/dvr\/schedule$/);
    expect(fetchUrl).not.toMatch(/\/api\/dvr\/schedules$/);

    // Verify the schedule appears in the UI
    await expect(page.getByText('Test Show')).toBeVisible({ timeout: 5000 });
  });

  test('should not make requests to the removed /api/dvr/schedules GET endpoint', async ({ page }) => {
    let schedulesGetHandled = false;

    await page.route('**/api/dvr/schedules', async (route) => {
      // The only remaining route for /api/dvr/schedules should be the DELETE [id] endpoint
      if (route.request().method() === 'GET') {
        schedulesGetHandled = true;
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Not found' }),
        });
      } else {
        await route.passThrough();
      }
    });

    await page.route('**/api/dvr/schedule', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ schedules: [] }),
        });
      } else {
        await route.passThrough();
      }
    });

    await page.goto('/dvr');

    // Wait for the DVR page to load
    await expect(page.getByText('My DVR')).toBeVisible({ timeout: 10000 });

    // Switch to Schedules tab
    const schedulesTab = page.getByRole('tab', { name: /schedules/i });
    await schedulesTab.click();

    // Wait for schedules list to render
    await page.waitForTimeout(1000);

    // Verify no GET request was made to the old /api/dvr/schedules endpoint
    expect(schedulesGetHandled).toBe(false);
  });
});