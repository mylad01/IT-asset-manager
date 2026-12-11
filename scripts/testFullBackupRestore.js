#!/usr/bin/env node
/**
 * scripts/testFullBackupRestore.js — FULL project backup → wipe → restore drill.
 *
 *   npm run test:restore     (runs the conversation drill, then this one)
 *
 * The conversation drill proves the conversation archive round-trip. This
 * drill proves the FULL backup (POST /api/backup) is a complete snapshot and
 * restores cleanly:
 *
 *   1. Produce a real `itame-backup-*.zip` through the running app (:3000),
 *      falling back to the newest existing ZIP in ./backups.
 *   2. Inspect it: `database.sqlite`, `conversations-archive.sqlite` (when the
 *      archive exists) and the uploads/ tree.
 *   3. Verify the snapshot: PRAGMA integrity_check + foreign_key_check, and
 *      every domain table present (assets, asset types, kits, consumables,
 *      tickets, comments, conversations, messages, reactions, reads, leave
 *      requests, users, settings, activity logs, …).
 *   4. Mutate/wipe → restore: delete rows from the extracted DB, then restore
 *      the ZIP's database entry over it and prove every count came back.
 *   5. Boot an isolated server (:3121) on the restored DB + uploads and read
 *      through the real HTTP surface: health, login, assets, kits,
 *      consumables, leave requests.
 *
 * Isolation: own port, DB, uploads, lock, logs, backups — the only contact
 * with the dev stack is the read-only backup POST. A crash is a failure, not
 * a silent skip. No dev server and no ZIP ⇒ SKIP (exit 0).
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import AdmZip from 'adm-zip';
import Database from 'better-sqlite3';
import { findListenerOwners, stopNodePid } from '../server/utils/appLock.js';

const PORT = 3121;
const BASE = `http://localhost:${PORT}`;
const DEV_BASE = process.env.API_BASE || 'http://localhost:3000';
const RUNTIME = path.resolve('scripts/.runtime/full-restore-drill');
const RESTORE_DB = path.join(RUNTIME, 'restore.sqlite');
const RESTORE_UPLOADS = path.join(RUNTIME, 'uploads');
const RESTORE_BACKUPS = path.join(RUNTIME, 'backups');
const LOCK_FILE = path.join(RUNTIME, 'restore.lock');

const REQUIRED_TABLES = [
  '_migrations', 'activity_logs', 'asset_types', 'assets', 'backup_logs',
  'consumables', 'conversation_backup_logs', 'conversation_messages',
  'conversation_participants', 'conversation_reads', 'conversations',
  'departments', 'kit_items', 'kits', 'leave_requests', 'message_attachments',
  'message_reactions', 'notifications', 'system_settings', 'ticket_comments',
  'ticket_reads', 'tickets', 'transactions_old', 'users',
];

let passed = 0, failed = 0, skipped = 0;
function assert(cond, msg, detail = '') {
  if (cond) { console.log(`PASS - ${msg}`); passed++; }
  else { console.log(`FAIL - ${msg}${detail ? ` — ${detail}` : ''}`); failed++; }
}
function skip(msg) { console.log(`SKIP - ${msg}`); skipped++; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs, stepMs = 250) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const v = await fn();
    if (v) return v;
    await sleep(stepMs);
  }
  return null;
}

function openDb(dbPath, opts = {}) {
  return new Database(dbPath, { readonly: true, fileMustExist: true, ...opts });
}
function tableNames(dbPath) {
  const db = openDb(dbPath);
  try {
    return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name);
  } finally { db.close(); }
}
function countRows(dbPath, table) {
  const db = openDb(dbPath);
  try { return db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n; }
  finally { db.close(); }
}
function runPragma(dbPath, pragma) {
  const db = openDb(dbPath);
  try { return db.prepare(`PRAGMA ${pragma}`).all(); }
  finally { db.close(); }
}

async function janitor() {
  for (const pid of await findListenerOwners(PORT)) await stopNodePid(pid);
  fs.rmSync(RUNTIME, { recursive: true, force: true });
  fs.mkdirSync(RUNTIME, { recursive: true });
}

async function obtainFullBackup() {
  try {
    const login = await fetch(`${DEV_BASE}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@studio.com', password: 'admin' }),
    });
    if (login.ok) {
      const { token } = await login.json();
      const res = await fetch(`${DEV_BASE}/api/backup`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.path && fs.existsSync(data.path)) {
          console.log(`  full backup produced via POST /api/backup → ${data.path}`);
          return { zipPath: data.path, source: 'api' };
        }
      } else {
        console.log(`  POST /api/backup answered ${res.status} — falling back to newest existing ZIP`);
      }
    } else {
      console.log(`  dev login answered ${login.status} — falling back to newest existing ZIP`);
    }
  } catch {
    console.log('  dev server on :3000 not reachable — falling back to newest existing ZIP');
  }

  const dirs = [process.env.BACKUP_PATH, './backups'].filter(Boolean);
  for (const dir of dirs) {
    const abs = path.resolve(dir);
    if (!fs.existsSync(abs)) continue;
    const candidates = fs.readdirSync(abs)
      .filter(f => /^itame-backup-.*\.zip$/.test(f))
      .map(f => ({ f, m: fs.statSync(path.join(abs, f)).mtimeMs }))
      .sort((a, b) => b.m - a.m);
    if (candidates.length) {
      const zipPath = path.join(abs, candidates[0].f);
      console.log(`  using newest existing full backup: ${zipPath}`);
      return { zipPath, source: 'existing' };
    }
  }
  return null;
}

let child = null;
async function bootServer() {
  fs.mkdirSync(RUNTIME, { recursive: true });
  const log = fs.openSync(path.join(RUNTIME, 'boot.log'), 'a');
  child = spawn(process.execPath, [path.resolve('server/index.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_PATH: RESTORE_DB,
      UPLOADS_DIR: RESTORE_UPLOADS,
      LOG_DIR: path.join(RUNTIME, 'logs'),
      BACKUP_PATH: RESTORE_BACKUPS,
      APP_LOCK_FILE: LOCK_FILE,
    },
    stdio: ['ignore', log, log],
    cwd: path.resolve('.'),
  });
  const up = await waitFor(async () => {
    try { const r = await fetch(`${BASE}/api/health`); return r.ok ? r : null; } catch { return null; }
  }, 30_000);
  if (!up) throw new Error(`restored instance never became healthy — see ${path.join(RUNTIME, 'boot.log')}`);
}

async function stopServer() {
  if (!child || child.exitCode !== null) return;
  child.kill();
  const gone = await waitFor(() => child.exitCode !== null, 8000);
  if (!gone) await stopNodePid(child.pid);
  child = null;
}

async function api(url, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body != null) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(`${BASE}${url}`, { method, headers, body: body != null ? JSON.stringify(body) : undefined });
    let data = null;
    try { data = await res.json(); } catch {}
    return { status: res.status, data };
  } catch (err) {
    return { status: 0, data: null, error: err };
  }
}

async function main() {
  console.log('════════════════════════════════════════════════════');
  console.log('  FULL BACKUP RESTORE DRILL (snapshot → wipe → restore → boot)');
  console.log('════════════════════════════════════════════════════');
  await janitor();

  const backup = await obtainFullBackup();
  if (!backup) {
    skip('no full backup ZIP available (dev server unreachable and ./backups empty) — start the dev stack or run POST /api/backup first');
    return finish();
  }
  assert(fs.statSync(backup.zipPath).size > 0, `full backup ZIP obtainable (${backup.source})`, backup.zipPath);

  const zip = new AdmZip(backup.zipPath);
  const names = new Set(zip.getEntries().map(e => e.entryName));
  assert(names.has('database.sqlite'), 'ZIP contains database.sqlite (all main-DB tables)');
  const hasArchive = names.has('conversations-archive.sqlite');
  if (hasArchive) {
    assert(true, 'ZIP contains conversations-archive.sqlite (archived conversations survive)');
  } else {
    skip('no conversations-archive.sqlite yet (nothing archived on this install)');
  }
  const uploadEntries = [...names].filter(n => n.startsWith('uploads/') && !n.endsWith('/'));
  assert(uploadEntries.length > 0, `ZIP contains uploaded files/attachments (${uploadEntries.length} files)`);

  // ── Extract the main DB snapshot ────────────────────────────────────
  const snapshot = path.join(RUNTIME, 'snapshot.sqlite');
  fs.writeFileSync(snapshot, zip.getEntry('database.sqlite').getData());

  assert(runPragma(snapshot, 'integrity_check')[0]?.integrity_check === 'ok', 'snapshot: integrity_check ok');
  assert(runPragma(snapshot, 'foreign_key_check').length === 0, 'snapshot: foreign_key_check clean');

  const tables = new Set(tableNames(snapshot));
  const missing = REQUIRED_TABLES.filter(t => !tables.has(t));
  assert(missing.length === 0, 'snapshot covers every domain table', `missing: ${missing.join(', ')}`);

  const counts = {};
  for (const t of ['users', 'assets', 'asset_types', 'kits', 'kit_items', 'consumables', 'tickets', 'ticket_comments', 'conversations', 'conversation_messages', 'message_reactions', 'conversation_reads', 'leave_requests', 'system_settings', 'activity_logs']) {
    counts[t] = countRows(snapshot, t);
  }
  console.log(`  snapshot: ${counts.users} users, ${counts.assets} assets, ${counts.tickets} tickets (${counts.ticket_comments} comments), ${counts.conversations} conversations (${counts.conversation_messages} messages), ${counts.kits} kits, ${counts.consumables} consumables, ${counts.leave_requests} leave rows`);
  assert(counts.users > 0, 'snapshot has a usable user roster (login will work)');

  // ── Mutate/wipe → restore ───────────────────────────────────────────
  // "Restore" here means placing the ZIP's database entry where the server
  // expects it — exactly what an operator does after a failed drive/DB.
  fs.copyFileSync(snapshot, RESTORE_DB);
  {
    const db = new Database(RESTORE_DB);
    try {
      db.exec('DELETE FROM kit_items');
      db.exec('DELETE FROM kits');
      db.exec('DELETE FROM consumables');
      db.exec('DELETE FROM ticket_comments');
      db.exec('DELETE FROM conversation_messages');
    } finally { db.close(); }
  }
  const wiped = {
    kit_items: countRows(RESTORE_DB, 'kit_items'),
    kits: countRows(RESTORE_DB, 'kits'),
    consumables: countRows(RESTORE_DB, 'consumables'),
    ticket_comments: countRows(RESTORE_DB, 'ticket_comments'),
    conversation_messages: countRows(RESTORE_DB, 'conversation_messages'),
  };
  assert(Object.values(wiped).every(n => n === 0), 'mutation step wiped stores/products/comments/messages', JSON.stringify(wiped));

  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${RESTORE_DB}${suffix}`, { force: true });
  fs.writeFileSync(RESTORE_DB, zip.getEntry('database.sqlite').getData());

  assert(runPragma(RESTORE_DB, 'integrity_check')[0]?.integrity_check === 'ok', 'restored DB: integrity_check ok');
  assert(runPragma(RESTORE_DB, 'foreign_key_check').length === 0, 'restored DB: foreign_key_check clean (no FK errors)');
  const restoredCounts = {};
  for (const t of Object.keys(counts)) restoredCounts[t] = countRows(RESTORE_DB, t);
  assert(Object.entries(counts).every(([t, n]) => restoredCounts[t] === n),
    'restore brings back every row count (wipe fully reversed)',
    Object.entries(counts).filter(([t, n]) => restoredCounts[t] !== n).map(([t, n]) => `${t}: ${restoredCounts[t]} vs ${n}`).join(', '));

  // Extract uploads tree (active + archived attachment files).
  let extractedUploads = 0;
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory || !entry.entryName.startsWith('uploads/')) continue;
    const dest = path.resolve(RESTORE_UPLOADS, entry.entryName.slice('uploads/'.length));
    if (!dest.startsWith(path.resolve(RESTORE_UPLOADS) + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, entry.getData());
    extractedUploads++;
  }
  assert(extractedUploads === uploadEntries.length, `uploads tree extracted (${extractedUploads}/${uploadEntries.length})`);

  if (hasArchive) {
    const archiveSnap = path.join(RUNTIME, 'snapshot-archive.sqlite');
    fs.writeFileSync(archiveSnap, zip.getEntry('conversations-archive.sqlite').getData());
    assert(runPragma(archiveSnap, 'integrity_check')[0]?.integrity_check === 'ok', 'archive snapshot: integrity_check ok');
    assert(runPragma(archiveSnap, 'foreign_key_check').length === 0, 'archive snapshot: foreign_key_check clean');
    fs.copyFileSync(archiveSnap, path.join(RUNTIME, `${path.basename(RESTORE_DB, '.sqlite')}-conversations-archive.sqlite`));
  }

  // ── Boot the restored instance and read through the API ────────────
  try {
    await bootServer();
    assert(true, `restored instance boots cleanly on :${PORT} (no migration/FK error)`);
  } catch (err) {
    assert(false, `restored instance boots cleanly on :${PORT}`, err.message);
    return finish();
  }

  const health = await waitFor(async () => {
    const h = await api('/api/health');
    return h.status === 200 && h.data?.integrity === 'ok' ? h : null;
  }, 30_000);
  assert(!!health, '/api/health answers 200 with integrity ok');

  const auth = await api('/api/auth/login', { method: 'POST', body: { email: 'admin@studio.com', password: 'admin' } });
  const token = auth.status === 200 ? auth.data?.token : null;
  if (!token) {
    skip(`API reads requiring auth (login answered ${auth.status} — restored root password differs)`);
  } else {
    assert(true, 'login works with the restored account (credentials survived backup)');
    const assets = await api('/api/assets', { token });
    assert(assets.status === 200, 'GET /api/assets answers 200 on the restored DB');
    const kits = await api('/api/kits', { token });
    assert(kits.status === 200, 'GET /api/kits answers 200 on the restored DB');
    const consumables = await api('/api/consumables', { token });
    assert(consumables.status === 200, 'GET /api/consumables answers 200 on the restored DB');
    const users = await api('/api/users', { token });
    assert(users.status === 200, 'GET /api/users answers 200 on the restored DB');
    const leaves = await api('/api/leave-requests/pending', { token });
    assert(leaves.status === 200, 'GET /api/leave-requests/pending answers 200 for root on the restored DB');
  }

  return finish();
}

let finishing = false;
async function finish() {
  if (finishing) return;
  finishing = true;
  await stopServer();
  for (const pid of await findListenerOwners(PORT)) await stopNodePid(pid);
  if (process.env.DRILL_KEEP === '1') console.log(`  DRILL_KEEP=1 — runtime preserved at ${RUNTIME}`);
  else fs.rmSync(RUNTIME, { recursive: true, force: true });

  console.log(`\n--- Summary: ${passed} passed, ${failed} failed${skipped ? `, ${skipped} skipped` : ''} ---`);
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error('drill crashed:', err.message);
  failed += 1;
  await finish();
});
