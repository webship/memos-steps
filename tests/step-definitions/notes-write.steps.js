'use strict';

// Writing step definitions: the composer on top of the timeline. Rich text (the editor turns **bold**, # headings and
// "- [ ]" tasks into their shapes as a person types), plain text that the app reads as markdown (the composer's
// "Markdown mode", put back as the account had it), tags (#word), the visibility menu (Only me, Signed-in users,
// Everyone), the default the account set, saving, and the empty note the composer refuses.
//
// A note a scenario writes starts with "Webship test": it is removed at the end of the scenario, live or archived.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./notes-helpers');

/** The text a scenario writes, checked: it must start with "Webship test", so the clean-up finds it. */
function made(world, text) {
  if (!String(text).startsWith(h.PREFIX)) {
    throw h.friendly({ message: `A note a scenario writes must start with "${h.PREFIX}": "${String(text).split('\n')[0]}" does not.`, hint: `Start its first line with "${h.PREFIX}", so the note is removed at the end of the scenario.` });
  }
  return text;
}

/**
 * Type a note into the composer of the timeline as rich text, the way a person types: "#word" becomes a tag, and the
 * editor shapes markdown it knows as it goes. The text must start with "Webship test". It does not save.
 *
 * Example #1: When I write the note "Webship test shopping #groceries"
 * Example #2: When we write the note "Webship test idea #work"
 * Example #3: And I write the note "Webship test **bold** words"
 * Example #4: When write the note "Webship test plain text"
 * Example #5: When I write the note "Webship test for later #todo #home"
 *
 * Fails with: The page shows no composer for a new note.
 * Hint: Sign in first and open the timeline ("When I go to the timeline"); a visitor cannot write.
 */
When(/^(I |we )*write the note "([^"]*)"$/, async function (pronounCase, text) {
  await h.writeNote(this, made(this, text));
});

/**
 * Type a note into the composer as plain text that the app reads as markdown (the composer's "Markdown mode", turned
 * on for the note and put back afterwards): headings, emphasis, lists, tasks, quotes, code and links, one line after
 * another. The first line must start with "Webship test". It does not save.
 *
 * Example #1: When I write the note:
 * Example #2: When we write the note:
 * Example #3: And I write the note:
 * Example #4: When write the note:
 * Example #5: Given I write the note:
 *
 * Fails with: The page shows no composer for a new note.
 * Hint: Sign in first and open the timeline ("When I go to the timeline"); a visitor cannot write.
 */
When(/^(I |we )*write the note:$/, async function (pronounCase, docString) {
  await h.writeNote(this, made(this, docString), { markdown: true });
});

/**
 * Pick who may read the note in the composer: "Only me", "Signed-in users" or "Everyone" (its visibility menu).
 *
 * Example #1: When I set the visibility of the note to "Everyone"
 * Example #2: When we set the visibility of the note to "Signed-in users"
 * Example #3: And I set the visibility of the note to "Only me"
 * Example #4: When set the visibility of the note to "everyone"
 * Example #5: And I set the visibility of the note to "Signed-in users"
 *
 * Fails with: "Friends" is not a visibility of a note.
 * Hint: Use "Only me", "Signed-in users" or "Everyone", as the visibility menu of the composer names them.
 */
When(/^(I |we )*set the visibility of the note to "([^"]*)"$/, async function (pronounCase, name) {
  const c = await h.needComposer(this);
  await h.pickVisibility(this, c.visibility, name);
});

/**
 * Save the note of the composer (its Save button), and wait for the app to take it and show it in the timeline.
 *
 * Example #1: When I save the note
 * Example #2: When we save the note
 * Example #3: And I save the note
 * Example #4: When save the note
 * Example #5: Then I save the note
 *
 * Fails with: The composer cannot save: its Save button is off.
 * Hint: Write the note first ("When I write the note ..."); an empty note is not saved.
 */
When(/^(I |we )*save the note$/, async function (pronounCase) {
  await h.saveNote(this);
});

/**
 * Write a note as rich text and save it, in one step; the visibility is the composer's default unless the step names
 * one ("Only me", "Signed-in users" or "Everyone"). The text must start with "Webship test".
 *
 * Example #1: When I post the note "Webship test hello #team"
 * Example #2: When we post the note "Webship test for all" for "Everyone"
 * Example #3: And I post the note "Webship test for the team" for "Signed-in users"
 * Example #4: When post the note "Webship test mine" for "Only me"
 * Example #5: Given I post the note "Webship test pinned soon"
 *
 * Fails with: The app did not save the note (it answered 400).
 * Hint: Read the message on the page.
 */
When(/^(I |we )*post the note "([^"]*)"(?: for "([^"]*)")?$/, async function (pronounCase, text, who) {
  const c = await h.writeNote(this, made(this, text));
  if (who) await h.pickVisibility(this, c.visibility, who);
  await h.saveNote(this);
});

/**
 * Assert the visibility the composer starts a new note with ("Only me", "Signed-in users" or "Everyone"): the
 * account's default, from its Preferences.
 *
 * Example #1: Then a new note should start as "Only me"
 * Example #2: Then a new note should start as "Everyone"
 * Example #3: And a new note should start as "Signed-in users"
 * Example #4: But a new note should start as "only me"
 * Example #5: Then a new note should start as "Signed-in users"
 *
 * Fails with: A new note starts as "Only me", not "Everyone".
 * Hint: The account sets its default in Settings, Preferences, "Default memo visibility"; a page loaded before the change shows the old one.
 */
Then(/^a new note should start as "([^"]*)"$/, async function (name) {
  const v = h.visibility(name);
  const c = await h.needComposer(this);
  const now = await h.until(async () => { const l = await c.visibility.getAttribute('aria-label'); return h.same(l, v.menu) ? l : ''; }, h.WAIT.element);
  if (!now) {
    throw h.failure(this.page, `A new note starts as "${await c.visibility.getAttribute('aria-label')}", not "${v.menu}".`, { hint: 'The account sets its default in Settings, Preferences, "Default memo visibility"; a page loaded before the change shows the old one.' });
  }
});

/**
 * Assert that the composer refuses to save an empty note: its Save button is off and it says why.
 *
 * Example #1: Then an empty note should not be saved
 * Example #2: And an empty note should not be saved
 * Example #3: Then an empty note should not be saved
 * Example #4: But an empty note should not be saved
 * Example #5: Given an empty note should not be saved
 *
 * Fails with: The composer offers to save an empty note: its Save button is on.
 * Hint: The composer must be empty; a note written before the step is still in it.
 */
Then(/^an empty note should not be saved$/, async function () {
  const c = await h.needComposer(this);
  const off = await h.until(() => c.save.isDisabled(), h.WAIT.element);
  if (!off) {
    throw h.failure(this.page, 'The composer offers to save an empty note: its Save button is on.', { found: h.fold(await c.editor.innerText()).slice(0, 120), hint: 'The composer must be empty; a note written before the step is still in it.' });
  }
  const why = h.fold(await c.box.innerText());
  if (!/required/i.test(why)) {
    throw h.failure(this.page, 'The composer does not say why it cannot save.', { found: why.slice(0, 160), hint: 'It shows "Content, attachment, or file required" next to its Save button.' });
  }
});
