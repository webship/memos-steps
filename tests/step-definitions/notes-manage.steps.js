'use strict';

// Step definitions for the notes of a list: the timeline and the archive, a note found by its text, its tags and the
// shapes of its markdown, its visibility badge, and the actions of its "More" menu (Edit, Pin and Unpin, Archive,
// Restore, Delete with its confirmation), and ticking a task of it.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./notes-helpers');

// The shapes a note's markdown takes on the page, by the word a step uses, and the element that shows each.
const SHAPES = {
  bold: 'strong',
  italic: 'em',
  'a heading': 'h1, h2, h3, h4, h5, h6',
  'a quote': 'blockquote',
  code: 'code',
  'a task': '[data-list-type="task"]',
  'a link': 'a',
  'a list item': '[data-list-type]',
};

/**
 * Open the timeline: the account's own notes, pinned ones first, under the composer.
 *
 * Example #1: When I go to the timeline
 * Example #2: When we go to the timeline
 * Example #3: And I go to the timeline
 * Example #4: Given I go to the timeline
 * Example #5: When go to the timeline
 *
 */
When(/^(I |we )*go to the timeline$/, async function (pronounCase) {
  await h.go(this.page, h.url(this, '/'), this);
  await h.closeWelcome(this.page);
});

/**
 * Open the archive: the account's archived notes, each with Restore and Delete in its menu.
 *
 * Example #1: When I go to the archive
 * Example #2: When we go to the archive
 * Example #3: And I go to the archive
 * Example #4: Given I go to the archive
 * Example #5: When go to the archive
 *
 */
When(/^(I |we )*go to the archive$/, async function (pronounCase) {
  await h.go(this.page, h.url(this, '/archived'), this);
});

/**
 * Assert that a note of the page holds a text (letter case ignored), or that none does. "not" waits a moment for a
 * note that is going away.
 *
 * Example #1: Then I should see the note "Weekly plan"
 * Example #2: Then I should not see the note "Gift ideas"
 * Example #3: And we should see the note "Webship test hello"
 * Example #4: But I should not see the note "Webship test archived"
 * Example #5: Then should see the note "Reading list"
 *
 * Fails with: No note on the page holds "Holiday plans".
 * Hint: Check the text (letter case does not matter) and that the note belongs to this list: the timeline shows the account's own notes, the archive its archived ones.
 */
Then(/^(I |we )*should( not)? see the note "([^"]*)"$/, async function (pronounCase, not, text) {
  const page = this.page;
  if (!not) { await h.needCard(this, text); return; }
  const gone = await h.until(async () => !(await h.findCard(page, text, 0)), h.wait(this));
  if (!gone) {
    throw h.failure(page, `A note on the page holds "${text}", which should not be seen.`, { found: h.quoted(await h.cardTexts(page)), hint: 'Check who may read it (its visibility) and which list the page shows.' });
  }
});

/**
 * Assert how many notes the page shows (the notes of its list, not counting the composer).
 *
 * Example #1: Then I should see 3 notes
 * Example #2: Then we should see 1 note
 * Example #3: And I should see 0 notes
 * Example #4: Then should see 2 notes
 * Example #5: But I should see 4 notes
 *
 * Fails with: The page shows 3 notes, not 5.
 * Hint: The timeline shows the account's own notes, a filter fewer.
 */
Then(/^(I |we )*should see (\d+) notes?$/, async function (pronounCase, count) {
  const page = this.page;
  const want = Number(count);
  await h.settle(page, h.wait(this, 'page'), this);
  const n = await h.until(async () => { const c = await h.cards(page).count(); return c === want ? String(c) : ''; }, h.wait(this));
  if (!n) {
    throw h.failure(page, `The page shows ${await h.cards(page).count()} notes, not ${want}.`, { found: h.quoted(await h.cardTexts(page)), hint: 'The timeline shows the account\'s own notes, a filter fewer.' });
  }
});

/**
 * Assert that a note shows a tag (with or without its "#"), as the app draws a tag in its text.
 *
 * Example #1: Then the note "Weekly plan" should show the tag "#work"
 * Example #2: Then the note "Reading list" should show the tag "books"
 * Example #3: And the note "Webship test hello" should show the tag "#team"
 * Example #4: But the note "Gift ideas" should show the tag "#personal"
 * Example #5: Then the note "Webship test idea" should show the tag "work"
 *
 * Fails with: The note "Weekly plan" shows no tag "#holiday"; it shows "#work".
 * Hint: A tag is a word after "#" in the note's text.
 */
Then(/^the note "([^"]*)" should show the tag "#?([^"]*)"$/, async function (text, tag) {
  const card = await h.needCard(this, text);
  const tags = await card.locator('[data-memo-content] [data-tag]').evaluateAll((l) => l.map((t) => t.getAttribute('data-tag')));
  if (!tags.some((t) => h.same(t, tag))) {
    throw h.failure(this.page, `The note "${text}" shows no tag "#${tag}"; it shows ${h.quoted(tags.map((t) => `#${t}`))}.`, { hint: 'A tag is a word after "#" in the note\'s text.' });
  }
});

/**
 * Assert that a note shows a text in a shape of its markdown: bold, italic, a heading, a quote, code, a task, a link or
 * a list item.
 *
 * Example #1: Then the note "Webship test markdown" should show "important" as bold
 * Example #2: Then the note "Webship test markdown" should show "Agenda" as a heading
 * Example #3: And the note "Reading list" should show "The Art of Testing" as italic
 * Example #4: And the note "Webship test markdown" should show "buy milk" as a task
 * Example #5: Then the note "Webship test markdown" should show "example" as a link
 *
 * Fails with: The note "Weekly plan" shows "Review" in no bold text; its bold texts: none.
 * Hint: Write the note with "When I write the note:" for markdown; the shapes are bold, italic, a heading, a quote, code, a task, a link, a list item.
 */
Then(/^the note "([^"]*)" should show "([^"]*)" as (bold|italic|a heading|a quote|code|a task|a link|a list item)$/, async function (text, part, shape) {
  const card = await h.needCard(this, text);
  const found = await card.locator('[data-memo-content]').first().locator(SHAPES[shape]).evaluateAll((l) => l.map((e) => (e.innerText || e.textContent || '').trim()));
  if (!found.some((t) => h.holds(t, part))) {
    throw h.failure(this.page, `The note "${text}" shows "${part}" in no ${shape.replace(/^a /, '')} text; its ${shape.replace(/^a /, '')} texts: ${h.quoted(found)}.`, { hint: 'Write the note with "When I write the note:" for markdown; the shapes are bold, italic, a heading, a quote, code, a task, a link, a list item.' });
  }
});

/**
 * Assert who may read a note, by its visibility badge: "Only me", "Signed-in users" or "Everyone".
 *
 * Example #1: Then the note "Weekly plan" should be visible to "Signed-in users"
 * Example #2: Then the note "Reading list" should be visible to "Everyone"
 * Example #3: And the note "Gift ideas" should be visible to "Only me"
 * Example #4: But the note "Webship test hello" should be visible to "everyone"
 * Example #5: Then the note "Webship test team" should be visible to "Signed-in users"
 *
 * Fails with: The note "Gift ideas" is visible to "Only me", not "Everyone".
 * Hint: The note's badge next to its menu says who may read it (none for "Only me"); change it in the note's edit form.
 */
Then(/^the note "([^"]*)" should be visible to "([^"]*)"$/, async function (text, name) {
  const v = h.visibility(name);
  const card = await h.needCard(this, text);
  const badge = await h.until(async () => { const b = await h.cardVisibility(card); return b === v.badge ? b : ''; }, h.wait(this));
  if (!badge) {
    const now = await h.cardVisibility(card);
    const said = Object.values(h.VISIBILITY).find((x) => x.badge === now);
    throw h.failure(this.page, `The note "${text}" is visible to "${said ? said.menu : now}", not "${v.menu}".`, { hint: 'The note\'s badge next to its menu says who may read it (none for "Only me"); change it in the note\'s edit form.' });
  }
});

/**
 * Edit a note (its menu, "Edit"): replace its whole text with another, and update it. The new text must start with
 * "Webship test".
 *
 * Example #1: When I edit the note "Webship test hello" to read "Webship test hello again"
 * Example #2: When we edit the note "Webship test draft" to read "Webship test final"
 * Example #3: And I edit the note "Webship test one" to read "Webship test two #done"
 * Example #4: When edit the note "Webship test a" to read "Webship test b"
 * Example #5: And I edit the note "Webship test old" to read "Webship test new"
 *
 * Fails with: The menu of the note offers no "Edit".
 * Hint: Only the account that wrote a note may edit it.
 */
When(/^(I |we )*edit the note "([^"]*)" to read "([^"]*)"$/, async function (pronounCase, text, next) {
  const page = this.page;
  if (!next.startsWith(h.PREFIX)) throw h.friendly({ message: `The new text must start with "${h.PREFIX}".`, hint: 'So the note is removed at the end of the scenario.' });
  const found = await h.needCard(this, text);
  const card = page.locator('main article').nth(await h.cardIndex(page, found));
  await h.noteAction(this, found, 'Edit');
  const editor = card.locator('.memo-editor-root[contenteditable="true"]').first();
  await editor.waitFor({ state: 'visible', timeout: h.wait(this) });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await h.typeInto(page, editor, next);
  this.amMade = true;
  const r = await h.actAndAwait(page, () => card.getByRole('button', { name: h.exactly('Update') }).click(), 'UpdateMemo', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not update the note "${text}"${r ? ` (it answered ${r.status()})` : ''}.`, { hint: 'Read the message on the page.' });
});

/**
 * Change who may read a note through its edit form ("Only me", "Signed-in users" or "Everyone"), and update it.
 *
 * Example #1: When I change the visibility of the note "Webship test hello" to "Everyone"
 * Example #2: When we change the visibility of the note "Webship test team" to "Only me"
 * Example #3: And I change the visibility of the note "Webship test idea" to "Signed-in users"
 * Example #4: When change the visibility of the note "Webship test x" to "everyone"
 * Example #5: And I change the visibility of the note "Webship test y" to "Only me"
 *
 * Fails with: The menu of the note offers no "Edit".
 * Hint: Only the account that wrote a note may change it.
 */
When(/^(I |we )*change the visibility of the note "([^"]*)" to "([^"]*)"$/, async function (pronounCase, text, name) {
  const page = this.page;
  const found = await h.needCard(this, text);
  const card = page.locator('main article').nth(await h.cardIndex(page, found));
  await h.noteAction(this, found, 'Edit');
  const trigger = card.locator('button[aria-haspopup="menu"][title]').first();
  await trigger.waitFor({ state: 'visible', timeout: h.wait(this) });
  await h.pickVisibility(this, trigger, name);
  const r = await h.actAndAwait(page, () => card.getByRole('button', { name: h.exactly('Update') }).click(), 'UpdateMemo', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not update the note "${text}"${r ? ` (it answered ${r.status()})` : ''}.`, { hint: 'Read the message on the page.' });
});

/**
 * Pin or unpin a note (its menu, "Pin" or "Unpin"): a pinned note stays on top of the timeline, marked "Pinned".
 *
 * Example #1: When I pin the note "Webship test hello"
 * Example #2: When I unpin the note "Webship test hello"
 * Example #3: And we pin the note "Webship test important"
 * Example #4: When pin the note "Webship test top"
 * Example #5: And I unpin the note "Webship test top"
 *
 * Fails with: The menu of the note offers no "Unpin".
 * Hint: A note offers Pin and Archive in the timeline, Restore and Delete in the archive; another account's note offers less.
 */
When(/^(I |we )*(pin|unpin) the note "([^"]*)"$/, async function (pronounCase, action, text) {
  const card = await h.needCard(this, text);
  const r = await h.noteAction(this, card, action === 'pin' ? 'Pin' : 'Unpin', 'UpdateMemo');
  if (!r || !r.ok()) throw h.failure(this.page, `The app did not ${action} the note "${text}".`, { hint: 'Read the message on the page.' });
});

/**
 * Assert that a note is pinned (marked "Pinned", on top of the timeline), or not.
 *
 * Example #1: Then the note "Webship test hello" should be pinned
 * Example #2: Then the note "Webship test hello" should not be pinned
 * Example #3: And the note "Welcome to the team notes" should be pinned
 * Example #4: But the note "Weekly plan" should not be pinned
 * Example #5: Then the note "Webship test top" should be pinned
 *
 * Fails with: The note "Weekly plan" is not pinned.
 * Hint: Pin it from its menu ("When I pin the note ...").
 */
Then(/^the note "([^"]*)" should( not)? be pinned$/, async function (text, not) {
  const ok = await h.until(async () => {
    const card = await h.findCard(this.page, text, 0);
    if (!card) return false;
    const pinned = await card.locator('[role="img"][aria-label="Pinned"]').count() > 0;
    return pinned === !not;
  }, h.wait(this));
  if (!ok) {
    await h.needCard(this, text);
    throw h.failure(this.page, `The note "${text}" is ${not ? '' : 'not '}pinned.`, { hint: not ? 'Unpin it from its menu ("When I unpin the note ...").' : 'Pin it from its menu ("When I pin the note ...").' });
  }
});

/**
 * Assert that a note is the first of the list (where a pinned note goes).
 *
 * Example #1: Then the note "Webship test hello" should be the first note
 * Example #2: And the note "Welcome to the team notes" should be the first note
 * Example #3: Then the note "Webship test top" should be the first note
 * Example #4: But the note "Webship test new" should be the first note
 * Example #5: Then the note "Weekly plan" should be the first note
 *
 * Fails with: The first note is "Webship test new", not "Weekly plan".
 * Hint: Pinned notes come first, then the newest.
 */
Then(/^the note "([^"]*)" should be the first note$/, async function (text) {
  const page = this.page;
  const ok = await h.until(async () => h.holds((await h.cardTexts(page))[0] || '', text) || h.holds((await h.cards(page).first().locator('[data-memo-content]').allInnerTexts())[0] || '', text), h.wait(this));
  if (!ok) {
    throw h.failure(page, `The first note is "${(await h.cardTexts(page))[0] || 'none'}", not "${text}".`, { hint: 'Pinned notes come first, then the newest.' });
  }
});

/**
 * Archive a note (its menu, "Archive"): it leaves the timeline for the archive.
 *
 * Example #1: When I archive the note "Webship test hello"
 * Example #2: When we archive the note "Webship test old"
 * Example #3: And I archive the note "Webship test done"
 * Example #4: When archive the note "Webship test later"
 * Example #5: Then I archive the note "Webship test x"
 *
 * Fails with: No note on the page holds "Webship test hello".
 * Hint: Check the text (letter case does not matter) and that the note belongs to this list: the timeline shows the account's own notes, the archive its archived ones.
 */
When(/^(I |we )*archive the note "([^"]*)"$/, async function (pronounCase, text) {
  const card = await h.needCard(this, text);
  const r = await h.noteAction(this, card, 'Archive', 'UpdateMemo');
  if (!r || !r.ok()) throw h.failure(this.page, `The app did not archive the note "${text}".`, { hint: 'Read the message on the page.' });
});

/**
 * Restore an archived note (in the archive, its menu, "Restore"): it goes back to the timeline. The step opens the
 * archive when the page is another one.
 *
 * Example #1: When I restore the note "Webship test hello"
 * Example #2: When we restore the note "Webship test old"
 * Example #3: And I restore the note "Webship test done"
 * Example #4: When restore the note "Webship test later"
 * Example #5: Then I restore the note "Webship test x"
 *
 * Fails with: No note on the page holds "Webship test hello".
 * Hint: Check the text (letter case does not matter) and that the note belongs to this list: the timeline shows the account's own notes, the archive its archived ones.
 */
When(/^(I |we )*restore the note "([^"]*)"$/, async function (pronounCase, text) {
  if (new URL(this.page.url()).pathname !== '/archived') await h.go(this.page, h.url(this, '/archived'), this);
  const card = await h.needCard(this, text);
  const r = await h.noteAction(this, card, 'Restore', 'UpdateMemo');
  if (!r || !r.ok()) throw h.failure(this.page, `The app did not restore the note "${text}".`, { hint: 'Read the message on the page.' });
});

/**
 * Assert that a note is in the archive, or not: the step opens the archive and looks for it there.
 *
 * Example #1: Then the note "Webship test hello" should be in the archive
 * Example #2: Then the note "Webship test hello" should not be in the archive
 * Example #3: And the note "Webship test old" should be in the archive
 * Example #4: But the note "Weekly plan" should not be in the archive
 * Example #5: Then the note "Webship test done" should be in the archive
 *
 * Fails with: The archive holds no note "Webship test hello".
 * Hint: Archive it from its menu in the timeline ("When I archive the note ...").
 */
Then(/^the note "([^"]*)" should( not)? be in the archive$/, async function (text, not) {
  await h.go(this.page, h.url(this, '/archived'), this);
  const there = await h.findCard(this.page, text, not ? h.wait(this, 'lookup') : h.wait(this));
  if (Boolean(there) === Boolean(not)) {
    throw h.failure(this.page, not ? `The archive holds the note "${text}".` : `The archive holds no note "${text}".`, { found: h.quoted(await h.cardTexts(this.page)), hint: not ? 'Restore it from its menu in the archive ("When I restore the note ...").' : 'Archive it from its menu in the timeline ("When I archive the note ...").' });
  }
});

/**
 * Delete a note (its menu, "Delete") and confirm in the dialog that asks; it is gone for good.
 *
 * Example #1: When I delete the note "Webship test hello"
 * Example #2: When we delete the note "Webship test old"
 * Example #3: And I delete the note "Webship test done"
 * Example #4: When delete the note "Webship test later"
 * Example #5: Then I delete the note "Webship test x"
 *
 * Fails with: The app did not ask to confirm the deletion of the note "Webship test hello".
 * Hint: Deleting a note asks "Are you sure you want to delete this memo?".
 */
When(/^(I |we )*delete the note "([^"]*)"$/, async function (pronounCase, text) {
  const page = this.page;
  const card = await h.needCard(this, text);
  await h.noteAction(this, card, 'Delete');
  const dialog = page.getByRole('alertdialog');
  if (!(await h.until(() => dialog.isVisible(), h.wait(this)))) {
    throw h.failure(page, `The app did not ask to confirm the deletion of the note "${text}".`, { hint: 'Deleting a note asks "Are you sure you want to delete this memo?".' });
  }
  const r = await h.actAndAwait(page, () => dialog.getByRole('button', { name: h.exactly('Delete') }).click(), 'DeleteMemo', h.wait(this, 'request'), this);
  if (!r || !r.ok()) throw h.failure(page, `The app did not delete the note "${text}".`, { hint: 'Read the message on the page.' });
});

/**
 * Tick or untick a task of a note (its checkbox in the note's text): the app saves the note at once.
 *
 * Example #1: When I tick the task "buy milk" of the note "Webship test list"
 * Example #2: When I untick the task "buy milk" of the note "Webship test list"
 * Example #3: And we tick the task "call home" of the note "Webship test todo"
 * Example #4: When tick the task "one" of the note "Webship test tasks"
 * Example #5: And I untick the task "two" of the note "Webship test tasks"
 *
 * Fails with: The note "Webship test list" has no task "walk the dog"; its tasks: "buy milk".
 * Hint: A task is a line "- [ ] ..." of the note's markdown.
 */
When(/^(I |we )*(tick|untick) the task "([^"]*)" of the note "([^"]*)"$/, async function (pronounCase, action, task, text) {
  const page = this.page;
  const card = await h.needCard(this, text);
  const boxes = card.locator('[data-memo-content] [data-list-type="task"] input[type="checkbox"]');
  const labels = await boxes.evaluateAll((l) => l.map((b) => b.getAttribute('aria-label') || ''));
  const i = labels.findIndex((l) => h.holds(l, task));
  if (i < 0) throw h.failure(page, `The note "${text}" has no task "${task}"; its tasks: ${h.quoted(labels)}.`, { hint: 'A task is a line "- [ ] ..." of the note\'s markdown.' });
  const box = boxes.nth(i);
  if ((await box.isChecked()) === (action === 'tick')) return;
  await h.actAndAwait(page, () => box.click(), 'UpdateMemo', h.wait(this, 'request'), this);
});

/**
 * Assert whether a task of a note is done (ticked) or open.
 *
 * Example #1: Then the task "buy milk" of the note "Webship test list" should be done
 * Example #2: Then the task "buy milk" of the note "Webship test list" should be open
 * Example #3: And the task "call home" of the note "Webship test todo" should be done
 * Example #4: But the task "one" of the note "Webship test tasks" should be open
 * Example #5: Then the task "two" of the note "Webship test tasks" should be done
 *
 * Fails with: The task "buy milk" of the note "Webship test list" is open, not done.
 * Hint: Tick it ("When I tick the task ... of the note ...").
 */
Then(/^the task "([^"]*)" of the note "([^"]*)" should be (done|open)$/, async function (task, text, state) {
  const page = this.page;
  const ok = await h.until(async () => {
    const card = await h.findCard(page, text, 0);
    if (!card) return '';
    const boxes = card.locator('[data-memo-content] [data-list-type="task"] input[type="checkbox"]');
    const labels = await boxes.evaluateAll((l) => l.map((b) => b.getAttribute('aria-label') || ''));
    const i = labels.findIndex((l) => h.holds(l, task));
    if (i < 0) return '';
    return (await boxes.nth(i).isChecked()) === (state === 'done') ? 'yes' : '';
  }, h.wait(this));
  if (!ok) {
    const card = await h.needCard(this, text);
    const labels = await card.locator('[data-memo-content] [data-list-type="task"] input[type="checkbox"]').evaluateAll((l) => l.map((b) => `${b.getAttribute('aria-label')}${b.checked ? ' (done)' : ''}`));
    if (!labels.some((l) => h.holds(l, task))) throw h.failure(page, `The note "${text}" has no task "${task}"; its tasks: ${h.quoted(labels)}.`, { hint: 'A task is a line "- [ ] ..." of the note\'s markdown.' });
    throw h.failure(page, `The task "${task}" of the note "${text}" is ${state === 'done' ? 'open, not done' : 'done, not open'}.`, { hint: state === 'done' ? 'Tick it ("When I tick the task ... of the note ...").' : 'Untick it ("When I untick the task ... of the note ...").' });
  }
});
