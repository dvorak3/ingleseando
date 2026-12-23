import { test, expect } from './fixtures.js';

test('el registro solicita el correo y espera su confirmación', async ({ page, app }) => {
  void app;
  await page.evaluate(() => localStorage.clear());
  await page.goto('login.html');
  await page.getByRole('tab', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre').fill('Aday');
  await page.locator('#registroEmail').fill('aday@example.com');
  await page.getByLabel('Crea una contraseña').fill('password-segura');
  await page.getByLabel('Repite la contraseña').fill('password-segura');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();

  await expect(page.getByRole('status')).toContainText('Revisa tu correo y confirma');
  await expect(page).toHaveURL(/login\.html$/);
});

test('el acceso sin sesión redirige el test a la página de login', async ({ page, app }) => {
  void app;
  await page.evaluate(() => localStorage.clear());
  await page.goto('test.html?modo=repaso&deck=oxford3000');

  await expect(page).toHaveURL(/login\.html$/);
});

test('cerrar sesión vuelve al acceso y permite iniciar sesión de nuevo', async ({ page, app }) => {
  void app;
  await page.goto('index.html');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/login\.html$/);
  await page.locator('#loginEmail').fill('e2e@example.com');
  await page.locator('#loginPassword').fill('e2e-password');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/index\.html$/);
});
