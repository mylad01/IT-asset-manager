#!/usr/bin/env node
/**
 * scripts/seedAll.js — one-command demo seed.
 *
 *   npm run seed:all
 *
 * Runs every seed script in dependency order (users → assets → tickets →
 * notifications → conversations → kits → consumables). Each child script
 * keeps its own safety guard (refuses when NODE_ENV=production or when the
 * dev API on :3000 is live), so `seed:all` is exactly as safe as running them
 * one by one. Stops at the first failure.
 *
 * A fresh database (after `npm run reset:db`) gets a complete demo: six login
 * accounts, ~50 assets, tickets with private notes, notifications, three
 * conversation threads (one internal note each), four kits and eight
 * consumables.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const STEPS = [
  ['Test users', 'scripts/seedTestUsers.js'],
  ['Bulk assets', 'scripts/generateBulkAssets.js'],
  ['Helpdesk tickets', 'scripts/seedTickets.js'],
  ['Notifications', 'scripts/seedNotifications.js'],
  ['Conversations', 'scripts/seedConversations.js'],
  ['Asset kits', 'scripts/seedKits.js'],
  ['Consumables', 'scripts/seedConsumables.js'],
];

console.log('══════════════════════════════════════════════════');
console.log('  SEED ALL — complete demo dataset');
console.log('══════════════════════════════════════════════════\n');

for (const [label, script] of STEPS) {
  console.log(`\n▶ ${label} (${script})`);
  const result = spawnSync(process.execPath, [path.join(ROOT, script)], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.error) {
    console.error(`\n❌ ${label} failed to start: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`\n❌ ${label} failed (exit ${result.status}). Stopping.`);
    process.exit(result.status ?? 1);
  }
}

console.log('\n══════════════════════════════════════════════════');
console.log('  SEED ALL COMPLETE');
console.log('══════════════════════════════════════════════════');
console.log('  Demo accounts:');
console.log('    admin   / admin         (Root Admin)');
console.log('    admin1  / 12345678      (IT Admin)');
console.log('    admin2  / 12345678      (IT Admin)');
console.log('    staff1  / 12345678      (Staff)');
console.log('    staff2  / 12345678      (Staff)');
console.log('    readonly / readonly1234 (Read-Only)');
console.log('\n  Start the app with: npm start\n');
