/**
 * Контракт фикстур `page` и `*Page`: localStorage одной проверки не доезжает до
 * следующей проверки того же воркера.
 *
 * Контекст живёт весь воркер, а хранилище — в контексте, не в странице.
 * Фикстура закрывала страницу раньше, чем наступал следующий сброс, и стирать
 * было нечего: сброс обходил открытые страницы, которых уже не было. Так
 * кэш `garnet:counts:shared` (свежий 19 с) переезжал в следующую проверку, и
 * первый опрос счётчиков брал его вместо сервера — значок непрочитанных
 * пропадал у проверки, которая только что подсадила данные
 * (support-widget-badge-support-only). Падало только когда проверка
 * доходила до значка позже +2 с от старта страницы, то есть под нагрузкой.
 *
 * Пары идут последовательно: вторая проверка обязана оказаться в том же
 * воркере сразу за первой.
 */
import { test, expect } from '../helpers/scoped-test';
import type { Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

const KEY = 'e2e:storage-reset-probe';
const LEFT = 'left-by-previous-test';

/** Открыть любую страницу приложения: хранилище доступно только на его origin. */
async function openApp(page: Page): Promise<void> {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
}

test.describe('page: localStorage between tests', () => {
    test('1. a test leaves a value in localStorage', async ({ page }) => {
        await openApp(page);
        await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, LEFT]);

        expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(LEFT);
    });

    test('2. the next test starts with an empty localStorage', async ({ page }) => {
        await openApp(page);

        expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
    });
});

test.describe('userPage: localStorage between tests', () => {
    test('1. a test leaves a value in localStorage', async ({ userPage }) => {
        await openApp(userPage);
        await userPage.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, LEFT]);

        expect(await userPage.evaluate((key) => localStorage.getItem(key), KEY)).toBe(LEFT);
    });

    test('2. the next test starts with an empty localStorage', async ({ userPage }) => {
        await openApp(userPage);

        expect(await userPage.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
    });
});
