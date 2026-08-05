import { test, expect } from '@playwright/test';

test.describe('Recording Status Indicator', () => {
  test('should show recording indicator next to a channel that is actively being recorded', async ({ page }) => {
    // Mock the recording status API to return a channel as actively recording
    await page.route('**/api/dvr/recording-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ recordingChannelIds: ['test-channel-123'] }),
      });
    });

    // Mock the playlist API so the channel list loads
    await page.route('**/api/iptv/channels', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          channels: [
            {
              id: 'test-channel-123',
              name: 'Test Channel',
              url: 'http://example.com/stream.m3u8',
              logo: '',
              category: 'Entertainment',
              source: 'iptv-org',
              reliabilityScore: 95,
            },
            {
              id: 'other-channel-456',
              name: 'Other Channel',
              url: 'http://example.com/stream2.m3u8',
              logo: '',
              category: 'News',
              source: 'iptv-org',
              reliabilityScore: 80,
            },
          ],
          categories: ['Entertainment', 'News'],
          languages: ['English'],
          countries: ['us'],
        }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Verify the recording indicator appears next to the recorded channel
    const recordingBadges = page.getByText('Recording');
    await expect(recordingBadges.first()).toBeVisible({ timeout: 5000 });

    // Verify it only appears for the recorded channel, not others
    const allBadges = await recordingBadges.count();
    expect(allBadges).toBe(1);
  });

  test('should not show recording indicator when no channels are being recorded', async ({ page }) => {
    // Mock the recording status API to return no active recordings
    await page.route('**/api/dvr/recording-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ recordingChannelIds: [] }),
      });
    });

    // Mock the playlist API so the channel list loads
    await page.route('**/api/iptv/channels', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          channels: [
            {
              id: 'channel-1',
              name: 'Some Channel',
              url: 'http://example.com/stream.m3u8',
              logo: '',
              category: 'Entertainment',
              source: 'iptv-org',
              reliabilityScore: 95,
            },
          ],
          categories: ['Entertainment'],
          languages: ['English'],
          countries: ['us'],
        }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Wait for the recording status to sync (5s poll interval + buffer)
    await page.waitForTimeout(6000);

    // Check for the destructive-styled badge specifically (not "No recording" text)
    const destructiveBadges = page.locator('[class*="destructive"]').filter({ hasText: 'Recording' });
    const count = await destructiveBadges.count();
    expect(count).toBe(0);
  });

  test('should update recording indicator when recording status changes', async ({ page }) => {
    // First response: no active recordings
    let callCount = 0;
    await page.route('**/api/dvr/recording-status', async (route) => {
      callCount++;
      if (callCount === 1) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ recordingChannelIds: [] }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ recordingChannelIds: ['channel-that-starts-recording'] }),
        });
      }
    });

    // Mock the playlist API
    await page.route('**/api/iptv/channels', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          channels: [
            {
              id: 'channel-that-starts-recording',
              name: 'Recording Channel',
              url: 'http://example.com/stream.m3u8',
              logo: '',
              category: 'Entertainment',
              source: 'iptv-org',
              reliabilityScore: 95,
            },
          ],
          categories: ['Entertainment'],
          languages: ['English'],
          countries: ['us'],
        }),
      });
    });

    await page.goto('/');

    // Wait for the channel list to load
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });

    // Initially no recording indicator — check for destructively-styled badge specifically
    let destructiveBadges = page.locator('[class*="destructive"]').filter({ hasText: 'Recording' });
    let count = await destructiveBadges.count();
    expect(count).toBe(0);

    // Wait for the polling interval to detect the status change (5s interval + buffer)
    await page.waitForTimeout(6000);

    // Now the recording indicator should appear
    destructiveBadges = page.locator('[class*="destructive"]').filter({ hasText: 'Recording' });
    count = await destructiveBadges.count();
    expect(count).toBeGreaterThan(0);
  });
});
