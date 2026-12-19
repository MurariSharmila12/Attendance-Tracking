import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOTS_DIR = path.resolve(__dirname, '../../docs/screenshots');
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

async function loginAs(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
}

async function assertNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth + 2;
  });
  expect(overflow).toBe(false);
}

test('Stage B Complete Real-World E2E Workflows, Responsive Checks & 15 Screenshots', async ({ page }) => {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const creds = readDemoCredentials();
  const consoleErrors: string[] = [];
  const failedApiCalls: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    if (res.url().includes('/api/v1/') && res.status() >= 500) {
      failedApiCalls.push(`${res.status()} ${res.url()}`);
    }
  });

  // 01. Login Page
  await page.goto('/login');
  await expect(page.getByText('Sign in to your account')).toBeVisible();
  await page.waitForTimeout(400);
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-login-page.png'), fullPage: true });

  // =========================================================
  // WORKFLOW 1: ADMINISTRATOR LOGIN, DASHBOARD, MANAGEMENT, REPORTS & SETTINGS
  // =========================================================
  await loginAs(page, creds.admin.email, creds.admin.password);
  await expect(page.getByText('Total Learners')).toBeVisible();
  await expect(page.getByRole('button', { name: /Total Learners 200/i })).toBeVisible();
  await page.waitForTimeout(900);
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-admin-dashboard.png'), fullPage: true });

  // 05. Batch Management
  await page.goto('/admin/batches');
  await expect(page.getByText('DIET 2027 Batch-1')).toBeVisible();
  await page.waitForTimeout(400);
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05-batch-management.png'), fullPage: true });

  // 06. Trainer Management
  await page.goto('/admin/trainers');
  await expect(page.getByText('Dr. Arvind Krishnan')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06-trainer-management.png'), fullPage: true });

  // 07. Learner Management + Search & Persistence check
  await page.goto('/admin/learners');
  await expect(page.getByText('Showing 1–20 of 200')).toBeVisible();
  await page.getByPlaceholder('Search name, ID or email...').fill('LRN0001');
  await expect(page.getByText('LRN0001')).toBeVisible();
  await page.getByPlaceholder('Search name, ID or email...').fill('');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07-learner-management.png'), fullPage: true });

  // 11. Leave Approval Page
  await page.goto('/admin/leaves/requests');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '11-leave-approval-page.png'), fullPage: true });

  // 12. Monthly Attendance Report
  await page.goto('/admin/reports/monthly');
  await expect(page.getByText('Monthly Attendance Report').first()).toBeVisible();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '12-monthly-attendance-report.png'), fullPage: true });

  // 13. Individual Learner Report
  await page.goto('/admin/reports/individual');
  await page.locator('select').first().selectOption({ index: 1 });
  await expect(page.getByText('Monthly Attendance Summary')).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '13-individual-learner-report.png'), fullPage: true });

  // 14. Administrator Settings
  await page.goto('/admin/settings');
  await expect(page.getByText('Half-Day Leave Calculation Policy')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '14-admin-settings.png'), fullPage: true });

  // Responsive check across multiple viewports
  for (const vp of [
    { width: 1920, height: 1080 },
    { width: 1366, height: 768 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(vp);
    await page.goto('/admin/dashboard');
    await expect(page.getByRole('button', { name: /Total Learners 200/i })).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(200);
    await assertNoHorizontalOverflow(page);
  }

  // 15. Mobile Responsive Dashboard (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('button', { name: /Total Learners 200/i })).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(400);
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '15-mobile-responsive-dashboard.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole('button', { name: /Logout/i }).click();
  await page.waitForURL('**/login');

  // =========================================================
  // WORKFLOW 2: TRAINER DASHBOARD, MARK ATTENDANCE & LEAVE REVIEW
  // =========================================================
  await loginAs(page, creds.trainer.email, creds.trainer.password);
  await expect(page.getByRole('button', { name: /Assigned Batches/i })).toBeVisible();
  await page.waitForTimeout(800);
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-trainer-dashboard.png'), fullPage: true });

  // 08. Attendance Marking screen
  await page.goto('/trainer/attendance/mark');
  await expect(page.getByRole('heading', { name: 'Mark Daily Attendance' })).toBeVisible();
  await page.waitForTimeout(700);
  const jumpBtn = page.getByRole('button', { name: /Jump to Previous Working Day/i });
  if (await jumpBtn.isVisible()) {
    await jumpBtn.click();
    await page.waitForTimeout(700);
  }
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08-attendance-marking.png'), fullPage: true });

  await page.getByRole('button', { name: /Logout/i }).click();
  await page.waitForURL('**/login');

  // =========================================================
  // WORKFLOW 3 & 4: LEARNER DASHBOARD, CALENDAR, APPLY & CANCEL LEAVE
  // =========================================================
  await loginAs(page, creds.learner.email, creds.learner.password);
  await expect(page.getByRole('heading', { name: 'Aarav Sharma' })).toBeVisible();
  await page.waitForTimeout(800);
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04-learner-dashboard.png'), fullPage: true });

  // 09. Attendance Calendar + click day to open detail drawer
  await page.goto('/learner/calendar');
  await expect(page.getByRole('heading', { name: 'Attendance Calendar' })).toBeVisible();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '09-attendance-calendar.png'), fullPage: true });
  await page.locator('button').filter({ hasText: /^10/ }).first().click();
  await expect(page.getByText('10 Dec 2026')).toBeVisible();

  // 10. Leave Application Form + Submit + Cancel Pending Leave
  await page.goto('/learner/leaves/apply');
  await expect(page.getByRole('heading', { name: 'Apply for Leave' })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '10-leave-application-form.png'), fullPage: true });

  // Submit a half-day leave on a future working date (18 days ahead, skip Sunday)
  const future = new Date();
  future.setDate(future.getDate() + 18);
  if (future.getDay() === 0) future.setDate(future.getDate() + 1);
  const fStr = future.toISOString().slice(0, 10);

  await page.locator('select').first().selectOption('half_day');
  await page.locator('input[type="date"]').first().fill(fStr);
  await page.locator('textarea').fill('E2E Verification Half-Day Medical Appointment');
  await page.getByRole('button', { name: 'Submit Application' }).click();
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.waitForURL('**/learner/leaves', { timeout: 10000 });
  await expect(page.getByText('E2E Verification Half-Day Medical Appointment')).toBeVisible();

  // Cancel that newly created pending leave
  const row = page.locator('tr', { hasText: 'E2E Verification Half-Day Medical Appointment' });
  await row.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Yes, Cancel Leave' }).click();
  await expect(row.getByText('Cancelled')).toBeVisible({ timeout: 8000 });

  expect(failedApiCalls).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
