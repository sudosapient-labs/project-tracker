import { expect, test } from '@playwright/test';
import { OWNER, OWNER_AFTER_RESET, signIn, signOut, toastWith, watchErrors, expectProjectListed } from './helpers.js';

test.describe.configure({ mode: 'serial' });

test('the first person signs up, verifies their email and sets up the workspace', async ({ page }) => {
  const errors = watchErrors(page);
  // As over plain http on another address (http://100.64.0.7:8787), where browsers don't offer
  // crypto.randomUUID: the app must still load and mint ids (it was a blank page).
  await page.addInitScript(() => delete Crypto.prototype.randomUUID);
  await page.goto('/');
  expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe('undefined');
  // No workspace yet: the app opens on sign up.
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await page.click('#signup-btn');
  await expect(page.locator('#s-name-err')).toBeVisible();

  await page.fill('#s-name', OWNER.name);
  await page.fill('#s-email', OWNER.email);
  await page.fill('#s-pw', OWNER.password);
  await page.click('#signup-btn');

  await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
  await page.click('#verified-btn');
  await toastWith(page, "haven't seen the verification yet");
  await page.click('#dev-link');

  // Onboarding: workspace name is required.
  await expect(page.getByRole('heading', { name: 'What are you working on?' })).toBeVisible();
  await page.click('#onb-next');
  await page.click('#onb-next');
  await expect(page.locator('#o-ws')).toBeVisible();
  await page.fill('#o-ws', 'Analytical Engines');
  await page.click('#onb-next');
  await page.click('#onb-next');
  await page.fill('#o-proj', '');
  await page.click('#onb-next');
  await expect(page.locator('#o-proj-err')).toContainText('Give the project a name');
  await page.fill('#o-proj', 'Difference Engine');
  await page.click('#onb-next');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  // The welcome shows before setup is saved as done; a reload sooner than that starts setup again.
  const setupSaved = page.waitForResponse(r => r.url().endsWith('/api/workspace/onboarded') && r.ok());
  await page.locator('[data-a="onbFinish"]').click();

  await toastWith(page, 'Welcome to Analytical Engines');
  await expect(page.locator('.proj-h')).toContainText('Difference Engine');
  // Starter tasks from the template were saved on the server.
  await expect(page.locator('[data-drag-card], [data-task-row]').first()).toBeVisible();
  await setupSaved;
  await page.reload();
  await expect(page.locator('.side')).toContainText('Analytical Engines');
  await expectProjectListed(page, 'Difference Engine');
  expect(await errors()).toEqual([]);
});

test('signing out ends the session; wrong passwords are refused; signing in restores the workspace', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, OWNER);
  await expectProjectListed(page, 'Difference Engine');
  await signOut(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.locator('.auth .sub')).toContainText('Sign in to Analytical Engines');

  await page.fill('#l-email', OWNER.email);
  await page.fill('#l-pw', 'not-the-password-1');
  await page.click('#login-btn');
  await expect(page.locator('.auth .alert.danger')).toContainText('Incorrect email or password');

  await page.fill('#l-pw', OWNER.password);
  await page.click('#login-btn');
  await toastWith(page, `Signed in as ${OWNER.email}`);
  await expectProjectListed(page, 'Difference Engine');
  expect(await errors()).toEqual([]);
});

test('a field picked as a sign-in screen opens keeps the focus, so typing goes where it was aimed', async ({ page }) => {
  await page.goto('/');
  await page.locator('.auth [data-a="auth"][data-v="forgot"]').click();
  await expect(page.locator('#l-pw')).toHaveCount(0);
  // Pick the password in the same moment the screen opens, before its first field takes focus.
  await page.evaluate(() => {
    document.querySelector('.auth [data-a="auth"][data-v="login"]').click();
    document.getElementById('l-pw').focus();
  });
  await page.keyboard.type('typed-straight-away', { delay: 15 });
  await page.waitForTimeout(100);
  await expect(page.locator('#l-pw')).toBeFocused();
  await expect(page.locator('#l-pw')).toHaveValue('typed-straight-away');
  await expect(page.locator('#l-email')).toHaveValue('');
});

test('a forgotten password is reset through the emailed link', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.fill('#f-email', OWNER.email);
  await page.click('#forgot-btn');
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.click('#dev-link');

  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  await page.fill('#r-pw', OWNER_AFTER_RESET.password);
  await page.fill('#r-pw2', 'mismatch-pass-77');
  await page.click('#reset-btn');
  await expect(page.locator('#r-pw2-err')).toBeVisible();
  await page.fill('#r-pw', OWNER_AFTER_RESET.password);
  await page.fill('#r-pw2', OWNER_AFTER_RESET.password);
  await page.click('#reset-btn');
  await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();

  await signIn(page, OWNER_AFTER_RESET);
  await expectProjectListed(page, 'Difference Engine');
  expect(await errors()).toEqual([]);
});
