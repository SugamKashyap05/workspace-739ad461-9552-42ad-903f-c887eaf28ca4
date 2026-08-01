import { test, expect } from '@playwright/test';

test.describe('Series Recording from EPG Tab', () => {
  test('should include showId when sending Record Series request', async ({ page }) => {
    let capturedRequestBody: any = null;

    // Intercept the DVR schedule API to capture the request body
    await page.route('**/api/dvr/schedule', async (route) => {
      if (route.request().method() === 'POST') {
        capturedRequestBody = await route.request().postDataJSON();
      }
      // Fulfill with a mock success response
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          seriesRecording: { id: 'test-series-id', showId: 'test-show-id', status: 'active' },
          schedules: [],
          message: 'Series recording set up.',
        }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Click the EPG/episodes tab
    const episodesTab = page.getByRole('tab', { name: /EPG/ });
    await episodesTab.click();

    // Wait for episodes to load
    await page.waitForSelector('text=Record Series', { timeout: 10000 });

    // Click "Record Series" button
    await page.getByRole('button', { name: 'Record Series' }).click();

    // Wait a moment for the request to be captured
    await page.waitForTimeout(1000);

    // Verify the request body includes showId and recordSeries
    expect(capturedRequestBody).not.toBeNull();
    expect(capturedRequestBody.recordSeries).toBe(true);
    expect(capturedRequestBody.showId).toBeDefined();
    expect(typeof capturedRequestBody.showId).toBe('string');
  });

  test('should show success toast when Record Series succeeds', async ({ page }) => {
    await page.route('**/api/dvr/schedule', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          seriesRecording: { id: 'test-series-id', showId: 'test-show-id', status: 'active' },
          schedules: [],
          message: 'Series recording set up.',
        }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Click the EPG/episodes tab
    const episodesTab = page.getByRole('tab', { name: /EPG/ });
    await episodesTab.click();

    // Wait for episodes to load and Record Series button to appear
    await page.waitForSelector('text=Record Series', { timeout: 10000 });

    // Click "Record Series" button
    await page.getByRole('button', { name: 'Record Series' }).click();

    // Verify success toast appears
    await expect(page.getByText('Upcoming episodes will be recorded')).toBeVisible({ timeout: 5000 });
  });

  test('should show error toast when Record Series fails', async ({ page }) => {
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

    // Click the EPG/episodes tab
    const episodesTab = page.getByRole('tab', { name: /EPG/ });
    await episodesTab.click();

    // Wait for episodes to load and Record Series button to appear
    await page.waitForSelector('text=Record Series', { timeout: 10000 });

    // Click "Record Series" button
    await page.getByRole('button', { name: 'Record Series' }).click();

    // Verify error toast appears
    await expect(page.getByText('Failed to set up series recording')).toBeVisible({ timeout: 5000 });
  });
});