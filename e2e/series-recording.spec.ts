import { test, expect } from '@playwright/test';

// Helper to mock all required APIs for a page load with episodes
async function mockChannelWithEpisodes(page: any) {
  // Mock the playlist API
  await page.route('**/api/iptv/channels', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        channels: [
          {
            id: 'epg-channel-1',
            name: 'EPG Channel',
            url: 'http://example.com/stream.m3u8',
            logo: '',
            category: 'Entertainment',
            source: 'iptv-org',
            reliabilityScore: 95,
            tvgId: 'epg-channel-1',
          },
        ],
        categories: ['Entertainment'],
        languages: ['English'],
        countries: ['us'],
      }),
    });
  });

  // Mock the EPG API to return programs for this channel
  await page.route('**/api/epg/epg-channel-1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 'ep-program-1',
          channelId: 'epg-channel-1',
          showId: 'test-show-1',
          title: 'Test Show Episode 1',
          description: 'A test episode description',
          start: new Date(Date.now() + 3600000).toISOString(),
          stop: new Date(Date.now() + 7200000).toISOString(),
        },
      ]),
    });
  });

  // Mock the recording status API
  await page.route('**/api/dvr/recording-status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ recordingChannelIds: [] }),
    });
  });

  // Mock the DVR schedule API
  await page.route('**/api/dvr/schedule', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true }),
    });
  });
}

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
          seriesRecording: { id: 'test-series-id', showId: 'test-show-1', status: 'active' },
          schedules: [],
          message: 'Series recording set up.',
        }),
      });
    });

    await mockChannelWithEpisodes(page);
    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Click the EPG/episodes tab
    const episodesTab = page.getByRole('tab', { name: /EPG/ });
    await episodesTab.click();

    // Wait for the Record Series button to appear (episodes must load first)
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
    await mockChannelWithEpisodes(page);
    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Click the EPG/episodes tab
    const episodesTab = page.getByRole('tab', { name: /EPG/ });
    await episodesTab.click();

    // Wait for the Record Series button to appear (episodes must load first)
    await page.waitForSelector('text=Record Series', { timeout: 10000 });

    // Click "Record Series" button
    await page.getByRole('button', { name: 'Record Series' }).click();

    // Verify success toast appears
    await expect(page.getByText('Upcoming episodes will be recorded')).toBeVisible({ timeout: 5000 });
  });

  test('should show error toast when Record Series fails', async ({ page }) => {
    // Mock with error response for schedule API
    await page.route('**/api/dvr/schedule', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Internal Server Error' }),
      });
    });

    await mockChannelWithEpisodes(page);
    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Click the EPG/episodes tab
    const episodesTab = page.getByRole('tab', { name: /EPG/ });
    await episodesTab.click();

    // Wait for the Record Series button to appear
    await page.waitForSelector('text=Record Series', { timeout: 10000 });

    // Click "Record Series" button
    await page.getByRole('button', { name: 'Record Series' }).click();

    // Verify error toast appears
    await expect(page.getByText('Failed to set up series recording')).toBeVisible({ timeout: 5000 });
  });
});
