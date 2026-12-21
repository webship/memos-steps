'use strict';

// Step definitions for a note's own page and what others add to a note: its comments (the comment editor, the list
// under "Comments"), its reactions (the emoji picker, each reaction a button that names the accounts), and its
// attachments (a file added in the composer, the file on the note, and the Attachments page).

const path = require('path');
const fs = require('fs');
const { When, Then, After } = require('@cucumber/cucumber');
const { ifShown } = require('webship-js/tests/step-definitions/webship');
const h = require('./notes-helpers');

/** Whether the page is a note's own page. */
function onNotePage(page) {
  return /^\/memos\//.test(new URL(page.url()).pathname);
}

/** Open the page of a note of the list (the link of its time); stays when the page is that note's already. */
async function openNote(world, text) {
  const page = world.page;
  if (onNotePage(page)) {
    const first = h.cards(page).first();
    if (h.holds((await first.locator('[data-memo-content]').allInnerTexts())[0] || '', text)) return first;
  }
  const card = await h.needCard(world, text);
  const href = await h.cardLink(card);
  await h.go(page, h.url(world, href), world);
  // The comment button shows once the note's page is drawn; a visitor's page has none, so it is waited for, not required.
  await ifShown(page.locator('main').getByRole('button', { name: h.exactly('Write a comment') }), h.wait(world, 'page'));
  return h.cards(page).first();
}

/** The comments of the note's page: the notes under its "Comments" heading. */
function comments(page) {
  return page.locator('main section:has(h2:text-is("Comments")), main div:has(> div > h2:text-is("Comments"))').last().locator('article').filter({ has: page.locator('[data-memo-content]') });
}

/** The comments' texts. */
async function commentTexts(page) {
  return page.locator('main article').evaluateAll((list) => list.slice(1).map((a) => ((a.querySelector('[data-memo-content]') || {}).innerText || '').trim()));
}

/** The reactions of a note: { name, count, accounts, pressed } of each reaction button ("thumbs up: 1 · user"). */
async function reactions(card) {
  return card.locator('button[aria-pressed][aria-label*=":"]').evaluateAll((l) => l.map((b) => {
    const label = b.getAttribute('aria-label') || '';
    const m = label.match(/^(.*?):\s*(\d+)\s*(?:·\s*(.*))?$/) || [];
    return { name: (m[1] || label).trim(), count: Number(m[2] || 0), accounts: (m[3] || '').split(',').map((s) => s.trim()).filter(Boolean), pressed: b.getAttribute('aria-pressed') === 'true', label };
  }));
}

/**
 * Open the page of a note of the list (the link of its time): the note, its reactions and its comments.
 *
 * Example #1: When I open the note "Weekly plan"
 * Example #2: When we open the note "Webship test hello"
 * Example #3: And I open the note "Reading list"
 * Example #4: When open the note "Team lunch"
 * Example #5: Given I open the note "Welcome to the team notes"
 *
 * Fails with: No note on the page holds "Holiday plans".
 * Hint: Check the text (letter case does not matter) and that the note belongs to this list: the timeline shows the account's own notes, the archive its archived ones.
 */
When(/^(I |we )*open the note "([^"]*)"$/, async function (pronounCase, text) {
  await openNote(this, text);
});

/**
 * Write a comment on a note (on the note's page: "Write a comment", then "Comment"). The step opens the note's page
 * when the page is the list. The comment must start with "Webship test".
 *
 * Example #1: When I comment "Webship test see you there" on the note "Team lunch"
 * Example #2: When we comment "Webship test agreed" on the note "Weekly plan"
 * Example #3: And I comment "Webship test thanks" on the note "Webship test hello"
 * Example #4: When comment "Webship test +1" on the note "Reading list"
 * Example #5: And I comment "Webship test noted" on the note "Welcome to the team notes"
 *
 * Fails with: The note's page has no "Write a comment" button.
 * Hint: A visitor cannot comment; sign in first.
 */
When(/^(I |we )*comment "([^"]*)" on the note "([^"]*)"$/, async function (pronounCase, comment, text) {
  const page = this.page;
  if (!comment.startsWith(h.PREFIX)) throw h.friendly({ message: `A comment a scenario writes must start with "${h.PREFIX}".`, hint: 'So it is removed at the end of the scenario.' });
  await openNote(this, text);
  const write = page.locator('main').getByRole('button', { name: h.exactly('Write a comment') }).first();
  if (!(await h.until(() => write.isVisible(), h.wait(this)))) {
    throw h.failure(page, 'The note\'s page has no "Write a comment" button.', { hint: 'A visitor cannot comment; sign in first.' });
  }
  await write.click();
  const editor = page.locator('main .memo-editor-root[contenteditable="true"]').last();
  await editor.waitFor({ state: 'visible', timeout: h.wait(this) });
  await h.typeInto(page, editor, comment);
  this.amMade = true;
  const r = await h.actAndAwait(page, () => page.locator('main').getByRole('button', { name: h.exactly('Comment') }).last().click(), 'CreateMemo', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not take the comment${r ? ` (it answered ${r.status()})` : ''}.`, { hint: 'Read the message on the page.' });
});

/**
 * Assert that a note has a comment (part of its text, letter case ignored) on its page; the step opens the page.
 *
 * Example #1: Then the note "Team lunch" should have the comment "Webship test see you there"
 * Example #2: Then the note "Weekly plan" should have the comment "agreed"
 * Example #3: And the note "Webship test hello" should have the comment "Webship test thanks"
 * Example #4: But the note "Reading list" should have the comment "+1"
 * Example #5: Then the note "Welcome to the team notes" should have the comment "noted"
 *
 * Fails with: The note "Weekly plan" has no comment "agreed"; its comments: none.
 * Hint: Comments show on the note's own page, under "Comments".
 */
Then(/^the note "([^"]*)" should have the comment "([^"]*)"$/, async function (text, comment) {
  const page = this.page;
  await openNote(this, text);
  const ok = await h.until(async () => (await commentTexts(page)).some((t) => h.holds(t, comment)), h.wait(this));
  if (!ok) throw h.failure(page, `The note "${text}" has no comment "${comment}"; its comments: ${h.quoted(await commentTexts(page))}.`, { hint: 'Comments show on the note\'s own page, under "Comments".' });
});

/**
 * Assert how many comments a note has (the count next to "Comments" on its page); the step opens the page.
 *
 * Example #1: Then the note "Team lunch" should have 1 comment
 * Example #2: Then the note "Weekly plan" should have 0 comments
 * Example #3: And the note "Webship test hello" should have 2 comments
 * Example #4: But the note "Reading list" should have 0 comments
 * Example #5: Then the note "Welcome to the team notes" should have 1 comment
 *
 * Fails with: The note "Weekly plan" has 1 comments, not 2.
 * Hint: Comments show on the note's own page, under "Comments"; another account's comments count too.
 */
Then(/^the note "([^"]*)" should have (\d+) comments?$/, async function (text, count) {
  const page = this.page;
  await openNote(this, text);
  const ok = await h.until(async () => (await commentTexts(page)).length === Number(count), h.wait(this));
  if (!ok) throw h.failure(page, `The note "${text}" has ${(await commentTexts(page)).length} comments, not ${count}.`, { found: h.quoted(await commentTexts(page)), hint: 'Comments show on the note\'s own page, under "Comments"; another account\'s comments count too.' });
});

/**
 * React to a note with an emoji, by the name the emoji picker gives it ("thumbs up", "red heart", "party popper",
 * "rocket", ...): the note's "Add reaction" button, then the emoji.
 *
 * Example #1: When I react with "thumbs up" to the note "Team lunch"
 * Example #2: When we react with "red heart" to the note "Weekly plan"
 * Example #3: And I react with "party popper" to the note "Webship test hello"
 * Example #4: When react with "rocket" to the note "Reading list"
 * Example #5: And I react with "eyes" to the note "Welcome to the team notes"
 *
 * Fails with: The emoji picker has no "thumbs sideways".
 * Hint: Use the name the picker gives the emoji (hover it): "thumbs up", "red heart", "party popper", "rocket", ...
 */
When(/^(I |we )*react with "([^"]*)" to the note "([^"]*)"$/, async function (pronounCase, emoji, text) {
  const page = this.page;
  const card = await h.needCard(this, text);
  await card.hover();
  await card.getByRole('button', { name: h.exactly('Add reaction') }).first().click();
  const picker = page.locator('[role=dialog]').filter({ has: page.locator('[role=grid]') }).last();
  await picker.waitFor({ state: 'visible', timeout: h.wait(this) });
  const search = picker.getByRole('combobox').first();
  if (await search.isVisible().catch(() => false)) await search.fill(emoji);
  const cell = picker.getByRole('gridcell', { name: h.exactly(emoji) }).first();
  if (!(await h.until(() => cell.isVisible(), h.wait(this)))) {
    await page.keyboard.press('Escape');
    throw h.failure(page, `The emoji picker has no "${emoji}".`, { hint: 'Use the name the picker gives the emoji (hover it): "thumbs up", "red heart", "party popper", "rocket", ...' });
  }
  this.amReacted = (this.amReacted || []).concat([{ handle: this.amSignedIn, text, emoji }]);
  const r = await h.actAndAwait(page, () => cell.click(), 'UpsertMemoReaction', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not take the reaction "${emoji}".`, { hint: 'Read the message on the page.' });
  await page.keyboard.press('Escape');
});

/**
 * Take back a reaction the session gave to a note (its reaction button, pressed, is pressed again).
 *
 * Example #1: When I take back my reaction "thumbs up" to the note "Team lunch"
 * Example #2: When we take back my reaction "red heart" to the note "Weekly plan"
 * Example #3: And I take back my reaction "party popper" to the note "Webship test hello"
 * Example #4: When take back my reaction "rocket" to the note "Reading list"
 * Example #5: And I take back my reaction "eyes" to the note "Welcome to the team notes"
 *
 * Fails with: The note "Team lunch" has no reaction "thumbs up" of this account to take back.
 * Hint: React first ("When I react with ... to the note ...").
 */
When(/^(I |we )*take back my reaction "([^"]*)" to the note "([^"]*)"$/, async function (pronounCase, emoji, text) {
  const page = this.page;
  const card = await h.needCard(this, text);
  const mine = (await reactions(card)).find((r) => h.same(r.name, emoji) && r.pressed);
  if (!mine) throw h.failure(page, `The note "${text}" has no reaction "${emoji}" of this account to take back.`, { found: h.quoted((await reactions(card)).map((r) => r.label)), hint: 'React first ("When I react with ... to the note ...").' });
  const r = await h.actAndAwait(page, () => card.locator(`button[aria-pressed="true"][aria-label="${mine.label.replace(/"/g, '\\"')}"]`).click(), /Reaction/, h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not take back the reaction "${emoji}".`, { hint: 'Read the message on the page.' });
});

/**
 * Assert that a note has a reaction (by the emoji's name), from an account of the users registry when the step names
 * one, or that it has none of it.
 *
 * Example #1: Then the note "Team lunch" should have the reaction "thumbs up"
 * Example #2: Then the note "Team lunch" should have the reaction "thumbs up" from "user"
 * Example #3: And the note "Weekly plan" should not have the reaction "red heart"
 * Example #4: But the note "Webship test hello" should have the reaction "party popper" from "administrator"
 * Example #5: Then the note "Reading list" should not have the reaction "rocket"
 *
 * Fails with: The note "Team lunch" has no reaction "thumbs up" from "user2"; its reactions: "thumbs up: 1 · user".
 * Hint: Each reaction of a note names the accounts that gave it.
 */
Then(/^the note "([^"]*)" should( not)? have the reaction "([^"]*)"(?: from "([^"]*)")?$/, async function (text, not, emoji, handle) {
  const page = this.page;
  // A reaction names each account by its nickname, or its username when it has none.
  const names = [];
  if (handle) {
    const user = h.resolveUser(this, handle);
    names.push(user.username);
    const me = await h.api(this, handle, 'GET', `/api/users/${encodeURIComponent(user.username)}`).catch(() => null);
    if (me && me.body && me.body.displayName) names.push(me.body.displayName);
  }
  const who = names[0] || '';
  const matches = (list) => list.some((r) => h.same(r.name, emoji) && r.count > 0 && (!who || r.accounts.some((a) => names.some((n) => h.same(a, n)))));
  const ok = await h.until(async () => {
    const card = await h.findCard(page, text, 0);
    return card ? matches(await reactions(card)) === !not : false;
  }, h.wait(this));
  if (!ok) {
    const card = await h.needCard(this, text);
    const list = await reactions(card);
    throw h.failure(page, not ? `The note "${text}" has the reaction "${emoji}"${who ? ` from "${handle}"` : ''}.` : `The note "${text}" has no reaction "${emoji}"${who ? ` from "${handle}"` : ''}; its reactions: ${h.quoted(list.map((r) => r.label))}.`, { hint: 'Each reaction of a note names the accounts that gave it.' });
  }
});

/**
 * Add a file to the note of the composer (its Add menu, "Add attachment"): a path from the project's root, such as a
 * fixture this pack ships (tests/fixtures/webship-test-note.txt). The app uploads it when the note is saved.
 *
 * Example #1: When I attach the file "tests/fixtures/webship-test-note.txt" to the note
 * Example #2: When we attach the file "tests/fixtures/webship-test-note.txt" to the note
 * Example #3: And I attach the file "tests/fixtures/webship-test-note.txt" to the note
 * Example #4: When attach the file "fixtures/report.txt" to the note
 * Example #5: And I attach the file "tests/fixtures/webship-test-note.txt" to the note
 *
 * Fails with: There is no file "tests/fixtures/missing.txt".
 * Hint: Give a path from the project's root; this pack ships tests/fixtures/webship-test-note.txt.
 */
When(/^(I |we )*attach the file "([^"]*)" to the note$/, async function (pronounCase, file) {
  const page = this.page;
  const own = path.resolve(process.cwd(), file);
  const shipped = path.resolve(__dirname, '..', '..', file);
  const full = fs.existsSync(own) ? own : shipped;
  if (!fs.existsSync(full)) throw h.friendly({ message: `There is no file "${file}".`, hint: 'Give a path from the project\'s root; this pack ships tests/fixtures/webship-test-note.txt.' });
  const c = await h.needComposer(this);
  await c.add.click();
  const item = page.getByRole('menuitem', { name: h.exactly('Add attachment') });
  await item.waitFor({ state: 'visible', timeout: h.wait(this) });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: h.wait(this) }), item.click()]);
  await chooser.setFiles(full);
  const name = path.basename(full);
  const shown = await h.until(async () => h.holds(await c.box.innerText().catch(() => ''), name), h.wait(this));
  if (!shown) throw h.failure(page, `The composer does not show the file "${name}".`, { hint: 'The file may be larger than the instance allows.' });
});

/**
 * Assert that a note has an attachment, by its file name (the file's link on the note).
 *
 * Example #1: Then the note "Webship test with a file" should have the attachment "webship-test-note.txt"
 * Example #2: And the note "Webship test report" should have the attachment "webship-test-note.txt"
 * Example #3: Then the note "Webship test files" should have the attachment "webship-test-note.txt"
 * Example #4: But the note "Webship test x" should have the attachment "report.txt"
 * Example #5: Then the note "Webship test notes" should have the attachment "webship-test-note.txt"
 *
 * Fails with: The note "Webship test with a file" has no attachment "report.txt"; its files: "webship-test-note.txt".
 * Hint: Attach the file in the composer before saving ("When I attach the file ... to the note").
 */
Then(/^the note "([^"]*)" should have the attachment "([^"]*)"$/, async function (text, name) {
  const page = this.page;
  const files = async () => {
    const card = await h.findCard(page, text, 0);
    if (!card) return [];
    return card.locator('a[href*="/file/attachments/"]').evaluateAll((l) => l.map((a) => decodeURIComponent((a.getAttribute('href') || '').split('/').pop() || '')));
  };
  const ok = await h.until(async () => (await files()).some((f) => h.same(f, name)), h.wait(this));
  if (!ok) {
    await h.needCard(this, text);
    throw h.failure(page, `The note "${text}" has no attachment "${name}"; its files: ${h.quoted(await files())}.`, { hint: 'Attach the file in the composer before saving ("When I attach the file ... to the note").' });
  }
});

/**
 * Open the Attachments page of the session's account: every file of its notes, with the note each belongs to.
 *
 * Example #1: When I go to the attachments
 * Example #2: When we go to the attachments
 * Example #3: And I go to the attachments
 * Example #4: Given I go to the attachments
 * Example #5: When go to the attachments
 *
 */
When(/^(I |we )*go to the attachments$/, async function (pronounCase) {
  await h.go(this.page, h.url(this, '/attachments'), this);
});

/**
 * Assert that the Attachments page lists a file (by its name), or not.
 *
 * Example #1: Then the attachments should list "webship-test-note.txt"
 * Example #2: Then the attachments should not list "webship-test-note.txt"
 * Example #3: And the attachments should list "webship-test-note.txt"
 * Example #4: But the attachments should not list "report.txt"
 * Example #5: Then the attachments should list "report.txt"
 *
 * Fails with: The attachments do not list "report.txt"; they list "webship-test-note.txt".
 * Hint: The page lists the files of the account's notes; a file leaves it with its note.
 */
Then(/^the attachments should( not)? list "([^"]*)"$/, async function (not, name) {
  const page = this.page;
  const names = () => page.locator('main article [title]').evaluateAll((l) => l.map((e) => e.getAttribute('title')));
  const ok = await h.until(async () => (await names()).some((n) => h.same(n, name)) === !not, not ? h.wait(this, 'lookup') : h.wait(this));
  if (!ok) throw h.failure(page, not ? `The attachments list "${name}".` : `The attachments do not list "${name}"; they list ${h.quoted(await names())}.`, { hint: 'The page lists the files of the account\'s notes; a file leaves it with its note.' });
});

// The reactions a scenario gave are taken back at its end, through the app's API, as the account that gave them: every
// reaction of that account on the note it reacted to. Best effort: a call that fails here must not hide the scenario's
// own result.
After(async function () {
  for (const r of this.amReacted || []) {
    if (!r.handle) continue;
    const user = h.resolveUser(this, r.handle);
    const list = await h.api(this, r.handle, 'GET', '/api/memos?pageSize=500').catch(() => null);
    const memos = (list && list.body && list.body.memos) || [];
    for (const m of memos.filter((x) => h.holds(x.content, r.text))) {
      for (const reaction of m.reactions || []) {
        if (reaction.creator === `users/${user.username}`) await h.api(this, r.handle, 'DELETE', `/api/${reaction.name}`).catch(() => {});
      }
    }
  }
});
