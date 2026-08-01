import { test, expect } from '@playwright/test';

test.describe('EPG Grid Page', () => {
  test('should not have any console ReferenceError errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.goto('/epg-grid');
    await page.waitForTimeout(2000);

    const referenceErrors = errors.filter((e) =>
      e.includes('ReferenceError')
    );
    expect(referenceErrors).toEqual([]);
  });

  test('should show loading text and then render the grid', async ({ page }) => {
    await page.goto('/epg-grid');

    // Should show loading initially
    await expect(page.getByText('Loading EPG grid...')).toBeVisible();

    // Wait for the grid header to appear (meaning data loaded)
    await expect(page.getByRole('heading', { name: /EPG Grid/ })).toBeVisible({
      timeout: 15000,
    });
  });

  test('should render the EPG grid structure after loading', async ({ page }) => {
    await page.goto('/epg-grid');

    await expect(page.getByRole('heading', { name: /EPG Grid/ })).toBeVisible({
      timeout: 15000,
    });

    // The grid should have time column headers (00:00 through 23:00)
    // or a "No channels" / "Showing" status message
    const hasTimeSlots = await page.getByText('00:00').count();
    const hasNoChannels = await page.getByText('No channels found').count();
    const hasShowing = await page.getByText(/showing/i).count();

    expect(hasTimeSlots > 0 || hasNoChannels > 0 || hasShowing > 0).toBe(true);
  });

  test('should have a country selector and date navigation', async ({ page }) => {
    await page.goto('/epg-grid');

    await expect(page.getByRole('heading', { name: /EPG Grid/ })).toBeVisible({
      timeout: 15000,
    });

    // Country selector should be visible (shadcn/ui Select renders as a button)
    const combobox = page.getByRole('combobox').first();
    await expect(combobox).toBeVisible({ timeout: 5000 });

    // Previous/Next navigation buttons should exist
    const buttons = page.getByRole('button');
    expect(await buttons.count()).toBeGreaterThanOrEqual(2);
  });

  test('should not leak any unhandled promise rejections', async ({ page }) => {
    const rejections: string[] = [];
    page.on('pageerror', (err) => {
      rejections.push(err.message);
    });

    await page.goto('/epg-grid');
    await page.waitForTimeout(3000);

    const refErrors = rejections.filter((r) => r.includes('ReferenceError'));
    expect(refErrors).toEqual([]);
  });
});
