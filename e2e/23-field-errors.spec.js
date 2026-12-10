import { expect, test } from '@playwright/test';
import { ownerNow, signIn, watchErrors } from './helpers.js';

/* A settings form that fails marks the field (aria-invalid), points it at the message under it
   (aria-describedby, only while the message is there), and moves focus to the first such field.
   Runs after the other journeys, or after 01-auth and 02-work alone. */
test.describe.configure({ mode: 'serial' });

const openSettings = async (page, sec) => {
  await page.locator('.side [data-r="settings"]').first().click();
  await page.locator(`.set-nav [data-sec="${sec}"]`).click();
};

/** The text of the element the field's aria-describedby names, or null when it names none. */
const describedText = field =>
  field.evaluate(el => {
    const id = el.getAttribute('aria-describedby');
    return id ? (document.getElementById(id)?.textContent ?? `missing #${id}`) : null;
  });

test('a wrong current password marks the field, describes it and focuses it', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openSettings(page, 'password');
  const cur = page.locator('#pw-cur');
  await expect(cur).not.toHaveAttribute('aria-invalid');
  await expect(cur).not.toHaveAttribute('aria-describedby');
  await cur.fill('wrong-password-0');
  await page.fill('#pw-new', 'jacquard-loom-42');
  await page.fill('#pw-conf', 'jacquard-loom-42');
  await page.click('#pw-save');
  await expect(cur).toHaveAttribute('aria-invalid', 'true');
  expect(await describedText(cur)).toContain('current password is incorrect');
  await expect(page.locator(`#${await cur.getAttribute('aria-describedby')}`)).toHaveAttribute('role', 'alert');
  await expect(cur).toBeFocused();
  // The other fields have no error and point at nothing.
  await expect(page.locator('#pw-new')).not.toHaveAttribute('aria-describedby');
  expect(await errors()).toEqual([]);
});

test('an empty API key form marks both fields and focuses the first; fixing one clears it', async ({ page, request }) => {
  const errors = watchErrors(page);
  await signIn(page, await ownerNow(request));
  await openSettings(page, 'api');
  const name = page.locator('#api-name');
  const pw = page.locator('#api-pw');
  await page.click('#api-create');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(pw).toHaveAttribute('aria-invalid', 'true');
  expect(await describedText(name)).toContain('Name the key');
  expect(await describedText(pw)).toContain('Enter your current password');
  await expect(name).toBeFocused();
  // Typing a name clears its error, and the field no longer names an id that isn't on the page.
  await name.fill('Laptop CLI');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await expect(name).not.toHaveAttribute('aria-describedby');
  await expect(page.locator('#api-name-err')).toHaveCount(0);
  expect(await errors()).toEqual([]);
});
