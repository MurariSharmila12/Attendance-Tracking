import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOTS_DIR = path.resolve(__dirname, '../../docs/screenshots/stage-c-navigation');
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
    learner: { email: 'learner@attendance.example', password: passwords[2] },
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
  await page.waitForTimeout(350);
}

test('Stage C Custom Login Background & Admin Flyout Sidebar Verification', async ({ page }) => {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const creds = readDemoCredentials();

  // 1. Login Page Background + Compact Card + Responsive
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login', { waitUntil: 'networkidle' });
  const bgInfo = await page.evaluate(() => {
    const root = document.querySelector('.auth-bg');
    const bg = root ? getComputedStyle(root).backgroundImage : '';
    const img = document.querySelector('img[alt="Calibo AI Academy"]') as HTMLImageElement | null;
    const card = img?.closest('.bg-white');
    return {
      hasBgImage: bg.includes('login-background'),
      cardWidth: card ? Math.round(card.getBoundingClientRect().width) : 0,
      cardHeight: card ? Math.round(card.getBoundingClientRect().height) : 0,
      logoHeight: img ? Math.round(img.getBoundingClientRect().height) : 0,
    };
  });
  expect(bgInfo.hasBgImage).toBe(true);
  expect(bgInfo.cardWidth).toBe(392);
  expect(bgInfo.cardHeight).toBeLessThanOrEqual(480);
  expect(bgInfo.logoHeight).toBeGreaterThanOrEqual(76);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-login-new-background-desktop.png') });

  // 1366x768 laptop
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(150);
  const laptopScroll = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
  expect(laptopScroll).toBe(false);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-login-new-background-laptop.png') });

  // 390x844 mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(mobileOverflow).toBe(false);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-login-new-background-mobile.png') });

  // Forgot password background
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.waitForURL('**/forgot-password');
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04-forgot-password-background.png') });

  // 2. Admin Flyout Sidebar Verification (1366x768)
  await page.setViewportSize({ width: 1366, height: 768 });
  await loginAs(page, creds.admin.email, creds.admin.password);
  await page.waitForSelector('text=TOTAL LEARNERS', { timeout: 15000 });
  await page.waitForTimeout(450);

  // Verify only 6 primary items in desktop nav and zero sidebar scroll
  const adminNavCheck = await page.evaluate(() => {
    const nav = document.querySelector('aside nav[aria-label="Administrator navigation"]');
    const items = nav ? Array.from(nav.querySelectorAll('ul > li')) : [];
    const main = document.querySelector('main');
    return {
      count: items.length,
      labels: items.map((li) => li.textContent?.replace(/\d+$/, '').trim()),
      scrollable: nav ? nav.scrollHeight > nav.clientHeight : true,
      mainLeft: main ? Math.round(main.getBoundingClientRect().left) : 0,
    };
  });
  expect(adminNavCheck.count).toBe(6);
  expect(adminNavCheck.scrollable).toBe(false);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05-admin-sidebar-default.png') });

  const nav = page.getByRole('navigation', { name: 'Administrator navigation' });

  // Academics flyout
  await nav.getByRole('button', { name: /Academics/i }).click();
  const academicsMenu = page.getByRole('menu', { name: 'Academics submenu' });
  await expect(academicsMenu).toBeVisible();
  await expect(academicsMenu.getByRole('menuitem')).toHaveCount(4);
  await page.waitForTimeout(220);
  // Ensure main content did not shift
  const mainLeftDuringFlyout = await page.evaluate(() => Math.round(document.querySelector('main')!.getBoundingClientRect().left));
  expect(mainLeftDuringFlyout).toBe(adminNavCheck.mainLeft);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06-admin-academics-flyout.png') });

  // Attendance flyout (auto-closes Academics)
  await nav.getByRole('button', { name: /Attendance/i }).click();
  await expect(academicsMenu).toHaveCount(0);
  const attendanceMenu = page.getByRole('menu', { name: 'Attendance submenu' });
  await expect(attendanceMenu).toBeVisible();
  await expect(attendanceMenu.getByRole('menuitem')).toHaveCount(4);
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07-admin-attendance-flyout.png') });

  // Leave Management flyout
  await nav.getByRole('button', { name: /Leave Management/i }).click();
  await expect(attendanceMenu).toHaveCount(0);
  const leaveMenu = page.getByRole('menu', { name: 'Leave Management submenu' });
  await expect(leaveMenu).toBeVisible();
  await expect(leaveMenu.getByRole('menuitem')).toHaveCount(2);
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08-admin-leave-flyout.png') });

  // Reports flyout
  await nav.getByRole('button', { name: /Reports/i }).click();
  const reportsMenu = page.getByRole('menu', { name: 'Reports submenu' });
  await expect(reportsMenu).toBeVisible();
  await expect(reportsMenu.getByRole('menuitem')).toHaveCount(5);
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '09-admin-reports-flyout.png') });

  // System flyout
  await nav.getByRole('button', { name: /System/i }).click();
  const systemMenu = page.getByRole('menu', { name: 'System submenu' });
  await expect(systemMenu).toBeVisible();
  await expect(systemMenu.getByRole('menuitem')).toHaveCount(4);
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '10-admin-system-flyout.png') });

  // Escape closes flyout
  await page.keyboard.press('Escape');
  await expect(systemMenu).toHaveCount(0);

  // Navigate to Learner Management via Academics flyout, then reopen Academics to verify active highlight
  await nav.getByRole('button', { name: /Academics/i }).click();
  await page.getByRole('menuitem', { name: 'Learner Management' }).click();
  await page.waitForURL('**/admin/learners');
  await page.waitForSelector('text=LRN0016', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(200);
  await expect(academicsMenu).toHaveCount(0);

  await nav.getByRole('button', { name: /Academics/i }).click();
  await expect(academicsMenu.getByRole('menuitem', { name: 'Learner Management' })).toHaveAttribute('aria-current', 'page');
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '11-admin-active-submenu.png') });
  await page.keyboard.press('Escape');

  // Collapsed sidebar + flyout
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await page.waitForTimeout(250);
  await nav.getByRole('button', { name: 'Reports' }).click();
  await expect(page.getByRole('menu', { name: 'Reports submenu' })).toBeVisible();
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '12-admin-collapsed-sidebar.png') });
  await page.keyboard.press('Escape');

  // Mobile navigation drawer
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.waitForTimeout(200);
  const mobileNav = page.getByRole('navigation', { name: 'Mobile administrator navigation' });
  await mobileNav.getByRole('button', { name: /Academics/i }).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '13-admin-mobile-navigation.png') });

  // 3. Verify Trainer & Learner sidebars remain unchanged
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await loginAs(page, creds.trainer.email, creds.trainer.password);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '14-trainer-navigation-verification.png') });

  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await loginAs(page, creds.learner.email, creds.learner.password);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '15-learner-navigation-verification.png') });
});
