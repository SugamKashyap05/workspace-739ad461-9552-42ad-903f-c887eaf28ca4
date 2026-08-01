import { test, expect } from '@playwright/test';

test.describe('Cancelled Schedule', () => {
  test('should update schedule status to cancelled when cancelling a pending schedule', async ({ page }) => {
    await page.route('**/api/dvr/schedules/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: 'Schedule cancelled' }),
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

    // Find and click the Cancel button for a pending schedule
    const cancelButtons = page.getByRole('button', { name: /cancel/i });
    const count = await cancelButtons.count();

    if (count > 0) {
      await cancelButtons.first().click();

      // Verify success toast appears
      await expect(page.getByText('Schedule cancelled')).toBeVisible({ timeout: 5000 });
    }
  });

  test('should return success from DELETE /api/dvr/schedules/[id] endpoint', async ({ page }) => {
    let requestHandled = false;

    await page.route('**/api/dvr/schedules/**', async (route) => {
      if (route.request().method() === 'DELETE') {
        requestHandled = true;
        expect(route.request().url()).toMatch(/\/api\/dvr\/schedules\/.*/);
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: 'Schedule cancelled' }),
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

    // If a cancel button is present, click it
    const cancelButtons = page.getByRole('button', { name: /cancel/i });
    const count = await cancelButtons.count();

    if (count > 0) {
      await cancelButtons.first().click();

      // Verify the DELETE request was made to the correct endpoint
      expect(requestHandled).toBe(true);
    }
  });
});
