/**
 * Unified role login that works in BOTH local-dev and prod (PW_PROD) runs.
 *
 * Local dev: POST `/dev-login` (the fast role shortcut) — unchanged.
 *
 * Prod: there is no `/dev-login` on the server, so we drive the REAL
 * passwordless email flow against the same `@dev.test` role accounts that
 * `test:provision` seeds (admin@dev.test, expert1@dev.test, …). They have the
 * right flags (DevSeedService sets them) and end in `.test`, so under an
 * active TestScope `IrabiAuthMiddleware` auto-completes the code step — one
 * submit logs in. Because it's the same account the dev `/dev-login` role maps
 * to, every downstream assertion in the spec still holds.
 *
 * Cross-role specs used to inline their own `fetch('/dev-login')`; they now
 * call `roleLogin(page, role)` so the prod path is handled centrally.
 */
import { Page } from '@playwright/test';
import { isProd } from '../db/ssh-bridge';
import { warmAntiBotCookie } from '../guards/anti-bot';

/** Prod email login per role — mirrors DevLoginController's role→login map. */
// Separate from — and pointing at DIFFERENT accounts than — the ROLES map
// in global-setup.prod.ts, which decides who a SAVED-SESSION fixture
// (expertPage/userPage/…, roleStateFile()) is logged in as. This map is only
// for roleLogin(page, role) below: an on-demand login inside a test body.
// A spec that mixes the two (creates data keyed to one map's account, then
// opens the other map's saved session) gets a silently empty list, not an
// error — see the note on ROLES in global-setup.prod.ts, and D-166 in
// WorkDir/uat-defects.md for how that actually played out.
const PROD_ROLE_LOGIN: Record<string, string> = {
    admin:     'admin@dev.test',
    owner:     'owner@dev.test',
    moderator: 'moderator@dev.test',
    expert:    'expert1@dev.test',
    user:      'user1@dev.test',
};

// Protected route that forces the auth widget to render (public `/` is a
// landing page). Override via PW_PROD_AUTH_PATH if the app moves it.
const AUTH_PATH = process.env.PW_PROD_AUTH_PATH ?? '/system/';

/**
 * Drive the real `.test` email auto-login through the auth widget. The page is
 * left authenticated (the widget unmounts on success).
 */
export async function emailLogin(page: Page, login: string): Promise<void> {
    // Always start from a logged-out state. Cross-role specs reuse one
    // context to switch roles (devLoginOnContext) — if the context already
    // holds a session, the auth widget never renders and `auth-login-input`
    // times out. Clearing cookies forces the server to show the login form.
    // Scope routing is header-based (run-test-garnet-team + X-Test-Worker),
    // not cookie-based, so it survives the clear. The previous role's session
    // row on the server is simply abandoned (not logged out / not deleted),
    // so it never disturbs another context that shares that role.
    await page.context().clearCookies();
    await page.goto(AUTH_PATH);

    const input = page.locator('[data-test-id="auth-login-input"]');
    await input.waitFor({ state: 'visible', timeout: 20000 });
    await input.fill(login);

    // 152-ФЗ consent gate mints CSRF + enables submit.
    await page.locator('[data-test-id="auth-consent-pd"]').check();
    await page.waitForFunction(() => {
        const b = document.querySelector('[data-test-id="auth-submit-btn"]') as HTMLButtonElement | null;
        return !!b && !b.disabled;
    }, undefined, { timeout: 10000 });

    await page.locator('[data-test-id="auth-submit-btn"]').click();
    await page.waitForFunction(
        () => document.querySelector('[data-test-id="auth-submit-btn"]') === null,
        undefined,
        { timeout: 30000 },
    );
}

/**
 * Log `page` in as `role`. Prod → email auto-login; dev → `/dev-login` POST.
 * Leaves the page on `/`, matching the old inline helpers' contract.
 */
export async function roleLogin(page: Page, role: string): Promise<void> {
    if (isProd()) {
        const login = PROD_ROLE_LOGIN[role];
        if (!login) {
            throw new Error(`roleLogin: no prod email-login mapping for role "${role}"`);
        }
        await emailLogin(page, login);
    } else {
        // MUST run before the POST: contexts created via browser.newContext()
        // (including "ephemeral" ones from newScopedContext()) INHERIT the
        // project's storageState — so under a role-scoped project this page
        // may already carry that role's per-worker session cookie.
        // DevLoginController's dev-login POST does NOT rotate the session —
        // it rebinds `auth_login` on whatever row the cookie already
        // resolves to. Without clearing cookies first, calling roleLogin()
        // for a DIFFERENT role here would silently convert the worker's
        // shared session into that other role for the rest of the run
        // (observed as intermittent "Нет доступа" on admin-only routes).
        await page.context().clearCookies();

        // The dev-login POST is issued from the page context with a relative
        // URL, so the page must already be on the app origin — a freshly
        // created page is about:blank, where `fetch('/dev-login')` throws
        // "Failed to parse URL". Navigate first when needed.
        if (!/^https?:/.test(page.url())) {
            await page.goto('/');
        }
        const resp = await page.evaluate(async (r: string) => {
            const fd = new FormData();
            fd.append('role', r);
            const res = await fetch('/dev-login', { method: 'POST', body: fd });
            return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
        }, role);
        if (!resp.ok || !(resp.body as any)?.success) {
            throw new Error(`dev-login failed for ${role}: ${JSON.stringify(resp)}`);
        }
    }
    await page.goto('/');
    // Вход дважды чистит куки (см. clearCookies выше), унося вместе с ними и
    // анти-бот куку хоста. Без этого первый же POST теста уходит в барьер, а
    // проверка видит 200 от страницы-барьера вместо ответа приложения.
    await warmAntiBotCookie(page.context());
}
