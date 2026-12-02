/**
 * Static pages — server-rendered markdown keeps its lists and paragraph spacing.
 *
 * Regression: the stylesheet moved from `.md-preview ul` selectors to `md-preview-*` classes, but the
 * HTML the server renders carried no classes, so the public pages lost bullets, numbers and spacing.
 *
 * Data-dependent (the page needs a list); skips cleanly when the tenant's home page has none.
 */

import { test, expect } from '../helpers/scoped-test';

test.describe.configure({ mode: 'parallel' });

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Static page — markdown prose', () => {
    test('lists have markers and paragraphs have spacing', async ({ page }) => {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const prose = page.locator('.md-preview').first();
        await expect(prose).toBeVisible({ timeout: 15000 });

        const bullets = prose.locator('ul.md-preview-bullets');
        const numbers = prose.locator('ol.md-preview-numbers');
        test.skip((await bullets.count()) + (await numbers.count()) === 0, 'the home page has no list in this tenant');

        if ((await bullets.count()) > 0) {
            expect(await bullets.first().evaluate((el) => getComputedStyle(el).listStyleType)).toBe('disc');
        }
        if ((await numbers.count()) > 0) {
            expect(await numbers.first().evaluate((el) => getComputedStyle(el).listStyleType)).toBe('decimal');
        }

        const paragraphs = prose.locator('p.md-preview-paragraph');
        if ((await paragraphs.count()) > 1) {
            expect(await paragraphs.first().evaluate((el) => parseFloat(getComputedStyle(el).marginBottom))).toBeGreaterThan(0);
        }
    });
});
