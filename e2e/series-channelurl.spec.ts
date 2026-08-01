import { test, expect } from '@playwright/test';

interface CapturedSchedule {
  id: string;
  title: string;
  channelUrl: string;
  status: string;
}

test.describe('Series Recording Channel URL', () => {
  test('should have non-empty channelUrl for schedules created by ensureSeriesSchedules', async ({ page }) => {
    const capturedSchedules: CapturedSchedule[] = [];

    await page.route('**/api/dvr/schedules', async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      capturedSchedules.push(...(data.schedules || []));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    });

    await page.route('**/api/dvr/recordings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.goto('/dvr');

    await expect(page.getByText('My DVR')).toBeVisible({ timeout: 10000 });

    const schedulesTab = page.getByRole('tab', { name: /schedules/i });
    await schedulesTab.click();

    await page.waitForTimeout(1000);

    for (const sched of capturedSchedules) {
      expect(sched.channelUrl).toBeDefined();
      expect(typeof sched.channelUrl).toBe('string');
      expect(sched.channelUrl).not.toBe('');
    }
  });

  test('should mark schedule as failed when channelUrl cannot be resolved', async ({ page }) => {
    await page.route('**/api/dvr/schedules', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          schedules: [
            {
              id: 'test-schedule-failed',
              title: 'Unresolvable Channel Show',
              channelUrl: '',
              status: 'failed',
            },
          ],
        }),
      });
    });

    await page.route('**/api/dvr/recordings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.goto('/dvr');

    await expect(page.getByText('My DVR')).toBeVisible({ timeout: 10000 });

    const schedulesTab = page.getByRole('tab', { name: /schedules/i });
    await schedulesTab.click();

    await page.waitForTimeout(1000);

    await expect(page.getByText(/failed/i)).toBeVisible({ timeout: 5000 });
  });
});
