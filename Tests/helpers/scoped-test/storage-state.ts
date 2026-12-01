/**
 * Возврат контекста к сохранённому состоянию входа между проверками.
 *
 * Без этого выход или очистка кук в одной проверке протекает в
 * следующую, живущую в том же воркере.
 */

import * as fs from 'node:fs';
import { BrowserContext } from '@playwright/test';
import { warmAntiBotCookie } from '../guards/anti-bot';

type WorkerScope = {
    /**
     * Resolved framework table prefix for this worker. Equivalent to
     * `getDbPrefix()` but exposed as a fixture so specs can destructure
     * it from the test args alongside `page`/`request`.
     */
    dbPrefix: string;

    /**
     * Numeric worker index, mirrors `testInfo.parallelIndex`. Useful for
     * picking per-worker resources (auth state files, ports, etc.).
     */
    workerIndex: number;
};

/**
 * Cache of parsed storageState files keyed by absolute path. Each
 * worker reads its assigned storageState at most once.
 */
const STATE_CACHE = new Map<string, any>();

export function loadStateOnce(stateFile: string | undefined): any | null {
    if (!stateFile) return null;
    if (STATE_CACHE.has(stateFile)) return STATE_CACHE.get(stateFile);
    if (!fs.existsSync(stateFile)) {
        STATE_CACHE.set(stateFile, null);
        return null;
    }
    const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf-8'));
    STATE_CACHE.set(stateFile, parsed);
    return parsed;
}

/**
 * Стереть localStorage приложения во всём контексте.
 *
 * Хранилище живёт в контексте, а не в странице: фикстура `page` закрывает
 * страницу прошлой проверки раньше, чем наступает следующий сброс, и
 * стирать «на открытых страницах» было нечего. Так через границу проверок
 * переезжал кэш счётчиков `garnet:counts:shared`: он свежее 19 с, и первый
 * опрос новой страницы брал его вместо сервера — значок с
 * непрочитанными пропадал у проверки, которая только что подсадила данные.
 *
 * Страница-посредник получает настоящий origin за счёт подменённого ответа:
 * запрос до сервера не доходит, а запись идёт ровно в хранилище приложения.
 * Остаётся то, что лежит в снимке входа (`origins`), как у свежего контекста.
 * sessionStorage умирает вместе со страницей и стирать его отдельно не нужно.
 */
async function resetLocalStorage(ctx: BrowserContext, baseURL: string, state: any): Promise<void> {
    const origin = new URL(baseURL).origin;
    const kept: Array<{ name: string; value: string }> = state?.origins?.find((o: any) => o.origin === origin)?.localStorage ?? [];
    const page = await ctx.newPage();
    try {
        await page.route('**/*', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '' }));
        await page.goto(`${origin}/`);
        await page.evaluate((items) => {
            localStorage.clear();
            for (const { name, value } of items) localStorage.setItem(name, value);
        }, kept);
    } finally {
        await page.close().catch(() => { /* контекст уже закрывается */ });
    }
}

/**
 * Reset a BrowserContext back to the cookies/origins recorded in its
 * project's storageState file. Called between tests when we're reusing
 * a worker-scoped context — otherwise one test's logout/clearCookies
 * leaks into the next test in the same worker.
 *
 * If no storageState is configured for the project, just clears
 * cookies — the project never had any to begin with.
 */
export async function resetContextToStorageState(
    ctx: BrowserContext,
    stateFile: string | undefined,
    baseURL: string,
): Promise<void> {
    await ctx.clearCookies();
    const state = loadStateOnce(stateFile);
    if (state?.cookies?.length) {
        await ctx.addCookies(state.cookies);
    }
    await resetLocalStorage(ctx, baseURL, state);

    await warmAntiBotCookie(ctx);
}
