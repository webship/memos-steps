'use strict';

// Settings step definitions: the settings page and its menu of sections, the account's own settings (its nickname, its
// password form's refusals, the default visibility of its notes), the administrator's member list and its new-member
// form's refusals (a suite never makes an account), and the instance's switches in the System section (sign-up,
// public access, ...). Every setting a step changes is put back at the end of the scenario, through the app's API.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./notes-helpers');

// The switches of the System section a step may turn, and where the instance keeps each one.
const SWITCHES = {
  'allow public access': { key: 'ACCESS' },
  'disallow user registration': { key: 'GENERAL', field: 'disallowUserRegistration' },
  'disallow changing username': { key: 'GENERAL', field: 'disallowChangeUsername' },
  'disallow changing nickname': { key: 'GENERAL', field: 'disallowChangeNickname' },
};

/** Note an instance setting group as it is now, so the scenario puts it back at its end (once per group). */
async function keepInstanceSetting(world, key) {
  world.amKeptSettings = world.amKeptSettings || {};
  if (world.amKeptSettings[key]) return;
  const manager = h.settings(world).manager;
  const r = await h.api(world, manager, 'GET', `/api/instance/settings/${key}`);
  if (r.status !== 200) throw h.failure(world.page, `The "${manager}" account could not read the instance's ${key} settings (${r.status}).`, { hint: 'worldParameters.manager must be an administrator of the users registry.' });
  world.amKeptSettings[key] = r.body;
  world.amRestore.push(() => h.api(world, manager, 'PATCH', `/api/instance/settings/${key}`, r.body));
}

/** Note an account's own setting group as it is now, so the scenario puts it back at its end. */
async function keepUserSetting(world, handle, key) {
  const user = h.resolveUser(world, handle);
  const name = `users/${user.username}/settings/${key}`;
  const r = await h.api(world, handle, 'GET', `/api/${name}`);
  if (r.status === 200) world.amRestore.push(() => h.api(world, handle, 'PATCH', `/api/${name}?updateMask=memo_visibility`, r.body));
}

/** The switch of the System section by its label; a failure lists the labels the section shows. */
async function systemSwitch(world, label) {
  const page = world.page;
  const box = page.locator('main').getByRole('checkbox', { name: h.exactly(label) });
  if (!(await h.until(() => box.isVisible(), h.wait(world, 'page')))) {
    const offered = await page.locator('main [role="checkbox"]').evaluateAll((l) => l.map((b) => { const id = b.getAttribute('aria-labelledby'); const e = id && document.getElementById(id); return e ? e.textContent.trim() : ''; })).catch(() => []);
    throw h.failure(page, `The System section has no switch "${label}".`, { found: h.quoted(offered), hint: 'Only an administrator sees the System section; use the label the page shows.' });
  }
  return box;
}

/**
 * Open the settings at a section of its menu: "My Account", "Preferences", "Access Tokens", "Tags", and for an
 * administrator "Member", "System", "Storage", "SSO" and the others.
 *
 * Example #1: When I go to the settings section "My Account"
 * Example #2: When I go to the settings section "Preferences"
 * Example #3: And we go to the settings section "Member"
 * Example #4: When go to the settings section "System"
 * Example #5: Given I go to the settings section "Tags"
 *
 * Fails with: The settings menu has no section "Member".
 * Hint: The sections an administrator sees (Member, System, ...) are not in the menu of another account.
 */
When(/^(I |we )*go to the settings section "([^"]*)"$/, async function (pronounCase, section) {
  await h.openSettings(this, section);
});

/**
 * Assert that the settings menu offers a section, or does not (an account that is not an administrator has no
 * "Member" or "System").
 *
 * Example #1: Then the settings should offer the section "Member"
 * Example #2: Then the settings should not offer the section "System"
 * Example #3: And the settings should offer the section "Preferences"
 * Example #4: But the settings should not offer the section "Member"
 * Example #5: Then the settings should offer the section "My Account"
 *
 * Fails with: The settings offer the section "System", which they should not.
 * Hint: Only an administrator sees Member, System, Storage, SSO and the other instance sections.
 */
Then(/^the settings should( not)? offer the section "([^"]*)"$/, async function (not, section) {
  const page = this.page;
  if (!new URL(page.url()).pathname.startsWith('/setting')) await h.go(page, h.url(this, '/setting'), this);
  await page.locator('aside a[href^="/setting#"]').first().waitFor({ state: 'visible', timeout: h.wait(this, 'page') });
  const offered = await page.locator('aside a[href^="/setting#"]').allInnerTexts();
  if (offered.some((t) => h.same(t, section)) === Boolean(not)) {
    throw h.failure(page, not ? `The settings offer the section "${section}", which they should not.` : `The settings do not offer the section "${section}".`, { found: h.quoted(offered), hint: 'Only an administrator sees Member, System, Storage, SSO and the other instance sections.' });
  }
});

/**
 * Change the session account's nickname (My Account, "Edit", the Nickname field, "Save"); it is put back at the end
 * of the scenario.
 *
 * Example #1: When I change my nickname to "Webship test nickname"
 * Example #2: When we change my nickname to "Webship test team"
 * Example #3: And I change my nickname to "Webship test reader"
 * Example #4: When change my nickname to "Webship test x"
 * Example #5: And I change my nickname to "Webship test writer"
 *
 * Fails with: The app did not save the nickname (it answered 403).
 * Hint: The administrator may forbid nickname changes ("Disallow changing nickname" in System).
 */
When(/^(I |we )*change my nickname to "([^"]*)"$/, async function (pronounCase, nickname) {
  const page = this.page;
  const handle = this.amSignedIn;
  if (!handle) throw h.friendly({ message: 'No account of the users registry is signed in.', hint: 'Sign in first ("Given I am a logged in user with the "user" user").' });
  const user = h.resolveUser(this, handle);
  const before = await h.api(this, handle, 'GET', `/api/users/${user.username}`);
  if (before.status === 200) {
    const was = before.body.displayName || '';
    this.amRestore.push(() => h.api(this, handle, 'PATCH', `/api/users/${user.username}?updateMask=display_name`, { name: `users/${user.username}`, displayName: was }));
  }
  await h.openSettings(this, 'My Account');
  await page.locator('main').getByRole('button', { name: h.exactly('Edit') }).first().click();
  const dialog = page.getByRole('dialog').last();
  const field = dialog.locator('#displayName');
  await field.waitFor({ state: 'visible', timeout: h.wait(this) });
  await field.fill(nickname);
  const r = await h.actAndAwait(page, () => dialog.getByRole('button', { name: h.exactly('Save') }).click(), 'UpdateUser', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not save the nickname${r ? ` (it answered ${r.status()})` : ''}.`, { found: h.quoted(await h.notes(page)), hint: 'The administrator may forbid nickname changes ("Disallow changing nickname" in System).' });
});

/**
 * Assert the nickname the session account shows (My Account's account information).
 *
 * Example #1: Then my nickname should be "Webship test nickname"
 * Example #2: Then my nickname should be "User"
 * Example #3: And my nickname should be "Webship test team"
 * Example #4: But my nickname should be "Administrator"
 * Example #5: Then my nickname should be "User Two"
 *
 * Fails with: The account shows the nickname "User", not "Webship test nickname".
 * Hint: Change it in My Account ("When I change my nickname to ...").
 */
Then(/^my nickname should be "([^"]*)"$/, async function (nickname) {
  const page = this.page;
  await h.openSettings(this, 'My Account');
  const ok = await h.until(async () => h.holds(await page.locator('main').innerText(), nickname), h.wait(this));
  if (!ok) {
    const info = h.fold(await page.locator('main').innerText()).split('Edit')[0].replace(/^My Account Account Information/i, '').trim();
    throw h.failure(page, `The account shows the nickname "${info}", not "${nickname}".`, { hint: 'Change it in My Account ("When I change my nickname to ...").' });
  }
});

/**
 * Fill in the password form of My Account ("Change password") with two passwords that differ, and send it: its
 * refusal only. A suite never changes an account's password, so the step refuses two passwords that are the same.
 *
 * Example #1: When I try to change my password to "new-password-1" and "new-password-2"
 * Example #2: When we try to change my password to "one-password" and "another-one"
 * Example #3: And I try to change my password to "abcdefgh1" and "abcdefgh2"
 * Example #4: When try to change my password to "first-try" and "second-try"
 * Example #5: And I try to change my password to "x1" and "x2"
 *
 * Fails with: The two passwords are the same: a suite never changes an account's password.
 * Hint: Give two passwords that differ; the form refuses them.
 */
When(/^(I |we )*try to change my password to "([^"]*)" and "([^"]*)"$/, async function (pronounCase, first, second) {
  const page = this.page;
  for (const p of [first, second]) if (p && !this.amSecrets.includes(p)) this.amSecrets.push(p);
  if (first === second) throw h.friendly({ message: 'The two passwords are the same: a suite never changes an account\'s password.', hint: 'Give two passwords that differ; the form refuses them.' });
  await h.openSettings(this, 'My Account');
  await page.locator('main').getByRole('button', { name: h.exactly('Change password') }).click();
  const dialog = page.getByRole('dialog').last();
  await dialog.locator('#newPassword').waitFor({ state: 'visible', timeout: h.wait(this) });
  await dialog.locator('#newPassword').fill(first);
  await dialog.locator('#newPasswordAgain').fill(second);
  this.amNotesAt = await h.mark(page);
  const r = await h.actAndAwait(page, () => dialog.getByRole('button', { name: h.exactly('Save') }).click(), 'UpdateUser', h.wait(this, 'lookup'), this);
  if (r && r.ok()) throw h.failure(page, 'The app changed the password although the two differ.', { hint: 'This is a fault of the app: report it.' });
});

/**
 * Assert that the password form refused, with a message (part of it, letter case ignored).
 *
 * Example #1: Then the password change should be refused with "Passwords do not match"
 * Example #2: Then the password change should be refused with "do not match"
 * Example #3: And the password change should be refused with "match"
 * Example #4: But the password change should be refused with "Passwords do not match"
 * Example #5: Then the password change should be refused with "not match"
 *
 * Fails with: The password form was not refused with "too short": the page said "Passwords do not match".
 * Hint: Use the message the page shows when the form refuses.
 */
Then(/^the password change should be refused with "([^"]*)"$/, async function (message) {
  const page = this.page;
  const said = await h.until(async () => {
    const n = (await h.notes(page, this.amNotesAt)).join(' ');
    const d = (await page.getByRole('dialog').allInnerTexts()).pop() || '';
    return h.holds(n, message) || h.holds(d, message) ? n || d : '';
  }, h.wait(this));
  if (!said) {
    throw h.failure(page, `The password form was not refused with "${message}": the page said "${(await h.notes(page, this.amNotesAt)).join(' ') || 'nothing'}".`, { hint: 'Use the message the page shows when the form refuses.' });
  }
  await page.keyboard.press('Escape');
});

/**
 * Pick the visibility the account's new notes start with (Preferences, "Default memo visibility": "Private",
 * "Protected" or "Public", or the composer's words "Only me", "Signed-in users", "Everyone"); it is put back at the end
 * of the scenario.
 *
 * Example #1: When I set the default visibility of my notes to "Everyone"
 * Example #2: When we set the default visibility of my notes to "Signed-in users"
 * Example #3: And I set the default visibility of my notes to "Only me"
 * Example #4: When set the default visibility of my notes to "Public"
 * Example #5: And I set the default visibility of my notes to "Private"
 *
 * Fails with: The default visibility menu offers no "Friends".
 * Hint: Use "Only me", "Signed-in users" or "Everyone" (the menu says Private, Protected, Public).
 */
When(/^(I |we )*set the default visibility of my notes to "([^"]*)"$/, async function (pronounCase, name) {
  const page = this.page;
  const byBadge = Object.values(h.VISIBILITY).find((v) => h.same(v.badge, name));
  const v = byBadge || h.VISIBILITY[h.fold(name).toLowerCase()];
  if (!v) throw h.friendly({ message: `The default visibility menu offers no "${name}".`, hint: 'Use "Only me", "Signed-in users" or "Everyone" (the menu says Private, Protected, Public).' });
  if (this.amSignedIn) await keepUserSetting(this, this.amSignedIn, 'GENERAL');
  await h.openSettings(this, 'Preferences');
  const row = page.locator('main div').filter({ has: page.getByText(h.exactly('Default memo visibility')) }).filter({ has: page.getByRole('combobox') }).last();
  const menu = row.getByRole('combobox').last();
  await menu.waitFor({ state: 'visible', timeout: h.wait(this) });
  await menu.click();
  const option = page.getByRole('option', { name: h.exactly(v.badge) });
  await option.waitFor({ state: 'visible', timeout: h.wait(this) });
  const r = await h.actAndAwait(page, () => option.click(), 'UpdateUserSetting', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, 'The app did not save the default visibility.', { hint: 'Read the message on the page.' });
});

/**
 * Assert that the member list (Member section) shows an account of the users registry, with its role ("Admin" or
 * "User") and, when the step names one, its state ("Active" or "Archived").
 *
 * Example #1: Then the member "user" should be listed as "User"
 * Example #2: Then the member "administrator" should be listed as "Admin"
 * Example #3: And the member "user2" should be listed as "User" and "Active"
 * Example #4: But the member "user" should be listed as "User" and "Active"
 * Example #5: Then the member "administrator" should be listed as "Admin" and "Active"
 *
 * Fails with: The member list shows "@user" as "User, Active", not "Admin".
 * Hint: The build makes "administrator" an Admin and the other accounts Users.
 */
Then(/^the member "([^"]*)" should be listed as "([^"]*)"(?: and "([^"]*)")?$/, async function (handle, role, state) {
  const page = this.page;
  const user = h.resolveUser(this, handle);
  if (!/#member/.test(page.url())) await h.openSettings(this, 'Member');
  // A row of the list: its lines are the nickname (and "Yourself"), "@<username>", the role and the state.
  const rowIndex = () => page.locator('main li').evaluateAll((list, name) => list.findIndex((li) => (li.innerText || '').split('\n').some((l) => l.trim() === `@${name}`)), user.username);
  const found = await h.until(async () => { const i = await rowIndex(); return i >= 0 ? String(i) : ''; }, h.wait(this, 'page'));
  if (!found) {
    const all = await page.locator('main li').allInnerTexts();
    throw h.failure(page, `The member list does not show "@${user.username}".`, { found: h.quoted(all.map((t) => h.fold(t))), hint: 'The build of the app makes the accounts of the users registry.' });
  }
  const row = page.locator('main li').nth(Number(found));
  const badges = await row.locator('.mu-badge-label, [class*="badge"] span').allInnerTexts().catch(() => []);
  const text = h.fold(await row.innerText());
  const has = (word) => badges.some((b) => h.same(b, word)) || new RegExp(`\\b${h.escaped(word)}\\b`, 'i').test(text);
  if (!has(role) || (state && !has(state))) {
    throw h.failure(page, `The member list shows "@${user.username}" as "${badges.length ? badges.join(', ') : text}", not "${role}${state ? `, ${state}` : ''}".`, { hint: 'The build makes "administrator" an Admin and the other accounts Users.' });
  }
});

/**
 * Fill in the new-member form of the Member section ("Create": username, password) and confirm, for its refusals
 * only (a taken username): a suite never makes an account, so a member that is made fails the step.
 *
 * Example #1: When I try to add the member "user" with the password "dD.123123ddd"
 * Example #2: When we try to add the member "administrator" with the password "whatever123"
 * Example #3: And I try to add the member "user2" with the password "another-one"
 * Example #4: When try to add the member "user" with the password "x"
 * Example #5: And I try to add the member "administrator" with the password "dD.123123ddd"
 *
 * Fails with: The form made the member "someone-new": a suite never makes accounts.
 * Hint: Use a username that is taken; remove the account the build did not make.
 */
When(/^(I |we )*try to add the member "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, username, password) {
  const page = this.page;
  if (password && !this.amSecrets.includes(password)) this.amSecrets.push(password);
  if (!/#member/.test(page.url())) await h.openSettings(this, 'Member');
  await page.locator('main').getByRole('button', { name: h.exactly('Create') }).click();
  const dialog = page.getByRole('dialog').last();
  await dialog.locator('#username').waitFor({ state: 'visible', timeout: h.wait(this) });
  await dialog.locator('#username').fill(username);
  await dialog.locator('#password').fill(password);
  this.amNotesAt = await h.mark(page);
  const r = await h.actAndAwait(page, () => dialog.getByRole('button', { name: h.exactly('Confirm') }).click(), 'CreateUser', h.wait(this, 'element'), this);
  if (r && r.ok()) throw h.failure(page, `The form made the member "${username}": a suite never makes accounts.`, { hint: 'Use a username that is taken; remove the account the build did not make.' });
});

/**
 * Assert that the new-member form was refused, with a message (part of it, letter case ignored).
 *
 * Example #1: Then the new member should be refused with "username is already in use"
 * Example #2: Then the new member should be refused with "already in use"
 * Example #3: And the new member should be refused with "username is already in use"
 * Example #4: But the new member should be refused with "invalid"
 * Example #5: Then the new member should be refused with "already"
 *
 * Fails with: The new member was not refused with "too short": the page said "Create user: username is already in use".
 * Hint: Use the message the page shows when the form refuses.
 */
Then(/^the new member should be refused with "([^"]*)"$/, async function (message) {
  const page = this.page;
  const said = await h.until(async () => (await h.notes(page, this.amNotesAt)).join(' '), h.wait(this));
  if (!said || !h.holds(said, message)) throw h.failure(page, `The new member was not refused with "${message}": the page said "${said || 'nothing'}".`, { hint: 'Use the message the page shows when the form refuses.' });
  await page.keyboard.press('Escape');
});

/**
 * Turn a switch of the System section on or off ("Allow public access", "Disallow user registration", "Disallow
 * changing username", "Disallow changing nickname") and save; the instance's setting is put back at the end of the
 * scenario.
 *
 * Example #1: When I turn on "Allow public access" in the system settings
 * Example #2: When I turn off "Allow public access" in the system settings
 * Example #3: And we turn on "Disallow user registration" in the system settings
 * Example #4: When turn on "Disallow changing nickname" in the system settings
 * Example #5: And I turn off "Disallow user registration" in the system settings
 *
 * Fails with: The System section has no switch "Allow everything".
 * Hint: Only an administrator sees the System section; use the label the page shows.
 */
When(/^(I |we )*turn (on|off) "([^"]*)" in the system settings$/, async function (pronounCase, state, label) {
  const page = this.page;
  const known = SWITCHES[h.fold(label).toLowerCase()];
  if (known) await keepInstanceSetting(this, known.key);
  if (!/#system/.test(page.url())) await h.openSettings(this, 'System');
  const box = await systemSwitch(this, label);
  const on = (await box.getAttribute('aria-checked')) === 'true';
  if (on === (state === 'on')) return;
  await box.click();
  await h.until(async () => ((await box.getAttribute('aria-checked')) === 'true') === (state === 'on'), h.wait(this));
  const save = page.locator('main').getByRole('button', { name: h.exactly('Save') }).last();
  const r = await h.actAndAwait(page, () => save.click(), 'UpdateInstanceSetting', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not save "${label}"${r ? ` (it answered ${r.status()})` : ''}.`, { hint: 'Read the message on the page.' });
});

/**
 * Assert whether a switch of the System section is on or off.
 *
 * Example #1: Then "Allow public access" should be off in the system settings
 * Example #2: Then "Allow public access" should be on in the system settings
 * Example #3: And "Disallow user registration" should be off in the system settings
 * Example #4: But "Disallow changing nickname" should be off in the system settings
 * Example #5: Then "Disallow user registration" should be on in the system settings
 *
 * Fails with: "Allow public access" is off in the system settings, not on.
 * Hint: Turn it on ("When I turn on ... in the system settings").
 */
Then(/^"([^"]*)" should be (on|off) in the system settings$/, async function (label, state) {
  const page = this.page;
  if (!/#system/.test(page.url())) await h.openSettings(this, 'System');
  const box = await systemSwitch(this, label);
  const ok = await h.until(async () => ((await box.getAttribute('aria-checked')) === 'true') === (state === 'on'), h.wait(this));
  if (!ok) throw h.failure(page, `"${label}" is ${state === 'on' ? 'off' : 'on'} in the system settings, not ${state}.`, { hint: `Turn it ${state} ("When I turn ${state} ... in the system settings").` });
});
