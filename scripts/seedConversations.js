import connectionManager from '../server/db/connection.js';
import { runMigrations } from '../server/db/migrations/umzug-instance.js';

// ── Safety guard ────────────────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  console.error('\n❌  Refusing to seed demo conversations in production!');
  console.error('    Set NODE_ENV=development or omit it to run this script.\n');
  process.exit(1);
}

// Shared live-API guard: never race the dev API on its own DB.
{
  const { refuseIfDevApiLive } = await import('../server/utils/liveApiGuard.js');
  const verdict = await refuseIfDevApiLive('seedConversations');
  if (verdict.refused) process.exit(1);
}

/**
 * Seed Demo Conversations
 *
 * Creates three realistic, idempotent conversation threads with participants,
 * messages, reactions and read receipts. Each thread contains at least one
 * INTERNAL admin note (is_internal = 1), so the "two-way private notes"
 * behaviour is visible immediately after a fresh demo seed:
 *   - IT Admins (admin, admin1, admin2) see the internal notes.
 *   - Staff and Read-Only never receive them from the API.
 *
 * Run: node scripts/seedConversations.js   (npm run seed:conversations)
 */

const THREADS = [
  {
    title: 'Studio Floor — Week 32',
    creators: ['admin1', 'staff1', 'staff2', 'admin2'],
    messages: [
      { user: 'admin1', text: 'Morning all — Stage B is reserved for the client review from 10:00.', minutesAgo: 240 },
      { user: 'staff1', text: 'Thanks. The Sony monitor in Stage B needs a quick calibration before that.', minutesAgo: 232 },
      { user: 'admin2', text: 'Calibration session is booked for 09:15. Please keep the monitor on and warm.', minutesAgo: 225 },
      { user: 'admin1', text: 'Internal: the spare BVM-HX310 stays in storage until the review is over.', minutesAgo: 210, internal: true },
      { user: 'staff2', text: 'Understood. I will move the light stands out of the stage before 09:00.', minutesAgo: 200 },
    ],
  },
  {
    title: 'Render Farm Maintenance Window',
    creators: ['admin2', 'admin1', 'staff2'],
    messages: [
      { user: 'admin2', text: 'Render farm nodes 4–7 go down tonight at 22:00 for switch firmware.', minutesAgo: 320 },
      { user: 'staff2', text: 'Will jobs in the queue pause or fail? We have a delivery at 09:00 tomorrow.', minutesAgo: 312 },
      { user: 'admin1', text: 'Queued jobs will pause and resume automatically. Do not resubmit them.', minutesAgo: 305 },
      { user: 'admin2', text: 'Internal: node 7 has a failing PSU — swap it before the firmware update.', minutesAgo: 300, internal: true },
      { user: 'staff2', text: 'Good to know, thank you. I will keep an eye on the queue.', minutesAgo: 290 },
    ],
  },
  {
    title: 'Camera Package Handover',
    creators: ['admin1', 'staff1'],
    messages: [
      { user: 'staff1', text: 'The Alexa Mini LF package is back from the shoot. Everything is accounted for.', minutesAgo: 120 },
      { user: 'admin1', text: 'Thanks. Please leave it in the storage room so I can check the PL mount.', minutesAgo: 112 },
      { user: 'admin1', text: 'Internal: the mount has play again — book the ARRI service and note it on the asset.', minutesAgo: 108, internal: true },
      { user: 'staff1', text: 'It is on the shelf, labelled for inspection.', minutesAgo: 100 },
    ],
  },
];

async function seedConversations() {
  const db = await connectionManager.connect();
  console.log('Connected to database.\n');

  await runMigrations(db);
  console.log('Migrations applied.\n');

  const users = await db.all('SELECT id, name, role, is_root FROM users');
  if (users.length === 0) {
    console.error('❌ No users found. Run `npm run seed:users` first.');
    await connectionManager.close();
    process.exit(1);
  }
  const byName = Object.fromEntries(users.map(u => [u.name, u]));
  const fallbackCreator = users.find(u => u.role === 'IT Admin') || users[0];
  // The root admin joins every demo thread: it keeps the oversight view
  // useful and mirrors the ticket-linked conversations, which always add
  // the root account to the roster.
  const rootUser = users.find(u => Number(u.is_root) === 1);

  let conversationsCreated = 0;
  let messagesCreated = 0;
  let reactionsCreated = 0;
  let skipped = 0;

  for (const thread of THREADS) {
    const existing = await db.get('SELECT id FROM conversations WHERE title = ?', [thread.title]);
    if (existing) {
      if (rootUser) {
        await db.run(
          "INSERT OR IGNORE INTO conversation_participants (conversation_id, user_id, role, joined_at) VALUES (?, ?, 'admin', datetime('now'))",
          [existing.id, rootUser.id]
        );
      }
      skipped++;
      console.log(`  • Skipped existing thread "${thread.title}" (root membership ensured)`);
      continue;
    }

    const participantIds = [...new Set(thread.creators.map(n => byName[n]?.id).filter(Boolean))];
    const creator = byName[thread.creators[0]] || fallbackCreator;
    if (!participantIds.includes(creator.id)) participantIds.push(creator.id);
    if (rootUser && !participantIds.includes(rootUser.id)) participantIds.push(rootUser.id);

    await db.run(
      "INSERT INTO conversations (title, type, ticket_id, created_by, is_archived, created_at, updated_at) VALUES (?, 'standalone', NULL, ?, 0, datetime('now', ?), datetime('now', ?))",
      [thread.title, creator.id, `-${thread.messages[0].minutesAgo} minutes`, `-${thread.messages[thread.messages.length - 1].minutesAgo} minutes`]
    );
    const row = await db.get('SELECT last_insert_rowid() as id');
    const conversationId = row.id;

    for (const userId of participantIds) {
      await db.run(
        "INSERT OR IGNORE INTO conversation_participants (conversation_id, user_id, role, joined_at) VALUES (?, ?, ?, datetime('now', ?))",
        [conversationId, userId, byName[thread.creators[0]]?.id === userId ? 'admin' : 'member', `-${thread.messages[0].minutesAgo} minutes`]
      );
    }

    for (const msg of thread.messages) {
      const author = byName[msg.user] || fallbackCreator;
      const isInternal = msg.internal ? 1 : 0;
      await db.run(
        "INSERT INTO conversation_messages (conversation_id, user_id, content, is_internal, is_edited, created_at, updated_at) VALUES (?, ?, ?, ?, 0, datetime('now', ?), datetime('now', ?))",
        [conversationId, author.id, msg.text, isInternal, `-${msg.minutesAgo} minutes`, `-${msg.minutesAgo} minutes`]
      );
      const msgRow = await db.get('SELECT last_insert_rowid() as id');
      messagesCreated++;

      if (messagesCreated % 2 === 0) {
        const reactor = participantIds[messagesCreated % participantIds.length];
        const res = await db.run('INSERT OR IGNORE INTO message_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)',
          [msgRow.id, reactor, '👍']);
        if (res && res.changes > 0) reactionsCreated++;
      }
    }

    for (const userId of participantIds) {
      await db.run(
        "INSERT OR REPLACE INTO conversation_reads (conversation_id, user_id, last_read_at) VALUES (?, ?, datetime('now', ?))",
        [conversationId, userId, `-${Math.max(0, thread.messages[thread.messages.length - 1].minutesAgo - 5)} minutes`]
      );
    }

    conversationsCreated++;
    console.log(`  ✓ "${thread.title}" — ${thread.messages.length} messages (${thread.messages.filter(m => m.internal).length} internal)`);
  }

  console.log('\n───────────────────────────────────────────────');
  console.log('  CONVERSATION SEED COMPLETE');
  console.log('───────────────────────────────────────────────');
  console.log(`  Threads created : ${conversationsCreated}`);
  console.log(`  Threads skipped : ${skipped}`);
  console.log(`  Messages        : ${messagesCreated}`);
  console.log(`  Reactions       : ${reactionsCreated}`);
  console.log('  Internal notes  : visible to IT Admins only\n');

  await connectionManager.close();
  console.log('Database connection closed. Done!\n');
}

seedConversations().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
