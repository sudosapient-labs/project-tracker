import { expect, test } from '@playwright/test';
import { OWNER_LATER as OWNER, openProject, signIn, synced, toastWith, watchErrors, openMore, createMenu } from './helpers.js';

test.describe.configure({ mode: 'serial' });

// 03-team signs Charles up as a Member.
const CHARLES = { email: 'charles@example.com', password: 'difference-engine-3' };

let ada, charles, adaErrors, charlesErrors;
test.beforeAll(async ({ browser }) => {
  ada = await (await browser.newContext()).newPage();
  charles = await (await browser.newContext()).newPage();
  adaErrors = watchErrors(ada);
  charlesErrors = watchErrors(charles);
});
test.afterAll(async () => {
  await ada.context().close();
  await charles.context().close();
});

/* Choose an option from a design-system dropdown (ui/select.js) by its accessible name. */
async function pick(page, label, option) {
  await page.locator(`button.select-btn[aria-label="${label}"]`).first().click();
  await page.locator('[role="listbox"] [role="option"]', { hasText: option }).first().click();
}
/* What the server has listed for someone on Analytical Engine, read by the server's permission rules. */
const savedPerm = async (page, email) => {
  const { projects, members } = (await (await page.request.get('/api/bootstrap')).json()).data;
  const p = projects.find(x => x.name === 'Analytical Engine');
  const id = members.find(x => x.email === email)?.id;
  return p.members.includes(id) ? p.perms[id] : 'not listed';
};
const share = page => page.locator('.proj-h [data-a="share"]').last().click();
const closeModal = page => page.locator('.modal .modal-f [data-a="closeModal"]').click();

test('the share dialog makes a project private, and people outside it get the locked page', async () => {
  await signIn(ada, OWNER);
  await openProject(ada, 'Analytical Engine');
  await share(ada);
  await expect(ada.locator('.modal')).toContainText('Anyone in the workspace can view and edit.');
  // Listing someone restricts them to exactly the permission shown (L10).
  await expect(ada.locator('.modal')).toContainText('People listed here get exactly the permission shown');
  await pick(ada, 'General access', 'Only people invited');
  await expect(ada.locator('.modal')).toContainText('Only people listed above can open this project.');
  await synced(ada);
  await closeModal(ada);

  await signIn(charles, CHARLES);
  // Only Owners and Admins can make (and so rotate) the workspace invite link (L4).
  await openMore(charles, 'members');
  await charles.locator('[data-a="invite"]').first().click();
  await expect(charles.locator('.modal [data-a="submitInvite"]')).toBeVisible();
  await expect(charles.locator('.modal [data-a="copyInviteLink"]')).toHaveCount(0);
  await closeModal(charles);
  await charles.locator('.side [data-r="projects"]').click();
  const card = charles.locator('.pcard', { hasText: 'Analytical Engine' });
  await expect(card).toContainText('Restricted');
  await expect(card).not.toContainText('Mill, store and punched cards.');
  await expect(card.locator('[data-a="share"]')).toHaveCount(0);
  await card.click();
  await expect(charles.getByRole('heading', { name: "You don't have access" })).toBeVisible();
  await expect(charles.locator('.fullstate [data-a="share"]')).toHaveCount(0);
  await charles.locator('[data-a="requestAccess"]').click();
  await toastWith(charles, 'Access requested');
  expect(await adaErrors()).toEqual([]);
  expect(await charlesErrors()).toEqual([]);
});

/* What Charles is told in the next test. Their page keeps its list of errors, so the tests after it allow these. */
const REFUSED = ['create projects', 'invite people'].map(what => `Only Owners and Admins can ${what} in this workspace.`);
test('turning off what Members can do in Settings → Permissions stops them at once, and only admins can change it', async () => {
  const perms = async page => {
    await page.locator('.side [data-r="settings"]').first().click();
    await page.locator('.set-nav [data-sec="permissions"]').click();
  };
  const cell = (page, row) => page.locator('.perm-t tr', { hasText: row }).locator('td').nth(3).locator('span');
  await perms(charles);
  const theirs = charles.locator('input[data-k="membersCreateProjects"]');
  await expect(theirs).toBeChecked();
  await expect(theirs).toBeDisabled();
  await expect(cell(charles, 'Create projects')).toHaveAttribute('aria-label', 'Allowed');

  await perms(ada);
  for (const k of ['membersCreateProjects', 'membersInvite']) {
    await ada.locator(`input[data-k="${k}"]`).uncheck();
    await synced(ada);
  }
  await expect(theirs).not.toBeChecked({ timeout: 15000 });
  await expect(cell(charles, 'Create projects')).toHaveAttribute('aria-label', 'Not allowed');
  await expect(cell(charles, 'Invite people')).toHaveAttribute('aria-label', 'Not allowed');
  await createMenu(charles, 'newProject');
  await toastWith(charles, 'Only Owners and Admins can create projects in this workspace.');
  await createMenu(charles, 'invite');
  await toastWith(charles, 'Only Owners and Admins can invite people in this workspace.');
  await expect(charles.locator('.modal')).toHaveCount(0);
  expect(await charlesErrors()).toEqual(REFUSED);

  // It outlives a reload, and an Owner still can.
  await ada.reload();
  await expect(ada.locator('input[data-k="membersCreateProjects"]')).not.toBeChecked();
  await createMenu(ada, 'newProject');
  await expect(ada.locator('#p-name')).toBeVisible();
  await closeModal(ada);
  for (const k of ['membersCreateProjects', 'membersInvite']) {
    await ada.locator(`input[data-k="${k}"]`).check();
    await synced(ada);
  }
  await expect(theirs).toBeChecked({ timeout: 15000 });
  await charles.locator('.side [data-r="projects"]').click();
  await charles.locator('.pcard', { hasText: 'Analytical Engine' }).click();
});

test('a copy of a private project is private too', async () => {
  await ada.locator('.side [data-r="projects"]').click();
  await ada.locator('.pcard', { hasText: 'Analytical Engine' }).locator('[data-a="ctxBtn"]').click();
  await ada.locator('[data-a="dupProject"]').click();
  await toastWith(ada, 'Duplicated Analytical Engine');
  await synced(ada);

  await charles.locator('.side [data-r="projects"]').click();
  const copy = charles.locator('.pcard', { hasText: 'Analytical Engine copy' });
  await expect(copy).toContainText('Restricted', { timeout: 15000 });
  await expect(copy).not.toContainText('Mill, store and punched cards.');

  // Put things back for the journeys after this one: the copy goes, Charles is on the locked page.
  await ada.locator('.pcard', { hasText: 'Analytical Engine copy' }).locator('[data-a="ctxBtn"]').click();
  await ada.locator('[data-a="delProject"]').click();
  await ada.locator('#confirm-in').fill('Analytical Engine copy');
  await ada.locator('.modal [data-a="confirmOk"]').click();
  await toastWith(ada, 'Deleted Analytical Engine copy');
  await synced(ada);
  await expect(copy).toHaveCount(0, { timeout: 15000 });
  await charles.locator('.pcard', { hasText: 'Analytical Engine' }).click();
  await expect(charles.getByRole('heading', { name: "You don't have access" })).toBeVisible();
  await openProject(ada, 'Analytical Engine');
  expect(await adaErrors()).toEqual([]);
  expect(await charlesErrors(REFUSED)).toEqual([]);
});

test('someone who can only view gets the project without editing controls', async () => {
  await share(ada);
  await ada.locator('.modal [data-a="shareInvite"]').click();
  await expect(ada.locator('#share-in-err')).toContainText('Enter a name or email');
  // The level chosen first stays while a name is typed, and is the one the suggested person gets.
  await pick(ada, 'Permission', 'Can view');
  await ada.locator('#share-in').pressSequentially('Charles');
  await expect(ada.locator('#share-perm')).toHaveValue('Can view');
  await ada.locator('.modal [data-a="shareAdd"]', { hasText: 'Charles Babbage' }).click();
  await toastWith(ada, 'Shared with Charles Babbage: Can view');
  await expect(ada.locator('.modal select[aria-label="Permission for Charles Babbage"]')).toHaveValue('Can view');
  await synced(ada);
  expect(await savedPerm(ada, CHARLES.email)).toBe('Can view');
  await closeModal(ada);

  // Charles is still on the locked page; it opens up without a reload.
  await expect(charles.locator('.ro-note')).toContainText('You can view this project.', { timeout: 15000 });
  await charles.locator('.tab[data-tab="list"]').click();
  await expect(charles.locator('[data-task-row]').first()).toBeVisible();
  await expect(charles.locator('.pbody [data-a="newTask"]:visible, .pbody [data-a="startComposer"]:visible')).toHaveCount(0);
  await charles.locator('[data-task-row] [data-a="openTask"]').first().click();
  await expect(charles.locator('.drawer #d-title')).toHaveAttribute('readonly', '');
  await expect(charles.locator('.drawer .cbox')).toBeHidden();
  await charles.locator('.drawer [data-a="closeDrawer"]').click();
  // The server refuses an edit too.
  const { tasks, projects } = (await (await charles.request.get('/api/bootstrap')).json()).data;
  const t = tasks.find(x => x.project === projects.find(p => p.name === 'Analytical Engine').id);
  await charles.request.post('/api/sync', {
    headers: { 'x-requested-with': 'sudo-sapient' },
    data: { ops: [{ c: 'tasks', id: t.id, k: 'patch', v: { title: 'Changed by a viewer' } }] },
  });
  const after = (await (await ada.request.get('/api/bootstrap')).json()).data.tasks.find(x => x.id === t.id);
  expect(after.title).toBe(t.title);
  expect(await charlesErrors(REFUSED)).toEqual([]);
});

test('typing a whole email address gives the chosen level, with Enter and with Invite', async () => {
  await share(ada);
  await pick(ada, 'Permission for Charles Babbage', 'Remove access');
  await synced(ada);
  expect(await savedPerm(ada, CHARLES.email)).toBe('not listed');

  await pick(ada, 'Permission', 'Can comment');
  await ada.locator('#share-in').pressSequentially(CHARLES.email);
  await ada.locator('#share-in').press('Enter');
  await toastWith(ada, 'Shared with Charles Babbage');
  await synced(ada);
  expect(await savedPerm(ada, CHARLES.email)).toBe('Can comment');

  // Someone new to the workspace, invited as a Guest.
  await pick(ada, 'Permission', 'Can view');
  await ada.locator('#share-in').pressSequentially('viewer@example.com');
  await ada.locator('.modal [data-a="shareInvite"]').click();
  await toastWith(ada, 'Invitation sent to viewer@example.com');
  await synced(ada);
  expect(await savedPerm(ada, 'viewer@example.com')).toBe('Can view');
  await closeModal(ada);
  expect(await adaErrors()).toEqual([]);
});

test('an owner can recover access to a private project they are not in', async () => {
  await createMenu(charles, 'newProject');
  await charles.fill('#p-name', 'Babbage Notes');
  await charles.locator('[data-a="submitProject"]').click();
  await toastWith(charles, 'Created Babbage Notes');
  await share(charles);
  await pick(charles, 'General access', 'Only people invited');
  await synced(charles);
  await closeModal(charles);

  await ada.locator('.side [data-r="projects"]').click();
  const card = ada.locator('.pcard', { hasText: 'Babbage Notes' });
  await expect(card).toContainText('Restricted', { timeout: 15000 });
  await card.locator('[data-a="share"]', { hasText: 'Manage access' }).click();
  await ada.fill('#share-in', 'ada@example.com');
  await ada.locator('.modal [data-a="shareAdd"]', { hasText: 'ada@example.com' }).click();
  await synced(ada);
  await closeModal(ada);
  await ada.locator('.pcard', { hasText: 'Babbage Notes' }).click();
  await expect(ada.locator('.proj-h')).toContainText('Babbage Notes', { timeout: 15000 });
  await expect(ada.locator('.ro-note')).toHaveCount(0);
  expect(await adaErrors()).toEqual([]);
  expect(await charlesErrors(REFUSED)).toEqual([]);
});

test('account settings: download your data, change your email, delete your account', async () => {
  await charles.locator('.side [data-r="settings"]').first().click();
  await charles.locator('.set-nav [data-sec="account"]').click();
  await expect(charles.locator('#export-btn')).toHaveAttribute('href', '/api/me/export');
  const exp = await charles.request.get('/api/me/export');
  expect(exp.headers()['content-disposition']).toMatch(/^attachment/);
  expect((await exp.json()).profile.email).toBe(CHARLES.email);

  await charles.fill('#em-new', 'babbage@example.com');
  await charles.fill('#em-pw', 'wrong-password-0');
  await charles.click('#em-save');
  await expect(charles.locator('.set-body .err')).toContainText('password is incorrect');
  await charles.fill('#em-pw', CHARLES.password);
  await charles.click('#em-save');
  await expect(charles.locator('.set-body .alert')).toContainText('babbage@example.com');
  await charles.click('#dev-link');
  await toastWith(charles, 'You now sign in with babbage@example.com');

  await charles.locator('.side [data-r="settings"]').first().click();
  await charles.locator('.set-nav [data-sec="account"]').click();
  await charles.fill('#del-pw', CHARLES.password);
  await charles.click('#del-btn');
  await charles.locator('[data-a="confirmOk"]').click();
  await toastWith(charles, 'Your account was deleted.');
  await expect(charles.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await signIn(charles, { email: 'babbage@example.com', password: CHARLES.password });
  await expect(charles.locator('.auth .alert.danger')).toContainText('Incorrect email or password');
  expect(await charlesErrors(['password is incorrect', ...REFUSED])).toEqual([]);
});
