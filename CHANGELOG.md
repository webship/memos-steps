# Changelog

## 2.0.1 (2026-12-21)

- Every wait follows the webship-js steps standard (#3): its length comes from `waitBudget`
  (`worldParameters.timeouts`) instead of times written in the code, the waits for a value use webship-js's
  `eventually` instead of a loop with a pause, a page opens through `gotoUrl` (no retry loop), the welcome guide is
  closed with `ifShown`, the clicks of the helpers go through `clickLocator`, and an account comes from webship-js's
  `resolveUser` (`WEBSHIP_USER_<HANDLE>_USERNAME` and `_PASSWORD` now work). `WAIT` stays exported (deprecated; use
  `wait(world, kind)`). Every step phrase is unchanged.

## 2.0.0

- First release: steps for signing in (by handle or with the form, its refusal, who is signed in, signing out), the
  sign-up form's refusals and whether sign-up is open, the first administrator, writing a note (rich text or markdown,
  tags, who may read it, the default visibility, saving, the empty note refused), the timeline and the archive (a note
  by its text, its tags and the shapes of its markdown, its visibility, edit, pin and unpin, archive, restore, delete,
  tasks), finding notes (search, the tag filter, another account's notes, the public notes a visitor sees), a note's
  page with its comments, reactions and attachments, the account's settings (nickname, the password form's refusal, the
  default visibility), and the administrator's members and instance switches; a build script for a DDEV project with
  the release binary, the accounts and their made-up notes, features, must-fail checks and CI on Node.js 24 and 26.
