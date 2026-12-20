#!/usr/bin/env node
// The accounts, the test notes, the counts and the tidy-up of the test app, run
// next to the app (node site.mjs <command>), through the app's own REST API:
//
//   accounts add <file>     writes the accounts the file names and their
//                           made-up notes; the file holds {"password": "...",
//                           "accounts": [{"handle", "name", "role": "ADMIN" |
//                           "USER"}]}, may be read by its owner only, and is
//                           deleted once read. The first ADMIN of the file is
//                           the instance's first administrator: on a new
//                           instance it is made the way the first-admin page
//                           makes it; every other account is made by it.
//   accounts remove <file>  removes the USER accounts of the file (the same
//                           shape); the first administrator stays, since the
//                           instance needs one to be managed at all
//   counts <file>           prints what the app holds, one line each, to
//                           compare runs (the accounts, each account's memos
//                           and pinned memos, the instance's sign-up and
//                           public-access settings)
//   tidy <file>             removes what a stopped run may leave: memos and
//                           comments that start with "Webship test", and puts
//                           the settings the steps change back
//
// MEMOS_LOCAL_URL is where the app answers (default http://127.0.0.1:5230).
import { readFileSync, rmSync } from 'node:fs';

const API = (process.env.MEMOS_LOCAL_URL || 'http://127.0.0.1:5230').replace(/\/+$/, '');

// The made-up notes of each account: what the suite reads. A note is written once
// (found again by its first line); the suite never changes or removes them.
const NOTES = {
  administrator: [
    { content: 'Welcome to the team notes #announcement\n\nPlease keep your notes short and **tag** them.', visibility: 'PUBLIC', pinned: true },
    { content: 'Server checklist #ops\n\n- [x] Backups\n- [ ] Updates', visibility: 'PRIVATE' },
  ],
  user: [
    { content: 'Weekly plan #work\n\n1. Review the drafts\n2. Send the report', visibility: 'PROTECTED' },
    { content: 'Reading list #books\n\n- *The Art of Testing*\n- *Notes on Notes*', visibility: 'PUBLIC' },
    { content: 'Gift ideas #personal\n\nA scarf, a book, a plant.', visibility: 'PRIVATE' },
  ],
  user2: [
    { content: 'Team lunch on Friday #team', visibility: 'PROTECTED' },
  ],
};

function readSecretFile(file) {
  const raw = readFileSync(file, 'utf8');
  rmSync(file, { force: true });
  return JSON.parse(raw);
}

async function api(method, path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: response.status, ok: response.ok, data };
}

async function must(method, path, token, body) {
  const answer = await api(method, path, token, body);
  if (!answer.ok) {
    throw new Error(`${method} ${path} answered ${answer.status}: ${typeof answer.data === 'string' ? answer.data : JSON.stringify(answer.data)}`);
  }
  return answer.data;
}

async function signIn(username, password) {
  const answer = await api('POST', '/api/auth/signin', null, { passwordCredentials: { username, password } });
  return answer.ok ? answer.data.accessToken : null;
}

async function listUsers(token) {
  const data = await must('GET', '/api/users?pageSize=1000', token);
  return data.users || [];
}

async function listMemos(token, username, state) {
  const memos = [];
  let pageToken = '';
  do {
    const query = `pageSize=200${state ? `&state=${state}` : ''}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const data = await must('GET', `/api/memos?${query}`, token);
    memos.push(...(data.memos || []));
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return memos.filter((m) => m.creator === `users/${username}`);
}

async function writeNotes(token, handle) {
  const existing = await listMemos(token, handle);
  for (const note of NOTES[handle] || []) {
    const firstLine = note.content.split('\n')[0];
    if (existing.some((m) => m.content.split('\n')[0] === firstLine)) continue;
    const memo = await must('POST', '/api/memos', token, { content: note.content, visibility: note.visibility });
    if (note.pinned) {
      await must('PATCH', `/api/${memo.name}?updateMask=pinned`, token, { name: memo.name, pinned: true });
    }
  }
}

async function addAccounts(spec) {
  const admins = spec.accounts.filter((a) => a.role === 'ADMIN');
  if (!admins.length) throw new Error('The accounts file names no ADMIN account.');
  const first = admins[0];
  let token = await signIn(first.handle, spec.password);
  if (!token) {
    // A new instance: the first account is its administrator (the first-admin page's own call).
    const made = await api('POST', '/api/users', null, { username: first.handle, password: spec.password, displayName: first.name });
    if (!made.ok) {
      throw new Error(`The first administrator "${first.handle}" could not be made (${made.status}): the instance already has accounts, and this one does not sign in with the password given.`);
    }
    token = await signIn(first.handle, spec.password);
    // A new instance started with an instance URL is made public (the app keeps that from its older releases):
    // the test app starts private, the app's own default, and a scenario turns public access on when it needs it.
    await must('PATCH', '/api/instance/settings/ACCESS', token, { name: 'instance/settings/ACCESS', accessSetting: { accessMode: 'INSTANCE_ACCESS_MODE_PRIVATE' } });
    console.log(`account ${first.handle} written (first administrator)`);
  } else {
    console.log(`account ${first.handle} kept (first administrator)`);
  }
  const users = await listUsers(token);
  for (const account of spec.accounts.slice(1)) {
    const found = users.find((u) => u.username === account.handle);
    const body = { username: account.handle, password: spec.password, displayName: account.name, role: account.role };
    if (found) {
      await must('PATCH', `/api/${found.name}?updateMask=password,display_name,role,state`, token, { ...body, name: found.name, state: 'NORMAL' });
    } else {
      await must('POST', '/api/users', token, body);
    }
    console.log(`account ${account.handle} written`);
  }
  for (const account of spec.accounts) {
    const own = account.handle === first.handle ? token : await signIn(account.handle, spec.password);
    await writeNotes(own, account.handle);
  }
}

async function removeAccounts(spec) {
  const first = spec.accounts.find((a) => a.role === 'ADMIN');
  const token = await signIn(first.handle, spec.password);
  if (!token) throw new Error(`"${first.handle}" does not sign in: nothing removed.`);
  const users = await listUsers(token);
  for (const account of spec.accounts) {
    if (account.handle === first.handle) {
      console.log(`account ${account.handle} kept (first administrator)`);
      continue;
    }
    const found = users.find((u) => u.username === account.handle);
    if (!found) { console.log(`account ${account.handle} absent`); continue; }
    await must('DELETE', `/api/${found.name}`, token);
    console.log(`account ${account.handle} removed`);
  }
}

async function counts(spec) {
  const first = spec.accounts.find((a) => a.role === 'ADMIN');
  const token = await signIn(first.handle, spec.password);
  if (!token) throw new Error(`"${first.handle}" does not sign in.`);
  const users = await listUsers(token);
  for (const u of users.sort((a, b) => a.username.localeCompare(b.username))) {
    console.log(`account ${u.username} ${u.role} ${u.state}`);
  }
  for (const account of spec.accounts) {
    if (!users.some((u) => u.username === account.handle)) continue;
    const own = account.handle === first.handle ? token : await signIn(account.handle, spec.password);
    if (!own) { console.log(`notes ${account.handle} (does not sign in)`); continue; }
    const normal = await listMemos(own, account.handle);
    const archived = await listMemos(own, account.handle, 'ARCHIVED');
    const reactions = normal.reduce((n, m) => n + (m.reactions || []).length, 0);
    console.log(`notes ${account.handle} ${normal.filter((m) => !m.parent).length} comments ${normal.filter((m) => m.parent).length} archived ${archived.length} pinned ${normal.filter((m) => m.pinned).length} reactions ${reactions}`);
    const settings = await api('GET', `/api/users/${account.handle}/settings/GENERAL`, own);
    if (settings.ok) console.log(`setting ${account.handle} visibility ${settings.data.generalSetting?.memoVisibility || ''}`);
  }
  const general = await must('GET', '/api/instance/settings/GENERAL', token);
  const access = await api('GET', '/api/instance/settings/ACCESS', token);
  console.log(`instance registration ${general.generalSetting?.disallowUserRegistration ? 'closed' : 'open'}`);
  if (access.ok) console.log(`instance access ${access.data.accessSetting?.accessMode || ''}`);
}

async function tidy(spec) {
  for (const account of spec.accounts) {
    const own = await signIn(account.handle, spec.password);
    if (!own) continue;
    for (const state of [undefined, 'ARCHIVED']) {
      for (const memo of await listMemos(own, account.handle, state)) {
        if (!memo.content.startsWith('Webship test')) continue;
        const gone = await api('DELETE', `/api/${memo.name}`, own);
        if (gone.ok || gone.status === 404) console.log(`memo ${memo.name} removed`);
      }
    }
  }
}

const [command, sub, file] = process.argv.slice(2);
const specFile = command === 'accounts' ? file : sub;
try {
  if (!specFile) throw new Error('Usage: site.mjs accounts add|remove <file> | counts <file> | tidy <file>');
  const spec = readSecretFile(specFile);
  if (command === 'accounts' && sub === 'add') await addAccounts(spec);
  else if (command === 'accounts' && sub === 'remove') await removeAccounts(spec);
  else if (command === 'counts') await counts(spec);
  else if (command === 'tidy') await tidy(spec);
  else throw new Error(`Unknown command: ${command} ${sub || ''}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
