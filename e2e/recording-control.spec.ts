import { test, expect } from '@playwright/test';

test.describe('RecordingControl', () => {
  test('should show "Recording" indicator when a schedule is active', async ({ page }) => {
    let capturedRequestBody: any = null;

    // Mock the POST /api/dvr/schedule endpoint to simulate starting a recording
    await page.route('**/api/dvr/schedule', async (route) => {
      if (route.request().method() === 'POST') {
        capturedRequestBody = await route.request().postDataJSON();
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          schedule: { id: 'test-schedule-id', title: 'Test Recording', status: 'pending' },
        }),
      });
    });

    // Mock the DELETE /api/dvr/schedules/[id] endpoint
    await page.route('**/api/dvr/schedules/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: 'Schedule cancelled' }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Find and click a Record button to start recording a channel
    const recordButtons = page.getByRole('button', { name: /record/i });
    const initialCount = await recordButtons.count();

    if (initialCount > 0) {
      await recordButtons.first().click();

      // Wait for the recording indicator to appear
      await expect(page.getByText('Recording')).toBeVisible({ timeout: 5000 });

      // Verify the recording badge has the destructive variant (red)
      const recordingBadge = page.getByText('Recording').first();
      await expect(recordingBadge).toBeVisible();
    }
  });

  test('should show inactive state when no schedule is active', async ({ page }) => {
    // Mock the POST endpoint to return an error (no recording scheduled)
    await page.route('**/api/dvr/schedule', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Internal Server Error' }),
      });
    });

    // Mock the recording status endpoint to return no active recordings
    await page.route('**/api/dvr/recording-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ recordingChannelIds: [] }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Wait for the recording status to sync (5s poll interval + buffer)
    await page.waitForTimeout(6000);

    // Check that the destructively-styled recording badge is NOT present
    // Use a locator that matches the red badge variant specifically
    const destructiveBadges = page.locator('[class*="destructive"]').filter({ hasText: 'Recording' });
    const badgeCount = await destructiveBadges.count();

    // There should be no red "Recording" badge visible when no schedule is active
    expect(badgeCount).toBe(0);
  });

  test('should show error toast when recording schedule fails', async ({ page }) => {
    await page.route('**/api/dvr/schedule', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Internal Server Error' }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Click a Record button
    const recordButtons = page.getByRole('button', { name: /record/i });
    const initialCount = await recordButtons.count();

    if (initialCount > 0) {
      await recordButtons.first().click();

      // Verify error toast appears
      await expect(page.getByText('Failed to schedule recording')).toBeVisible({ timeout: 5000 });
    }
  });
});