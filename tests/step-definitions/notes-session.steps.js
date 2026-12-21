'use strict';

// Session step definitions: signing in with the users registry, the sign-in form and its refusals, signing out, who
// the session is, the sign-up form (its refusals only: a suite never makes an account) and whether sign-up is open,
// and the first-administrator page of a new instance.
//
// The other step files: notes-write.steps.js (the composer, markdown, tags, visibility, saving), notes-manage.steps.js
// (the timeline, edit, pin, archive, restore, delete, tasks), notes-find.steps.js (search, tags, filters, another
// account's notes, a visitor's view), notes-social.steps.js (a note's page, comments, reactions, attachments) and
// notes-settings.steps.js (the account's settings, the members and the instance's settings).

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./notes-helpers');

/**
 * Sign in with an account of the users registry in cucumber.js (`worldParameters.users`), by its handle, through the
 * sign-in form, and make sure the session is that account's. It does nothing when the page's session is already it.
 *
 * Example #1: Given I am a logged in user with the "user" user
 * Example #2: Given we are a logged in user with the "administrator" user
 * Example #3: And I am a logged in user with the "user2" user
 * Example #4: When I am a logged in user with the "administrator" user
 * Example #5: Given I am a logged in user with the "editor" user
 *
 * Fails with: The "user" user could not sign in: Incorrect username or password.
 * Hint: Check its username and password in worldParameters.users; the build of the app makes the account "user".
 */
Given(/^(I am|we are) a logged in user with the "([^"]*)" user$/, async function (pronounCase, handle) {
  await h.signInAs(this, handle);
});

/**
 * Sign in through the sign-in form with the username and the password of an account of the users registry, and
 * assert nothing: the step to use when the scenario is about signing in itself.
 *
 * Example #1: When I log in with the "user" user
 * Example #2: When I log in with the "administrator" user
 * Example #3: When we log in with the "user2" user
 * Example #4: And I log in with the "user" user
 * Example #5: When log in with the "administrator" user
 *
 */
When(/^(I |we )*log in with the "([^"]*)" user$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  await h.submitSignIn(this, user.username, user.password);
  if (!this.amUsed.includes(handle)) this.amUsed.push(handle);
  this.amSignedIn = (await h.currentUser(this)) === user.username ? handle : '';
});

/**
 * Fill in the sign-in form with a username and a password as typed in the step, and send it. It asserts nothing.
 *
 * Example #1: When I log in as "nobody" with the password "not-the-right-one"
 * Example #2: When I log in as "user" with the password "wrong-password"
 * Example #3: When we log in as "administrator" with the password "whatever123"
 * Example #4: And I log in as "someone" with the password "nope12345"
 * Example #5: When log in as "nobody" with the password "not-it-either"
 *
 */
When(/^(I |we )*log in as "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, username, password) {
  if (password && !this.amSecrets.includes(password)) this.amSecrets.push(password);
  await h.submitSignIn(this, username, password);
});

/**
 * Make sure the browser has no session with the app: its stored token and its cookies are dropped, and the sign-in
 * page is opened.
 *
 * Example #1: Given I am not logged in
 * Example #2: Given we are not logged in
 * Example #3: And I am not logged in
 * Example #4: When I am not logged in
 * Example #5: Given I am not logged in
 *
 */
Given(/^(I am|we are) not logged in$/, async function (pronounCase) {
  await h.go(this.page, h.url(this, '/auth'), this);
  await h.dropSession(this);
  await h.go(this.page, h.url(this, '/auth'), this);
});

/**
 * Assert that the page's session is the account of the users registry with that handle (the app's own "who am I").
 *
 * Example #1: Then I should be logged in as "user"
 * Example #2: Then we should be logged in as "administrator"
 * Example #3: And I should be logged in as "user2"
 * Example #4: Then should be logged in as "user"
 * Example #5: Then I should be logged in as "administrator"
 *
 * Fails with: The session is not the "user" user's: it is "administrator".
 * Hint: Sign in with that account first ("When I log in with the "user" user"); the sign-in may have been refused.
 */
Then(/^(I |we )*should be logged in as "([^"]*)"$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  const me = await h.until(async () => { const u = await h.currentUser(this); return u === user.username ? u : ''; }, h.wait(this));
  if (!me) {
    const now = await h.currentUser(this);
    const said = (await h.notes(this.page, this.amNotesAt)).join(' ');
    throw h.failure(this.page, `The session is not the "${handle}" user's: ${now ? `it is "${now}"` : 'there is no session'}.`, { found: said || undefined, hint: `Sign in with that account first ("When I log in with the "${handle}" user"); the sign-in may have been refused.` });
  }
});

/**
 * Assert that the browser has no session with the app: the app's "who am I" knows no account, and the page asks to
 * sign in.
 *
 * Example #1: Then I should not be logged in
 * Example #2: Then we should not be logged in
 * Example #3: And I should not be logged in
 * Example #4: Then should not be logged in
 * Example #5: But I should not be logged in
 *
 * Fails with: The browser is still signed in, as "user".
 * Hint: Sign out first ("When I log out"); a refused sign-in leaves the session as it was.
 */
Then(/^(I |we )*should not be logged in$/, async function (pronounCase) {
  const gone = await h.until(async () => !(await h.currentUser(this)), h.wait(this));
  if (!gone) {
    throw h.failure(this.page, `The browser is still signed in, as "${await h.currentUser(this)}".`, { hint: 'Sign out first ("When I log out"); a refused sign-in leaves the session as it was.' });
  }
});

/**
 * Sign out through the account menu at the foot of the sidebar ("Sign out"), and wait for the sign-in page.
 *
 * Example #1: When I log out
 * Example #2: When we log out
 * Example #3: And I log out
 * Example #4: When log out
 * Example #5: Then I log out
 *
 * Fails with: The page has no account menu to sign out from.
 * Hint: Sign in first; the account menu is the button at the foot of the sidebar that names the account.
 */
When(/^(I |we )*log out$/, async function (pronounCase) {
  const page = this.page;
  if (!page.url().startsWith(h.base(this)) || new URL(page.url()).pathname.startsWith('/auth')) await h.go(page, h.url(this, '/'), this);
  const menu = page.locator('aside button[aria-label^="Account:"]').first();
  if (!(await h.until(() => menu.isVisible(), h.wait(this)))) {
    throw h.failure(page, 'The page has no account menu to sign out from.', { hint: 'Sign in first; the account menu is the button at the foot of the sidebar that names the account.' });
  }
  await menu.click();
  const out = page.getByText(h.exactly('Sign out')).last();
  await out.waitFor({ state: 'visible', timeout: h.wait(this) });
  await h.actAndAwait(page, () => out.click(), 'SignOut', h.wait(this, 'element'), this);
  await h.until(() => new URL(page.url()).pathname.startsWith('/auth'), h.wait(this, 'page'));
  await h.settle(page, h.wait(this, 'page'), this);
  this.amSignedIn = '';
});

/**
 * Assert that the sign-in was refused with a message (part of it, letter case ignored), and that the page still asks
 * to sign in.
 *
 * Example #1: Then the login should be refused with "Incorrect username or password"
 * Example #2: Then the login should be refused with "incorrect username"
 * Example #3: And the login should be refused with "Incorrect username or password."
 * Example #4: Then the login should be refused with "password"
 * Example #5: But the login should be refused with "Incorrect"
 *
 * Fails with: The sign-in was not refused with "Account suspended": the page said "Incorrect username or password.".
 * Hint: Use the message the sign-in form shows under its fields.
 */
Then(/^the login should be refused with "([^"]*)"$/, async function (message) {
  const page = this.page;
  const said = await h.until(async () => (await h.notes(page, this.amNotesAt)).join(' '), h.wait(this));
  if (!said || !h.holds(said, message) || !new URL(page.url()).pathname.startsWith('/auth')) {
    throw h.failure(page, `The sign-in was not refused with "${message}": ${said ? `the page said "${said}"` : 'the page said nothing'}${new URL(page.url()).pathname.startsWith('/auth') ? '' : ', and it let the account in'}.`, { hint: 'Use the message the sign-in form shows under its fields.' });
  }
});

/**
 * Fill in the sign-up form with a username and a password and send it, as a visitor. Use it for the form's refusals
 * only (a taken username, a missing field): a suite never makes an account, so a sign-up that succeeds fails the step.
 *
 * Example #1: When I try to sign up as "user" with the password "dD.123123ddd"
 * Example #2: When we try to sign up as "administrator" with the password "whatever123"
 * Example #3: And I try to sign up as "user2" with the password "another-one"
 * Example #4: When I try to sign up as "" with the password "something"
 * Example #5: When try to sign up as "user" with the password "x"
 *
 * Fails with: The sign-up made an account "someone-new": a suite never makes accounts.
 * Hint: Use a username that is taken, or leave a field empty; remove the account the build did not make.
 */
When(/^(I |we )*try to sign up as "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, username, password) {
  const page = this.page;
  if (password && !this.amSecrets.includes(password)) this.amSecrets.push(password);
  await h.dropSession(this);
  await h.go(page, h.url(this, '/auth/signup'), this);
  const name = page.getByRole('textbox', { name: h.exactly('Username') });
  if (!(await h.until(() => name.isVisible(), h.wait(this, 'page')))) {
    throw h.failure(page, 'The page shows no sign-up form.', { found: h.fold(await page.locator('body').innerText().catch(() => '')).slice(0, 200), hint: 'Sign-up may be closed on this instance ("Then the sign-up page should be closed").' });
  }
  this.amNotesAt = await h.mark(page);
  await name.fill(username);
  await page.getByRole('textbox', { name: h.exactly('Password') }).fill(password);
  const button = page.locator('main').getByRole('button', { name: h.exactly('Sign up') });
  await h.actAndAwait(page, () => button.click(), 'CreateUser', h.wait(this, 'element'), this);
  await h.until(async () => (await h.notes(page, this.amNotesAt)).length > 0 || !new URL(page.url()).pathname.startsWith('/auth'), h.wait(this));
  if (!new URL(page.url()).pathname.startsWith('/auth')) {
    throw h.failure(page, `The sign-up made an account "${username}": a suite never makes accounts.`, { hint: 'Use a username that is taken, or leave a field empty; remove the account the build did not make.' });
  }
});

/**
 * Assert that the sign-up was refused with a message (part of it, letter case ignored), the page still on the form.
 *
 * Example #1: Then the sign-up should be refused with "username is already in use"
 * Example #2: Then the sign-up should be refused with "already in use"
 * Example #3: And the sign-up should be refused with "username is already in use"
 * Example #4: Then the sign-up should be refused with "invalid username"
 * Example #5: But the sign-up should be refused with "already"
 *
 * Fails with: The sign-up was not refused with "username is too short": the page said "username is already in use".
 * Hint: Use the message the sign-up form shows under its fields.
 */
Then(/^the sign-up should be refused with "([^"]*)"$/, async function (message) {
  const page = this.page;
  const said = await h.until(async () => (await h.notes(page, this.amNotesAt)).join(' '), h.wait(this));
  if (!said || !h.holds(said, message)) {
    throw h.failure(page, `The sign-up was not refused with "${message}": ${said ? `the page said "${said}"` : 'the page said nothing'}.`, { hint: 'Use the message the sign-up form shows under its fields.' });
  }
});

/**
 * Assert whether a visitor may sign up: "open" when the sign-up page shows its form, "closed" when it sends the visitor
 * to the sign-in page with the notice that new accounts are off.
 *
 * Example #1: Then the sign-up page should be open
 * Example #2: Then the sign-up page should be closed
 * Example #3: And the sign-up page should be open
 * Example #4: But the sign-up page should be closed
 * Example #5: Then the sign-up page should be open
 *
 * Fails with: The sign-up page is open, not closed: it shows its form.
 * Hint: The administrator turns sign-up off with "Disallow user registration" in the System settings.
 */
Then(/^the sign-up page should be (open|closed)$/, async function (state) {
  const page = this.page;
  const visitor = await page.context().browser().newContext({ ignoreHTTPSErrors: true });
  try {
    const v = await visitor.newPage();
    await h.go(v, h.url(this, '/auth/signup'), this);
    const now = await h.until(async () => {
      if (await v.getByRole('heading', { name: 'Create your account' }).isVisible().catch(() => false)) return 'open';
      if (/signups-closed/.test(v.url()) || /New accounts are disabled/i.test(await v.locator('body').innerText().catch(() => ''))) return 'closed';
      return '';
    }, h.wait(this, 'page'));
    if (now !== state) {
      throw h.failure(page, `The sign-up page is ${now || 'neither open nor closed'}, not ${state}: ${now === 'open' ? 'it shows its form' : h.fold(await v.locator('body').innerText().catch(() => '')).slice(0, 160)}.`, { hint: 'The administrator turns sign-up off with "Disallow user registration" in the System settings.' });
    }
  } finally {
    await visitor.close();
  }
});

/**
 * Assert that the instance has its first administrator: a visitor on the sign-up page no longer sees the page that
 * makes the first account ("Set up your instance").
 *
 * Example #1: Then the first administrator should be set up
 * Example #2: And the first administrator should be set up
 * Example #3: Then the first administrator should be set up
 * Example #4: Given the first administrator should be set up
 * Example #5: But the first administrator should be set up
 *
 * Fails with: The instance has no administrator yet: the sign-up page offers to make it ("Set up your instance").
 * Hint: Build the app with its accounts first; the first account made is the administrator.
 */
Then(/^the first administrator should be set up$/, async function () {
  const page = this.page;
  const visitor = await page.context().browser().newContext({ ignoreHTTPSErrors: true });
  try {
    const v = await visitor.newPage();
    await h.go(v, h.url(this, '/auth/signup'), this);
    const seen = await h.until(async () => {
      if (await v.getByRole('heading', { name: 'Set up your instance' }).isVisible().catch(() => false)) return 'setup';
      if (await v.locator('#signin-username, form input').first().isVisible().catch(() => false)) return 'form';
      return '';
    }, h.wait(this, 'page'));
    if (seen !== 'form') {
      throw h.failure(page, `The instance has no administrator yet: the sign-up page ${seen === 'setup' ? 'offers to make it ("Set up your instance")' : 'shows no form at all'}.`, { hint: 'Build the app with its accounts first; the first account made is the administrator.' });
    }
  } finally {
    await visitor.close();
  }
});
