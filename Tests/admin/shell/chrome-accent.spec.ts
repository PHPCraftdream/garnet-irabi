/**
 * Admin shell — the chrome keeps its accent colour and page-hero bar.
 *
 * Regression: after the move to functional classes the top-menu links, the sidebar, the utility
 * icons and the admin gear lost the accent colour a global `a` rule used to give them (they went
 * muted grey), the page hero lost its 4px accent bar and its title went from bold to semibold,
 * and the ticket status chips on the dashboard showed raw codes instead of their labels.
 */

import { test, expect } from '../../helpers/scoped-test';
import type { Page } from '@playwright/test';

test.describe.configure({ mode: 'parallel' });

async function colourOf(page: Page, selector: string): Promise<string> {
    return page.locator(selector).first().evaluate((el) => getComputedStyle(el).color);
}

test.describe('Admin shell — chrome colours', () => {
    test('top menu, sidebar and utility icons are accent, like the active items', async ({ page }) => {
        await page.goto('/admin/logs/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.nav-top-link-active').first()).toBeVisible({ timeout: 15000 });
        await expect(page.locator('.nav-side-link-active').first()).toBeVisible({ timeout: 15000 });
        await expect(page.locator('.utility-icon-button').first()).toBeVisible({ timeout: 15000 });

        const accent = await colourOf(page, '.nav-top-link-active');
        expect(await colourOf(page, '.nav-top-link')).toBe(accent);
        expect(await colourOf(page, '.nav-side-link')).toBe(accent);
        expect(await colourOf(page, '.utility-icon-button:not([aria-current])')).toBe(accent);
    });

    test('the page hero has its 4px accent bar and a bold title', async ({ page }) => {
        await page.goto('/admin/logs/', { waitUntil: 'domcontentloaded' });
        const hero = page.locator('.page-hero').first();
        await expect(hero).toBeVisible({ timeout: 15000 });

        const bar = await hero.evaluate((el) => {
            const before = getComputedStyle(el, '::before');
            return { position: before.position, width: before.width, image: before.backgroundImage };
        });
        expect(bar.position).toBe('absolute');
        expect(bar.width).toBe('4px');
        expect(bar.image).toContain('linear-gradient');

        expect(await page.locator('.page-hero-title').first().evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
    });

    test('the admin gear next to a person is accent', async ({ page }) => {
        await page.goto('/system/admin/dashboard', { waitUntil: 'domcontentloaded' });
        const activity = page.locator('[data-test-id="admin-dash-activity"]');
        await expect(activity).toBeVisible({ timeout: 15000 });
        const gears = activity.locator('a.entity-person-admin');
        test.skip((await gears.count()) === 0, 'no recent-activity rows in this tenant');

        const accent = await colourOf(page, '.nav-top-link-active');
        expect(await gears.first().evaluate((el) => getComputedStyle(el).color)).toBe(accent);
    });
});

test.describe('Admin shell — dashboard support widget', () => {
    test('ticket statuses are labels, not raw codes', async ({ page }) => {
        await page.goto('/system/admin/dashboard', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('[data-test-id="admin-dash-activity"]')).toBeVisible({ timeout: 15000 });
        await expect(page.locator('body')).not.toContainText(/\b(waiting_support|waiting_user|in_progress|on_hold)\b/);
    });
});
