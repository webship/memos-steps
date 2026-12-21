'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions, only two hooks. Before a scenario it sets up what the steps note;
// after it, it removes what the scenario made, through the app's own REST API with the accounts of the users registry:
// every note (and comment) whose text starts with "Webship test", in the timeline and in the archive of each account
// the scenario used, and it puts back the settings a step changed (a nickname, a default visibility, the instance's
// sign-up and public-access switches). It holds what the steps share, and what a project can require for steps of its
// own: the settings (worldParameters), the users registry, signing in, the waits on the app's own signals, the notes
// of the timeline and their menus, the composer, and the masking of every secret.
//
// The app is a single-page application. It keeps the session in the browser's local storage (an access token) and a
// refresh cookie; it talks to its server with POST requests to /<package>.<Service>/<Method>; it draws each note as an
// <article> with its text in [data-memo-content]; it opens menus ([role=menu]), popovers and dialogs ([role=dialog],
// [role=alertdialog]); and it says what an action did in a short message in the "Notifications" region, or in an
// inline [role=alert] on the sign-in and sign-up pages. A step waits for the page's load, for the request an action
// sends to come back, and for those signals, never on the clock.

const { Before, After } = require('@cucumber/cucumber');
const webship = require('webship-js/tests/step-definitions/webship');

// The scenario that runs now: a failure's whole text is masked.
let current = null;

// The budgets of the waits: each is a ceiling, not a pause, and each comes from webship-js's waitBudget
// (WEBSHIP_WAIT_LOOKUP / _STEP / _PAGE, then worldParameters.timeouts.lookup / .step / .page, then 5 s / 10 s / 30 s),
// kept below the step timeout (45 s). `element`: what a step waits to see after an action; `request` and `page`: an
// answer of the server or a page; `lookup`: a short look (a notice that shows only sometimes, a call an action may not
// make, the settling of the page after an action).
const WAIT_KINDS = { lookup: 'lookup', element: 'step', step: 'step', request: 'page', page: 'page' };

/** The configured length (ms) of a wait of a kind ("lookup", "element", "request", "page"), for the World of the step. */
function wait(world, kind = 'element') {
  return webship.waitBudget(world, WAIT_KINDS[kind] || kind);
}

/**
 * Deprecated: use wait(world, kind), which reads worldParameters.timeouts too. Kept for 2.0.x: the same lengths from
 * WEBSHIP_WAIT_STEP / _PAGE and webship-js's defaults.
 */
const WAIT = {
  get element() { return wait(undefined, 'element'); },
  get request() { return wait(undefined, 'request'); },
  get page() { return wait(undefined, 'page'); },
};

// What a scenario names the things it makes: they are removed at its end.
const PREFIX = 'Webship test';

// Where the app keeps its session in the browser's local storage.
const TOKEN_KEY = 'memos_access_token';

// The visibility a person picks in the composer, and the word the note's badge says for it.
const VISIBILITY = {
  'only me': { badge: 'Private', api: 'PRIVATE', menu: 'Only me' },
  'signed-in users': { badge: 'Protected', api: 'PROTECTED', menu: 'Signed-in users' },
  everyone: { badge: 'Public', api: 'PUBLIC', menu: 'Everyone' },
};

// The tokens of the app's API, by handle, for the clean-up.
const tokens = new Map();

/** webship-js's failure, its whole message masked. */
function failure(page, message, options) {
  const e = webship.failure(page, message, options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** webship-js's friendly error (a mistake in the feature or the configuration), its whole message masked. */
function friendly(options) {
  const e = webship.friendly(options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** Every secret taken out of a text: the passwords of the registry and of the steps. */
function hide(world, text) {
  let out = String(text === undefined || text === null ? '' : text);
  for (const s of (world && world.amSecrets) || []) if (s && s.length >= 6) out = out.split(s).join('…');
  return out;
}

/** The app's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const address = (world.parameters && world.parameters.launchUrl) || '';
  if (!address) throw friendly({ message: 'No launch URL is set, so the app has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment.' });
  return String(address).replace(/\/+$/, '');
}

/** An address of the app: a path (with a leading slash) on the launch URL. */
function url(world, path) {
  return `${base(world)}${path && path.startsWith('/') ? path : `/${path || ''}`}`;
}

/** The pack's settings in worldParameters: `manager`, the handle of the administrator that puts settings back. */
function settings(world) {
  const p = world.parameters || {};
  return { manager: p.manager || 'administrator' };
}

/**
 * An account of the users registry (worldParameters.users) by its handle, with webship-js's resolveUser
 * (WEBSHIP_USER_<HANDLE>_USERNAME and _PASSWORD win; an unknown handle fails with the handles there are); its
 * password is noted as a secret. An account has `username` (it signs in with it; the handle by default) and
 * `password`.
 */
function resolveUser(world, handle) {
  const user = webship.resolveUser(world, handle);
  if (!user.password) throw friendly({ message: `The account "${handle}" of the users registry has no password.`, hint: 'Give it one in worldParameters.users.' });
  if (world.amSecrets && !world.amSecrets.includes(user.password)) world.amSecrets.push(user.password);
  return { handle: user.handle, username: user.username, password: user.password };
}

/**
 * Wait until fn() gives a truthy value, within the budget (ms; give wait(world, kind)), with webship-js's `eventually`.
 * Returns that value, or undefined when it did not come in time: the step then fails with what it read, in its own
 * words. (eventually reads an error of fn() as "not yet", so what it throws is the wait running out.) A budget of 0
 * reads once. A read must not wait for an element: it runs inside the wait.
 */
async function until(fn, budget = WAIT.element) {
  if (!(budget > 0)) {
    try { return await fn(); } catch (e) { return undefined; }
  }
  try {
    return await webship.eventually(undefined, fn, (value) => Boolean(value), { timeout: budget });
  } catch (e) {
    return undefined;
  }
}

/** A text with its white space folded. */
function fold(s) {
  return String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim();
}

/** Whether a text holds another, letter case and white space ignored. */
function holds(haystack, needle) {
  return fold(haystack).toLowerCase().includes(fold(needle).toLowerCase());
}

/** Whether two texts are the same, letter case and white space ignored. */
function same(a, b) {
  return fold(a).toLowerCase() === fold(b).toLowerCase();
}

/** A text made safe for a regular expression, its white space folded. */
function escaped(text) {
  return fold(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
}

/** A regular expression that matches a text exactly, white space folded (for Playwright's names). */
function exactly(text) {
  return new RegExp(`^\\s*${escaped(text)}\\s*$`, 'i');
}

/** A list of texts, quoted, for a message. */
function quoted(list) {
  const l = (list || []).filter((x) => x !== undefined && x !== null && x !== '');
  return l.length ? l.map((x) => `"${fold(x)}"`).join(', ') : 'none';
}

/** A visibility as a person names it ("Only me", "Signed-in users", "Everyone"); a friendly error for another. */
function visibility(name) {
  const v = VISIBILITY[fold(name).toLowerCase()];
  if (!v) throw friendly({ message: `"${name}" is not a visibility of a note.`, hint: 'Use "Only me", "Signed-in users" or "Everyone", as the visibility menu of the composer names them.' });
  return v;
}

/**
 * Wait until the page has loaded and the app has drawn its screen (the main area, or the sign-in form). The budget is
 * the page's (wait(world, 'page')); the page settles (webship-js's smartSettle) for at most the lookup length.
 */
async function settle(page, budget = WAIT.page, world) {
  try {
    await page.waitForLoadState('domcontentloaded', { timeout: budget });
  } catch (e) {
    if (!webship.isTimeout(e)) throw e;
  }
  await webship.smartSettle(page, wait(world, 'lookup'));
  const drawn = await until(() => page.evaluate(() => Boolean(document.querySelector('main, form, #signin-username'))), budget);
  if (!drawn) throw failure(page, 'The app kept drawing its first screen.', { hint: 'Open the address in a browser; the app may still be starting, or its scripts failed to load.' });
}

/**
 * Open an address of the app with webship-js's gotoUrl and wait until its page has settled. A load the app interrupts
 * with a navigation of its own (a redirect to the sign-in page) is not an error: the page then shows where the app
 * went, and the step checks what it shows (webship/webship-js#792).
 */
async function go(page, address, world) {
  try {
    await webship.gotoUrl(page, address);
  } catch (e) {
    if (!/interrupted by another navigation|net::ERR_ABORTED|NS_BINDING_ABORTED/i.test(String((e && e.message) || ''))) throw e;
  }
  await settle(page, wait(world, 'page'), world);
}

/** Whether a response is the answer of the app's server to a call of one of its methods (a name or a pattern). */
function isCall(method) {
  const re = method instanceof RegExp ? method : new RegExp(`/${method}$`);
  return (r) => r.request().method() === 'POST' && re.test(new URL(r.url()).pathname);
}

/**
 * Do something (a click, a key) and wait for the answer of the app's server to the call it makes (a method name such
 * as "CreateMemo", or a pattern), then for the page to settle. Returns the response, or null when none came back in
 * the budget.
 */
async function actAndAwait(page, action, method, budget = WAIT.request, world) {
  const [response] = await Promise.all([
    page.waitForResponse(isCall(method), { timeout: budget }).catch((e) => {
      if (webship.isTimeout(e)) return null;
      throw e;
    }),
    action(),
  ]);
  await webship.smartSettle(page, wait(world, 'lookup'));
  return response;
}

/** The account the page's session is, from the app's own "who am I" (null when it has no session). */
async function currentUser(world) {
  const page = world.page;
  if (!page.url().startsWith(base(world))) return null;
  return page.evaluate(async (key) => {
    const token = window.localStorage.getItem(key);
    if (!token) return null;
    const r = await fetch('/api/auth/me', { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
    if (!r || !r.ok) return null;
    const body = await r.json().catch(() => null);
    return body && body.user ? body.user.username : null;
  }, TOKEN_KEY).catch(() => null);
}

/** Drop the browser's session with the app: its stored token and its cookies. */
async function dropSession(world) {
  const page = world.page;
  if (page.url().startsWith(base(world))) {
    await page.evaluate(() => { for (const k of Object.keys(window.localStorage)) if (/token/i.test(k)) window.localStorage.removeItem(k); });
  }
  await page.context().clearCookies({ domain: new URL(base(world)).hostname });
  world.amSignedIn = '';
}

/** The messages the app showed since a mark (texts): its notifications and the inline alerts of its forms. */
async function notes(page, since = 0) {
  const list = await page.evaluate(() => (window.amNotes || []).slice()).catch(() => []);
  return list.slice(since);
}

/** The number of messages noted so far: a mark for notes(). */
async function mark(page) {
  return (await notes(page)).length;
}

/** The sign-in form's parts. */
function signInForm(page) {
  return {
    username: page.locator('#signin-username'),
    password: page.locator('#signin-password'),
    button: page.locator('form').getByRole('button', { name: exactly('Sign in') }),
  };
}

/** Fill in the sign-in form with a username and a password and send it; it waits for the answer, asserts nothing. */
async function submitSignIn(world, username, password) {
  const page = world.page;
  await dropSession(world);
  await go(page, url(world, '/auth'), world);
  const form = signInForm(page);
  if (!(await until(() => form.username.isVisible(), wait(world, 'page')))) {
    throw failure(page, 'The app shows no sign-in form.', { hint: 'Open /auth of the app in a browser; its scripts may have failed to load.' });
  }
  world.amNotesAt = await mark(page);
  await webship.fillLocator(page, form.username, username, 'Username');
  await webship.fillLocator(page, form.password, password, 'Password');
  await actAndAwait(page, () => webship.clickLocator(page, form.button, 'Sign in', { world }), 'SignIn', wait(world, 'element'), world);
  await until(async () => !new URL(page.url()).pathname.startsWith('/auth') || (await notes(page, world.amNotesAt)).length > 0, wait(world));
  await settle(page, wait(world, 'page'), world);
}

/**
 * Close the welcome guide a new account sees on its own timeline, if it shows (webship-js's ifShown, for the lookup
 * length). It is looked for once per account and scenario.
 */
async function closeWelcome(page, world) {
  if (world) {
    world.amWelcomeChecked = world.amWelcomeChecked || [];
    if (world.amWelcomeChecked.includes(world.amSignedIn)) return;
  }
  const guide = page.getByRole('dialog', { name: 'Welcome to Memos' }).or(page.locator('[role=dialog]').filter({ has: page.getByRole('button', { name: exactly('Skip') }) }));
  await webship.ifShown(guide, wait(world, 'lookup'), async (shown) => {
    await webship.clickLocator(page, shown.getByRole('button', { name: exactly('Skip') }), 'Skip', { world });
    await guide.first().waitFor({ state: 'hidden', timeout: wait(world) });
  });
  if (world) world.amWelcomeChecked.push(world.amSignedIn);
}

/** Sign in with an account of the users registry, through the sign-in form, unless the page's session is already it. */
async function signInAs(world, handle) {
  const page = world.page;
  const user = resolveUser(world, handle);
  if (world.amSignedIn === handle && (await currentUser(world)) === user.username) return;
  await submitSignIn(world, user.username, user.password);
  const who = await until(async () => {
    const me = await currentUser(world);
    return me === user.username ? me : '';
  }, wait(world));
  if (!who) {
    const said = (await notes(page, world.amNotesAt)).join(' ');
    throw failure(page, `The "${handle}" user could not sign in${said ? `: ${said}` : '.'}`, { hint: `Check its username and password in worldParameters.users; the build of the app makes the account "${user.username}".` });
  }
  world.amSignedIn = handle;
  if (!world.amUsed.includes(handle)) world.amUsed.push(handle);
  await closeWelcome(page, world);
}

/** The composer of a new note (the editor on top of the timeline), its parts. */
function composer(page) {
  const box = page.locator('main div:has(> div > .memo-editor-content)').filter({ has: page.getByRole('button', { name: exactly('Save') }) }).first();
  return {
    box,
    editor: box.locator('.memo-editor-root[contenteditable="true"]').first(),
    visibility: box.locator('button[aria-haspopup="menu"][title]').first(),
    add: box.getByRole('button', { name: exactly('Add') }),
    save: box.getByRole('button', { name: exactly('Save') }),
  };
}

/** Wait for the composer of the timeline; a failure says where the page is. */
async function needComposer(world) {
  const page = world.page;
  const c = composer(page);
  if (!(await until(() => c.editor.isVisible(), wait(world, 'page')))) {
    throw failure(page, 'The page shows no composer for a new note.', { hint: 'Sign in first and open the timeline ("When I go to the timeline"); a visitor cannot write.' });
  }
  await closeWelcome(page, world);
  return c;
}

/** The notes of the page: the <article> of each, with its text in [data-memo-content]. */
function cards(page) {
  return page.locator('main article').filter({ has: page.locator('[data-memo-content]') });
}

/** The texts of the notes of the page (their first line each), for a message. */
async function cardTexts(page) {
  return cards(page).evaluateAll((list) => list.map((a) => {
    const c = a.querySelector('[data-memo-content]');
    return ((c && c.innerText) || '').split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
  })).catch(() => []);
}

/** The note of the page whose text holds a text (the first one); null when none does within the budget (0: one read). */
async function findCard(page, text, budget = WAIT.element) {
  const found = await until(async () => {
    // One read of the texts there are now: it runs inside the wait.
    const texts = await cards(page).evaluateAll((list) => list.map((a) => {
      const c = a.querySelector('[data-memo-content]');
      return (c && c.innerText) || '';
    }));
    const i = texts.findIndex((t) => holds(t, text));
    return i >= 0 ? cards(page).nth(i) : null;
  }, budget);
  return found || null;
}

/** The note of the page whose text holds a text; a failure lists the notes the page shows. */
async function needCard(world, text) {
  const page = world.page;
  const card = await findCard(page, text, wait(world));
  if (!card) {
    throw failure(page, `No note on the page holds "${text}".`, { found: quoted(await cardTexts(page)), hint: 'Check the text (letter case does not matter) and that the note belongs to this list: the timeline shows the account\'s own notes, the archive its archived ones.' });
  }
  return card;
}

/** The place of a note among the page's articles: the note stays there while its edit form replaces its text. */
async function cardIndex(page, card) {
  return card.evaluate((a) => [...document.querySelectorAll('main article')].indexOf(a));
}

/** Open the "More" menu of a note and pick an item of it; returns the response of the call it makes, if one is named. */
async function noteAction(world, card, item, method) {
  const page = world.page;
  // The "More" button shows when the pointer is over the note, as a person reaches it.
  await card.hover({ timeout: wait(world, 'lookup') });
  await webship.clickLocator(page, card.getByRole('button', { name: exactly('More') }), 'More', { world });
  const entry = page.getByRole('menuitem', { name: exactly(item) });
  if (!(await until(() => entry.isVisible(), wait(world)))) {
    const offered = await page.locator('[role=menu] [role^=menuitem]').allTextContents();
    await page.keyboard.press('Escape');
    throw failure(page, `The menu of the note offers no "${item}".`, { found: quoted(offered), hint: 'A note offers Pin and Archive in the timeline, Restore and Delete in the archive; another account\'s note offers less.' });
  }
  if (!method) { await webship.clickLocator(page, entry, item, { world }); return null; }
  return actAndAwait(page, () => webship.clickLocator(page, entry, item, { world }), method, wait(world, 'request'), world);
}

/** Pick a visibility in an open composer or edit form (its visibility menu). */
async function pickVisibility(world, trigger, name) {
  const page = world.page;
  const v = visibility(name);
  await webship.clickLocator(page, trigger, 'visibility', { world });
  const item = page.getByRole('menuitemradio', { name: exactly(v.menu) });
  if (!(await until(() => item.isVisible(), wait(world)))) {
    await page.keyboard.press('Escape');
    throw failure(page, `The visibility menu offers no "${v.menu}".`, { hint: 'Open the composer first ("When I write the note ...").' });
  }
  await webship.clickLocator(page, item, v.menu, { world });
  await until(async () => same(await trigger.getAttribute('aria-label', { timeout: wait(world, 'lookup') }), v.menu), wait(world));
}

/** Type text into an editor of the app: each line with Enter between, the way a person types. */
async function typeInto(page, editor, text) {
  await editor.click();
  const lines = String(text).split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i]) await page.keyboard.type(lines[i]);
    if (i < lines.length - 1) await page.keyboard.press('Enter');
  }
}

/** Whether the composer writes plain text ("Markdown mode" of its Add menu, an account preference). */
async function markdownMode(page, c) {
  return /mbe-source-mode/.test((await c.editor.getAttribute('class')) || '');
}

/** Turn the composer's "Markdown mode" on or off (its Add menu); notes the first state so the scenario puts it back. */
async function setMarkdownMode(world, c, on) {
  const page = world.page;
  const now = await markdownMode(page, c);
  if (now === on) return;
  if (world.amMarkdownWas === undefined) world.amMarkdownWas = { handle: world.amSignedIn, on: now };
  await webship.clickLocator(page, c.add, 'Add', { world });
  const item = page.getByRole('menuitemcheckbox', { name: exactly('Markdown mode') });
  await item.waitFor({ state: 'visible', timeout: wait(world) });
  await webship.clickLocator(page, item, 'Markdown mode', { world });
  await until(async () => (await markdownMode(page, c)) === on, wait(world));
  await page.keyboard.press('Escape');
}

/** Write text in the composer of the timeline: as rich text, or as plain text that the app reads as markdown. */
async function writeNote(world, text, { markdown = false } = {}) {
  const page = world.page;
  const c = await needComposer(world);
  await setMarkdownMode(world, c, markdown);
  await typeInto(page, c.editor, text);
  world.amMade = true;
  return c;
}

/** Save the composer's note; fails when the app does not take it. */
async function saveNote(world) {
  const page = world.page;
  const c = await needComposer(world);
  if (await c.save.isDisabled().catch(() => false)) {
    const why = await c.box.innerText().catch(() => '');
    throw failure(page, 'The composer cannot save: its Save button is off.', { found: fold(why).slice(0, 160), hint: 'Write the note first ("When I write the note ..."); an empty note is not saved.' });
  }
  const at = await mark(page);
  const r = await actAndAwait(page, () => webship.clickLocator(page, c.save, 'Save', { world }), 'CreateMemo', wait(world, 'request'), world);
  if (!r || !r.ok()) {
    throw failure(page, `The app did not save the note${r ? ` (it answered ${r.status()})` : ' (no answer came back)'}.`, { found: quoted(await notes(page, at)), hint: 'Read the message on the page.' });
  }
  // Put the composer's mode back, as the account had it.
  if (world.amMarkdownWas && world.amMarkdownWas.handle === world.amSignedIn) {
    // Best effort: the After hook puts the account's mode back through the API too, so a miss here must not fail the save.
    await setMarkdownMode(world, composer(page), world.amMarkdownWas.on).catch(() => {});
    world.amMarkdownWas = undefined;
  }
  return r;
}

/** The address of a note's own page, from the link of its time. */
async function cardLink(card) {
  return card.locator('[data-slot="memo-header-meta"] a[href*="/memos/"]').last().getAttribute('href');
}

/** The visibility a note's badge says ("Private", "Protected" or "Public"). */
async function cardVisibility(card) {
  const labels = await card.locator('[data-slot="memo-header-actions"] button[aria-haspopup="dialog"]').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label') || ''));
  return labels.find((l) => /^(Private|Protected|Public)$/.test(l)) || 'Private';
}

/** Open the settings at a section of its menu ("My Account", "Preferences", "Member", "System", ...). */
async function openSettings(world, section) {
  const page = world.page;
  if (!new URL(page.url()).pathname.startsWith('/setting')) await go(page, url(world, '/setting'), world);
  const link = page.locator('aside a[href^="/setting#"]').filter({ hasText: exactly(section) });
  if (!(await until(() => link.first().isVisible(), wait(world, 'page')))) {
    const offered = await page.locator('aside a[href^="/setting#"]').allTextContents();
    throw failure(page, `The settings menu has no section "${section}".`, { found: quoted(offered), hint: 'The sections an administrator sees (Member, System, ...) are not in the menu of another account.' });
  }
  await webship.clickLocator(page, link.first(), section, { world });
  await settle(page, wait(world, 'page'), world);
  return link.first();
}

/** A client of its own for the app's API (no cookies, no browser session). */
async function client(world) {
  const { request } = require('playwright');
  return request.newContext({ baseURL: base(world), ignoreHTTPSErrors: true });
}

/** A call of the app's REST API with an account's token (signing it in once); returns { status, body }. */
async function api(world, handle, method, path, body) {
  const user = resolveUser(world, handle);
  const c = await client(world);
  try {
    const call = async (token) => {
      const r = await c.fetch(path, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, data: body === undefined ? undefined : body });
      let parsed = null;
      try { parsed = await r.json(); } catch (e) { parsed = null; }
      return { status: r.status(), body: parsed };
    };
    let token = tokens.get(handle);
    if (token) {
      const first = await call(token);
      if (first.status !== 401) return first;
    }
    const s = await c.post('/api/auth/signin', { data: { passwordCredentials: { username: user.username, password: user.password } } });
    if (!s.ok()) return { status: s.status(), body: null };
    token = (await s.json()).accessToken;
    tokens.set(handle, token);
    return await call(token);
  } finally {
    await c.dispose();
  }
}

/** The notes of an account (its own), through the API: the timeline's, or the archive's with state "ARCHIVED". */
async function apiNotes(world, handle, state) {
  const user = resolveUser(world, handle);
  const r = await api(world, handle, 'GET', `/api/memos?pageSize=500${state ? `&state=${state}` : ''}`);
  if (r.status !== 200) return [];
  return ((r.body && r.body.memos) || []).filter((m) => m.creator === `users/${user.username}`);
}

Before(async function () {
  current = this;
  this.amSecrets = [];
  this.amSignedIn = '';
  this.amUsed = [];
  this.amNotesAt = 0;
  this.amMade = false;
  this.amRestore = [];
  this.amMarkdownWas = undefined;
  // The app's messages stay a few seconds only: each page notes every one as it shows.
  if (this.page && !this.page.amNotesNoted) {
    this.page.amNotesNoted = true;
    await this.page.addInitScript(() => {
      window.amNotes = [];
      const seen = new WeakSet();
      const last = new WeakMap();
      const scan = () => {
        // The inline alerts of the forms, each once.
        for (const n of document.querySelectorAll('[role=alert]')) {
          if (seen.has(n)) continue;
          const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
          if (!t) continue;
          seen.add(n);
          window.amNotes.push(t);
        }
        // The notifications region: each new text it shows.
        for (const r of document.querySelectorAll('[role=region]')) {
          const t = (r.textContent || '').replace(/\s+/g, ' ').trim();
          if (t && t !== last.get(r)) window.amNotes.push(t);
          last.set(r, t);
        }
      };
      new MutationObserver(scan).observe(document, { childList: true, subtree: true, characterData: true });
    });
  }
});

// The clean-up is best effort: a call that fails here must not hide the scenario's own result, and the next run's
// clean-up takes what is left (every note named "Webship test ...").
After(async function () {
  // The settings a step changed, put back (last first).
  for (const restore of (this.amRestore || []).reverse()) await restore().catch(() => {});
  if (this.amMarkdownWas) {
    const was = this.amMarkdownWas;
    const name = `users/${resolveUser(this, was.handle).username}/settings/EDITOR`;
    await api(this, was.handle, 'PATCH', `/api/${name}?updateMask=source_mode`, { name, editorSetting: { sourceMode: was.on } }).catch(() => {});
  }
  if (!this.amMade) return;
  // Every note and comment named "Webship test ..." of each account the scenario used, live or archived.
  for (const handle of this.amUsed) {
    for (const state of [undefined, 'ARCHIVED']) {
      for (const m of await apiNotes(this, handle, state).catch(() => [])) {
        if (String(m.content || '').startsWith(PREFIX)) await api(this, handle, 'DELETE', `/api/${m.name}`).catch(() => {});
      }
    }
  }
});

module.exports = {
  WAIT, wait, PREFIX, TOKEN_KEY, VISIBILITY, failure, friendly, hide, base, url, settings, resolveUser, until, fold, holds, same,
  escaped, exactly, quoted, visibility, settle, go, isCall, actAndAwait, currentUser, dropSession, notes, mark,
  signInForm, submitSignIn, closeWelcome, signInAs, composer, needComposer, cards, cardTexts, findCard, needCard,
  cardIndex, noteAction, pickVisibility, typeInto, markdownMode, setMarkdownMode, writeNote, saveNote, cardLink, cardVisibility,
  openSettings, client, api, apiNotes,
};
