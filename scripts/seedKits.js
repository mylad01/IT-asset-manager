import connectionManager from '../server/db/connection.js';
import { runMigrations } from '../server/db/migrations/umzug-instance.js';

// ── Safety guard ────────────────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  console.error('\n❌  Refusing to seed demo kits in production!');
  console.error('    Set NODE_ENV=development or omit it to run this script.\n');
  process.exit(1);
}

// Shared live-API guard: never race the dev API on its own DB.
{
  const { refuseIfDevApiLive } = await import('../server/utils/liveApiGuard.js');
  const verdict = await refuseIfDevApiLive('seedKits');
  if (verdict.refused) process.exit(1);
}

/**
 * Seed Demo Asset Kits
 *
 * Idempotent (matched by kit name). Components are only added for asset types
 * that exist in the database, so the kit is always deployable from the UI.
 *
 * Run: node scripts/seedKits.js   (npm run seed:kits)
 */

const KITS = [
  {
    name: 'VFX Workstation',
    description: 'Standard compositing desk for Nuke and DaVinci Resolve artists.',
    items: [['Workstation', 1], ['Monitor', 1], ['Tablet', 1]],
  },
  {
    name: 'Cinema Camera Package',
    description: 'Ready-to-shoot camera body with a prime lens and monitor.',
    items: [['Camera', 1], ['Lens', 2], ['Monitor', 1]],
  },
  {
    name: 'Edit Suite Starter',
    description: 'Single-seat edit suite with dual monitors and a workstation.',
    items: [['Workstation', 1], ['Monitor', 2]],
  },
  {
    name: 'Stage Lighting Kit',
    description: 'Portable lighting bundle for small stage setups.',
    items: [['Lighting', 3]],
  },
];

async function seedKits() {
  const db = await connectionManager.connect();
  console.log('Connected to database.\n');

  await runMigrations(db);
  console.log('Migrations applied.\n');

  const typeRows = await db.all('SELECT name FROM asset_types');
  const availableTypes = new Set(typeRows.map(r => r.name));
  if (availableTypes.size === 0) {
    console.error('❌ No asset types found. Run migrations or `npm run seed:bulk` first.');
    await connectionManager.close();
    process.exit(1);
  }

  let created = 0;
  let skipped = 0;
  let itemsCreated = 0;

  for (const kit of KITS) {
    const existing = await db.get('SELECT id FROM kits WHERE name = ?', [kit.name]);
    if (existing) {
      skipped++;
      console.log(`  • Skipped existing kit "${kit.name}"`);
      continue;
    }

    await db.run('INSERT INTO kits (name, description) VALUES (?, ?)', [kit.name, kit.description]);
    const row = await db.get('SELECT last_insert_rowid() as id');
    const kitId = row.id;

    const components = kit.items.filter(([type]) => availableTypes.has(type));
    for (const [type, quantity] of components) {
      await db.run('INSERT INTO kit_items (kit_id, asset_type, quantity) VALUES (?, ?, ?)', [kitId, type, quantity]);
      itemsCreated++;
    }

    console.log(`  ✓ ${kit.name} (${components.length} component types)`);
    created++;
  }

  console.log('\n───────────────────────────────────────────────');
  console.log('  KIT SEED COMPLETE');
  console.log('───────────────────────────────────────────────');
  console.log(`  Kits created  : ${created}`);
  console.log(`  Kits skipped  : ${skipped}`);
  console.log(`  Kit items     : ${itemsCreated}\n`);

  await connectionManager.close();
  console.log('Database connection closed. Done!\n');
}

seedKits().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
