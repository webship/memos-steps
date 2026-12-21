'use strict';

// Finding step definitions: the search (its dialog, the text it puts in the address as a filter), the tags of the
// sidebar and the tag filter, the filter bar and its removal, another account's notes (what the session may read of
// them), and the public notes a visitor sees.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./notes-helpers');

/** The filters the timeline shows over its notes (their texts), each with its "Remove filter" button. */
function filters(page) {
  return page.locator('main div:has(> span > button[aria-label="Remove filter"])');
}

/**
 * Search the notes for a text: the sidebar's Search opens the search dialog; the text is sent with Enter, and the
 * timeline shows the notes that hold it.
 *
 * Example #1: When I search the notes for "plan"
 * Example #2: When we search the notes for "Webship test"
 * Example #3: And I search the notes for "reading"
 * Example #4: When search the notes for "lunch"
 * Example #5: And I search the notes for "nothing like this"
 *
 * Fails with: The page has no search: the sidebar shows no "Search" button.
 * Hint: Open the timeline first ("When I go to the timeline").
 */
When(/^(I |we )*search the notes for "([^"]*)"$/, async function (pronounCase, text) {
  const page = this.page;
  const open = page.locator('aside').getByRole('button', { name: h.exactly('Search') });
  if (!(await h.until(() => open.isVisible(), h.wait(this)))) {
    throw h.failure(page, 'The page has no search: the sidebar shows no "Search" button.', { hint: 'Open the timeline first ("When I go to the timeline").' });
  }
  await open.click();
  const box = page.locator('[role=dialog] input:not([type="hidden"])').first();
  await box.waitFor({ state: 'visible', timeout: h.wait(this) });
  await box.fill(text);
  await h.actAndAwait(page, () => box.press('Enter'), 'ListMemos', h.wait(this, 'element'), this);
  await h.until(() => new URL(page.url()).searchParams.get('filter'), h.wait(this));
  await h.settle(page, h.wait(this, 'page'), this);
});

/**
 * Filter the timeline by a tag: the tag in the sidebar's list of tags ("#work, 1 memos"), or in a note's text when the
 * list does not show it.
 *
 * Example #1: When I filter the notes by the tag "#work"
 * Example #2: When we filter the notes by the tag "books"
 * Example #3: And I filter the notes by the tag "#team"
 * Example #4: When filter the notes by the tag "personal"
 * Example #5: And I filter the notes by the tag "#announcement"
 *
 * Fails with: Neither the sidebar nor a note of the page shows the tag "#holiday".
 * Hint: The sidebar lists the tags of the account's notes; check the spelling.
 */
When(/^(I |we )*filter the notes by the tag "#?([^"]*)"$/, async function (pronounCase, tag) {
  const page = this.page;
  const inList = page.locator('aside button').filter({ hasText: new RegExp(`^\\s*#?${h.escaped(tag)}\\s*$`, 'i') }).first();
  const inNote = h.cards(page).locator(`[data-memo-content] [data-tag]`).filter({ hasText: new RegExp(`^#${h.escaped(tag)}$`, 'i') }).first();
  const target = await h.until(async () => ((await inList.isVisible().catch(() => false)) ? inList : ((await inNote.isVisible().catch(() => false)) ? inNote : null)), h.wait(this));
  if (!target) throw h.failure(page, `Neither the sidebar nor a note of the page shows the tag "#${tag}".`, { hint: 'The sidebar lists the tags of the account\'s notes; check the spelling.' });
  await h.actAndAwait(page, () => target.click(), 'ListMemos', h.wait(this, 'element'), this);
  await h.until(() => /tagSearch/.test(decodeURIComponent(page.url())), h.wait(this));
  await h.settle(page, h.wait(this, 'page'), this);
});

/**
 * Assert that the timeline is filtered by a text or a tag: the filter bar over the notes shows it.
 *
 * Example #1: Then the notes should be filtered by "plan"
 * Example #2: Then the notes should be filtered by "work"
 * Example #3: And the notes should be filtered by "Webship test"
 * Example #4: But the notes should be filtered by "books"
 * Example #5: Then the notes should be filtered by "team"
 *
 * Fails with: The notes are not filtered by "holiday"; the filters: "work".
 * Hint: Search ("When I search the notes for ...") or pick a tag ("When I filter the notes by the tag ...") first.
 */
Then(/^the notes should be filtered by "([^"]*)"$/, async function (text) {
  const page = this.page;
  const ok = await h.until(async () => (await filters(page).allInnerTexts()).some((t) => h.same(t.replace(/^#/, ''), text.replace(/^#/, ''))), h.wait(this));
  if (!ok) {
    throw h.failure(page, `The notes are not filtered by "${text}"; the filters: ${h.quoted(await filters(page).allInnerTexts())}.`, { hint: 'Search ("When I search the notes for ...") or pick a tag ("When I filter the notes by the tag ...") first.' });
  }
});

/**
 * Remove every filter of the timeline (each one's "Remove filter" button): it shows all the notes again.
 *
 * Example #1: When I clear the note filters
 * Example #2: When we clear the note filters
 * Example #3: And I clear the note filters
 * Example #4: When clear the note filters
 * Example #5: Then I clear the note filters
 *
 */
When(/^(I |we )*clear the note filters$/, async function (pronounCase) {
  const page = this.page;
  for (let i = 0; i < 10; i += 1) {
    const remove = page.locator('main button[aria-label="Remove filter"]').first();
    if (!(await remove.isVisible())) break;
    await h.actAndAwait(page, () => remove.click(), 'ListMemos', h.wait(this, 'lookup'), this);
  }
  await h.settle(page, h.wait(this, 'page'), this);
});

/**
 * Assert that the sidebar lists a tag with the number of notes that carry it.
 *
 * Example #1: Then the tag "#work" should be listed with 1 note
 * Example #2: Then the tag "books" should be listed with 1 note
 * Example #3: And the tag "#walk" should be listed with 2 notes
 * Example #4: But the tag "#team" should be listed with 1 note
 * Example #5: Then the tag "personal" should be listed with 1 note
 *
 * Fails with: The sidebar lists "#work" with 1 notes, not 3.
 * Hint: The sidebar counts the account's own notes with the tag; archived notes do not count.
 */
Then(/^the tag "#?([^"]*)" should be listed with (\d+) notes?$/, async function (tag, count) {
  const page = this.page;
  const read = async () => {
    const labels = await page.locator('aside button[aria-label^="#"]').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')));
    const own = labels.find((l) => new RegExp(`^#${h.escaped(tag)},`, 'i').test(l));
    return { labels, n: own ? Number((own.match(/,\s*(\d+)/) || [])[1]) : null };
  };
  const ok = await h.until(async () => (await read()).n === Number(count), h.wait(this));
  if (!ok) {
    const { labels, n } = await read();
    throw h.failure(page, n === null ? `The sidebar does not list the tag "#${tag}".` : `The sidebar lists "#${tag}" with ${n} notes, not ${count}.`, { found: h.quoted(labels), hint: 'The sidebar counts the account\'s own notes with the tag; archived notes do not count.' });
  }
});

/**
 * Open the notes of an account of the users registry (by its handle): what the session may read of them, the ones
 * for "Signed-in users" and "Everyone", or all of them for the account itself.
 *
 * Example #1: When I go to the notes of "user"
 * Example #2: When we go to the notes of "administrator"
 * Example #3: And I go to the notes of "user2"
 * Example #4: When go to the notes of "user"
 * Example #5: Given I go to the notes of "administrator"
 *
 */
When(/^(I |we )*go to the notes of "([^"]*)"$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  await h.go(this.page, h.url(this, `/?creator=${encodeURIComponent(user.username)}`), this);
  await h.closeWelcome(this.page);
});

/**
 * Open the public notes as a visitor sees them (the explore page): the notes for "Everyone", when the instance lets
 * visitors in ("Allow public access").
 *
 * Example #1: When I go to the public notes
 * Example #2: When we go to the public notes
 * Example #3: And I go to the public notes
 * Example #4: Given I go to the public notes
 * Example #5: When go to the public notes
 *
 */
When(/^(I |we )*go to the public notes$/, async function (pronounCase) {
  await h.go(this.page, h.url(this, '/explore'), this);
});
