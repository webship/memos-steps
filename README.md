<p align="center"><img src="https://raw.githubusercontent.com/webship/memos-steps/2.0.x/assets/logo.svg" alt="Memos logo" width="128"></p>

# memos-steps

[![Test](https://github.com/webship/memos-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/memos-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/memos-steps) · [GitHub](https://github.com/webship/memos-steps) · [Issues](https://github.com/webship/memos-steps/issues) · [Changelog](https://github.com/webship/memos-steps/blob/2.0.x/CHANGELOG.md) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing Memos, the open-source, self-hosted notes app, with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what a person does in the app, and what its administrator does:

- **signing in**: an account of the users registry by its handle, the sign-in form and its refusals, who the session
  is, signing out; the sign-up form's refusals and whether sign-up is open; the first administrator of the instance;
- **writing a note**: the composer as rich text or as markdown, tags, who may read it (only me, signed-in users,
  everyone), the default the account set, saving, and the empty note it refuses;
- **keeping the timeline in order**: a note by its text, its tags and the shapes of its markdown (headings, bold,
  italic, tasks, quotes, code, links), edit, pin and unpin, archive, restore, delete with its confirmation, ticking a
  task;
- **finding notes**: the search, the tags of the sidebar and the tag filter, another account's notes (what the session
  may read of them), and the public notes a visitor sees;
- **comments, reactions and attachments**: a note's page, a comment on it, a reaction (an emoji by its name) and taking
  it back, a file added to a note, and the Attachments page;
- **settings**: the account's nickname, its password form's refusal, the default visibility of its notes; the
  administrator's members, the new-member form's refusal, and the instance's switches (public access, sign-up, ...).

The app is a single-page application. It keeps the session in the browser's local storage and a refresh cookie, talks
to its server with one POST request per action, and says what an action did in a short message. Every step waits for
the page's load, for the request an action sends to come back, and for what it looks for. No step waits on the clock.
Each wait has a ceiling from webship-js's `waitBudget`: `worldParameters.timeouts.lookup` (5 s by default) for a short
look, `timeouts.step` (10 s) for what a step waits to see, `timeouts.page` (30 s) for a page or an answer of the server;
`WEBSHIP_WAIT_LOOKUP`, `_STEP` and `_PAGE` win. An account may also come from `WEBSHIP_USER_<HANDLE>_USERNAME` and
`_PASSWORD`.

What a scenario makes is removed at its end, even when it fails, through the app's own REST API with the accounts it
used: every note and comment whose text starts with "Webship test", live or archived, and every reaction it gave. A
setting a step changes (a nickname, a default visibility, an instance switch, the composer's markdown mode) is put back.

No step phrase names the app: a scenario reads `When I post the note "Webship test hello #team" for "Everyone"` and
`Then the note "Weekly plan" should have the reaction "thumbs up" from "user2"`. A step says "note" for what the app
calls a memo.

Memos is under the MIT licence; the pack only runs its release binary, and none of its code is in this repository.

CI builds a real app with [DDEV](https://ddev.com) on the runner (the release binary of Memos 26.11.3, checked against
the release's checksums, with the accounts and the made-up notes of the suite), runs the whole suite against it twice on
every push and pull request, checks after each run that the app holds what it held before, then runs the assertions that
must fail. See [The test app](#the-test-app) and [`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by signing in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "user" user` | Signs in as an account of the users registry, by its handle, through the sign-in form (nothing when the session is already it) |
| `When I log in with the "user2" user` | Fills and sends the sign-in form, and asserts nothing: for scenarios about signing in itself |
| `When I log in as "user" with the password "…"` | The sign-in form with a username and a password as typed |
| `Given I am not logged in` | The browser forgets the app's session (its token and cookies): a visitor |
| `Then I should be logged in as "user"` / `Then I should not be logged in` | The app's own "who am I" knows the session as that account, or none |
| `When I log out` | The account menu at the foot of the sidebar, and its "Sign out" |
| `Then the login should be refused with "Incorrect username or password"` | The form refused what it was sent |

```gherkin
Scenario: Signing in through the form, then signing out
  Given I am not logged in
  When I log in with the "user2" user
  Then I should be logged in as "user2"
  When I log out
  Then I should not be logged in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The app runs
in one container capped at 1 GB; it takes about 60 MB.

**1. The app.** Either way makes the same app: Memos 26.11.3 with its data in SQLite, the accounts `administrator` (the
instance's first account, an Admin), `user` and `user2` (Users), and a few made-up notes for each (see
[The test app](#the-test-app)).

The pack's own build script (the one CI runs) makes it in a DDEV project; its accounts have the password `dD.123123ddd`:

```bash
git clone https://github.com/webship/memos-steps.git
SITE_DIR="$PWD/memos-app" memos-steps/.github/scripts/build-ddev-site.sh
```

The app answers at `https://memossteps.ddev.site`.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for
this app builds the same app in a sites folder and wires this pack into the testing setup of the site. Its accounts are
the same three, with the workspace's shared password. A new workspace has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-memos --with-needs
bash core/scripts/plugins.sh --activate memos --with-needs
bash core/scripts/plugins.sh --install memos
bash dev/cmd-memos-project.sh memossite --install --add-users
bash dev/cmd-tools-testing.sh memossite --run
```

That app answers at `https://memossite.ddev.site`.

**2. A test project.**

```bash
mkdir notes-tests && cd notes-tests
npm init -y
npm install --save-dev webship-js @webship-js/memos-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/memos-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  // The app asks its server who is signed in on every page: the browser logs the answer of a page without a session
  // (401) as "Failed to load resource", and a refused sign-in or sign-up the same way, then the app ("ConnectError").
  // Those are left out; scenarios about a refusal carry @js-off too.
  javascript: { mode: 'warn', levels: ['error'], ignore: 'status of 401|ConnectError: \\[(unauthenticated|invalid_argument|already_exists)\\]' },
  launchUrl: process.env.LAUNCH_URL || 'https://memossteps.ddev.site',
  // The administrator that puts the instance's settings back after a scenario changed them.
  manager: 'administrator',
  users: {
    administrator: { username: 'administrator', password: process.env.CMS_ADMINISTRATOR_PASSWORD || 'dD.123123ddd' },
    user: { username: 'user', password: process.env.CMS_USER_PASSWORD || 'dD.123123ddd' },
    user2: { username: 'user2', password: process.env.CMS_USER2_PASSWORD || 'dD.123123ddd' },
  },
  // The ceilings of the waits, in ms (webship-js's waitBudget; WEBSHIP_WAIT_LOOKUP, _STEP and _PAGE win).
  timeouts: { lookup: 5000, step: 10000, page: 30000 },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in `node_modules/@webship-js/memos-steps/tests/features/`,
with the file the attachments scenario adds in `tests/fixtures/`) into your `tests/`, or write one:

```gherkin
Feature: My notes
  Scenario: A note for the team, pinned
    Given I am a logged in user with the "user" user
    And I go to the timeline
    When I post the note "Webship test stand-up at ten #team" for "Signed-in users"
    And I pin the note "Webship test stand-up at ten"
    Then the note "Webship test stand-up at ten" should be pinned
    And the note "Webship test stand-up at ten" should be visible to "Signed-in users"
    And the note "Webship test stand-up at ten" should show the tag "#team"
```

**5. Run.** Set `LAUNCH_URL` to the app's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://memossteps.ddev.site npx cucumber-js
LAUNCH_URL=https://memossite.ddev.site npx cucumber-js        # the Workspace's app
npx cucumber-js tests/features/my-notes.feature                # one feature
```

## Install

```bash
npm install --save-dev webship-js @webship-js/memos-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-memos`](https://github.com/webship/workspace-memos) plugin builds an app and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-memos#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### Signing up and the first administrator

| Step | What it does |
| --- | --- |
| `When I try to sign up as "user" with the password "…"` | The sign-up form, as a visitor: for its refusals only (a sign-up that makes an account fails the step) |
| `Then the sign-up should be refused with "username is already in use"` | The form's refusal |
| `Then the sign-up page should be open` / `closed` | A visitor sees the sign-up form, or is sent to sign in with "New accounts are disabled" |
| `Then the first administrator should be set up` | The page that makes the first account ("Set up your instance") is gone |

### Writing a note

| Step | What it does |
| --- | --- |
| `When I write the note "Webship test …"` | Types into the composer as rich text: "#word" becomes a tag, `**bold**` and the like take their shape |
| `When I write the note:` (a doc string) | Types the lines as markdown (the composer's "Markdown mode", put back afterwards) |
| `When I set the visibility of the note to "Everyone"` | The composer's visibility menu: "Only me", "Signed-in users" or "Everyone" |
| `When I save the note` | "Save", and the app's answer |
| `When I post the note "Webship test …"` / `… for "Signed-in users"` | Write and save in one step |
| `Then a new note should start as "Only me"` | The visibility the composer starts with (the account's default) |
| `Then an empty note should not be saved` | "Save" is off, with "Content, attachment, or file required" |

### The timeline and the archive

| Step | What it does |
| --- | --- |
| `When I go to the timeline` / `When I go to the archive` | The account's own notes, or its archived ones |
| `Then I should see the note "Weekly plan"` / `should not see` | A note of the page by its text |
| `Then I should see 3 notes` | How many notes the page shows |
| `Then the note "…" should show the tag "#work"` | A tag of the note's text |
| `Then the note "…" should show "Agenda" as a heading` | bold, italic, a heading, a quote, code, a task, a link, a list item |
| `Then the note "…" should be visible to "Everyone"` | The note's visibility badge |
| `When I edit the note "…" to read "Webship test …"` | "Edit", the whole text replaced, "Update" |
| `When I change the visibility of the note "…" to "Only me"` | The edit form's visibility menu, "Update" |
| `When I pin the note "…"` / `unpin` · `Then the note "…" should be pinned` / `should not be pinned` | "Pin" and "Unpin", and the "Pinned" mark |
| `Then the note "…" should be the first note` | The first of the list (where a pinned note goes) |
| `When I archive the note "…"` / `When I restore the note "…"` · `Then the note "…" should be in the archive` / `should not be` | "Archive" in the timeline, "Restore" in the archive |
| `When I delete the note "…"` | "Delete", and "Delete" in the dialog that asks |
| `When I tick the task "call home" of the note "…"` / `untick` · `Then the task "…" of the note "…" should be done` / `open` | A task's checkbox; the app saves at once |

### Finding notes

| Step | What it does |
| --- | --- |
| `When I search the notes for "plan"` | The sidebar's Search, the text, Enter |
| `When I filter the notes by the tag "#books"` | The tag in the sidebar's list (or in a note) |
| `Then the notes should be filtered by "plan"` / `When I clear the note filters` | The filter bar over the notes, and its "Remove filter" |
| `Then the tag "#books" should be listed with 1 note` | The sidebar's tags and their counts |
| `When I go to the notes of "user"` | Another account's notes, as far as the session may read them |
| `When I go to the public notes` | The notes for "Everyone", as a visitor sees them (when the instance lets visitors in) |

### A note's page, comments, reactions and attachments

| Step | What it does |
| --- | --- |
| `When I open the note "…"` | The note's own page (the link of its time) |
| `When I comment "Webship test …" on the note "…"` | "Write a comment", the text, "Comment" |
| `Then the note "…" should have the comment "…"` / `should have 1 comment` | The comments under "Comments" on the note's page |
| `When I react with "thumbs up" to the note "…"` | "Add reaction", the emoji by the name the picker gives it |
| `When I take back my reaction "thumbs up" to the note "…"` | The pressed reaction, pressed again |
| `Then the note "…" should have the reaction "thumbs up" from "user2"` / `should not have` | A reaction and the accounts that gave it |
| `When I attach the file "tests/fixtures/webship-test-note.txt" to the note` | The composer's "Add attachment"; the file is uploaded with the note |
| `Then the note "…" should have the attachment "webship-test-note.txt"` | The file's link on the note |
| `When I go to the attachments` · `Then the attachments should list "…"` / `should not list` | The Attachments page |

### Settings

| Step | What it does |
| --- | --- |
| `When I go to the settings section "Preferences"` | A section of the settings menu |
| `Then the settings should offer the section "Member"` / `should not offer` | An account that is not an administrator has no Member or System |
| `When I change my nickname to "Webship test …"` · `Then my nickname should be "…"` | My Account, "Edit", Nickname (put back afterwards) |
| `When I try to change my password to "…" and "…"` · `Then the password change should be refused with "match"` | Two passwords that differ, refused (two that are the same are refused by the step) |
| `When I set the default visibility of my notes to "Everyone"` | Preferences, "Default memo visibility" (put back afterwards) |
| `Then the member "user" should be listed as "User" and "Active"` | The Member section's list: role and state |
| `When I try to add the member "user" with the password "…"` · `Then the new member should be refused with "…"` | The new-member form, for its refusals only |
| `When I turn on "Allow public access" in the system settings` / `off` · `Then "…" should be on in the system settings` | A switch of the System section, saved (put back afterwards) |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes one. The sign-up, the
  new-member and the password forms are tested through their refusals only, and their steps fail when a form succeeds.
- **What a scenario makes, it removes**, at its end and even when it fails: a note or comment it writes must start
  with "Webship test" (the steps refuse another text). Its reactions are taken back, the settings it changed are put
  back.
- **The test data is read, never changed**: a scenario that edits, pins, archives or deletes a note posts one of its
  own first. Comments and reactions on the made-up notes are removed after the scenario.

## What the app does that a suite meets

- Each note is an `<article>` of the page, its text in `[data-memo-content]`; a step finds a note by its text.
- A note's "Add reaction" button shows only while the note is hovered or focused; the step hovers it first.
- The visibility badge of a note names "Protected" or "Public"; a note for "Only me" has none (the steps read it as
  "Only me").
- The timeline of an account shows its own notes only; another account's notes are at `/?creator=<username>`, with
  what the session may read of them. A visitor sees the public notes at `/explore` only when the administrator turned
  on "Allow public access".
- "Markdown mode" of the composer is an account setting, kept on the server; the markdown step turns it on and back.
- The welcome guide opens for an account with no notes, younger than a week; the build gives each account notes, and
  the sign-in step closes the guide if it shows.
- The browser logs the refusals a suite tests and the "who am I" of a page without a session; see the `ignore` of
  `cucumber.js` above.
- The instance limits failed sign-ins per address and per account (successful ones are not counted).

## Users and roles

The app has two roles: an Admin manages the members and the instance's settings; a User writes and reads notes.

| User | Role | What it can do |
| --- | --- | --- |
| `administrator` | Admin (the instance's first account) | Everything a User can, plus Member, System and the other instance settings |
| `user` | User | Its own notes; reads another account's notes for "Signed-in users" and "Everyone" |
| `user2` | User | The same: the second account, so a scenario shows what one may read of the other's notes |

## Test users

| Handle | Role | Used for |
| --- | --- | --- |
| `administrator` | Admin | the members, the instance's switches, putting the instance's settings back |
| `user` | User | writing, the timeline, search, settings |
| `user2` | User | comments and reactions on another account's notes, and what it may read of them |

## The test app

[`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes it in a DDEV project (`generic`, no
database container: the app keeps its data in a SQLite file of its own):

1. the release binary of Memos for the container's architecture, from the project's GitHub releases, checked against
   the release's `checksums.txt`, served as a daemon of the web container on port 5230 (the router sends the project's
   address to it);
2. the accounts and their notes, by the site script ([`site/bin/site.mjs`](site/bin/site.mjs)) through the app's REST
   API: `administrator` the way the first-admin page makes the first account, `user` and `user2` by it; then a few
   made-up notes for each:

| Account | Note | Visible to |
| --- | --- | --- |
| `administrator` | "Welcome to the team notes #announcement" (pinned) | Everyone |
| `administrator` | "Server checklist #ops" | Only me |
| `user` | "Weekly plan #work" | Signed-in users |
| `user` | "Reading list #books" | Everyone |
| `user` | "Gift ideas #personal" | Only me |
| `user2` | "Team lunch on Friday #team" | Signed-in users |

The site script reads the password from a file only its owner may read, and deletes it; the password never goes on a
command line of the host. `COUNTS_ONLY=1` prints what the app holds (the accounts, each account's notes, comments,
archived and pinned notes and reactions, its default visibility, and the instance's sign-up and access settings);
`ACCOUNTS_ONLY=1` writes the accounts and their notes again, `REMOVE_ACCOUNTS=1` removes `user` and `user2` (the first
administrator stays: the instance needs one), and `TIDY_ONLY=1` removes what a stopped run may leave.

## Learned from the app's own tests

The app's own tests (the `web/tests` of the usememos/memos repository, MIT, at release 26.11.3) gave the flows and the
signals the steps use: the sign-in and sign-up pages and their refusals, the memo action menu (pin, archive, restore,
delete), the visibility menu, the comment section, the reaction picker and its emoji names, the search and the tag
filter, the member and system settings. The pack's code is its own.

## The assertions that must fail

[`tests/must-fail/assertions.feature`](tests/must-fail/assertions.feature) asserts what the app is not (a session that
is not there, a refusal that does not come, a note the page does not show, a tag, a shape, a visibility, a pin, a
comment, a reaction or a member that is not so, a switch that is not on …). `npm run test:must-fail` runs them and
checks that each one fails with its message and a hint, so a step that would pass anywhere is caught.

## Logo

The logo is the app's own mark (`web/public/favicon.svg` of the usememos/memos repository, MIT, at release 26.11.3);
Simple Icons has no icon for it. Memos and its logo belong to their owners; the logo is shown only to name the software
the pack tests, and is not covered by the pack's licence.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE).
