import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOTS_DIR = path.resolve(__dirname, '../../docs/screenshots/stage-c-branding');
const CREDS_FILE = path.resolve(__dirname, '../../backend/.dev-demo-accounts.txt');

function readDemoCredentials() {
  const raw = fs.readFileSync(CREDS_FILE, 'utf-8');
  const lines = raw.split(/\r?\n/);
  const passwords = lines
    .filter((l) => l.includes('Password:'))
    .map((l) => l.split('Password:')[1].trim());
  return {
    admin: { email: 'admin@attendance.example', password: passwords[0] },
    trainer: { email: 'trainer@attendance.example', password: passwords[1] },
    learner: { email: 'learner@attendance.example', password: passwords[2] },
  };
}

async function assertLogoLoaded(page: import('@playwright/test').Page) {
  const img = page.locator('img[alt="Calibo AI Academy"]').first();
  await expect(img).toBeVisible();
  const loaded = await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0);
  expect(loaded).toBe(true);
}

async function loginAs(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
}

test('Stage C Branding, Logo Integration & Redesigned Auth Verification', async ({ page }) => {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const creds = readDemoCredentials();
  const consoleErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('401 (Unauthorized)')) consoleErrors.push(txt);
    }
  });

  // 1. Desktop Login (1440x900)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Attendance Tracking' })).toBeVisible();
  await expect(page.getByText('Sign in to your account')).toBeVisible();
  await assertLogoLoaded(page);

  // Verify password toggle
  const pwdInput = page.getByLabel('Password', { exact: true });
  await expect(pwdInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(pwdInput).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-login-desktop.png'), fullPage: true });

  // 2. Laptop 1366x768 (must fit cleanly without vertical scrollbar)
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/login');
  await assertLogoLoaded(page);
  const fitsLaptop = await page.evaluate(
    () => document.documentElement.scrollHeight <= window.innerHeight + 2
  );
  expect(fitsLaptop).toBe(true);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-login-laptop-1366x768.png') });

  // 3. Mobile Login (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await assertLogoLoaded(page);
  const mobileNoHScroll = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 2
  );
  expect(mobileNoHScroll).toBe(true);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-login-mobile.png'), fullPage: true });

  // 4. Forgot Password page
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('link', { name: /Forgot password\?/i }).click();
  await page.waitForURL('**/forgot-password');
  await expect(page.getByRole('heading', { name: 'Forgot Password' })).toBeVisible();
  await assertLogoLoaded(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04-forgot-password.png'), fullPage: true });

  // Invalid login check
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill('admin@attendance.example');
  await page.getByLabel('Password', { exact: true }).fill('WrongPassword99');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 10000 });

  // 5. Admin login -> redirect & sidebar logo
  await loginAs(page, creds.admin.email, creds.admin.password);
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  await expect(page.getByRole('button', { name: /Total Learners 200/i })).toBeVisible({ timeout: 15000 });
  await assertLogoLoaded(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05-admin-sidebar-logo.png') });
  await page.getByRole('button', { name: /Logout/i }).click();
  await page.waitForURL('**/login');

  // 6. Trainer login -> redirect & sidebar logo
  await loginAs(page, creds.trainer.email, creds.trainer.password);
  await expect(page).toHaveURL(/\/trainer\/dashboard/);
  await expect(page.getByRole('button', { name: /Assigned Batches/i })).toBeVisible({ timeout: 15000 });
  await assertLogoLoaded(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06-trainer-sidebar-logo.png') });
  await page.getByRole('button', { name: /Logout/i }).click();
  await page.waitForURL('**/login');

  // 7. Learner login -> redirect & sidebar logo
  await loginAs(page, creds.learner.email, creds.learner.password);
  await expect(page).toHaveURL(/\/learner\/dashboard/);
  await expect(page.getByRole('heading', { name: 'Aarav Sharma' })).toBeVisible({ timeout: 15000 });
  await assertLogoLoaded(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07-learner-sidebar-logo.png') });

  expect(consoleErrors).toEqual([]);
});
