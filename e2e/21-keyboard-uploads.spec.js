import { expect, test } from '@playwright/test';
import { openProject, ownerNow, signIn, toastWith, watchErrors } from './helpers.js';

/* Upload controls (a label around a visually hidden file input) are reached with Tab, show a focus
   ring, and open the file picker on Enter. Runs after the other journeys, or after 01-auth and
   02-work alone. */
test.describe.configure({ mode: 'serial' });

/** The outline drawn on the label around the focused file input. */
const ringOf = input => input.evaluate(el => getComputedStyle(/** @type {HTMLElement} */ (el.closest('label'))).outlineStyle);

/** Press Enter on the focused file input and pick `name` in the chooser it opens. */
async function chooseWithEnter(page, name) {
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  const fc = await chooser;
  expect(fc.isMultiple()).toBe(true);
  await fc.setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(`notes for ${name}`) });
}

test('Tab reaches the files view upload button, shows its focus, and Enter uploads', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine', 'files');
  const upload = page.locator('label.btn', { hasText: 'Upload' }).locator('input[type=file]');
  await expect(upload).toHaveCount(1);
  // The control just before Upload in the toolbar is the last view toggle.
  await page.locator('[data-k="fileView"]').last().focus();
  await page.keyboard.press('Tab');
  await expect(upload).toBeFocused();
  expect(await ringOf(upload)).toBe('solid');
  // The input is hidden only visually: it is in the layout, inside its label.
  await expect(upload).toBeAttached();
  expect(await upload.evaluate(el => el.hidden)).toBe(false);

  await chooseWithEnter(page, 'keyboard-notes.txt');
  await toastWith(page, 'Uploaded keyboard-notes.txt');
  await expect(page.locator('.fcard', { hasText: 'keyboard-notes.txt' })).toBeVisible();

  // The drop zone below is the next stop and opens the picker too.
  await page.locator('[data-k="fileView"]').last().focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const zone = page.locator('label.dropzone input[type=file]');
  await expect(zone).toBeFocused();
  expect(await ringOf(zone)).toBe('solid');
  expect(await errors()).toEqual([]);
});

test('Tab reaches the task drawer upload button, shows its focus, and Enter attaches a file', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openProject(page, 'Analytical Engine');
  await page.locator('[data-task-row]').first().locator('[data-a="openTask"]').first().click();
  const drawer = page.locator('.drawer');
  await expect(drawer).toBeVisible();
  const upload = drawer.locator('.dsec-h label', { hasText: 'Upload' }).locator('input[type=file]');
  // The Attachments section follows the "Add subtask" field.
  await drawer.locator('#d-sub').focus();
  await page.keyboard.press('Tab');
  await expect(upload).toBeFocused();
  expect(await ringOf(upload)).toBe('solid');

  await chooseWithEnter(page, 'drawer-notes.txt');
  await expect(drawer.locator('.attc', { hasText: 'drawer-notes.txt' })).toBeVisible();

  // The comment box's paperclip is named for screen readers and reachable from the Mention button.
  const clip = drawer.getByRole('button', { name: 'Attach file' }).or(drawer.getByLabel('Attach file'));
  const mention = drawer.locator('[data-a="insertAt"]');
  if (await mention.count()) {
    await mention.focus();
    await page.keyboard.press('Tab');
    await expect(clip).toBeFocused();
    expect(await ringOf(clip)).toBe('solid');
  }
  await drawer.locator('[data-a="closeDrawer"]').click();
  expect(await errors()).toEqual([]);
});
