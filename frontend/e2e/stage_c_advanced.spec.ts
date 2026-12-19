import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '../../docs/screenshots/stage-c-advanced-improvements');
const CREDS_FILE = path.resolve(__dirname, '../../backend/.dev-demo-accounts.txt');

function readDemoCredentials() {
  const raw = fs.readFileSync(CREDS_FILE, 'utf-8');
  const passwords = raw
    .split(/\r?\n/)
    .filter((l) => l.includes('Password:'))
    .map((l) => l.split('Password:')[1].trim());
  return {
    admin: { email: 'admin@attendance.example', password: passwords[0] },
    trainer: { email: 'trainer@attendance.example', password: passwords[1] },
  };
}

async function loginAs(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => !document.querySelector('.animate-pulse'), { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(450);
}

test('Stage C Advanced Improvements Verification & 20 Screenshots', async ({ page }) => {
  test.setTimeout(120000);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const creds = readDemoCredentials();

  // 1. Login Page 100%, Zoom-out (80%), Zoom-in (125%)
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/login', { waitUntil: 'networkidle' });
  const login100 = await page.evaluate(() => {
    const wordmark = document.querySelector('img[alt="Calibo"]')!.getBoundingClientRect();
    const card = document.querySelector('img[alt="Calibo AI Academy"]')!.closest('.bg-white')!.getBoundingClientRect();
    return {
      vScroll: document.documentElement.scrollHeight > window.innerHeight,
      hScroll: document.documentElement.scrollWidth > window.innerWidth,
      gap: Math.round(card.top - wordmark.bottom),
      cardWidth: Math.round(card.width),
      cardHeight: Math.round(card.height),
    };
  });
  expect(login100.vScroll).toBe(false);
  expect(login100.hScroll).toBe(false);
  expect(login100.gap).toBeGreaterThanOrEqual(12);
  expect(login100.cardWidth).toBe(392);
  await page.screenshot({ path: path.join(OUT_DIR, '01-login-page-100-percent.png') });

  // Simulated browser zoom-out (80% -> larger CSS viewport 1708x960) & zoom-in (125% -> 1093x614)
  await page.setViewportSize({ width: 1708, height: 960 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT_DIR, '02-login-page-zoom-out.png') });

  await page.setViewportSize({ width: 1093, height: 614 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT_DIR, '03-login-page-zoom-in.png') });

  // 2. Trainer Welcome Header (check before Admin or after clearing storage)
  await page.setViewportSize({ width: 1366, height: 768 });
  await loginAs(page, creds.trainer.email, creds.trainer.password);
  await expect(page.locator('header h1')).toContainText('Welcome, Dr. Arvind Krishnan');
  await expect(page.locator('main h2')).toHaveCount(0);
  await page.screenshot({ path: path.join(OUT_DIR, '05-trainer-welcome-header.png') });

  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  // 3. Admin Welcome Header + Sidebar Settings + System Submenu
  await loginAs(page, creds.admin.email, creds.admin.password);
  await page.waitForSelector('text=TOTAL LEARNERS', { timeout: 15000 });
  await page.waitForSelector('main .recharts-wrapper', { timeout: 15000 });
  await page.waitForTimeout(450);

  await expect(page.locator('header h1')).toHaveText('Welcome, Administrator');
  const adminNav = page.getByRole('navigation', { name: 'Administrator navigation' });
  const navItems = await adminNav.locator('> ul > li').count();
  expect(navItems).toBe(7);
  await page.screenshot({ path: path.join(OUT_DIR, '04-admin-welcome-header.png') });

  // System submenu should have 3 items (no Settings)
  await adminNav.getByRole('button', { name: /System/i }).click();
  const sysMenu = page.getByRole('menu', { name: 'System submenu' });
  await expect(sysMenu).toBeVisible();
  await expect(sysMenu.getByRole('menuitem')).toHaveCount(3);
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(OUT_DIR, '07-system-submenu.png') });
  await page.keyboard.press('Escape');

  // Direct Settings navigation
  await adminNav.getByRole('link', { name: 'Settings' }).click();
  await page.waitForURL('**/admin/settings');
  await page.waitForFunction(() => !document.querySelector('.animate-pulse'), { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '06-admin-sidebar-settings.png') });

  // 4. Settings 9 Sections + Dark Mode Persistence
  await page.screenshot({ path: path.join(OUT_DIR, '12-general-settings.png') });

  const secNav = page.getByRole('navigation', { name: 'Settings categories' });
  await secNav.getByRole('button', { name: 'Academic Calendar' }).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, '13-academic-calendar-settings.png') });

  await secNav.getByRole('button', { name: 'Attendance Policies' }).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, '14-attendance-policy-settings.png') });

  await secNav.getByRole('button', { name: 'Leave Policies' }).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, '15-leave-policy-settings.png') });

  await secNav.getByRole('button', { name: 'Notifications' }).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, '16-notification-preferences.png') });

  await secNav.getByRole('button', { name: 'Reports & Exports' }).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, '19-report-preferences.png') });

  await secNav.getByRole('button', { name: 'Appearance & Accessibility' }).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, '17-appearance-settings.png') });

  // Switch to Dark Mode, Save, Verify Persistence after reload, Capture 18, then restore Light Mode
  await page.locator('select').first().selectOption('dark');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const isDarkPersisted = await page.evaluate(() => document.documentElement.classList.contains('theme-dark'));
  expect(isDarkPersisted).toBe(true);
  await secNav.getByRole('button', { name: 'Appearance & Accessibility' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT_DIR, '18-dark-mode-preview.png') });

  // Restore Light Mode
  await page.locator('select').first().selectOption('light');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.waitForTimeout(450);

  // 5. Attendance Analytics Overview, Comparison, Heatmap, Monitoring
  await adminNav.getByRole('button', { name: /Reports/i }).click();
  await page.getByRole('menuitem', { name: 'Attendance Analytics' }).click();
  await page.waitForURL('**/admin/reports/analytics');
  await page.waitForSelector('main .recharts-wrapper', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT_DIR, '08-attendance-analytics-overview.png') });
  await page.screenshot({ path: path.join(OUT_DIR, '10-attendance-comparison.png') });

  await page.getByRole('tab', { name: /Heatmap & Weekday Patterns/i }).click();
  await page.waitForSelector('div[role="grid"]', { timeout: 10000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT_DIR, '09-attendance-heatmap.png') });

  await page.getByRole('tab', { name: /Learners Requiring Attention/i }).click();
  await page.waitForSelector('#learners-attention table', { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '11-learner-monitoring.png') });

  // 6. Mobile Responsive Layout
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/dashboard', { waitUntil: 'networkidle' });
  await page.waitForSelector('text=TOTAL LEARNERS', { timeout: 15000 });
  await page.waitForTimeout(400);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(mobileOverflow).toBe(false);
  await page.screenshot({ path: path.join(OUT_DIR, '20-mobile-responsive-layout.png') });
});
