import { expect, test as base } from '@playwright/test';

const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
  'base64'
);

export const test = base.extend({
  app: async ({ page }, use, testInfo) => {
    const diagnostics = {
      consoleErrors: [],
      consoleWarnings: [],
      pageErrors: [],
      httpErrors: [],
      requestFailures: []
    };
    const supabaseRequests = [];

    const configurePage = async (targetPage) => {
      targetPage.on('console', (message) => {
        if (message.type() === 'error') diagnostics.consoleErrors.push(message.text());
        if (message.type() === 'warning') diagnostics.consoleWarnings.push(message.text());
      });
      targetPage.on('pageerror', (error) => diagnostics.pageErrors.push(error.message));
      targetPage.on('response', (response) => {
        const url = response.url();
        if (isLocalhost(url) && response.status() >= 400) {
          diagnostics.httpErrors.push(`${response.status()} ${response.request().method()} ${url}`);
        }
      });
      targetPage.on('requestfailed', (request) => {
        if (isLocalhost(request.url())) {
          const error = request.failure()?.errorText || 'failed';
          if (error !== 'net::ERR_ABORTED') {
            diagnostics.requestFailures.push(`${request.method()} ${request.url()}: ${error}`);
          }
        }
      });

      await targetPage.route('**/*.supabase.co/**', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        supabaseRequests.push({
          method: request.method(),
          url: request.url(),
          pathname: url.pathname,
          body: request.postData()
        });

        if (url.pathname.includes('/auth/v1/')) {
          const now = new Date().toISOString();
          if (url.pathname.endsWith('/signup')) {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                user: {
                  id: '00000000-0000-4000-8000-000000000001',
                  aud: 'authenticated',
                  role: 'authenticated',
                  email: request.postDataJSON()?.email || 'e2e@example.com',
                  email_confirmed_at: null,
                  app_metadata: { provider: 'email', providers: ['email'] },
                  user_metadata: { display_name: 'E2E User' },
                  created_at: now,
                  is_anonymous: false
                },
                session: null
              })
            });
            return;
          }
          if (url.pathname.endsWith('/logout')) {
            await route.fulfill({ status: 204, body: '' });
            return;
          }
          const session = {
            access_token: 'e2e-simulated-access-token',
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            refresh_token: 'e2e-simulated-refresh-token',
            user: {
              id: '00000000-0000-4000-8000-000000000001',
              aud: 'authenticated',
              role: 'authenticated',
              email: 'e2e@example.com',
              email_confirmed_at: now,
              app_metadata: { provider: 'email', providers: ['email'] },
              user_metadata: { display_name: 'E2E User' },
              created_at: now,
              is_anonymous: false
            }
          };
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ...session, user: session.user })
          });
          return;
        }

        if (url.pathname.includes('/storage/v1/object/')) {
          const isPublicObject = request.method() === 'GET';
          await route.fulfill(isPublicObject
            ? { status: 200, contentType: 'image/png', body: TRANSPARENT_PNG }
            : { status: 200, contentType: 'application/json', body: JSON.stringify({ Key: url.pathname }) });
          return;
        }

        if (url.pathname.startsWith('/rest/v1/')) {
          if (request.method() === 'GET' && url.pathname.endsWith('/progreso')) {
            await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
            return;
          }
          await route.fulfill({ status: 204, body: '' });
          return;
        }

        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      });

      await targetPage.route('https://fonts.googleapis.com/**', (route) =>
        route.fulfill({ status: 200, contentType: 'text/css', body: '' })
      );
      await targetPage.route('https://fonts.gstatic.com/**', (route) =>
        route.fulfill({ status: 200, contentType: 'font/woff2', body: '' })
      );
    };
    await configurePage(page);
    await page.goto('login.html');
    await page.locator('#loginEmail').fill('e2e@example.com');
    await page.locator('#loginPassword').fill('e2e-password');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL(/index\.html$/);

    await use({
      supabaseRequests,
      diagnostics,
      openPage: async () => {
        const newPage = await page.context().newPage();
        await configurePage(newPage);
        return newPage;
      },
      seedProgress: (progress, sessionStorage = {}) => page.addInitScript(
        ({ seededProgress, seededSessionStorage }) => {
          if (localStorage.getItem('progreso_tests') === null) {
            localStorage.setItem('progreso_tests', JSON.stringify(seededProgress));
          }
          for (const [key, value] of Object.entries(seededSessionStorage)) {
            sessionStorage.setItem(key, value);
          }
        },
        { seededProgress: progress, seededSessionStorage: sessionStorage }
      )
    });

    await page.waitForTimeout(50);
    const checkConsole = testInfo.project.name !== 'preview';
    expect(diagnostics.pageErrors, 'uncaught page errors').toEqual([]);
    expect(diagnostics.httpErrors, 'localhost HTTP responses >= 400').toEqual([]);
    expect(diagnostics.requestFailures, 'failed localhost requests').toEqual([]);
    if (checkConsole) {
      expect(diagnostics.consoleErrors, 'console.error messages').toEqual([]);
      expect(diagnostics.consoleWarnings, 'console.warn messages').toEqual([]);
    }
  }
});

export { expect };

function isLocalhost(value) {
  const { hostname } = new URL(value);
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}
